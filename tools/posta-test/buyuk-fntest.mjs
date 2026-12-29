// Büyük posta: fonksiyonun tamamı sahte IMAP/SMTP ile denenir. Veriler uydurmadır. Çalıştırma: BENIOKU.md
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createHash, randomFillSync } from 'node:crypto';
const require = createRequire('/tmp/posta/');
const hoodiecrow = require('hoodiecrow-imap'), { SMTPServer } = require('smtp-server');
const PostalMime = (await import(require.resolve('postal-mime'))).default;
const { paketle } = await import('/tmp/posta/parca.mjs');
const ENV = { SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'k', CRON_SECRET: 'abcdefghijklmnopqrstuvwxyz12', POSTA_SUNUCU: '127.0.0.1', POSTA_PORT: '19146', POSTA_TLS: 'kapali', POSTA_KULLANICI: 'testuser@ornekinsaat.com', POSTA_SIFRE: 'testpass', POSTA_SMTP_PORT: '19026' };
let isleyici; globalThis.Deno = { env: { get: k => ENV[k] }, serve: f => { isleyici = f; } };
const { VT } = await import('/tmp/posta/sb3.mjs');
const giden = [];
const smtp = new SMTPServer({ authOptional: false, disabledCommands: ['STARTTLS'], allowInsecureAuth: true, logger: false, onAuth: (a, s, cb) => cb(null, { user: 1 }),
  onData: (akim, s, cb) => { const p = []; akim.on('data', c => p.push(c)); akim.on('end', () => { giden.push(Buffer.concat(p)); cb(); }); } });
await new Promise(r => smtp.listen(19026, '127.0.0.1', r));
const MB = 1048576, dosya = (mb, bas) => { const b = randomFillSync(Buffer.alloc(Math.round(mb * MB))); for (let i = 0; i < b.length; i++) b[i] |= 128;   /* tesadüfen "/JS" gibi komut oluşup şüpheli sayılmasın */ b.write(bas, 'latin1'); return b; }, oz = b => createHash('sha256').update(b).digest('hex');
const b64 = b => b.toString('base64').replace(/.{76}/g, '$&\r\n'), PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const pdf = dosya(1, '%PDF-1.7 kucuk'), zip = dosya(18, 'PK\x03\x04'), exe = Buffer.from('MZ\x90program', 'latin1');
const posta = (konu, id, ekler) => `From: Ali Usta <ali@ornektedarik.com>\r\nTo: testuser@ornekinsaat.com\r\nSubject: ${konu}\r\nDate: Tue, 08 Dec 2026 10:00:00 +0300\r\nMessage-ID: <${id}@ornektedarik.com>\r\nAuthentication-Results: mx; spf=pass; dkim=pass; dmarc=pass\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="KAR"\r\n\r\n` +
  `--KAR\r\nContent-Type: multipart/related; boundary="REL"\r\n\r\n--REL\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n<p onclick="x()">Cizimler ektedir</p><img src="cid:logo@x">\r\n--REL\r\nContent-Type: image/png\r\nContent-ID: <logo@x>\r\nContent-Disposition: inline; filename="logo.png"\r\nContent-Transfer-Encoding: base64\r\n\r\n${PNG.toString('base64')}\r\n--REL--\r\n` +
  ekler.map(([ad, tur, b]) => `--KAR\r\nContent-Type: ${tur}; name="${ad}"\r\nContent-Disposition: attachment; filename="${ad}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(b)}\r\n`).join('') + '--KAR--\r\n';
const imap = hoodiecrow({ plugins: ['MOVE', 'UIDPLUS', 'SPECIAL-USE'], users: { [ENV.POSTA_KULLANICI]: { password: ENV.POSTA_SIFRE } }, storage: { '': { separator: '.' }, INBOX: { messages: [
  { raw: posta('Kucuk', 'k1', [['kucuk.pdf', 'application/pdf', pdf.subarray(0, 5000)]]) }, { raw: posta('Buyuk', 'b1', [['dekont.pdf', 'application/pdf', pdf], ['cizim.zip', 'application/zip', zip]]) }, { raw: posta('Son', 's1', [['son.pdf', 'application/pdf', pdf.subarray(0, 900)]]) }],
  folders: { Sent: { 'special-use': '\\Sent', messages: [] } } } } });
