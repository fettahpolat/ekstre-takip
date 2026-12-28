/* Cari defteri (016): bir carinin bir şantiyedeki hesabını Excel gibi hücre hücre tutmak için saf fonksiyonlar.
   Ağ, DOM ve tarih/saat okuması yoktur; her şey parametreyle gelir. Tutarlar kuruş (tam sayı) üzerinden toplanır.

   Asıl kayıt tek yerdedir:
     - Ödemeler, yevmiye / maaş / metraj işleri ve kişinin bizim yerimize yaptığı harcamalar → cari_hareketleri
     - Asgari ücret → bordro (ödendi olunca veritabanı tetikleyicisi cariye ödeme yazar)
   Defter bu satırları dört bölümde gösterir; kalan borç hiçbir yerde saklanmaz, her açılışta hesaplanır.

   Excel arşivinden (Mustafa Kemal kalıpçı carileri) çıkarılan düzen:
     EFT sayfası    → Ödemeler       : Sıra, Ödeme yapan, Ödeme alan, Tutar, Tarih, Ödeme tipi, Açıklama
     yömyeler       → Yevmiye ve işler: Yıl, Ay, Yevmiye sayısı, Tutar (günlük ücret), Toplam alacak, Açıklama
     harcama tablosu→ Harcamalar      : kişinin kendi kartıyla yaptığı, kendisine iade edilecek harcamalar ("Alacaklı")
     Asgari tablosu → Asgari ücret    : Ay, Tutar, Ödeme tarihi, Ödeme durumu
     Özet           : Toplam alacak − toplam ödenen = kalan (Excel'deki ABS() yönü gizliyordu; burada yön yazılır). */
import { ARTIRAN, AZALTAN } from './cari.js';

const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => k / 100;
const sade = s => String(s ?? '').toLocaleLowerCase('tr').replace(/[.,:;?!()*"'’]/g, ' ').replace(/\s+/g, ' ').trim();
const asciiye = s => sade(s).replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/â/g, 'a').replace(/î/g, 'i');

export const GERMBA = 'Germba';
export const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const AY_ANAHTAR = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];
export const ODEME_TURLERI = { eft: 'EFT / havale', nakit: 'Nakit', kart: 'Kredi kartı', cek: 'Çek', virman: 'Virman', diger: 'Diğer' };
export const FATURA_TURLERI = { resmi: 'Resmi', gayri_resmi: 'Gayri resmi', slip: 'Slip / fiş' };
export const IS_TURLERI = { Yevmiye: 'Yevmiye', 'Maaş': 'Maaş (aylık)', Metraj: 'Metraj (m², mtül...)', 'Diğer iş': 'Diğer iş / mal' };
export const BORDRO_DURUM = { odendi: 'Ödendi', bekliyor: 'Ödenecek' };
const VARSAYILAN_BIRIM = { Yevmiye: 'gün', 'Maaş': 'ay', Metraj: 'm2', 'Diğer iş': 'adet' };

/* ---------- Hücre metnini değere çevirme ---------- */

