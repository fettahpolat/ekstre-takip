// Supabase istemcisinin testte kullanılan küçük bir taklidi (bellek içi)
export const VT = { asistan_mesajlari: [], asistan_onerileri: [], gelistirme_istekleri: [], hesaplar: [{ id: 'H', user_id: 'U1', banka: 'Yapı Kredi', ad: 'Kart', tur: 'kart', kesim_gunu: 1, aktif: true }], ekstreler: [{ id: 'E', user_id: 'U1', hesap_id: 'H', donem: '2026-12', donem_borcu: 26248.41 }], islemler: [], cari_hareketleri: [], cariler: [], santiyeler: [], para_hareketleri: [], sahip: [{ user_id: 'U1' }], postalar: [], belgeler: [], gelen_kutusu: [], ayarlar: [], depo: new Map() };
let say = 0;
function sorgu(t) {
  const f = []; let siralama = null; let islem = 'select', veri = null, tek = false, sinir = null, secim = false, cakisma = null;
  const q = {
    select() { secim = true; return q; }, eq(k, v) { f.push([k, v]); return q; }, limit(n) { sinir = n; return q; }, single() { tek = true; return q; },
    order(k, o) { siralama = [k, o?.ascending !== false]; return q; }, is(k, v) { f.push([k, v]); return q; }, insert(v) { islem = 'insert'; veri = v; return q; }, update(v) { islem = 'update'; veri = v; return q; },
    upsert(v, o) { islem = 'upsert'; veri = v; cakisma = o?.onConflict?.split(','); return q; },
    then(res, rej) {
      try {
        const tab = VT[t], uy = r => f.every(([k, v]) => r[k] === v);
        let data;
        if (islem === 'insert') { const l = (Array.isArray(veri) ? veri : [veri]).map(x => ({ id: 'id' + (++say), ...x })); tab.push(...l); data = secim ? (tek ? l[0] : l) : null; }
        else if (islem === 'update') { tab.filter(uy).forEach(r => Object.assign(r, veri)); data = null; }
        else if (islem === 'upsert') { const v = tab.find(r => cakisma.every(k => r[k] === veri[k])); if (v) Object.assign(v, veri); else tab.push({ id: 'id' + (++say), ...veri }); data = null; }
        else { let l = tab.filter(uy); if (siralama) { const [k, a] = siralama; l = [...l].sort((x, y) => String(x[k]).localeCompare(String(y[k])) * (a ? 1 : -1)); } if (sinir) l = l.slice(0, sinir); data = tek ? l[0] : l; if (tek && !data) return res({ error: { message: 'bulunamadı' } }); }
        res({ data, error: null });
      } catch (e) { rej(e); }
    },
  };
  return q;
}
export const createClient = () => ({
  from: sorgu,
  storage: { from: () => ({ upload: async (y, b) => { VT.depo.set(y, b.byteLength); return { error: null }; } }) },
  auth: { getUser: async j => ({ data: { user: j === 'iyi-jeton' ? { id: 'U1' } : j === 'baska' ? { id: 'U2' } : null } }) },
});
