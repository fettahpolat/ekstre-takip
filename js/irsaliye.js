/* Fatura ile sahadaki malzeme tesellümünü eşleştirme. Saf; içe aktarma yapmaz (asistan fonksiyonuna da kopyalanır).
   Neden: mal önce irsaliyeyle gelir, faturası sonra kesilir. İkisi bağlanmazsa borç iki kez yazılabilir, eksik gelen mal fark edilmez. */
const irsaliyeSade = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const irsaliyeKisa = s => irsaliyeSade(s).slice(-9).replace(/^0+/, '');   // ABC2026000000123 → 123
const uc = v => Math.round(v * 1000) / 1000;

/* Faturanın içinde yazan irsaliyelerle aynı numaralı, aynı tedarikçinin, henüz faturaya bağlanmamış tesellümleri.
   Sahada çoğu kez yalnız son haneler yazılır ("123"); tek bir irsaliyeye uyuyorsa kabul edilir. */
export function irsaliyeEsle(fatura, tesellumler) {
  if (fatura.yon !== 'gelen' || !fatura.cari_id) return [];
  const tam = new Set((fatura.irsaliyeler || []).map(irsaliyeSade).filter(Boolean)), kisa = new Map();
  for (const n of tam) kisa.set(irsaliyeKisa(n), (kisa.get(irsaliyeKisa(n)) || 0) + 1);
  return tesellumler.filter(t => {
    if (t.fatura_id || t.cari_id !== fatura.cari_id) return false;
    const n = irsaliyeSade(t.irsaliye_no), k = n.replace(/^0+/, '');
    return !!n && (tam.has(n) || (/^\d{3,9}$/.test(k) && kisa.get(k) === 1));
  });
}

const BIRIM_ORTAK = { 'm³': 'm3', 'm²': 'm2', 'mtül': 'mtul', m: 'mtul', litre: 'lt', 'takım': 'takim' };
const BIRIM_AD = { m3: 'm³', m2: 'm²', mtul: 'mtül', takim: 'takım' };
/* Faturadaki miktar ile sahada teslim alınan miktar, birim birim. Yalnız iki tarafta da olan birimler; ton, kg'a çevrilir. */
export function miktarFarki(fatura, bagli) {
  const topla = l => { const m = new Map(); for (const x of l) { const b = BIRIM_ORTAK[x.birim] || x.birim, [bb, k] = b === 'ton' ? ['kg', 1000] : [b, 1]; m.set(bb, uc((m.get(bb) || 0) + Number(x.miktar || 0) * k)); } return m; };
  const f = topla(fatura.satirlar || []), s = topla(bagli);
  return [...s].filter(([b, n]) => n > 0 && f.get(b) > 0).map(([birim, sahada]) => { const faturada = f.get(birim), fark = uc(faturada - sahada); return { birim: BIRIM_AD[birim] || birim, faturada, sahada, fark, yuzde: Math.round(fark / faturada * 1000) / 10 }; });
}
