import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const KOD = readFileSync(new URL('../js/acilis.js', import.meta.url), 'utf8');

/* Uydurma sayfa: betiğin dokunduğu kadar DOM */
function sayfa({ kayitli = {}, donem = null, icPencere = false } = {}) {
  const oge = () => ({ hidden: false, textContent: '', dinle: {}, addEventListener(t, f) { this.dinle[t] = f; } });
  const ic = { '.acilis-yuzde': oge(), '.acilis-yavas': oge(), button: oge() }, sinif = new Set(), zaman = [], depo = new Map(Object.entries(kayitli));
  const kap = { ...oge(), oz: {}, stil: {}, style: { setProperty: (a, v) => { kap.stil[a] = v; } }, setAttribute: (a, v) => { kap.oz[a] = v; }, querySelector: s => ic[s], classList: { add: x => sinif.add(x), remove: x => sinif.delete(x) } };
  let gozlem; const yeniden = { n: 0 };
  const w = {
    document: { getElementById: () => kap }, location: { reload: () => yeniden.n++ },
    localStorage: { getItem: k => depo.get(k) ?? null, setItem: (k, v) => depo.set(k, v) }, sessionStorage: { getItem: () => donem },
    setTimeout: (f, ms) => zaman.push({ f, ms }), clearTimeout: no => { if (no) zaman[no - 1].f = () => {}; },
    PerformanceObserver: class { constructor(f) { this.f = f; gozlem = this; } observe(o) { this.o = o; } takeRecords() { return []; } disconnect() { this.kapali = true; } },
  };
  w.window = w; w.parent = icPencere ? {} : w;
  vm.runInNewContext(KOD, w);
  return { w, kap, ic, sinif, depo, yeniden, gozlem: () => gozlem, insin: n => gozlem.f({ getEntries: () => Array(n).fill(0) }), sureDolsun: ms => zaman.filter(z => z.ms === ms).forEach(z => z.f()), yazi: () => ic['.acilis-yuzde'].textContent };
}
const sayilar = s => JSON.parse(s.depo.get('acilis-sayi') || '{}');

test('yüzde inen dosya ve cevap sayısıyla artar, iş bitmeden 100 olmaz', () => {
  const s = sayfa({ kayitli: { 'acilis-sayi': '{"giris":40}' } });
  assert.equal(s.yazi(), '%0');
  s.insin(10); assert.equal(s.yazi(), '%25'); assert.equal(s.kap.stil['--dolu'], '25%'); assert.equal(s.kap.oz['aria-valuenow'], '25');
  s.insin(200); assert.equal(s.yazi(), '%99');
  s.w.Acilis.bitir('giris'); assert.equal(s.yazi(), '%100'); assert.equal(s.gozlem().kapali, true);
  s.sureDolsun(500); assert.equal(s.kap.hidden, true);
  assert.equal(sayilar(s).giris, 210);   // bir sonraki açılış bu toplamla ölçülür
});
test('yüzde hiç geri gitmez', () => {
  const { oran } = sayfa().w.Acilis;
  assert.equal(oran(5, 100, 30), 30); assert.equal(oran(50, 100, 30), 50); assert.equal(oran(3, 0, 0), 99);
});
test('dönem seçiliyse dosya ve veri tek açılıştır; giriş ekranı gelirse sayı giriş için yazılır', () => {
  const s = sayfa({ donem: '{"yil":2026}', kayitli: { 'acilis-sayi': '{"hepsi":100,"giris":80}' } });
  s.insin(50); assert.equal(s.yazi(), '%50');
  s.w.Acilis.bitir('giris'); assert.deepEqual(sayilar(s), { hepsi: 100, giris: 50 });
});
test('"Aç"a basınca yalnız yeni istekler sayılır; hata olursa ekran kalkar, sayı öğrenilmez', () => {
  const s = sayfa(); s.w.Acilis.bitir('giris'); s.sureDolsun(500);
  s.w.Acilis.basla('veri'); assert.equal(s.kap.hidden, false); assert.equal(s.yazi(), '%0'); assert.equal(s.gozlem().o.buffered, false);
  s.insin(28); assert.equal(s.yazi(), '%50');
  s.w.Acilis.bitir(false); s.sureDolsun(500); assert.equal(s.kap.hidden, true); assert.equal(sayilar(s).veri, undefined);
});
test('uzun süre bir şey inmezse Yenile çıkar, iniş sürünce kaybolur', () => {
  const s = sayfa(); assert.equal(s.ic['.acilis-yavas'].hidden, true);
  s.sureDolsun(20000); assert.equal(s.ic['.acilis-yavas'].hidden, false);
  s.ic.button.dinle.click(); assert.equal(s.yeniden.n, 1);
  s.insin(1); assert.equal(s.ic['.acilis-yavas'].hidden, true);
});
test('pencere içindeki sayfa açılış göstermez, depolama kapalıyken site açılır', () => {
  const s = sayfa({ icPencere: true }); assert.equal(s.kap.hidden, true); s.w.Acilis.bitir('hepsi'); assert.equal(s.kap.hidden, true);
  const k = sayfa(); k.w.localStorage.setItem = () => { throw new Error('kapalı'); }; k.insin(3); k.w.Acilis.bitir('giris'); assert.equal(k.yazi(), '%100');
});
