import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createHash, createHmac } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SURUM, anahtarUret, driveAdresi, driveDurumu, driveKodu, goruntuAdresi, biletAdresi, betikCevabi } from '../js/drive-yedek.js';

// Uydurma veriyle uçtan uca: sahte Google (Drive, E-Tablo) → üretilen betik → gerçek fonksiyon kodu → sahte veritabanı
const ADRES = 'https://ornek.test/functions/v1/yedek', KUL = 'U';
let sayac = 0;
class Dosya { constructor(ad, bayt, ust) { this.id = 'uydurma-kimlik-' + ++sayac; this.ad = ad; this.bayt = bayt; this.ust = ust; this.cop = false; }
  getName() { return this.ad; } getSize() { return this.bayt.length; } getBlob() { return blob(this.bayt, this.ad); } getId() { return this.id; } isTrashed() { return this.cop; }
  setTrashed(x) { this.cop = x; } getMimeType() { return 'application/pdf'; } getParents() { const u = this.ust ? [this.ust] : []; let i = 0; return { hasNext: () => i < u.length, next: () => u[i++] }; } setContent(m) { this.bayt = Buffer.from(m); } moveTo(k) { this.ust.ic = this.ust.ic.filter(y => y !== this); this.ust = k; k.ic.push(this); return this; } }
class Klasor extends Dosya { constructor(ad, ust) { super(ad, [], ust); this.ic = []; }
  gez(l) { let i = 0; const s = [...l]; return { hasNext: () => i < s.length, next: () => s[i++] }; }
  getFiles() { return this.gez(this.ic.filter(x => !(x instanceof Klasor) && !x.cop)); } getFolders() { return this.gez(this.ic.filter(x => x instanceof Klasor && !x.cop)); }
  getFilesByName(a) { return this.gez(this.ic.filter(x => !(x instanceof Klasor) && !x.cop && x.ad === a)); } getFoldersByName(a) { return this.gez(this.ic.filter(x => x instanceof Klasor && !x.cop && x.ad === a)); }
  createFolder(a) { const k = new Klasor(a, this); this.ic.push(k); return k; } createFile(b) { const d = new Dosya(b.ad, b.bayt, this); this.ic.push(d); return d; } }
const blob = (bayt, ad) => ({ ad, bayt, getBytes: () => bayt, setName(a) { this.ad = a; return this; } });

