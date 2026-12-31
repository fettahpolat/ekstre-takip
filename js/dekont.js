// Dekont metninden alan çıkarma ve para hareketi önerisi. Saf fonksiyonlar: tarayıcıya ve veritabanına bağlı değildir.
// Çıkarılan her şey ÖNERİDİR; kayıt için kullanıcı onayı gerekir. Tam IBAN ve kart numarası saklanmaz, yalnız son 4 hane tutulur.
import * as E from './engine.js';

import { sadelestir } from './belge.js';
export const norm = sadelestir;

const AYLAR = { ocak: 1, subat: 2, mart: 3, nisan: 4, mayis: 5, haziran: 6, temmuz: 7, agustos: 8, eylul: 9, ekim: 10, kasim: 11, aralik: 12 };
const IBAN = /TR\s?\d{2}(?:\s?\d{2,4}){3,7}/gi;   // eksik rakamlı (OCR) IBAN'ı da yakalasın
const IBAN_KISMI = /TR\s?\d{2}(?:\s?\d{2,4}){3,6}/i;

function tarihOku(s = '') {
  const n = E.tarihBul(s); if (n) return n;
  let m = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m && E.tarihBul(`${m[3]}.${m[2]}.${m[1]}`)) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /(\d{1,2})\s+([A-Za-zÇĞİÖŞÜçğıöşü]+)\s+(\d{4})/.exec(s);
  if (m && AYLAR[norm(m[2])]) { const t = `${String(m[1]).padStart(2, '0')}.${String(AYLAR[norm(m[2])]).padStart(2, '0')}.${m[3]}`; return E.tarihBul(t); }
  return null;
}
/* "15.000,00", "15,000.00", "44209.34", "985" → sayı. Sondaki 1-2 hane kuruş, üçlü gruplar binliktir. */
export function tutarSayi(x) {
  const t = String(x ?? '').replace(/[^\d.,]/g, '').replace(/[.,]+$/, ''), m = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(t);
  if (!m || !m[1] || !/^(\d+|\d{1,3}(\.\d{3})+|\d{1,3}(,\d{3})+)$/.test(m[1])) return null;
  const n = Number(m[1].replace(/[.,]/g, '') + '.' + (m[2] || '0')); return n > 0 ? n : null;
}
function tutarOku(s = '') {
  for (const m of s.matchAll(/(?<![\d.,/])\d[\d.,]*[.,]\d+(?![\d/])/g)) { const n = tutarSayi(m[0]); if (n) return n; }
  const k = /(?:TL|TRY|₺)\s*(\d+)|(\d+)\s*(?:TL|TRY|₺)/i.exec(s);   // tam sayı: yalnız para birimi işaretliyse
  return k ? Number(k[1] || k[2]) : null;
}

