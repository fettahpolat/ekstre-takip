/* Hareketler tablosu: bütün şantiyelerin ve yılların cari hareketleri tek tabloda. Saf fonksiyonlar: ağ, DOM, saat okuması yoktur.
   Asıl kayıt cari_hareketleri'dir; karttan türeyen satırlar (js/cari.js turet) da görünür ama kilitlidir. Yeni veritabanı alanı yoktur.
   Hücre okuma ve kilit nedeni js/defter.js ile, toplamlar js/cari.js ile aynı fonksiyondur: aynı tutar her sayfada aynı çıkar. */
import { AZALTAN, FAIZ_CARI, FAIZ_CARI_ADI, toplam as cariToplam } from './cari.js';
import { AYLAR, FATURA_TURLERI, GERMBA, IS_TURLERI, ODEME_TURLERI, hucreCoz, kaynakAdi, kilit as defterKilidi, odemeSinifi } from './defter.js';
import { KORUNAN, kapaliMi } from './ay-kapanis.js';
import { kayitYili } from './donem.js';

const kurus = v => Math.round(Number(v || 0) * 100);
export const ascii = s => String(s ?? '').toLocaleLowerCase('tr').replace(/[.,:;?!()*"'’]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[çğıöşüâî]/g, h => 'cgiosuai'['çğıöşüâî'.indexOf(h)]);

export const TURLER = { borc: 'İş / mal', odeme: 'Ödeme', pesin: 'Peşin alım', satis: 'Satış faturası', tahsilat: 'Tahsilat' };
/* dbAd: cari_hareketleri'ndeki sütun. kapali: listede olmayan değer yazılamaz. g: genişlik (px) */
export const SUTUNLAR = [
  { ad: 'tarih', dbAd: 'tarih', etiket: 'Tarih', tip: 'tarih', g: 98, zorunlu: true },
  { ad: 'santiye', dbAd: 'santiye_id', etiket: 'Şantiye', tip: 'liste', g: 140, zorunlu: true, kapali: true },
  { ad: 'cari', dbAd: 'cari_id', etiket: 'Cari', tip: 'liste', g: 180, zorunlu: true },
  { ad: 'tur', dbAd: 'tur', etiket: 'Tür', tip: 'secim', g: 108, zorunlu: true, secenek: TURLER },
  { ad: 'tutar', dbAd: 'tutar', etiket: 'Tutar (TL)', tip: 'para', g: 124, zorunlu: true },
  { ad: 'odeyen', dbAd: 'odeyen', etiket: 'Ödeyen', tip: 'liste', g: 138, uzunluk: 60 },
  { ad: 'alan', dbAd: 'alan', etiket: 'Ödeme alan', tip: 'liste', g: 150, uzunluk: 120 },
  { ad: 'fatura', dbAd: 'fatura_turu', etiket: 'Resmi / gayri', tip: 'secim', g: 122, secenek: FATURA_TURLERI },
  { ad: 'sekil', dbAd: 'odeme_turu', etiket: 'Ödeme şekli', tip: 'secim', g: 120, secenek: ODEME_TURLERI },
  { ad: 'kategori', dbAd: 'kategori', etiket: 'Kategori', tip: 'liste', g: 118, uzunluk: 60, ipucu: 'Kategori yazılan satır Ortak gider sayfasında da görünür' },
  { ad: 'blok', dbAd: 'blok', etiket: 'Blok', tip: 'liste', g: 76, uzunluk: 40 },
  { ad: 'aciklama', dbAd: 'aciklama', etiket: 'Açıklama', tip: 'metin', g: 300, uzunluk: 500 },
];
export const SUTUN = Object.fromEntries(SUTUNLAR.map(s => [s.ad, s]));
export const TOPLU_ALANLAR = ['fatura', 'sekil', 'odeyen', 'alan', 'blok'];
export const odemeMi = tur => tur === 'odeme' || tur === 'pesin';
export const defterTuru = h => h.kategori === 'Harcama' || (!!h.kategori && h.kategori in IS_TURLERI);   // cari defterinin bölümünü belirleyen kategoriler

/* ---------- Adlar ---------- */
/* Alt taşeronun satırı ana taşeronun carisinde alt_cari_id ile durur (028); burada "Ana › Alt" diye görünür, süzgeçte ana taşeronla birlikte sayılır. */
export function adlar({ santiyeler = [], cariler = [] }) {
  const s = new Map(santiyeler.map(x => [x.id, x.ad])), c = new Map([...cariler.map(x => [x.id, x.ad]), [FAIZ_CARI, FAIZ_CARI_ADI]]);
  const sira = l => [...l].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  const cariSecenek = sira(cariler.map(x => (x.ust_cari_id && c.has(x.ust_cari_id) ? { ad: `${c.get(x.ust_cari_id)} › ${x.ad}`, kisa: x.ad, cari_id: x.ust_cari_id, alt_cari_id: x.id } : { ad: x.ad, kisa: x.ad, cari_id: x.id, alt_cari_id: null })));
  return { santiye: id => s.get(id) || '—', cari: id => c.get(id) || '—', santiyeler: sira(santiyeler.map(x => ({ id: x.id, ad: x.ad }))), cariSecenek,
    cariBul: m => { const a = ascii(m); return cariSecenek.find(x => ascii(x.ad) === a) || cariSecenek.find(x => ascii(x.kisa) === a) || null; },
    santiyeBul: m => santiyeler.find(x => ascii(x.ad) === ascii(m)) || null };
}

/* ---------- Satır ---------- */
/* Kaydın tablodaki hâli. Ödeyen boşsa site her yerde Germba sayar; burada da öyle görünür. Tutar kuruştur. */
export const satirYap = h => ({ id: h.id, h, yil: kayitYili(h), tarih: h.tarih || null, santiye: h.santiye_id, cari: h.cari_id, alt: h.alt_cari_id || null, tur: h.tur, tutar: kurus(h.tutar),
  odeyen: h.odeyen || (odemeMi(h.tur) ? GERMBA : null), alan: h.alan || null, fatura: h.fatura_turu || null, sekil: h.odeme_turu || null, kategori: h.kategori || null, blok: h.blok || null, aciklama: h.aciklama || null,
  kilitli: !!defterKilidi(h), kaynak: kaynakAdi(h) || (defterKilidi(h) ? 'Otomatik' : h.fatura_id ? 'Faturadan' : null), asgari: odemeSinifi(h) === 'asgari' });
export const satirlar = (hareketler, turetilen = []) => new Map([...hareketler, ...turetilen].map(h => [h.id, satirYap(h)]));

const paraYaz = k => (k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const trTarih = s => (s ? s.split('-').reverse().join('.') : '');
export function goster(ad, r, A) {
  const s = SUTUN[ad], v = r[ad];
  if (ad === 'fatura' && r.asgari) return 'Asgari (bordro)';
  if (v === null || v === undefined || v === '') return '';
  if (ad === 'santiye') return A.santiye(v);
  if (ad === 'cari') return A.cari(v) + (r.alt ? ` › ${A.cari(r.alt)}` : '');
  return s.tip === 'para' ? paraYaz(v) : s.tip === 'tarih' ? trTarih(v) : s.secenek ? s.secenek[v] ?? v : String(v);
}
export const duzenMetni = (ad, r, A) => (r[ad] === null || r[ad] === undefined ? '' : SUTUN[ad].tip === 'para' ? String(r[ad] / 100).replace('.', ',') : goster(ad, r, A));

/* ---------- Kilit ---------- */
export const ayKapaliMesaj = (A, santiye, tarih) => `${A.santiye(santiye)}, ${AYLAR[Number(tarih.slice(5, 7)) - 1]} ${tarih.slice(0, 4)} kapatılmış. Kapalı ayda tarih, şantiye, cari, tür ve tutar değişmez; açmak için Ay kapanışı sekmesini kullanın.`;
/* Hücre değiştirilemiyorsa nedeni. ad verilmezse satırın tamamının kilidi. */
export function kilit(r, ad, { A, kapanislar } = {}) {
  const d = defterKilidi(r.h); if (d) return d.replace(/"Asgari ücret" sekmesinden/, 'Asgari ücret bordrosundan');
  if (!ad) return null;
  const db = SUTUN[ad].dbAd;
  if (r.h.fatura_id && (KORUNAN.includes(db) || ad === 'kategori')) return 'Faturadan gelir; Faturalar sayfasından düzenleyin.';
  if (KORUNAN.includes(db) && r.tarih && kapaliMi(kapanislar, r.santiye, r.tarih)) return ayKapaliMesaj(A, r.santiye, r.tarih);
  if ((ad === 'kategori' || ad === 'tur') && defterTuru(r.h)) return `"${IS_TURLERI[r.h.kategori] || r.h.kategori}" satırının türü cari defterinden değişir.`;
  return null;
}
/* Elle girilen ödemede resmi / gayri resmi ya da ödeme şekli boşsa eksiktir. Tahmin edilmez, yalnız sayılır. */
export const eksikMi = r => odemeMi(r.tur) && !r.kilitli && (!r.fatura || !r.sekil);

/* ---------- Hücreye yazılanı okuma ---------- */
/* Döner { deger } (tabloda görünen değer), { yeniCari: ad } veya { hata } */
export function coz(ad, metin, { A, yil, degerler = [] }) {
  const s = SUTUN[ad], m = String(metin ?? '').trim();
  if (!m) return s.zorunlu ? { hata: `${s.etiket} boş bırakılamaz.` } : { deger: null };
  if (ad === 'santiye') { const x = A.santiyeBul(m); return x ? { deger: x.id } : { hata: `"${m}" adında şantiye yok. Şantiyeler: ${A.santiyeler.map(x => x.ad).join(', ')}` }; }
  if (ad === 'cari') { const x = A.cariBul(m); return x ? { deger: x.cari_id, alt: x.alt_cari_id } : { yeniCari: m.slice(0, 120) }; }
  if (s.tip === 'liste' || s.tip === 'metin') {
    const deger = s.tip === 'liste' ? degerler.find(x => ascii(x) === ascii(m)) || m.slice(0, s.uzunluk) : m.slice(0, s.uzunluk);
    return ad === 'kategori' && defterTuru({ kategori: deger }) ? { hata: `"${deger}" cari defterinin kendi türüdür. Bu satırı cari defterinden girin.` } : { deger };
  }
  const kisa = s.tip === 'tarih' && /^\d{1,2}[./-]\d{1,2}$/.test(m) ? `${m.replace(/[/-]/g, '.')}.${yil}` : m;   // "14.09" seçili yıl sayılır
  const r = hucreCoz({ ad: s.dbAd, etiket: s.etiket, tip: s.tip, zorunlu: s.zorunlu, secenek: s.secenek }, kisa);
  if (r.hata) return r;
  if (s.tip === 'para') return r.deger > 0 ? { deger: kurus(r.deger) } : { hata: 'Tutar sıfırdan büyük olmalı.' };
  return { deger: r.deger };
}

/* ---------- Veritabanına yazılacak alanlar ---------- */
export function alanlar(r, ad, deger, alt = null) {
  if (ad === 'cari') return { cari_id: deger, alt_cari_id: alt };
  if (ad === 'odeyen') return { odeyen: deger || GERMBA };
  if (ad !== 'tutar') return { [SUTUN[ad].dbAd]: deger };
  const h = r.h, carpim = h.miktar != null && h.birim_fiyat != null;   // toplam elle değişti: birim fiyat artık tutmuyorsa boşalır (js/defter.js ile aynı kural)
  return { tutar: deger / 100, ...(carpim && Math.round(Number(h.miktar) * kurus(h.birim_fiyat)) !== deger ? { birim_fiyat: null } : {}) };
}
/* d: tablodaki değerler (tutar kuruş). Döner { kayit, eksik: [sütun adı] } */
export function yeniKayit(d) {
  const eksik = SUTUNLAR.filter(s => s.zorunlu && !d[s.ad] && !(s.ad === 'cari' && d.yeniCari)).map(s => s.ad);
  const k = { santiye_id: d.santiye, cari_id: d.cari, tarih: d.tarih, tur: d.tur, tutar: (d.tutar || 0) / 100 };
  if (d.alt) k.alt_cari_id = d.alt;
  for (const ad of ['odeyen', 'alan', 'fatura', 'sekil', 'kategori', 'blok', 'aciklama']) k[SUTUN[ad].dbAd] = d[ad] || null;
  k.odeyen ||= GERMBA;   // sütun veritabanında boş olamaz (011): iş satırında da boşsa Germba yazılır
  return { kayit: k, eksik };
}
/* Aynı dekont iki kez girilmesin: aynı şantiye, cari, gün, tür ve tutar */
export const benzer = (K, k) => [...K.values()].find(r => r.santiye === k.santiye_id && r.cari === k.cari_id && r.tarih === k.tarih && r.tur === k.tur && r.tutar === kurus(k.tutar)) || null;

/* ---------- Süzme, sıralama, toplam ---------- */
export const bosSuzgec = () => ({ ara: '', yil: '', eksik: false, sut: {}, sira: ['tarih', 1] });
export const anahtar = (r, ad) => (ad === 'fatura' && r.asgari ? 'asgari' : r[ad] ?? '');
export function uyar(r, f, { A, haric } = {}) {
  if (f.yil && r.yil !== Number(f.yil)) return false;
  if (f.eksik && !eksikMi(r)) return false;
  for (const [ad, s] of Object.entries(f.sut)) {
    if (ad === haric) continue;
    const v = r[ad];
    if (s.v && !s.v.includes(anahtar(r, ad))) return false;
    if (s.bas && !(v !== null && v >= s.bas)) return false;
    if (s.bit && !(v !== null && v <= s.bit)) return false;
    if (s.m && !ascii(v).includes(ascii(s.m))) return false;
  }
  if (!f.ara) return true;
  const h = r.metin ??= ascii(SUTUNLAR.map(s => goster(s.ad, r, A)).join(' '));   // satır değişince satirYap yenisini kurar
  return ascii(f.ara).split(' ').every(p => h.includes(p));
}
export function sirala(l, [ad, yon], A) {
  const s = SUTUN[ad], bos = v => v === null || v === undefined || v === '', eski = (a, b) => String(a.h.olusturma || '').localeCompare(String(b.h.olusturma || '')) || String(a.id).localeCompare(String(b.id));
  return l.sort((a, b) => {
    const x = a[ad], y = b[ad];
    if (bos(x) !== bos(y)) return bos(x) ? 1 : -1;   // boşlar Excel'deki gibi hep sonda
    const f = bos(x) ? 0 : s.tip === 'para' ? x - y : s.tip === 'tarih' ? (x < y ? -1 : x > y ? 1 : 0) : goster(ad, a, A).localeCompare(goster(ad, b, A), 'tr');
    return f * yon || (ad === 'tarih' ? 0 : String(a.tarih || '').localeCompare(String(b.tarih || ''))) || eski(a, b) * (ad === 'tarih' ? yon : 1);
  });
}
/* Kuruşla. sinif toplamları odenen'e eşittir. */
export function toplam(l) {
  const t = cariToplam(l.map(r => r.h)), s = { resmi: 0, gayri_resmi: 0, slip: 0, asgari: 0, belirsiz: 0 }; let belirsizAdet = 0;
  for (const r of l) if (AZALTAN.has(r.tur)) { const k = odemeSinifi(r.h); s[k] += r.tutar; if (k === 'belirsiz') belirsizAdet++; }
  return { adet: l.length, is: kurus(t.borc), odenen: kurus(t.odeme), kalan: kurus(t.kalan), sinif: s, belirsizAdet };
}
/* Kalan borç ancak bütün yıllarda, yalnız şantiye ve cari süzülünce doğrudur: ödeyen, yıl, resmi gibi süzgeçler işi ya da ödemeyi dışarıda bırakır. */
export const kalanGosterilir = f => !f.ara && !f.yil && !f.eksik && Object.keys(f.sut).every(k => k === 'cari' || k === 'santiye');

export const HAZIR_GORUNUMLER = [['Hepsi', {}], ['Eksikler', { eksik: true }], ['Gayri resmi', { sut: { fatura: { v: ['gayri_resmi'] } } }], ['Ödemeler', { sut: { tur: { v: ['odeme', 'pesin'] } } }]];
export const imza = f => { const g = { ...bosSuzgec(), ...f }; return JSON.stringify([g.ara, g.yil, !!g.eksik, Object.entries(g.sut).sort((a, b) => a[0].localeCompare(b[0])), g.sira]); };
/* Ayarlardan gelen görünüm: bilinmeyen sütun veya bozuk kayıt sayfayı düşürmesin */
export function gorunumOku(deger) {
  if (!Array.isArray(deger)) return [];
  const sutOku = s => Object.fromEntries(Object.entries(s || {}).filter(([k, v]) => SUTUN[k] && v && (v.v === undefined || Array.isArray(v.v))));
  return deger.filter(x => Array.isArray(x) && typeof x[0] === 'string' && x[1] && typeof x[1] === 'object').map(([ad, f]) => [ad, { ara: String(f.ara || ''), yil: String(f.yil || ''), eksik: !!f.eksik, sut: sutOku(f.sut), sira: SUTUN[f.sira?.[0]] ? [f.sira[0], f.sira[1] < 0 ? -1 : 1] : ['tarih', 1] }]);
}

/* ---------- Geri alma ---------- */
const esit = (a, b) => String(a ?? '') === String(b ?? '') || (a !== null && b !== null && a !== '' && b !== '' && Number(a) === Number(b));
/* degisim: [{ id, eski: kayıt | null, yeni: kayıt | null }]. Döner { guncelle: [{ idler, alanlar }], ekle: [kayıt], sil: [id], catisma }.
   catisma: işlemden sonra başka yerde değişmiş ya da silinmiş satır sayısı; varsa geri alınmaz, yeni bilgi ezilmez. */
export function tersi(degisim, simdi) {
  const grup = new Map(), ekle = [], sil = []; let catisma = 0;
  for (const { id, eski, yeni } of degisim) {
    const s = simdi(id);
    if (!yeni) { if (s) catisma++; else { const { user_id, olusturma, ...k } = eski; ekle.push(k); } continue; }
    const fark = eski && Object.keys({ ...eski, ...yeni }).filter(a => !esit(eski[a], yeni[a]));
    if (!s || (fark || SUTUNLAR.map(x => x.dbAd)).some(a => !esit(s[a], yeni[a]))) { catisma++; continue; }
    if (!eski) { sil.push(id); continue; }
    const alan = Object.fromEntries(fark.map(a => [a, eski[a] ?? null])), a = JSON.stringify(alan);
    if (!grup.has(a)) grup.set(a, { idler: [], alanlar: alan }); grup.get(a).idler.push(id);
  }
  return { guncelle: [...grup.values()].filter(g => Object.keys(g.alanlar).length), ekle, sil, catisma };
}

/* ---------- Excel'den yapıştırma ---------- */
const BASLIK = [[/^(sira|s n|no$)/, null], [/aciklama/, 'aciklama'], [/tarih/, 'tarih'], [/santiye|proje/, 'santiye'], [/^cari/, 'cari'], [/odeme yapan|odeyen|gonderen/, 'odeyen'], [/odeme alan|alici|^alan/, 'alan'], [/^tutar/, 'tutar'],
  [/odeme (tipi|sekli|turu|bicimi)/, 'sekil'], [/fatura|resmi/, 'fatura'], [/kategori/, 'kategori'], [/blok/, 'blok'], [/^tur$/, 'tur']];
/* İlk satır başlıksa sütunlar başlığa göre, değilse seçili sütundan başlayarak yerleşir. Döner { basli, satirlar: [{ sütun: metin }] } */
export function yapistirCoz(metin, ad) {
  const l = String(metin ?? '').replace(/\r/g, '').split('\n').map(x => x.split('\t'));
  while (l.length && l.at(-1).every(c => !c.trim())) l.pop();
  if (!l.length) return { basli: false, satirlar: [] };
  const bul = h => { const s = ascii(h); return s ? BASLIK.find(([re]) => re.test(s))?.[1] : undefined; };
  const bas = l[0].map(bul), basli = bas.filter(Boolean).length >= 2 && l[0].every(c => !/^\s*-?[\d.,]+\s*$/.test(c));
  const j0 = SUTUNLAR.findIndex(s => s.ad === ad), es = basli ? bas : l[0].map((_, j) => SUTUNLAR[j0 + j]?.ad);
  return { basli, satirlar: (basli ? l.slice(1) : l).map(h => Object.fromEntries(h.map((m, j) => [es[j], m.trim()]).filter(([k]) => k))) };
}
