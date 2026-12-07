// Rapor verisi: ekranda ve Excel'de aynı satırlar kullanılır.
import * as E from './engine.js';
export const DURUM = { tam: 'Tamamı ödendi', asgari: 'Asgari ödendi', eksik: 'Asgari eksik', odenmedi: 'Ödenmedi', bekliyor: 'Bekliyor', borc_yok: 'Borç yok' };

export function hesapla(veri, bugun) {
  const oranlar = E.oranListesi(veri.oranlar);
  const hesap = new Map(veri.hesaplar.map(h => [h.id, h]));
  const kimlik = h => ({ hesap_id: h.id, banka: h.banka, hesap: h.ad + (h.son4 ? ' •' + h.son4 : ''),
    banka_turu: h.banka_turu, segment: h.segment, tur: h.tur });

  const ekstreler = veri.ekstreler.map(e => {
    const h = hesap.get(e.hesap_id), r = E.ekstreHesabi(veri, h, e, oranlar, bugun);
    return { ...kimlik(h), id: e.id, tarih: e.kesim_tarihi, donem: e.donem, son_odeme: e.son_odeme_tarihi, r, e };
  }).sort((a, b) => b.tarih.localeCompare(a.tarih));
  // Bir ekstrenin faizi bankada SONRAKİ ekstreye yansır: karşılaştırma için eşleştir
  for (const s of ekstreler) {
    const onceki = ekstreler.find(x => x.hesap_id === s.hesap_id && x.donem === E.ayEkle(s.donem, -1));
    s.beklenen = onceki ? onceki.r.toplam : null;
    s.gercek = E.bos(s.e.gercek_faiz) ? null : E.yuvarla(E.num(s.e.gercek_faiz) + E.num(s.e.gercek_kkdf) + E.num(s.e.gercek_bsmv));
  }

  const kmh = veri.hesaplar.filter(h => h.tur === 'kmh').map(h => ({ h, ...kimlik(h),
    sonuc: E.kmhHesabi({ hesap: h, hareketler: veri.kmh_hareketleri, oranlar, tatiller: veri.tatiller, bugun }) }));

  // Gerçekleşen (bankanın kestiği) faizler
  const gercekFaiz = [
    ...ekstreler.filter(s => s.gercek !== null).map(s => ({ ...kimlik(hesap.get(s.hesap_id)), tarih: s.tarih,
      faiz: E.num(s.e.gercek_faiz), kkdf: E.num(s.e.gercek_kkdf), bsmv: E.num(s.e.gercek_bsmv), toplam: s.gercek, ucret: E.num(s.e.gercek_ucret) })),
    ...ekstreler.filter(s => s.gercek === null && E.num(s.e.gercek_ucret)).map(s => ({ ...kimlik(hesap.get(s.hesap_id)), tarih: s.tarih, faiz: 0, kkdf: 0, bsmv: 0, toplam: 0, ucret: E.num(s.e.gercek_ucret) })),
    ...veri.kmh_hareketleri.filter(x => x.tip === 'faiz').map(x => ({ ...kimlik(hesap.get(x.hesap_id)), tarih: x.tarih,
      faiz: E.num(x.tutar), kkdf: E.num(x.kkdf), bsmv: E.num(x.bsmv), toplam: E.yuvarla(E.num(x.tutar) + E.num(x.kkdf) + E.num(x.bsmv)), ucret: 0 })),
  ].sort((a, b) => b.tarih.localeCompare(a.tarih));

  // Sistem tahmini: kart (kesim tarihine yazılır) + ek hesap (tahakkuk gününe, açık dönem bugüne)
  const tahmin = [
    ...ekstreler.map(s => ({ ...kimlik(hesap.get(s.hesap_id)), tarih: s.tarih, ...pick(s.r), kesinlik: s.r.sonrakiKesim <= bugun ? 'dönem bitti' : 'dönem sürüyor' })),
    ...kmh.flatMap(k => k.sonuc.donemler.map(d => ({ ...kimlik(k.h), tarih: d.kapali ? d.tahakkuk : bugun, ...pick(d), kesinlik: d.kapali ? 'dönem bitti' : 'dönem sürüyor' }))),
  ].filter(x => x.toplam > 0).sort((a, b) => b.tarih.localeCompare(a.tarih));

  const odemeler = [
    ...E.odemeKaynagi(veri).map(o => ({ ...kimlik(hesap.get(o.hesap_id)), id: o.id, tarih: o.tarih, tutar: E.num(o.tutar), kime: hesap.get(o.hesap_id).banka, kaynak: o.kaynak || '', aciklama: o.aciklama || '' })),
    ...veri.kmh_hareketleri.filter(x => x.tip === 'yatan').map(o => ({ ...kimlik(hesap.get(o.hesap_id)), id: o.id, tarih: o.tarih, tutar: E.num(o.tutar), kime: hesap.get(o.hesap_id).banka, kaynak: 'Ek hesaba yatan', aciklama: [o.alici, o.aciklama].filter(Boolean).join(' - ') })),
  ].sort((a, b) => b.tarih.localeCompare(a.tarih));

  const harcamalar = [
    ...veri.islemler.map(o => ({ ...kimlik(hesap.get(o.hesap_id)), id: o.id, tarih: o.tarih, alici: o.alici, tutar: E.num(o.tutar), kategori: o.kategori || '', aciklama: o.aciklama || '' })),
    ...veri.kmh_hareketleri.filter(x => x.tip === 'kullanim').map(o => ({ ...kimlik(hesap.get(o.hesap_id)), id: o.id, tarih: o.tarih, alici: o.alici || '(belirtilmedi)', tutar: E.num(o.tutar), kategori: 'ek hesap', aciklama: o.aciklama || '' })),
  ].sort((a, b) => b.tarih.localeCompare(a.tarih));

  return { oranlar, ekstreler, kmh, gercekFaiz, tahmin, odemeler, harcamalar };
}
const pick = r => ({ faiz: r.faiz, kkdf: r.kkdf, bsmv: r.bsmv, toplam: r.toplam });

