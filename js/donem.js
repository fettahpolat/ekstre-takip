/* Dönem (yıl) seçimi: saf fonksiyonlar. Girişte seçilen yılın kayıtları gösterilir, önceki yılların kalanı tek "devir" satırına toplanır.
   Kayıtlar değişmez; devir her açılışta hesaplanır ve kaydedilmez. */
import { ARTIRAN, AZALTAN } from './cari.js';

const kurus = v => Math.round(Number(v || 0) * 100);
const yilOku = x => { const m = /^(\d{4})-\d{2}/.exec(String(x || '')); return m ? Number(m[1]) : null; };

/* Kaydın yılı: işin ait olduğu ay (donem) yazılıysa o, yoksa tarihi. Okunamıyorsa null. */
export const kayitYili = k => yilOku(k?.donem) ?? yilOku(k?.tarih);

/* yil'dan önceki hareketlerin kalanı, şantiye + cari + alt taşeron başına bir satır. ek: aynı listeye iki devir girecekse kimlikleri ayırır. */
export function devirSatirlari(hareketler, yil, { ek = '', aciklama = `${yil - 1} yılından devir` } = {}) {
  const m = new Map();
  for (const h of hareketler) {
    const y = kayitYili(h); if (y === null || y >= yil) continue;
    const a = JSON.stringify([h.santiye_id || null, h.cari_id || null, h.alt_cari_id || null]);
    m.set(a, (m.get(a) || 0) + kurus(h.tutar) * ((ARTIRAN.has(h.tur) ? 1 : 0) - (AZALTAN.has(h.tur) ? 1 : 0)));
  }
  return [...m].filter(([, k]) => k !== 0).map(([a, k]) => {
    const [santiye_id, cari_id, alt_cari_id] = JSON.parse(a);
    return { id: `devir${ek}:${yil}:${santiye_id || ''}:${cari_id || ''}:${alt_cari_id || ''}`, kaynak: 'devir', santiye_id, cari_id, alt_cari_id, tarih: `${yil - 1}-12-31`, donem: `${yil - 1}-12`,
      tur: k > 0 ? 'borc' : 'odeme', tutar: Math.abs(k) / 100, kategori: 'Devir', kalem: 'Devir', aciklama };
  });
}

/* Yılın satırları + başına devir. Yılı okunamayan satır da listede kalır: hiçbir kayıt sessizce kaybolmaz. */
export const donemle = (hareketler, yil, secenek) => [...devirSatirlari(hareketler, yil, secenek), ...hareketler.filter(h => { const y = kayitYili(h); return y === null || y === yil; })];

/* Sayfaların dönemle ilişkisi. Burada olmayan sayfa ya ay seçtirir ya da işin başından beri olanı gösterir (şantiye kârı, sözleşme, ortaklık...). */
const DEVIRLI = new Set(['cariler', 'cari']);
export const YILLIK = {
  // acik: önceki yıldan kalmış ama kapanmamış kayıt yeni yılda da görünür; unutulmasın
  faturalar: { faturalar: { yil: x => yilOku(x.tarih) ?? yilOku(x.bildirim_tarihi), acik: x => x.durum === 'bildirim' || x.durum === 'dosya' } },
  vergi: { vergi_odemeleri: { yil: x => yilOku(x.vade), acik: x => !x.odendi } },
  tesellum: { tesellum: { yil: x => yilOku(x.tarih), acik: x => !x.fatura_id } },
  cekler: { cekler: { yil: x => yilOku(x.vade), acik: x => x.durum === 'portfoy' || x.durum === 'karsiliksiz' } },
  cari: { hakedisler: { yil: kayitYili }, bordro: { yil: x => yilOku(x.ay), acik: x => x.durum !== 'odendi' } },
};
const YIL_LISTESI = new Set(['hareketler', 'ortakGider']);   // sayfanın kendisi süzer: sayfada yılın dışında, birikmiş hesap da var
const SUREKLI = new Set(['santiyeler', 'ozet', 'santiyeFatura', 'kumulatif', 'butce', 'sozlesmeler', 'ortaklik', 'daireler', 'yapiDenetim', 'icmal', 'resmi', 'faizDagilim', 'malzeme', 'firmalar', 'taseron']);
export const sayfaTuru = s => (DEVIRLI.has(s) ? 'devirli' : s in YILLIK || YIL_LISTESI.has(s) ? 'yillik' : SUREKLI.has(s) ? 'surekli' : '');

/* Sayfanın göreceği veri. guncel: içinde bulunulan yıl; o yıl seçiliyken ilerideki açık kayıt da görünür (ocakta ödenecek vergi). turet: karttan türetilen cari satırları (js/cari.js); devri ayrı tutulur ki cari defteri yalnız kendi satırlarını toplasın. */
export function donemGorunumu(veri, yil, sayfa, turet, guncel = null) {
  const g = { ...veri };
  if (DEVIRLI.has(sayfa) && veri.cari_hareketleri) {
    g.cari_hareketleri = donemle(veri.cari_hareketleri, yil);
    g.turetilmis = veri.v5Yok ? [] : donemle(turet(veri), yil, { ek: '-kart', aciklama: `${yil - 1} yılından devir (kart)` });
  }
  for (const [t, { yil: y, acik }] of Object.entries(YILLIK[sayfa] || {}))
    if (veri[t]) g[t] = veri[t].filter(x => { const k = y(x); return k === null || k === yil || ((k < yil || guncel === yil) && acik?.(x)); });
  return g;
}

export function yilSecenekleri(ilkTarih, bugun) {
  const bu = yilOku(bugun), ilk = yilOku(ilkTarih), bas = ilk === null || ilk < 2000 || ilk > bu ? bu : ilk;
  const son = bugun.slice(5, 7) === '12' ? bu + 1 : bu;   // aralıkta yeni yıl da açılabilir
  return Array.from({ length: son - bas + 1 }, (_, i) => son - i);
}
/* Dönemin "bugünü": içinde bulunulan yılda bugün, geçmiş yılda yılın son günü, gelecek yılda ilk günü. Form tarihleri ve ay seçimleri buradan başlar. */
export const donemGunu = (yil, bugun) => (yilOku(bugun) === yil ? bugun : yilOku(bugun) < yil ? `${yil}-01-01` : `${yil}-12-31`);
