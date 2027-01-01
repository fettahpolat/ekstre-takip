/* Dekonttan cari bulma: alıcının IBAN'ı kayıtlıysa o kişi ya da firma; değilse adından aday. Saf: ağ, DOM, saat okuması yok.
   Resmi / gayri resmi hiçbir yerde tahmin edilmez: yalnız kullanıcının o IBAN için seçtiği değer önerilir. Tam IBAN kayda ve sonuca yazılmaz, yalnız ibanlar tablosunda durur. */
import { ibanBul } from './iban.js';
import { dekontAyikla, tutarSayi } from './dekont.js';

const kurus = v => Math.round(Number(v || 0) * 100);
export const ad_ = s => String(s ?? '').toLocaleLowerCase('tr').replace(/[çğıöşüâî]/g, h => 'cgiosuai'['çğıöşüâî'.indexOf(h)]).replace(/[^a-z0-9]+/g, ' ').trim();
const EK = new Set(['ltd', 'sti', 'as', 'a', 's', 'san', 'tic', 've', 'limited', 'sirketi', 'anonim', 'sanayi', 'ticaret', 'ins', 'insaat', 'dis', 'ith', 'ihr', 'nak', 'tur', 'gid', 'mad', 'pet', 'ur', 'urunleri', 'bey', 'usta', 'abi']);
const kelime = s => ad_(s).split(' ').filter(x => x.length > 1 && !EK.has(x));

/* ---------- Dekontu okuma ---------- */
const DUR = String.raw`(?=\s*(?:A[Ll][Iİıi][CcÇç][Iİıi](?![A-Za-zçğıöşü])|ALACAKLI|Alan Banka|HAVALEY[İI]|G[öÖ]nderilen|G[ÖOöo]NDEREN|G[öo]nderen|MÜŞTERİ|KATILIMCI|KOM[İI]SYON|Komisyon|KOLAY|SORGU|Sorgu|[İI][şs]lem\b|[İI]ŞLEM|A[çÇCc][ıIİi]klama|A[ÇC]IKLAMA|TUTAR|Tutar|VERG[İI]|MESAJ|TR\d{2}|IBAN|YETK[İI]|ÖDEMEN|MASRAF|FAST|EFT|TCKN|VKN)|\s*$)`;
const ADLAR = {
  alici: [String.raw`AL[İI]C[İI] [ÜU]NVANI\s*:`, String.raw`AL[İI]C[İI] ADI(?: SOYADI)?\s*:`, String.raw`AL[İI]C[İI] AD SOYAD\/UNVAN\s*:?`, String.raw`HAVALEY[İI] ALAN M[ÜU][ŞS]TER[İI] [ÜU]NVANI\s*:`, String.raw`Al[ıi]c[ıi] [İIıi]sim\s*[\\/]\s*[ÜU]nvan\s*:`, String.raw`Al[ıi]c[ıi] Ad[ıi](?: Soyad[ıi])?\s*:`, String.raw`ALACAKLI\s*:`, String.raw`Al[ıi]c[ıi]\s*:`, String.raw`(?<=G[öo]nderen Ki[şs]i [^:]{3,80}?\s)Al[ıi]c[ıi]`],
  gonderen: [String.raw`G[ÖO]NDEREN ADI(?: SOYADI)?\s*:`, String.raw`HAVALEY[İI] G[ÖO]NDEREN HESAP [ÜU]NVANI\s*:`, String.raw`M[ÜU][ŞS]TER[İI] [ÜU]NVANI\s*:`, String.raw`G[öo]nderen Ki[şs]i`, String.raw`G[ÖO]NDEREN AD SOYAD\/UNVAN\s*:?`, String.raw`G[öo]nderen\s*:`, String.raw`G[ÖO]NDEREN\s*:`, String.raw`M[üu][şs]teri Ad[ıi]\s*:?`],
};
const isim = v => { const t = String(v || '').replace(/^[\s:.\-]+|[\s:,\-]+$/g, ''); return /[A-Za-zÇĞİÖŞÜçğıöşü]{2}/.test(t) && !/\d{5,}/.test(t) ? t.slice(0, 120) : null; };
const ADRE = Object.fromEntries(Object.entries(ADLAR).map(([k, l]) => [k, l.map(x => new RegExp(`${x}\\s*(.{2,120}?)${DUR}`))]));
const adBul = (t, l) => { for (const r of l) { const v = isim(r.exec(t)?.[1]); if (v) return v; } return null; };
const TUTAR = [/G[İI]DEN (?:FAST|EFT|HAVALE) TUTARI\s*:\s*-?\s*(\d[\d.,]*)/i, /\bTL B (\d[\d,]*\.\d{2})\b/, /EFT TUTARI\s*:\s*(\d[\d.,]*)/i, /(?:[İIi][şŞs]lem|[İI]ŞLEM|G[öo]nderilen|Aktar[ıi]lan) tutar[ıIiİ]?\s*:?\s*-?\s*(\d[\d.,]*)/i, /\bTutar\s*:?\s*-?\s*(\d[\d.,]*)\s*(?:TL|TRY)/i];
const ALICI_ONU = /(al[ıiIİ]c[ıiIİ]|alacakl[ıiIİ]|g[öoÖO]nderilen|lehdar|alan hesap|havaley[iİI] alan)[^:]*:?[^:]*:?\s*$/i, GONDEREN_ONU = /(g[öoÖO]nderen|m[üuÜU][şsŞS]ter[iİI]|hesap\/kart|iban no|kart no|vadesiz|bor[çc]lu)[^:]*:?[^:]*:?\s*$/i;

