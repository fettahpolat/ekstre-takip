import test from 'node:test'; import assert from 'node:assert/strict';
import { kartGizle, metinHazirla, aramaKelimeleri, metinDosyasi, icerikEslesir } from '../js/dosya-metin.js';

test('içerik arama: kart numarası saklanmaz, referans ve IBAN durur', () => {
  const deneme = '4' + '1'.repeat(15), bozuk = '4' + '1'.repeat(14) + '2';   // ödeme kuruluşlarının yayımladığı deneme numarası
  assert.equal(kartGizle(`Kart ${deneme.replace(/(.{4})(?=.)/g, '$1 ')} tutar`), 'Kart **** **** **** 1111 tutar');
  assert.equal(kartGizle('no ' + bozuk), 'no ' + bozuk);
  assert.equal(kartGizle('Sorgu 1234567890123456'), 'Sorgu 1234567890123456');
  assert.ok(!/4111|123/.test(metinHazirla('BANKA\n4111\n1111\n1111\n1111\nSKT 04/30\nCVV 123')));
});
test('içerik arama: tutar her yazılışıyla aranır, tarih bozulmaz', () => {
  assert.deepEqual(aramaKelimeleri('12500')[0].split('|').sort(), ['12,500', '12.500', '12500']);
  assert.ok(aramaKelimeleri('12.500,00')[0].split('|').includes('12500,00'));
  assert.ok(aramaKelimeleri('1.250.000')[0].split('|').includes('1250000'));
  assert.deepEqual(aramaKelimeleri('22.12.2026 Çelik|İş'), ['22.12.2026', 'celik', 'is']);
});
test('içerik arama: dosya satırları', () => {
  const o = 'a'.repeat(64);
  assert.deepEqual(metinDosyasi(`{"ozet":"${o}","metin":" a \\n b"}\n\n{"ozet":"x","metin":"y"}`), [{ ozet: o, metin: 'a b' }]);
  assert.throws(() => metinDosyasi('{bozuk'));
});
test('içerik arama: işaretlenen yerde aranır', () => {
  const b = { ara: 'dekont.pdf', ek: { tur: 'application/pdf' } }, hepsi = { mesaj: true, belge: true, resim: true }, t = 'Alıcı: DENEME İNŞAAT Tutar: 12.500,00 TL';
  assert.match(icerikEslesir(b, t, aramaKelimeleri('insaat 12500'), hepsi).parca, /İNŞAAT/);
  assert.equal(icerikEslesir(b, t, aramaKelimeleri('insaat'), { ...hepsi, belge: false }), null);
  assert.equal(icerikEslesir(b, t, aramaKelimeleri('dekont'), { ...hepsi, mesaj: false }), null);
  assert.equal(icerikEslesir(b, t, aramaKelimeleri('dekont'), hepsi).parca, null);
  assert.equal(icerikEslesir({ ek: { tur: 'image/jpeg' } }, t, aramaKelimeleri('insaat'), { ...hepsi, resim: false }), null);
});
