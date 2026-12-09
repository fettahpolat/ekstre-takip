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