export const GRUPLAR = {
  ay: ['Ay', x => x.tarih.slice(0, 7)],
  ceyrek: ['Çeyrek', x => `${x.tarih.slice(0, 4)} - ${Math.ceil(+x.tarih.slice(5, 7) / 3)}. çeyrek`],
  yil: ['Yıl', x => x.tarih.slice(0, 4)],
  banka: ['Banka', x => x.banka],
  hesap: ['Kart / hesap', x => `${x.banka} - ${x.hesap}`],
  tum: ['Seçili dönemin toplamı', () => 'Toplam'],
};

export function suz(r, f) {
  const ic = x => (!f.bas || x.tarih >= f.bas) && (!f.bit || x.tarih <= f.bit) && (!f.banka || x.banka === f.banka) && (!f.segment || x.segment === f.segment);
  return { gercekFaiz: r.gercekFaiz.filter(ic), tahmin: r.tahmin.filter(ic), odemeler: r.odemeler.filter(ic),
    harcamalar: r.harcamalar.filter(ic), ekstreler: r.ekstreler.filter(ic) };
}

export function ozet(s, grup) {
  const anahtar = GRUPLAR[grup][1], m = new Map();
  const al = x => { const k = anahtar(x); if (!m.has(k)) m.set(k, { grup: k, odeme: 0, faiz: 0, kkdf: 0, bsmv: 0, toplam: 0, ucret: 0, tahmin: 0 }); return m.get(k); };
  for (const x of s.odemeler) al(x).odeme += x.tutar;
  for (const x of s.gercekFaiz) { const a = al(x); for (const k of ['faiz', 'kkdf', 'bsmv', 'toplam', 'ucret']) a[k] += x[k]; }
  for (const x of s.tahmin) al(x).tahmin += x.toplam;
  const out = [...m.values()].map(a => { for (const k in a) if (k !== 'grup') a[k] = E.yuvarla(a[k]); return a; });
  return out.sort((a, b) => ['ay', 'ceyrek', 'yil'].includes(grup) ? b.grup.localeCompare(a.grup) : a.grup.localeCompare(b.grup, 'tr'));
}

export function grupla(liste, anahtar) {
  const m = new Map();
  for (const x of liste) { const k = anahtar(x); const a = m.get(k) || { grup: k, adet: 0, tutar: 0 }; a.adet++; a.tutar = E.yuvarla(a.tutar + x.tutar); m.set(k, a); }
  return [...m.values()].sort((a, b) => b.tutar - a.tutar);
}
export const aliciOzeti = h => grupla(h, x => x.alici.trim().toLocaleUpperCase('tr'));
