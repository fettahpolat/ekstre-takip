/* Paketteki dosyaları Google Drive Desktop klasörüne koyar ve Drive kimliklerini listeye yazar (yalnız macOS).
   node tools/drive-koy.mjs --paket <paket klasörü> --hedef "<Drive>/Muhasebe Yedek/Sohbet dosyaları/<ad>" --liste liste.json [--uygula]
   --uygula yoksa yalnız sayar. Var olan dosyanın üstüne yazmaz, hiçbir şey silmez. Hedef "Muhasebe Yedek" klasörünün içinde olmalı:
   Drive'daki betik yalnız o klasördeki dosyayı siteye verir. Kimlik, dosya Drive'a yüklenince oluşur; komutu yeniden çalıştırınca eksikler tamamlanır. */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { guvenliAd } from '../js/belge.js';

const calistir = promisify(execFile);
/* 2026/11/25_0a1b2c3d4e_Dekont.pdf: aynı adlı dekontlar karışmaz, aynı içerik bir kez durur */
export function hedefAdi(ozet, ad, zaman) {
  const t = new Date(Date.parse(zaman) + 3 * 3600e3).toISOString();
  const uz = (/\.[A-Za-z0-9]{1,5}$/.exec(ad || '') || [''])[0], govde = guvenliAd(String(ad || 'dosya').slice(0, uz ? -uz.length : undefined)).replace(/\.{2,}/g, '.').slice(0, 50).replace(/\.+$/, '');
  return path.join(t.slice(0, 4), t.slice(5, 7), `${t.slice(8, 10)}_${ozet.slice(0, 10)}_${govde}${uz}`);
}
/* Her içerik, sohbette ilk göründüğü tarihle bir kez listelenir */
export function koyulacaklar(paket, dosyalar) {
  const ilk = new Map(); for (const m of paket.mesajlar) if (m.ek?.ozet && !ilk.has(m.ek.ozet)) ilk.set(m.ek.ozet, m);
  return dosyalar.filter(d => /^[0-9a-f]{64}$/.test(d.ozet) && ilk.has(d.ozet)).map(d => ({ ...d, hedef: hedefAdi(d.ozet, d.ad, ilk.get(d.ozet).zaman) }));
}
export async function driveKimligi(yol) {
  try { const k = (await calistir('/usr/bin/xattr', ['-p', 'com.google.drivefs.item-id#S', yol])).stdout.trim(); return /^[\w-]{10,100}$/.test(k) && !k.startsWith('local') ? k : null; } catch { return null; }
}
const ozetle = async yol => { const h = createHash('sha256'); for await (const p of createReadStream(yol)) h.update(p); return h.digest('hex'); };

/* Drive uzantısız dosyanın adına uzantı ekleyebilir: dosya günü ve özetiyle (adın başı) aranır */
async function bul(yol) {
  const bas = path.basename(yol).split('_').slice(0, 2).join('_') + '_', k = path.dirname(yol);
  const ad = (await readdir(k).catch(() => [])).find(a => a.startsWith(bas)); return ad ? path.join(k, ad) : null;
}

export async function koy({ paketKlasoru, hedef, uygula = false, kimlik = driveKimligi }) {
  const oku = async a => JSON.parse(await readFile(path.join(paketKlasoru, a), 'utf8'));
  const l = koyulacaklar(await oku('paket.json'), await oku('dosyalar.json')), s = { toplam: l.length, yeni: 0, duran: 0, boyut: 0, kimlikli: 0, hatali: [] }, liste = {};
  if (uygula) await stat(path.dirname(hedef));   // üst klasör yoksa (Drive kapalıysa) burada durur
  for (const d of l) {
    const yeniYol = path.join(hedef, d.hedef), yol = await bul(yeniYol) || yeniYol, boyut = (await stat(d.yol)).size; s.boyut += boyut;
    const var_ = await stat(yol).catch(() => null);
    if (var_) s.duran++; else { s.yeni++; if (!uygula) continue; await mkdir(path.dirname(yol), { recursive: true }); await copyFile(d.yol, yol, constants.COPYFILE_EXCL); }
    if (!var_ && (await ozetle(yol)) !== d.ozet || var_ && var_.size !== boyut) { s.hatali.push(d.hedef); continue; }
    const id = await kimlik(yol); if (id) s.kimlikli++;
    liste[d.ozet] = { yol: d.yol, drive_id: id };
  }
  return { ozet: s, liste };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values: v } = parseArgs({ options: { paket: { type: 'string' }, hedef: { type: 'string' }, liste: { type: 'string' }, uygula: { type: 'boolean', default: false } } });
  if (!v.paket || !v.hedef || !v.liste) { console.error('Kullanım: node tools/drive-koy.mjs --paket <klasör> --hedef <Drive klasörü> --liste liste.json [--uygula]'); process.exit(1); }
  if (!path.resolve(v.hedef).split(path.sep).includes('Muhasebe Yedek')) { console.error('Hedef "Muhasebe Yedek" klasörünün içinde olmalı.'); process.exit(1); }
  const { ozet: s, liste } = await koy({ paketKlasoru: v.paket, hedef: path.resolve(v.hedef), uygula: v.uygula });
  if (v.uygula) await writeFile(v.liste, JSON.stringify(liste, null, 1), { mode: 0o600 });
  console.log(`${s.toplam} dosya, ${(s.boyut / 1e6).toFixed(0)} MB. ${v.uygula ? 'Konan' : 'Konacak'}: ${s.yeni}, zaten duran: ${s.duran}, Drive kimliği alınan: ${s.kimlikli}, hatalı: ${s.hatali.length}`);
  if (v.uygula && s.kimlikli < s.toplam) console.log('Kimliği eksik dosyalar Drive\'a yüklenince komutu yeniden çalıştırın.');
}
