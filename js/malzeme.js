/* Fatura satırlarından malzeme miktarı ve fiyat takibi. Saf fonksiyonlar; tutarlar kuruşla toplanır. */
const kurus = v => Math.round(Number(v || 0) * 100);
const y3 = v => Math.round(v * 1e3) / 1e3, y4 = v => Math.round(v * 1e4) / 1e4;
export const sadeAd = s => String(s || '').toLocaleLowerCase('tr').replace(/[.,;:/()-]/g, ' ').replace(/\s+/g, ' ').trim();

export function malzemeSatirlari(faturalar, { santiyeId = '' } = {}) {
  return faturalar.filter(f => f.yon === 'gelen' && f.durum !== 'yok' && (!f.para_birimi || f.para_birimi === 'TRY') && f.tip !== 'IADE' && (!santiyeId || f.santiye_id === santiyeId))
    .flatMap(f => (f.satirlar || []).filter(s => Number(s.miktar) > 0 && Number(s.tutar) > 0).map(s => ({
      fatura_id: f.id, fatura_no: f.fatura_no, tarih: f.tarih || '', firma: f.karsi_unvan || '', santiye_id: f.santiye_id || null,
      ad: s.ad || '', birim: s.birim || '', miktar: Number(s.miktar), birimFiyat: y4(s.tutar / s.miktar), tutar: Number(s.tutar) })));
}

const toplamlar = l => { const m = l.reduce((t, s) => t + s.miktar, 0), k = l.reduce((t, s) => t + kurus(s.tutar), 0); return { miktar: y3(m), tutar: k / 100, ortalama: y4(k / 100 / m) }; };

/* Aynı ad ve birim tek malzemedir. Fiyat = satır tutarı / miktar (iskonto düşülmüş). */
export function malzemeOzeti(satirlar, { ara = '' } = {}) {
  const kelime = sadeAd(ara).split(' ').filter(Boolean), grup = new Map();
  for (const s of satirlar) {
    const ad = sadeAd(s.ad); if (!kelime.every(k => ad.includes(k))) continue;
    const a = `${ad}|${s.birim}`; if (!grup.has(a)) grup.set(a, []); grup.get(a).push(s);
  }
  return [...grup.values()].map(g => {
    const l = [...g].sort((a, b) => a.tarih.localeCompare(b.tarih)), ilk = l[0], son = l.at(-1), firma = new Map();
    for (const s of l) { if (!firma.has(s.firma)) firma.set(s.firma, []); firma.get(s.firma).push(s); }
    const ucuz = l.reduce((a, b) => (b.birimFiyat < a.birimFiyat ? b : a));
    return { ad: son.ad, birim: son.birim, ...toplamlar(l), ilkFiyat: ilk.birimFiyat, sonFiyat: son.birimFiyat, sonTarih: son.tarih,
      degisim: ilk.birimFiyat ? Math.round((son.birimFiyat / ilk.birimFiyat - 1) * 1000) / 10 : null, enUcuz: { firma: ucuz.firma, birimFiyat: ucuz.birimFiyat, tarih: ucuz.tarih },
      firmalar: [...firma].map(([ad, x]) => ({ firma: ad, ...toplamlar(x), sonFiyat: x.at(-1).birimFiyat, sonTarih: x.at(-1).tarih })).sort((a, b) => a.ortalama - b.ortalama),
      satirlar: l.reverse() };
  }).sort((a, b) => b.tutar - a.tutar);
}