async function kur(tablolar, depo, { anahtar = anahtarUret(), kayitliAnahtar = anahtar } = {}) {
  tablolar.sahip = [{ user_id: KUL }]; tablolar.ayarlar ||= [];
  tablolar.ayarlar.push({ id: 'a0', user_id: KUL, anahtar: 'drive_yedek', deger: { ozet: createHash('sha256').update(kayitliAnahtar).digest('hex') } });
  const sorgu = t => { let l = [...(tablolar[t] || [])], tek = false; const q = {
    select: () => q, eq: (k, v) => { l = l.filter(x => x[k] === v); return q; }, gt: (k, v) => { l = l.filter(x => x[k] > v); return q; }, order: k => { l.sort((a, b) => (a[k] < b[k] ? -1 : 1)); return q; }, limit: n => { l = l.slice(0, n); return q; }, single: () => { tek = true; return q; }, lt: (k, v) => { l = l.filter(x => x[k] && x[k] < v); return q; }, is: k => { l = l.filter(x => x[k] == null); return q; }, in: (k, v) => { l = l.filter(x => v.includes(x[k])); return q; },
    update: d => { q.degis = d; return q; },
    upsert: async s => { for (const x of s) { const e = tablolar[t].find(y => y.anahtar === x.anahtar); if (e) Object.assign(e, x); else tablolar[t].push({ id: 'y' + ++sayac, ...x }); } return { data: null, error: null }; },
    then: (ok, red) => Promise.resolve(q.degis && l.forEach(x => Object.assign(x, q.degis))).then(() => ({ data: tek ? l[0] : l, error: null })).then(ok, red) }; return q; };
  globalThis.__sahteYedek = () => ({ auth: { getUser: async j => ({ data: { user: globalThis.__sahteOturum?.[j] ?? null } }) }, rpc: async (ad, { tablolar: l }) => { assert.equal(ad, 'yedek_izleri'); return { error: null, data: Object.fromEntries(l.map(t => [t, { adet: (tablolar[t] || []).length, iz: createHash('md5').update(JSON.stringify((tablolar[t] || []).filter(x => !/durum|son_yedek/.test(x.anahtar || '')))).digest('hex') }])) }; }, from: sorgu, storage: { from: () => ({ remove: async y => { y.forEach(p => depo.delete(p)); return { error: null }; }, download: async p => (depo.has(p) ? { error: null, data: new Blob([depo.get(p)], { type: 'application/pdf' }) } : { data: null, error: { message: 'yok' } }), createSignedUrls: async y => ({ error: null, data: y.map(p => (depo.has(p) ? { path: p, signedUrl: 'https://depo.test/' + p } : { path: p, error: 'yok' })) }) }) } });
  let isleyici; globalThis.Deno = { env: { get: a => ({ SUPABASE_URL: 'http://x', SUPABASE_SERVICE_ROLE_KEY: 'k' })[a] }, serve: h => { isleyici = h; } };
  const yol = join(mkdtempSync(join(tmpdir(), 'yd-')), 'fn.mjs');
  writeFileSync(yol, readFileSync(new URL('../supabase/functions/yedek/index.ts', import.meta.url), 'utf8').replace(/^import .*createClient.*$/m, 'const createClient = globalThis.__sahteYedek;'));
  await import(yol);
  const iste = (govde, a = anahtar) => isleyici(new Request(ADRES, { method: 'POST', headers: { 'x-yedek-anahtar': a }, body: JSON.stringify(govde) }));

  // Betik eşzamanlı yazılır; sahte fetch eşzamansız olduğu için çağrılar await'li koşulur
  const kok = new Klasor('Drive'), ozellik = {}, sayfalar = {}, tablo = { id: null }, yazilan = { n: 0 }, tetik = [], istekler = [];
  const g = { console, Date, JSON, Object, Number, String, Error, Math,
    Logger: { log() {} }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => ozellik[k] ?? null, setProperty: (k, v) => { ozellik[k] = v; } }) },
    ScriptApp: { getProjectTriggers: () => [...tetik], deleteTrigger: t => tetik.splice(tetik.indexOf(t), 1), newTrigger: f => ({ timeBased: () => ({ everyHours: () => ({ create: () => tetik.push({ getHandlerFunction: () => f }) }) }) }) },
    Utilities: { sleep() {}, formatDate: () => g.__bugun, newBlob: (m, t, ad) => blob(Buffer.from(m), ad), base64Encode: x => (Buffer.isBuffer(x) ? x.toString('base64') : String(x)), computeHmacSha256Signature: (m, k) => [...createHmac('sha256', k).update(m).digest()].map(x => (x > 127 ? x - 256 : x)), base64Decode: x => Buffer.from(x, 'base64'), computeDigest: (a, m) => [...createHash('sha256').update(m).digest()].map(x => (x > 127 ? x - 256 : x)), DigestAlgorithm: {}, Charset: {} },
    DriveApp: { createFolder: a => kok.createFolder(a), getFolderById: id => kok.ic.find(x => x.id === id), getFileById: id => { if (id === 'et') return tablo; const ara = k => k.ic?.reduce((x, y) => x || (y.id === id ? y : ara(y)), null); const d = ara(kok); if (!d) throw new Error('yok'); return d; } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: m => ({ metin: m, setMimeType() { return this; } }) },
    SpreadsheetApp: { create: () => tabloNesne, openById: () => tabloNesne },
    UrlFetchApp: { fetch: (u, o = {}) => (u === ADRES ? (istekler.push(JSON.parse(o.payload).islem), iste)(JSON.parse(o.payload), o.headers['x-yedek-anahtar']).then(async r => { const m = await r.text(); return { getResponseCode: () => r.status, getContentText: () => m }; })
      : Promise.resolve({ getResponseCode: () => 200, getBlob: () => blob(u.includes('(') ? Buffer.from('a') : depo.get(u.slice(18))) })) } };
  tablo.isTrashed = () => false; tablo.moveTo = () => {};
  const tabloNesne = { getId: () => 'et', getSheetByName: a => sayfalar[a] || null, insertSheet: a => (sayfalar[a] = { veri: [], clearContents() { this.veri = []; }, getMaxRows: () => 1000, getMaxColumns: () => 5, insertColumnsAfter() {}, insertRowsAfter() {}, setFrozenRows() {}, getRange(a1, b1, s, k) { return { setValues: v => { assert.equal(v.length, s); for (const x of v) assert.equal(x.length, k); this.veri = v; yazilan.n++; } }; } }) };
  g.__bugun = '2026-12-28';
  let kod = driveKodu({ adres: ADRES, anahtar });
  new vm.Script(kod);   // üretilen kod olduğu gibi geçerli
  // eşzamansız sürüm: ağ kullanan işlevler ve çağrıları
  kod = kod.replace(/function (kur|yedekle|calis_|iste_|tablo_|dosyalar_|yerBildir_)\(/g, 'async function $1(').replace(/(?<!function )\b(yedekle|calis_|iste_|tablo_|dosyalar_|yerBildir_)\(/g, 'await $1(').replace(/await await/g, 'await')
    .replace(/UrlFetchApp\.fetch/g, 'await UrlFetchApp.fetch').replace(/plan\.(tablolar|ek)\.forEach\(function \(t\) \{(.*)\}\);/g, 'for (const t of plan.$1) {$2}').replace("grup.forEach(function (x) {", 'for (const x of grup) {').replace(/(eksik\.push\(x\.ad[^\n]*\n)    \}\);/, '$1    }')
    .replace(/= await iste_\((\{ islem: 'baglanti'.*?\})\)\.adresler/, '= (await iste_($1)).adresler');
  vm.createContext(g); vm.runInContext(kod, g);
  return { g, kok, istekler, sayfalar, yazilan, tetik, iste, isleyici, tablolar, yedekKlasoru: () => kok.ic[0] };
}
const alt = (k, ...yol) => yol.reduce((x, a) => x?.ic.find(y => y.ad === a && !y.cop), k), adlar = k => k.ic.filter(x => !x.cop).map(x => x.ad).sort();
const belge = (n, ay = '12') => ({ id: 'b' + n, user_id: KUL, yol: `${KUL}/2026/${ay}/${String(n).padStart(16, '0')}-dekont..pdf`, boyut: 3, ad: 'dekont.pdf', ozet: createHash('sha256').update('abc').digest('hex') });
const ornek = () => { const b = [belge(1), belge(2, '11')]; return [{ belgeler: b, cariler: [{ id: 'c1', user_id: KUL, ad: 'Taşeron A' }], cari_hareketleri: [{ id: 'h1', user_id: KUL, cari_id: 'c1', tutar: 100.5, aciklama: '=IMPORTXML("x")' }] }, new Map(b.map(x => [x.yol, Buffer.from('abc')]))]; };

