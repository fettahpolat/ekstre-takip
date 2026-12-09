const ENV = { SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'k', CRON_SECRET: 'abcdefghijklmnopqrstuvwxyz12', ANTHROPIC_API_KEY: 'sk-test', TELEGRAM_BOT_TOKEN: 'b', TELEGRAM_CHAT_ID: 'c' };
let isleyici; globalThis.Deno = { env: { get: k => ENV[k] }, serve: f => { isleyici = f; } };
const giden = [];
const cevaplar = [
  { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'veri_sorgula', input: { tablo: 'ekstreler', filtre: [['donem', 'eq', '2026-12']] } }] },
  { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Aralık dönem borcu 26.248,41 TL.' }] },
];
const asilFetch = globalThis.fetch;
globalThis.fetch = async (url, o) => {
  giden.push([String(url).replace(/bot[^/]+/, 'bot***'), JSON.parse(o.body)]);
  if (String(url).includes('anthropic')) return new Response(JSON.stringify(cevaplar.shift()), { status: 200 });
  return new Response('{}', { status: 200 });
};
const { VT } = await import('/tmp/posta/sb2.mjs');
await import('/tmp/posta/afn.mjs');
const iste = async (govde, b = {}) => { const r = await isleyici(new Request('https://x/functions/v1/asistan', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://fettahpolat.github.io', ...b }, body: JSON.stringify(govde) })); return [r.status, await r.json()]; };
console.log('yetkisiz:', JSON.stringify(await iste({ islem: 'sohbet', metin: 'x' })));
let r = await iste({ islem: 'sohbet', oturum: 'o1', metin: 'Aralık Yapı Kredi borcum ne?' }, { authorization: 'Bearer iyi-jeton' });
console.log('sohbet:', JSON.stringify(r));
console.log('API isteği: model', giden[0][1].model, '| araç sayısı', giden[0][1].tools.length, '| 2. istekte araç sonucu:', JSON.stringify(giden[1][1].messages.at(-1).content[0]).slice(0, 160));
console.log('kayıtlı mesajlar:', VT.asistan_mesajlari.map(m => m.rol + ':' + m.metin.slice(0, 30)), 'kullanım:', JSON.stringify(VT.ayarlar));
r = await iste({}, { 'x-cron-secret': ENV.CRON_SECRET });
console.log('cron:', r[0], r[1].bulgular.length, 'bulgu, telegram:', r[1].telegram, '|', giden.at(-1)[1].text);
ENV.ANTHROPIC_API_KEY = '';
console.log('anahtarsız:', JSON.stringify(await iste({ islem: 'sohbet', metin: 'x' }, { authorization: 'Bearer iyi-jeton' })));
process.exit(0);
