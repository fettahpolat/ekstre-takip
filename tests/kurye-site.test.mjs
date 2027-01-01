import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { belgeKaydet } from '../js/aktarim.js';
import { klasordenYukle, kuryeBolumu } from '../js/kurye-ui.js';
import { ozet } from '../js/belge.js';
import { driveKodu } from '../js/drive-yedek.js';

const ortam = (ek = {}) => {
  const iz = { depo: [], kurye: [], satir: [], silinen: [] };
  return { iz, c: { bugun: '2026-12-05', veri: { belgeler: [] }, S: { dosyaKoku: async () => 'k', dosyaYaz: async y => { iz.depo.push(y); }, dosyaSil: async y => { iz.silinen.push(y); },
    ekle: async (t, x) => { iz.satir.push(x); return [{ id: '1', ...x }]; }, kuryeAcik: () => true, kuryeKoy: async x => { iz.kurye.push(x); return 'DRIVEKIMLIK1'; }, ...ek } } };
};
const pdf = { ad: 'a.pdf', mime: 'application/pdf', buffer: new TextEncoder().encode('%PDF-uydurma').buffer };

test('kurye açıkken belge Supabase deposuna hiç yazılmaz', async () => {
  const { iz, c } = ortam(); await belgeKaydet(c, pdf, { tarih: '2026-11-03' });
  assert.equal(iz.depo.length, 0); assert.deepEqual(iz.kurye[0].klasor, ['Belgeler', '2026', '11']);
  assert.equal(iz.satir[0].kurye, true); assert.equal(iz.satir[0].drive_id, 'DRIVEKIMLIK1'); assert.ok(iz.satir[0].depodan_silindi && iz.satir[0].drive_tarihi);
});
test('kurye çalışmazsa belge kaybolmaz, depoya yazılır', async () => {
  const { iz, c } = ortam({ kuryeKoy: async () => { throw new Error('kapalı'); } }); await belgeKaydet(c, pdf);
  assert.equal(iz.depo.length, 1); assert.equal(iz.satir[0].kurye, undefined); assert.equal(iz.satir[0].depodan_silindi, undefined);
});
test('kurye kapalıyken eski yol aynen işler', async () => {
  const { iz, c } = ortam({ kuryeAcik: () => false }); await belgeKaydet(c, pdf);
  assert.equal(iz.depo.length, 1); assert.equal(iz.kurye.length, 0);
});
test('klasörden yalnız eksik ve içeriği tutan dosya, bir kez yüklenir', async () => {
  const f = (ad, s) => new File([s], ad), o = await ozet(new TextEncoder().encode('dekont-1').buffer), giden = [];
  const r = await klasordenYukle([f('a', 'dekont-1'), f('b', 'dekont-1'), f('c', 'dekont-2'), f('d', 'uzun baska dosya')], new Map([[o, { boyut: 8 }]]), async d => { giden.push(d.name); });
  assert.equal(giden.length, 1); assert.deepEqual({ aday: r.aday, yuklenen: r.yuklenen, hata: r.hatalar.length }, { aday: 3, yuklenen: 1, hata: 0 });
});
test('klasörden yüklemede bir hata ötekileri durdurmaz', async () => {
  const f = (ad, s) => new File([s], ad), e = new Map(); for (const s of ['x1', 'x2']) e.set(await ozet(new TextEncoder().encode(s).buffer), { boyut: 2 });
  const r = await klasordenYukle([f('a', 'x1'), f('b', 'x2')], e, async d => { if (d.name === 'a') throw new Error('olmadı'); });
  assert.equal(r.yuklenen, 1); assert.match(r.hatalar[0], /^a: olmadı/);
});
test('saatlik betik kurye dosyasını eksik saymaz', () => {
  const k = driveKodu({ adres: 'https://x.supabase.co/functions/v1/yedek', anahtar: 'a'.repeat(64) });
  assert.match(k, /belgeler = belgeler\.filter\(function \(b\) \{ return !b\.kurye; \}\)/);
});
test('kurye adresi sitenin güvenlik kuralında ve ayarında aynıdır', () => {
  const a = /KURYE_ADRES = '([^']+)'/.exec(readFileSync(new URL('../js/kurye.js', import.meta.url), 'utf8'))[1], h = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(h, new RegExp(`connect-src[^;]*${a.replace(/\./g, '\\.')}`));
});
/* Ayarlar bölümünün düğmeleri: en küçük sahte ekranla */
function ekran(S, acik) {
  const dugme = {}, iz = { kayit: [], alert: [] }, oge = () => ({ textContent: '', c: [], setAttribute() {}, addEventListener(_, f) { this.degisti = f; }, replaceChildren(...c) { this.c = c; }, click() {} });
  let gir; globalThis.confirm = () => true; globalThis.addEventListener ||= () => {}; globalThis.removeEventListener ||= () => {};
  kuryeBolumu({ S, acik, kaydet: async a => { iz.kayit.push(a); }, kutu: (...c) => c, uyari: (s, ...c) => { iz.sonuc = c.join(''); return c; },
    el: (t, o) => { const e = Object.assign(oge(), o); if (t === 'input') gir = e; return e; }, btn: (ad, f) => { dugme[ad] = f; return {}; }, calistir: async f => { try { await f(); } catch (e) { iz.alert.push(e.message); } } });
  return { dugme, iz, sec: f => { gir.files = f; return gir.degisti(); } };
}
test('kurye Drive\'a bağlı değilse açılmaz; bağlıysa ayar yazılır', async () => {
  const a = ekran({ kuryeDurum: async () => ({ bagli: false, neden: 'bağlı değil' }) }, false); await a.dugme['Kuryeyi aç'](); assert.deepEqual(a.iz.kayit, []); assert.deepEqual(a.iz.alert, ['bağlı değil']);
  const b = ekran({ kuryeDurum: async () => ({ bagli: true }) }, false); await b.dugme['Kuryeyi aç'](); assert.deepEqual(b.iz.kayit, [true]);
});
test('taşıma: biri olmazsa ötekiler sürer ve sayısı söylenir', async () => {
  const t = [], S = { kuryeDurum: async () => ({ bagli: true }), kuryeEksikleri: async () => ({ depodaki: [{ ad: 'x' }, { ad: 'y' }] }), depodakiKucukler: async () => ['k1'], kuryeBelgeTasi: async b => { if (b.ad === 'x') throw new Error('x olmadı'); t.push(b.ad); }, kucukTasi: async o => { t.push(o); } };
  const a = ekran(S, true); await a.dugme["Supabase'dekileri Drive'a taşı"](); assert.deepEqual(t.sort(), ['k1', 'y']); assert.match(a.iz.sonuc, /^2 dosya.*1 dosya olmadı.*x olmadı/);
});
test('klasörden yükleme, sohbette eksik görünen mesajı da tamamlar', async () => {
  const o = await ozet(new TextEncoder().encode('foto').buffer), yaz = [];
  const a = ekran({ kuryeDurum: async () => ({ bagli: true }), kuryeEksikleri: async () => ({ eksik: new Map([[o, { ad: 'f.jpg', boyut: 4, klasor: ['Sohbetler', 'A'], mesajlar: ['m1'] }]]) }), kuryeKoy: async x => { assert.equal(x.ozet, o); return 'KIMLIK'; }, kuryeMesajYaz: async (m, id) => { yaz.push([m, id]); } }, true);
  await a.sec([new File(['foto'], 'f.jpg')]); assert.deepEqual(yaz, [[['m1'], 'KIMLIK']]); assert.match(a.iz.sonuc, /^1 dosya/);
});
