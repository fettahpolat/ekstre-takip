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
  let son = addDays(kesim, num(hesap.son_odeme_farki) || 10);
  if (s.son_odeme_kaydir !== false) son = sonrakiIsGunu(son, tatil);
  return { donem: ym, kesim_tarihi: kesim, son_odeme_tarihi: son };
}
// Girilmiş ekstre varsa onun tarihleri şablonun önüne geçer
export function donemBilgisi(hesap, ym, ekstreler, tatil) {
  const e = ekstreler.find(x => x.hesap_id === hesap.id && x.donem === ym);
  return e ? { ...e, girildi: true } : { ...sablonDonemi(hesap, ym, tatil), hesap_id: hesap.id, girildi: false };
}

/* ---------- Oranlar (aylık %, vergiler hariç) ----------
   k: [akdi, gecikme] dönem borcu dilimleri; nakit: nakit avans ve ek hesap */
export const VARSAYILAN_ORANLAR = [
  { baslangic: '2024-11-01', sinir1: 25000, sinir2: 150000, k1: [3.50, 3.80], k2: [4.25, 4.55], k3: [4.75, 5.05], nakit: [5.00, 5.30] },
  { baslangic: '2025-08-01', sinir1: 25000, sinir2: 150000, k1: [3.50, 3.80], k2: [4.00, 4.30], k3: [4.50, 4.80], nakit: [4.75, 5.05] },
  { baslangic: '2025-10-01', sinir1: 25000, sinir2: 150000, k1: [3.50, 3.80], k2: [4.00, 4.30], k3: [4.50, 4.80], nakit: [4.50, 4.80] },
  { baslangic: '2026-01-01', sinir1: 30000, sinir2: 180000, k1: [3.25, 3.55], k2: [3.75, 4.05], k3: [4.25, 4.55], nakit: [4.25, 4.55] },
  { baslangic: '2026-12-01', sinir1: 30000, sinir2: 180000, k1: [3.08, 3.38], k2: [3.58, 3.88], k3: [4.08, 4.38], nakit: [4.08, 4.38] },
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

/* Asgari tutar ÖNERİSİ. Ekstredeki tutar her zaman esastır. */
export function asgariOneri(hesap, borc, kesim) {
  const esik = kesim >= '2026-10-01' ? 100000 : 50000;
  return yuvarla(num(borc) * (num(hesap.limit_tutari) > esik ? 0.40 : 0.20));
}

/* ---------- Kredi kartı: bir ekstreden sonraki döneme işleyen faiz ----------
   odemeler: yalnızca bu döneme ait (kesim < tarih <= sonraki kesim) */
export function kartFaizi({ hesap, ekstre, sonrakiKesim, odemeler, oranlar, bugun }) {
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
  const odenmeyenAsgari = Math.min(faizeEsas, Math.max(0, yuvarla(asgari - zamaninda)));
  const asgariAcik = Math.max(0, yuvarla(asgari - zamaninda));
  const nakitKalan = Math.min(num(ekstre.nakit_tutar), faizeEsas);
  const ozel = { akdi: ekstre.ek?.akdi, gecikme: ekstre.ek?.gecikme };

  let durum;
  if (borc === 0) durum = 'borc_yok';
  else if (kalan === 0) durum = 'tam';
  else if (bugun <= sonOdeme) durum = asgariAcik === 0 ? 'asgari' : 'bekliyor';
  else if (asgariAcik === 0) durum = 'asgari';
  else durum = zamaninda > 0 ? 'eksik' : 'odenmedi';

  const parcalar = new Map(); let ham = 0, hamBugune = 0, oranYok = false;
  function isle(gun, tutar, tip, tur) {
    if (tutar <= 0.004) return;
    const r = uygulananOran(hesap, oranlar, gun, tur, borc, tur === 'nakit' ? {} : ozel);
    const oran = tip === 'gecikme' ? r.gecikme : r.akdi;
    if (oran === null) { oranYok = true; return; }
    const f = tutar * oran / 100 / 30;
    ham += f; if (gun <= bugun) hamBugune += f;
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
      const d = Math.max(0, faizeEsas - odenmeyenAsgari - gec);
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
  const sonuc = vergiEkle(hesap, ham);
  return { durum, borc, asgari, zamaninda, toplamOdenen, kalan, odenmeyenAsgari: asgariAcik, sonrakiKesim,
    ...sonuc, bugune: vergiEkle(hesap, hamBugune), oranYok,
    parcalar: [...parcalar.values()].map(p => ({ ...p, faiz: yuvarla(p.faiz) })) };
}

export function donemOdemeleri(odemeler, hesapId, kesim, sonrakiKesim) {
  return odemeler.filter(o => o.hesap_id === hesapId && o.tarih > kesim && o.tarih <= sonrakiKesim);
}
export function ekstreHesabi(veri, hesap, ekstre, oranlar, bugun) {
  const sonraki = donemBilgisi(hesap, ayEkle(ekstre.donem, 1), veri.ekstreler, veri.tatiller).kesim_tarihi;
  return kartFaizi({ hesap, ekstre, sonrakiKesim: sonraki, oranlar, bugun,
    odemeler: donemOdemeleri(veri.odemeler, hesap.id, ekstre.kesim_tarihi, sonraki) });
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
        const o = donemOdemeleri(veri.odemeler, h.id, d.kesim_tarihi, sonraki);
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
    const veri = { hesaplar, ekstreler, odemeler, tatiller: ayarlar.find((a) => a.anahtar === 'tatiller')?.deger || [] };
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
