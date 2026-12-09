import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Üretilen Edge Function dosyasını sahte Deno ve sahte veritabanıyla çalıştırır (ağ yok, anahtar yok).
async function kur(tablolar0) {
  const tablolar = { bildirim_kaydi: [], ...tablolar0 };
  const kaynak = readFileSync(new URL('../supabase/functions/bildirim/index.ts', import.meta.url), 'utf8')
    .replace(/^import .*createClient.*$/m, 'const createClient = globalThis.__sahteIstemci;');
  const dir = mkdtempSync(join(tmpdir(), 'fn-')), yol = join(dir, 'fn.mjs');
  writeFileSync(yol, kaynak);
  const gonderilen = [];
  const sorgu = t => { const q = { insert: async () => ({ data: [], error: null }), select: () => q, eq: () => q, order: () => q, range: () => q,
    single: async () => ({ data: { user_id: 'U' }, error: null }),
    then: (ok, red) => Promise.resolve(tablolar[t] ? { data: tablolar[t], error: null } : { data: null, error: { message: `relation "public.${t}" does not exist` } }).then(ok, red) };
    return q; };
  globalThis.__sahteIstemci = () => ({ from: t => (t === 'sahip' ? { select: () => ({ single: async () => ({ data: { user_id: 'U' }, error: null }) }) } : sorgu(t)) });
  const ortam = { CRON_SECRET: 'x'.repeat(24), SUPABASE_URL: 'http://x', SUPABASE_SERVICE_ROLE_KEY: 'k', TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1' };
  globalThis.Deno = { env: { get: a => ortam[a] }, serve: h => (globalThis.__isleyici = h) };
  globalThis.fetch = async (url, o) => { gonderilen.push(JSON.parse(o.body).text); return { ok: true, text: async () => '' }; };
  await import(yol + '?' + Math.random());
  const cagir = (govde = {}) => globalThis.__isleyici(new Request('http://x', { method: 'POST', headers: { 'x-cron-secret': ortam.CRON_SECRET }, body: JSON.stringify(govde) }));
  return { cagir, gonderilen };
}
const kart = { id: 'k', banka: 'VakıfBank', ad: 'Ticari', tur: 'kart', segment: 'bireysel', kesim_gunu: 5, son_odeme_farki: 10, limit_tutari: 80000, ayarlar: {}, baslangic_donem: '2026-09', aktif: true };
const ekstre = { id: 'e', hesap_id: 'k', donem: '2026-11', kesim_tarihi: '2026-11-05', son_odeme_tarihi: '2026-11-15', donem_borcu: 20000, asgari_tutar: 4000 };
const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());

test('bildirim fonksiyonu: kimlik doğrulaması olmadan çağrılamaz', async () => {
  const { cagir } = await kur({ hesaplar: [kart], ekstreler: [], odemeler: [], ayarlar: [], para_hareketleri: [] });
  const r = await globalThis.__isleyici(new Request('http://x', { method: 'POST', body: '{}' }));
  assert.equal(r.status, 401); assert.ok(cagir);
});
test('bildirim fonksiyonu: para hareketi 002 tablosu yoksa da çalışır (eski kurulum bozulmaz)', async () => {
  const { cagir, gonderilen } = await kur({ hesaplar: [kart], ekstreler: [ekstre], odemeler: [], ayarlar: [] });   // para_hareketleri tablosu yok
  const r = await cagir({ test: true });
  assert.equal(r.status, 200); assert.equal(gonderilen.length, 1);
});
const gunEkle = (t, n) => new Date(Date.parse(t + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
test('bildirim fonksiyonu: kart borcuna para hareketi ödeme sayılır, gecikme uyarısı gelmez', async () => {
  const kesim = gunEkle(bugun, -12), sonOdeme = gunEkle(bugun, -2);
  const e = { ...ekstre, donem: kesim.slice(0, 7), kesim_tarihi: kesim, son_odeme_tarihi: sonOdeme };
  const temel = { hesaplar: [{ ...kart, kesim_gunu: Number(kesim.slice(8)), baslangic_donem: kesim.slice(0, 7) }], ekstreler: [e], odemeler: [], ayarlar: [{ anahtar: 'bildirim', deger: { gunler: [0, 1, 3, 7], telegram: true, email: false } }] };
  // ödeme yok: gecikme uyarısı gelmeli (testin uyarıyı yakalayabildiğini kanıtlar)
  let k = await kur({ ...temel, para_hareketleri: [] });
  await k.cagir();
  assert.match(k.gonderilen.join('\n'), /GECİKMİŞ/);
  // aynı borç para hareketiyle ödenmiş: uyarı gelmemeli
  k = await kur({ ...temel, para_hareketleri: [{ id: 'h1', kim: 'sahip', nasil: 'havale', kime: 'kart', ne_icin: 'kart_borcu', hesap_id: 'k', tutar: 20000, tarih: gunEkle(sonOdeme, -1) }] });
  await k.cagir();
  assert.ok(!/GECİKMİŞ/.test(k.gonderilen.join('\n')), k.gonderilen.join('\n'));
});