/* Yeni okunan PDF'te satırlar vardır, arşivdeki yazı tek satırdır; ikisini de okur. Dönüş: { tarih, tutar, alici, aliciIban, gonderen, gonderenIban, aciklama, referans, gelen } */
export function dekontCoz(metin, kaynak = 'pdf') {
  const o = dekontAyikla(metin, kaynak), t = String(metin ?? '').replace(/\s+/g, ' ').trim();
  const r = { tarih: o.tarih, saat: o.saat, tutar: o.tutar, alici: adBul(t, ADRE.alici) || o.alici, gonderen: adBul(t, ADRE.gonderen) || o.gonderen, aliciIban: null, gonderenIban: null, aciklama: o.aciklama, referans: o.referans_no, gelen: /GELEN (?:FAST|EFT|HAVALE)|\(Gelen\)|Gelen (?:Fast|Havale|EFT)/.test(t) };
  const tu = TUTAR.map(x => tutarSayi(x.exec(t)?.[1])).find(Boolean); if (tu) r.tutar = tu;
  const g = /[İIi][şŞ]lem (?:tarihi|zaman[ıi]|zam\.?)[^\d]{0,40}(\d{2})[./](\d{2})[./](\d{4})/i.exec(t); if (g) r.tarih = `${g[3]}-${g[2]}-${g[1]}`;
  const l = ibanBul(t), yan = x => { const on = t.slice(Math.max(0, x.yer - 90), x.yer), a = ALICI_ONU.exec(on), b = GONDEREN_ONU.exec(on); return a && (!b || a.index > b.index) ? 'alici' : b ? 'gonderen' : null; };
  for (const x of l) { const y = yan(x); if (y === 'alici') r.aliciIban ||= x.iban; else if (y === 'gonderen') r.gonderenIban ||= x.iban; }
  const farkli = [...new Set(l.map(x => x.iban))].filter(i => i !== r.aliciIban && i !== r.gonderenIban);
  if (!r.aliciIban && r.gonderenIban && farkli.length === 1) r.aliciIban = farkli[0];   // iki hesaptan biri gönderenin, öbürü alıcının
  if (r.aliciIban === r.gonderenIban) r.gonderenIban = null;
  if (r.aliciIban && !r.gonderenIban && farkli.length === 1 && farkli[0] !== r.aliciIban) r.gonderenIban = farkli[0];
  return r;
}

/* ---------- Ad karşılaştırma ---------- */
/* 2: aynı ad · 1: kısa adın bütün kelimeleri uzun adda var (en az iki kelime ya da tek uzun kelime) · 0: değil */
export function adPuani(a, b) {
  const x = kelime(a), y = kelime(b); if (!x.length || !y.length) return 0;
  if (x.join(' ') === y.join(' ')) return 2;
  const [k, u] = x.length <= y.length ? [x, new Set(y)] : [y, new Set(x)];
  return k.every(w => u.has(w)) && (k.length > 1 || (k[0].length >= 5 && u.size <= 2)) ? 1 : 0;
}
/* Ada uyan tek kişi ya da firma. Birden çok aday varsa seçilmez. isci: kişinin kartı, cari: paranın yazılacağı cari */
export function adaGore(ad, { cariler = [], isciler = [] }) {
  const aday = [...isciler.map(i => ({ isci: i, cari_id: i.cari_id || null, p: adPuani(ad, i.ad) })), ...cariler.map(c => ({ isci: null, cari_id: c.id, p: adPuani(ad, c.ad) }))].filter(x => x.p);
  const en = Math.max(0, ...aday.map(x => x.p)), l = aday.filter(x => x.p === en), cari = new Set(l.map(x => x.cari_id));
  return en && cari.size === 1 ? { isci: l.find(x => x.isci)?.isci || null, cari_id: [...cari][0], nasil: en === 2 ? 'ad' : 'benzer' } : null;
}
export function kimin(iban, { ibanlar = [], isciler = [] }) {
  const k = iban && ibanlar.find(x => x.iban === iban); if (!k) return null;
  const isci = k.isci_id ? isciler.find(i => i.id === k.isci_id) || null : null;
  return { kayit: k, isci, cari_id: k.cari_id || isci?.cari_id || null, odeyen: k.odeyen || null };
}

