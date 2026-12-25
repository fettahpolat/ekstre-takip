/* Şantiye bütçesi, kâr / zarar ve taşeron hakediş icmali (019). Saf fonksiyonlar; kuruşla toplanır, dönen tutarlar TL'dir.
   Maliyet = cariye yazılan iş / mal (borç, peşin) + şantiyenin SGK primi. Yalnız ödeme girilmişse maliyet sayılmaz; isiGirilmemis bunu gösterir. */
import { ARTIRAN, AZALTAN, FAIZ_CARI } from './cari.js';

const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => k / 100;
const topla = (l, f = x => kurus(x.tutar)) => l.reduce((t, x) => t + f(x), 0);
const sade = s => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');
const ISCILIK = new Set(['Hakediş', 'Yevmiye', 'Maaş', 'Metraj', 'Diğer iş']);

/* Hareketin hangi maliyet kalemine girdiği: taşeron işi branşına, gider kendi kategorisine */
export function maliyetKalemi(h, cari) {
  if (h.cari_id === FAIZ_CARI) return 'Banka ve faiz gideri';
  if (ISCILIK.has(h.kategori) || (!h.kategori && cari?.tur === 'taseron')) return cari?.brans || 'Taşeron ve işçilik';
  if (h.kategori === 'Harcama') return 'Personel harcamaları';
  return h.kategori || cari?.gider_kalemi || (cari?.tur === 'tedarikci' ? 'Malzeme' : 'Diğer');
}

export function butceDurumu({ butce = [], hareketler = [], cariler = [], vergi = [], daireler = [] }, santiyeId) {
  const burada = x => x.santiye_id === santiyeId, h = hareketler.filter(burada), b = butce.filter(burada), cari = new Map(cariler.map(c => [c.id, c]));
  const m = new Map();
  const kalem = ad => { const a = sade(ad); if (!m.has(a)) m.set(a, { kalem: String(ad).trim(), id: null, butce: null, gerceklesen: 0 }); return m.get(a); };
  for (const x of b.filter(x => x.tur === 'gider')) { const k = kalem(x.kalem); k.id ||= x.id; k.butce = (k.butce || 0) + kurus(x.tutar); }
  for (const x of h) if (x.tur === 'borc' || x.tur === 'pesin') kalem(maliyetKalemi(x, cari.get(x.cari_id))).gerceklesen += kurus(x.tutar);
  for (const x of vergi.filter(x => burada(x) && x.tur === 'sgk_prim')) kalem('SGK ve vergi').gerceklesen += kurus(x.ana_tutar) + kurus(x.gecikme) + kurus(x.komisyon);
  const l = [...m.values()].sort((a, c) => c.gerceklesen - a.gerceklesen || a.kalem.localeCompare(c.kalem, 'tr'));

  const gelirButce = topla(b.filter(x => x.tur === 'gelir')), yazili = new Set(h.map(x => x.kaynak).filter(Boolean));
  // Satış bedelini cariye veritabanı yazar (kaynak daire:…); yazılmamışsa dairenin kendisinden alınır, iki kez sayılmaz
  const satis = topla(h.filter(x => x.tur === 'satis')) + topla(daireler.filter(d => burada(d) && d.tur !== 'germba' && !yazili.has(`daire:${d.id}`)), d => kurus(d.bedel));
  const gider = topla(l, x => x.gerceklesen), giderTahmini = topla(l, x => Math.max(x.butce || 0, x.gerceklesen)), gelirTahmini = Math.max(gelirButce, satis);

  const bakiye = new Map();
  for (const x of h) bakiye.set(x.cari_id, (bakiye.get(x.cari_id) || 0) + (ARTIRAN.has(x.tur) ? kurus(x.tutar) : 0) - (AZALTAN.has(x.tur) ? kurus(x.tutar) : 0));
  return {
    gider: l.map(x => {
      const yuzde = x.butce ? Math.round(x.gerceklesen / x.butce * 1000) / 10 : null;
      return { kalem: x.kalem, id: x.id, butce: x.butce === null ? null : tl(x.butce), gerceklesen: tl(x.gerceklesen), kalan: x.butce === null ? null : tl(x.butce - x.gerceklesen), yuzde,
        durum: x.butce === null ? 'butcesiz' : x.gerceklesen > x.butce ? 'asildi' : yuzde >= 90 ? 'sinirda' : 'normal' };
    }),
    giderToplam: { butce: tl(topla(l, x => x.butce || 0)), gerceklesen: tl(gider), tahmini: tl(giderTahmini) },
    gelir: { butce: tl(gelirButce), satis: tl(satis), tahsil: tl(topla(h.filter(x => x.tur === 'tahsilat'))), tahmini: tl(gelirTahmini) },
    sonuc: { bugune: tl(satis - gider), tahmini: tl(gelirTahmini - giderTahmini) },
    isiGirilmemis: [...bakiye].filter(([id, k]) => k < 0 && cari.has(id) && !['musteri', 'ortak'].includes(cari.get(id).tur))
      .map(([id, k]) => ({ cariId: id, ad: cari.get(id).ad, fazla: tl(-k) })).sort((a, c) => c.fazla - a.fazla),
  };
}

