// Köprü sahte agy ve sahte Ollama ile denenir; gerçek hesap ve model kullanılmaz
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ARAC = resolve('tools/yerel-model.mjs');
async function calistir(agy, sonra, kurulu = ['nomic-embed-text', 'baska:1b', 'qwen3.5:4b'], ortam = {}, ek = []) {
  const k = mkdtempSync(join(tmpdir(), 'kopru-')); let ollama = 0, model = null;
  const s = createServer((q, r) => { ollama++; let g = ''; q.on('data', d => g += d).on('end', () => {
    if (q.url === '/api/tags') return r.end(JSON.stringify({ models: kurulu.map(name => ({ name })) }));
    model = JSON.parse(g).model; r.end(JSON.stringify({ message: { content: 'yerel cevap' } }));
  }); });
  await new Promise(b => s.listen(0, '127.0.0.1', b));
  writeFileSync(join(k, 'gorev.md'), 'Uydurma görev');
  if (agy) writeFileSync(join(k, 'agy'), '#!/usr/bin/env node\n' + agy, { mode: 0o755 });
  const bir = () => new Promise(b => {
    const c = spawn(process.execPath, [ARAC, ...ek, '--gorev', join(k, 'gorev.md')], { env: { ...process.env, TMPDIR: k, AGY_YOLU: join(k, 'agy'), AGY_MODEL: '', AGY_SURE: '3', YEREL_MODEL: '', OLLAMA_HOST: `http://127.0.0.1:${s.address().port}`, ...ortam } });
    let o = '', e = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => e += d); c.on('close', kod => b({ kod, o: o.trim(), e }));
  });
  try { const r = await bir(); if (sonra) await sonra(bir, k); return { ...r, ollama, model }; } finally { s.close(); rmSync(k, { recursive: true, force: true }); }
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
    t.test('giriş yapılmamışsa süre dolmadan yerel modele geçer, giriş adresini yazmaz', async () => {
      const r = await calistir("console.error('https://ornek.test/auth?state=gizli\\nWaiting for authentication (timeout 60s)...');setInterval(()=>{},1000)");
      assert.equal(r.o, 'yerel cevap'); assert.match(r.e, /giriş yapılmamış/); assert.doesNotMatch(r.e, /bitmedi|gizli/);
    }),
    t.test('boş cevapta ve kurulu değilken yerel modele geçer', async () => {
      const [a, b] = await Promise.all([calistir(' '), calistir(null)]);
      assert.equal(a.o, 'yerel cevap'); assert.match(a.e, /boş cevap/); assert.equal(b.o, 'yerel cevap'); assert.match(b.e, /kurulu değil/);
    }),
    t.test('gerçek kota hatası tanınır; günlük satırındaki "quota" kota sayılmaz', async () => {
      const gunluk = "console.error('I1229 12:23:04.857019       1 server_oauth.go:390] applyAuthResult: quotaProject=');console.error('W1229 12:23:04.937689     454 cache.go:303] Cache(retrieveUserQuotaSummary): failed');";
      const isaret = {}, bak = ad => async (bir, k) => { isaret[ad] = existsSync(join(k, 'agy-kota-bitti')); };
      const [kota, ag, iyi] = await Promise.all([
        calistir(gunluk + "console.error('AGY_ERROR: {\"status\":\"RESOURCE_EXHAUSTED\",\"error_code\":429}');process.exit(3)", bak('kota')),
        calistir(gunluk + "console.error('error: Eligibility check failed: tls: failed to verify certificate');process.exit(1)", bak('ag')),
        calistir(gunluk + "console.log('agy cevabı')", bak('iyi'))]);
      assert.match(kota.e, /kotası bitti/); assert.doesNotMatch(ag.e, /kotası/); assert.match(ag.e, /hata kodu 1: [^]*error: Eligibility/);
      assert.deepEqual([iyi.o, iyi.ollama], ['agy cevabı', 0]); assert.deepEqual(isaret, { kota: true, ag: false, iyi: false });
    }),
    t.test('--yerel verilirse Antigravity çağrılmaz', async () => {
      const r = await calistir("console.log('agy cevabı')", null, undefined, {}, ['--yerel']); assert.equal(r.o, 'yerel cevap'); assert.doesNotMatch(r.e, /Antigravity/);
    }),
    t.test('model verilmezse kurulu olan seçilir', async () => {
      const [a, b, c, d] = await Promise.all([calistir(null), calistir(null, null, ['nomic-embed-text', 'baska:1b']), calistir(null, null, ['nomic-embed-text']), calistir(null, null, undefined, { YEREL_MODEL: 'ozel:7b' })]);
      assert.deepEqual([a.model, b.model, d.model], ['qwen3.5:4b', 'baska:1b', 'ozel:7b']); assert.equal(c.kod, 1); assert.match(c.e, /model yok/);
    }),
    t.test('içinde "quota" geçen uzun ve başarılı cevap kota hatası sayılmaz', async () => {
      const r = await calistir("console.log('quota '+'a'.repeat(500))"); assert.equal(r.ollama, 0);
    }),
  ]);
});
