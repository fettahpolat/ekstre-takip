// Dönem (yıl) seçimi ve devir hesabı (js/donem.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { kayitYili, devirSatirlari, donemle, donemGorunumu, yilSecenekleri, donemGunu, sayfaTuru } from '../js/donem.js';
import { toplam, turet } from '../js/cari.js';

const h = (tarih, tur, tutar, ek = {}) => ({ id: `${tarih}-${tur}-${tutar}-${ek.cari_id || 'c'}-${ek.alt_cari_id || ''}`, santiye_id: 's', cari_id: 'c', tarih, tur, tutar, ...ek });

test('Devir: 2025\'ten 30.000 TL borç, 2026 defterinin ilk satırıdır', () => {
  const l = [h('2025-03-01', 'borc', 50000), h('2025-06-01', 'odeme', 20000), h('2026-02-01', 'borc', 10000), h('2026-03-01', 'odeme', 15000)];
  const d = donemle(l, 2026);
  assert.deepEqual([d[0].aciklama, d[0].tur, d[0].tutar, d[0].tarih], ['2025 yılından devir', 'borc', 30000, '2025-12-31']);
  assert.equal(d.length, 3); assert.equal(toplam(d).kalan, 25000);
  assert.equal(toplam(donemle(l, 2025)).kalan, 30000);   // 2025 seçiliyken 2026 satırları görünmez
});

test('Devir: her yıl için kalan, yıl sonuna kadarki bütün kayıtların kalanına eşittir', () => {
  const turler = ['borc', 'odeme', 'pesin', 'satis', 'tahsilat'], l = [];
  for (let i = 0; i < 400; i++) l.push(h(`${2023 + (i % 4)}-${String((i % 12) + 1).padStart(2, '0')}-15`, turler[(i * 7) % 5], ((i * 7919) % 100000) / 100 + 0.01, { cari_id: 'c' + (i % 3), alt_cari_id: i % 6 === 0 ? 'a' : null }));
  for (const yil of [2023, 2024, 2025, 2026]) for (const c of ['c0', 'c1', 'c2']) {
    const hepsi = l.filter(x => x.cari_id === c && kayitYili(x) <= yil);
    assert.equal(toplam(donemle(l, yil).filter(x => x.cari_id === c)).kalan, toplam(hepsi).kalan, `${yil} ${c}`);
  }
});

test('Devir: fazla ödeme ödeme satırı olur, kapanmış hesap ve peşin alım devretmez, alt taşeron ayrı kalır', () => {
  assert.deepEqual(devirSatirlari([h('2025-01-01', 'odeme', 100.1), h('2025-01-02', 'borc', 0.2)], 2026).map(x => [x.tur, x.tutar]), [['odeme', 99.9]]);
  assert.deepEqual(devirSatirlari([h('2025-01-01', 'borc', 5), h('2025-02-01', 'odeme', 5), h('2025-02-01', 'pesin', 900)], 2026), []);
  assert.equal(devirSatirlari([h('2025-01-01', 'borc', 5), h('2025-01-01', 'borc', 7, { alt_cari_id: 'a' })], 2026).length, 2);
});

test('Yıl, işin ait olduğu aydan okunur; tarihi olmayan kayıt kaybolmaz', () => {
  assert.equal(kayitYili({ donem: '2025-12', tarih: '2026-01-05' }), 2025);
  assert.equal(kayitYili({ donem: 'x', tarih: '2026-01-05' }), 2026);
  assert.equal(kayitYili({}), null);
  assert.equal(donemle([h(null, 'borc', 5)], 2026).length, 1);
});

test('Görünüm: ödenmemiş eski kayıt yeni yılda durur, asıl veri değişmez', () => {
  const veri = { vergi_odemeleri: [{ id: 1, vade: '2025-05-01', odendi: true }, { id: 2, vade: '2025-06-01', odendi: false }, { id: 3, vade: '2026-01-01', odendi: true }, { id: 4, vade: '2027-01-01', odendi: false }] };
  assert.deepEqual(donemGorunumu(veri, 2026, 'vergi', turet).vergi_odemeleri.map(x => x.id), [2, 3]);
  assert.deepEqual(donemGorunumu(veri, 2026, 'vergi', turet, 2026).vergi_odemeleri.map(x => x.id), [2, 3, 4]);   // bu yıl seçiliyken ocakta ödenecek de görünür
  assert.deepEqual(donemGorunumu(veri, 2025, 'vergi', turet, 2026).vergi_odemeleri.map(x => x.id), [1, 2]);
  assert.equal(veri.vergi_odemeleri.length, 4);
  assert.equal(donemGorunumu(veri, 2026, 'butce', turet).vergi_odemeleri.length, 4);
});

test('Görünüm: kart harcamasının devri ayrı satırdadır, iki kez sayılmaz', () => {
  const veri = { cari_hareketleri: [h('2025-01-01', 'borc', 1000)], hesaplar: [{ id: 'k', banka: 'B' }], ekstreler: [],
    islemler: [{ id: 'i1', hesap_id: 'k', tarih: '2025-02-01', alici: 'x', tutar: 400, santiye_id: 's', cari_id: 'c' }, { id: 'i2', hesap_id: 'k', tarih: '2026-02-01', alici: 'x', tutar: 100, santiye_id: 's', cari_id: 'c' }] };
  const g = donemGorunumu(veri, 2026, 'cari', turet);
  assert.equal(toplam(g.cari_hareketleri).kalan, 1000);
  assert.equal(toplam([...g.cari_hareketleri, ...turet(g)]).kalan, 500);
  assert.equal(new Set([...g.cari_hareketleri, ...turet(g)].map(x => x.id)).size, 3);
});

test('Yıl seçenekleri ve dönem günü', () => {
  assert.deepEqual(yilSecenekleri('2024-05-01', '2026-11-28'), [2026, 2025, 2024]);
  assert.deepEqual(yilSecenekleri('2026-05-01', '2026-12-01'), [2027, 2026]);   // aralıkta yeni yıl açılabilir
  for (const t of [null, '0205-01-01', '2031-01-01']) assert.deepEqual(yilSecenekleri(t, '2026-10-28'), [2026]);
  assert.equal(donemGunu(2026, '2026-12-28'), '2026-12-28'); assert.equal(donemGunu(2025, '2026-12-28'), '2025-12-31'); assert.equal(donemGunu(2027, '2026-12-28'), '2027-01-01');
  assert.deepEqual(['cari', 'faturalar', 'butce', 'panel'].map(sayfaTuru), ['devirli', 'yillik', 'surekli', '']);
});
