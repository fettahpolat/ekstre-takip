import test from 'node:test';
import assert from 'node:assert/strict';
import { dagit, listeDurumu } from '../js/odeme-listesi.js';

const borc = (cariId, enEski, d) => ({ cariId, ad: 'Deneme ' + cariId, gun30: 0, gun60: 0, gun90: 0, ustu: 0, ...d, kalan: Object.values(d).reduce((a, x) => a + x, 0), enEski });

test('Ödeme listesi: para önce en eski borçlara gider, yetmezse sonuncu yarım kalır', () => {
  const l = [borc('a', '2026-08-01', { ustu: 100, gun30: 500 }), borc('b', '2026-07-01', { ustu: 50 }), borc('c', '2026-10-20', { gun90: 80 })];
  assert.deepEqual(dagit(l, 170), [{ cariId: 'b', tutar: 50 }, { cariId: 'a', tutar: 100 }, { cariId: 'c', tutar: 20 }]);
  assert.deepEqual(dagit(l, 330), [{ cariId: 'b', tutar: 50 }, { cariId: 'a', tutar: 200 }, { cariId: 'c', tutar: 80 }]);
});

test('Ödeme listesi: para borçtan çoksa herkes borcu kadar alır; kuruş şaşmaz', () => {
  assert.deepEqual(dagit([borc('a', '2026-08-01', { ustu: 0.1, gun30: 0.2 }), borc('b', '2026-09-01', { gun90: 50 })], 200), [{ cariId: 'a', tutar: 0.3 }, { cariId: 'b', tutar: 50 }]);
  assert.deepEqual(dagit([borc('a', '2026-08-01', { ustu: 5 })], 0), []);
});

test('Ödeme listesi: ödenen, cariye girilen gerçek ödemeden okunur', () => {
  const liste = { tarih: '2026-12-01', satirlar: [{ cariId: 'a', tutar: 100 }, { cariId: 'b', tutar: 50 }, { cariId: 'c', tutar: 30 }] };
  const h = (cari_id, tarih, tutar, tur = 'odeme') => ({ cari_id, tarih, tutar, tur });
  const r = listeDurumu(liste, [h('a', '2026-12-01', 150), h('b', '2026-12-03', 25), h('c', '2026-11-30', 30), h('c', '2026-12-02', 30, 'borc')]);
  assert.deepEqual(r.satirlar.map(x => [x.odenen, x.kalan, x.durum]), [[150, 0, 'odendi'], [25, 25, 'kismi'], [0, 30, 'bekliyor']]);
  assert.deepEqual(r.toplam, { tutar: 180, odenen: 125, kalan: 55 });   // fazla ödenen 50, başka satırı kapatmaz
  assert.equal(listeDurumu(liste, [h('a', '2026-12-08', 100)], '2026-12-08').satirlar[0].durum, 'bekliyor');   // sonraki listenin günü ona sayılır
});