await new Promise(r => imap.listen(19146, r));
await import('/tmp/posta/fn.mjs');
const JETON = { authorization: 'Bearer iyi-jeton' }, CRON = { 'x-cron-secret': ENV.CRON_SECRET };
const ham = (govde, b = JETON) => isleyici(new Request('https://x/functions/v1/posta', { method: 'POST', headers: { 'content-type': govde instanceof Blob ? 'application/octet-stream' : 'application/json', ...b }, body: govde instanceof Blob ? govde : JSON.stringify(govde) }));
const iste = async (g, b) => { const r = await ham(g, b); return [r.status, await r.json()]; }, ikili = async (g, b) => { const r = await ham(g, b); assert.equal(r.status, 200, r.status === 200 ? '' : await r.text()); assert.match(r.headers.get('content-type'), /octet-stream/); return Buffer.from(await r.arrayBuffer()); };
const paket = (b, d) => new Blob(paketle(b, d), { type: 'application/octet-stream' }), sure = async (ad, f) => { const c = process.cpuUsage(), t = Date.now(), r = await f(), k = process.cpuUsage(c); console.log('✓', ad, `(${Date.now() - t} ms, işlemci ${Math.round((k.user + k.system) / 1000)} ms, sahte sunucular dahil)`); return r; };

// 1) Büyük posta atlanmaz; tek başına işlenir, kuyruk sonraki taramada sürer; hiçbir ek depoya yazılmaz
let [st, r] = await sure('1. tarama', () => iste({}, CRON)); assert.equal(st, 200, JSON.stringify(r)); assert.deepEqual([r.yeni, r.hata, r.kalan], [1, [], 2]);
[st, r] = await sure('2. tarama: büyük posta', () => iste({}, CRON)); assert.deepEqual([r.yeni, r.hata, r.kalan], [1, [], 1]);
[st, r] = await iste({}, CRON); assert.deepEqual([r.yeni, r.hata, r.kalan], [1, [], 0]);
[st, r] = await iste({}, CRON); assert.equal(r.yeni, 0);
const by = VT.postalar.find(p => p.konu === 'Buyuk'); assert.match(by.onizleme, /Cizimler ektedir/); assert.equal(by.gonderen_adres, 'ali@ornektedarik.com'); assert.ok(by.boyut > 24 * MB);
assert.deepEqual(by.ekler.map(e => [e.ad, !!e.satir_ici, !!e.belge_id]), [['logo.png', true, false], ['dekont.pdf', false, true], ['cizim.zip', false, false]]);
assert.equal(VT.depo.size, 0); const belge = VT.belgeler.find(b => b.ad === 'dekont.pdf'); assert.match(belge.yol, /^U1\/posta\/2026\/12\//); assert.equal(belge.ozet, oz(pdf)); assert.equal(belge.boyut, pdf.length);
assert.equal(VT.gelen_kutusu.length, 3);

// 2) Yazı, gömülü resim, ek listesi; ekler eksiksiz iner (18 MB olan akarak)
[st, r] = await iste({ islem: 'getir', id: by.id }); assert.equal(st, 200, JSON.stringify(r)); assert.match(r.html, /data:image\/png/); assert.doesNotMatch(r.html, /onclick/); assert.deepEqual(r.ekler.map(e => e.ad), ['logo.png', 'dekont.pdf', 'cizim.zip']);
assert.equal(oz(await sure('18 MB ek iner', () => ikili({ islem: 'ek', id: by.id, no: 2, ikili: true }))), oz(zip));
assert.equal(oz(await ikili({ islem: 'ek', id: by.id, no: 1, ikili: true })), oz(pdf));
[st, r] = await iste({ islem: 'kaynak', id: by.id }); assert.equal(r.kesildi, true); assert.match(r.kaynak, /Subject: Buyuk/);
{ const y = await ham({ islem: 'ek', id: by.id, no: 2, ikili: true }), o = y.body.getReader(); await o.read(); await o.cancel(); assert.equal((await iste({ islem: 'test' }))[0], 200); console.log('✓ yarıda bırakılan indirme bağlantıyı tıkamaz'); }

// 3) Arşivdeki belge posta sunucusundan gelir: site ve Drive yedeği (cron gizlisi); başka işlem cron'a kapalı; içerik değişmişse verilmez
assert.equal(oz(await ikili({ islem: 'belge', yol: belge.yol }, CRON)), belge.ozet); assert.equal((await iste({ islem: 'ek', id: by.id, no: 1, ikili: true }, CRON))[0], 401); assert.equal((await iste({ islem: 'belge', yol: belge.yol }, {}))[0], 401);
assert.equal((await iste({ islem: 'belge', yol: 'U1/2026/12/x.pdf' }))[0], 500); const dogru = belge.ozet; belge.ozet = 'x'; assert.match((await iste({ islem: 'belge', yol: belge.yol }))[1].hata, /aynı değil/); belge.ozet = dogru;
console.log('✓ belge posta sunucusundan, özeti denetlenerek');

// 4) Taslak eki posta sunucusunda durur; okunur, silinir
[st, r] = await iste(paket({ islem: 'taslak_ek', ad: 'plan çizimi.zip', tur: 'application/zip' }, [zip])); assert.equal(st, 200, JSON.stringify(r)); assert.match(r.yol, /^imap:\d+:\d+$/); const yol = r.yol;
assert.equal(oz(await ikili({ islem: 'taslak_ek_oku', yol })), oz(zip)); assert.equal(VT.depo.size, 0);

// 5) Planlı posta eki sunucudan alıp gönderir, sonra saklanan kopyayı siler
VT.postalar.push({ id: 'p1', user_id: 'U1', hesap: 'x', klasor: 'Taslaklar', ozet: 'taslak-p1', planli: '2026-01-01T00:00:00.000Z', taslak: { kime: 'plan@ornek.com', konu: 'Planlı', html: '<p>plan</p>', ekler: [{ ad: 'plan.zip', tur: 'application/zip', yol }] } });
[st, r] = await sure('planlı gönderim 18 MB', () => iste({}, CRON)); assert.equal(r.planli, 1, JSON.stringify(r)); assert.equal(oz(Buffer.from((await PostalMime.parse(giden.at(-1))).attachments[0].content)), oz(zip));
assert.equal((await iste({ islem: 'taslak_ek_oku', yol }))[0], 500);

// 6) 34 MB gönderim; Gönderilmiş taramasında ikinci kez eklenmez; 36 MB ve eksik dosya reddedilir
const dev = dosya(34, '%PDF-1.7 dev');
[st, r] = await sure('34 MB gönderim', () => iste(paket({ islem: 'gonder', kime: 'a@ornek.com', konu: 'Dev', html: '<p>ekte</p>', ekler: [{ ad: 'dev.pdf', tur: 'application/pdf' }] }, [dev]))); assert.equal(st, 200, JSON.stringify(r)); assert.equal(r.uyari, null);
assert.ok(giden.at(-1).length < 52428800, 'sunucunun 50 MB sınırı'); assert.equal(oz(Buffer.from((await PostalMime.parse(giden.at(-1))).attachments[0].content)), oz(dev));
const n = giden.length; [st, r] = await iste(paket({ islem: 'gonder', kime: 'a@ornek.com', konu: 'x', ekler: [{ ad: 'a.pdf' }] }, [dosya(36, '%PDF')])); assert.match(r.hata, /35 MB/); [st, r] = await iste({ islem: 'gonder', kime: 'a@ornek.com', konu: 'x', ekler: [{ ad: 'a.pdf' }] }); assert.match(r.hata, /eki gelmedi/); assert.equal(giden.length, n);
for (let i = 0; i < 3; i++) [st, r] = await iste({}, CRON); assert.deepEqual(r.hata, []); assert.equal(VT.postalar.filter(p => p.konu === 'Dev').length, 1); assert.equal(VT.postalar.filter(p => p.konu === 'Planlı').length, 1);

{ const y = new Request('https://x/functions/v1/posta', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: paket({ islem: 'gonder' }, [pdf]) }); assert.equal((await isleyici(y)).status, 401); assert.equal(y.bodyUsed, true); console.log('✓ yetkisiz büyük istek okunup reddedilir'); }

