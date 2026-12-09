// Geçmiş taraması (EDM) testi: sahte IMAP sunucusunda yeniden eskiye, parça parça, kaldığı yerden devam.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire('/tmp/posta/');
const hoodiecrow = require('hoodiecrow-imap');
const { ImapFlow } = require('imapflow');
const PostalMime = (await import(require.resolve('postal-mime'))).default;
const T = await import('/home/claude/ekstre-takip/js/posta-tarayici.js');

const b64 = s => Buffer.from(s).toString('base64');
const iyi = 'Authentication-Results: mx; spf=pass; dkim=pass; dmarc=pass\r\n';
const posta = (from, subject, gun, ek) => `From: ${from}\r\nTo: info@germbainsaat.com\r\nSubject: ${subject}\r\nDate: ${gun}\r\nMessage-ID: <${Math.random()}@x>\r\n${iyi}MIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="SN"\r\n\r\n--SN\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nFatura bildirimi\r\n` +
  (ek ? `--SN\r\nContent-Type: ${ek.tur}; name="${ek.ad}"\r\nContent-Disposition: attachment; filename="${ek.ad}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(ek.icerik)}\r\n` : '') + '--SN--\r\n';
const mesajlar = [];
for (let i = 1; i <= 7; i++) mesajlar.push(posta('EDM Bilisim <efatura@edmbilisim.com.tr>', `e-Fatura bildirimi GIB2025${i}`, `Mon, 0${i} Sep 2025 10:00:00 +0300`,
  { ad: i === 3 ? 'FATURA ÇİMENTO İŞLERİ .pdf' : `GIB2025${i}.xml`, tur: i === 3 ? 'application/pdf' : 'application/xml', icerik: i === 3 ? '%PDF-1.7 x' : `<Invoice>${i}</Invoice>` }));
mesajlar.splice(2, 0, posta('Banka <ekstre@banka.com.tr>', 'Hesap özeti', 'Tue, 02 Sep 2025 10:00:00 +0300'));
const sunucu = hoodiecrow({ plugins: ['MOVE', 'UIDPLUS'], storage: { INBOX: { messages: mesajlar.map(raw => ({ raw })) }, '': { separator: '.' } } });
await new Promise(r => sunucu.listen(19144, r));
const vt = { postalar: [], belgeler: [], kutu: [], dosyalar: new Map(), ayar: {} };
const db = {
  postaVar: async (h, o) => vt.postalar.some(p => p.hesap === h && p.ozet === o), postaEkle: async s => { vt.postalar.push(s); },
  belgeBul: async o => vt.belgeler.find(b => b.ozet === o) || null, belgeEkle: async s => { const b = { id: 'B' + vt.belgeler.length, ...s }; vt.belgeler.push(b); return b; },
  dosyaYaz: async (y) => { if (!/^[A-Za-z0-9._\/-]+$/.test(y)) throw new Error('Invalid key: ' + y); vt.dosyalar.set(y, 1); },
  kutuEkle: async s => { vt.kutu.push(s); }, ayarOku: async k => vt.ayar[k], ayarYaz: async (k, v) => { vt.ayar[k] = v; },
};
const imap = new ImapFlow({ host: '127.0.0.1', port: 19144, secure: false, auth: { user: 'testuser', pass: 'testpass' }, logger: false });
await imap.connect();
const ortak = { imap, ayristir: k => PostalMime.parse(k), db, hesap: 'info@germbainsaat.com', kullanici: 'U1', kurallar: { kendiAlanlar: ['germbainsaat.com'] }, olcut: { gonderen: ['edm'] } };

const a = await T.ara({ imap, olcut: { gonderen: ['edm'] } });
assert.equal(a.sayi, 7); assert.equal(a.ornekler[0].gonderen, 'efatura@edmbilisim.com.tr');
assert.equal(a.ornekler.length, 7); assert.ok(a.ornekler[0].uid > a.ornekler[6].uid, 'örnekler yeniden eskiye');
const a2 = await T.ara({ imap, olcut: { gonderen: ['edm'], konu: ['Hesap özeti'.replace('ö', 'o')] } });
assert.ok(a2.sayi >= 7);

let r = await T.gecmisTara({ ...ortak, enCok: 3 });
assert.deepEqual([r.yeni, r.toplam, r.kalan, r.bitti], [3, 7, 4, false]);
const ilkUc = vt.postalar.map(p => p.konu);
assert.deepEqual(ilkUc, ['e-Fatura bildirimi GIB20257', 'e-Fatura bildirimi GIB20256', 'e-Fatura bildirimi GIB20255'], 'yeniden eskiye');
r = await T.gecmisTara({ ...ortak, enCok: 3 });
assert.deepEqual([r.yeni, r.kalan, r.hata.length], [3, 1, 0], JSON.stringify(r));
r = await T.gecmisTara({ ...ortak, enCok: 3 });
assert.deepEqual([r.yeni, r.kalan, r.bitti], [1, 0, true]);
r = await T.gecmisTara({ ...ortak, enCok: 3 });
assert.deepEqual([r.yeni, r.kalan, r.bitti], [0, 0, true], 'bitince boş döner');
assert.equal(vt.postalar.length, 7); assert.ok(!vt.postalar.some(p => p.konu === 'Hesap özeti'), 'EDM dışı alınmaz');
assert.equal(vt.belgeler.length, 7);
assert.ok([...vt.dosyalar.keys()].some(k => k.endsWith('FATURA_CIMENTO_ISLERI.pdf')), 'Türkçe adlı ek depolandı');
assert.equal(vt.belgeler.find(b => b.yol.endsWith('.pdf')).ad, 'FATURA ÇİMENTO İŞLERİ .pdf', 'özgün ad korunur');
assert.equal(vt.kutu.length, 1, 'yalnız PDF onaya düşer; XML arşive');
r = await T.gecmisTara({ ...ortak, enCok: 10, bastan: true });
assert.deepEqual([r.yeni, r.atlanan], [0, 7], 'baştan alınca mükerrer kayıt olmaz');
// normal tarama aynı postaları yeniden kaydetmez
const t = await T.tara({ imap, ayristir: ortak.ayristir, db, hesap: ortak.hesap, kullanici: 'U1', kurallar: ortak.kurallar });
assert.equal(vt.postalar.length, 8, 'yalnız banka postası eklendi: ' + JSON.stringify(t));
console.log('GEÇMİŞ TARAMASI TESTİ: tamam', JSON.stringify(a.ornekler[0]));
await imap.logout(); sunucu.close(); process.exit(0);
