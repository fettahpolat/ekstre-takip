/* Şantiye muhasebesi 1. aşama: ortak gider, virman, taşeron hakediş + yevmiye + asgari, kümülatif proje özeti.
   Saf fonksiyonlar; tutarlar kuruş (tam sayı) üzerinden toplanır. Asıl kayıt cari_hareketleri'dir; hakediş ve asgari bordro
   oraya veritabanı tetikleyicisiyle yansır (kaynak: "hakedis:…", "bordro:…"), yevmiye panelden işlenir (kaynak: "yevmiye:…"). */
import { ARTIRAN, AZALTAN } from './cari.js';
import { satirTutari, personelPuantaj } from './puantaj.js';

const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => k / 100;
const sade = s => String(s || '').toLocaleLowerCase('tr').trim();

export const GIDER_KATEGORILERI = ['Yakıt', 'Yemek', 'Nalbur', 'Ulaşım', 'Kira', 'Elektrik ve su', 'İş güvenliği', 'Kırtasiye', 'Banka gideri', 'Beton', 'Demir', 'Yapı denetim', 'SGK ve vergi', 'Diğer'];
export const FATURA_TURLERI = { resmi: 'Resmi', gayri_resmi: 'Gayri resmi', slip: 'Slip / fiş' };
export const ODEME_TURLERI = { eft: 'EFT / havale', nakit: 'Nakit', kart: 'Kredi kartı', cek: 'Çek', virman: 'Virman', diger: 'Diğer' };
export const BIRIMLER = { m2: 'm²', mtul: 'mtül', m3: 'm³', adet: 'adet', kg: 'kg', ton: 'ton', goturu: 'götürü' };
export const CARI_TURLERI = { taseron: 'Taşeron', tedarikci: 'Tedarikçi', ortak: 'Ortak', personel: 'Personel', kurum: 'Kurum', musteri: 'Müşteri (daire alıcısı)', diger: 'Diğer' };
export const GERMBA = 'Germba';
// Taşeron branşları (öneri listesi; elle başka branş da yazılabilir)
export const BRANSLAR = ['Kalıpçı', 'Demirci', 'Duvarcı', 'Sıvacı', 'Alçıcı', 'Alçıpancı', 'Fayansçı / seramikçi', 'Boyacı', 'Mantolamacı', 'Elektrikçi', 'Su tesisatçısı', 'Klimacı / mekanik', 'Çatıcı', 'İskeleci', 'Hafriyatçı', 'Parkeci', 'Doğramacı (PVC / alüminyum)', 'Mermerci', 'Asansörcü', 'Peyzajcı', 'Kaynakçı', 'Diğer'];

export const germbaMi = odeyen => !odeyen || sade(odeyen) === sade(GERMBA);
const odemeMi = h => h.tur === 'odeme' || h.tur === 'pesin';
const GIDER_TURLERI = new Set(['pesin', 'borc', 'odeme']);
const ayi = t => String(t || '').slice(0, 7);

/* Ortak gider: kategorisi olan, elle girilmiş peşin alım, veresiye (borç) ve ödemeler; hakediş/yevmiye/asgari otomatik satırları hariç. Döner: toplam, kategori/blok/ödeyen/fatura türüne göre dağılım. */
export function ortakGider(hareketler, { santiyeId, yil, ay } = {}) {
  const satirlar = hareketler.filter(h => h.kategori && GIDER_TURLERI.has(h.tur) && (!h.kaynak || String(h.kaynak).startsWith('abonelik:'))
    && (!santiyeId || h.santiye_id === santiyeId) && (!yil || String(h.tarih).startsWith(yil)) && (!ay || ayi(h.tarih) === ay));
  const dagit = anahtar => {
    const m = new Map();
    for (const h of satirlar) { const k = anahtar(h); m.set(k, (m.get(k) || 0) + kurus(h.tutar)); }
    return [...m].map(([ad, k]) => ({ ad, tutar: tl(k) })).sort((a, b) => b.tutar - a.tutar);
  };
  const top = satirlar.reduce((t, h) => t + kurus(h.tutar), 0);
  const resmi = satirlar.filter(h => h.fatura_turu === 'resmi').reduce((t, h) => t + kurus(h.tutar), 0);
  return {
    satirlar, toplam: tl(top), resmi: tl(resmi), resmiDisi: tl(top - resmi),
    kategori: dagit(h => h.kategori), blok: dagit(h => h.blok || 'Genel'), odeyen: dagit(h => h.odeyen || GERMBA),
    faturaTuru: dagit(h => FATURA_TURLERI[h.fatura_turu] || 'Belirtilmemiş'), aylik: dagit(h => ayi(h.tarih)).sort((a, b) => a.ad.localeCompare(b.ad)),
  };
}

