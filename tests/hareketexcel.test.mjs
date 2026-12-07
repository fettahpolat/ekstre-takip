import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
globalThis.window = globalThis;
// Tarayıcı paketi: tarayıcıdaki gibi genel kapsamda çalıştırılır (window.ExcelJS tanımlanır)
try { vm.runInThisContext(readFileSync(new URL('../vendor/exceljs.min.js', import.meta.url), 'utf8')); } catch (e) { globalThis.ExcelJS = undefined; }
const H = await import('../js/hareketexcel.js');

const kart = { id: 'k1', banka: 'Garanti', ad: 'Bonus', son4: '1234', tur: 'kart' };
const kart2 = { id: 'k2', banka: 'Akbank', ad: 'Bonus', son4: '9999', tur: 'kart' };   // aynı ad: yalnız ad belirsiz
const veriBos = () => ({ hesaplar: [kart, kart2], para_hareketleri: [] });
async function dosya(satirlar) {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Hareketler');
  ws.addRow(H.KOLONLAR); satirlar.forEach(s => ws.addRow(s));
  return await wb.xlsx.writeBuffer();
}
const sat = (o = {}) => { const d = { no: 'W-1', tarih: '03.11.2026', saat: '14:05', tutar: '20.000,00', kim: 'Şirket sahibi', nasil: 'Havale', kime: 'Kart borcuna', ne: 'Kart borcu', kart: H.kartAdi(kart), taraf: 'Ahmet', sant: 'Esenyurt', acik: 'Kasım', wp: '20.000 TL', ek: 'dekont-12.pdf', ref: 'REF1', ...o };
  return [d.no, d.tarih, d.saat, d.tutar, d.kim, d.nasil, d.kime, d.ne, d.kart, d.taraf, d.sant, d.acik, d.wp, d.ek, d.ref]; };

test('Excel şablonu: doğru satır hazır olur, alanlar eşlenir', { skip: !globalThis.ExcelJS && 'exceljs yüklenemedi' }, async () => {
  const r = await H.sablonOku(await dosya([sat()]), veriBos());
  assert.equal(r.hatalar.length, 0); assert.equal(r.hazir.length, 1);
  const h = r.hazir[0].hareket;
  assert.deepEqual([h.tarih, h.saat, h.tutar, h.kim, h.nasil, h.kime, h.ne_icin, h.hesap_id, h.kayit_no, h.yontem], ['2026-11-03', '14:05', 20000, 'sahip', 'havale', 'kart', 'kart_borcu', 'k1', 'W-1', 'excel']);
  assert.equal(r.hazir[0].ekAd, 'dekont-12.pdf');
});
test('Excel şablonu: hatalar satır satır bildirilir', { skip: !globalThis.ExcelJS && 'exceljs yüklenemedi' }, async () => {
  const r = await H.sablonOku(await dosya([sat({ no: 'A', tarih: '31.02.2026' }), sat({ no: 'B', kim: 'Kimse' }), sat({ no: 'C', kart: '' }), sat({ no: 'D', kart: 'Bonus' }), sat({ no: 'E', tutar: '-5' }), sat({ no: 'F', nasil: 'Nakit' /* referans var */ })]), veriBos());
  assert.equal(r.hatalar.length, 6);
  assert.match(r.hatalar[0], /satır 2.*Geçersiz tarih/); assert.match(r.hatalar[1], /satır 3.*Kim ödedi/); assert.match(r.hatalar[2], /satır 4.*hangi kart/);
  assert.match(r.hatalar[3], /satır 5.*belirsiz/); assert.match(r.hatalar[4], /satır 6.*Tutar/); assert.match(r.hatalar[5], /satır 7.*referans/);
});
test('Excel şablonu: aynı kayıt no atlanır, dosya içinde tekrar hata, benzer hareket şüpheli', { skip: !globalThis.ExcelJS && 'exceljs yüklenemedi' }, async () => {
  const v = veriBos(); v.para_hareketleri = [{ id: 'x', kayit_no: 'W-1', tarih: '2026-10-01', tutar: 5, kim: 'siz', kime: 'satici' },
    { id: 'y', tarih: '2026-11-03', tutar: 20000, kim: 'sahip', kime: 'kart', hesap_id: 'k1' }];
  const r = await H.sablonOku(await dosya([sat({ no: 'W-1' }), sat({ no: 'W-9', ref: '' }), sat({ no: 'W-9', ref: '', tutar: '1' })]), v);
  assert.equal(r.atlanan.length, 1); assert.equal(r.supheli.length, 1); assert.equal(r.hatalar.length, 1);
  assert.match(r.hatalar[0], /ikinci kez/); assert.match(r.supheli[0].neden, /Aynı gün/);
});
test('Excel şablonu: tarih ve saat hücre türleri (Date, sayı)', { skip: !globalThis.ExcelJS && 'exceljs yüklenemedi' }, async () => {
  const s = sat(); s[1] = new Date(Date.UTC(2026, 10, 3)); s[2] = 0.5;     // 12:00
  const r = await H.sablonOku(await dosya([s]), veriBos());
  assert.equal(r.hatalar.length, 0, r.hatalar.join()); assert.equal(r.hazir[0].hareket.tarih, '2026-11-03'); assert.equal(r.hazir[0].hareket.saat, '12:00');
});
test('Excel şablonu: yanlış dosya ve eksik sütun reddedilir', { skip: !globalThis.ExcelJS && 'exceljs yüklenemedi' }, async () => {
  const wb = new ExcelJS.Workbook(); wb.addWorksheet('Baska');
  await assert.rejects(H.sablonOku(await wb.xlsx.writeBuffer(), veriBos()), /Hareketler/);
  const wb2 = new ExcelJS.Workbook(); wb2.addWorksheet('Hareketler').addRow(['Tarih']);
  await assert.rejects(H.sablonOku(await wb2.xlsx.writeBuffer(), veriBos()), /sütun eksik/);
});
