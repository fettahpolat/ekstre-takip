import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/posta-analiz.js';

const bayt = s => new Uint8Array([...s].map(c => c.charCodeAt(0)));
const K = { kendiAlanlar: ['germbainsaat.com'], engelli: ['kotu.com'], guvenilir: ['muhasebeci@ornekmali.com'] };
const temizBaslik = { 'Authentication-Results': 'mx; spf=pass smtp.mailfrom=banka.com.tr; dkim=pass header.d=banka.com.tr; dmarc=pass', 'X-Spam-Status': 'No, score=0.4 required=5.0' };

test('temiz posta: banka ekstresi PDF muhasebeye önerilir', () => {
  const a = P.postaAnaliz({ gonderen: { ad: 'Örnek Bankası', adres: 'ekstre@ornekbankasi.com.tr' }, konu: 'Kredi kartı hesap özetiniz', metin: 'Ekte',
    basliklar: temizBaslik, ekler: [{ ad: 'ekstre.pdf', tur: 'application/pdf', boyut: 1000, ilkBaytlar: bayt('%PDF-1.7') }] }, K);
  assert.equal(a.seviye, 'temiz'); assert.equal(a.puan, 0); assert.equal(a.ekler[0].muhasebe, true);
  assert.equal(a.spf, 'pass'); assert.equal(a.dmarc, 'pass'); assert.equal(a.spam.puan, 0.4);
});
test('tehlikeli ekler: program, çift uzantı, makro, gizli yön karakteri, adı pdf içi program', () => {
  const r = x => P.ekRiski(x).risk;
  assert.equal(r({ ad: 'fatura.exe' }), 'tehlikeli');
  assert.equal(r({ ad: 'fatura.pdf.exe' }), 'tehlikeli');
  assert.equal(r({ ad: 'odeme.xlsm' }), 'tehlikeli');
  assert.equal(r({ ad: 'fatura‮fdp.exe' }), 'tehlikeli');
  assert.equal(r({ ad: 'fatura.pdf', ilkBaytlar: bayt('MZ\x90\x00') }), 'tehlikeli');
  assert.equal(r({ ad: 'dekont.zip' }), 'supheli');
  assert.equal(r({ ad: 'giris.html' }), 'supheli');
  assert.equal(r({ ad: 'eski.doc', ilkBaytlar: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]) }), 'supheli');
  assert.equal(r({ ad: 'dekont.pdf', ilkBaytlar: bayt('<html>') }), 'supheli');
  const x = P.ekRiski({ ad: 'efatura.xml', ilkBaytlar: bayt('<?xml version="1.0"?><Invoice') });
  assert.equal(x.risk, 'guvenli'); assert.equal(x.muhasebe, true);
  const a = P.postaAnaliz({ gonderen: { adres: 'a@b.com' }, basliklar: temizBaslik, ekler: [{ ad: 'fatura.pdf.exe' }] }, K);
  assert.equal(a.seviye, 'tehlikeli'); assert.equal(P.karantinaMi(a), true);
});
test('sahte gönderen: benzer alan adı, banka adı + gmail, DMARC hatası, IBAN değişikliği', () => {
  let a = P.postaAnaliz({ gonderen: { ad: 'Germba', adres: 'muhasebe@germba1nsaat.com' }, konu: 'Ödeme', basliklar: {} }, K);
  assert.equal(a.seviye, 'supheli'); assert.match(a.nedenler.join(' '), /çok benziyor/);
  a = P.postaAnaliz({ gonderen: { ad: 'Ziraat Bankası', adres: 'destek.ziraat@gmail.com' }, konu: 'Hesabınız askıya alındı', metin: 'Şifrenizi doğrulayın http://bit.ly/x',
    basliklar: { 'Authentication-Results': 'spf=softfail; dmarc=fail' } }, K);
  assert.equal(a.seviye, 'tehlikeli'); assert.ok(a.puan >= 60);
  a = P.postaAnaliz({ gonderen: { ad: 'Tedarikçi', adres: 'satis@tedarikci.com' }, konu: 'Bilgi', metin: 'Yeni IBAN numaramız aşağıdadır, ödemeleri bu hesaba yapınız.', basliklar: temizBaslik }, K);
  assert.equal(a.seviye, 'supheli'); assert.match(a.nedenler.join(' '), /telefonla/);
});
test('SpamAssassin işareti, engelli ve güvenilir listeler', () => {
  let a = P.postaAnaliz({ gonderen: { adres: 'x@reklam.net' }, konu: '***SPAM*** kazandınız', basliklar: { 'X-Spam-Status': 'Yes, score=9.1 required=5.0' } }, K);
  assert.equal(a.seviye, 'tehlikeli');
  a = P.postaAnaliz({ gonderen: { adres: 'biri@alt.kotu.com' }, basliklar: temizBaslik }, K);
  assert.equal(a.seviye, 'engelli'); assert.equal(P.karantinaMi(a), true);
  a = P.postaAnaliz({ gonderen: { adres: 'muhasebeci@ornekmali.com' }, metin: 'Yeni IBAN bilgimiz değişti', basliklar: { 'X-Spam-Status': 'Yes, score=6 required=5' } }, K);
  assert.equal(a.seviye, 'temiz'); assert.equal(a.guvenilir, true);
  a = P.postaAnaliz({ gonderen: { adres: 'muhasebeci@ornekmali.com' }, ekler: [{ ad: 'x.exe' }] }, K);
  assert.equal(a.seviye, 'tehlikeli');   // güvenilir gönderen de olsa program eki tehlikeli
});
test('htmldenMetin: betik atılır, bağlantı adresi görünür', () => {
  const t = P.htmldenMetin('<style>x{}</style><p>Merhaba<script>alert(1)</script></p><a href="http://kotu.site/giris">Bankanız</a>&amp;');
  assert.doesNotMatch(t, /alert|<|style/); assert.match(t, /Bankanız \[http:\/\/kotu\.site\/giris\]/); assert.match(t, /&/);
});