/* Virman: Germba yerine bir ortak veya çalışan ödediyse Germba o kişiye borçlanır. Kişi başına toplam ve son tarih. */
export function virmanlar(hareketler, { santiyeId } = {}) {
  const m = new Map();
  for (const h of hareketler) {
    if (!odemeMi(h) || germbaMi(h.odeyen) || (santiyeId && h.santiye_id !== santiyeId)) continue;
    const k = h.odeyen.trim(), v = m.get(k) || { kisi: k, kurus: 0, adet: 0, son: '' };
    v.kurus += kurus(h.tutar); v.adet++; if (String(h.tarih) > v.son) v.son = String(h.tarih);
    m.set(k, v);
  }
  return [...m.values()].map(v => ({ kisi: v.kisi, tutar: tl(v.kurus), adet: v.adet, son: v.son })).sort((a, b) => b.tutar - a.tutar);
}

/* Hakediş satırının tutarı (kuruş): metraj × birim fiyat */
export const hakedisTutari = h => Math.round(Number(h.metraj || 0) * kurus(h.birim_fiyat));

export function dogrulaHakedis(h) {
  const e = [];
  if (!h.santiye_id) e.push('Şantiye seçin.');
  if (!h.cari_id) e.push('Taşeron seçin.');
  if (!h.tarih) e.push('Tarih girin.');
  if (!String(h.kalem || '').trim()) e.push('Kalem (iş) adını yazın.');
  if (!(Number(h.metraj) > 0)) e.push('Metraj sıfırdan büyük olmalı.');
  if (!(Number(h.birim_fiyat) > 0)) e.push('Birim fiyat sıfırdan büyük olmalı.');
  if (h.birim && !BIRIMLER[h.birim]) e.push('Birim geçersiz.');
  return e;
}

/* Yevmiye: taşeron ekibindeki işçilerin (isciler.cari_id) o ayki puantajı. Döner: gün, tutar, işçi sayısı. */
export function yevmiyeOzet(puantaj, isciler, { cariId, santiyeId, ay }) {
  const ekip = new Set(isciler.filter(i => i.cari_id === cariId).map(i => i.id));
  const satir = puantaj.filter(p => ekip.has(p.isci_id) && (!santiyeId || p.santiye_id === santiyeId) && ayi(p.tarih) === ay);
  const gun = satir.reduce((t, p) => t + Number(p.yevmiye || 0), 0);
  return { gun: Math.round(gun * 100) / 100, tutar: tl(satir.reduce((t, p) => t + satirTutari(p), 0)), isci: new Set(satir.map(p => p.isci_id)).size, satir: satir.length };
}
export const yevmiyeKaynak = (santiyeId, cariId, ay) => `yevmiye:${santiyeId}:${cariId}:${ay}`;

/* Puantajı olup cariye işlenmemiş (veya tutarı değişmiş) yevmiyeler, personel ve yevmiyeli taşeron: [{ santiyeId, cariId, ay, tutar, islenen, personel? }] */
export const goturuMu = c => c?.tur === 'taseron' && c.calisma !== 'yevmiye';   // götürü taşeronun ekibi hakedişin içindedir, yevmiyesi ayrıca borç olmaz
export function islenecekYevmiyeler(puantaj, isciler, hareketler, { bugun, cariler = [] } = {}) {
  const cari = new Map(cariler.map(c => [c.id, c])), ekipli = new Map(isciler.filter(i => i.cari_id && !goturuMu(cari.get(i.cari_id))).map(i => [i.id, i.cari_id]));
  const gruplar = new Map();
  for (const p of puantaj) {
    const c = ekipli.get(p.isci_id); if (!c) continue;
    const ay = ayi(p.tarih); if (bugun && ay >= ayi(bugun)) continue;   // içinde bulunulan ay bitmeden işlenmez
    const k = `${p.santiye_id}|${c}|${ay}`;
    gruplar.set(k, (gruplar.get(k) || 0) + satirTutari(p));
  }
  const out = [];
  for (const [k, toplam] of gruplar) {
    const [santiyeId, cariId, ay] = k.split('|');
    const kisi = cari.get(cariId)?.tur === 'personel' && isciler.find(i => i.cari_id === cariId), tutar = kisi ? personelPuantaj(puantaj, kisi, santiyeId, ay, bugun).k : toplam;
    const h = hareketler.find(x => x.kaynak === yevmiyeKaynak(santiyeId, cariId, ay));
    if (tutar > 0 && (!h || kurus(h.tutar) !== tutar)) out.push({ santiyeId, cariId, ay, tutar: tl(tutar), islenen: h ? Number(h.tutar) : null, hareketId: h?.id || null, ...(cari.get(cariId)?.tur === 'personel' ? { personel: true } : {}) });
  }
  return out.sort((a, b) => a.ay.localeCompare(b.ay));
}

