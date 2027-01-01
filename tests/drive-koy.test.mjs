import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, renameSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hedefAdi, koy } from '../tools/drive-koy.mjs';

test('hedef adı Türkiye gününe göre, güvenli ve uzantılı', () => {
  assert.equal(hedefAdi('a'.repeat(64), 'Ödeme dekontu.pdf', '2026-11-30T22:30:00.000Z'), join('2026', '12', '01_aaaaaaaaaa_Odeme_dekontu.pdf'));
  assert.ok(hedefAdi('c'.repeat(64), 'DOC-1.', '2026-01-02T10:00:00.000Z').endsWith('_DOC-1'));
  assert.ok(!hedefAdi('b'.repeat(64), '../../kotu.pdf', '2026-01-02T10:00:00.000Z').includes('..'));
});
test('dosyalar bir kez konur, yeniden çalışınca kopyalanmaz, kimlik listeye yazılır', async () => {
  const k = mkdtempSync(join(tmpdir(), 'dk-')), ic = Buffer.from('uydurma dekont'), ozet = createHash('sha256').update(ic).digest('hex');
  const kaynak = join(k, 'x.pdf'), drive = join(k, 'drive'); mkdirSync(drive); writeFileSync(kaynak, ic);
  const m = { zaman: '2026-05-04T10:00:00.000Z', ek: { ozet } };
  writeFileSync(join(k, 'paket.json'), JSON.stringify({ mesajlar: [m, m, { zaman: m.zaman, ek: null }] })); writeFileSync(join(k, 'dosyalar.json'), JSON.stringify([{ ozet, yol: kaynak, ad: 'Dekont.pdf' }]));
  const c = { paketKlasoru: k, hedef: join(drive, 'Sohbet'), kimlik: async () => 'uydurma-kimlik-1' };
  const kuru = await koy(c); assert.equal(kuru.ozet.yeni, 1); assert.deepEqual(readdirSync(drive), []);
  const a = await koy({ ...c, uygula: true }); assert.deepEqual([a.ozet.yeni, a.ozet.kimlikli, a.ozet.hatali.length], [1, 1, 0]);
  assert.equal(a.liste[ozet].drive_id, 'uydurma-kimlik-1');
  assert.deepEqual(readFileSync(join(drive, 'Sohbet', hedefAdi(ozet, 'Dekont.pdf', m.zaman))), ic);
  const b = await koy({ ...c, uygula: true }); assert.deepEqual([b.ozet.yeni, b.ozet.duran], [0, 1]);
  const y = join(drive, 'Sohbet', hedefAdi(ozet, 'Dekont.pdf', m.zaman)); renameSync(y, y + '.pdf');   // Drive adı değiştirdi: ikinci kopya konmaz
  const d = await koy({ ...c, uygula: true }); assert.deepEqual([d.ozet.yeni, d.ozet.duran, d.ozet.hatali.length], [0, 1, 0]);
  await assert.rejects(koy({ ...c, hedef: join(k, 'yok', 'Sohbet'), uygula: true }));
});