/* Bir dekont için öneri. durum: 'bizim' (kendi hesabımıza), 'bulundu', 'aday', 'bilinmiyor' */
export function oner(d, { ibanlar = [], cariler = [], isciler = [], hareketler = [], bordro = [], santiyeler = [], odeyenler = [] }) {
  const kim = kimin(d.aliciIban, { ibanlar, isciler }), gon = kimin(d.gonderenIban, { ibanlar, isciler }), o = { durum: 'bilinmiyor', nasil: null, cari_id: null, isci: null, santiye_id: null, fatura_turu: null, odeyen: null, kayitli: null, bordro: null };
  if (kim?.odeyen) return { ...o, durum: 'bizim', nasil: 'iban', odeyen: kim.odeyen };
  const b = kim?.cari_id ? { isci: kim.isci, cari_id: kim.cari_id, nasil: 'iban' } : adaGore(d.alici, { cariler, isciler });
  o.odeyen = gon?.odeyen || (d.gonderen && odeyenOner(d.gonderen, odeyenler)) || (/\bgermba\b/.test(ad_(d.gonderen)) ? 'Germba' : null) || d.gonderen || null;
  if (!b) return o;
  Object.assign(o, { durum: b.nasil === 'iban' || b.nasil === 'ad' ? 'bulundu' : 'aday', nasil: b.nasil, cari_id: b.cari_id, isci: b.isci, fatura_turu: kim?.kayit.fatura_turu || null });
  // Ana taşeronun altındaki cari: satır ana cariye yazılır
  const c = cariler.find(x => x.id === o.cari_id), ana = c?.ust_cari_id || o.cari_id, benim = hareketler.filter(h => h.cari_id === ana && !h.kaynak?.startsWith?.('devir'));
  const gun = (a, x) => Math.abs(Date.parse(a) - Date.parse(x)) / 864e5;
  // Zaten yazılmış mı: aynı cari, aynı tutar, en çok 3 gün fark; aynı dekont ikinci kez gelmiş de olabilir
  if (d.tutar && d.tarih) o.kayitli = benim.filter(h => ['odeme', 'pesin'].includes(h.tur) && kurus(h.tutar) === kurus(d.tutar) && gun(h.tarih, d.tarih) <= 3).sort((x, y) => gun(x.tarih, d.tarih) - gun(y.tarih, d.tarih) || (x.dekont_ozet ? 1 : 0) - (y.dekont_ozet ? 1 : 0))[0] || null;
  const bek = bordro.filter(x => x.durum !== 'odendi' && (o.isci ? x.isci_id === o.isci.id || (x.cari_id === ana && adPuani(x.ad, o.isci.ad) === 2) : x.cari_id === ana && adPuani(x.ad, d.alici) === 2) && kurus(x.asgari_tutar) === kurus(d.tutar)).sort((x, y) => x.ay.localeCompare(y.ay));
  o.bordro = o.kayitli ? null : bek[0] || null;
  const son = [...benim].sort((x, y) => String(y.tarih).localeCompare(String(x.tarih)))[0];
  o.santiye_id = o.kayitli?.santiye_id || o.bordro?.santiye_id || c?.varsayilan_santiye_id || son?.santiye_id || (santiyeler.length === 1 ? santiyeler[0].id : null);
  return o;
}

