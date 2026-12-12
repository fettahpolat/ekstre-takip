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

test('peşin alım: iş/mal ve ödeme birlikte, kalan değişmez', () => {
  const l = [{ tur: 'borc', tutar: 100, tarih: '2026-12-01' }, { tur: 'pesin', tutar: 50, tarih: '2026-12-02' }];
  assert.deepEqual(C.toplam(l), { borc: 150, odeme: 50, kalan: 100, adet: 2 });
  assert.deepEqual(C.kumulatif(l).map(x => x.bakiye), [100, 100]);
});
test('bol: parçalar toplamı tam tutar', () => {
  const p = C.bol(100001, [1, 1, 1]); assert.equal(p.reduce((a, b) => a + b, 0), 100001); assert.deepEqual(p, [33334, 33334, 33333]);
  assert.deepEqual(C.bol(500, [0, 0]), [0, 0]);
});
test('turet: kart harcaması cariye, faiz harcama payına göre şantiyelere', () => {
  const hesaplar = [{ id: 'H', banka: 'Yapı Kredi', son4: '0042' }];
  const islemler = [
    { id: 'i1', hesap_id: 'H', tarih: '2026-11-10', alici: 'Demir Ltd', tutar: 6000, santiye_id: 'S1', cari_id: 'D', cari_tur: 'odeme' },
    { id: 'i2', hesap_id: 'H', tarih: '2026-11-15', alici: 'Yapı Market', tutar: 4000, santiye_id: 'S2', cari_id: 'Y', cari_tur: 'pesin' },
    { id: 'i3', hesap_id: 'H', tarih: '2026-11-20', alici: 'Market', tutar: 10000 },              // kişisel / bağlanmamış
    { id: 'i4', hesap_id: 'H', tarih: '2026-10-20', alici: 'Eski', tutar: 999, santiye_id: 'S1', cari_id: 'D', cari_tur: 'odeme' },   // önceki dönem
  ];
  const ekstreler = [{ id: 'E0', hesap_id: 'H', donem: '2026-11', kesim_tarihi: '2026-11-01' },
    { id: 'E1', hesap_id: 'H', donem: '2026-12', kesim_tarihi: '2026-12-01', gercek_faiz: 1500, gercek_kkdf: 225, gercek_bsmv: 225, gercek_ucret: 50 }];
  const r = C.turet({ islemler, ekstreler, hesaplar });
  const kart = r.filter(x => x.kaynak === 'kart');
  assert.deepEqual(kart.map(x => [x.cari_id, x.tur, x.tutar]), [['D', 'odeme', 6000], ['Y', 'pesin', 4000], ['D', 'odeme', 999]]);
  const f = r.filter(x => x.kaynak === 'ekstre');   // gider 2000; şantiyelere düşen pay 10.000/20.000 → 1000: S1 600, S2 400
  assert.deepEqual(f.map(x => [x.santiye_id, x.cari_id, x.tur, x.tutar]), [['S1', 'faiz', 'pesin', 600], ['S2', 'faiz', 'pesin', 400]]);
  assert.match(f[0].aciklama, /%30'i/);
  const s1 = C.toplam(C.suz(r, { santiyeId: 'S1' }));
  assert.deepEqual(s1, { borc: 600, odeme: 7599, kalan: -6999, adet: 3 });
});

test('satış faturası ve tahsilat: kalan eksiye düşer (cari bize borçlu), tahsilatla kapanır', () => {
  const h = [
    { tarih: '2026-11-01', tur: 'borc', tutar: 1000 }, { tarih: '2026-11-02', tur: 'satis', tutar: 1500.50 },
    { tarih: '2026-11-03', tur: 'tahsilat', tutar: 500.50 }, { tarih: '2026-11-04', tur: 'pesin', tutar: 70 },
  ];
  assert.deepEqual(C.toplam(h), { borc: 1570.5, odeme: 1570.5, kalan: 0, adet: 4 });
  assert.deepEqual(C.kumulatif(h).map(x => x.bakiye), [1000, -500.5, 0, 0]);
});
