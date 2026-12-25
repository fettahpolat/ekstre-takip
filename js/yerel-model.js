/* Yerel model bağlantısı: tarayıcı, bu bilgisayarda çalışan Ollama ile doğrudan konuşur (ücretsiz; kayıtlar bilgisayardan çıkmaz).
   Asistan çekirdeği (js/asistan.js) tek biçimle, Anthropic Messages biçimiyle çalışır; burada Ollama /api/chat biçimine çevrilir. DOM yok.
   Adres index.html'deki güvenlik kuralında (connect-src) da yazılıdır; biri değişirse öbürü de değişir. */
export const OLLAMA = 'http://127.0.0.1:11434';
export const ONERILEN = ['qwen3.8:27b-mlx', 'qwen3-coder:30b'];   // denenmiş sıra (ilki daha güvenilir, ikincisi daha hızlı); yoksa araç kullanabilen ilk model seçilir

const metinleri = l => l.filter(p => p.type === 'text').map(p => p.text).join('\n');

export function ollamaIstek(istek, { numCtx = 32768 } = {}) {
  const adlar = new Map(), mesajlar = [{ role: 'system', content: istek.system }];
  for (const m of istek.messages) {
    if (typeof m.content === 'string') { mesajlar.push({ role: m.role, content: m.content }); continue; }
    if (m.role === 'assistant') {
      const cagri = m.content.filter(p => p.type === 'tool_use');
      for (const p of cagri) adlar.set(p.id, p.name);
      mesajlar.push({ role: 'assistant', content: metinleri(m.content), ...(cagri.length ? { tool_calls: cagri.map(p => ({ function: { name: p.name, arguments: p.input || {} } })) } : {}) });
    } else {
      for (const p of m.content.filter(p => p.type === 'tool_result')) mesajlar.push({ role: 'tool', tool_name: adlar.get(p.tool_use_id) || '', content: p.content });
      const t = metinleri(m.content); if (t) mesajlar.push({ role: 'user', content: t });
    }
  }
  return { model: istek.model, stream: false, think: false, keep_alive: '15m', options: { num_ctx: numCtx, num_predict: istek.max_tokens, temperature: 0.1 },
    tools: istek.tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } })), messages: mesajlar };
}

let sayac = 0;
export function ollamaCevap(j) {
  const m = j?.message || {}, cagri = m.tool_calls || [], metin = String(m.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const girdi = a => { if (typeof a !== 'string') return a || {}; try { return JSON.parse(a) || {}; } catch { return {}; } };
  return { stop_reason: cagri.length ? 'tool_use' : j?.done_reason === 'length' ? 'max_tokens' : 'end_turn',
    content: [...(metin ? [{ type: 'text', text: metin }] : []), ...cagri.map(c => ({ type: 'tool_use', id: `yerel_${++sayac}`, name: c.function?.name || '', input: girdi(c.function?.arguments) }))] };
}

/* { durum: 'hazir', modeller } | { durum: 'izin_yok' } (Ollama açık, siteye izin verilmemiş) | { durum: 'kapali' } */
export async function yerelDurum(getir = fetch) {
  const adres = OLLAMA + '/api/tags', sure = () => AbortSignal.timeout(20000);   // tarayıcı ilk seferde izin sorar
  try {
    const r = await getir(adres, { signal: sure() }); if (!r.ok) return { durum: 'izin_yok' };
    const l = ((await r.json()).models || []).filter(m => !m.capabilities || (m.capabilities.includes('tools') && !m.capabilities.includes('embedding'))).map(m => m.name);
    return { durum: 'hazir', modeller: [...ONERILEN.filter(x => l.includes(x)), ...l.filter(x => !ONERILEN.includes(x)).sort()] };
  } catch { /* aşağıda ayırt edilir */ }
  // İzin yoksa tarayıcı cevabı saklar ama sunucunun açık olduğu "no-cors" isteğiyle anlaşılır
  try { await getir(adres, { mode: 'no-cors', signal: sure() }); return { durum: 'izin_yok' }; } catch { return { durum: 'kapali' }; }
}

export async function ollama(istek, getir = fetch) {
  let r;
  try { r = await getir(OLLAMA + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ollamaIstek(istek)), signal: AbortSignal.timeout(280000) }); }
  catch (e) { throw new Error(e.name === 'TimeoutError' ? 'Yerel model 5 dakikada cevap veremedi. Daha küçük bir model seçin veya soruyu daraltın.' : 'Yerel modele ulaşılamadı. "Bağlantıyı dene" düğmesine basın.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 404 ? `"${istek.model}" modeli bu bilgisayarda yok; başka model seçin.` : `Yerel model: ${j.error || r.status}`);
  return ollamaCevap(j);
}

/* Deneme modunda veritabanı sorgusunun karşılığı. q: sorguDogrula çıktısı */
export function bellekOku(veri, q) {
  const kars = (a, b) => (a !== '' && b !== '' && !isNaN(a) && !isNaN(b) ? Number(a) - Number(b) : a < b ? -1 : a > b ? 1 : 0), kucuk = s => String(s).toLocaleLowerCase('tr');
  const desen = d => new RegExp('^' + kucuk(d).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '[\\s\\S]*').replace(/_/g, '[\\s\\S]') + '$');
  const uyar = (x, [a, op, d]) => {
    const v = x[a];
    if (op === 'is') return d === null || d === 'null' ? v == null : String(v) === String(d);
    if (v == null) return false;
    if (op === 'ilike') return desen(d).test(kucuk(v));
    const k = kars(typeof v === 'number' ? v : String(v), typeof d === 'number' ? d : String(d));
    return { eq: k === 0, neq: k !== 0, gte: k >= 0, lte: k <= 0, gt: k > 0, lt: k < 0 }[op];
  };
  const l = (veri[q.tablo] || []).filter(x => q.filtre.every(f => uyar(x, f)));
  if (q.sirala) {
    const ters = q.sirala.startsWith('-'), a = q.sirala.replace(/^-/, '');
    l.sort((x, y) => { const p = x[a], r = y[a]; if (p == null || r == null) return (p == null) - (r == null) ? ((p == null) - (r == null)) * (ters ? -1 : 1) : 0; return kars(p, r) * (ters ? -1 : 1); });
  }
  return l.slice(0, q.sinir).map(({ user_id, ...x }) => (q.alanlar.length ? Object.fromEntries(q.alanlar.filter(a => a in x).map(a => [a, x[a]])) : x));
}
