import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/cari.js';

const H = [
  { id: 1, santiye_id: 'S1', cari_id: 'A', tarih: '2026-12-01', tur: 'borc', tutar: 10200 },
  { id: 2, santiye_id: 'S1', cari_id: 'A', tarih: '2026-12-03', tur: 'odeme', tutar: 5000.1 },
  { id: 3, santiye_id: 'S2', cari_id: 'A', tarih: '2026-11-20', tur: 'borc', tutar: 0.1 },
  { id: 4, santiye_id: 'S2', cari_id: 'B', tarih: '2026-12-02', tur: 'borc', tutar: 0.2 },
  { id: 5, santiye_id: 'S1', cari_id: 'B', tarih: '2026-12-02', tur: 'odeme', tutar: 300 },
];
test('toplam: kuruş hatası olmadan', () => {
  assert.deepEqual(C.toplam(C.suz(H, { santiyeId: 'S2' })), { borc: 0.3, odeme: 0, kalan: 0.3, adet: 2 });
  assert.deepEqual(C.toplam(C.suz(H, { santiyeId: 'S1', cariId: 'A' })), { borc: 10200, odeme: 5000.1, kalan: 5199.9, adet: 2 });
});
test('grupla: cari ve şantiye bazında', () => {
  const c = C.grupla(H, 'cari_id');
  assert.deepEqual(c.map(x => [x.id, x.kalan]), [['A', 5200], ['B', -299.8]]);   // B'ye fazla ödenmiş: eksi kalan
  assert.deepEqual(C.grupla(H, 'santiye_id').map(x => [x.id, x.kalan]), [['S1', 4899.9], ['S2', 0.3]]);
});
test('kumulatif: tarih sırası ve yürüyen bakiye', () => {
  const k = C.kumulatif(C.suz(H, { cariId: 'A' }));
  assert.deepEqual(k.map(x => [x.id, x.bakiye]), [[3, 0.1], [1, 10200.1], [2, 5200]]);
});
test('dogrula', () => {
  assert.equal(C.dogrula({ santiye_id: 'S1', cari_ad: 'Usta', tarih: '2026-12-01', tur: 'borc', tutar: 5 }).length, 0);
  assert.equal(C.dogrula({ tur: 'x', tutar: 0 }).length, 5);
});