/* Türkçe veya İngilizce yazılmış sayı: "27.139,65", "27139.65", "1.500", "3,5", "₺ 2.000". Excel gibi basit formül de olur: "=5000-2250", "31,5*3500". */
export function sayiCoz(metin) {
  if (typeof metin === 'number') return Number.isFinite(metin) ? metin : null;
  let s = String(metin ?? '').trim().replace(/\s|₺|tl$/gi, '').replace(/^tl/i, '');
  if (!s) return null;
  if (s.startsWith('=')) return hesapla(s.slice(1));
  if (/[+*/()]|.-/.test(s) && /^[-+*/().,\d]+$/.test(s)) return hesapla(s);
  return tekSayi(s);
}
function tekSayi(s) {
  if (!/^-?[\d.,]+$/.test(s)) return null;
  const nokta = s.lastIndexOf('.'), virgul = s.lastIndexOf(',');
  if (nokta >= 0 && virgul >= 0) s = nokta > virgul ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (virgul >= 0) s = (s.match(/,/g).length > 1) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (nokta >= 0 && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
/* Güvenli dört işlem (eval yok): sayı, + - * / ve parantez */
function hesapla(ifade) {
  const p = String(ifade).replace(/\s/g, '').match(/\d[\d.,]*|[-+*/()]/g);
  if (!p || p.join('') !== String(ifade).replace(/\s/g, '')) return null;
  let i = 0;
  const ifadeOku = () => { let v = terimOku(); while (p[i] === '+' || p[i] === '-') { const o = p[i++], r = terimOku(); v = o === '+' ? v + r : v - r; } return v; };
  const terimOku = () => { let v = birimOku(); while (p[i] === '*' || p[i] === '/') { const o = p[i++], r = birimOku(); v = o === '*' ? v * r : v / r; } return v; };
  const birimOku = () => {
    const t = p[i++];
    if (t === '-') return -birimOku();
    if (t === '+') return birimOku();
    if (t === '(') { const v = ifadeOku(); if (p[i++] !== ')') throw new Error('parantez'); return v; }
    const n = tekSayi(t ?? ''); if (n === null) throw new Error('sayı'); return n;
  };
  try { const v = ifadeOku(); return i === p.length && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null; } catch { return null; }
}

const gecerliTarih = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
const iki = n => String(n).padStart(2, '0');
/* "14.09.2026", "14/9/26", "2026-09-14", Excel seri numarası (46279), Date nesnesi → "2026-09-14". Boş veya "?" → null. */
export function tarihCoz(metin) {
  if (metin instanceof Date) return Number.isNaN(metin.getTime()) ? undefined : metin.toISOString().slice(0, 10);
  const s = String(metin ?? '').trim();
  if (!s || s === '?') return null;
  let y, m, d, r;
  if ((r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/))) [d, m, y] = [+r[1], +r[2], r[3].length === 2 ? 2000 + +r[3] : +r[3]];
  else if (/^\d{5}$/.test(s)) { const t = new Date(Date.UTC(1899, 11, 30) + Number(s) * 864e5); return t.toISOString().slice(0, 10); }
  else return undefined;
  return gecerliTarih(y, m, d) ? `${y}-${iki(m)}-${iki(d)}` : undefined;
}
/* "2026 ağustos", "Ağustos 2026", "agustos", "2026-08", "08.2026", "8/2026" → "2026-08". Yıl yazılmamışsa varsayilanYil kullanılır. */
export function ayCoz(metin, varsayilanYil) {
  if (metin instanceof Date) return metin.toISOString().slice(0, 7);
  const s = asciiye(metin);
  if (!s) return null;
  let r;
  if ((r = s.match(/^(\d{4})[-/ ](\d{1,2})$/))) return +r[2] >= 1 && +r[2] <= 12 ? `${r[1]}-${iki(+r[2])}` : undefined;
  if ((r = s.match(/^(\d{1,2})[-/ ](\d{4})$/))) return +r[1] >= 1 && +r[1] <= 12 ? `${r[2]}-${iki(+r[1])}` : undefined;
  if ((r = s.match(/^(\d{4})-(\d{2})-\d{2}$/))) return `${r[1]}-${r[2]}`;
  const ay = AY_ANAHTAR.findIndex(a => new RegExp(`(^|[^a-z])${a}([^a-z]|$)`).test(s));
  if (ay < 0) return undefined;
  const yil = (s.match(/\b(20\d{2})\b/) || [])[1] || varsayilanYil;
  return yil ? `${yil}-${iki(ay + 1)}` : undefined;
}
export const ayYazi = ay => (ay && /^\d{4}-\d{2}$/.test(ay) ? `${AYLAR[Number(ay.slice(5)) - 1]} ${ay.slice(0, 4)}` : '');
export const ayinSonGunu = ay => { const [y, m] = ay.split('-').map(Number); return `${ay}-${iki(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; };
export const oncekiAy = ay => { const [y, m] = ay.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${iki(m - 1)}`; };

const ESANLAM = {
  odeme_turu: [[/(^| )(cek|çek)( |$)/, 'cek'], [/nakit|elden/, 'nakit'], [/kredi|kart|slip|kk( |$)|pay|pos/, 'kart'], [/virman|mahsup/, 'virman'], [/eft|havale|fast|mobil|sube|dekont|iban|banka|enpara|en para|ziraat|vakif|garanti|ing|qnb|kuveyt|yapi ?kredi|akbank|is bank|( |^)et( |$)/, 'eft']],
  fatura_turu: [[/gayri|gayr|resmi degil|faturasiz/, 'gayri_resmi'], [/slip|fis/, 'slip'], [/resmi|fatura/, 'resmi']],
  durum: [[/odenmedi|bekl|odenecek|odenmeyen/, 'bekliyor'], [/odendi|odenen|tamam|evet|^ok$/, 'odendi']],
};
/* Seçim hücresi: anahtar, etiket veya eş anlamlı yazılış ("kk", "Mobil şube", "gayri RESMİ") → anahtar */
export function secimCoz(alan, metin, secenek) {
  const s = asciiye(metin);
  if (!s) return null;
  for (const [k, e] of Object.entries(secenek || {})) if (asciiye(k) === s || asciiye(e) === s) return k;
  for (const [re, k] of ESANLAM[alan] || []) if (re.test(s) && (!secenek || k in secenek)) return k;
  return secenek && 'diger' in secenek ? 'diger' : undefined;
}

/* ---------- Bölümler ve sütunlar ---------- */
const S = (ad, etiket, tip, ek = {}) => ({ ad, etiket, tip, ...ek });
export const BOLUMLER = {
  odeme: { ad: 'Ödemeler', aciklama: 'Cariye (veya onun adına başkasına) yapılan her ödeme: avans, maaş, EFT, nakit, kart.',
    sutunlar: [S('tarih', 'Tarih', 'tarih', { zorunlu: true }), S('odeyen', 'Ödeme yapan', 'metin'), S('alan', 'Ödeme alan', 'metin'), S('tutar', 'Tutar', 'para', { zorunlu: true }),
      S('odeme_turu', 'Ödeme şekli', 'secim', { secenek: ODEME_TURLERI }), S('fatura_turu', 'Resmi / gayri', 'secim', { secenek: FATURA_TURLERI }), S('aciklama', 'Açıklama', 'metin', { genis: true })] },
  is: { ad: 'Yevmiye ve işler', aciklama: 'Carinin alacağı: aylık yevmiye (gün × ücret), maaş, metraj veya götürü iş. Tutar = miktar × birim fiyat.',
    sutunlar: [S('donem', 'Ay', 'ay', { zorunlu: true }), S('kategori', 'Tür', 'secim', { secenek: IS_TURLERI }), S('kalem', 'İş / kalem', 'metin'), S('miktar', 'Miktar (gün)', 'sayi'),
      S('birim', 'Birim', 'metin', { dar: true }), S('birim_fiyat', 'Birim fiyat (ücret)', 'para'), S('tutar', 'Toplam alacak', 'para'), S('tarih', 'İşlendiği tarih', 'tarih'), S('aciklama', 'Açıklama', 'metin', { genis: true })] },
  harcama: { ad: 'Harcamalar (iade edilecek)', aciklama: 'Kişinin bizim yerimize kendi parası veya kartıyla yaptığı harcamalar (yakıt, market, sigorta...). Carinin alacağına eklenir.',
    sutunlar: [S('tarih', 'Tarih', 'tarih', { zorunlu: true }), S('alan', 'Nereye / kime', 'metin'), S('tutar', 'Tutar', 'para', { zorunlu: true }),
      S('odeme_turu', 'Ödeme şekli', 'secim', { secenek: ODEME_TURLERI }), S('fatura_turu', 'Belge', 'secim', { secenek: FATURA_TURLERI }), S('aciklama', 'Açıklama', 'metin', { genis: true })] },
  asgari: { ad: 'Asgari ücret', aciklama: 'SGK\'ya bildirilen asgari ücret. "Ödendi" olan asgari carinin ödemelerine kendiliğinden eklenir.',
    sutunlar: [S('ay', 'Ay', 'ay', { zorunlu: true }), S('ad', 'SGK\'lı kişi', 'metin', { zorunlu: true }), S('asgari_tutar', 'Asgari tutar', 'para', { zorunlu: true }), S('sgk_gun', 'SGK gün', 'sayi', { dar: true }),
      S('durum', 'Durum', 'secim', { secenek: BORDRO_DURUM }), S('odeme_tarihi', 'Ödeme tarihi', 'tarih'), S('odeyen', 'Ödeme yapan', 'metin'), S('aciklama', 'Açıklama', 'metin', { genis: true })] },
};
export const BOLUM_SIRA = ['odeme', 'is', 'harcama', 'asgari'];

/* ---------- Alt taşeron (028) ----------
   Ana taşeronun altında çalışan taşeronun ödemesi, ekibinin asgarisi ve metrajı ana taşeronun defterine yazılır;
   satırdaki alt_cari_id işin veya ödemenin kimin için olduğunu söyler (boş = ana taşeronun kendisi).
   Harcamalar sekmesinde sütun yoktur: kişinin bizim yerimize yaptığı harcama kişinin kendisine aittir. */
export const altTaseronlar = (cariler = [], cariId) => cariler.filter(c => cariId && c.ust_cari_id === cariId).sort((a, b) => String(a.ad).localeCompare(String(b.ad), 'tr'));
export function bolumSutunlari(bolum, altlar = []) {
  const l = BOLUMLER[bolum].sutunlar;
  if (!altlar.length || bolum === 'harcama') return l;
  const alt = S('alt_cari_id', 'Alt taşeron', 'secim', { secenek: Object.fromEntries(altlar.map(a => [a.id, a.ad])), bosYazi: 'Kendisi' });
  const i = l.findIndex(x => x.ad === 'aciklama');
  return [...l.slice(0, i), alt, ...l.slice(i)];
}

/* Defterin kimin için olduğuna göre dağılımı: [{ id (null = kendisi), ad, alacak, odenen, kalan, asgariBekleyen, adet }]. Toplamı ozet() ile aynıdır. */
export function altOzet(d, altlar = [], kendisiAd = 'Kendisi') {
  const ad = new Map(altlar.map(a => [a.id, a.ad])), m = new Map();
  const al = id => { const k = ad.has(id) ? id : null; if (!m.has(k)) m.set(k, { id: k, ad: k ? ad.get(k) : kendisiAd, alacak: 0, odenen: 0, asgariBekleyen: 0, adet: 0 }); return m.get(k); };
  for (const h of [...d.is, ...d.harcama]) { const v = al(h.alt_cari_id); v.alacak += kurus(h.tutar); v.adet++; }
  for (const h of d.odeme) { const v = al(h.alt_cari_id); v.odenen += kurus(h.tutar) * (ARTIRAN.has(h.tur) ? 0 : 1); v.adet++; }
  for (const b of d.asgari) if (b.durum !== 'odendi') { const v = al(b.alt_cari_id); v.asgariBekleyen += kurus(b.asgari_tutar); v.adet++; }
  al(null);
  return [...m.values()].sort((a, b) => (a.id === null ? -1 : b.id === null ? 1 : a.ad.localeCompare(b.ad, 'tr')))
    .map(v => ({ ...v, alacak: tl(v.alacak), odenen: tl(v.odenen), kalan: tl(v.alacak - v.odenen), asgariBekleyen: tl(v.asgariBekleyen) }));
}

/* Önceki yılların kalanı (js/donem.js): kayıtlı satır değildir, defterin ilk satırı olarak gösterilir */
export const devirMi = h => h.kaynak === 'devir';

/* Bir cari hareketi defterin hangi bölümünde görünür */
export function bolumu(h) {
  if (h.tur === 'borc' && h.kategori === 'Harcama') return 'harcama';
  if (AZALTAN.has(h.tur)) return 'odeme';
  if (ARTIRAN.has(h.tur)) return 'is';
  return null;
}
const KAYNAK_ADI = { devir: 'Devir', hakedis: 'Hakedişten', bordro: 'Asgari ücretten', yevmiye: 'Puantajdan', cek: 'Çek takibinden', ciro: 'Çek cirosundan', banka: 'Banka hareketinden', tesellum: 'Tesellümden', yd: 'Yapı denetimden', abonelik: 'Aylık ödemelerden', daire: 'Daire satışından', taksit: 'Taksitten', kart: 'Kredi kartından', ekstre: 'Kart faizinden' };
/* Satır elle değiştirilemiyorsa nedeni (kaynağı başka bir sayfa veya tablo) */
export function kilit(h) {
  if (devirMi(h)) return 'Önceki yılların kalanıdır. Satırlarını görmek için dönemi o yıl yapın.';
  if (String(h.id).includes(':')) return `${KAYNAK_ADI[h.kaynak] || 'Karttan'} gelir; kaynağından düzenleyin.`;
  const k = String(h.kaynak || '').split(':')[0];
  if (!k) return null;
  if (k === 'bordro') return 'Asgari ücretten gelir; "Asgari ücret" sekmesinden düzenleyin.';
  return `${KAYNAK_ADI[k] || 'Otomatik kayıt'}; kaynağından düzenleyin.`;
}
export const kaynakAdi = h => KAYNAK_ADI[String(h.id).includes(':') ? h.kaynak : String(h.kaynak || '').split(':')[0]] || null;

const sirala = (a, b) => String(a.tarih || '').localeCompare(String(b.tarih || '')) || String(a.olusturma || '').localeCompare(String(b.olusturma || '')) || String(a.id).localeCompare(String(b.id));
const siralaIs = (a, b) => String(a.donem || a.tarih || '').localeCompare(String(b.donem || b.tarih || '')) || sirala(a, b);

/* Defterin satırları: { odeme: [...], is: [...], harcama: [...], asgari: [...] } */
export function defter({ hareketler = [], bordro = [] }, { cariId, santiyeId }) {
  const uy = x => x.cari_id === cariId && (!santiyeId || x.santiye_id === santiyeId);
  const out = { odeme: [], is: [], harcama: [], asgari: [] };
  for (const h of hareketler.filter(uy)) { const b = bolumu(h); if (b) out[b].push(h); }
  out.odeme.sort(sirala); out.harcama.sort(sirala); out.is.sort(siralaIs);
  out.asgari = bordro.filter(uy).sort((a, b) => String(a.ay).localeCompare(String(b.ay)) || String(a.ad).localeCompare(String(b.ad), 'tr'));
  return out;
}

/* ---------- Elle sıralama ----------
   Sıra, kayıtların kendisine değil ayarlar tablosuna yazılır (cari + şantiye + bölüm başına satır kimlikleri listesi); liste yoksa tarih sırası geçerlidir. */
export const siraAnahtari = ({ cariId, santiyeId, bolum }) => `defter_sira:${cariId}:${santiyeId}:${bolum}`;

/* Satırları idler sırasına dizer. Listede olmayan (yeni) satırlar kendi sırasıyla sona gelir; silinmiş ve tekrar eden kimlikler yok sayılır. */
export function elleSirala(satirlar, idler) {
  const harita = new Map(satirlar.map(s => [s.id, s])), sonuc = [], devir = satirlar.filter(devirMi).map(s => s.id);   // devir hep ilk satırdır
  for (const id of [...devir, ...(idler || []), ...harita.keys()]) if (harita.has(id)) { sonuc.push(harita.get(id)); harita.delete(id); }
  return sonuc;
}

/* id'yi hedefId'nin önüne veya arkasına taşır; sıra değişmiyorsa null */
export function siraTasi(idler, id, hedefId, sonra) {
  const kaynak = idler.indexOf(id);
  if (kaynak < 0 || id === hedefId || !idler.includes(hedefId)) return null;
  const yeni = idler.filter(x => x !== id);
  const konum = yeni.indexOf(hedefId) + (sonra ? 1 : 0);
  if (konum === kaynak) return null;
  yeni.splice(konum, 0, id);
  return yeni;
}

/* Satırın bir hücresinin değeri (görüntü için ham değer) */
export function hucreDeger(bolum, satir, alan) {
  if (bolum === 'is' && alan === 'donem') return satir.donem || (satir.tarih ? String(satir.tarih).slice(0, 7) : null);
  if (devirMi(satir) && (alan === 'kategori' || alan === 'odeyen')) return null;
  if (bolum === 'is' && alan === 'kategori') return satir.kategori && IS_TURLERI[satir.kategori] ? satir.kategori : (String(satir.kaynak || '').startsWith('hakedis:') ? 'Metraj' : String(satir.kaynak || '').startsWith('yevmiye:') ? 'Yevmiye' : 'Diğer iş');
  if (bolum === 'odeme' && alan === 'odeyen') return satir.odeyen || GERMBA;
  return satir[alan] ?? null;
}

/* Hücreye yazılan metni sütunun türüne göre çözer. Döner { deger } veya { hata }. */
export function hucreCoz(sutun, metin, { varsayilanYil } = {}) {
  const bos = metin === null || metin === undefined || String(metin).trim() === '';
  if (bos) return sutun.zorunlu ? { hata: `${sutun.etiket} boş bırakılamaz.` } : { deger: null };
  switch (sutun.tip) {
    case 'para': case 'sayi': {
      const n = sayiCoz(metin);
      if (n === null) return { hata: `${sutun.etiket}: "${metin}" sayı olarak okunamadı.` };
      if (n < 0) return { hata: `${sutun.etiket} eksi olamaz. Kişi bizim yerimize başkasına ödediyse satırı "Harcamalar" sekmesine yazın.` };
      return { deger: sutun.tip === 'para' ? Math.round(n * 100) / 100 : Math.round(n * 1000) / 1000 };
    }
    case 'tarih': {
      const t = tarihCoz(metin);
      if (t === null) return sutun.zorunlu ? { hata: `${sutun.etiket} girilmeli (gün.ay.yıl).` } : { deger: null };
      if (!t) return { hata: `${sutun.etiket}: "${metin}" tarih olarak okunamadı. Örnek: 14.09.2026` };
      return { deger: t };
    }
    case 'ay': {
      const a = ayCoz(metin, varsayilanYil);
      if (!a) return { hata: `${sutun.etiket}: "${metin}" ay olarak okunamadı. Örnek: Ağustos 2026 veya 2026-08` };
      return { deger: a };
    }
    case 'secim': {
      if (sutun.bosYazi && asciiye(metin) === asciiye(sutun.bosYazi)) return { deger: null };
      const k = secimCoz(sutun.ad, metin, sutun.secenek);
      if (!k) return { hata: `${sutun.etiket}: "${metin}" seçeneklerden biri değil (${[...(sutun.bosYazi ? [sutun.bosYazi] : []), ...Object.values(sutun.secenek)].join(', ')}).` };
      return { deger: k };
    }
    default: return { deger: String(metin).trim().slice(0, sutun.ad === 'aciklama' ? 500 : 120) };
  }
}

/* Bir satırın veritabanına yazılacak hâli. eski: mevcut satır (yeni satırda {}), degisen: { alan: deger }.
   Döner { kayit, eksik: [etiket...] }. eksik boş değilse satır henüz kaydedilmez (taslak kalır). */
export function kayitHazirla(bolum, eski, degisen, { santiyeId, cariId, cariAd, bugun }) {
  const yeni = !eski?.id;
  const v = { ...(eski || {}), ...degisen };
  const k = {};
  if (bolum === 'asgari') {
    Object.assign(k, pick(v, ['ay', 'ad', 'asgari_tutar', 'sgk_gun', 'durum', 'odeme_tarihi', 'odeyen', 'aciklama', 'alt_cari_id']));
    k.durum ||= 'bekliyor'; k.odeyen ||= GERMBA;
    if (k.sgk_gun != null) k.sgk_gun = Math.max(0, Math.min(31, Math.round(Number(k.sgk_gun))));
    if (k.durum === 'odendi' && !k.odeme_tarihi) k.odeme_tarihi = bugun;
    if ('durum' in degisen && degisen.durum === 'bekliyor' && !('odeme_tarihi' in degisen)) k.odeme_tarihi = null;
    if (!k.ad && yeni && cariAd) k.ad = cariAd;
    if (yeni) Object.assign(k, { santiye_id: santiyeId, cari_id: cariId });
    const eksik = [!k.ay && 'Ay', !k.ad && 'SGK\'lı kişi', (k.asgari_tutar === null || k.asgari_tutar === undefined) && 'Asgari tutar'].filter(Boolean);
    return { kayit: yeni ? k : farkli(eski, k), eksik };
  }
  if (bolum === 'is') {
    Object.assign(k, pick(v, ['donem', 'kategori', 'kalem', 'miktar', 'birim', 'birim_fiyat', 'tutar', 'tarih', 'aciklama', 'alt_cari_id']));
    if (!k.donem && k.tarih) k.donem = String(k.tarih).slice(0, 7);
    k.kategori = IS_TURLERI[k.kategori] ? k.kategori : 'Yevmiye';
    if (!k.birim) k.birim = VARSAYILAN_BIRIM[k.kategori];
    const carpim = k.miktar !== null && k.miktar !== undefined && k.birim_fiyat !== null && k.birim_fiyat !== undefined;
    if (carpim && !('tutar' in degisen && !('miktar' in degisen) && !('birim_fiyat' in degisen))) k.tutar = tl(Math.round(Number(k.miktar) * kurus(k.birim_fiyat)));
    else if ('tutar' in degisen && carpim && kurus(k.tutar) !== Math.round(Number(k.miktar) * kurus(k.birim_fiyat))) k.birim_fiyat = null;   // toplam elle yazıldı: birim fiyat artık tutmuyor
    if ((k.tutar === null || k.tutar === undefined) && (k.miktar !== null && k.miktar !== undefined)) k.tutar = 0;   // ücreti sonra girilecek
    if (!k.tarih && k.donem) k.tarih = ayinSonGunu(k.donem) > bugun && k.donem <= bugun.slice(0, 7) ? bugun : ayinSonGunu(k.donem);
    if (yeni) Object.assign(k, { santiye_id: santiyeId, cari_id: cariId, tur: 'borc' });
    const eksik = [!k.donem && 'Ay', (k.tutar === null || k.tutar === undefined) && 'Miktar veya toplam'].filter(Boolean);
    return { kayit: yeni ? k : farkli(eski, k), eksik };
  }
  // ödeme ve harcama
  Object.assign(k, pick(v, ['tarih', 'odeyen', 'alan', 'tutar', 'odeme_turu', 'fatura_turu', 'aciklama', ...(bolum === 'odeme' ? ['alt_cari_id'] : [])]));
  if (bolum === 'harcama') { k.kategori = 'Harcama'; if (yeni && !k.odeyen) k.odeyen = cariAd || GERMBA; if (yeni && !k.fatura_turu) k.fatura_turu = 'slip'; }
  else k.odeyen = String(k.odeyen || '').trim() || GERMBA;
  if (k.odeyen) k.odeyen = String(k.odeyen).slice(0, 60);
  if (yeni) Object.assign(k, { santiye_id: santiyeId, cari_id: cariId, tur: bolum === 'harcama' ? 'borc' : 'odeme' });
  const eksik = [!k.tarih && 'Tarih', !(Number(k.tutar) > 0) && 'Tutar'].filter(Boolean);
  return { kayit: yeni ? k : farkli(eski, k), eksik };
}
const pick = (o, alanlar) => Object.fromEntries(alanlar.filter(a => a in o).map(a => [a, o[a] === undefined ? null : o[a]]));
const farkli = (eski, k) => Object.fromEntries(Object.entries(k).filter(([a, v]) => !esit(eski[a], v)));
const esit = (a, b) => (a === null || a === undefined || a === '' ? null : typeof a === 'number' || typeof b === 'number' ? Number(a) : String(a)) === (b === null || b === undefined || b === '' ? null : typeof a === 'number' || typeof b === 'number' ? Number(b) : String(b));

/* ---------- Özet ve uyarılar ---------- */
export const odemeSinifi = h => (String(h.kaynak || '').startsWith('bordro:') ? 'asgari' : FATURA_TURLERI[h.fatura_turu] ? h.fatura_turu : 'belirsiz');

export function ozet(d) {
  const a = { yevmiye: 0, maas: 0, metraj: 0, digerIs: 0, harcama: 0, gun: 0, devir: 0 };
  for (const h of d.is) {
    if (devirMi(h)) { a.devir += kurus(h.tutar); continue; }
    const t = kurus(h.tutar), tur = hucreDeger('is', h, 'kategori');
    if (tur === 'Yevmiye') { a.yevmiye += t; a.gun += Number(h.miktar || 0); } else if (tur === 'Maaş') a.maas += t; else if (tur === 'Metraj') a.metraj += t; else a.digerIs += t;
  }
  for (const h of d.harcama) a.harcama += kurus(h.tutar);
  const o = { asgari: 0, resmi: 0, gayri_resmi: 0, slip: 0, belirsiz: 0, devir: 0 }, odeyen = new Map();
  for (const h of d.odeme) {
    if (devirMi(h)) { o.devir += kurus(h.tutar); continue; }
    const t = kurus(h.tutar) * (ARTIRAN.has(h.tur) ? 0 : 1);   // peşin alım kalanı değiştirmez
    o[odemeSinifi(h)] += t;
    const kim = String(h.odeyen || GERMBA).trim(); odeyen.set(kim, (odeyen.get(kim) || 0) + t);
  }
  const alacak = a.devir + a.yevmiye + a.maas + a.metraj + a.digerIs + a.harcama;
  const odenen = Object.values(o).reduce((x, y) => x + y, 0);
  const asgariBekleyen = d.asgari.filter(b => b.durum !== 'odendi').reduce((t, b) => t + kurus(b.asgari_tutar), 0);
  const kalan = alacak - odenen;
  return {
    alacak: tl(alacak), devir: tl(a.devir), yevmiye: tl(a.yevmiye), maas: tl(a.maas), metraj: tl(a.metraj), digerIs: tl(a.digerIs), harcama: tl(a.harcama), gun: Math.round(a.gun * 100) / 100,
    odenen: tl(odenen), sinif: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, tl(v)])),
    odeyen: [...odeyen].map(([kisi, k]) => ({ kisi, tutar: tl(k) })).sort((x, y) => y.tutar - x.tutar),
    asgariBekleyen: tl(asgariBekleyen), kalan: tl(kalan),
    durum: kalan > 0 ? 'borclu' : kalan < 0 ? 'fazla' : 'kapali',
    durumYazi: kalan > 0 ? `Germba'nın borcu: ${tlYazi(kalan)} ödenecek` : kalan < 0 ? `Fazla ödenmiş (avans): ${tlYazi(-kalan)} carinin borcu` : 'Hesap kapalı (borç yok)',
  };
}
const tlYazi = k => (k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL';

/* Defterdeki dikkat edilecek satırlar: [{ seviye: 'yuksek'|'orta'|'bilgi', bolum, satirId, mesaj }] */
export function uyarilar(d, { bugun, cariAd } = {}) {
  d = Object.fromEntries(Object.entries(d).map(([b, l]) => [b, l.filter(h => !devirMi(h))]));
  const u = [], ekle = (seviye, bolum, satirId, mesaj) => u.push({ seviye, bolum, satirId, mesaj });
  const sor = /(\?|\bsor\b|sorulacak|emin değil)/i;
  for (const b of ['odeme', 'harcama']) {
    const gor = new Map();
    for (const h of d[b]) {
      if (!h.tarih) ekle('orta', b, h.id, 'Tarih girilmemiş.');
      else if (h.tarih < '2000-01-01') ekle('yuksek', b, h.id, `Tarih şüpheli (${h.tarih.split('-').reverse().join('.')}); büyük olasılıkla yanlış yazıldı.`);
      else if (bugun && h.tarih > bugun) ekle('bilgi', b, h.id, 'İleri tarihli kayıt.');
      if (sor.test(h.aciklama || '')) ekle('orta', b, h.id, `Açıklamada soru var: "${String(h.aciklama).slice(0, 60)}"`);
      const a = `${h.tarih}|${kurus(h.tutar)}|${sade(h.alan)}`;
      if (gor.has(a)) ekle('orta', b, h.id, 'Aynı gün, aynı tutar ve alıcıyla ikinci satır: mükerrer olabilir.'); else gor.set(a, h);
    }
  }
  if (cariAd) {
    const cari = sade(cariAd).split(' ')[0];
    const baska = d.odeme.filter(h => h.alan && !sade(h.alan).includes(cari) && !kilit(h));
    if (baska.length) ekle('bilgi', 'odeme', null, `${baska.length} ödeme cariden başka birine yapılmış (Ödeme alan sütunu). Bunlar carinin hesabından düşülüyor; doğru mu kontrol edin.`);
  }
  const ayKalem = new Map();
  for (const h of d.is) {
    const tur = hucreDeger('is', h, 'kategori');
    if (!(Number(h.tutar) > 0)) ekle('yuksek', 'is', h.id, `${ayYazi(hucreDeger('is', h, 'donem')) || 'Tarihsiz'} ${tur.toLocaleLowerCase('tr')}: ücret / birim fiyat girilmemiş, alacak 0 görünüyor.`);
    if (tur === 'Yevmiye' && Number(h.miktar) > 35) ekle('orta', 'is', h.id, `Bir ayda ${String(h.miktar).replace('.', ',')} yevmiye: gün sayısını kontrol edin.`);
    if (tur === 'Yevmiye' && !kilit(h)) {
      const k = `${hucreDeger('is', h, 'donem')}|${sade(h.kalem)}`;
      if (ayKalem.has(k)) ekle('orta', 'is', h.id, 'Aynı ay ve aynı iş için ikinci yevmiye satırı: mükerrer olabilir.'); else ayKalem.set(k, h);
    }
  }
  for (const b of d.asgari) {
    if (b.durum !== 'odendi' && bugun && ayinSonGunu(b.ay) < bugun && gunFark(ayinSonGunu(b.ay), bugun) > 10)
      ekle('yuksek', 'asgari', b.id, `${ayYazi(b.ay)} asgarisi (${tlYazi(kurus(b.asgari_tutar))}) ödenmemiş.`);
  }
  return u;
}
const gunFark = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

/* ---------- Excel'den yapıştırma ----------
   Kopyalanan hücreler sekme (\t) ve satır sonuyla gelir. İlk satır başlıksa ("Tarih", "Ödeme yapan", "Yömye Sayısı"...) sütunlar başlığa göre
   eşleşir; değilse seçili sütundan başlayarak sırayla yerleşir. Döner { satirlar: [{ alan: metin }], eslesme: [alan|null], baslikli }. */
const BASLIK = {
  _ortak: [[/^(sira|sıra)( n[ou])?$|^no$/, null], [/aciklama/, 'aciklama'], [/^(odeme )?tarih/, 'tarih']],
  odeme: [[/odeme yapan|odeyen|gonderen/, 'odeyen'], [/odeme alan|alici|odeme yapilan|^alan$/, 'alan'], [/^tutar|miktar/, 'tutar'], [/odeme (tipi|sekli|bicimi|turu)/, 'odeme_turu'], [/fatura|resmi/, 'fatura_turu']],
  harcama: [[/odeme alan|nereye|alici|satici|^alan$|odeme yapilan/, 'alan'], [/^tutar/, 'tutar'], [/odeme (tipi|sekli|turu)/, 'odeme_turu'], [/fatura|belge|resmi/, 'fatura_turu'], [/odeme yapan|odeme bicimi/, null]],
  is: [[/^yil$/, '_yil'], [/^ay$|donem/, 'donem'], [/yomye sayisi|yevmiye sayisi|gun sayisi|miktar|yomye gun|yevmiye gun|^gun$|metraj/, 'miktar'], [/toplam/, 'tutar'], [/ucret|^tutar$|birim fiyat|yomye ucreti|yevmiye ucreti/, 'birim_fiyat'], [/^brans$|kalem|^is$/, 'kalem'], [/birim$/, 'birim'], [/tur$/, 'kategori'], [/personel/, null]],
  asgari: [[/^ay$/, 'ay'], [/^ad|personel|kisi/, 'ad'], [/^tutar|asgari/, 'asgari_tutar'], [/gun/, 'sgk_gun'], [/durum/, 'durum'], [/odeme tarih/, 'odeme_tarihi'], [/odeme yapan|odeyen/, 'odeyen']],
};
export function yapistirCoz(bolum, metin, baslangicAlan) {
  const satirlar = String(metin ?? '').replace(/\r/g, '').split('\n').map(s => s.split('\t'));
  while (satirlar.length && satirlar.at(-1).every(c => !c.trim())) satirlar.pop();
  const sutunlar = BOLUMLER[bolum].sutunlar.map(s => s.ad);
  const baslikAlan = h => { const s = asciiye(h); if (!s) return undefined; for (const [re, a] of [...BASLIK._ortak, ...(BASLIK[bolum] || [])]) if (re.test(s)) return a; return undefined; };
  const ilk = satirlar[0] || [];
  const tahmin = ilk.map(baslikAlan);
  const baslikli = tahmin.filter(x => x !== undefined).length >= 2 && ilk.every(c => sayiCoz(c) === null || !c.trim());
  let eslesme;
  if (baslikli) eslesme = tahmin.map(x => (x === undefined ? null : x));
  else { const i = Math.max(0, sutunlar.indexOf(baslangicAlan)); eslesme = ilk.map((_, j) => sutunlar[i + j] ?? null); }
  const veri = (baslikli ? satirlar.slice(1) : satirlar).filter(r => r.some(c => c.trim()))
    .filter(r => !r.some(c => /^(toplam|kalan|alacak|toplam (borc|alacak|avans|odenen)|odenmeyen)\b/.test(asciiye(c))))
    .map(r => { const o = {}; r.forEach((c, j) => { const a = eslesme[j]; if (a && c.trim() !== '' && !(a in o)) o[a] = c.trim(); }); return o; })
    .map(o => { if (o._yil && o.donem && !/\d{4}/.test(o.donem)) o.donem = `${o.donem} ${o._yil}`; delete o._yil; return o; })
    .filter(o => Object.keys(o).length);
  return { satirlar: veri, eslesme, baslikli };
}

/* ---------- Şantiyenin aylık yevmiye çizelgesi (Excel'deki "yömyeler" sayfası) ----------
   Seçilen ayda şantiyedeki bütün carilerin yevmiye satırları. Önceki ay çalışıp bu ay satırı olmayanlar "taslak" olarak önerilir
   (gün yazılınca kaydedilir). Döner { satirlar, taslaklar, toplam: { gun, tutar } } */
export function aylikYevmiye(hareketler, cariler, { santiyeId, ay }) {
  const yev = h => h.santiye_id === santiyeId && ARTIRAN.has(h.tur) && hucreDeger('is', h, 'kategori') === 'Yevmiye';
  const cari = id => cariler.find(c => c.id === id);
  const bu = hareketler.filter(h => yev(h) && hucreDeger('is', h, 'donem') === ay)
    .sort((a, b) => String(cari(a.cari_id)?.brans || '').localeCompare(String(cari(b.cari_id)?.brans || ''), 'tr') || String(cari(a.cari_id)?.ad || '').localeCompare(String(cari(b.cari_id)?.ad || ''), 'tr') || String(a.kalem || '').localeCompare(String(b.kalem || ''), 'tr'));
  const varOlan = new Set(bu.map(h => `${h.cari_id}|${sade(h.kalem)}`));
  const once = oncekiAy(ay), gor = new Set();
  const taslaklar = hareketler.filter(h => yev(h) && hucreDeger('is', h, 'donem') === once)
    .filter(h => { const k = `${h.cari_id}|${sade(h.kalem)}`; if (varOlan.has(k) || gor.has(k)) return false; gor.add(k); return cari(h.cari_id); })
    .map(h => ({ cari_id: h.cari_id, kalem: h.kalem || null, birim_fiyat: h.birim_fiyat ?? null, birim: h.birim || 'gün' }));
  const toplam = { gun: Math.round(bu.reduce((t, h) => t + Number(h.miktar || 0), 0) * 100) / 100, tutar: tl(bu.reduce((t, h) => t + kurus(h.tutar), 0)) };
  return { satirlar: bu, taslaklar, toplam };
}

/* ---------- İşlem günlüğünden geri alma ----------
   g: islem_gunlugu satırı. Döner { tur: 'guncelle', tablo, id, alanlar } | { tur: 'ekle', tablo, kayit } | { tur: 'sil', tablo, id } | null */
const YAZILMAZ = new Set(['user_id', 'olusturma', 'id']);
export function geriAl(g) {
  if (!g) return null;
  const temiz = o => Object.fromEntries(Object.entries(o || {}).filter(([a]) => !YAZILMAZ.has(a) && !(g.tablo === 'hakedisler' && a === 'tutar')));
  if (g.islem === 'guncelle') {
    const alanlar = Object.fromEntries((g.alanlar || []).filter(a => !YAZILMAZ.has(a) && !(g.tablo === 'hakedisler' && a === 'tutar')).map(a => [a, g.eski?.[a] ?? null]));
    return Object.keys(alanlar).length ? { tur: 'guncelle', tablo: g.tablo, id: g.kayit_id, alanlar } : null;
  }
  if (g.islem === 'sil') return { tur: 'ekle', tablo: g.tablo, kayit: { id: g.kayit_id, ...temiz(g.eski) } };
  if (g.islem === 'ekle') return { tur: 'sil', tablo: g.tablo, id: g.kayit_id };
  return null;
}
const ALAN_ADI = { tarih: 'Tarih', tutar: 'Tutar', odeyen: 'Ödeme yapan', alan: 'Ödeme alan', odeme_turu: 'Ödeme şekli', fatura_turu: 'Resmi / gayri', aciklama: 'Açıklama', donem: 'Ay', kategori: 'Tür', kalem: 'İş', miktar: 'Miktar', birim: 'Birim', birim_fiyat: 'Birim fiyat',
  ay: 'Ay', ad: 'Kişi', asgari_tutar: 'Asgari', sgk_gun: 'SGK gün', durum: 'Durum', odeme_tarihi: 'Ödeme tarihi', santiye_id: 'Şantiye', cari_id: 'Cari', tur: 'Kayıt türü' };
/* Günlük satırının okunur özeti: "Tutar: 5.000 → 5.500" */
export function gunlukOzet(g) {
  const yaz = v => (v === null || v === undefined || v === '' ? '(boş)' : typeof v === 'number' ? v.toLocaleString('tr-TR') : String(v));
  if (g.islem === 'guncelle') return (g.alanlar || []).filter(a => ALAN_ADI[a]).map(a => `${ALAN_ADI[a]}: ${yaz(g.eski?.[a])} → ${yaz(g.yeni?.[a])}`).join(' · ') || 'Değişiklik';
  const r = g.islem === 'ekle' ? g.yeni : g.eski;
  const tutar = r?.tutar ?? r?.asgari_tutar;
  return [r?.tarih || r?.donem || r?.ay, r?.ad, tutar !== undefined ? `${yaz(Number(tutar))} TL` : null, r?.aciklama].filter(Boolean).join(' · ');
}
