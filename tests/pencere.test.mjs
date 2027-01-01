import test from 'node:test';
import assert from 'node:assert/strict';
import { sigdir, kenar, dizilim, duzenCoz } from '../js/pencere.js';
import { kabukBul, ortakVeri, mesgulMu, sayfaAdi } from '../js/pencere-bag.js';

test('pencere ekrandan taşmaz, bozuk ölçü varsayılana döner', () => {
  assert.deepEqual(sigdir({ x: 900, y: -5, w: 400, h: 300 }, 1000, 700), { x: 600, y: 0, w: 400, h: 300 });
  assert.deepEqual(sigdir({ x: NaN, w: 'a' }, 1000, 700), { x: 0, y: 0, w: 640, h: 460 });
  assert.deepEqual(sigdir({ x: 10, y: 10, w: 9999, h: 1 }, 300, 200), { x: 0, y: 0, w: 300, h: 200 });
});
test('kenara götürülen pencere yarım ya da tam ekran olur', () => {
  assert.deepEqual(kenar(3, 300, 1001, 700), { x: 0, y: 0, w: 500, h: 700 });
  assert.deepEqual(kenar(999, 300, 1001, 700), { x: 500, y: 0, w: 501, h: 700 });
  assert.deepEqual(kenar(500, 2, 1001, 700), { x: 0, y: 0, w: 1001, h: 700 });
  assert.equal(kenar(500, 300, 1001, 700), null);
});
test('yan yana dizilen pencereler ekranı boşluksuz kaplar', () => {
  for (let n = 1; n <= 9; n++) { const d = dizilim(n, 1283, 717); assert.equal(d.length, n); assert.equal(d.reduce((t, k) => t + k.w * k.h, 0), 1283 * 717); }
  assert.deepEqual(dizilim(0, 100, 100), []);
});
test('kayıtlı düzen: bozuk kayıt atılır, en çok 12 pencere açılır', () => {
  for (const k of ['{', 'null', '{}', null]) assert.deepEqual(duzenCoz(k), []);
  const iyi = { yol: ['cari', 'c1'], x: 1, y: 2, w: 500, h: 400, buyuk: true, kucuk: false };
  assert.deepEqual(duzenCoz(JSON.stringify([iyi, { yol: [] }, { yol: [5] }, 3])), [iyi]);
  assert.equal(duzenCoz(JSON.stringify(Array(20).fill(iyi))).length, 12);
});
test('ortak veri: herkes kopya alır, geç biten eski okuma yenisini ezmez', () => {
  const o = ortakVeri(), gelen = []; o.dinle(k => gelen.push(k));
  const a = o.basla(), b = o.basla();
  o.koy({ n: [2] }, b, 7); assert.deepEqual(o.koy({ n: [1] }, a, 8), { n: [2] });
  const k = o.al(); k.n.push(9); assert.deepEqual(o.al(), { n: [2] }); assert.deepEqual(gelen, [7]);
});
test('pencere dışında ve başka sitenin çerçevesinde bağ kurulmaz', () => {
  assert.equal(kabukBul({ frameElement: null, parent: {} }), null);
  assert.equal(kabukBul({ get frameElement() { throw new Error('SecurityError'); } }), null);
  const k = { bilgi: no => no * 2 }; assert.equal(kabukBul({ frameElement: { getAttribute: () => '4' }, parent: { __kabuk: k } }).bilgi(), 8);
});
test('süren yükleme pencerenin kapanmasını sordurur', () => {
  const w = new EventTarget(); w.Event = Event; assert.equal(mesgulMu(w), false);
  w.addEventListener('beforeunload', e => e.preventDefault()); assert.equal(mesgulMu(w), true);
});
test('pencere başlığı', () => {
  const menu = [['Para', [['cariler', 'Tüm cariler'], ['posta', 'Posta']]]];
  assert.equal(sayfaAdi({ sayfa: ['posta'], menu }), 'Posta');
  assert.equal(sayfaAdi({ sayfa: ['cari', '1'], h1: ' Örnek Taşeron ', menu }), 'Örnek Taşeron');
  assert.equal(sayfaAdi({ sayfa: ['santiye', '1', 'cariler'], h1: 'x', menu, santiye: 'Örnek Konut' }), 'Örnek Konut · Tüm cariler');
});
