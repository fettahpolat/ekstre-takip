import test from 'node:test';
import assert from 'node:assert/strict';
import { ublOku } from '../js/fatura.js';
import { kdvRaporu, kdvYili, yasalTakvim } from '../js/kdv.js';
import { malzemeSatirlari, malzemeOzeti } from '../js/malzeme.js';
import { firmalar, kalemOner, ara } from '../js/firma.js';
import { ayFisleri } from '../js/isletme-hesap.js';
import { maliyetKalemi } from '../js/butce.js';
import { sonrakiIsGunu } from '../js/engine.js';

// Uydurma veriler
const vergi = (kod, oran, matrah, tutar) => `<cac:TaxSubtotal><cbc:TaxableAmount currencyID="TRY">${matrah}</cbc:TaxableAmount><cbc:TaxAmount currencyID="TRY">${tutar}</cbc:TaxAmount><cbc:Percent>${oran}</cbc:Percent><cac:TaxCategory><cac:TaxScheme><cbc:Name>V</cbc:Name><cbc:TaxTypeCode>${kod}</cbc:TaxTypeCode></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal>`;
const xml = (vergiler, { stopaj = '', satir = '' } = {}) => `<Invoice xmlns:cac="a" xmlns:cbc="b"><cbc:ID>DEN1</cbc:ID><cbc:IssueDate>2026-11-05</cbc:IssueDate><cac:TaxTotal><cbc:TaxAmount currencyID="TRY">999</cbc:TaxAmount>${vergiler}</cac:TaxTotal>${stopaj}<cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount currencyID="TRY">1000</cbc:TaxExclusiveAmount><cbc:PayableAmount currencyID="TRY">1300</cbc:PayableAmount></cac:LegalMonetaryTotal>${satir}</Invoice>`;

test('ublOku: elektrik ve telefon faturasında yalnız 0015 KDV sayılır, öteki vergiler ayrılır', () => {
  const u = ublOku(xml(vergi('4080', 10, 1000, '100.00') + vergi('0015', 20, 1000, '200.00') + vergi('0015', 10, 50, '5.00')));
  assert.deepEqual([u.kdv, u.diger_vergi, u.tevkifat], [205, 100, 0]);
  assert.deepEqual(u.kdv_dagilim, [{ oran: 20, matrah: 1000, kdv: 200 }, { oran: 10, matrah: 50, kdv: 5 }]);
});

test('ublOku: tevkifat ve fatura satırları', () => {
  const satir = '<cac:InvoiceLine><cbc:ID>1</cbc:ID><cbc:InvoicedQuantity unitCode="MTQ">10.5</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="TRY">1000.00</cbc:LineExtensionAmount><cac:Item><cbc:Name>Hazır beton C30 &amp; pompa</cbc:Name></cac:Item><cac:Price><cbc:PriceAmount currencyID="TRY">100.00</cbc:PriceAmount></cac:Price></cac:InvoiceLine>';
  const u = ublOku(xml(vergi('0015', 20, 1000, 200), { stopaj: `<cac:WithholdingTaxTotal><cbc:TaxAmount currencyID="TRY">80.00</cbc:TaxAmount>${vergi('601', 40, 200, 80)}</cac:WithholdingTaxTotal>`, satir }));
  assert.deepEqual([u.kdv, u.tevkifat, u.diger_vergi], [200, 80, 0]);
  assert.deepEqual(u.satirlar, [{ ad: 'Hazır beton C30 & pompa', miktar: 10.5, birim: 'm³', birim_fiyat: 100, tutar: 1000 }]);
});