/* Taşeron özeti: hakediş + yevmiye + diğer iş/mal − ödemeler (asgari dahil) = kalan */
export function taseronOzet(hareketler, { cariId, santiyeId } = {}) {
  const l = hareketler.filter(h => h.cari_id === cariId && (!santiyeId || h.santiye_id === santiyeId));
  const k = { hakedis: 0, yevmiye: 0, digerBorc: 0, asgari: 0, odeme: 0 };
  for (const h of l) {
    const t = kurus(h.tutar), kay = String(h.kaynak || '');
    if (ARTIRAN.has(h.tur)) { if (kay.startsWith('hakedis:')) k.hakedis += t; else if (kay.startsWith('yevmiye:')) k.yevmiye += t; else k.digerBorc += t; }
    if (AZALTAN.has(h.tur)) { if (kay.startsWith('bordro:')) k.asgari += t; else k.odeme += t; }
  }
  const borc = k.hakedis + k.yevmiye + k.digerBorc, odenen = k.asgari + k.odeme;
  return { hakedis: tl(k.hakedis), yevmiye: tl(k.yevmiye), digerBorc: tl(k.digerBorc), asgari: tl(k.asgari), odeme: tl(k.odeme), borc: tl(borc), odenen: tl(odenen), kalan: tl(borc - odenen) };
}

/* Asgari ücret bordrosu */
export function dogrulaBordro(b) {
  const e = [];
  if (!b.santiye_id) e.push('Şantiye seçin.');
  if (!/^\d{4}-\d{2}$/.test(String(b.ay || ''))) e.push('Ayı YYYY-AA biçiminde girin (örnek 2026-11).');
  if (!String(b.ad || '').trim()) e.push('Kişinin adını yazın.');
  if (!(Number(b.asgari_tutar) >= 0)) e.push('Asgari tutar girin.');
  if (b.sgk_gun != null && (b.sgk_gun < 0 || b.sgk_gun > 31)) e.push('SGK gün sayısı 0 ile 31 arasında olmalı.');
  if (b.giris && b.cikis && b.cikis < b.giris) e.push('Çıkış tarihi girişten önce olamaz.');
  if (b.durum === 'odendi' && !b.odeme_tarihi) e.push('Ödendi ise ödeme tarihini girin.');
  return e;
}
export function bordroOzet(bordro, { santiyeId, ay } = {}) {
  const l = bordro.filter(b => (!santiyeId || b.santiye_id === santiyeId) && (!ay || b.ay === ay));
  const s = (f, k) => l.filter(f).reduce((t, b) => t + kurus(b[k]), 0);
  const gun = l.reduce((t, b) => t + Number(b.sgk_gun || 0), 0), sgk = s(() => true, 'sgk_tutar');
  return { kisi: l.length, asgari: tl(s(() => true, 'asgari_tutar')), odenen: tl(s(b => b.durum === 'odendi', 'asgari_tutar')), bekleyen: tl(s(b => b.durum !== 'odendi', 'asgari_tutar')),
    sgkGun: gun, sgk: tl(sgk), gunlukSgk: gun ? tl(Math.round(sgk / gun)) : null };
}

/* Proje kümülatifi: cari başına iş/mal, ödenen, kalan; resmi ve gayri resmi ödemeler ayrı (gayri resmi resmi raporlara girmez, kümülatife girer). */
export function projeKumulatif(hareketler, cariler, santiyeId) {
  const l = hareketler.filter(h => !santiyeId || h.santiye_id === santiyeId);
  const m = new Map();
  for (const h of l) {
    const v = m.get(h.cari_id) || { cariId: h.cari_id, borc: 0, odeme: 0, gayri: 0, son: '' };
    const t = kurus(h.tutar);
    if (ARTIRAN.has(h.tur)) v.borc += t;
    if (AZALTAN.has(h.tur)) { v.odeme += t; if (h.fatura_turu === 'gayri_resmi') v.gayri += t; }
    if (String(h.tarih) > v.son) v.son = String(h.tarih);
    m.set(h.cari_id, v);
  }
  const ad = id => cariler.find(c => c.id === id)?.ad || '?', tur = id => cariler.find(c => c.id === id)?.tur || null;
  const satir = [...m.values()].map(v => ({ cariId: v.cariId, cari: ad(v.cariId), tur: tur(v.cariId), borc: tl(v.borc), odeme: tl(v.odeme), gayriResmi: tl(v.gayri), kalan: tl(v.borc - v.odeme), son: v.son }))
    .sort((a, b) => b.kalan - a.kalan || b.borc - a.borc);
  const t = satir.reduce((a, s) => ({ borc: a.borc + kurus(s.borc), odeme: a.odeme + kurus(s.odeme), gayri: a.gayri + kurus(s.gayriResmi) }), { borc: 0, odeme: 0, gayri: 0 });
  return { satir, toplam: { borc: tl(t.borc), odeme: tl(t.odeme), gayriResmi: tl(t.gayri), kalan: tl(t.borc - t.odeme) } };
}

