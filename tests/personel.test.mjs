import test from 'node:test';
import assert from 'node:assert/strict';
import { gunlukUcret, asgariTutar, sgkGunOner, personelAyi, bordroHazirla, ekipAsgari } from '../js/personel.js';
import { islenecekYevmiyeler } from '../js/santiye-hesap.js';
import { denetle } from '../js/denetim.js';

test('aylık ücretten günlük, asgari ve SGK günü', () => {
  assert.equal(gunlukUcret(60000), 2000); assert.equal(gunlukUcret(65000, 26), 2500); assert.equal(gunlukUcret(50000, 30), 1666.67); assert.equal(gunlukUcret(null), null);
  assert.equal(asgariTutar(28075.5, 30), 28075.5); assert.equal(asgariTutar(28075.5, 10), 9358.5); assert.equal(asgariTutar(28075.5, 40), 28075.5);
  assert.equal(sgkGunOner(26, '2026-11', 26), 30); assert.equal(sgkGunOner(12, '2026-11', 26), 14); assert.equal(sgkGunOner(12, '2026-11', 30), 12);
  assert.equal(sgkGunOner(28, '2027-02', 30), 30); assert.equal(sgkGunOner(30, '2026-12', 30), 30); assert.equal(sgkGunOner(0, '2026-12'), 30); assert.equal(sgkGunOner(0.5, '2026-12'), 1);
});
const cariler = [{ id: 'p1', ad: 'Ali', tur: 'personel' }, { id: 'p2', ad: 'Can', tur: 'personel' }, { id: 't1', ad: 'Kalıpçı', tur: 'taseron' }];
const isciler = [{ id: 'i1', ad: 'Ali', cari_id: 'p1', santiye_id: 's1', sgkli: true, aylik_ucret: 60000, ay_gunu: 30, gunluk_ucret: 2000 }, { id: 'i2', ad: 'Can', cari_id: 'p2', santiye_id: 's1', sgkli: false, gunluk_ucret: 1500 }, { id: 'i3', ad: 'Efe', cari_id: 't1', santiye_id: 's1', sgkli: true }];
const gunler = (isci_id, n, u, ay = '2026-11') => Array.from({ length: n }, (_, i) => ({ isci_id, santiye_id: 's1', tarih: `${ay}-${String(i + 1).padStart(2, '0')}`, yevmiye: 1, gunluk_ucret: u }));
const puantaj = [...gunler('i1', 28, 2000), ...gunler('i2', 10, 1500), ...gunler('i3', 20, 1800)];
const h = (cari_id, tur, tutar, ek = {}) => ({ id: Math.random(), cari_id, santiye_id: 's1', tarih: '2026-11-15', tur, tutar, ...ek });

test('personel ayı: hakediş − asgari − avans = kalan; taşeron işçisi listede yok', () => {
  const bordro = [{ id: 'b1', cari_id: 'p1', santiye_id: 's1', ay: '2026-11', ad: 'Ali', asgari_tutar: 28075.5, durum: 'odendi' }];
  const hareketler = [h('p1', 'odeme', 5000), h('p1', 'odeme', 28075.5, { kaynak: 'bordro:b1', tarih: '2026-12-05' })];
  const r = personelAyi({ isciler, cariler, puantaj, bordro, hareketler }, { santiyeId: 's1', ay: '2026-11' });
  assert.deepEqual(r.satirlar.map(x => [x.isci.ad, x.gun, x.hakedis, x.asgari, x.odenen, x.kalan, x.islendi]), [['Ali', 28, 56000, 28075.5, 5000, 22924.5, false], ['Can', 10, 15000, 0, 0, 15000, false]]);
  assert.equal(r.toplam.kalan, 37924.5);
  // Bordrodan gelen ödeme aralık tarihli olsa da kasımın asgarisidir; aralıkta ikinci kez düşülmez. İşlenmiş hakediş devreder.
  const isli = [...hareketler, h('p1', 'borc', 56000, { kategori: 'Yevmiye', donem: '2026-11', miktar: 28, kaynak: 'yevmiye:s1:p1:2026-11' }), h('p1', 'odeme', 20000, { tarih: '2026-12-06', donem: '2026-11' }), h('p1', 'borc', 300, { kategori: 'Harcama', tarih: '2026-12-02' })];
  const k = personelAyi({ isciler, cariler, puantaj, bordro, hareketler: isli }, { santiyeId: 's1', ay: '2026-11' }).satirlar[0]; assert.deepEqual([k.kalan, k.islendi, k.fark], [2924.5, true, false]);
  const a = personelAyi({ isciler, cariler, puantaj, bordro, hareketler: isli }, { santiyeId: 's1', ay: '2026-12' }).satirlar[0]; assert.deepEqual([a.devir, a.hakedis, a.asgari, a.harcama, a.kalan], [2924.5, 0, 0, 300, 3224.5]);
  assert.equal(personelAyi({ isciler, cariler, puantaj: puantaj.slice(1), bordro, hareketler: isli }, { santiyeId: 's1', ay: '2026-11' }).satirlar[0].fark, true);
});
test('bordro hazırlama: yalnız SGK\'lılar; taşeron işçisi taşeronun carisinden, ikinci kez açılmaz', () => {
  const l = bordroHazirla({ isciler, cariler, puantaj, bordro: [] }, { santiyeId: 's1', ay: '2026-11', net: 28075.5 });
  assert.deepEqual(l.map(b => [b.ad, b.cari_id, b.sgk_gun, b.asgari_tutar]), [['Ali', 'p1', 28, 26203.8], ['Efe', 't1', 23, 21524.55]]);
  assert.equal(bordroHazirla({ isciler, cariler, puantaj, bordro: l }, { santiyeId: 's1', ay: '2026-11', net: 28075.5 }).length, 0);
  assert.equal(bordroHazirla({ isciler, cariler, puantaj, bordro: [] }, { santiyeId: 's2', ay: '2026-11', net: 28075.5 }).length, 0);
  assert.deepEqual(ekipAsgari([{ ...l[1], durum: 'odendi' }], { cariId: 't1' }), [{ ay: '2026-11', kisi: 1, odenen: 21524.55, bekleyen: 0 }]);
});
test('götürü taşeronun ekibi yevmiye borcu yazmaz; yevmiyeli taşeron ve personel yazar', () => {
  const al = c => islenecekYevmiyeler(puantaj, isciler, [], { bugun: '2026-12-24', cariler: c }).map(x => x.cariId).sort();
  assert.deepEqual(al(cariler), ['p1', 'p2']); assert.deepEqual(al(cariler.map(c => (c.id === 't1' ? { ...c, calisma: 'yevmiye' } : c))), ['p1', 'p2', 't1']);
  const b = denetle({ cariler, isciler, puantaj }, '2026-12-24'); assert.match(b.find(x => x.konu === 'yevmiye').baslik, /^2 carinin/); assert.ok(b.some(x => /1 çalışan SGK'sız/.test(x.baslik)));
});
