/* Şantiye carileri: kümülatif hesap. Saf fonksiyonlar; tutarlar kuruş (tam sayı) üzerinden toplanır, kuruş kaybı olmaz.
   borc = yapılan iş / alınan mal (Germba'nın cariye borcu artar); odeme = cariye yapılan ödeme (borç azalır). */
const kurus = v => Math.round(Number(v) * 100);
const tl = k => k / 100;

export const TURLER = { borc: 'İş / mal (borç)', odeme: 'Ödeme' };

/* Hareketleri süzer: { santiyeId, cariId } (boş = hepsi) */
export const suz = (hareketler, { santiyeId, cariId } = {}) =>
  hareketler.filter(h => (!santiyeId || h.santiye_id === santiyeId) && (!cariId || h.cari_id === cariId));

/* Toplam: { borc, odeme, kalan, adet } */
export function toplam(hareketler) {
  let b = 0, o = 0;
  for (const h of hareketler) (h.tur === 'odeme' ? (o += kurus(h.tutar)) : (b += kurus(h.tutar)));
  return { borc: tl(b), odeme: tl(o), kalan: tl(b - o), adet: hareketler.length };
}

/* Gruplu özet: anahtar = 'santiye_id' veya 'cari_id'. Kalanı büyük olan üstte. */
export function grupla(hareketler, anahtar) {
  const m = new Map();
  for (const h of hareketler) { const k = h[anahtar]; if (!m.has(k)) m.set(k, []); m.get(k).push(h); }
  return [...m].map(([id, l]) => ({ id, ...toplam(l) })).sort((a, c) => c.kalan - a.kalan);
}

/* Kümülatif döküm: tarih sırasıyla, her satırda yürüyen bakiye (kalan borç) */
export function kumulatif(hareketler) {
  const l = [...hareketler].sort((a, c) => String(a.tarih).localeCompare(String(c.tarih)) || String(a.olusturma || '').localeCompare(String(c.olusturma || '')));
  let bakiye = 0;
  return l.map(h => { bakiye += h.tur === 'odeme' ? -kurus(h.tutar) : kurus(h.tutar); return { ...h, bakiye: tl(bakiye) }; });
}

/* Kayıt doğrulama: hata listesi döner */
export function dogrula(h) {
  const e = [];
  if (!h.santiye_id) e.push('Şantiye seçin.');
  if (!h.cari_id && !h.cari_ad) e.push('Cari seçin veya yeni cari adı yazın.');
  if (!h.tarih || !/^\d{4}-\d{2}-\d{2}$/.test(h.tarih)) e.push('Tarih girin.');
  if (!TURLER[h.tur]) e.push('Tür seçin.');
  if (!(Number(h.tutar) > 0)) e.push('Tutar sıfırdan büyük olmalı.');
  return e;
}