/* Etiketi satır başında olmayan banka düzenleri. Bulunmayan alan boş kalır, genel kurallar tamamlar. */
function bankaDuzeni(metin, satirlar) {
  const al = re => { const v = re.exec(metin)?.[1]?.replace(/\s+/g, ' ').trim(); return v && isimMi(v) ? v : null; };
  const bas = satirlar.findIndex(x => /B\/A\s+Para Cinsi\s+Tutar$/i.test(x));
  if (bas >= 0 && /enpara/i.test(metin)) {   // tablo: … B TL 31,000.00
    const t = satirlar.slice(bas + 1, bas + 5).map(x => /\bTL\s+-?(\d[\d.,]*)$/.exec(x)?.[1]).find(Boolean);
    return { tutar: tutarSayi(t),
      gonderen: al(/HAVALEY[İI] G[ÖO]NDEREN HESAP [ÜU]NVANI\s*:(.+)/i) || al(/^G[ÖO]NDEREN\s*:(.+?)(?=\s+A[ÇC]IKLAMA\s*:|$)/im) || al(/^M[ÜU][ŞS]TER[İI] [ÜU]NVANI\s*:(.+?)(?=\s+IBAN|$)/im) || al(/\bSayın\s+(.+)/),
      alici: al(/HAVALEY[İI] ALAN M[ÜU][ŞS]TER[İI] [ÜU]NVANI\s*:(.+)/i) || al(/^ALICI [ÜU]NVANI\s*:(.+?)(?=\s+ALICI (?:HESAP|IBAN)|$)/im) || al(/^(.+?)\s+FATURA TAHS[İI]LATI/im),
      aciklama: al(/(?:^|\s)A[ÇC]IKLAMA\s*:(.+?)(?=\s*YETK[İI] T[İI]P[İI]|$)/im) };
  }
  const yk = /G[İI]DEN|GELEN/.test(metin) && /(?:G[İI]DEN|GELEN) (?:FAST|EFT|HAVALE) TUTARI\s*:\s*-?(\d[\d.,]*)/i.exec(metin);
  if (yk) return { tutar: tutarSayi(yk[1]), gonderen: al(/^G[ÖO]NDEREN ADI(?: SOYADI?)?\s*:(.+?)(?=\s*ÖDEMEN[İI]N KAYNAĞI|$)/im), alici: al(/^ALICI ADI(?: SOYADI?)?\s*:(.+)/im), aciklama: al(/^A[ÇC]IKLAMA\s*:(?:ELEKTRON[İI]K FON TRANSFER[İI] \(EFT\) ÜCRET[İI]\s*-\s*(?:FAST\/)?)?(.+)/im) };
  if (/Ticari [UÜ]nvan: Yap[ıi] ve Kredi/i.test(metin) && !/^GELEN/m.test(metin)) return {   // fatura, havale: tutar başka alanlarla aynı satırda
    tutar: tutarSayi(/^(?:ÖDENEN TUTAR|[İI][ŞS]LEM TUTARI)\s*:\s*-?(\d[\d.,]*)/im.exec(metin)?.[1]), gonderen: al(/^(.+?)\s{2,}Ticari [UÜ]nvan: Yap/im),
    alici: al(/^(?:ALACAKLI ADI|KURUM ADI|[İI][ŞS]LETME ADI|ALICI ADI)\s*:(.+)/im) };
  if (/kuveyt t[üu]rk/i.test(satirlar[0] || '')) {
    const alt = re => { const k = satirlar.findIndex(x => re.test(x)); const v = k >= 0 ? satirlar[k + 1] : null; return v && isimMi(v) ? v : null; };
    const sutun = () => { const k = satirlar.findIndex(x => /\s{2,}Müşteri Adı$/.test(x)); const v = k >= 0 ? satirlar[k + 1].split(/\s{2,}/)[1] : null; return v && isimMi(v) ? v.trim() : null; };
    return { gonderen: alt(/^Gönderen Kişi$/) || (/^Gelen/m.test(metin) ? null : sutun()), alici: alt(/^(?:Gönderilen Kişi|Alıcı Kişi|Alıcı)$/) || alt(/^Kurum Adı$/) };
  }
  const g = /\bTUTAR\s*:\s*-?\s*(\d[\d.,]*)\s*TL\b/.exec(metin);   // "SIRA NO : …  TUTAR : - 300.000,00 TL"
  return g ? { tutar: tutarSayi(g[1]), gonderen: /garanti/i.test(metin) ? al(/\sSAYIN\n[^\n]*?:[^\n]*?\s{2,}(.+)/) : null } : {};
}

/* Etiket: değer satırları. Değer aynı satırda (iki nokta, tab veya sütun boşluğuyla) ya da sonraki satırdadır. */
function etiketDegeri(satirlar, etiketler, { atla = /^$/, dolu = () => true, bas = 0, son = satirlar.length, bak = son } = {}) {
  const sirali = [...etiketler].sort((a, b) => b.length - a.length);
  for (let i = bas; i < son; i++) {
    const nl = norm(satirlar[i]);
    for (const e of sirali) {
      const m = new RegExp(`^(?:[^a-z0-9]*)${e}(?![a-z])\\s*[:\\-]?\\s*(.*)$`).exec(nl);
      if (!m) continue;
      const kalan = m[1];
      if (/^(banka|sube|iban|hesap|no\b|numara)/.test(kalan) && !/^hesap adi/.test(kalan)) continue;   // "Gönderen IBAN", "Alıcı Banka" gibi başka alanlar
      const orijinal = satirlar[i].slice(satirlar[i].length - kalan.length);   // norm uzunluk korur (harf değişimleri 1'e 1)
      let v = kalan ? orijinal.replace(/^[\s:\-]+/, '').trim() : '';
      if (!v && i + 1 < bak) v = satirlar[i + 1].trim();
      if (v && !atla.test(v) && dolu(v)) return { deger: v, satir: i };
    }
  }
  return null;
}
const isimMi = v => /[A-Za-zÇĞİÖŞÜçğıöşü]{2}/.test(v) && !IBAN_KISMI.test(v) && !/^\d[\d\s.,*-]*$/.test(v);