test('depolama anahtarı: Türkçe harf, boşluk ve özel karakter temizlenir', async () => {
  const { anahtarAdi } = await import('../js/posta-tarayici.js');
  assert.equal(anahtarAdi('STANDARD BANK ONSANYAPI HESAP NO YAZISI PORTEKİZCE VE İNGİLİZCE .pdf'),
    'STANDARD_BANK_ONSANYAPI_HESAP_NO_YAZISI_PORTEKIZCE_VE_INGILIZCE.pdf');
  assert.equal(anahtarAdi('Dekont (1) çğış.PDF'), 'Dekont_1_cgis.PDF');
  assert.match(anahtarAdi('é ñ ü.jpg'), /^[A-Za-z0-9._-]+$/);
  assert.equal(anahtarAdi(''), 'dosya');
});

/* ---------- 010: içerik taraması, sahte alan, bağlantı ve kategori ---------- */
// Küçük ZIP üretici (yalnız merkezi dizin; içerik sıkıştırılmaz)
function zip(dosyalar, sifreli = false) {
  const enc = new TextEncoder(), parca = [], merkez = []; let o = 0;
  for (const ad of dosyalar) {
    const a = enc.encode(ad), y = new Uint8Array(30 + a.length), v = new DataView(y.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(6, sifreli ? 1 : 0, true); v.setUint16(26, a.length, true); y.set(a, 30);
    const m = new Uint8Array(46 + a.length), w = new DataView(m.buffer);
    w.setUint32(0, 0x02014b50, true); w.setUint16(8, sifreli ? 1 : 0, true); w.setUint16(28, a.length, true); w.setUint32(42, o, true); m.set(a, 46);
    parca.push(y); merkez.push(m); o += y.length;
  }
  const mBoy = merkez.reduce((t, x) => t + x.length, 0), son = new Uint8Array(22), sv = new DataView(son.buffer);
  sv.setUint32(0, 0x06054b50, true); sv.setUint16(8, dosyalar.length, true); sv.setUint16(10, dosyalar.length, true); sv.setUint32(12, mBoy, true); sv.setUint32(16, o, true);
  const t = new Uint8Array(o + mBoy + 22); let i = 0; for (const x of [...parca, ...merkez, son]) { t.set(x, i); i += x.length; }
  return t;
}
test('virüs kontrolü: arşiv içinde program, şifreli arşiv, gizli makro, temiz arşiv', () => {
  const r = (ad, icerik) => P.ekRiski({ ad, icerik, ilkBaytlar: icerik.slice(0, 64) });
  assert.equal(r('dekont.zip', zip(['dekont.pdf', 'fatura.exe'])).risk, 'tehlikeli');
  assert.equal(r('dekont.zip', zip(['dekont.pdf'], true)).risk, 'tehlikeli');
  assert.equal(r('teklif.docx', zip(['word/document.xml', 'word/vbaProject.bin'])).risk, 'tehlikeli');
  assert.equal(r('dekontlar.zip', zip(['ocak.pdf', 'subat.pdf'])).risk, 'guvenli');
  assert.equal(r('belge.zip', zip(['ic.zip'])).risk, 'supheli');
});
test('virüs kontrolü: PDF komutu, RTF nesnesi, sahte giriş sayfası, virüs veritabanı', () => {
  assert.equal(P.ekRiski({ ad: 'a.pdf', icerik: bayt('%PDF-1.7 /OpenAction /Launch /F (cmd.exe)') }).risk, 'tehlikeli');
  assert.equal(P.ekRiski({ ad: 'a.pdf', icerik: bayt('%PDF-1.7 /OpenAction << /S /JavaScript >>') }).risk, 'supheli');
  assert.equal(P.ekRiski({ ad: 'a.pdf', icerik: bayt('%PDF-1.7 temiz') }).risk, 'guvenli');
  assert.equal(P.ekRiski({ ad: 'teklif.doc', icerik: bayt('{\\rtf1 {\\object\\objemb {\\objdata 0105}}}') }).risk, 'tehlikeli');
  assert.equal(P.ekRiski({ ad: 'giris.html', icerik: bayt('<html><form action="https://x.top/p"><input type="password"></form>') }).risk, 'tehlikeli');
  assert.equal(P.ekRiski({ ad: 'dekont.pdf', icerik: bayt('%PDF-1.7'), virus: { zararli: 12 } }).risk, 'tehlikeli');
});
test('sahte alan adı: banka taklidi, punycode, farklı uzantı, kendi alan; resmi alt alan temiz', () => {
  assert.match(P.sahteAlan('ziraatbankk.com.tr'), /çok benziyor/);
  assert.match(P.sahteAlan('xn--zraat-9va.com'), /yabancı harf/);
  assert.match(P.sahteAlan('vakifbank.com'), /uzantısı farklı/);
  assert.match(P.sahteAlan('germba1nsaat.com', ['germbainsaat.com']), /çok benziyor/);
  assert.equal(P.sahteAlan('bildirim.ziraatbank.com.tr'), null);
  assert.equal(P.sahteAlan('gmail.com'), null);
  const a = P.postaAnaliz({ gonderen: { ad: 'Germba İnşaat Muhasebe', adres: 'muhasebe.germba@gmail.com' }, konu: 'Acil ödeme', metin: 'Bugün acil ödeme yapılması gerekiyor', basliklar: temizBaslik }, K);
  assert.equal(a.seviye, 'supheli'); assert.match(a.nedenler.join(' '), /şirketimizin adını/); assert.match(a.nedenler.join(' '), /Acele ödeme/);
});
test('bağlantı kontrolü: görünen adres ile gidilen adres farklı', () => {
  const s = P.baglantiKontrol('<a href="https://giris-ziraatbank.top/x">https://www.ziraatbank.com.tr</a> <a href="https://www.sgk.gov.tr/">sgk.gov.tr</a>');
  assert.ok(s.some(x => /gösteriyor ama/.test(x))); assert.ok(s.some(x => /riskli uzantılı/.test(x))); assert.ok(!s.some(x => /sgk/.test(x)));
  const a = P.postaAnaliz({ gonderen: { ad: 'Banka', adres: 'x@ornek.com' }, html: '<a href="http://kotu.xyz">www.isbank.com.tr</a>', basliklar: temizBaslik }, K);
  assert.notEqual(a.seviye, 'temiz');
});
test('kategori: fatura, banka, resmi, şantiye, bildirim, birincil', () => {
  const k = (adres, konu = '', ad = '') => P.kategoriBul({ gonderen_adres: adres, konu, gonderen_ad: ad });
  assert.equal(k('efatura@edm.com.tr', 'e-Faturanız var'), 'fatura');
  assert.equal(k('ekstre@yapikredi.com.tr', 'Hesap özetiniz'), 'banka');
  assert.equal(k('bilgi@sgk.gov.tr', 'Bildirim'), 'resmi');
  assert.equal(k('satis@vitalbeton.com', 'Beton irsaliyesi ve teklif'), 'fatura');
  assert.equal(k('satis@demirci.com', 'Demir teklifi'), 'santiye');
  assert.equal(k('noreply@magaza.com', 'Büyük kampanya'), 'bildirim');
  assert.equal(k('ahmet@firma.com', 'Toplantı'), 'birincil');
});

test('EDM bildirim adresi taklit sayılmaz, benzerleri sayılır', () => {
  assert.equal(P.sahteAlan('f1.edmbilisim.com'), null);
  assert.ok(P.sahteAlan('edmbilisim.net'));
  assert.ok(P.sahteAlan('edmbillisim.com'));
  assert.ok(P.sahteAlan('edmbilisim.com.ornek.xyz') || P.postaAnaliz({ gonderen: { adres: 'a@edmbilisim.com.ornek.xyz' } }).puan > 0);
  const posta = (adres, spam) => P.postaAnaliz({ gonderen: { ad: 'EDM Bilişim', adres }, yanitla: 'teknik@edmbilisim.com.tr', konu: 'e-Faturanız var', metin: 'Faturanız ulaştı', basliklar: { 'X-Spam-Score': spam } });
  assert.equal(P.karantinaMi(posta('bildirim@f1.edmbilisim.com', '4.9')), false);
  assert.equal(P.karantinaMi(posta('bildirim@edmbilisim.net', '4.9')), true);
});
