// Şirket ayrımı (js/sirket.js) ve defterdeki devir satırı (js/defter.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ayarAnahtari, ayarlariSuz, sirketEsle, ORTAK_TABLO } from '../js/sirket.js';
import { defter, ozet, elleSirala, kilit, uyarilar } from '../js/defter.js';
import { donemle } from '../js/donem.js';

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';

test('Ayarlar: her şirket kendininkini görür, tatil günleri ortaktır', () => {
  const l = [{ id: 1, anahtar: 'adlar' }, { id: 2, anahtar: `adlar@${B}` }, { id: 3, anahtar: 'tatiller' }, { id: 4, anahtar: `defter_sira:${A}:${A}:is@${B}` }];
  assert.deepEqual(ayarlariSuz(l, '').map(x => x.id), [1, 3]);
  assert.deepEqual(ayarlariSuz(l, B).map(x => [x.id, x.anahtar]), [[2, 'adlar'], [3, 'tatiller'], [4, `defter_sira:${A}:${A}:is`]]);
  assert.equal(ayarAnahtari('adlar', ''), 'adlar'); assert.equal(ayarAnahtari('adlar', B), `adlar@${B}`); assert.equal(ayarAnahtari('tatiller', B), 'tatiller');
});

test('Yedek: başka hesaptaki varsayılan şirket buradakiyle eşleşir, bilinmeyen şirket olduğu gibi gelir', () => {
  const y = { sirketler: [{ id: A, ad: 'X', varsayilan: true }, { id: B, ad: 'Y', varsayilan: false }], cariler: [{ id: 'c', sirket_id: A }, { id: 'd', sirket_id: B }] };
  const r = sirketEsle(y, [{ id: 'yeni', ad: 'Germba', varsayilan: true }]);
  assert.deepEqual(r.cariler.map(x => x.sirket_id), ['yeni', B]);
  assert.equal(sirketEsle({ cariler: [] }, []).cariler.length, 0);
});

test('Şirket sütunu almayan tablolar sitede ve veritabanında aynı', () => {
  const sql = readFileSync('supabase/migrations/029_sirket.sql', 'utf8');
  const liste = [...sql.match(/foreach t in array array\[(.*?)\] loop/s)[1].matchAll(/'(\w+)'/g)].map(m => m[1]);
  const site = [...readFileSync('js/store.js', 'utf8').match(/export const TABLOLAR = \[(.*?)\];/s)[1].matchAll(/'(\w+)'/g)].map(m => m[1]);
  assert.deepEqual(site.filter(t => !liste.includes(t)).sort(), [...ORTAK_TABLO].sort());
});

test('Defter: devir ilk satırdır, işe ve ödemeye sayılmaz ama kalana girer', () => {
  const h = (id, tarih, tur, tutar, ek) => ({ id, santiye_id: 's', cari_id: 'c', tarih, tur, tutar, ...ek });
  const l = donemle([h('a', '2025-05-01', 'borc', 30000), h('b', '2026-01-01', 'borc', 10000, { kategori: 'Yevmiye', miktar: 5 }), h('d', '2026-02-01', 'borc', 500), h('e', '2026-02-02', 'odeme', 15000)], 2026);
  const d = defter({ hareketler: l }, { cariId: 'c', santiyeId: 's' }), o = ozet(d);
  assert.deepEqual([o.devir, o.yevmiye, o.digerIs, o.alacak, o.odenen, o.kalan], [30000, 10000, 500, 40500, 15000, 25500]);
  assert.deepEqual(elleSirala(d.is, ['d', 'b']).map(x => x.id), ['devir:2026:s:c:', 'd', 'b']);
  assert.match(kilit(d.is[0]), /dönemi/); assert.equal(uyarilar(d, { bugun: '2026-12-01' }).some(u => String(u.satirId).startsWith('devir')), false);
});
