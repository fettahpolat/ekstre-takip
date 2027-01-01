import test from 'node:test';
import assert from 'node:assert/strict';
import { oturumYonet, cihazAdi } from '../js/oturum.js';

const depo = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const kur = (yerel = depo(), sekme = depo()) => { const z = { t: 1_800_000_000_000 }; return { z, yerel, sekme, o: oturumYonet({ yerel, sekme, simdi: () => z.t }) }; };

test('varsayılan: 8 saat, anahtar yalnız sekmede', () => {
  const { z, yerel, sekme, o } = kur();
  assert.deepEqual(o.ayar(), { dk: 480, kalici: false });
  o.depo.setItem('a', 'x'); assert.equal(sekme.m.get('a'), 'x'); assert.equal(yerel.m.has('a'), false);
  assert.equal(o.sureDoldu(), false);   // ilk açılışta kayıtlı hareket yok
  o.hareket(); z.t += 480 * 60000; assert.equal(o.sureDoldu(), false); z.t += 1; assert.equal(o.sureDoldu(), true);
});
test('"açık kalsın" açık oturumu bu cihaza taşır, kapatınca geri alır', () => {
  const { yerel, sekme, o } = kur();
  o.depo.setItem('a', 'x'); o.ayarYaz({ kalici: true }, 'a');
  assert.equal(yerel.m.get('a'), 'x'); assert.equal(sekme.m.has('a'), false); assert.equal(o.depo.getItem('a'), 'x');
  o.ayarYaz({ kalici: false }, 'a'); assert.equal(yerel.m.has('a'), false); assert.equal(sekme.m.get('a'), 'x');
  o.depo.removeItem('a'); assert.equal(o.depo.getItem('a'), null);
});
test('sekmeler aynı saati paylaşır', () => {
  const yerel = depo(), a = kur(yerel), b = kur(yerel);
  a.o.ayarYaz({ dk: 30 }); a.o.hareket(); b.o.hareket();
  a.z.t += 31 * 60000; b.z.t = a.z.t; b.o.hareket();
  assert.equal(a.o.sureDoldu(), false);
});
test('bozuk ya da listede olmayan ayar varsayılana döner', () => {
  const { yerel, o } = kur();
  for (const v of ['{', 'null', '{"dk":999999,"kalici":"evet"}']) { yerel.m.set('muhasebe_oturum', v); assert.deepEqual(o.ayar(), { dk: 480, kalici: false }); }
});
test('depolama kapalıysa hata vermez', () => {
  const kapali = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  const { o } = kur(kapali, kapali); o.depo.setItem('a', '1'); o.hareket(); o.ayarYaz({ kalici: true }, 'a');
  assert.equal(o.depo.getItem('a'), null); assert.equal(o.sureDoldu(), false);
});
test('cihaz adı okunur', () => {
  const M = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ';
  assert.equal(cihazAdi(M + 'Chrome/150.0.0.0 Safari/537.36'), 'Chrome · Mac');
  assert.equal(cihazAdi(M + 'Chrome/150.0.0.0 Safari/537.36 Edg/150.0'), 'Edge · Mac');
  assert.equal(cihazAdi('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1'), 'Safari · iPhone');
  assert.equal(cihazAdi(''), 'Bilinmeyen cihaz');
});
