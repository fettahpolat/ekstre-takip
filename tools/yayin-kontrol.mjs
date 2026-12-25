/* Yayın öncesi otomatik kontrol: node tools/yayin-kontrol.mjs   (npm test ayrıca çalıştırılır)
   main'e göre değişen dosyalara bakar. HATA varsa yayınlanmaz (çıkış kodu 1); DİKKAT satırları okunup karar verilir. Bulunan numara hiçbir zaman ekrana yazılmaz. */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const luhn = n => [...n].reverse().reduce((t, c, i) => { const d = Number(c) * (i % 2 ? 2 : 1); return t + (d > 9 ? d - 9 : d); }, 0) % 10 === 0;
const ibanMi = n => [...(n.slice(4) + '2927' + n.slice(2, 4))].reduce((m, c) => (m * 10 + Number(c)) % 97, 0) === 1;
const tcMi = n => { const d = [...n].map(Number), tek = d[0] + d[2] + d[4] + d[6] + d[8], cift = d[1] + d[3] + d[5] + d[7]; return ((tek * 7 - cift) % 10 + 10) % 10 === d[9] && d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10]; };
const vknMi = n => { const d = [...n].map(Number); const t = d.slice(0, 9).reduce((a, x, i) => { const p = (x + 9 - i) % 10; return a + (p === 0 ? 0 : (p * 2 ** (9 - i)) % 9 || 9); }, 0); return (10 - t % 10) % 10 === d[9]; };
const DESEN = [
  ['IBAN', /(?<![A-Za-z0-9])TR\d{2}(?: ?\d{4}){5} ?\d{2}(?!\d)/g, ibanMi], ['kart', /(?<![\d.,-])\d{4}([ -]?)\d{4}\1\d{4}\1\d{4}(?![\d.,-]*\d)/g, luhn], ['TC kimlik', /(?<![\w.,-])[1-9]\d{10}(?![\w-]|[.,]\d)/g, tcMi],
  ['telefon', /(?<![\w.,+-])(?:\+?90 ?|0 ?)\(?5\d{2}\)?[ -]?\d{3}[ -]?\d{2}[ -]?\d{2}(?![\w-]|[.,]\d)/g, () => true], ['vergi no', /(?<![\w.,-])\d{10}(?![\w-]|[.,]\d)/g, vknMi],
  ['anahtar', /sk-ant-[\w-]{10,}|gh[pousr]_\w{20,}|sb_secret_\w{10,}|eyJ[\w-]{10,}\.eyJ[\w-]{10,}/g, () => true]];

/* Döner: [{ satir, tur }]. Uydurma örnek veri için satıra "uydurma" yazılır (anahtarlarda geçmez). */
export function hassasBul(metin) {
  return String(metin).split('\n').flatMap((s, i) => DESEN.filter(([tur, re, gecerli]) => (tur === 'anahtar' || !/uydurma/i.test(s)) && [...s.matchAll(re)].some(m => gecerli(tur === 'anahtar' ? m[0] : m[0].replace(/[ ()+-]/g, '')))).map(([tur]) => ({ satir: i + 1, tur })));
}
/* Göç numaraları: tekrar veya atlama var mı, yeni göçün testi var mı, veri silen komut var mı */
export function gocSorunlari(gocler, testler, yeniler) {
  const no = gocler.map(f => Number(f.slice(0, 3))).sort((a, b) => a - b), h = [], d = [];
  no.forEach((n, i) => { if (i && n === no[i - 1]) h.push(`Göç numarası iki kez var: ${n}`); else if (i && n !== no[i - 1] + 1 && yeniler.some(y => Number(y.ad.slice(0, 3)) === n)) h.push(`Göç numarası atlanmış: ${no[i - 1]} → ${n}`); });
  for (const y of yeniler) {
    if (!testler.includes(`rls_${y.ad.slice(0, 3)}_test.sql`)) h.push(`${y.ad} için tests/rls_${y.ad.slice(0, 3)}_test.sql yok`);
    if (/\b(drop\s+(table|column)|truncate|delete\s+from)\b/i.test(y.sql.replace(/--.*$/gm, ''))) d.push(`${y.ad} veri silebilir (drop/delete/truncate). Kullanıcıdan açık onay alın.`);
  }
  return { hata: h, dikkat: d };
}
export function mevzuatYasi(yil, bugun) {
  const y = Number(bugun.slice(0, 4));
  return y > yil ? `Sitedeki yıllık rakamlar ${yil} yılına ait; mevzuat-guncelleme becerisini uygulayın.` : y === yil && bugun.slice(5, 7) === '12' ? `${yil + 1} rakamları açıklanıyor olabilir; mevzuat-guncelleme becerisine bakın.` : null;
}