/* Başlık satırları: "GÖNDEREN", "ALICI BİLGİLERİ" … Bölüm içinde "Ad Soyad / Unvan" aranır. */
function bolumler(satirlar) {
  const g = /^(gonderen|gonderici|odeyen|borclu|gonderen bilgileri|gonderen hesap)\b/, a = /^(alici|alacakli|lehdar|alici bilgileri|alici hesap)\b/;
  const b = [];
  satirlar.forEach((s, i) => { const n = norm(s).replace(/[^a-z0-9 ]/g, '').trim(); if (n.split(' ').length <= 3 && g.test(n) && !/\b(ad|adi|unvan|iban|banka|hesap no)\b/.test(n.replace(/^(gonderen|gonderici|odeyen|borclu)\s?/, ''))) b.push({ tur: 'g', i }); else if (n.split(' ').length <= 3 && a.test(n) && !/\b(ad|adi|unvan|iban|banka)\b/.test(n.replace(/^(alici|alacakli|lehdar)\s?/, ''))) b.push({ tur: 'a', i }); });
  return b.map((x, n) => ({ ...x, son: b[n + 1]?.i ?? satirlar.length }));
}

export function dekontAyikla(metin = '', kaynak = 'pdf') {
  const satirlar = String(metin).split('\n').map(s => s.trim()).filter(Boolean);
  const uyar = [], o = { kaynak, tutar: null, tarih: null, saat: null, gonderen: null, alici: null, aciklama: null, referans_no: null, nasil: null, ibanlar: [], kartSon4: [], kartBorcuIpucu: false, uyarilar: uyar };
  const hepsi = norm(metin), bl = bolumler(satirlar), dz_ = bankaDuzeni(metin, satirlar);

  // tutar
  const tutarEt = ['islem tutari', 'gonderilen tutar', 'odenen tutar', 'havale tutari', 'eft tutari', 'fast tutari', 'toplam tutar', 'islem bedeli', 'tutar'];
  let t = dz_.tutar || null;
  for (let i = 0; i < satirlar.length && !t; i++) {
    if (/komisyon|masraf|bsmv|vergi|ucret|kesinti/.test(norm(satirlar[i]))) continue;
    const r = etiketDegeri(satirlar, tutarEt, { bas: i, son: i + 1, bak: Math.min(i + 2, satirlar.length) }); const v = r && tutarOku(r.deger);
    if (v) t = v;
  }
  if (t) o.tutar = t;
  else {
    const adaylar = E.tutarBul(metin).filter(x => x > 0);
    if (adaylar.length === 1) { o.tutar = adaylar[0]; uyar.push('Tutar etiketsiz bulundu; kontrol edin.'); }
    else if (adaylar.length > 1) uyar.push('Birden çok tutar var: ' + adaylar.map(x => E.trSayi(String(x)) ?? x).join(' / ') + '. Doğrusunu seçin.');
  }

  // tarih ve saat
  const tr_ = etiketDegeri(satirlar, ['islem tarihi', 'islem zamani', 'gonderim tarihi', 'tarih', 'valor'], { dolu: v => tarihOku(v) });
  if (tr_) { o.tarih = tarihOku(tr_.deger); const s = /(\d{1,2}):(\d{2})/.exec(tr_.deger); if (s) o.saat = s[1].padStart(2, '0') + ':' + s[2]; }
  else { const ilk = satirlar.map(tarihOku).find(Boolean); if (ilk) { o.tarih = ilk; uyar.push('Tarih etiketsiz bulundu; kontrol edin.'); } }
  if (!o.saat) { const s = etiketDegeri(satirlar, ['islem saati', 'saat'], { dolu: v => /\d{1,2}:\d{2}/.test(v) }); const m = s && /(\d{1,2}):(\d{2})/.exec(s.deger); if (m) o.saat = m[1].padStart(2, '0') + ':' + m[2]; }
  if (o.saat && !/^([01]\d|2[0-3]):[0-5]\d$/.test(o.saat)) o.saat = null;

  // gönderen / alıcı: önce etiket, sonra bölüm başlığı altında
  const adEt = ['ad soyad / unvan', 'ad soyad unvan', 'adi soyadi', 'ad soyad', 'unvan', 'adi', 'ad', 'isim'];
  const isimBul = (onEk, tur) => {
    const ek = etiketDegeri(satirlar, onEk.flatMap(p => adEt.map(e => `${p} ${e}`)).concat(onEk.map(p => p + ' adi')), { dolu: isimMi });
    if (ek) return ek.deger;
    const b = bl.find(x => x.tur === tur);
    if (b) { const r = etiketDegeri(satirlar, adEt, { bas: b.i + 1, son: b.son, dolu: isimMi }); if (r) return r.deger; }
    const duz = etiketDegeri(satirlar, onEk, { dolu: isimMi }); return duz ? duz.deger : null;
  };
  o.gonderen = dz_.gonderen || isimBul(['gonderen', 'gonderici', 'odeyen', 'borclu'], 'g');
  o.alici = dz_.alici || isimBul(['alici', 'alacakli', 'lehdar'], 'a');

  const temizAd = v => { const x = String(v || '').replace(/^ki[şs]i\s*:\s*/i, '').trim(); return !x || /^(soyad|bilgi|unvan)/.test(norm(x)) ? null : x; };
  o.gonderen = temizAd(o.gonderen); o.alici = temizAd(o.alici) || temizAd(/^Kurum Adı\s*:(.+)/m.exec(metin)?.[1]);

  // IBAN son 4: yalnız eksiksiz (26 karakter) IBAN'larda güvenilir; OCR bir rakam kaçırmış olabilir
  const gorulen = new Set();
  satirlar.forEach((s, i) => {
    for (const m of s.matchAll(IBAN)) {
      const dz = m[0].replace(/\s/g, '').toUpperCase(); if (dz.length < 20 || gorulen.has(dz + i)) continue; gorulen.add(dz + i);
      const b = bl.find(x => i >= x.i && i < x.son), n = norm(s);
      const taraf = /alici|lehdar|alacakli/.test(n) ? 'alici' : /gonderen|odeyen|borclu/.test(n) ? 'gonderen' : b ? (b.tur === 'a' ? 'alici' : 'gonderen') : null;
      o.ibanlar.push({ son4: dz.length === 26 ? dz.slice(-4) : null, tam: dz.length === 26, taraf });
    }
  });
  for (const m of String(metin).matchAll(/(?:\*{2,}|[Xx]{4,})[\s*Xx-]*(\d{4})\b/g)) o.kartSon4.push(m[1]);
  o.kartSon4 = [...new Set(o.kartSon4)];

  // referans, açıklama, yöntem
  const rf = etiketDegeri(satirlar, ['sorgu numarasi', 'sorgu no', 'referans numarasi', 'referans no', 'islem referansi', 'dekont numarasi', 'dekont no', 'islem numarasi', 'islem no', 'sira no', 'fis no'], { dolu: v => /[A-Za-z0-9]{6,}/.test(v) });
  if (rf) o.referans_no = (/[A-Za-z0-9][A-Za-z0-9\-/.]{5,}/.exec(rf.deger) || [rf.deger])[0];
  const ac = etiketDegeri(satirlar, ['islem aciklamasi', 'gonderim amaci', 'aciklama', 'mesaj']);
  if (dz_.aciklama || ac) o.aciklama = (dz_.aciklama || ac.deger).slice(0, 200);
  o.nasil = /\bfast\b/.test(hepsi) ? 'fast' : /\beft\b/.test(hepsi) ? 'eft' : /\bhavale\b/.test(hepsi) ? 'havale' : null;
  o.kartBorcuIpucu = /kredi karti|kart borc|kart odeme|kk odeme|kk borc/.test((norm(o.aciklama || '') + ' ' + hepsi).replace(/kredi kartinizdan|kredi kart(i|im|imla|iyla)?\s*(ile|yla|la)\b/g, ' '));
  if (kaynak === 'ocr') uyar.push('Resimden okundu (OCR); tutar, tarih ve adları kontrol edin.');
  return o;
}

