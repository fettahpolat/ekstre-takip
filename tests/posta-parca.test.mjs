import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paketle, paketAc, parcaListesi, postaYolu, taslakEkYolu } from '../js/posta-parca.js';

const birlestir = async p => new Uint8Array(await new Blob(p).arrayBuffer());
test('dosya paketi: yazılan aynen okunur, Blob da olur, dosyalar kopyalanmaz', async () => {
  const b = await birlestir(paketle({ islem: 'gonder', konu: 'Şantiye çizimi' }, [new Uint8Array([1, 2, 3]), new Blob(['ğü']), new Uint8Array(0)]));
  const kaymis = new Uint8Array(b.length + 5); kaymis.set(b, 5);
  for (const x of [b, kaymis.subarray(5)]) {
    const r = paketAc(x);
    assert.equal(r.bilgi.konu, 'Şantiye çizimi'); assert.deepEqual(r.dosyalar.map(d => [...d]), [[1, 2, 3], [...new TextEncoder().encode('ğü')], []]);
    assert.equal(r.dosyalar[0].buffer, x.buffer);
  }
});
test('bozuk paket reddedilir', async () => {
  const b = await birlestir(paketle({}, [new Uint8Array(4)])), ham = o => { const j = new TextEncoder().encode(JSON.stringify(o)), u = new Uint8Array(4 + j.length); new DataView(u.buffer).setUint32(0, j.length); u.set(j, 4); return u; };
  for (const x of [new Uint8Array(2), b.subarray(0, b.length - 1), new Uint8Array([255, 255, 255, 255, 1]), ham({ boylar: [-1] }), ham({ boylar: 'x' }), ham({ boylar: [1.5] }), ham({ boylar: [9] })]) assert.throws(() => paketAc(x), /paketi bozuk/);
});
test('parça listesi: yazı, ek, satır içi resim, iletilmiş posta', () => {
  const r = parcaListesi({ type: 'multipart/mixed', childNodes: [
    { part: '1', type: 'multipart/related', childNodes: [{ part: '1.1', type: 'multipart/alternative', childNodes: [{ part: '1.1.1', type: 'text/plain' }, { part: '1.1.2', type: 'text/html' }] }, { part: '1.2', type: 'image/png', id: '<logo@x>', encoding: 'base64', size: 780 }] },
    { part: '2', type: 'application/PDF', encoding: 'base64', size: 7800, disposition: 'attachment', dispositionParameters: { filename: 'çizim.pdf' } },
    { part: '3', type: 'text/plain', disposition: 'attachment', parameters: { name: 'not.txt' }, size: 5 }, { part: '4', type: 'message/rfc822', childNodes: [{ part: '4.1', type: 'text/plain' }] }] });
  assert.equal(r.metin, '1.1.1'); assert.equal(r.html, '1.1.2');
  assert.deepEqual(r.ekler.map(e => [e.part, e.ad, e.boyut, e.satir_ici]), [['1.2', 'ek', 570, true], ['2', 'çizim.pdf', 5700, false], ['3', 'not.txt', 5, false], ['4', 'ileti.eml', 0, false]]);
  assert.equal(r.ekler[1].tur, 'application/pdf'); assert.equal(parcaListesi({ type: 'text/plain' }).metin, '1'); assert.deepEqual(parcaListesi(null), { metin: null, html: null, ekler: [] });
});
test('ek adresleri: posta sunucusundaki belge ve taslak eki', () => {
  assert.equal(postaYolu('U1/posta/2026/12/abc-dekont.pdf'), true); for (const y of ['U1/2026/12/abc.pdf', 'U1/posta-taslak/a/b.pdf', 'U1/posta/2026/12/../x', null]) assert.equal(postaYolu(y), false);
  assert.deepEqual(taslakEkYolu('imap:17:5'), { uidvalidity: 17, uid: 5 }); for (const y of ['U1/posta-taslak/a', 'imap:1', null]) assert.equal(taslakEkYolu(y), null);
  const desen = f => /postaYolu = \(?\w+\)? => (\/.+\/)\.test/.exec(readFileSync(new URL(f, import.meta.url), 'utf8'))[1];
  assert.equal(desen('../supabase/functions/yedek/index.ts'), desen('../js/posta-parca.js'));
});