async function calis() {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64e6 }), hata = [], dikkat = [];
  let taban; try { taban = git('merge-base', 'origin/main', 'HEAD').trim(); } catch { throw new Error('origin/main bulunamadı. Önce: git fetch origin main'); }
  const yeniDosya = git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean), degisen = [...new Set([...git('diff', '--name-only', taban).split('\n').filter(Boolean), ...yeniDosya])], oldu = re => degisen.some(f => re.test(f));

  // 1) Kişisel veri: yalnız eklenen satırlar
  const tara = (dosya, no, metin) => { for (const b of hassasBul(metin)) hata.push(`${dosya}:${no + b.satir - 1} ${b.tur} gibi görünen veri`); };
  let dosya = '', no = 0;
  for (const s of git('diff', '-U0', taban).split('\n')) {
    if (s.startsWith('+++ ')) dosya = s.slice(6); else if (s.startsWith('@@')) no = Number(/\+(\d+)/.exec(s)[1]); else if (s.startsWith('+')) tara(dosya, no++, s.slice(1));
  }
  for (const f of yeniDosya) tara(f, 1, readFileSync(f, 'utf8'));
  // 2) Üretilen fonksiyonlar kaynakla aynı mı
  for (const [ad, uret] of [['asistan', 'tools/asistan-uret.mjs'], ['posta', 'tools/posta-uret.mjs']]) {
    const y = `supabase/functions/${ad}/index.ts`; if (!existsSync(y)) continue;
    const once = readFileSync(y, 'utf8'); execFileSync('node', [uret], { stdio: 'pipe' });
    if (readFileSync(y, 'utf8') !== once) dikkat.push(`${ad} fonksiyonu eskiydi, yeniden üretildi.`);
    if (git('diff', '--name-only', taban, '--', y).trim()) dikkat.push(`${ad} fonksiyonu değişti: canlıya yüklenmeli.`);
  }
  // 3) Veritabanı
  const goc = readdirSync('supabase/migrations').filter(f => /^\d{3}_.*\.sql$/.test(f)), eski = git('ls-tree', '--name-only', taban, 'supabase/migrations/').split('\n').map(f => f.split('/').pop());
  const g = gocSorunlari(goc, readdirSync('tests'), goc.filter(f => !eski.includes(f)).map(ad => ({ ad, sql: readFileSync(`supabase/migrations/${ad}`, 'utf8') }))); hata.push(...g.hata); dikkat.push(...g.dikkat);
  for (const f of degisen) if (/^supabase\/migrations\/\d{3}_/.test(f) && eski.includes(f.split('/').pop())) dikkat.push(`${f} daha önce yayınlanmış; canlıda çalıştıysa değiştirmeyin, yeni göç yazın.`);
  if (goc.some(f => !eski.includes(f))) dikkat.push('Yeni göç var: site yayınlanmadan önce canlıda çalıştırılmalı.');
  // 4) Belge, ayar, mevzuat
  if (oldu(/^(js|css|supabase|tools)\/|^index\.html$/) && !oldu(/^docs\/ISLEM_GUNLUGU\.md$/)) hata.push('docs/ISLEM_GUNLUGU.md kaydı yok.');
  if (oldu(/^js\/config\.js$/)) hata.push('js/config.js değişmiş; canlı adresi taşır, değiştirilmez.');
  const { MEVZUAT } = await import('../js/resmi.js'), m = mevzuatYasi(MEVZUAT.yil, new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10)); if (m) dikkat.push(m);

  console.log(`${degisen.length} değişen dosya`); for (const x of new Set(dikkat)) console.log('DİKKAT', x); for (const x of new Set(hata)) console.log('HATA  ', x);
  console.log(hata.length ? 'SONUÇ: yayınlanamaz' : 'SONUÇ: otomatik kontroller geçti'); process.exitCode = hata.length ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await calis();