/* ---------- Arşivdeki dekontlardan IBAN toplama ---------- */
/* metinler: [{ ozet, metin }]. Kayıtlı olmayan her alıcı IBAN'ı bir kez: [{ iban, ad, adet, toplam, son, oneri, secenek }]. Kendi hesaplarımız (gönderen olarak en sık görünen) ayrılır. */
export function ibanTopla(dekontlar, { ibanlar = [], cariler = [], isciler = [], bizimAdlar = [] }) {
  const kayitli = new Set(ibanlar.map(x => x.iban)), m = new Map(), g = new Map();
  const koy = (h, iban, ad, d) => { if (!iban || kayitli.has(iban)) return; const x = h.get(iban) || { iban, adlar: new Map(), adet: 0, toplam: 0, son: '' }; x.adet++; x.toplam += kurus(d.tutar); if (ad) x.adlar.set(ad, (x.adlar.get(ad) || 0) + 1); if ((d.tarih || '') > x.son) x.son = d.tarih; h.set(iban, x); };
  for (const d of dekontlar) { if (!d.gelen) koy(m, d.aliciIban, d.alici, d); koy(g, d.gonderenIban, d.gonderen, d); }
  const ad = x => [...x.adlar].sort((a, b) => b[1] - a[1])[0]?.[0] || '', bizim = a => bizimAdlar.some(b => adPuani(a, b) > 0);
  const kisiler = [...m.values()].filter(x => !bizim(ad(x))).map(x => {
    const o = [...x.adlar.keys()].map(a => adaGore(a, { cariler, isciler })).filter(Boolean).sort((a, b) => (b.nasil === 'ad') - (a.nasil === 'ad'))[0] || null;
    return { iban: x.iban, ad: ad(x), adet: x.adet, toplam: x.toplam, son: x.son, oneri: o };
  }).sort((a, b) => !!b.oneri - !!a.oneri || b.adet - a.adet);
  // Bizim taraf: adı bizden biri olan ya da dekontlarda sık sık gönderen olarak görünen hesap. Son sözü kullanıcı söyler.
  const hesaplar = new Map(); for (const h of [m, g]) for (const x of h.values()) if (bizim(ad(x)) || (h === g && x.adet >= 5)) { const e = hesaplar.get(x.iban); hesaplar.set(x.iban, { iban: x.iban, ad: ad(x) || e?.ad || '', adet: (e?.adet || 0) + x.adet, kesin: bizim(ad(x)) }); }
  return { kisiler, bizim: [...hesaplar.values()].sort((a, b) => b.adet - a.adet) };
}

/* Kayıtlı ödemelere arşivdeki dekontu bağlar. Yalnız tek anlamlı eşleşme: aynı cari, aynı tutar, aynı gün (ya da 3 gün içinde tek aday). Dönüş: [{ hareket, dekont, kesin }] */
export function dekontBagla(dekontlar, veri) {
  const kullanilan = new Set(veri.hareketler.map(h => h.dekont_ozet).filter(Boolean)), bos = veri.hareketler.filter(h => ['odeme', 'pesin'].includes(h.tur) && !h.dekont_ozet && !String(h.id).includes(':')), alinan = new Set(), out = [];
  const anahtar = (c, t) => `${c}|${kurus(t)}`, m = new Map(); for (const h of bos) { const a = anahtar(h.cari_id, h.tutar); if (!m.has(a)) m.set(a, []); m.get(a).push(h); }
  const gun = (a, x) => Math.abs(Date.parse(a) - Date.parse(x)) / 864e5;
  const l = dekontlar.filter(d => d.tutar && d.tarih && !d.gelen && d.ozet && !kullanilan.has(d.ozet)).map(d => {
    const k = kimin(d.aliciIban, veri), b = k ? (k.cari_id ? k : null) : adaGore(d.alici, veri); if (!b?.cari_id) return null;
    const c = veri.cariler.find(x => x.id === b.cari_id); return { d, cari: c?.ust_cari_id || b.cari_id };
  }).filter(Boolean);
  for (const pay of [0, 3]) {
    const kalan = l.filter(x => !kullanilan.has(x.d.ozet)), say = new Map();
    for (const x of kalan) { x.aday = (m.get(anahtar(x.cari, x.d.tutar)) || []).filter(h => !alinan.has(h.id) && gun(h.tarih, x.d.tarih) <= pay); for (const h of x.aday) say.set(h.id, (say.get(h.id) || 0) + 1); }
    for (const x of kalan) if (x.aday.length === 1 && !alinan.has(x.aday[0].id) && (say.get(x.aday[0].id) === 1 || pay === 0)) { alinan.add(x.aday[0].id); kullanilan.add(x.d.ozet); out.push({ hareket: x.aday[0], dekont: x.d, kesin: pay === 0 }); }
  }
  return out;
}

/* Gönderen adına uyan, daha önce yazılmış ödeyen: aynı ad ya da aynı soyad ve biri öbürünün içinde geçen ad ("Örnekali Soyad" ~ "Ali Soyad") */
export function odeyenOner(ad, odeyenler) {
  const tam = odeyenler.find(o => adPuani(o, ad) > 0); if (tam) return tam;
  const x = ad_(ad).split(' '); if (x.length < 2) return null;
  return odeyenler.find(o => { const y = ad_(o).split(' '); return y.length > 1 && y.at(-1) === x.at(-1) && y.slice(0, -1).some(a => a.length > 3 && x.slice(0, -1).some(b => b.endsWith(a) || a.endsWith(b))); }) || null;
}