/* Maliyetin içindeki KDV: faturadan yazılan satırda faturanın KDV'sinin payı (tevkifat cariye zaten yazılmaz), fişte KDV oranından. Gayri resmi kayıtta KDV yoktur. */
export function maliyetKdv({ hareketler = [], faturalar = [] }, santiyeId) {
  const fatura = new Map(faturalar.map(f => [f.id, f])); let maliyet = 0, kdv = 0;
  for (const h of hareketler) if (h.santiye_id === santiyeId && (h.tur === 'borc' || h.tur === 'pesin')) {
    const k = kurus(h.tutar), f = fatura.get(h.fatura_id), o = Number(h.kdv_orani || 0); maliyet += k;
    if (f) { if (kurus(f.odenecek) > 0 && !(Number(f.is_karsiligi) > 0)) kdv += Math.round(k * Math.max(0, kurus(f.kdv) - kurus(f.tevkifat)) / kurus(f.odenecek)); }
    else if (o > 0 && h.fatura_turu !== 'gayri_resmi') kdv += Math.round(k * o / (100 + o));
  }
  // Carideki işin belgesi olan fatura: KDV'si faturadan bir kez alınır
  for (const f of faturalar) if (f.durum === 'islendi' && f.yon === 'gelen' && f.santiye_id === santiyeId && Number(f.is_karsiligi) > 0) kdv += Math.max(0, kurus(f.kdv) - kurus(f.tevkifat));
  return { kdv: tl(kdv), haric: tl(maliyet - kdv) };
}

/* Taşeronun hakediş icmali: yapılan iş − ödenen − tutulan teminat = şimdi ödenebilecek. Teminat borçtan düşmez, yalnız bekletilir. */
export function hakedisIcmali({ hakedisler = [], hareketler = [] }, { cariId, santiyeId }) {
  const uyar = x => x.cari_id === cariId && x.santiye_id === santiyeId, h = hareketler.filter(uyar);
  const l = hakedisler.filter(uyar).sort((a, b) => String(a.tarih).localeCompare(String(b.tarih))).map(x => {
    const t = Math.round(Number(x.metraj || 0) * kurus(x.birim_fiyat));
    return { x, t, teminat: Math.round(t * Number(x.teminat_orani || 0) / 100), iade: !!x.teminat_iade };
  });
  const is = topla(l, x => x.t), diger = topla(h.filter(x => ARTIRAN.has(x.tur) && !String(x.kaynak || '').startsWith('hakedis:'))), odenen = topla(h.filter(x => AZALTAN.has(x.tur)));
  const teminat = topla(l.filter(x => !x.iade), x => x.teminat), serbest = topla(l.filter(x => x.iade), x => x.teminat);
  return { satirlar: l.map(({ x, t, teminat, iade }) => ({ ...x, tutar: tl(t), teminat: tl(teminat), iade })), isToplam: tl(is), digerIs: tl(diger), brut: tl(is + diger), odenen: tl(odenen),
    teminat: tl(teminat), serbest: tl(serbest), odenecek: tl(is + diger - odenen - teminat) };
}