const F = (o) => ({ yon: 'gelen', durum: 'dosya', tarih: '2026-11-05', para_birimi: 'TRY', matrah: 1000, kdv: 200, odenecek: 1200, karsi_unvan: 'Deneme Beton', ...o });
test('kdvRaporu: hesaplanan, indirilecek, tevkifat, fiş, tutarsız ve dövizli', () => {
  const l = [F({ tevkifat: 80 }), F({ yon: 'giden', matrah: 5000, kdv: 1000, tevkifat: 400 }), F({ kdv: null }), F({ para_birimi: 'USD', kdv: null }), F({ durum: 'yok' }), F({ tarih: '2026-10-30' }), F({ tarih: null, bildirim_tarihi: '2026-11-09', kdv: null })];
  const r = kdvRaporu(l, { ay: '2026-11', devreden: 50.1, fisler: [{ kdv: 10.1, matrah: 101, oran: 10 }] });
  assert.deepEqual([r.hesaplanan, r.indirilecek, r.fisKdv, r.kdv2, r.odenecek, r.sonrakiDevreden], [600, 210.1, 10.1, 80, 339.8, 0]);
  assert.deepEqual([r.tutarsiz.length, r.dovizli.length], [2, 1]);
  assert.deepEqual(r.oranlar, { gelen: [{ oran: 20, matrah: 1000, kdv: 200 }, { oran: 10, matrah: 101, kdv: 10.1 }], giden: [{ oran: 20, matrah: 5000, kdv: 1000 }] });
});

test('kdvYili: devreden aydan aya geçer', () => {
  const y = kdvYili([F({ tarih: '2026-01-10' }), F({ yon: 'giden', tarih: '2026-02-10', kdv: 350, matrah: 1750 })], { yil: '2026', devreden: 100 });
  assert.equal(y.length, 12);
  assert.deepEqual([y[0].sonrakiDevreden, y[1].devreden, y[1].odenecek, y[2].devreden], [300, 300, 50, 0]);
});

test('ayFisleri: faturalı, gayri resmi ve oransız kayıt fiş sayılmaz', () => {
  const h = o => ({ tarih: '2026-11-03', tur: 'pesin', kategori: 'Nalbur', kdv_orani: 20, tutar: 120, ...o });
  const l = ayFisleri([h({}), h({ fatura_id: 'F' }), h({ fatura_turu: 'gayri_resmi' }), h({ kdv_orani: null }), h({ tarih: '2026-12-01' })], '2026-11');
  assert.deepEqual(l.map(x => [x.matrah, x.kdv, x.oran]), [[100, 20, 20]]);
});

test('yasalTakvim: hafta sonu iş gününe kayar, geçici vergi yalnız üç ayda', () => {
  const g = t => sonrakiIsGunu(t, []);
  assert.deepEqual(yasalTakvim('2026-12', g).map(x => [x.tur, x.tarih, x.donem]), [['kdv2', '2026-12-25', '2026-11'], ['muhtasar', '2026-12-28', '2026-11'], ['kdv', '2026-12-28', '2026-11']]);
  assert.deepEqual(yasalTakvim('2026-08', g).filter(x => x.tur === 'gecici').map(x => [x.tarih, x.donem]), [['2026-08-17', '2026 2. dönem']]);
  assert.equal(yasalTakvim('2027-01', g)[0].donem, '2026-12');
});

test('malzemeOzeti: ad ve birime göre toplar, fiyat değişimi ve en ucuz firma', () => {
  const s = (ad, miktar, tutar, birim = 'm³') => ({ ad, miktar, tutar, birim });
  const l = malzemeSatirlari([
    F({ id: '1', tarih: '2026-09-01', santiye_id: 'S', satirlar: [s('C30 Beton', 10, 1000), s('Pompa', 0, 5)] }), F({ id: '2', tarih: '2026-11-01', satirlar: [s('c30  beton.', 0.1, 12)] }),
    F({ id: '3', tarih: '2026-10-01', karsi_unvan: 'Öteki', satirlar: [s('C30 BETON', 0.2, 18)] }), F({ yon: 'giden', satirlar: [s('C30 Beton', 1, 1)] }), F({ tip: 'IADE', satirlar: [s('C30 Beton', 1, 1)] }), F({ satirlar: null })]);
  assert.equal(l.length, 3);
  const [o] = malzemeOzeti(l, { ara: 'beton c30' });
  assert.deepEqual([o.ad, o.miktar, o.tutar, o.ilkFiyat, o.sonFiyat, o.degisim], ['c30  beton.', 10.3, 1030, 100, 120, 20]);
  assert.deepEqual(o.enUcuz, { firma: 'Öteki', birimFiyat: 90, tarih: '2026-10-01' });
  assert.deepEqual([o.firmalar.map(f => f.firma), o.satirlar.map(x => x.fatura_id)], [['Öteki', 'Deneme Beton'], ['2', '3', '1']]);
  assert.equal(malzemeOzeti(l, { ara: 'demir' }).length, 0);
});

