import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/puantaj.js';

test('saatFarki ve dakika', () => {
  assert.equal(P.saatFarki('08:00', '17:30'), 9.5);
  assert.equal(P.saatFarki('22:00', '06:00'), 8);      // gece yarısını geçer
  assert.equal(P.saatFarki('08:00:00', '12:15:00'), 4.25);
  assert.equal(P.saatFarki('8', '17:00'), null);
  assert.equal(P.dakika('24:00'), null);
});

test('satirTutari: yevmiye ve mesai, kuruş', () => {
  assert.equal(P.satirTutari({ yevmiye: 1, gunluk_ucret: 1500, fazla_mesai: 2, mesai_ucret: 281.25 }), 150000 + 56250);
  assert.equal(P.satirTutari({ yevmiye: 0.5, gunluk_ucret: 1333.33 }), 66667);
  assert.equal(P.satirTutari({ yevmiye: 1 }), 0);   // ücret girilmemiş
});

test('doğrulama', () => {
  assert.deepEqual(P.dogrulaPuantaj({ santiye_id: 'S', isci_id: 'I', tarih: '2026-12-15', yevmiye: 1, fazla_mesai: 0 }), []);
  const h = P.dogrulaPuantaj({ tarih: '15.12.2026', yevmiye: 4, fazla_mesai: -1, giris: '8.00' });
  assert.equal(h.length, 6);
  assert.deepEqual(P.dogrulaYemek({ santiye_id: 'S', tarih: '2026-12-15', adet: 12, ogun: 'ogle' }), []);
  assert.equal(P.dogrulaYemek({ santiye_id: 'S', tarih: '2026-12-15', adet: 2.5 }).length, 1);
  assert.equal(P.dogrulaYemek({ santiye_id: 'S', tarih: '2026-12-15', adet: 3, ogun: 'gece' }).length, 1);
});

test('ayGunleri', () => {
  assert.equal(P.ayGunleri('2026-12').length, 31);
  assert.equal(P.ayGunleri('2028-02').length, 29);
  assert.equal(P.ayGunleri('2027-02').at(-1), '2027-02-28');
});

const isciler = [{ id: 'A', ad: 'Şahin Usta', kategori: 'Usta' }, { id: 'B', ad: 'Ali Yılmaz', kategori: 'Düz işçi' }];
const puantaj = [
  { santiye_id: 'S', isci_id: 'A', tarih: '2026-12-01', yevmiye: 1, saat: 9, fazla_mesai: 2, gunluk_ucret: 2000, mesai_ucret: 300 },
  { santiye_id: 'S', isci_id: 'A', tarih: '2026-12-02', yevmiye: 0.5, saat: 4, fazla_mesai: 0, gunluk_ucret: 2000 },
  { santiye_id: 'S', isci_id: 'B', tarih: '2026-12-01', yevmiye: 1, saat: 9, fazla_mesai: 0, gunluk_ucret: null },
  { santiye_id: 'T', isci_id: 'B', tarih: '2026-12-03', yevmiye: 1, saat: 9, fazla_mesai: 0, gunluk_ucret: 1200 },
  { santiye_id: 'S', isci_id: 'A', tarih: '2026-11-30', yevmiye: 1, saat: 9, gunluk_ucret: 2000 },
];

test('gunOzeti', () => {
  assert.deepEqual(P.gunOzeti(puantaj, '2026-12-01', 'S'), { isci: 2, saat: 18, mesai: 2, yevmiye: 2, tutar: 260000 });
  assert.equal(P.gunOzeti(puantaj, '2026-12-03', 'S').isci, 0);
  assert.equal(P.gunOzeti(puantaj, '2026-12-03').isci, 1);
});

test('aylikPuantaj: şantiyeye göre, ad sırasıyla', () => {
  const r = P.aylikPuantaj(puantaj, isciler, '2026-12', 'S');
  assert.deepEqual(r.satirlar.map(s => s.ad), ['Ali Yılmaz', 'Şahin Usta']);
  const a = r.satirlar[1];
  assert.deepEqual(a.gunler, { 1: 1, 2: 0.5 });
  assert.equal(a.yevmiye, 1.5); assert.equal(a.mesai, 2); assert.equal(a.tutar, 200000 + 60000 + 100000);
  assert.equal(r.satirlar[0].ucretsiz, 1);
  assert.deepEqual(r.toplam, { yevmiye: 2.5, saat: 22, mesai: 2, tutar: 360000, isci: 2 });
  assert.equal(P.aylikPuantaj(puantaj, isciler, '2026-12').toplam.yevmiye, 3.5);
});

test('aylikYemek: öğünler, tutar, puantajla karşılaştırma', () => {
  const yemek = [
    { santiye_id: 'S', tarih: '2026-12-01', ogun: 'ogle', adet: 14, birim_fiyat: 150 },
    { santiye_id: 'S', tarih: '2026-12-01', ogun: 'kahvalti', adet: 10, birim_fiyat: 60 },
    { santiye_id: 'T', tarih: '2026-12-01', ogun: 'ogle', adet: 5 },
  ];
  const r = P.aylikYemek(yemek, puantaj, '2026-12', 'S');
  assert.deepEqual(r.gunler.map(g => [g.tarih, g.adet, g.isci]), [['2026-12-01', 24, 2], ['2026-12-02', 0, 1]]);
  assert.equal(r.gunler[0].tutar, 210000 + 60000);
  assert.deepEqual({ ...r.toplam }, { kahvalti: 10, ogle: 14, aksam: 0, adet: 24, tutar: 270000, eksikGun: 1 });
});

test('gunFarki: ekle, güncelle, sil, değişmeyene dokunma', () => {
  const mevcut = [
    { id: '1', santiye_id: 'S', isci_id: 'A', tarih: '2026-12-01', giris: '08:00:00', cikis: '17:00:00', saat: 9, fazla_mesai: 0, yevmiye: 1, yapilan_is: 'Sıva' },
    { id: '2', santiye_id: 'S', isci_id: 'B', tarih: '2026-12-01', saat: 9, fazla_mesai: 0, yevmiye: 1 },
    { id: '3', santiye_id: 'S', isci_id: 'C', tarih: '2026-12-01', saat: 9, fazla_mesai: 0, yevmiye: 1 },
  ];
  const f = P.gunFarki(mevcut, [
    { isci_id: 'A', geldi: true, giris: '08:00', cikis: '17:00', fazla_mesai: 0, yevmiye: 1, yapilan_is: 'Sıva' },
    { isci_id: 'B', geldi: true, saat: 9, fazla_mesai: 2, yevmiye: 1 },
    { isci_id: 'C', geldi: false },
    { isci_id: 'D', geldi: true, giris: '08:00', cikis: '12:30', yevmiye: 0.5, gunluk_ucret: 1500, mesai_ucret: 200 },
  ], 'S', '2026-12-01');
  assert.deepEqual(f.sil, ['3']);
  assert.deepEqual(f.guncelle.map(x => [x.id, x.fazla_mesai]), [['2', 2]]);
  assert.equal(f.ekle.length, 1);
  assert.deepEqual([f.ekle[0].isci_id, f.ekle[0].saat, f.ekle[0].yevmiye, f.ekle[0].gunluk_ucret], ['D', 4.5, 0.5, 1500]);
});
