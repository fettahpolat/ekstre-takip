// Supabase istemcisinin daha geniş bir bellek içi taklidi (017 testi): in, not, lte, delete, depolama okuma/silme
export const VT = { sahip: [{ user_id: 'U1' }], postalar: [], belgeler: [], gelen_kutusu: [], ayarlar: [], depo: new Map() };
let say = 0;
function sorgu(t) {
  const f = []; let islem = 'select', veri = null, tek = false, sinir = null, secim = false, cakisma = null;
  const q = {
    select() { secim = true; return q; }, eq(k, v) { f.push(r => r[k] === v); return q; }, in(k, l) { f.push(r => l.includes(r[k])); return q; },
    contains(k, v) { const l = JSON.parse(v); f.push(r => l.every(x => (r[k] || []).some(y => Object.keys(x).every(a => y[a] === x[a])))); return q; },
    not(k, op, v) { f.push(r => !(op === 'is' && v === null ? r[k] == null : r[k] === v)); return q; }, lte(k, v) { f.push(r => r[k] != null && r[k] <= v); return q; },
    limit(n) { sinir = n; return q; }, single() { tek = true; return q; }, order() { return q; },
    insert(v) { islem = 'insert'; veri = v; return q; }, update(v) { islem = 'update'; veri = v; return q; }, delete() { islem = 'delete'; return q; },
    upsert(v, o) { islem = 'upsert'; veri = v; cakisma = o?.onConflict?.split(','); return q; },
    then(res, rej) {
      try {
        const tab = VT[t], uy = r => f.every(g => g(r));
        let data = null;
        if (islem === 'insert') { const l = (Array.isArray(veri) ? veri : [veri]).map(x => ({ id: 'id' + (++say), okundu: false, etiketler: [], ...x })); tab.push(...l); data = secim ? (tek ? l[0] : l) : null; }
        else if (islem === 'update') tab.filter(uy).forEach(r => Object.assign(r, veri));
        else if (islem === 'delete') VT[t] = tab.filter(r => !uy(r));
        else if (islem === 'upsert') { const v = tab.find(r => cakisma.every(k => r[k] === veri[k])); if (v) Object.assign(v, veri); else tab.push({ id: 'id' + (++say), ...veri }); }
        else { let l = tab.filter(uy); if (sinir) l = l.slice(0, sinir); data = tek ? l[0] : l; if (tek && !data) return res({ error: { message: 'bulunamadı' } }); }
        res({ data, error: null });
      } catch (e) { rej(e); }
    },
  };
  return q;
}
export const createClient = () => ({
  from: sorgu,
  storage: { from: () => ({
    upload: async (y, b) => { VT.depo.set(y, b); return { error: null }; },
    download: async y => VT.depo.has(y) ? { data: new Blob([VT.depo.get(y)]), error: null } : { data: null, error: { message: 'yok' } },
    remove: async l => { l.forEach(y => VT.depo.delete(y)); return { error: null }; } }) },
  auth: { getUser: async j => ({ data: { user: j === 'iyi-jeton' ? { id: 'U1' } : j === 'baska' ? { id: 'U2' } : null } }) },
});
