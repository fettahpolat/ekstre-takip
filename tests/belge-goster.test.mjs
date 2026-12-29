import test from 'node:test';
import assert from 'node:assert/strict';
import { dosyaTuru, belgePenceresi } from '../js/belge-goster.js';

test('dosya türü: PDF ve resim sayfada açılır, başkası açılmaz', () => {
  assert.equal(dosyaTuru('dekont.PDF', null), 'pdf');
  assert.equal(dosyaTuru('x', 'application/pdf'), 'pdf');
  assert.equal(dosyaTuru('fis.jpeg', ''), 'resim');
  assert.equal(dosyaTuru('x', 'image/png'), 'resim');
  assert.equal(dosyaTuru('liste.xlsx', 'application/vnd.ms-excel'), null);
});

// Sahte DOM: pencere açılır, PDF çizilir, hata olursa Drive bağlantısı çıkar
class N { constructor(t) { this.tagName = t; this.children = []; this.a = {}; this.className = ''; }
  append(...c) { for (const x of c) { if (x && typeof x === 'object') x.parent = this; this.children.push(x); } }
  replaceChildren(...c) { this.children = []; this.append(...c); } remove() { if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); }
  addEventListener() {} setAttribute(k, v) { this.a[k] = v; } get metin() { return this.children.map(x => (typeof x === 'string' ? x : x.metin)).join(' '); } }
const bul = (n, f) => (f(n) ? n : (n.children || []).reduce((s, c) => s || (typeof c === 'object' ? bul(c, f) : null), null));
globalThis.document = { createElement: t => new N(t), addEventListener() {}, removeEventListener() {} };
const bekle = () => new Promise(r => setTimeout(r, 0));

test('belge penceresi PDF\'i çizer; alınamazsa Drive bağlantısı gösterir', async () => {
  const kap = new N('body'), cizilen = [];
  belgePenceresi({ id: 'b1', ad: 'dekont.pdf' }, { kap, oku: async () => new Uint8Array([1, 2]).buffer, ciz: async (buf, k) => { cizilen.push(buf.byteLength); k.append(new N('canvas')); return { sayfa: 1, toplam: 1 }; } });
  await bekle(); await bekle();
  assert.deepEqual(cizilen, [2]); assert.ok(bul(kap, n => n.tagName === 'canvas')); assert.ok(!kap.metin.includes('açılıyor'));
  const kap2 = new N('body');
  belgePenceresi({ id: 'b2', ad: 'ekstre.pdf' }, { kap: kap2, drive: 'https://drive.google.com/file/d/ORNEK_KIMLIK_1/view', oku: async () => { throw new Error('betik cevap vermedi'); }, ciz: async () => {} });
  await bekle(); await bekle();
  assert.match(kap2.metin, /betik cevap vermedi/);
  assert.equal(bul(kap2, n => n.tagName === 'a')?.a.href, 'https://drive.google.com/file/d/ORNEK_KIMLIK_1/view');
});