test('tablo listesi store.js ile aynı', () => {
  const al = f => /TABLOLAR = (\[[^\]]*\])/.exec(readFileSync(new URL(f, import.meta.url), 'utf8'))[1];
  assert.equal(al('../supabase/functions/yedek/index.ts'), al('../js/store.js'));
});
test('ilk çalışma kayıtları, dosyaları ve okunur tabloyu yazar', async () => {
  const k = await kur(...ornek()); await k.g.kur(); await k.g.kur();
  assert.equal(k.tetik.length, 1);
  const y = k.yedekKlasoru();
  assert.deepEqual(adlar(alt(y, 'Kayıtlar')), ['kayitlar-2026-12-28.json', 'sohbet-ve-gecmis-2026-12-28.json']);
  const j = JSON.parse(alt(y, 'Kayıtlar', 'kayitlar-2026-12-28.json').bayt.toString()); assert.equal(j.cari_hareketleri[0].tutar, 100.5); assert.ok(Array.isArray(j.hesaplar));
  assert.deepEqual(adlar(alt(y, 'Dosyalar', '2026', '12')), ['0000000000000001-dekont..pdf']); assert.equal(alt(y, 'Dosyalar', '2026', '11').ic.length, 1);
  assert.deepEqual([...k.sayfalar.cari_hareketleri.veri[1]], ['h1', 'Taşeron A', 100.5, '\'=IMPORTXML("x")']);   // ad yazılır, formül çalışmaz
  const d = k.tablolar.ayarlar.find(x => x.anahtar === 'drive_yedek_durum').deger; assert.equal(d.toplam, 2); assert.equal(d.eksik, 0);
  assert.equal(k.tablolar.ayarlar.find(x => x.anahtar === 'son_yedek').deger.yer, 'drive');
});
test('değişiklik ve silme yansır, değişmeyen yeniden yazılmaz', async () => {
  const k = await kur(...ornek()); await k.g.yedekle(); await k.g.yedekle(); const n = k.yazilan.n, y = k.yedekKlasoru();
  const istek = k.istekler.length; await k.g.yedekle(); assert.equal(k.yazilan.n, n); assert.deepEqual(k.istekler.slice(istek), ['plan', 'bitti']);
  k.tablolar.cari_hareketleri[0].tutar = 250; k.tablolar.belgeler.pop(); await k.g.yedekle();
  assert.equal(JSON.parse(alt(y, 'Kayıtlar', 'kayitlar-2026-12-28.json').bayt.toString()).cari_hareketleri[0].tutar, 250);
  assert.equal(k.sayfalar.cari_hareketleri.veri[1][2], 250);
  assert.deepEqual(adlar(alt(y, 'Silinenler')), ['0000000000000002-dekont..pdf']); assert.equal(alt(y, 'Dosyalar', '2026', '11').ic.length, 0); assert.equal(alt(y, 'Dosyalar', '2026', '12').ic.length, 1);
});
test('liste boş gelirse Drive boşaltılmaz; elle konan dosyaya dokunulmaz', async () => {
  const b = Array.from({ length: 12 }, (_, i) => belge(i + 1)); const k = await kur({ belgeler: b }, new Map(b.map(x => [x.yol, Buffer.from('abc')])));
  await k.g.yedekle(); const ay = alt(k.yedekKlasoru(), 'Dosyalar', '2026', '12'); ay.createFile(blob(Buffer.from('x'), 'notum.txt'));
  k.tablolar.belgeler = []; await assert.rejects(k.g.yedekle(), /hiçbir dosya taşınmadı/); assert.equal(ay.ic.length, 13);
});
test('eksik dosya bildirilir, tam yedek sayılmaz', async () => {
  const [t, depo] = ornek(); depo.delete(t.belgeler[0].yol); const k = await kur(t, depo);
  await assert.rejects(k.g.yedekle(), /1 dosya alınamadı/);
  assert.equal(k.tablolar.ayarlar.find(x => x.anahtar === 'drive_yedek_durum').deger.eksik, 1); assert.ok(!k.tablolar.ayarlar.some(x => x.anahtar === 'son_yedek'));
});
test('bağlantıyla yarım inen dosya ikinci yoldan eksiksiz gelir', async () => {
  const icerik = Buffer.from(Array.from({ length: 60001 }, (_, i) => (i * 7) % 256)), b = { ...belge(1), yol: `${KUL}/2026/12/0000000000000001-ad (10).pdf`, boyut: icerik.length, ozet: createHash('sha256').update(icerik).digest('hex') };
  const k = await kur({ belgeler: [b] }, new Map([[b.yol, icerik]])); await k.g.yedekle();
  assert.ok(alt(k.yedekKlasoru(), 'Dosyalar', '2026', '12').ic[0].bayt.equals(icerik)); assert.ok(k.istekler.includes('dosya'));
  assert.equal(k.tablolar.ayarlar.find(x => x.anahtar === 'son_yedek').deger.yer, 'drive');
});
const gunGecti = k => { for (const b of k.tablolar.belgeler) if (b.drive_tarihi) b.drive_tarihi = new Date(Date.now() - 2 * 864e5).toISOString(); };
test('dosya siteden yalnız ayar açıksa, içeriği önceki çalışmada doğrulandıysa silinir', async () => {
  const [t, depo] = ornek(); const k = await kur(t, depo); await k.g.yedekle();
  assert.ok(t.belgeler.every(b => b.drive_id && b.drive_tarihi && !b.depodan_silindi));
  gunGecti(k); await k.g.yedekle(); assert.equal(depo.size, 2);   // ayar kapalı
  k.tablolar.ayarlar.push({ id: 'dy', user_id: KUL, anahtar: 'dosya_yeri', deger: { yalniz_drive: true } });
  k.tablolar.gelen_kutusu = [{ id: 'g1', user_id: KUL, belge_id: 'b2', durum: 'onay_bekliyor' }];
  t.belgeler[0].drive_tarihi = new Date().toISOString(); await k.g.yedekle(); assert.equal(depo.size, 2);   // biri yeni doğrulandı, öbürü okunmadı
  gunGecti(k); await k.g.yedekle(); assert.deepEqual([...depo.keys()], [t.belgeler[1].yol]); assert.ok(driveAdresi(t.belgeler[0])); assert.equal(driveAdresi(t.belgeler[1]), null);
  k.tablolar.gelen_kutusu[0].taslak = { oneri: { tutar: 1 } }; await k.g.yedekle(); assert.equal(depo.size, 0);
  k.g.__bugun = '2026-12-29'; await k.g.yedekle(); assert.equal(alt(k.yedekKlasoru(), 'Silinenler').ic.length, 0);   // Drive'daki yerinde kalır
  assert.equal(k.tablolar.ayarlar.find(x => x.anahtar === 'drive_yedek_durum').deger.surum, SURUM);
  alt(k.yedekKlasoru(), 'Dosyalar', '2026', '12').ic[0].setTrashed(true); k.g.__bugun = '2026-12-30'; await assert.rejects(k.g.yedekle(), /yalnız Drive'daydı/);
});
test('Drive\'daki kopyanın içeriği farklıysa dosya siteden silinmez', async () => {
  const [t, depo] = ornek(); t.belgeler[0].ozet = 'f'.repeat(64); const k = await kur(t, depo);
  k.tablolar.ayarlar.push({ id: 'dy', user_id: KUL, anahtar: 'dosya_yeri', deger: { yalniz_drive: true } });
  await assert.rejects(k.g.yedekle(), /içeriği farklı/); gunGecti(k); await assert.rejects(k.g.yedekle()); assert.ok(depo.has(t.belgeler[0].yol)); assert.ok(!t.belgeler[0].drive_id);
});
test('eski günlük kayıtlar atılır, ayın ilki kalır', async () => {
  const k = await kur(...ornek()); for (const g of ['2026-10-01', '2026-10-15', '2026-12-20', '2026-12-28']) { k.g.__bugun = g; await k.g.yedekle(); }
  assert.deepEqual(adlar(alt(k.yedekKlasoru(), 'Kayıtlar')).filter(x => x.startsWith('kayitlar')), ['kayitlar-2026-10-01.json', 'kayitlar-2026-12-20.json', 'kayitlar-2026-12-28.json']);
});
test('fonksiyon: yanlış anahtar, başka tablo ve başka kullanıcının yolu reddedilir; 1000 satırdan sonrası gelir', async () => {
  const k = await kur({ islem_gunlugu: Array.from({ length: 1500 }, (_, i) => ({ id: i + 1, user_id: KUL })) }, new Map());
  assert.equal((await k.iste({ islem: 'plan' }, anahtarUret())).status, 401); assert.equal((await k.iste({ islem: 'plan' }, '')).status, 401);
  for (const g of [{ islem: 'tablo', ad: 'sahip' }, { islem: 'baglanti', yollar: ['X/2026/1/a'] }, { islem: 'dosya', yol: 'X/2026/1/a' }, { islem: 'drivede', dosyalar: [{ yol: 'X/2026/1/a', drive_id: 'a'.repeat(20), ozet: 'a'.repeat(64) }] }, { islem: 'baglanti', yollar: [`${KUL}/../X/a`] }, {}]) assert.equal((await k.iste(g)).status, 400);
  const a = await (await k.iste({ islem: 'tablo', ad: 'islem_gunlugu' })).json(), b = await (await k.iste({ islem: 'tablo', ad: 'islem_gunlugu', sonra: a.devam })).json();
  assert.equal(a.satirlar.length + b.satirlar.length, 1500); assert.equal(b.devam, null);
});
test('durum yazısı ve kod denetimi', () => {
  const a = { ozet: 'x', kuruldu: '2026-12-01' }, d = { tarih: '2026-12-27', kayit: 5, dosya: 1, toplam: 2, eksik: 0, kalan: 0 };
  assert.equal(driveDurumu(null, null, '2026-12-28').tur, 'kapali'); assert.equal(driveDurumu(a, null, '2026-12-28').tur, 'bekliyor');
  assert.equal(driveDurumu(a, d, '2026-12-28').tur, 'tamam'); assert.equal(driveDurumu(a, { ...d, eksik: 1 }, '2026-12-28').tur, 'eksik'); assert.equal(driveDurumu(a, d, '2026-12-31').tur, 'gecikti');
  assert.throws(() => driveKodu({ adres: "https://x.test/functions/v1/yedek';kotu()//", anahtar: 'a'.repeat(64) }));
});

test('görüntüleme: site imzalı bilet alır, betik yalnız yedek klasöründeki dosyayı verir', async () => {
  const [t, depo] = ornek(); const k = await kur(t, depo); await k.g.yedekle();
  const b = t.belgeler[0]; globalThis.__sahteOturum = { 'sahip-oturumu': { id: KUL }, baska: { id: 'X' } };
  const bilet = (jwt, govde = { islem: 'bilet', belge_id: b.id }) => k.isleyici(new Request(ADRES, { method: 'POST', headers: { authorization: 'Bearer ' + jwt, origin: 'https://muhasebe.fettahpolat.dev' }, body: JSON.stringify(govde) }));
  assert.equal((await bilet('baska')).status, 401); assert.equal((await bilet('gecersiz')).status, 401);
  assert.equal((await bilet('sahip-oturumu', { islem: 'tablo', ad: 'belgeler' })).status, 400);   // site kayıt okuyamaz
  assert.equal((await bilet('sahip-oturumu', { islem: 'bilet', belge_id: 'yok' })).status, 404);
  // sohbetteki dosya: yalnız sahibin mesajı, yalnız Drive kimliği olan ek
  t.sohbet_mesajlari = [{ id: 'm1', user_id: KUL, ek: { drive_id: b.drive_id } }, { id: 'm2', user_id: 'X', ek: { drive_id: b.drive_id } }, { id: 'm3', user_id: KUL, ek: { drive_id: null } }, { id: 'm4', user_id: KUL, ek: null }];
  const mb = await bilet('sahip-oturumu', { islem: 'bilet', mesaj_id: 'm1' }); assert.equal(mb.status, 200); assert.equal((await mb.json()).id, b.drive_id);
  for (const id of ['m2', 'm3', 'm4', 'yok']) assert.equal((await bilet('sahip-oturumu', { islem: 'bilet', mesaj_id: id })).status, 404);
  assert.equal((await bilet('baska', { islem: 'bilet', mesaj_id: 'm1' })).status, 401);
  const on = await k.isleyici(new Request(ADRES, { method: 'OPTIONS', headers: { origin: 'https://muhasebe.fettahpolat.dev' } }));
  assert.equal(on.status, 204); assert.equal(on.headers.get('access-control-allow-origin'), 'https://muhasebe.fettahpolat.dev');
  const r = await bilet('sahip-oturumu'); assert.equal(r.status, 200); const bl = await r.json();
  assert.equal(bl.id, b.drive_id); assert.ok(bl.son > Date.now());
  const url = new URL(biletAdresi('https://script.google.com/macros/s/' + 'A'.repeat(40) + '/exec', bl));
  const al = p => JSON.parse(k.g.doGet({ parameter: Object.fromEntries(p.searchParams) }).metin);
  const c = al(url); assert.equal(Buffer.from(c.icerik, 'base64').toString(), 'abc'); assert.equal(c.tur, 'application/pdf');
  assert.equal(new TextDecoder().decode(betikCevabi(c).buffer), 'abc');
  const boz = (a, v) => { const u = new URL(url); u.searchParams.set(a, v); return al(u).hata; };
  assert.match(boz('imza', 'f'.repeat(64)), /imza/); assert.match(boz('son', String(Date.now() - 1000)), /süresi/);
  const disari = k.kok.createFile(blob(Buffer.from('gizli'), 'baska.pdf'));   // yedek klasörü dışındaki dosya imza doğru olsa da verilmez
  const u2 = new URL(url); u2.searchParams.set('id', disari.id); assert.match(al(u2).hata, /imza/);
  const imza = createHmac('sha256', k.tablolar.ayarlar.find(x => x.anahtar === 'drive_yedek').deger.ozet).update(`${disari.id}.${bl.son}`).digest('hex');
  u2.searchParams.set('imza', imza); assert.match(al(u2).hata, /klasöründe değil/);
  delete globalThis.__sahteOturum;
});
test('görüntüleme adresi ve betik cevabı denetimi', () => {
  const a = 'https://script.google.com/macros/s/' + 'A'.repeat(40) + '/exec';
  assert.equal(goruntuAdresi(' ' + a + ' '), a);
  for (const x of ['http://script.google.com/macros/s/' + 'A'.repeat(40) + '/exec', 'https://kotu.test/macros/s/' + 'A'.repeat(40) + '/exec', a + '?x=1', '', null]) assert.equal(goruntuAdresi(x), null);
  assert.equal(biletAdresi(a, { id: 'a'.repeat(20), son: Date.now(), imza: 'zz' }), null);
  assert.equal(biletAdresi(a, { id: 'a/../b'.repeat(3), son: Date.now(), imza: 'a'.repeat(64) }), null);
  assert.throws(() => betikCevabi({ hata: 'imza tutmadı' }), /imza/); assert.throws(() => betikCevabi(null));
});
