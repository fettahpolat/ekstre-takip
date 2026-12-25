import test from 'node:test';
import assert from 'node:assert/strict';
import { yaslandir, borcYaslari, aylikOzet, kurulumAdimlari } from '../js/patron.js';
const B = '2026-12-31', h = (tarih, tur, tutar, o = {}) => ({ tarih, tur, tutar, cari_id: 'C', santiye_id: 'S', ...o });

test('yaslandir: ödeme en eski borcu kapatır, sıra tarihe göredir', () => {
  assert.deepEqual(yaslandir([h('2026-12-15', 'borc', 50000.1), h('2026-09-01', 'borc', 100000), h('2026-12-20', 'odeme', 60000), h('2026-12-01', 'pesin', 999)], B),
    { yon: 'borc', kalan: 90000.1, gun30: 50000.1, gun60: 0, gun90: 0, ustu: 40000, enEski: '2026-09-01' });
});
test('yaslandir: alacak, kapalı hesap, gün sınırları ve ileri tarih', () => {
  assert.deepEqual(yaslandir([h('2026-11-15', 'satis', 100), h('2026-12-01', 'tahsilat', 30)], B), { yon: 'alacak', kalan: 70, gun30: 0, gun60: 70, gun90: 0, ustu: 0, enEski: '2026-11-15' });
  assert.equal(yaslandir([h('2026-11-15', 'borc', 0.3), h('2026-12-01', 'odeme', 0.1), h('2026-12-01', 'odeme', 0.2)], B).yon, 'kapali');
  const s = yaslandir([h('2026-12-01', 'borc', 1), h('2026-11-30', 'borc', 2), h('2026-10-02', 'borc', 4), h('2026-10-01', 'borc', 8), h('2027-02-01', 'borc', 16)], B);
  assert.deepEqual([s.gun30, s.gun60, s.gun90, s.ustu], [17, 2, 4, 8]);
});
test('borcYaslari: cari şantiyeler arası netleşir, faiz carisi girmez', () => {
  const l = [h('2026-12-01', 'borc', 100), h('2026-12-02', 'odeme', 40, { santiye_id: 'T' }), h('2026-12-02', 'odeme', 7, { cari_id: 'D' }), h('2026-12-02', 'borc', 5, { cari_id: 'faiz' })];
  const y = borcYaslari(l, [{ id: 'C', ad: 'Usta' }, { id: 'D', ad: 'Öteki' }], B);
  assert.deepEqual([y.borc.map(x => [x.ad, x.kalan]), y.alacakToplam.kalan], [[['Usta', 60]], 7]);
  assert.equal(borcYaslari(l, [], B, { santiyeId: 'S' }).borcToplam.kalan, 93 + 7);
});
test('aylikOzet: maliyet, ödeme, prim ve kalemler yalnız o aydan', () => {
  const o = aylikOzet({ santiyeler: [{ id: 'S', ad: 'A' }, { id: 'T', ad: 'B' }], cariler: [{ id: 'C', tur: 'tedarikci', gider_kalemi: 'Beton' }],
    hareketler: [h('2026-12-01', 'borc', 100.1), h('2026-12-02', 'pesin', 20, { kategori: 'Yakıt' }), h('2026-12-03', 'odeme', 50), h('2026-12-04', 'tahsilat', 9, { santiye_id: 'T' }), h('2026-11-30', 'borc', 1000)],
    vergi: [{ tur: 'sgk_prim', santiye_id: 'S', donem: '2026-12', vade: '2027-01-31', ana_tutar: 30 }, { tur: 'kdv', santiye_id: 'S', donem: '2026-12', ana_tutar: 5 }] }, '2026-12');
  assert.deepEqual(o.toplam, { maliyet: 150.1, odenen: 70, satis: 0, tahsilat: 9 });
  assert.deepEqual(o.kalemler, [{ ad: 'Beton', tutar: 100.1 }, { ad: 'SGK ve vergi', tutar: 30 }, { ad: 'Yakıt', tutar: 20 }]);
});
test('kurulumAdimlari: adımlar veriyle tamamlanır', () => {
  assert.equal(kurulumAdimlari({}).filter(a => a.tamam).length, 0);
  const a = kurulumAdimlari({ santiyeler: [1], cariler: [1], faturalar: [{ durum: 'bildirim' }] }, { firmaSayisi: 3 });
  assert.deepEqual(a.map(x => x.tamam), [true, false, false, false, false, false]);
  assert.match(a[1].ad, /3 firma/); assert.match(a[2].ad, /1 fatura/);
});
