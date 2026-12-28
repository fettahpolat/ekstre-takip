// @ts-nocheck
// OTOMATİK ÜRETİLDİ. Supabase Edge Function adı: bildirim
import { createClient } from 'npm:@supabase/supabase-js@2';

/* ===== Hesap motoru (js/engine.js) ===== */
// Hesap motoru. Tarihler 'YYYY-AA-GG' metnidir. DOM veya ağ kullanmaz.
const GUN = 86400000;
export const toDay = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / GUN; };
export const fromDay = n => new Date(n * GUN).toISOString().slice(0, 10);
export const addDays = (s, n) => fromDay(toDay(s) + n);
export const diffDays = (a, b) => toDay(b) - toDay(a);
export const yuvarla = x => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;
export const num = v => (v === null || v === undefined || v === '' ? 0 : Number(v));
export const bos = v => v === null || v === undefined || v === '';

/* ---------- Tatiller ---------- */
const SABIT = ['01-01', '04-23', '05-01', '05-19', '07-15', '08-30', '10-29'];
const DINI = [
  '2024-04-10','2024-04-11','2024-04-12','2024-06-16','2024-06-17','2024-06-18','2024-06-19',
  '2025-03-30','2025-03-31','2025-04-01','2025-06-06','2025-06-07','2025-06-08','2025-06-09',
  '2026-03-20','2026-03-21','2026-03-22','2026-05-27','2026-05-28','2026-05-29','2026-05-30',
  '2027-03-09','2027-03-10','2027-03-11','2027-05-16','2027-05-17','2027-05-18','2027-05-19'];
export function isGunuMu(s, ekTatil = []) {
  const w = new Date(toDay(s) * GUN).getUTCDay();
  return !(w === 0 || w === 6 || SABIT.includes(s.slice(5)) || DINI.includes(s) || ekTatil.includes(s));
}
export function sonrakiIsGunu(s, t) { while (!isGunuMu(s, t)) s = addDays(s, 1); return s; }
export function oncekiIsGunu(s, t) { while (!isGunuMu(s, t)) s = addDays(s, -1); return s; }

