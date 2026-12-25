import test from 'node:test';
import assert from 'node:assert/strict';
import { irsaliyeEsle, miktarFarki } from '../js/irsaliye.js';
import { ublOku } from '../js/fatura.js';
import { denetle } from '../js/denetim.js';

const f = { yon: 'gelen', cari_id: 'b', irsaliyeler: ['ABC2026000000123', 'XYZ2026000000456', 'KLM2026000000456'] };
const t = (id, irsaliye_no, ek = {}) => ({ id, cari_id: 'b', irsaliye_no, ...ek });

test('İrsaliye: tam numara ve sahada yazılan son haneler eşleşir', () => {
  const l = [t(1, 'abc-2026 000000123'), t(2, '00123'), t(3, '123'), t(4, '456'), t(5, '23'), t(6, ''), t(7, '123', { cari_id: 'c' }), t(8, '123', { fatura_id: 'x' })];
  assert.deepEqual(irsaliyeEsle(f, l).map(x => x.id), [1, 2, 3]);   // 456 iki irsaliyeye uyuyor, 23 çok kısa
  assert.deepEqual(irsaliyeEsle({ ...f, yon: 'giden' }, l), []);
  assert.deepEqual(irsaliyeEsle({ yon: 'gelen', cari_id: 'b' }, l), []);
});

test('Miktar farkı: ton kiloya çevrilir, yalnız ortak birimler karşılaştırılır', () => {
  assert.deepEqual(miktarFarki({ satirlar: [{ miktar: 120, birim: 'm³' }, { miktar: 2, birim: 'adet' }] }, [{ miktar: 60.5, birim: 'm3' }, { miktar: 51.5, birim: 'm3' }]),
    [{ birim: 'm³', faturada: 120, sahada: 112, fark: 8, yuzde: 6.7 }]);
  assert.deepEqual(miktarFarki({ satirlar: [{ miktar: 12500, birim: 'kg' }] }, [{ miktar: 12.5, birim: 'ton' }])[0].fark, 0);
  assert.deepEqual(miktarFarki({}, [{ miktar: 1, birim: 'kg' }]), []);
});

test('Fatura XML: irsaliye numaraları okunur', () => {
  const xml = '<Invoice><cbc:ID>DEN1</cbc:ID><cac:DespatchDocumentReference><cbc:ID>ABC2026000000123</cbc:ID><cbc:IssueDate>2026-11-02</cbc:IssueDate></cac:DespatchDocumentReference><cac:DespatchDocumentReference><cbc:ID>ABC2026000000124</cbc:ID></cac:DespatchDocumentReference><cac:InvoiceLine><cbc:ID>1</cbc:ID></cac:InvoiceLine></Invoice>';
  assert.deepEqual(ublOku(xml).irsaliyeler, ['ABC2026000000123', 'ABC2026000000124']);
  assert.equal(ublOku(xml).fatura_no, 'DEN1');
});

test('28. ve 29. kural: çift borç ve fazla faturalanan miktar', () => {
  const v = { cariler: [{ id: 'b', ad: 'Deneme Beton' }],
    faturalar: [{ id: 'f', yon: 'gelen', durum: 'islendi', cari_id: 'b', fatura_no: 'DEN1', tarih: '2026-12-10', satirlar: [{ miktar: 120, birim: 'm³' }] }],
    tesellum: [{ id: 1, cari_id: 'b', tarih: '2026-12-05', malzeme: 'C30', tutar: 700, cariye_yaz: true }, { id: 2, cari_id: 'b', tarih: '2026-12-05', malzeme: 'C30', miktar: 100, birim: 'm3', fatura_id: 'f' }, { id: 3, cari_id: 'b', tarih: '2026-10-01', malzeme: 'eski', tutar: 5, cariye_yaz: true }] };
  const b = denetle(v, '2026-12-20').map(x => x.baslik);
  assert.ok(b.includes('1 teslimat hem irsaliyeyle hem faturayla borç yazılmış olabilir'));
  assert.ok(b.includes('1 faturada sahada alınandan fazla miktar yazıyor'));
});