test('firmalar ve kalemOner: toplama, cari eşleşmesi, öneri', () => {
  const f = firmalar([F({ id: '1', karsi_vkn: '1', santiye_id: 'S' }), F({ id: '2', karsi_unvan: 'DENEME BETON', odenecek: null }), F({ karsi_unvan: 'Öteki', cari_id: 'C2' }), F({ yon: 'giden' })], [{ id: 'C1', ad: 'Başka ad', vkn: '1' }, { id: 'C2', ad: 'X' }]);
  assert.deepEqual(f.map(x => [x.adet, x.bagsiz, x.tutarsiz, x.toplam, x.cari?.id]), [[2, 1, 1, 1200, 'C1'], [1, 1, 0, 1200, 'C2']]);
  assert.deepEqual(['ÖRNEK BETON VE LOJİSTİK A.Ş.', 'DENEME ELEKTRİK PERAKENDE SATIŞ A.Ş.', 'ÖRNEK TELEKOMÜNİKASYON A.Ş.', 'DENEME KALİTE KONTROL LABORATUVARI', 'ABC'].map(kalemOner), ['Beton', 'Elektrik ve su', 'İletişim', 'Yapı denetim', '']);
});

test('maliyetKalemi: faturadan gelen kayıt firmanın gider kalemine girer, elle girilen kategori önceliklidir', () => {
  assert.equal(maliyetKalemi({ tur: 'borc' }, { tur: 'tedarikci', gider_kalemi: 'Beton' }), 'Beton');
  assert.equal(maliyetKalemi({ tur: 'borc', kategori: 'Demir' }, { tur: 'tedarikci', gider_kalemi: 'Beton' }), 'Demir');
});

test('ara: ad, numara ve tutarla bulur', () => {
  const v = { cariler: [{ id: 'C', ad: 'Işık Yapı' }], faturalar: [F({ fatura_no: 'ABC2026', odenecek: 12500 })], cekler: [{ cari_id: 'C', cek_no: '77', tutar: 12500 }], cari_hareketleri: [] };
  const a = m => ara(v, m, { cariAdi: () => 'Işık Yapı' }).map(x => x.tur);
  assert.deepEqual([a('ışık'), a('abc2026'), a('12.500,00'), a('x'), a('yok böyle')], [['Cari', 'Çek'], ['Fatura'], ['Fatura', 'Çek'], [], []]);
});

test('firmalar: adı iki türlü yazılmış aynı vergi numarası tek firmadır, tam ad seçilir', () => {
  const f = firmalar([F({ karsi_vkn: '9', karsi_unvan: 'ÖRNEK YAPI MALZEMELERİ SANAYİ ANONİM ..' }), F({ karsi_vkn: '9', karsi_unvan: 'ÖRNEK YAPI MALZEMELERİ A.Ş.' }), F({ karsi_unvan: 'ÖRNEK YAPI MALZEMELERİ A.Ş.' })], []);
  assert.deepEqual([f.length, f[0].adet, f[0].unvan], [1, 3, 'ÖRNEK YAPI MALZEMELERİ A.Ş.']);
});
