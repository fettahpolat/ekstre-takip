/* Kişi kartı ve puantaj çizelgesi: saf hesaplar (ağ, DOM, saat okuması yok).
   Kişinin tek kartı vardır (isciler). Bize bağlı personelin carisi kendisidir, taşeronun işçisinin carisi taşerondur; kart carinin yerine geçmez, ona bağlanır. */
import { ad_, adPuani } from './dekont-esle.js';
import { bordroKisisi } from './karsilik.js';
import { bizdenMi } from './personel.js';
import { personelPuantaj } from './puantaj.js';

const kurus = v => Math.round(Number(v || 0) * 100), tl = k => k / 100, ayi = t => String(t || '').slice(0, 7), yuvarla = n => Math.round(n * 100) / 100;

/* ---------- Kişi listesi ---------- */
/* Çalışıyor mu: dönem yazılmışsa ona, yoksa kartın aktif işaretine bakılır */
export function calisiyor(isci, donemler, bugun) {
  const l = donemler.filter(d => d.isci_id === isci.id); if (!l.length) return isci.aktif !== false;
  return l.some(d => d.giris <= bugun && (!d.cikis || d.cikis >= bugun));
}
export const sonDonem = (isciId, donemler) => donemler.filter(d => d.isci_id === isciId).sort((a, b) => b.giris.localeCompare(a.giris))[0] || null;
/* Kartta eksik olan ve işi durduran bilgiler */
export function kartEksigi(isci, { kisi_bilgileri = [], is_donemleri = [], ibanlar = [] }) {
  const b = kisi_bilgileri.find(x => x.isci_id === isci.id) || {}, l = [];
  if (!b.tc_no) l.push('TC'); if (!b.telefon) l.push('telefon'); if (!ibanlar.some(x => x.isci_id === isci.id)) l.push('IBAN');
  if (!is_donemleri.some(x => x.isci_id === isci.id)) l.push('işe giriş'); if (isci.sgkli == null) l.push('SGK durumu');
  if (!isci.cari_id) l.push('cari');
  return l;
}
export function kisiListesi(veri, { ay, bugun, santiyeId = '' } = {}) {
  const cari = new Map(veri.cariler.map(c => [c.id, c])), D = veri.is_donemleri || [];
  return veri.isciler.filter(i => !santiyeId || i.santiye_id === santiyeId || veri.puantaj.some(p => p.isci_id === i.id && p.santiye_id === santiyeId)).map(i => {
    const c = cari.get(i.cari_id) || null, p = veri.puantaj.filter(x => x.isci_id === i.id && ayi(x.tarih) === ay), b = veri.bordro.filter(x => x.ay === ay && (x.isci_id ? x.isci_id === i.id : ad_(x.ad) === ad_(i.ad)));
    return { isci: i, cari: c, bizden: bizdenMi(i, c), calisiyor: calisiyor(i, D, bugun), donem: sonDonem(i.id, D), gun: yuvarla(p.reduce((t, x) => t + Number(x.yevmiye || 0), 0)), sgkGun: b.reduce((t, x) => t + Number(x.sgk_gun || 0), 0) || null, bordro: b.length > 0, eksik: kartEksigi(i, veri) };
  }).sort((a, b) => b.calisiyor - a.calisiyor || a.isci.ad.localeCompare(b.isci.ad, 'tr'));
}

