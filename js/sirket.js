/* Şirketler (029): saf yardımcılar. Her şirketin defteri ayrıdır; burada olmayan tablolar sirket_id taşır. */
export const ORTAK_TABLO = new Set(['sirketler', 'oranlar', 'ayarlar', 'gelistirme_istekleri']);
/* Bütün şirketlerde aynı olan ayarlar; öbürleri varsayılan olmayan şirkette "anahtar@şirket" diye saklanır (sunucu işleri yalın anahtarı okur) */
const ORTAK_AYAR = new Set(['tatiller', 'net_asgari', 'bildirim', 'son_yedek', 'drive_yedek', 'drive_yedek_durum', 'dosya_yeri', 'kurye', 'asistan_kullanim', 'kurulum_gizli']);
const EK = /@([0-9a-f]{8}-[0-9a-f-]{27})$/;

/* ek: varsayılan şirkette '' , öbürlerinde şirketin kimliği */
export const ayarAnahtari = (anahtar, ek) => (!ek || ORTAK_AYAR.has(anahtar) ? anahtar : `${anahtar}@${ek}`);
export const ayarlariSuz = (satirlar, ek) => satirlar.flatMap(s => {
  const m = EK.exec(s.anahtar);
  if (!m) return !ek || ORTAK_AYAR.has(s.anahtar) ? [s] : [];
  return m[1] === ek ? [{ ...s, anahtar: s.anahtar.slice(0, m.index) }] : [];
});

/* Yedekteki şirketin yerine buradaki aynı şirket geçer (varsayılan varsayılanla, öbürleri adıyla). Canlıda aynı işi 029'daki yedek_geri_yukle yapar. */
export function sirketEsle(yedek, mevcut) {
  let metin = null;
  for (const y of yedek.sirketler || []) {
    if (mevcut.some(s => s.id === y.id)) continue;
    const s = mevcut.find(x => (y.varsayilan ? x.varsayilan : !x.varsayilan && x.ad === y.ad));
    if (s) metin = (metin ?? JSON.stringify(yedek)).replaceAll(y.id, s.id);
  }
  return metin === null ? yedek : JSON.parse(metin);
}