/* ---------- Ay / dönem ---------- */
export const ayEkle = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
export function ayGunu(ym, gun) {
  const [y, m] = ym.split('-').map(Number);
  const son = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(Math.min(gun, son)).padStart(2, '0')}`;
}
export const ayinSonIsGunu = (ym, t) => oncekiIsGunu(ayGunu(ym, 31), t);

// Şablondan dönem tarihleri
export function sablonDonemi(hesap, ym, tatil = []) {
  const s = hesap.ayarlar || {};
  let kesim = ayGunu(ym, num(hesap.kesim_gunu) || 1);
  if (s.kesim_kaydir) kesim = sonrakiIsGunu(kesim, tatil);
  else if (s.kesim_cumartesi && new Date(toDay(kesim) * GUN).getUTCDay() === 6) kesim = addDays(kesim, 1);   // Yapı Kredi: cumartesi kesilmez, pazar kesilir
  let son = addDays(kesim, num(hesap.son_odeme_farki) || 10);
  if (s.son_odeme_kaydir !== false) son = sonrakiIsGunu(son, tatil);
  return { donem: ym, kesim_tarihi: kesim, son_odeme_tarihi: son };
}
// Girilmiş ekstre varsa onun tarihleri şablonun önüne geçer; yoksa önceki ekstrede bankanın yazdığı "bir sonraki ay" tarihleri, o da yoksa şablon
export function donemBilgisi(hesap, ym, ekstreler, tatil) {
  const e = ekstreler.find(x => x.hesap_id === hesap.id && x.donem === ym);
  if (e) return { ...e, girildi: true };
  const sablon = sablonDonemi(hesap, ym, tatil), once = ekstreler.find(x => x.hesap_id === hesap.id && x.donem === ayEkle(ym, -1))?.ek?.banka;
  if (once?.sonraki_kesim?.startsWith(ym)) { sablon.kesim_tarihi = once.sonraki_kesim; if (once.sonraki_son_odeme > once.sonraki_kesim) sablon.son_odeme_tarihi = once.sonraki_son_odeme; }
  return { ...sablon, hesap_id: hesap.id, girildi: false };
}

/* ---------- Oranlar (aylık %, vergiler hariç) ----------
   k: [akdi, gecikme] dönem borcu dilimleri; nakit: nakit avans ve ek hesap */
export const VARSAYILAN_ORANLAR = [
  { baslangic: '2024-11-01', sinir1: 25000, sinir2: 150000, k1: [3.50, 3.80], k2: [4.25, 4.55], k3: [4.75, 5.05], nakit: [5.00, 5.30] },
  { baslangic: '2025-08-01', sinir1: 25000, sinir2: 150000, k1: [3.50, 3.80], k2: [4.00, 4.30], k3: [4.50, 4.80], nakit: [4.75, 5.05] },
  { baslangic: '2025-10-01', sinir1: 25000, sinir2: 150000, k1: [3.50, 3.80], k2: [4.00, 4.30], k3: [4.50, 4.80], nakit: [4.50, 4.80] },
  { baslangic: '2026-01-01', sinir1: 30000, sinir2: 180000, k1: [3.25, 3.55], k2: [3.75, 4.05], k3: [4.25, 4.55], nakit: [4.25, 4.55] },
  { baslangic: '2026-12-01', sinir1: 30000, sinir2: 180000, k1: [3.08, 3.38], k2: [3.58, 3.88], k3: [4.08, 4.38], nakit: [4.08, 4.38] },
  { baslangic: '2027-01-01', sinir1: 40000, sinir2: 200000, k1: [3.08, 3.38], k2: [3.58, 3.88], k3: [4.08, 4.38], nakit: [4.08, 4.38] },
];
export function oranListesi(kullanici = []) {
  const m = new Map(VARSAYILAN_ORANLAR.map(o => [o.baslangic, o]));
  for (const o of kullanici) m.set(o.baslangic, {
    baslangic: o.baslangic, sinir1: num(o.sinir1), sinir2: num(o.sinir2),
    k1: [num(o.a1), num(o.g1)], k2: [num(o.a2), num(o.g2)], k3: [num(o.a3), num(o.g3)], nakit: [num(o.na), num(o.ng)] });
  return [...m.values()].sort((a, b) => a.baslangic.localeCompare(b.baslangic));
}
export function tarihOrani(oranlar, tarih) {
  let r = null;
  for (const o of oranlar) if (o.baslangic <= tarih) r = o;
  return r;
}
/* Banka oranı girildiyse yasal azami ile küçük olanı kullanılır.
   Ticari ek hesapta girilen oran aynen kullanılır. */
export function uygulananOran(hesap, oranlar, tarih, tur, donemBorcu, ozel = {}) {
  const o = tarihOrani(oranlar, tarih);
  let azami = null;
  if (o) {
    if (tur === 'nakit') azami = o.nakit;
    else if (hesap.segment === 'ticari') azami = o.k3;
    else azami = donemBorcu < o.sinir1 ? o.k1 : donemBorcu <= o.sinir2 ? o.k2 : o.k3;
  }
  const s = hesap.ayarlar || {};
  const sec = (i, ad) => {
    const kart = tur === 'nakit' && hesap.tur === 'kart';
    const g = !bos(ozel[ad]) ? ozel[ad] : (kart ? s['nakit_' + ad] : s[ad]);
    if (bos(g)) return azami ? azami[i] : null;
    if (hesap.tur === 'kmh' && hesap.segment === 'ticari') return num(g);
    return azami ? Math.min(num(g), azami[i]) : num(g);
  };
  return { akdi: sec(0, 'akdi'), gecikme: sec(1, 'gecikme') };
}
export function vergiOranlari(hesap) {
  const s = hesap.ayarlar || {}, t = hesap.segment === 'ticari';
  return { kkdf: bos(s.kkdf) ? (t ? 0 : 15) : num(s.kkdf), bsmv: bos(s.bsmv) ? (t ? 5 : 15) : num(s.bsmv) };
}
export function vergiEkle(hesap, faizHam) {
  const v = vergiOranlari(hesap), faiz = yuvarla(faizHam);
  const kkdf = yuvarla(faiz * v.kkdf / 100), bsmv = yuvarla(faiz * v.bsmv / 100);
  return { faiz, kkdf, bsmv, toplam: yuvarla(faiz + kkdf + bsmv) };
}

/* Asgari ödeme oranı (BDDK): limit kademeleri. Karar günü kesilen ekstrede eski oran sürer (1 Ekim 2026 kesimli gerçek ekstrede görüldü),
   bu yüzden başlangıç karardan sonraki gündür. [üst sınır (dahil), oran] */
export const ASGARI_KADEMELERI = [
  { baslangic: '0000-01-01', kademe: [[50000, 20], [Infinity, 40]] },
  { baslangic: '2026-10-02', kademe: [[100000, 20], [Infinity, 40]] },                  // 11581 sayılı karar, 1 Ekim 2026
  { baslangic: '2026-11-20', kademe: [[100000, 20], [200000, 30], [Infinity, 40]] },    // 11605 sayılı karar, 19 Kasım 2026
];
export function asgariOrani(kesim, limit) {
  return ASGARI_KADEMELERI.filter(x => x.baslangic <= kesim).at(-1).kademe.find(([ust]) => num(limit) <= ust)[1];
}
/* Asgari tutar ÖNERİSİ. Ekstredeki tutar her zaman esastır. faizUcret: borçtaki ödenmemiş faiz, vergi ve ücret; asgari bundan az olamaz. */
export function asgariOneri(hesap, borc, kesim, limit = hesap.limit_tutari, faizUcret = 0) {
  const b = Math.max(0, num(borc));
  return Math.min(b, Math.max(yuvarla(b * asgariOrani(kesim, limit) / 100), num(faizUcret)));
}

/* ---------- Kredi kartı: bir ekstreden sonraki döneme işleyen faiz ----------
   odemeler: yalnızca bu döneme ait (kesim < tarih <= sonraki kesim). iadeler: aynı dönemde karta dönen tutarlar; ödeme sayılmaz ama bakiyeyi düşürür.
   Yuvarlama gerçek Yapı Kredi ekstreleriyle doğrulandı: kesim–son ödeme ve son ödeme–sonraki kesim ayrı ayrı kuruşa yuvarlanır,
   dönem faizi ile gecikme faizinin vergisi ayrı hesaplanır. */
export function kartFaizi({ hesap, ekstre, sonrakiKesim, odemeler, iadeler = [], oranlar, bugun }) {
  const s = hesap.ayarlar || {};
  const kesim = ekstre.kesim_tarihi, sonOdeme = ekstre.son_odeme_tarihi;
  const borc = Math.max(0, num(ekstre.donem_borcu));
  const asgari = Math.min(borc, Math.max(0, num(ekstre.asgari_tutar)));
  const zamaninda = yuvarla(odemeler.filter(o => o.tarih <= sonOdeme).reduce((t, o) => t + num(o.tutar), 0));
  const toplamOdenen = yuvarla(odemeler.reduce((t, o) => t + num(o.tutar), 0));
  const kalan = Math.max(0, yuvarla(borc - zamaninda));
  // Ödemeler önce faize esas olmayan (eski faiz, vergi, ücret) kısmı kapatır
  const faizsiz = num(ekstre.faizsiz_tutar);
  const faizeEsas = Math.max(0, yuvarla(borc - Math.max(faizsiz, zamaninda)));
  const faizsizKalan = Math.max(0, faizsiz - zamaninda);
  // Gecikme faizi asgarinin yalnız faize esas kısmına işler (içindeki eski faiz, vergi ve ücret hariç)
  const odenmeyenAsgari = Math.min(faizeEsas, Math.max(0, yuvarla(asgari - Math.max(faizsiz, zamaninda))));
  const asgariAcik = Math.max(0, yuvarla(asgari - zamaninda));
  const nakitKalan = Math.min(num(ekstre.nakit_tutar), faizeEsas);
  const ozel = { akdi: ekstre.ek?.akdi, gecikme: ekstre.ek?.gecikme };

  let durum;
  if (borc === 0) durum = 'borc_yok';
  else if (kalan === 0) durum = 'tam';
  else if (bugun <= sonOdeme) durum = asgariAcik === 0 ? 'asgari' : 'bekliyor';
  else if (asgariAcik === 0) durum = 'asgari';
  else durum = zamaninda > 0 ? 'eksik' : 'odenmedi';

  const parcalar = new Map(); let oranYok = false;
  const ham = { once: 0, sonra: 0, gecikme: 0 }, hamBugune = { once: 0, sonra: 0, gecikme: 0 };
  function isle(gun, tutar, tip, tur) {
    if (tutar <= 0.004) return;
    const r = uygulananOran(hesap, oranlar, addDays(gun, 1), tur, borc,   // faiz kesimi izleyen günden sayılır; oran değişince yeni oran kendi gününde başlar
      tur === 'nakit' ? {} : ozel);
    const oran = tip === 'gecikme' ? r.gecikme : r.akdi;
    if (oran === null) { oranYok = true; return; }
    const f = tutar * oran / 100 / 30;
    const dilim = tip === 'gecikme' ? 'gecikme' : gun < sonOdeme ? 'once' : 'sonra';
    ham[dilim] += f; if (gun <= bugun) hamBugune[dilim] += f;
    const k = `${tip}|${tur}|${yuvarla(tutar)}|${oran}`;
    const p = parcalar.get(k) || { tip, tur, tutar: yuvarla(tutar), oran, ilk: gun, son: gun, gun: 0, faiz: 0 };
    p.son = gun; p.gun++; p.faiz += f; parcalar.set(k, p);
  }
  if (faizeEsas > 0) {
    for (let g = kesim; g < sonrakiKesim; g = addDays(g, 1)) {
      // Son ödeme tarihinden sonraki ödemeler önce asgari açığı kapatır
      let gec = odemeler.filter(o => o.tarih > sonOdeme && (s.odeme_gunu_faizli ? o.tarih < g : o.tarih <= g))
        .reduce((t, o) => t + num(o.tutar), 0);
      gec = Math.max(0, gec - faizsizKalan);
      const a = Math.max(0, odenmeyenAsgari - gec);
      gec = Math.max(0, gec - odenmeyenAsgari);
      const iade = iadeler.filter(o => o.tarih <= g).reduce((t, o) => t + Math.abs(num(o.tutar)), 0);
      const d = Math.max(0, faizeEsas - odenmeyenAsgari - gec - iade);
      const nakitD = Math.min(nakitKalan, d), nakitA = Math.min(nakitKalan - nakitD, a);
      isle(g, d - nakitD, 'akdi', 'alisveris');
      isle(g, nakitD, 'akdi', 'nakit');
      const gecikmede = g >= sonOdeme;
      if (gecikmede || s.asgariye_akdi !== false) {
        const tip = gecikmede ? 'gecikme' : 'akdi';
        isle(g, a - nakitA, tip, 'alisveris');
        isle(g, nakitA, tip, 'nakit');
      }
    }
  }
  const topla = h => {
    const donem = vergiEkle(hesap, yuvarla(h.once) + yuvarla(h.sonra)), gecikme = vergiEkle(hesap, h.gecikme);
    return { ...Object.fromEntries(['faiz', 'kkdf', 'bsmv', 'toplam'].map(k => [k, yuvarla(donem[k] + gecikme[k])])), donemFaizi: donem.toplam, gecikmeFaizi: gecikme.toplam };
  };
  const sonuc = topla(ham);
  return { durum, borc, asgari, zamaninda, toplamOdenen, kalan, odenmeyenAsgari: asgariAcik, sonrakiKesim,
    ...sonuc, bugune: topla(hamBugune), oranYok,
    parcalar: [...parcalar.values()].map(p => ({ ...p, faiz: yuvarla(p.faiz) })) };
}

export function donemOdemeleri(odemeler, hesapId, kesim, sonrakiKesim) {
  return odemeler.filter(o => o.hesap_id === hesapId && o.tarih > kesim && o.tarih <= sonrakiKesim);
}
export function ekstreHesabi(veri, hesap, ekstre, oranlar, bugun) {
  const sonraki = donemBilgisi(hesap, ayEkle(ekstre.donem, 1), veri.ekstreler, veri.tatiller).kesim_tarihi;
  return kartFaizi({ hesap, ekstre, sonrakiKesim: sonraki, oranlar, bugun,
    iadeler: (veri.islemler || []).filter(x => x.hesap_id === hesap.id && num(x.tutar) < 0 && x.tarih > ekstre.kesim_tarihi && x.tarih <= sonraki),
    odemeler: donemOdemeleri(odemeKaynagi(veri), hesap.id, ekstre.kesim_tarihi, sonraki) });
}

/* ---------- Ek hesap (KMH) ----------
   Faiz, valör tarihindeki gün sonu borcuna günlük işler; bileşik faiz yoktur. */
export function valorTarihi(hesap, hareket, tatil) {
  const s = hesap.ayarlar || {}, t = hareket.tarih;
  if (hareket.valor) return hareket.valor;
  if (hareket.tip === 'kullanim') return (s.valor_kullanim || 'onceki') === 'onceki' ? oncekiIsGunu(t, tatil) : t;
  const v = s.valor_odeme || 'sonraki';
  if (v === 'ayni') return t;
  if (v === 'tatilse_sonraki') return sonrakiIsGunu(t, tatil);
  return sonrakiIsGunu(addDays(t, 1), tatil);
}
export function tahakkukGunu(hesap, ym, tatil) {
  const g = num(hesap.ayarlar?.tahakkuk_gunu);
  return g ? sonrakiIsGunu(ayGunu(ym, g), tatil) : ayinSonIsGunu(ym, tatil);
}
export function kmhHesabi({ hesap, hareketler, oranlar, tatiller = [], bugun }) {
  const sira = { kullanim: 0, faiz: 1, yatan: 2 };
  const h = hareketler.filter(x => x.hesap_id === hesap.id && x.tarih <= bugun)
    .map(x => ({ ...x, v: x.tip === 'faiz' ? x.tarih : valorTarihi(hesap, x, tatiller) }))
    .sort((a, b) => a.v.localeCompare(b.v) || sira[a.tip] - sira[b.tip]);
  /* net: faiz yürüyen bakiye (eksi ise alacak). faizBorcu: bankanın kestiği, henüz
     kapanmamış faiz+vergi; faiz yürümez ve yatan para önce bunu kapatır. */
  function uygula(durum, x) {
    if (x.tip === 'kullanim') durum.net += num(x.tutar);
    else if (x.tip === 'yatan') {
      const p = Math.min(durum.faizBorcu, num(x.tutar));
      durum.faizBorcu -= p; durum.net -= num(x.tutar) - p;
    } else {
      const t = num(x.tutar) + num(x.kkdf) + num(x.bsmv), p = Math.min(Math.max(0, -durum.net), t);
      durum.net += p; durum.faizBorcu += t - p;
    }
  }
  const sonDurum = { net: 0, faizBorcu: 0 }; for (const x of h) uygula(sonDurum, x);
  const bakiye = { anapara: Math.max(0, yuvarla(sonDurum.net)), alacak: Math.max(0, yuvarla(-sonDurum.net)), faizBorcu: yuvarla(sonDurum.faizBorcu) };
  const donemler = []; let oranYok = false, bugunku = 0;
  if (!h.length) return { donemler, ...bakiye, acik: null, bugunku: vergiEkle(hesap, 0), oranYok };
  let ym = h[0].v.slice(0, 7), i = 0, g = h[0].v;
  const durum = { net: 0, faizBorcu: 0 };
  while (tahakkukGunu(hesap, ym, tatiller) <= g) ym = ayEkle(ym, 1);
  let tah = tahakkukGunu(hesap, ym, tatiller), d = yeni(ym, g, tah);
  function yeni(donem, ilk, tahakkuk) { return { donem, ilk, tahakkuk, ham: 0, gun: 0, borcGun: 0, bakiyeToplam: 0, enYuksek: 0 }; }
  function kapat(kapali) {
    donemler.push({ ...d, ...vergiEkle(hesap, d.ham), kapali, ortalama: d.gun ? yuvarla(d.bakiyeToplam / d.gun) : 0 });
  }
  while (g <= bugun) {
    if (g >= tah) { kapat(true); ym = ayEkle(ym, 1); tah = tahakkukGunu(hesap, ym, tatiller); d = yeni(ym, g, tah); }
    while (i < h.length && h[i].v <= g) { uygula(durum, h[i]); i++; }
    const borc = Math.max(0, yuvarla(durum.net));
    d.gun++; d.bakiyeToplam += borc; d.enYuksek = Math.max(d.enYuksek, borc);
    if (borc > 0) {
      d.borcGun++;
      const oran = uygulananOran(hesap, oranlar, g, 'nakit', borc).akdi;
      if (oran === null) oranYok = true;
      else { const f = borc * oran / 100 / 30; d.ham += f; if (g === bugun) bugunku = f; }
    }
    g = addDays(g, 1);
  }
  kapat(bugun >= tah);
  const son = donemler[donemler.length - 1];
  return { donemler, ...bakiye,
    acik: son.kapali ? null : son, bugunku: vergiEkle(hesap, bugunku), oranYok };
}

/* ---------- Yaklaşan tarihler ve gecikenler ---------- */
export function takvim(veri, bugun, ileriGun = 45, geriAy = 2) {
  const sonuc = [], bitis = addDays(bugun, ileriGun);
  for (const h of veri.hesaplar.filter(x => x.aktif !== false)) {
    for (let i = -geriAy; i <= Math.ceil(ileriGun / 28) + 1; i++) {
      const ym = ayEkle(bugun.slice(0, 7), i);
      if (h.baslangic_donem && ym < h.baslangic_donem) continue;
      if (h.tur === 'kmh') {
        const t = tahakkukGunu(h, ym, veri.tatiller);
        if (t >= bugun && t <= bitis) sonuc.push({ tarih: t, tur: 'tahakkuk', hesap: h, donem: ym });
        continue;
      }
      const d = donemBilgisi(h, ym, veri.ekstreler, veri.tatiller);
      if (d.kesim_tarihi >= bugun && d.kesim_tarihi <= bitis) sonuc.push({ tarih: d.kesim_tarihi, tur: 'kesim', hesap: h, donem: ym, girildi: d.girildi });
      let odendi = false, odenen = 0, asgariTamam = false;
      if (d.girildi) {
        const sonraki = donemBilgisi(h, ayEkle(ym, 1), veri.ekstreler, veri.tatiller).kesim_tarihi;
        const o = donemOdemeleri(odemeKaynagi(veri), h.id, d.kesim_tarihi, sonraki);
        odenen = yuvarla(o.reduce((t, x) => t + num(x.tutar), 0));
        odendi = odenen >= num(d.donem_borcu) - 0.004;
        asgariTamam = odenen >= num(d.asgari_tutar) - 0.004;
      }
      const kayit = { tarih: d.son_odeme_tarihi, tur: 'son_odeme', hesap: h, donem: ym, girildi: d.girildi,
        borc: d.girildi ? num(d.donem_borcu) : null, asgari: d.girildi ? num(d.asgari_tutar) : null, odenen, asgariTamam, odendi };
      if (d.son_odeme_tarihi >= bugun && d.son_odeme_tarihi <= bitis) sonuc.push(kayit);
      else if (d.girildi && d.son_odeme_tarihi < bugun && !asgariTamam && sonraki_acik(veri, h, ym, bugun)) sonuc.push({ ...kayit, gecikmis: true });
    }
  }
  return sonuc.sort((a, b) => a.tarih.localeCompare(b.tarih));
}
// Gecikme uyarısı, sonraki ekstre girilene kadar sürer
function sonraki_acik(veri, h, ym) { return !veri.ekstreler.some(e => e.hesap_id === h.id && e.donem > ym); }


/* =====================================================================
   v2: para hareketleri, cari, ortak limit, mükerrer kontrolü, metin ayıklama
   (Hepsi saf fonksiyondur; tarayıcıya veya veritabanına bağlı değildir.)
   ===================================================================== */
export const KIM = { siz: 'Siz', sahip: 'Şirket sahibi', germba: 'Germba', diger: 'Diğer' };
export const NASIL = { havale: 'Havale', eft: 'EFT', fast: 'FAST', nakit: 'Nakit', kart_sahip: 'Sahibin kartı', kart_sirket: 'Şirket kartı', diger: 'Diğer' };
export const KIME = { satici: 'Satıcıya', kart: 'Kart borcuna', siz: 'Size', diger: 'Diğer' };
export const NE_ICIN = { germba_alim: 'Germba alımı', kart_borcu: 'Kart borcu', harcama_karsiligi: 'Harcama karşılığı (size iade)', kisisel: 'Kişisel harcama', maas: 'Maaş', kisisel_borc: 'Kişisel borç', diger: 'Diğer' };
export const GELEN_DURUMLAR = { onay_bekliyor: 'Onay bekliyor', islendi: 'İşlendi', islenemedi: 'İşlenemedi', mukerrer: 'Mükerrer şüphesi', ilgisiz: 'İlgisiz' };

/* Kart ödemeleri bankanın gördüğü ödemedir; kimin ödediği faizi değiştirmez. */
export function hareketOdemeleri(hareketler = []) {
  return hareketler.filter(h => h.kime === 'kart' && h.hesap_id).map(h => ({
    id: 'h:' + h.id, hesap_id: h.hesap_id, tarih: h.tarih, tutar: num(h.tutar), turetilmis: true,
    kaynak: `Para hareketi (${KIM[h.kim] || h.kim}, ${NASIL[h.nasil] || h.nasil})`, aciklama: h.taraf || h.aciklama || '' }));
}
export const odemeKaynagi = v => v.tumOdemeler || v.odemeler;

/* Germba'nın size borcu: + Germba alımını siz ödediniz, - Germba (veya sahibi) size / kartınıza para verdi.
   Kendi paranızı karta yatırmak cariyi değiştirmez; çünkü o harcama ekstre satırı olarak zaten cariye yazılmıştır. */
export function hareketEtkisi(h) {
  const t = num(h.tutar), sirket = h.kim === 'sahip' || h.kim === 'germba';
  if (h.kim === 'siz' && h.ne_icin === 'germba_alim' && (h.kime === 'satici' || h.kime === 'diger'))
    return { cari: yuvarla(t), neden: 'Germba alımını siz ödediniz; Germba size borçlandı' };
  if (sirket && (h.kime === 'siz' || h.kime === 'kart') && ['kart_borcu', 'harcama_karsiligi', 'germba_alim'].includes(h.ne_icin))
    return { cari: -yuvarla(t), neden: h.kime === 'kart' ? 'Germba tarafı kart borcunuzu ödedi' : 'Germba tarafı size para verdi' };
  return { cari: 0, neden: 'Cariyi etkilemez' };
}
export function hareketDogrula(h) {
  const e = [];
  if (!(num(h.tutar) > 0)) e.push('Tutar sıfırdan büyük olmalı.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(h.tarih || '')) e.push('Tarih geçersiz.');
  if (h.saat && !/^([01]\d|2[0-3]):[0-5]\d$/.test(h.saat)) e.push('Saat SS:DD biçiminde olmalı.');
  if (!KIM[h.kim]) e.push('"Kim ödedi" seçilmeli.');
  if (!NASIL[h.nasil]) e.push('"Nasıl" seçilmeli.');
  if (!KIME[h.kime]) e.push('"Kime" seçilmeli.');
  if (!NE_ICIN[h.ne_icin]) e.push('"Ne için" seçilmeli.');
  if (h.kime === 'kart' && !h.hesap_id) e.push('Kart borcuna ödemede hangi kart olduğu seçilmeli.');
  if (h.kim === 'siz' && h.kime === 'siz') e.push('Kendi paranızı kendinize gönderemezsiniz; "Kim ödedi" veya "Kime" yanlış.');
  if (h.nasil === 'nakit' && h.referans_no) e.push('Nakit ödemenin banka referans numarası olmaz.');
  return e;
}

/* Cari + Germba/kişisel harcama ayrımı */
export function cariOzeti(veri) {
  const kalem = [];
  for (const x of veri.islemler || []) if (x.sahip === 'germba')
    kalem.push({ tarih: x.tarih, tur: 'ekstre', aciklama: `Ekstre harcaması: ${x.alici}`, tutar: yuvarla(num(x.tutar)) });
  for (const h of veri.para_hareketleri || []) {
    const e = hareketEtkisi(h);
    if (e.cari) kalem.push({ tarih: h.tarih, tur: 'hareket', aciklama: e.neden + (h.taraf ? ` (${h.taraf})` : ''), tutar: e.cari, id: h.id });
  }
  kalem.sort((a, b) => a.tarih.localeCompare(b.tarih));
  let bakiye = 0;
  for (const k of kalem) { bakiye = yuvarla(bakiye + k.tutar); k.bakiye = bakiye; }
  const topla = f => yuvarla((veri.islemler || []).filter(f).reduce((t, x) => t + num(x.tutar), 0));
  return { bakiye, kalemler: kalem,
    kisisel: topla(x => x.sahip === 'kisisel'), germba: topla(x => x.sahip === 'germba'), atanmamis: topla(x => !x.sahip),
    atanmamisAdet: (veri.islemler || []).filter(x => !x.sahip).length };
}
export function aylikAyrim(islemler = []) {
  const m = new Map();
  for (const x of islemler) {
    const ay = x.tarih.slice(0, 7);
    const s = m.get(ay) || { ay, kisisel: 0, germba: 0, atanmamis: 0 };
    s[x.sahip || 'atanmamis'] = yuvarla(s[x.sahip || 'atanmamis'] + num(x.tutar)); m.set(ay, s);
  }
  return [...m.values()].sort((a, b) => a.ay.localeCompare(b.ay));
}

/* Ortak limit: grubun tarihli limit geçmişinden o tarihte geçerli olan */
export function etkinLimit(hesap, gecmis = [], tarih) {
  if (!hesap.grup_id) return num(hesap.limit_tutari);
  const satir = gecmis.filter(x => x.grup_id === hesap.grup_id).sort((a, b) => a.baslangic.localeCompare(b.baslangic));
  if (!satir.length) return num(hesap.limit_tutari);
  // Tarihten önceki son satır. Grup geçmişi henüz başlamamışsa kartın kendi limiti; o da boşsa grubun bilinen ilk limiti (0 sayılmasın)
  const g = satir.filter(x => x.baslangic <= tarih).at(-1);
  if (g) return num(g.limit_tutari);
  return num(hesap.limit_tutari) > 0 ? num(hesap.limit_tutari) : num(satir[0].limit_tutari);
}

/* Banka adını karşılaştırma için sadeleştirir: "Yapı Kredi", "YAPI KREDİ", "yapikredi" aynı */
export function bankaAnahtar(ad = '') {
  return String(ad).toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\bve\b/g, ' ').replace(/bankasi|bank|bbva|a\.?s\.?$/g, '').replace(/[^a-z0-9]/g, '');
}

/* Kartın bankasına ait ortak limit grubu: tek grup varsa onun id'si, yoksa veya birden çoksa null */
export function grupBul(banka, gruplar = []) {
  const k = bankaAnahtar(banka);
  if (!k) return null;
  const l = gruplar.filter(g => bankaAnahtar(g.banka) === k);
  return l.length === 1 ? l[0].id : null;
}

/* Para hareketi mükerrer şüphesi: [{sert, neden}] */
export function mukerrerKontrol(yeni, mevcutlar = []) {
  const s = [];
  for (const m of mevcutlar) {
    if (yeni.id && m.id === yeni.id) continue;
    if (yeni.kayit_no && m.kayit_no === yeni.kayit_no) { s.push({ sert: true, neden: `Aynı kayıt no (${yeni.kayit_no}) zaten var` }); continue; }
    if (yeni.referans_no && m.referans_no && yeni.referans_no.trim().toLowerCase() === m.referans_no.trim().toLowerCase())
      { s.push({ sert: false, neden: `Aynı banka referans no (${yeni.referans_no}) ${m.tarih} tarihli kayıtta var` }); continue; }
    if (m.tarih === yeni.tarih && yuvarla(num(m.tutar)) === yuvarla(num(yeni.tutar)) && m.kim === yeni.kim && m.kime === yeni.kime && (m.hesap_id || null) === (yeni.hesap_id || null))
      s.push({ sert: false, neden: `Aynı gün, tutar, kim ve kime ile kayıt var (${m.tarih})` });
  }
  return s;
}

/* ---- metinden ipucu çıkarma (yalnız taslak; kayıt için kullanıcı onayı gerekir) ---- */
export function trSayi(t) {
  let x = String(t).trim();
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(x)) x = x.replace(/\./g, '').replace(',', '.');
  else if (/^\d+,\d{1,2}$/.test(x)) x = x.replace(',', '.');
  else if (/^\d+(\.\d{1,2})?$/.test(x)) { /* 1250 veya 1250.50 */ }
  else return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}
/* Yalnız para birimi işaretli sayılar tutar sayılır (IBAN, telefon, referans no yanlışlıkla okunmasın) */
export function tutarBul(metin = '') {
  const bul = [];
  const re = /(\d[\d.,]*\d|\d)\s*(?:TL|₺|tl|Tl|lira)(?![A-Za-zÇĞİÖŞÜçğıöşü])/g; let m;
  while ((m = re.exec(metin))) { const n = trSayi(m[1]); if (n && n > 0) bul.push(n); }
  const on = /(?:₺|TL)\s*(\d[\d.,]*\d|\d)/g;
  while ((m = on.exec(metin))) { const n = trSayi(m[1]); if (n && n > 0) bul.push(n); }
  return [...new Set(bul)];
}
export function tarihBul(metin = '') {
  const m = /(?:^|[^\d])(\d{1,2})[./](\d{1,2})[./](\d{4})(?!\d)/.exec(metin);
  if (!m) return null;
  const [g, a, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a < 1 || a > 12 || g < 1 || g > 31) return null;
  const s = `${y}-${String(a).padStart(2, '0')}-${String(g).padStart(2, '0')}`;
  return fromDay(toDay(s)) === s ? s : null;   // 31.02 gibi tarihleri ele
}

/* WhatsApp dışa aktarma (.txt): Android "30.11.2026 14:05 - Ad: mesaj", iPhone "[30.11.2026 14:05:33] Ad: mesaj".
   Sistem satırları (şifreleme notu, grup olayları) gönderen içermediği için atlanır. */
const BAS = /^[\u200e\u200f\u202a-\u202e]*\[?(\d{1,2})([./])(\d{1,2})[./](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::\d{2})?(?:\s?([APap])\.?[Mm]\.?)?\]?\s*(?:-\s*)?([^:\n]{1,60}?):\s([\s\S]*)$/;
export function sohbetAyikla(metin = '') {
  const mesajlar = [];
  for (const ham of String(metin).replace(/^\ufeff/, '').split(/\r?\n/)) {
    const m = BAS.exec(ham);
    if (m) {
      let [, a, ayrac, b, y, sa, dk, ap, gonderen, govde] = m;
      let gun = Number(a), ay = Number(b);
      if (ayrac === '/' && ap && ay > 12 === false && gun <= 12) { [gun, ay] = [ay, gun]; }  // 12 saatlik ABD biçimi: ay/gün/yıl
      if (ay > 12 && gun <= 12) [gun, ay] = [ay, gun];
      let yil = Number(y); if (yil < 100) yil += 2000;
      let saat = Number(sa); if (ap) { const pm = /p/i.test(ap); if (pm && saat < 12) saat += 12; if (!pm && saat === 12) saat = 0; }
      const tarih = `${yil}-${String(ay).padStart(2, '0')}-${String(gun).padStart(2, '0')}`;
      if (ay < 1 || ay > 12 || gun < 1 || gun > 31 || fromDay(toDay(tarih)) !== tarih) { if (mesajlar.length) mesajlar.at(-1).metin += '\n' + ham; continue; }
      mesajlar.push({ tarih, saat: `${String(saat).padStart(2, '0')}:${dk}`, gonderen: gonderen.trim(), metin: govde });
    } else if (mesajlar.length && ham !== '') mesajlar.at(-1).metin += '\n' + ham;
    else if (mesajlar.length) mesajlar.at(-1).metin += '\n';
  }
  for (const m of mesajlar) m.metin = m.metin.replace(/\s+$/, '');
  return mesajlar;
}
/* Mesajdaki ek dosya adları: "IMG-20261130-WA0001.jpg (dosya ekli)", "<ekli: x.pdf>", "<attached: x.pdf>" */
export function ekAdlari(metin = '') {
  const s = new Set();
  for (const m of String(metin).matchAll(/(?:<[^:>]+:\s*([^<>\n]+?)>|([^\s<>\n][^\n]*?\.(?:pdf|jpe?g|png|webp|heic|xlsx?))\s*\((?:dosya ekli|file attached)\))/gi))
    s.add((m[1] || m[2]).trim());
  return [...s];
}

/* ===== Bildirim ===== */
const env = (a) => Deno.env.get(a) || '';
const gizliAnahtar = () => JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY');
const tr = (s) => s.split('-').reverse().join('.');
const tl = (x) => Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2 }) + ' TL';

export function mesajSatirlari(veri, bugun, gunler) {
  const L = [];
  for (const x of takvim(veri, bugun, 31)) {
    const kalan = diffDays(bugun, x.tarih), ad = `${x.hesap.banka} ${x.hesap.ad}`;
    const ne = kalan === 0 ? 'BUGÜN' : `${kalan} gün kaldı`;
    if (x.gecikmis) {
      if (-kalan <= 7) L.push(`⚠️ GECİKMİŞ görünüyor: ${ad}, son ödeme ${tr(x.tarih)}, asgari ${tl(x.asgari)}, ödenen ${tl(x.odenen)}`);
      continue;
    }
    if (!gunler.includes(kalan)) continue;
    if (x.tur === 'kesim') L.push(`✂️ Hesap kesimi (${ne}, ${tr(x.tarih)}): ${ad}`);
    else if (x.tur === 'tahakkuk') L.push(`🏦 Ek hesap faiz günü (${ne}, ${tr(x.tarih)}): ${ad}`);
    else if (!x.odendi) {
      const ayrinti = !x.girildi ? 'ekstre henüz girilmedi'
        : `borç ${tl(x.borc)}, asgari ${tl(x.asgari)}, ödenen ${tl(x.odenen)}${x.asgariTamam ? ' (asgari tamam)' : ''}`;
      L.push(`💳 SON ÖDEME (${ne}, ${tr(x.tarih)}): ${ad}\n   ${ayrinti}`);
    }
  }
  return L;
}

async function telegram(metin) {
  for (let i = 0; i < metin.length; i += 3900) {
    const r = await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env('TELEGRAM_CHAT_ID'), text: metin.slice(i, i + 3900) }) });
    if (!r.ok) throw new Error(`Telegram ${r.status}: ${await r.text()}`);
  }
}
async function eposta(metin) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env('RESEND_API_KEY')}` },
    body: JSON.stringify({ from: env('EMAIL_FROM') || 'Ekstre Takip <onboarding@resend.dev>', to: [env('EMAIL_TO')], subject: 'Ekstre Takip hatırlatması', text: metin }) });
  if (!r.ok) throw new Error(`E-posta ${r.status}: ${await r.text()}`);
}