/* ---------- Kartı açılmamış kişiler: bordroda ya da personel carisinde adı var, kartı yok ---------- */
export function kartsizlar({ isciler = [], cariler = [], bordro = [] }) {
  const m = new Map(), cari = new Map(cariler.map(c => [c.id, c])), kartli = new Set(isciler.map(i => ad_(i.ad)));
  for (const b of bordro) {
    const a = ad_(b.ad); if (!a || kartli.has(a) || b.isci_id) continue;
    const g = m.get(a) || { ad: b.ad.trim(), cari_id: null, brans: null, santiye_id: null, aylar: new Set(), donemler: new Map(), sonAy: '', sgk: false, bordroIdler: [], cariler: new Set() };
    g.aylar.add(b.ay); g.bordroIdler.push(b.id); if (b.cari_id) g.cariler.add(b.cari_id); if (Number(b.sgk_gun) > 0) g.sgk = true;
    if (b.ay >= g.sonAy) { g.sonAy = b.ay; g.cari_id = b.cari_id || g.cari_id; g.santiye_id = b.santiye_id; g.brans = b.brans || g.brans; }
    if (b.giris) g.donemler.set(b.giris, b.cikis || g.donemler.get(b.giris) || null); m.set(a, g);
  }
  for (const c of cariler) if (c.tur === 'personel' && !kartli.has(ad_(c.ad)) && !isciler.some(i => i.cari_id === c.id)) {
    const a = ad_(c.ad), g = m.get(a); if (g) { g.cari_id = c.id; continue; }
    m.set(a, { ad: c.ad.trim(), cari_id: c.id, brans: c.brans || null, santiye_id: c.varsayilan_santiye_id || null, aylar: new Set(), donemler: new Map(), sonAy: '', sgk: false, bordroIdler: [], cariler: new Set([c.id]) });
  }
  return [...m.values()].map(g => ({ ad: g.ad, cari_id: g.cari_id, cariAd: cari.get(g.cari_id)?.ad || null, bizden: cari.get(g.cari_id)?.tur === 'personel', brans: g.brans, santiye_id: g.santiye_id, ay: g.aylar.size, sonAy: g.sonAy || null, sgkli: g.sgk ? true : null, bordroIdler: g.bordroIdler, cokCari: g.cariler.size > 1,
    donemler: [...g.donemler].map(([giris, cikis]) => ({ giris, cikis })).sort((a, b) => a.giris.localeCompare(b.giris)) })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
}
export const kartSatiri = g => ({ ad: g.ad.slice(0, 120), kategori: g.brans ? g.brans.slice(0, 60) : null, cari_id: g.cari_id, santiye_id: g.santiye_id, sgkli: g.sgkli, aktif: true });

/* ---------- Kişinin ayları: puantaj, SGK, hakediş, ödeme yan yana ---------- */
export function kisiAylari(isci, veri, { bugun } = {}) {
  const c = veri.cariler.find(x => x.id === isci.cari_id) || null, biz = bizdenMi(isci, c), P = veri.puantaj.filter(p => p.isci_id === isci.id), B = veri.bordro.filter(b => bordroKisisi(b, veri.isciler)?.id === isci.id);
  const H = (veri.hareketler || veri.cari_hareketleri).filter(h => !String(h.kaynak || '').startsWith('bordro:') && h.kaynak !== 'devir' && (biz ? c && h.cari_id === c.id : h.alan && adPuani(h.alan, isci.ad) === 2 && h.cari_id === isci.cari_id)), ayH = h => h.donem || ayi(h.tarih);
  const aylar = [...new Set([...P.map(p => ayi(p.tarih)), ...B.map(b => b.ay), ...H.map(ayH)])].filter(Boolean).sort().reverse();
  return { bizden: biz, aylar: aylar.map(ay => {
    const s = [...new Set(P.filter(p => ayi(p.tarih) === ay).map(p => p.santiye_id))], pt = s.map(x => personelPuantaj(veri.puantaj, biz ? isci : { id: isci.id }, x, ay, bugun)), b = B.filter(x => x.ay === ay), h = H.filter(x => ayH(x) === ay), top = f => h.filter(f).reduce((t, x) => t + kurus(x.tutar), 0);
    const yazili = top(x => x.tur === 'borc'), puan = pt.reduce((t, x) => t + x.k, 0), asgari = b.reduce((t, x) => t + kurus(x.asgari_tutar), 0), ode = f => top(x => (x.tur === 'odeme' || x.tur === 'pesin') && f(x));
    return { ay, gun: yuvarla(pt.reduce((t, x) => t + x.gun, 0)), sgkGun: b.reduce((t, x) => t + Number(x.sgk_gun || 0), 0), bordro: b.length > 0, hakedis: tl(yazili || puan), islendi: yazili > 0, asgari: tl(asgari), asgariBekleyen: b.some(x => x.durum !== 'odendi'),
      resmi: tl(ode(x => x.fatura_turu === 'resmi')), gayri: tl(ode(x => x.fatura_turu === 'gayri_resmi')), belirsiz: tl(ode(x => !x.fatura_turu || x.fatura_turu === 'slip')) };
  }) };
}

/* ---------- Aylık puantaj çizelgesi: satır kişi, sütun gün ---------- */
export const gunSayisi = ay => { const [y, m] = ay.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const pazarMi = (ay, g) => new Date(`${ay}-${String(g).padStart(2, '0')}T00:00:00Z`).getUTCDay() === 0;
export function cizelge(veri, { santiyeId, ay, bugun, tumu = false }) {
  const n = gunSayisi(ay), cari = new Map(veri.cariler.map(c => [c.id, c])), P = veri.puantaj.filter(p => p.santiye_id === santiyeId && ayi(p.tarih) === ay), D = veri.is_donemleri || [];
  const icinde = i => { const l = D.filter(d => d.isci_id === i.id); return l.length ? l.some(d => d.giris <= `${ay}-${n}` && (!d.cikis || d.cikis >= `${ay}-01`)) : i.aktif !== false; };
  const kisiler = veri.isciler.filter(i => P.some(p => p.isci_id === i.id) || (icinde(i) && (tumu || !i.santiye_id || i.santiye_id === santiyeId))).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  const satirlar = kisiler.map(i => {
    const l = P.filter(p => p.isci_id === i.id), c = cari.get(i.cari_id) || null, biz = bizdenMi(i, c), h = personelPuantaj(veri.puantaj, biz ? i : { id: i.id }, santiyeId, ay, bugun), b = veri.bordro.filter(x => x.ay === ay && x.santiye_id === santiyeId && bordroKisisi(x, veri.isciler)?.id === i.id);
    return { isci: i, cari: c, bizden: biz, gunler: Object.fromEntries(l.map(p => [Number(p.tarih.slice(8, 10)), p])), gun: h.gun, mesai: yuvarla(l.reduce((t, p) => t + Number(p.fazla_mesai || 0), 0)), tutar: h.k, pazar: h.pazar, sgkGun: b.length ? b.reduce((t, x) => t + Number(x.sgk_gun || 0), 0) : null, ucretsiz: l.some(p => Number(p.yevmiye) > 0 && p.gunluk_ucret == null && i.gunluk_ucret == null) };
  });
  const gunToplam = Array.from({ length: n }, (_, k) => yuvarla(P.filter(p => Number(p.tarih.slice(8, 10)) === k + 1).reduce((t, p) => t + Number(p.yevmiye || 0), 0)));
  return { gunSayisi: n, satirlar, gunToplam, toplam: { gun: yuvarla(satirlar.reduce((t, s) => t + s.gun, 0)), tutar: satirlar.reduce((t, s) => t + s.tutar, 0) } };
}
/* Hücreye yazılan: 1, 0,5, ½, 2, x (tam gün), y (yarım), - ya da 0 (gelmedi). Boş: kayıt silinir. Döner { deger } | { sil } | { hata } */
export function yevmiyeCoz(metin) {
  const m = String(metin ?? '').trim().toLocaleLowerCase('tr').replace(',', '.'); if (!m) return { sil: true };
  const n = { x: 1, '+': 1, '✓': 1, '½': 0.5, y: 0.5, '-': 0 }[m] ?? (/^\d+(\.\d+)?$/.test(m) ? Number(m) : NaN);
  return n >= 0 && n <= 3 ? { deger: n } : { hata: `"${metin}" anlaşılmadı. Tam gün 1, yarım gün 0,5, çift yevmiye 2, gelmedi 0 yazın.` };
}
/* Bir kişinin bir günü için yazılacak iş: { ekle } | { guncelle: { id, alanlar } } | { sil: id } | null */
export function gunYaz(mevcut, isci, { santiyeId, ay, gun, c }) {
  if (c.sil) return mevcut ? { sil: mevcut.id } : null;
  if (mevcut) return Number(mevcut.yevmiye) === c.deger ? null : { guncelle: { id: mevcut.id, alanlar: { yevmiye: c.deger } } };
  return { ekle: { santiye_id: santiyeId, isci_id: isci.id, tarih: `${ay}-${String(gun).padStart(2, '0')}`, yevmiye: c.deger, fazla_mesai: 0, gunluk_ucret: isci.gunluk_ucret ?? null, mesai_ucret: isci.mesai_ucret ?? null } };
}