/* ---- yerleştirme önerisi ---- */
const parcalar = s => norm(s).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(x => x.length >= 2);
export const adEslesir = (isim, kayitli) => {
  if (!isim || !kayitli) return false;
  const p = new Set(parcalar(isim));
  return String(kayitli).split(',').map(s => s.trim()).filter(Boolean).some(k => { const t = parcalar(k); return t.length >= 2 && t.every(x => p.has(x)); });
};
const enCok = l => { const m = new Map(); for (const x of l) m.set(JSON.stringify(x), (m.get(JSON.stringify(x)) || 0) + 1); const [k, n] = [...m].sort((a, b) => b[1] - a[1])[0] || []; return k ? { ...JSON.parse(k), adet: n } : null; };

/* Geçmişte onayladığınız hareketlerden öğrenir: aynı ad (taraf) daha önce nasıl işlendiyse öyle önerilir */
export function gecmisKurallari(hareketler = []) {
  const g = new Map();
  for (const h of hareketler) { const k = norm(h.taraf || ''); if (k.length < 3) continue; if (!g.has(k)) g.set(k, []); g.get(k).push({ kim: h.kim, nasil: h.nasil, kime: h.kime, ne_icin: h.ne_icin, hesap_id: h.hesap_id || null }); }
  return g;
}
const kuralBul = (kurallar, isim) => { if (!isim) return null; const n = norm(isim); const k = [...kurallar.keys()].find(x => n === x || (x.length >= 5 && (n.includes(x) || x.includes(n)))); return k ? enCok(kurallar.get(k)) : null; };