// 7) Drive'a geçmemiş tek kopya kalıcı silinmez; geçince silinir
await iste({ islem: 'cop', ids: [by.id] }); [st, r] = await iste({ islem: 'kalici_sil', ids: [by.id] }); assert.match(r.hatalar[0], /Drive'a aktarılmadı/); assert.equal(oz(await ikili({ islem: 'belge', yol: belge.yol })), belge.ozet);
belge.drive_tarihi = '2026-12-29'; [st, r] = await iste({ islem: 'kalici_sil', ids: [by.id] }); assert.deepEqual([r.tamam, r.hatalar], [1, []]);
console.log('✓ çöpteki tek kopya korunur');
// 8) Zamanlayıcıya hemen cevap verilir, iş arka planda biter
let is = null; globalThis.EdgeRuntime = { waitUntil: p => { is = p; } }; VT.ayarlar.find(a => a.anahtar === 'posta_durum_gonderilen').deger.son_tarama = 'eski';
[st, r] = await iste({}, CRON); assert.deepEqual([st, r], [202, { basladi: true }]); await is; assert.notEqual(VT.ayarlar.find(a => a.anahtar === 'posta_durum_gonderilen').deger.son_tarama, 'eski');
is = null; assert.equal((await iste({}, { 'x-cron-secret': 'yanlis' }))[0], 401); assert.equal(is, null);
console.log('✓ zamanlanmış tarama arka planda biter');
smtp.close(); imap.close(); console.log('HEPSİ GEÇTİ'); process.exit(0);
