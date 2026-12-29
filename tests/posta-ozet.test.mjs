import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../js/posta-ozet.js';

const p = (id, tarih, a = {}) => ({ id, tarih: tarih + 'T09:00:00Z', gonderen_ad: 'Örnek', gonderen_adres: 'bilgi@ornek.com', konu: '', onizleme: '', klasor: 'INBOX', ekler: [], ...a });
const oz = (l, f = [], s = {}) => O.postaOzeti(l, f, { bugun: '2026-12-29', gun: 60, ...s });
const gaz = (id, t, tutar, a = {}) => p(id, t, { gonderen_adres: 'info@gaz.example', konu: 'Borç Bilgilendirme', onizleme: `000000001 numaralı sözleşme hesabınıza ait gecikme bedeli hariç 1 adet ${tutar} TL fatura borcunuz bulunmaktadır.`, ...a });

test('HTML kodları tek geçişte çözülür', () => {
  assert.equal(O.kodCoz('GE&#199;ER &#xC7; &amp;lt; &quot;a&quot;&nbsp;b'), 'GEÇER Ç &lt; "a" b');
  assert.equal(O.kodCoz(null), '');
});
test('tutar kuruş okunur; etiketli tutar önce gelir', () => {
  for (const [m, k] of [['5.446,00 TL', 544600], ['7,33 TL', 733], ['20.000 TL', 2000000], ['1.234,5 ₺', 123450], ['Aidat 5,00 TL Fatura Tutarı: 6.910,00 TL', 691000], ['tutar yok', null], ['12 TLX', null], [null, null]]) assert.equal(O.tutarOku(m), k, String(m));
});
test('son ödeme ve tebliğ tarihi; geçersiz gün okunmaz', () => {
  assert.equal(O.sonOdemeOku('Son Ödeme Tarihi: 28.12.2026'), '2026-12-28');
  assert.equal(O.sonOdemeOku('SON ÖDEME TARİHİ 28/12/2026'), '2026-12-28');
  assert.equal(O.sonOdemeOku('Son Ödeme Tarihi: 31.02.2026'), null);
  assert.equal(O.tebligOku('22/12/2026 tarihinde gönderilen belge 27/12/2026 tarihinde tebliğ edilmiştir'), '2026-12-27');
});
test('tür ayrımı', () => {
  const t = (a, f) => O.postaTuru(p('1', '2026-12-01', a), f);
  assert.equal(t({}, { yon: 'gelen' }), 'kesilen');
  assert.equal(t({}, { yon: 'giden' }), 'kestigim');
  assert.equal(t({ ekler: [{ ad: 'İHTARNAME.pdf' }] }), 'hukuki');
  assert.equal(t({ konu: 'Davacı vekili dilekçesi' }), 'hukuki');
  assert.equal(t({ konu: 'Açılışa davetlisiniz, davetiye ekte' }), 'diger');
  assert.equal(t({ konu: 'Tebliğ bilgilendirme', gonderen_adres: 'x@kurum.gov.tr' }), 'tebligat');
  assert.equal(t({ konu: 'Tebliğ bilgilendirme', gonderen_adres: 'x@kurum-gov.tr.example' }), 'diger');
  assert.equal(t({ konu: 'Beyannameler', onizleme: '11/2026 dönemi tahakkuku' }), 'vergi');
  assert.equal(t({ konu: 'İhlalli Geçiş Bildirimi' }), 'borc');
  assert.equal(t({ onizleme: 'Faturanız düzenlenmiş. Fatura Tutarı: 10,00 TL Son Ödeme Tarihi: 28.12.2026' }), 'borc');
  assert.equal(t({ konu: 'e-Faturanız var - AAA - ÖRNEK A.Ş.' }), 'kesilen');
  assert.equal(t({ konu: 'Borç yapılandırma kampanyası: hemen kredi' }), 'diger');
  assert.equal(t({ kategori: 'banka', konu: 'Hesap özeti' }), 'banka');
});
test('gönderilen, taslak, çöp ve süre dışı postalar listeye girmez; gün sınırı dahildir; girdi değişmez', () => {
  const l = [p('a', '2026-12-01'), p('b', '2026-12-01', { gonderildi: true }), p('c', '2026-12-01', { klasor: 'INBOX.Sent' }), p('d', '2026-12-01', { klasor: 'INBOX.Trash' }), p('e', '2026-12-01', { cop: '2026-12-02' }), p('f', '2026-12-01', { taslak: {} }),
    p('g', '2026-10-30'), p('h', '2026-10-29'), p('i', '2026-12-05')], once = structuredClone(l);
  assert.deepEqual(oz(l).map(x => x.id), ['i', 'a', 'g']);
  assert.deepEqual(l, once);
});
test('gün Türkiye saatine göre', () => assert.equal(oz([{ ...p('a', '2026-12-01'), tarih: '2026-12-01T22:30:00Z' }])[0].tarih, '2026-12-02'));
test('faturada tutar kayıttan gelir; yoksa boş kalır', () => {
  const l = [p('a', '2026-12-01', { konu: 'e-Faturanız var' }), p('b', '2026-12-02', { konu: 'e-Faturanız var' }), p('c', '2026-12-03', { konu: 'e-Faturanız var - AAA1 - ÖRNEK YAPI A.Ş.' })];
  const r = oz(l, [{ posta_id: 'a', yon: 'gelen', fatura_no: 'X1', karsi_unvan: 'Deneme Ltd', odenecek: '1200.10' }, { posta_id: 'b', yon: 'gelen', fatura_no: 'X2', karsi_unvan: 'Deneme Ltd', odenecek: null }]);
  assert.deepEqual(r.map(x => [x.kimden, x.tutar]), [['ÖRNEK YAPI A.Ş.', null], ['Deneme Ltd', null], ['Deneme Ltd', 120010]]);
  assert.deepEqual(O.ozetSayilari(r).kesilen, { adet: 3, tutar: 120010, tutarsiz: 2 });
});
test('aynı borç hatırlatması tek satır; yeni borç gelince öncekiler tutara girmez', () => {
  const r = oz([gaz('1', '2026-11-24', '4.764,00'), gaz('2', '2026-11-29', '4.764,00'), gaz('3', '2026-12-22', '5.446,00'), gaz('4', '2026-12-27', '5.446,00')]);
  assert.deepEqual(r.map(x => [x.id, x.tekrar, x.eski]), [['4', 2, false], ['2', 2, true]]);
  assert.deepEqual(O.ozetSayilari(r).borc, { adet: 2, tutar: 544600, tutarsiz: 0 });
});
test('numarası olmayan ayrı faturalar birleştirilmez; günü geçen işaretlenir', () => {
  const e = (id, t) => p(id, '2026-12-17', { onizleme: `Fatura Tutarı: ${t} TL Son Ödeme Tarihi: 28.12.2026` });
  const r = oz([e('1', '210,00'), e('2', '210,00'), p('3', '2026-12-18', { onizleme: 'Fatura Tutarı: 5,00 TL Son Ödeme Tarihi: 29.12.2026' })]);
  assert.equal(r.length, 3);
  assert.deepEqual(r.map(x => x.gecikti), [false, true, true]);
});
test('aynı tebligat belgesi tek satır, farklı belge ayrı', () => {
  const t = (id, g, no) => p(id, g, { gonderen_adres: 'x@kurum.gov.tr', konu: `Tebliğ Bilgilendirme - BELGE NO[${no}]`, onizleme: '27/12/2026 tarihinde tebliğ edilmiştir' });
  const r = oz([t('1', '2026-12-22', 'A1'), t('2', '2026-12-27', 'A1'), t('3', '2026-12-24', 'B2')]);
  assert.deepEqual(r.map(x => [x.id, x.tekrar, x.teblig]), [['2', 2, '2026-12-27'], ['3', 1, '2026-12-27']]);
});
test('karantina ve ekler', () => {
  const r = oz([p('1', '2026-12-01', { klasor: 'INBOX.Karantina', ekler: [{ ad: 'a.pdf', belge_id: 'b1' }, { ad: 'logo.png', belge_id: 'b2', satir_ici: true }, { ad: 'c.zip' }] })])[0];
  assert.equal(r.karantina, true);
  assert.deepEqual(r.belgeler, [{ id: 'b1', ad: 'a.pdf' }]);
});