/* Cari kartı: bir carinin (isteğe bağlı bir şantiyede) özeti, ödemelerin resmi / gayri resmi dağılımı, aylık asgariler ve hakediş kalemleri.
   hareketler: cari_hareketleri (+ karttan türetilenler), bordro: asgari ücret bordrosu, hakedisler: metrajlı işler. */
export const ODEME_SINIFI = { asgari: 'Asgari ücret', resmi: 'Resmi', gayri_resmi: 'Gayri resmi', slip: 'Slip / fiş', belirsiz: 'Belirtilmemiş' };
export const odemeSinifi = h => (String(h.kaynak || '').startsWith('bordro:') ? 'asgari' : FATURA_TURLERI[h.fatura_turu] ? h.fatura_turu : 'belirsiz');

export function cariKarti({ hareketler = [], bordro = [], hakedisler = [] }, { cariId, santiyeId } = {}) {
  const uyar = x => x.cari_id === cariId && (!santiyeId || x.santiye_id === santiyeId);
  const h = hareketler.filter(uyar);
  const ozet = taseronOzet(h, { cariId });
  const odemeler = h.filter(x => AZALTAN.has(x.tur)).sort((a, b) => String(b.tarih).localeCompare(String(a.tarih)));
  const sinif = Object.fromEntries(Object.keys(ODEME_SINIFI).map(k => [k, 0]));
  for (const o of odemeler) sinif[odemeSinifi(o)] += kurus(o.tutar);

  const ay = new Map();
  for (const b of bordro.filter(uyar)) {
    const v = ay.get(b.ay) || { ay: b.ay, kisi: 0, toplam: 0, odenen: 0, bekleyen: 0, sgkGun: 0, tarihler: new Set(), satirlar: [] };
    const t = kurus(b.asgari_tutar);
    v.kisi++; v.toplam += t; v.sgkGun += Number(b.sgk_gun || 0);
    if (b.durum === 'odendi') { v.odenen += t; if (b.odeme_tarihi) v.tarihler.add(b.odeme_tarihi); } else v.bekleyen += t;
    v.satirlar.push(b); ay.set(b.ay, v);
  }
  const asgariAylik = [...ay.values()].sort((a, b) => b.ay.localeCompare(a.ay)).map(v => ({ ay: v.ay, kisi: v.kisi, toplam: tl(v.toplam), odenen: tl(v.odenen), bekleyen: tl(v.bekleyen), sgkGun: v.sgkGun,
    tarihler: [...v.tarihler].sort(), satirlar: v.satirlar.sort((a, b) => String(a.ad).localeCompare(String(b.ad), 'tr')) }));

  const hk = hakedisler.filter(uyar).sort((a, b) => String(b.tarih).localeCompare(String(a.tarih)));
  const kalem = new Map();
  for (const x of [...hk].reverse()) {   // ilk girilen yazılış kalem adı olur
    const k = `${sade(x.kalem)}|${x.birim || 'm2'}`, v = kalem.get(k) || { kalem: String(x.kalem).trim(), birim: x.birim || 'm2', metraj: 0, tutar: 0, adet: 0 };
    v.metraj += Number(x.metraj || 0); v.tutar += hakedisTutari(x); v.adet++; kalem.set(k, v);
  }
  const hakedisKalem = [...kalem.values()].map(v => ({ ...v, metraj: Math.round(v.metraj * 1000) / 1000, tutar: tl(v.tutar) })).sort((a, b) => b.tutar - a.tutar);

  const santiyeler = [...new Set([...hareketler, ...bordro, ...hakedisler].filter(x => x.cari_id === cariId).map(x => x.santiye_id).filter(Boolean))];
  return { ozet, odemeler, odemeSinif: Object.fromEntries(Object.entries(sinif).map(([k, v]) => [k, tl(v)])), asgariAylik, hakedisler: hk, hakedisKalem, santiyeler, adet: h.length };
}
