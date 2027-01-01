import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as Y from '../js/yerel-model.js';
import * as A from '../js/asistan.js';
import { cariDurumu } from '../js/cari.js';

const istek = { model: 'm', max_tokens: 50, system: 'KURAL', tools: [{ name: 'ara', description: 'd', input_schema: { type: 'object' } }], messages: [
  { role: 'user', content: 'soru' },
  { role: 'assistant', content: [{ type: 'text', text: 'bakıyorum' }, { type: 'tool_use', id: 'a1', name: 'ara', input: { x: 1 } }] },
  { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a1', content: 'sonuç' }] }, { role: 'assistant', content: 'eski cevap' }] };

test('ollamaIstek: kurallar, araç çağrısı ve araç sonucu taşınır', () => {
  const o = Y.ollamaIstek(istek);
  assert.deepEqual(o.messages, [{ role: 'system', content: 'KURAL' }, { role: 'user', content: 'soru' }, { role: 'assistant', content: 'bakıyorum', tool_calls: [{ function: { name: 'ara', arguments: { x: 1 } } }] },
    { role: 'tool', tool_name: 'ara', content: 'sonuç' }, { role: 'assistant', content: 'eski cevap' }]);
  assert.equal(o.stream, false); assert.equal(o.options.num_predict, 50); assert.equal(o.tools[0].function.name, 'ara');
});
test('ollamaCevap: araç, bozuk girdi, düşünme metni, kesilen cevap', () => {
  const c = Y.ollamaCevap({ message: { content: '<think>gizli</think>Merhaba', tool_calls: [{ function: { name: 'ara', arguments: '{"x":2}' } }, { function: { name: 'ara', arguments: '{bozuk' } }] } });
  assert.equal(c.stop_reason, 'tool_use'); assert.equal(c.content[0].text, 'Merhaba'); assert.deepEqual(c.content[1].input, { x: 2 }); assert.deepEqual(c.content[2].input, {}); assert.notEqual(c.content[1].id, c.content[2].id);
  assert.equal(Y.ollamaCevap({ done_reason: 'length', message: { content: 'yarım' } }).stop_reason, 'max_tokens');
});
test('openai uyumlu çeviri', () => {
  const o = A.openaiIstek(istek);
  assert.equal(o.messages[0].content, 'KURAL'); assert.equal(o.messages[2].tool_calls[0].function.arguments, '{"x":1}'); assert.deepEqual(o.messages[3], { role: 'tool', tool_call_id: 'a1', content: 'sonuç' });
  const c = A.openaiCevap({ choices: [{ finish_reason: 'tool_calls', message: { content: null, tool_calls: [{ id: 'z', function: { name: 'ara', arguments: '{"x":3}' } }] } }] });
  assert.deepEqual(c, { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'z', name: 'ara', input: { x: 3 } }] });
  assert.equal(A.openaiCevap({ choices: [{ finish_reason: 'stop', message: { content: 'tamam' } }] }).content[0].text, 'tamam');
});
test('yerelDurum: hazır, izin yok, kapalı', async () => {
  const ok = async () => ({ ok: true, json: async () => ({ models: [{ name: 'gomme', capabilities: ['tools', 'embedding'] }, { name: 'a', capabilities: ['tools'] }, { name: 'resim', capabilities: ['vision'] }, { name: Y.ONERILEN[0], capabilities: ['tools'] }] }) });
  assert.deepEqual(await Y.yerelDurum(ok), { durum: 'hazir', modeller: [Y.ONERILEN[0], 'a'] });
  assert.equal((await Y.yerelDurum(async (u, o) => { if (o.mode === 'no-cors') return {}; throw new TypeError('x'); })).durum, 'izin_yok');
  assert.equal((await Y.yerelDurum(async () => { throw new TypeError('x'); })).durum, 'kapali');
});
test('bellekOku: PostgreSQL gibi süzer', () => {
  const v = { t: [{ id: 1, ad: 'Işık İnşaat', tutar: '12.50', user_id: 'u' }, { id: 2, ad: 'Demir', tutar: 100, user_id: 'u' }, { id: 3, ad: null, tutar: null }] };
  const o = (x) => Y.bellekOku(v, { tablo: 't', filtre: [], alanlar: [], sirala: null, sinir: 10, ...x }).map(r => r.id);
  assert.deepEqual(o({ filtre: [['ad', 'ilike', '%ışık i%']] }), [1]); assert.deepEqual(o({ filtre: [['tutar', 'gte', 13]] }), [2]); assert.deepEqual(o({ filtre: [['ad', 'neq', 'Demir']] }), [1]);
  assert.deepEqual(o({ filtre: [['ad', 'is', null]] }), [3]); assert.deepEqual(o({ sirala: 'tutar' }), [1, 2, 3]); assert.deepEqual(o({ sirala: '-tutar', sinir: 2 }), [3, 2]);
  assert.deepEqual(Y.bellekOku(v, { tablo: 't', filtre: [['id', 'eq', 1]], alanlar: [], sirala: null, sinir: 1 })[0], { id: 1, ad: 'Işık İnşaat', tutar: '12.50' });
});
test('cariDurumu: kuruşu kuruşuna, ada göre süzer', () => {
  const v = { santiyeler: [{ id: 's', ad: 'IŞIK Konut' }], cariler: [{ id: 'c', ad: 'Sıva Usta' }, { id: 'd', ad: 'Beton' }], hareketler: [{ santiye_id: 's', cari_id: 'c', tur: 'borc', tutar: 0.1 }, { santiye_id: 's', cari_id: 'c', tur: 'borc', tutar: 0.2 }, { santiye_id: 's', cari_id: 'd', tur: 'odeme', tutar: 5 }] };
  assert.deepEqual(cariDurumu(v, { santiye: 'ışık', cari: 'sıva' }).satirlar, [{ santiye: 'IŞIK Konut', cari: 'Sıva Usta', is_mal: 0.3, odenen: 0, kalan_borc: 0.3, durum: 'Biz bu cariye 0,30 TL borçluyuz' }]);
  const h = cariDurumu(v); assert.equal(h.toplam_borcumuz, 0.3); assert.equal(h.toplam_fazla_odenen, 5); assert.match(h.satirlar[1].durum, /5,00 TL fazla/);
});
test('sohbet: tutar toplamını kod verir, cari_durumu yalnız ctx varsa sunulur', async () => {
  const gelen = [], cevap = [{ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: '1', name: 'veri_sorgula', input: { tablo: 'odemeler' } }, { type: 'tool_use', id: '2', name: 'cari_durumu', input: {} }] }, { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] }];
  const ctx = { bugun: '2026-12-25', oku: async () => [{ tutar: '0.10' }, { tutar: 0.2 }], cariDurumu: async () => ({ satirlar: [] }) };
  await A.sohbet({ gecmis: [], metin: 'x', ctx, model: 'm', api: async i => { gelen.push(structuredClone({ ...i })); return cevap.shift(); } });
  assert.match(gelen[1].messages.at(-1).content[0].content, /"tutar_toplami":\{"hepsi":0\.3\}/); assert.ok(!gelen[1].messages.at(-1).content[1].is_error);
  assert.ok(gelen[0].tools.some(t => t.name === 'cari_durumu')); assert.ok(!A.ARACLAR.some(t => t.name === 'cari_durumu'));
});
test('index.html yalnız yerel modelin ve Drive betiğinin adresine izin verir', () => {
  const k = readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/connect-src ([^;]+)/)[1];
  // script.google.com: yalnız Drive'da duran belgeyi sayfada göstermek için kullanıcının kendi betiği (js/drive-yedek.js doGet)
  assert.equal(k, `'self' https://*.supabase.co https://muhasebe-dosya.fettahpolat.dev https://script.google.com https://script.googleusercontent.com ${Y.OLLAMA}`);
});
