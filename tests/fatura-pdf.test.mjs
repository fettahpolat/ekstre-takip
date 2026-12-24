import test from 'node:test';
import assert from 'node:assert/strict';
import { faturaPdfOku, bilinenleTamamla, edmBaglantisi } from '../js/fatura-pdf.js';
const ust = `DENEME BETON A.Ş.  e-FATURA
Vergi Dairesi: ÖRNEK
VKN: 1111111111
SAYIN  Özelleştirme No: TR1.2
ÖRNEK İNŞAAT LTD. ŞTİ.  Senaryo: TEMELFATURA
VKN: 2222222222  Fatura Tipi: SATIS
Fatura No: DEN2026000000007
Fatura Tarihi: 05-11-2026 14:20
ETTN: 0A0B0C0D-1111-2222-3333-444455556666
İrsaliye No: IRS2026000000123
1  C30 beton  40 m³  2.500,00 TL  %20,00  20.000,00 TL  100.000,00 TL
`;
const f = faturaPdfOku(ust + `Mal Hizmet Toplam Tutarı  100.000,00 TL
Toplam İskonto  0,00 TL
Not: vade 30 gün  Hesaplanan KDV(%20)  20.000,00 TL
Vergiler Dahil Toplam Tutar  120.000,00 TL
Ödenecek Tutar  120.000,00 TL`);

test('PDF fatura: numara, tarih, taraflar ve tutarlar', () => {
  assert.deepEqual([f.fatura_no, f.tarih, f.tip, f.ettn, f.satici, f.alici.vkn, f.alici.unvan], ['DEN2026000000007', '2026-11-05', 'SATIS', '0a0b0c0d-1111-2222-3333-444455556666', { vkn: '1111111111', unvan: 'DENEME BETON A.Ş.' }, '2222222222', 'ÖRNEK İNŞAAT LTD. ŞTİ.']);
  assert.deepEqual([f.matrah, f.kdv, f.tevkifat, f.toplam, f.odenecek, f.tutarli, f.para_birimi], [100000, 20000, 0, 120000, 120000, true, 'TRY']);
  assert.deepEqual([f.kdv_dagilim, f.irsaliyeler], [[{ oran: 20, matrah: 100000, kdv: 20000 }], ['IRS2026000000123']]);
});
test('PDF fatura: tevkifat, iskonto, iki oran, İngiliz yazımı ve alt satırdaki tutar', () => {
  const t = faturaPdfOku(ust + `Mal Hizmet Toplam Tutarı  1.100,00 TL\nToplam İskonto  100,00 TL\nHesaplanan KDV(%20)  200,00 TL\nHesaplanan KDV Tevkifat(%40)  80,00 TL\nTevkifata Tabi İşlem Üzerinden Hesaplanan KDV  200,00 TL\nVergiler Dahil Toplam Tutar  1.200,00 TL\nÖdenecek Tutar\n1.120,00 TL`);
  assert.deepEqual([t.matrah, t.kdv, t.tevkifat, t.odenecek, t.tutarli], [1000, 200, 80, 1120, true]);
  const i = faturaPdfOku(ust + `Mal Hizmet Toplam Tutarı  2,000.00 TL\nHesaplanan KDV(%10.0)  100.00 TL\nHesaplanan KDV(%20.0)  200.00 TL\nHesaplanan Ö.İLETİŞİM V.(%10)  50.00 TL\nVergiler Dahil Toplam Tutar  2,350.00 TL\nÖdenecek Tutar  2,350.00 TL`);
  assert.deepEqual([i.matrah, i.kdv, i.diger_vergi, i.odenecek, i.tutarli], [2000, 300, 50, 2350, true]);
});
test('PDF fatura: tutmayan toplam ve döviz işaretlenir, fatura olmayan okunmaz', () => {
  assert.equal(faturaPdfOku(ust + `Mal Hizmet Toplam Tutarı  100,00 TL\nHesaplanan KDV(%20)  20,00 TL\nVergiler Dahil Toplam Tutar  130,00 TL\nÖdenecek Tutar  130,00 TL`).tutarli, false);
  assert.equal(faturaPdfOku(ust + 'Ödenecek Tutar  130,00 USD').para_birimi, 'USD');
  assert.equal(faturaPdfOku('Dekont\nTutar 100,00 TL'), null);
});
test('PDF fatura: farklı etiketler tanınır, kısmi tahsilat şüpheli kalır', () => {
  const dene = s => { const x = faturaPdfOku(ust + s.join('\n')); return [x.matrah, x.kdv, x.tevkifat, x.odenecek, x.tutarli]; }, mal = 'Mal Hizmet Toplam Tutarı  1.000,00 TL', kdv = 'Hesaplanan KDV(%20)  200,00 TL', top = 'Vergiler Dahil Toplam Tutar  1.200,00 TL';
  assert.deepEqual(dene(['KDV Hariç Toplam Tutar  1.000,00 TL', kdv, 'KDV Dahil Toplam Tutar  1.200,00 TL', 'Ödenecek Tutar  1.200,00 TL']), [1000, 200, 0, 1200, true]);
  assert.deepEqual(dene([mal, 'Toplam Artırım  100,00 TL', 'Hesaplanan KDV(%20)  220,00 TL', 'Vergiler Dahil Toplam Tutar  1.320,00 TL', 'Ödenecek Tutar  1.320,00 TL']), [1100, 220, 0, 1320, true]);
  assert.deepEqual(dene([mal, kdv, 'Tevkifatlı KDV Tutarı  100,00 TL', top, 'Ödenecek Tutar  1.100,00 TL']), [1000, 200, 100, 1100, true]);
  assert.deepEqual(dene([mal, 'Hesaplanan KDV (1.000,00 x %20)  200,00 TL', top, 'Ödenecek Tutar  1.200,00 TL']), [1000, 200, 0, 1200, true]);
  assert.deepEqual(dene([mal, 'Vergiler Dahil Toplam Tutar  1.000,00 TL', 'Ödenecek Tutar  1.000,00 TL']), [1000, 0, 0, 1000, true]);   // KDV'siz (istisna)
  assert.equal(dene([mal, top, 'Ödenecek Tutar  1.200,00 TL'])[4], false);   // KDV satırı okunamadıysa
  assert.equal(dene([mal, kdv, top, 'Tahsilat Tutarı  500,00 TL', 'Ödenecek Tutar  700,00 TL'])[4], false);
});
test('PDF fatura: postadan bilinen yön ve firma öncelikli', () => {
  const g = bilinenleTamamla(f, [{ fatura_no: 'DEN2026000000007', yon: 'giden', karsi_vkn: '2222222222', karsi_unvan: 'Örnek İnşaat' }]);
  assert.deepEqual([g.yon, g.satici.vkn, g.alici], ['giden', '1111111111', { vkn: '2222222222', unvan: 'Örnek İnşaat' }]);
});
test('EDM bağlantısı: yalnız EDM adresi', () => {
  const y = '/fatura/ViewInvoice/1234567890/0a0b0c0d-1111-2222-3333-444455556666/efatura';
  assert.equal(edmBaglantisi(`tıklayın. [https://view.edmbilisim.com.tr${y}] -->`), 'https://view.edmbilisim.com.tr' + y);
  assert.equal(edmBaglantisi('https://view.edmbilisim.com.tr.kotu.com' + y), null);
});
