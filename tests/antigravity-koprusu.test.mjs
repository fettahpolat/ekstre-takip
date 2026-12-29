// Köprü sahte agy ve sahte Ollama ile denenir; gerçek hesap ve model kullanılmaz
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ARAC = resolve('tools/yerel-model.mjs');
async function calistir(agy, sonra) {
  const k = mkdtempSync(join(tmpdir(), 'kopru-')); let ollama = 0;
  const s = createServer((q, r) => { ollama++; q.resume(); r.end(JSON.stringify({ message: { content: 'yerel cevap' } })); });
  await new Promise(b => s.listen(0, '127.0.0.1', b));
  writeFileSync(join(k, 'gorev.md'), 'Uydurma görev');
  if (agy) writeFileSync(join(k, 'agy'), '#!/usr/bin/env node\n' + agy, { mode: 0o755 });
  const bir = () => new Promise(b => {
    const c = spawn(process.execPath, [ARAC, '--antigravity', '--gorev', join(k, 'gorev.md')], { env: { ...process.env, TMPDIR: k, AGY_YOLU: join(k, 'agy'), AGY_MODEL: '', AGY_SURE: '3', OLLAMA_HOST: `http://127.0.0.1:${s.address().port}` } });
    let o = '', e = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => e += d); c.on('close', kod => b({ kod, o: o.trim(), e }));
  });
  try { const r = await bir(); if (sonra) await sonra(bir, k); return { ...r, ollama }; } finally { s.close(); rmSync(k, { recursive: true, force: true }); }
}
const secenek = { skip: process.platform === 'win32', concurrency: true };
test('Antigravity köprüsü', secenek, async (t) => {
  await Promise.all([
    t.test('çalışınca cevabı kullanılır; izin atlayan seçenek verilmez, depo klasöründe çalışmaz', async () => {
      const r = await calistir("const a=process.argv.slice(2);console.log(a[0]==='-p'&&a.length===2&&a[1].includes('Uydurma görev')&&!require('fs').existsSync('package.json')?'agy cevabı':'yanlış çağrı')");
      assert.deepEqual([r.kod, r.o, r.ollama], [0, 'agy cevabı', 0]);
    }),
    t.test('kota bitince yerel modele geçer ve yarım saat Antigravity denenmez', async () => {
      const r = await calistir("require('fs').appendFileSync(process.env.TMPDIR+'/sayac','x');console.error('RESOURCE_EXHAUSTED: quota');process.exit(1)", async (bir, k) => {
        assert.match((await bir()).e, /az önce bitmişti/); assert.ok(existsSync(join(k, 'agy-kota-bitti')));
        assert.equal((await import('node:fs')).readFileSync(join(k, 'sayac'), 'utf8'), 'x');
      });
      assert.equal(r.o, 'yerel cevap'); assert.match(r.e, /kotası bitti/);
    }),
    t.test('takılırsa kapatılır, yerel modele geçer', async () => {
      const r = await calistir("console.log('yarım');setInterval(()=>{},1000)");
      assert.equal(r.o, 'yerel cevap'); assert.match(r.e, /bitmedi/);
    }),
    t.test('boş cevapta ve kurulu değilken yerel modele geçer', async () => {
      const [a, b] = await Promise.all([calistir(' '), calistir(null)]);
      assert.equal(a.o, 'yerel cevap'); assert.match(a.e, /boş cevap/); assert.equal(b.o, 'yerel cevap'); assert.match(b.e, /kurulu değil/);
    }),
    t.test('içinde "quota" geçen uzun ve başarılı cevap kota hatası sayılmaz', async () => {
      const r = await calistir("console.log('quota '+'a'.repeat(500))"); assert.equal(r.ollama, 0);
    }),
  ]);
});
