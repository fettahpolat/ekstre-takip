import test from 'node:test';
import assert from 'node:assert/strict';
import { silinenler, silinenOzet } from '../js/silinenler.js';
const g = (id, zaman, tablo, eski = {}, islem = 'sil') => ({ id, zaman, tablo, kayit_id: 'k' + id, islem, eski: { id: 'k' + id, ...eski } });

test('Silinenler: birlikte silinen tek satır, otomatik cari satırı ve geri gelen görünmez', () => {
  const l = [g(9, 'T3', 'cari_hareketleri', { kaynak: 'cek:1' }), g(8, 'T3', 'cekler', { tutar: 10 }), g(7, 'T2', 'taksitler'), g(6, 'T2', 'taksitler'), g(5, 'T2', 'daireler'), g(4, 'T1', 'cariler'), g(3, 'T0', 'cari_hareketleri', { kaynak: 'yevmiye:x' }), g(2, 'T0b', 'cariler', {}, 'guncelle')];
  assert.deepEqual(silinenler(l, (t, id) => id === 'k4').map(x => [x.id, x.tablo, x.ek]), [[8, 'cekler', 0], [5, 'daireler', 2], [3, 'cari_hareketleri', 0]]);
});
test('Silinen kaydın özeti', () => {
  const ad = { cariAdi: () => 'Deneme Usta', santiyeAdi: () => 'A', tl: x => x.toFixed(2), tr: t => t.split('-').reverse().join('.') };
  assert.equal(silinenOzet({ eski: { vade: '2026-12-31', cari_id: 'c', tutar: 0 } }, ad), '31.12.2026 · Deneme Usta · 0.00 TL');
});