/* ctx: { adlar: {siz, sahip, germba} (virgülle birden çok), hesaplar, hareketler } → para hareketi önerisi */
export function oneriUret(o, ctx = {}) {
  const adlar = ctx.adlar || {}, kartlar = (ctx.hesaplar || []).filter(h => h.tur === 'kart'), kurallar = gecmisKurallari(ctx.hareketler || []);
  const uyar = [...o.uyarilar], on = { tarih: o.tarih, saat: o.saat, tutar: o.tutar, kim: null, nasil: o.nasil, kime: null, ne_icin: null, hesap_id: null, taraf: null, aciklama: o.aciklama, referans_no: o.referans_no };

  const kimlik = isim => ['siz', 'sahip', 'germba'].find(k => adEslesir(isim, adlar[k])) || null;
  const gonderenKim = kimlik(o.gonderen), aliciKim = kimlik(o.alici);
  const gKural = kuralBul(kurallar, o.gonderen), aKural = kuralBul(kurallar, o.alici);
  on.kim = gonderenKim || (gKural && ['sahip', 'germba', 'diger'].includes(gKural.kim) ? gKural.kim : null);

  // kart eşleştirme: alıcı IBAN'ının veya maskeli kart numarasının son 4 hanesi, kartın kayıtlı son 4 hanesiyle
  const aday = [...o.ibanlar.filter(i => i.son4 && i.taraf !== 'gonderen').map(i => i.son4), ...o.kartSon4];
  const kart = kartlar.filter(k => k.son4 && aday.includes(k.son4));
  if (kart.length === 1) { on.kime = 'kart'; on.hesap_id = kart[0].id; }
  else if (kart.length > 1) { on.kime = 'kart'; uyar.push('Son 4 hane birden çok kartla eşleşti; kartı seçin.'); }
  else if (aliciKim === 'siz') on.kime = 'siz';
  else if (aKural) { on.kime = aKural.kime; on.hesap_id = aKural.kime === 'kart' ? aKural.hesap_id : null; }
  else if (o.kartBorcuIpucu) { on.kime = 'kart'; uyar.push('Açıklamada kart borcu geçiyor; hangi kart olduğu bulunamadı, seçin.'); }
  else if (on.kim === 'siz' && o.alici) on.kime = 'satici';

  if (on.kime === 'kart') on.ne_icin = 'kart_borcu';
  else if (/maas/.test(norm(o.aciklama || ''))) on.ne_icin = 'maas';
  else { const k = aKural || gKural; if (k?.ne_icin) on.ne_icin = k.ne_icin; }
  if (!on.nasil) { const k = aKural || gKural; if (k?.nasil) on.nasil = k.nasil; }

  on.taraf = on.kime === 'kart' ? null : (on.kim === 'siz' || !on.kim ? o.alici : o.gonderen) || o.alici || o.gonderen || null;
  if (on.kime === 'siz' && on.kim && on.kim !== 'siz') on.taraf = o.gonderen || null;
  if (on.taraf) on.taraf = on.taraf.slice(0, 120);

  const eksik = ['tarih', 'tutar', 'kim', 'nasil', 'kime', 'ne_icin'].filter(k => !on[k]);
  if (on.kime === 'kart' && !on.hesap_id) eksik.push('hesap_id');
  const sup = on.tutar && on.tarih && on.kim && on.kime ? E.mukerrerKontrol({ ...on, kayit_no: null }, ctx.hareketler || []) : [];
  for (const s of sup) uyar.push((s.sert ? 'Mükerrer: ' : 'Mükerrer olabilir: ') + s.neden);
  return { oneri: on, eksik, uyarilar: uyar, mukerrer: sup.length > 0,
    hazir: eksik.length === 0 && !uyar.length && !sup.length && o.kaynak === 'pdf' };   // yalnız eksiksiz, uyarısız PDF toplu onayda ön seçili gelir
}