Deno.serve(async (istek) => {
  const cevap = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  // Yalnızca parolayı bilen zamanlayıcı çağırabilir
  if (env('CRON_SECRET').length < 20 || istek.headers.get('x-cron-secret') !== env('CRON_SECRET')) return cevap({ hata: 'yetkisiz' }, 401);
  try {
    const govde = await istek.json().catch(() => ({}));
    const db = createClient(env('SUPABASE_URL'), gizliAnahtar());
    const al = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
    const sahip = al(await db.from('sahip').select('user_id').single()).user_id;
    const oku = async (t) => {
      const out = [];
      for (let i = 0; ; i += 1000) {
        const p = al(await db.from(t).select('*').eq('user_id', sahip).order('id').range(i, i + 999));
        out.push(...p); if (p.length < 1000) return out;
      }
    };
    const [hesaplar, ekstreler, odemeler, ayarlar] = await Promise.all(['hesaplar', 'ekstreler', 'odemeler', 'ayarlar'].map(oku));
    const bildirim = ayarlar.find((a) => a.anahtar === 'bildirim')?.deger || {};
    // Kart borcuna yapılan para hareketleri de ödemedir (js/engine.js: hareketOdemeleri). 002 güncellemesi yapılmadıysa tablo yoktur; o zaman yalnız eski ödemeler sayılır.
    let hareketler = [];
    try { hareketler = await oku('para_hareketleri'); } catch (e) { if (!/does not exist|schema cache|PGRST205/.test(String(e.message))) throw e; }
    const veri = { hesaplar, ekstreler, odemeler, tumOdemeler: odemeler.concat(hareketOdemeleri(hareketler)), tatiller: ayarlar.find((a) => a.anahtar === 'tatiller')?.deger || [] };
    const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
    const satirlar = govde.test ? ['✅ Deneme mesajı: bildirimler çalışıyor.'] : mesajSatirlari(veri, bugun, bildirim.gunler || [7, 3, 1, 0]);
    if (!satirlar.length) return cevap({ sonuc: 'bugün gönderilecek bir şey yok' });
    const metin = `Ekstre Takip · ${tr(bugun)}\n\n${satirlar.join('\n\n')}`;
    const sonuc = {};
    const kanallar = [
      ['telegram', bildirim.telegram !== false && env('TELEGRAM_BOT_TOKEN') && env('TELEGRAM_CHAT_ID'), telegram],
      ['email', bildirim.email !== false && env('RESEND_API_KEY') && env('EMAIL_TO'), eposta],
    ];
    for (const [ad, acik, gonder] of kanallar) {
      if (!acik) { sonuc[ad] = 'kapalı veya ayarlanmamış'; continue; }
      const anahtar = `${bugun}:${ad}`;
      try {
        if (!govde.test && al(await db.from('bildirim_kaydi').select('anahtar').eq('anahtar', anahtar)).length) { sonuc[ad] = 'bugün zaten gönderildi'; continue; }
        await gonder(metin);
        if (!govde.test) al(await db.from('bildirim_kaydi').insert({ anahtar }));
        sonuc[ad] = 'gönderildi';
      } catch (e) { sonuc[ad] = 'HATA: ' + e.message; }
    }
    const hataVar = Object.values(sonuc).some((s) => s.startsWith('HATA'));
    return cevap(sonuc, hataVar ? 502 : 200);
  } catch (e) { return cevap({ hata: e.message }, 500); }
});
