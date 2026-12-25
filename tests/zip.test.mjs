import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync, crc32 } from 'node:zlib';
import { zipOku } from '../js/zip.js';
import * as B from '../js/belge.js';

// Test için küçük bir ZIP yazıcı (yerel başlık + merkezi dizin + bitiş kaydı)
function zipYaz(dosyalar) {
  const parca = [], dizin = []; let konum = 0;
  for (const { ad, veri, yontem = 8, bayrak = 0 } of dosyalar) {
    const adB = Buffer.from(ad, 'utf8'), ham = Buffer.from(veri), sik = yontem === 8 ? deflateRawSync(ham) : ham, crc = crc32(ham);
    const yerel = Buffer.alloc(30); yerel.writeUInt32LE(0x04034b50, 0); yerel.writeUInt16LE(20, 4); yerel.writeUInt16LE(bayrak | 0x800, 6);
    yerel.writeUInt16LE(yontem, 8); yerel.writeUInt32LE(crc, 14); yerel.writeUInt32LE(sik.length, 18); yerel.writeUInt32LE(ham.length, 22); yerel.writeUInt16LE(adB.length, 26);
    const m = Buffer.alloc(46); m.writeUInt32LE(0x02014b50, 0); m.writeUInt16LE(20, 4); m.writeUInt16LE(20, 6); m.writeUInt16LE(bayrak | 0x800, 8); m.writeUInt16LE(yontem, 10);
    m.writeUInt32LE(crc, 16); m.writeUInt32LE(sik.length, 20); m.writeUInt32LE(ham.length, 24); m.writeUInt16LE(adB.length, 28); m.writeUInt32LE(konum, 42);
    dizin.push(Buffer.concat([m, adB])); parca.push(yerel, adB, sik); konum += 30 + adB.length + sik.length;
  }
  const d = Buffer.concat(dizin), son = Buffer.alloc(22);
  son.writeUInt32LE(0x06054b50, 0); son.writeUInt16LE(dosyalar.length, 8); son.writeUInt16LE(dosyalar.length, 10); son.writeUInt32LE(d.length, 12); son.writeUInt32LE(konum, 16);
  const b = Buffer.concat([...parca, d, son]);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}

test('zip: deflate, saklı ve Türkçe ad; filtre yalnız istenenleri açar', async () => {
  const z = zipYaz([{ ad: '_chat.txt', veri: 'merhaba\n'.repeat(500) }, { ad: 'DEKONT şubat.pdf', veri: 'PDFVERI', yontem: 0 }, { ad: 'klasor/x.jpg', veri: 'JPG' }]);
  const hepsi = await zipOku(z);
  assert.equal(hepsi.length, 3);
  assert.equal(new TextDecoder().decode(hepsi[0].veri), 'merhaba\n'.repeat(500));
  assert.equal(hepsi[1].ad, 'DEKONT şubat.pdf'); assert.equal(new TextDecoder().decode(hepsi[1].veri), 'PDFVERI');
  const yalniz = await zipOku(z, ad => ad.endsWith('.txt'));
  assert.deepEqual(yalniz.map(x => x.ad), ['_chat.txt']);
});
test('zip: şifreli, bozuk ve ZIP olmayan dosya reddedilir', async () => {
  await assert.rejects(zipOku(zipYaz([{ ad: 'a.txt', veri: 'x', bayrak: 1 }])), /Şifreli/);
  await assert.rejects(zipOku(new TextEncoder().encode('bu zip degil').buffer), /ZIP dosyası değil/);
  const z = new Uint8Array(zipYaz([{ ad: 'a.txt', veri: 'xyz' }])); z[0] = 0;   // yerel başlık imzası bozuk
  await assert.rejects(zipOku(z.buffer), /bozuk/);
});
test('belge: özet, güvenli ad, arşiv yolu, tür', async () => {
  assert.equal(await B.ozet(new TextEncoder().encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(B.guvenliAd('Dekont şubat (1).pdf'), 'Dekont_subat_1_.pdf');
  assert.ok(!B.guvenliAd('../../etc/passwd').includes('/') && !B.guvenliAd('../../etc/passwd').startsWith('.'));   // yol atlatma olmaz
  assert.equal(B.arsivYolu('U1', '2026-11-30', 'abcdef0123456789', 'Şube dekontu.pdf'), 'U1/2026/11/abcdef0123-Sube_dekontu.pdf');
  assert.equal(B.turBul('a.PDF', 'application/pdf'), 'application/pdf');
  assert.equal(B.turBul('a.jpg', 'application/octet-stream'), 'image/jpeg');
  assert.equal(B.turBul('virus.exe'), null);
  assert.equal(B.turBul('a.pdf', 'image/png'), null);   // uzantı ile içerik türü çelişirse reddedilir
});

test('zipYaz: yazılan ZIP geri okunur (Türkçe ad, boş dosya, ikili veri)', async () => {
  const { zipYaz, crc32 } = await import('../js/zip.js');
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);   // CRC-32'nin bilinen sınama değeri
  const l = [{ ad: 'kayitlar.json', veri: new TextEncoder().encode('{"ş":1}') }, { ad: 'dosyalar/u/çek ığü.pdf', veri: Uint8Array.from({ length: 70000 }, (_, i) => i % 251) }, { ad: 'bos', veri: new Uint8Array(0) }];
  const b = await new Blob(zipYaz(l, new Date(2026, 11, 23, 10, 30))).arrayBuffer(), o = await zipOku(b);
  assert.deepEqual(o.map(x => x.ad), l.map(x => x.ad));
  for (const [i, x] of o.entries()) assert.deepEqual(Buffer.from(x.veri), Buffer.from(l[i].veri));
  assert.throws(() => zipYaz([l[0], l[0]]), /aynı adlı/);
});
