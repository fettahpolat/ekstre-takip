/* Toplu kart ve ek hesap durum listesi (kesim, son ödeme, kalan limit, ödenmeyen asgari, açıklama, vizyon)
   ve PDF / Excel / kopyala-yapıştır aktarımı. Saf modül: DOM, ağ ve yerel saat kullanmaz. Tüm toplamlar kuruşla yapılır. */
import { bankaAnahtar, grupBul, etkinLimit, sablonDonemi, donemBilgisi, tahakkukGunu, donemOdemeleri, odemeKaynagi, ayEkle, addDays, diffDays, fromDay, toDay, num, yuvarla } from './engine.js';
import { sadelestir } from './belge.js';
import { sayiCoz } from './defter.js';

const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => k / 100;
const medyan = dizi => {
  if (!dizi.length) return 0;
  const s = [...dizi].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const BANKA_SOZLUK = [
  ['vakifkatilim', 'Vakıf Katılım', 'katilim'],
  ['ziraatkatilim', 'Ziraat Katılım', 'katilim'],
  ['emlakkatilim', 'Emlak Katılım', 'katilim'],
  ['kuveytturk', 'Kuveyt Türk', 'katilim'],
  ['turkiyefinans', 'Türkiye Finans', 'katilim'],
  ['albaraka', 'Albaraka Türk', 'katilim'],
  ['hayatfinans', 'Hayat Finans', 'katilim'],
  ['dunyakatilim', 'Dünya Katılım', 'katilim'],
  ['tombank', 'TOM Bank', 'katilim'],
  ['tom', 'TOM Bank', 'katilim'],
  ['hadi', 'TOM Bank', 'katilim'],
  ['vakiflar', 'VakıfBank', 'kamu'],
  ['vakif', 'VakıfBank', 'kamu'],
  ['ziraat', 'Ziraat Bankası', 'kamu'],
  ['halk', 'Halkbank', 'kamu'],
  ['yapikredi', 'Yapı Kredi', 'ozel'],
  ['yapi', 'Yapı Kredi', 'ozel'],
  ['qnb', 'QNB', 'ozel'],
  ['garanti', 'Garanti BBVA', 'ozel'],
  ['akbank', 'Akbank', 'ozel'],
  ['turkekonomi', 'TEB', 'ozel'],
  ['teb', 'TEB', 'ozel'],
  ['turkiyeis', 'İş Bankası', 'ozel'],
  ['isbank', 'İş Bankası', 'ozel'],
  ['is', 'İş Bankası', 'ozel'],
  ['deniz', 'DenizBank', 'ozel'],
  ['ing', 'ING', 'ozel'],
  ['hsbc', 'HSBC', 'ozel'],
  ['seker', 'Şekerbank', 'ozel'],
  ['odea', 'Odeabank', 'ozel'],
  ['fiba', 'Fibabanka', 'ozel'],
  ['alternatif', 'Alternatif Bank', 'ozel'],
  ['anadolu', 'Anadolubank', 'ozel'],
  ['enpara', 'Enpara', 'ozel'],
];

/* Kısa/uzun banka adını standart ada ve banka türüne (kamu/ozel/katilim) çevirir */
export function bankaTani(ad = '') {
  const ham = String(ad ?? '').trim();
  const k = bankaAnahtar(ham);
  if (!k) return { banka: ham, banka_turu: 'ozel' };
  for (const [anahtar, resmi, tur] of BANKA_SOZLUK) {
    if (k === anahtar || (anahtar.length >= 4 && k.includes(anahtar))) return { banka: resmi, banka_turu: tur };
  }
  return { banka: ham, banka_turu: 'ozel' };
}

/* Kart adı sütunundan hesap türünü (kart / kmh), görünen adı ve varsa son 4 haneyi ayırır */
export function hesapTuruTani(kartAdi = '') {
  const ham = String(kartAdi ?? '').replace(/\s+/g, ' ').trim();
  const s = sadelestir(ham);
  if (/^ek\s*hesap\b|\bkmh\b|\bkredili\s*mevduat/.test(s)) return { tur: 'kmh', ad: 'Ek Hesap', son4: null };
  if (/^\d{4}$/.test(ham)) return { tur: 'kart', ad: 'Kart ' + ham, son4: ham };
  const son = /^(.+?)[\s•-]+(\d{4})$/.exec(ham);
  if (son) return { tur: 'kart', ad: son[1].trim(), son4: son[2] };
  return { tur: 'kart', ad: ham, son4: null };
}

/* "61.500,00 TRY", "0,00 TL", "=61500-31629,59" → sayı (yoksa null) */
export function paraCoz(s) {
  if (s === null || s === undefined) return null;
  if (typeof s === 'number') return Number.isFinite(s) ? tl(kurus(s)) : null;
  const temiz = String(s).replace(/\b(?:TRY|TL)\b/gi, '').replace(/₺/g, '').replace(/[—–]+/g, '').trim();
  if (!temiz) return null;
  const n = sayiCoz(temiz);
  return n === null || !Number.isFinite(n) ? null : tl(kurus(n));
}

/* Para hücresi gibi görünüyor mu? (asgari / açıklama sınırını ayırmak için) */
const paraMetniMi = s => {
  const t = String(s ?? '').trim();
  if (!t || !/\d/.test(t)) return false;
  if (/^(?:[+-]?\s*)?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2}|\.\d{1,2})?\s*(?:TRY|TL|₺)$/i.test(t)) return true;
  if (/^(?:[+-]?\s*)?\d{1,3}(?:\.\d{3})+,\d{2}$/.test(t)) return true;
  if (/^(?:[+-]?\s*)?\d+,\d{2}$/.test(t)) return true;
  return false;
};

/* "1.1.2027", "20.12.2026", "2026-12-28", Excel Date → "YYYY-AA-GG" (geçersizse null) */
export function tarihCozEsnek(s) {
  if (s instanceof Date) return Number.isNaN(s.getTime()) ? null : s.toISOString().slice(0, 10);
  const t = String(s ?? '').trim();
  if (!t || t === '—' || t === '-') return null;
  let y, m, g, r;
  if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) [y, m, g] = [+r[1], +r[2], +r[3]];
  else if ((r = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(t))) [g, m, y] = [+r[1], +r[2], +r[3]];
  else return null;
  if (m < 1 || m > 12 || g < 1 || g > 31) return null;
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(g).padStart(2, '0')}`;
  try { return fromDay(toDay(iso)) === iso ? iso : null; } catch { return null; }
}

/* Yüklenen PDF veya yapıştırılan metin toplu kart durum listesi mi? */
export function durumListesiMi(metin = '') {
  const t = sadelestir(metin);
  if (/kredi kartlari durum listesi|toplu hesap kesimi ve kalan/.test(t)) return true;
  return /toplam limit/.test(t) && /kalan limit/.test(t) && /ekstre kesim|son odeme/.test(t);
}

const BASLIK_DESEN = [
  ['sira', /^sira(\s*no)?$|^no$/],
  ['banka', /^banka$/],
  ['kart', /^kart(\s*adi)?$|^kart\s*\/\s*hesap$/],
  ['toplam_limit', /^toplam\s*limit|^limit$/],
  ['kalan_limit', /^kalan\s*limit/],
  ['kesim', /^(ekstre\s*)?kesim/],
  ['son_odeme', /^son\s*odeme/],
  ['asgari', /^(odenmeyen\s*)?asgari/],
  ['aciklama', /^aciklama$/],
  ['vizyon', /^vizyon/],
  ['guncelleme', /^guncelleme/],
];
const baslikTani = s => {
  const t = sadelestir(s).replace(/[:]+$/g, '').trim();
  if (!t) return null;
  for (const [k, re] of BASLIK_DESEN) if (re.test(t)) return k;
  return null;
};

/* Aynı sayfadaki metin parçalarını (pdf.js transform[4], transform[5]) üstten aşağı satırlara ve hücre parçalarına ayırır. */
function satirParcala(sayfa) {
  const yuk = sayfa.yukseklik || 1000;
  const parcalar = (sayfa.parcalar || [])
    .filter(p => String(p.s ?? '').trim() !== '')
    .map(p => {
      const s = String(p.s).trim(), h = Math.max(2, Math.abs(Number(p.h) || 8));
      const w = Math.max(Number(p.w) || 0, s.length * h * 0.45);
      return { s, x: Number(p.x) || 0, w, h, top: yuk - (Number(p.y) || 0) };
    })
    .sort((a, b) => a.top - b.top || a.x - b.x);

  const satirlar = [];
  for (const p of parcalar) {
    const son = satirlar.at(-1);
    if (son && Math.abs(son.top - p.top) <= Math.max(1.2, Math.max(son.h, p.h) * 0.45)) {
      son.parcalar.push(p);
      son.h = Math.max(son.h, p.h);
    } else satirlar.push({ top: p.top, h: p.h, parcalar: [p] });
  }

  return satirlar.map(st => {
    st.parcalar.sort((a, b) => a.x - b.x);
    const toklar = [];
    for (const p of st.parcalar) {
      const son = toklar.at(-1);
      if (son && p.x - son.xSon <= Math.max(1.5, Math.max(son.h, p.h) * 0.85)) {
        son.s = `${son.s} ${p.s}`.replace(/\s+/g, ' ').trim();
        son.xSon = Math.max(son.xSon, p.x + p.w);
        son.cx = (son.x + son.xSon) / 2;
        son.h = Math.max(son.h, p.h);
      } else toklar.push({ s: p.s, x: p.x, xSon: p.x + p.w, cx: p.x + p.w / 2, top: p.top, h: p.h });
    }
    return { top: st.top, h: st.h, toklar };
  });
}

function sutunlariOgren(baslikSatirlari) {
  const toplama = new Map();
  for (const st of baslikSatirlari) {
    for (const t of st.toklar) {
      const k = baslikTani(t.s);
      if (!k) continue;
      if (!toplama.has(k)) toplama.set(k, { xs: [], cxs: [], h: [] });
      const g = toplama.get(k);
      g.xs.push(t.x); g.cxs.push(t.cx); g.h.push(t.h);
    }
  }
  const harita = new Map();
  for (const [k, g] of toplama) harita.set(k, { anahtar: k, x: medyan(g.xs), cx: medyan(g.cxs), h: medyan(g.h) });
  // Google E-Tablolar PDF'inde "Ödenmeyen Asgari" başlığı bazı bloklarda gizlenmiş veya kesilmiş olabilir
  if (!harita.has('asgari') && harita.has('son_odeme') && harita.has('aciklama')) {
    const so = harita.get('son_odeme'), ac = harita.get('aciklama'), ke = harita.get('kesim');
    const aralik = ke ? Math.abs(so.cx - ke.cx) : 0;
    if (ac.cx - so.cx > 1.7 * (aralik || 40)) {
      harita.set('asgari', { anahtar: 'asgari', x: (so.x + ac.x) / 2, cx: (so.cx + ac.cx) / 2, h: so.h });
    }
  }
  return [...harita.values()].sort((a, b) => a.cx - b.cx);
}

function sutunBul(tok, sutunlar) {
  if (!sutunlar.length) return null;
  const sira = sutunlar.find(c => c.anahtar === 'sira');
  if (sira && tok.cx < sira.x - sira.h * 2) return null;   // sol kenardaki yazdırma tarihi gibi gürültü
  const adlar = sutunlar.map(c => c.anahtar);
  const idx = k => adlar.indexOf(k);
  const asgI = idx('asgari'), acI = idx('aciklama'), vizI = idx('vizyon');
  for (let i = 0; i < sutunlar.length - 1; i++) {
    const a = sutunlar[i], b = sutunlar[i + 1];
    let sinir = (a.cx + b.cx) / 2;
    // Geniş sola dayalı metin sütunlarında başlık ortada kalabilir
    if (i === asgI && i + 1 === acI) {
      sinir = a.cx + (b.cx - a.cx) * 0.42;
      if (tok.cx >= a.cx - a.h * 4 && tok.cx <= b.cx + b.h * 2) {
        if (tok.cx < sinir) return paraMetniMi(tok.s) ? 'asgari' : 'aciklama';
        if (tok.cx <= sinir + (b.cx - a.cx) * 0.25 && paraMetniMi(tok.s)) return 'asgari';
      }
    } else if (i === acI && i + 1 === vizI) {
      sinir = a.cx + (b.cx - a.cx) * 0.42;
    }
    if (tok.cx < sinir) return a.anahtar;
  }
  return sutunlar.at(-1).anahtar;
}

function blokSatirlariniCoz(blokToklar, sutunlar, varsayilanBanka = '', varsayilanSira = null) {
  const byCol = k => blokToklar.filter(t => t.sutun === k).sort((a, b) => a.top - b.top);
  const kartToklar = byCol('kart');
  if (!kartToklar.length) return [];

  // Aynı satırda bölünmüş kart adı parçalarını birleştir
  const kartSatir = [];
  for (const t of kartToklar) {
    const son = kartSatir.at(-1);
    if (son && Math.abs(son.top - t.top) <= Math.max(1.2, Math.max(son.h, t.h) * 0.45)) {
      son.kart = `${son.kart} ${t.s}`.replace(/\s+/g, ' ').trim();
    } else kartSatir.push({ top: t.top, h: t.h, kart: t.s, kesim: null, son_odeme: null, asgari: null, aciklama: [], vizyon: [], guncelleme: null, toplam_limit: null, kalan_limit: null, ortak: false });
  }
  const adimlar = kartSatir.slice(1).map((r, i) => r.top - kartSatir[i].top).filter(d => d > 0);
  const satirAdimi = adimlar.length ? medyan(adimlar) : kartSatir[0].h * 2.1;

  const enYakin = (tok, adaylar, esik = satirAdimi * 0.48) => {
    let en = null, min = Infinity;
    for (const r of adaylar) { const d = Math.abs(tok.top - r.top); if (d < min) { min = d; en = r; } }
    return min <= esik ? en : null;
  };

  for (const k of ['kesim', 'son_odeme', 'asgari', 'aciklama', 'vizyon', 'guncelleme']) {
    for (const tok of byCol(k)) {
      const r = enYakin(tok, kartSatir);
      if (!r) continue;
      if (k === 'aciklama' || k === 'vizyon') r[k].push(tok.s);
      else if (k === 'asgari') { const v = paraCoz(tok.s); if (v !== null) r.asgari = v; }
      else { const d = tarihCozEsnek(tok.s); if (d) r[k] = d; }
    }
  }

  // Satırların türünü belirle (kart mı ek hesap mı)
  for (const r of kartSatir) r.bilgi = hesapTuruTani(r.kart);
  const kmhSatir = kartSatir.filter(r => r.bilgi.tur === 'kmh');
  const krediSatir = kartSatir.filter(r => r.bilgi.tur === 'kart');

  // Limitleri ata: Ek hesap kendi satırındakini alır; kalan tek toplam/kalan limit birden çok kart varsa ortaktır
  for (const alan of ['toplam_limit', 'kalan_limit']) {
    const kalanTok = [];
    for (const tok of byCol(alan)) {
      const deger = paraCoz(tok.s);
      if (deger === null) continue;
      const kmh = kmhSatir.length ? enYakin(tok, kmhSatir, satirAdimi * 0.42) : null;
      if (kmh) kmh[alan] = deger;
      else kalanTok.push({ tok, deger });
    }
    if (!krediSatir.length || !kalanTok.length) continue;
    if (krediSatir.length >= 2 && kalanTok.length === 1) {
      for (const r of krediSatir) { r[alan] = kalanTok[0].deger; r.ortak = true; }
    } else if (krediSatir.length === 1) {
      krediSatir[0][alan] = kalanTok[0].deger;
      krediSatir[0].ortak = false;
    } else {
      for (const x of kalanTok) {
        const r = enYakin(x.tok, krediSatir, satirAdimi * 0.65);
        if (r) { r[alan] = x.deger; r.ortak = false; }
      }
    }
  }

  const bankaMetin = byCol('banka').map(t => t.s).join(' ').trim() || varsayilanBanka;
  const siraMetin = byCol('sira').map(t => t.s).find(s => /^\d+$/.test(s));
  const sira = siraMetin ? Number(siraMetin) : varsayilanSira;
  const b = bankaTani(bankaMetin);

  return kartSatir.map(r => ({
    sira,
    banka: b.banka,
    banka_ham: bankaMetin,
    banka_turu: b.banka_turu,
    tur: r.bilgi.tur,
    ad: r.bilgi.ad,
    kart_ham: r.kart,
    son4: r.bilgi.son4,
    ortak: r.bilgi.tur === 'kart' && !!r.ortak,
    toplam_limit: r.toplam_limit,
    kalan_limit: r.kalan_limit,
    kesim_tarihi: r.kesim,
    son_odeme_tarihi: r.son_odeme,
    asgari: r.asgari,
    aciklama: r.aciklama.join(' ').trim() || null,
    vizyon: r.vizyon.join(' ').trim() || null,
    guncelleme_tarihi: r.guncelleme,
  }));
}

function asgariSonucu(satirlar, belgeToplamAsgari, uyarilar = []) {
  const hesaplananToplamAsgari = tl(satirlar.reduce((t, s) => t + (s.asgari != null ? kurus(s.asgari) : 0), 0));
  const tutuyor = belgeToplamAsgari == null ? null : kurus(belgeToplamAsgari) === kurus(hesaplananToplamAsgari);
  if (tutuyor === false) {
    uyarilar.push(`Belgedeki toplam asgari (${belgeToplamAsgari.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}) ile okunan satırların toplamı (${hesaplananToplamAsgari.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}) uyuşmuyor.`);
  }
  return { satirlar, belgeToplamAsgari, hesaplananToplamAsgari, tutuyor, uyarilar };
}

/* pdfParcalari() çıktısından (koordinatlı PDF sayfaları) toplu durum listesini okur. */
export function durumPdfOku(sayfalar = []) {
  const sayfaSatirlari = sayfalar.map(s => satirParcala(s));
  const baslikSatirlari = [];
  const uyarilar = [];
  let belgeToplamAsgari = null;

  for (const satirlar of sayfaSatirlari) {
    for (const st of satirlar) {
      const eslesen = new Set(st.toklar.map(t => baslikTani(t.s)).filter(Boolean));
      if (eslesen.size >= 4) baslikSatirlari.push(st);
    }
  }
  const sutunlar = sutunlariOgren(baslikSatirlari);
  if (sutunlar.length < 4) {
    uyarilar.push('Tablo başlıkları okunamadı. Dosya metin içeren bir PDF veya Excel olmalı.');
    return asgariSonucu([], null, uyarilar);
  }

  const sonuc = [];
  let sonBanka = '', sonSira = null;
  for (const satirlar of sayfaSatirlari) {
    // Sayfayı başlık satırlarına göre bloklara ayır
    const bloklar = [];
    let aktif = null;
    for (const st of satirlar) {
      const metin = sadelestir(st.toklar.map(t => t.s).join(' '));
      if (/toplam\s*asgari/.test(metin)) {
        const para = st.toklar.map(t => paraCoz(t.s)).find(v => v !== null && v >= 0)
          ?? st.toklar.map(t => { const m = /(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})/.exec(t.s); return m ? paraCoz(m[0]) : null; }).find(v => v !== null && v >= 0);
        if (para !== undefined) belgeToplamAsgari = para;
        if (aktif && aktif.length) { bloklar.push(aktif); aktif = null; }
        break;
      }
      const eslesen = new Set(st.toklar.map(t => baslikTani(t.s)).filter(Boolean));
      if (eslesen.size >= 4) {
        if (aktif && aktif.length) bloklar.push(aktif);
        aktif = [];
        continue;
      }
      if (!aktif) continue;
      for (const tok of st.toklar) {
        const sutun = sutunBul(tok, sutunlar);
        if (sutun) aktif.push({ ...tok, sutun });
      }
    }
    if (aktif && aktif.length) bloklar.push(aktif);

    // Her blokta birden çok banka satırı varsa (tek başlıklı Excel PDF gibi) sira/banka ile alt bloklara böl
    for (const blok of bloklar) {
      const boluculer = blok.filter(t => t.sutun === 'banka' && t.s.trim()).sort((a, b) => a.top - b.top);
      const kartlar = blok.filter(t => t.sutun === 'kart' && t.s.trim()).sort((a, b) => a.top - b.top);
      if (boluculer.length > 1 && kartlar.length > 1) {
        // Sıra/banka satırının hemen altından ya da aynı hizasından sonraki banka başına kadar ayır
        const kesimTop = boluculer.map(b => b.top);
        const altBloklar = kesimTop.map(() => []);
        for (const tok of blok) {
          let i = 0;
          for (let j = 1; j < kesimTop.length; j++) if (tok.top >= kesimTop[j] - tok.h * 0.6) i = j;
          altBloklar[i].push(tok);
        }
        for (const alt of altBloklar) {
          const r = blokSatirlariniCoz(alt, sutunlar, sonBanka, sonSira);
          if (r.length) { sonBanka = r[0].banka; sonSira = r[0].sira; sonuc.push(...r); }
        }
      } else {
        const r = blokSatirlariniCoz(blok, sutunlar, sonBanka, sonSira);
        if (r.length) { sonBanka = r[0].banka; sonSira = r[0].sira; sonuc.push(...r); }
      }
    }
  }
  return asgariSonucu(sonuc, belgeToplamAsgari, uyarilar);
}

/* 2 boyutlu tablo satırlarından (Excel .xlsx veya sekmeyle yapıştırılan TSV) toplu durum listesini okur. */
export function durumTabloCoz(satirlar2D = []) {
  const uyarilar = [];
  let sutun = null, belgeToplamAsgari = null, sonBanka = '', sonSira = null;
  const bloklar = [];
  let aktif = null;

  const blokKapat = () => {
    if (!aktif || !aktif.length) return;
    // Bir blokta 2+ kredi kartı aynı toplam limiti paylaşıyorsa ortak = true
    const kartlar = aktif.filter(r => r.tur === 'kart');
    const acikLimitli = kartlar.filter(r => !r.limitDevraldi && r.toplam_limit != null);
    if (kartlar.length >= 2 && acikLimitli.length === 1) {
      for (const r of kartlar) {
        r.toplam_limit = acikLimitli[0].toplam_limit;
        if (r.kalan_limit == null && acikLimitli[0].kalan_limit != null) r.kalan_limit = acikLimitli[0].kalan_limit;
        r.ortak = true;
      }
    }
    bloklar.push(...aktif.map(({ limitDevraldi, ...x }) => x));
    aktif = null;
  };

  for (const hamSatir of satirlar2D) {
    const hucre = (hamSatir || []).map(x => x == null ? '' : (x instanceof Date ? x : String(x).trim()));
    const metinler = hucre.map(x => x instanceof Date ? x.toISOString().slice(0, 10) : x);
    if (metinler.every(s => !s)) continue;
    const tum = sadelestir(metinler.join(' '));
    if (/toplam\s*asgari/.test(tum)) {
      const para = hucre.map(x => (x instanceof Date ? null : paraCoz(x))).find(v => v !== null && v >= 0)
        ?? metinler.map(s => { const m = /(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})/.exec(s); return m ? paraCoz(m[0]) : null; }).find(v => v !== null && v >= 0);
      if (para !== undefined) belgeToplamAsgari = para;
      blokKapat();
      continue;
    }
    const eslesen = new Map();
    metinler.forEach((m, i) => { const k = baslikTani(m); if (k && !eslesen.has(k)) eslesen.set(k, i); });
    if (eslesen.size >= 4) { sutun = eslesen; blokKapat(); continue; }
    if (!sutun) continue;

    const al = k => (sutun.has(k) ? hucre[sutun.get(k)] : '');
    const kartHam = String(al('kart') || '').trim();
    if (!kartHam) continue;
    const bankaHam = String(al('banka') || '').trim();
    const siraHam = String(al('sira') || '').trim();
    const yeniBlok = !aktif || (bankaHam && bankaAnahtar(bankaHam) !== bankaAnahtar(sonBanka)) || (siraHam && /^\d+$/.test(siraHam) && Number(siraHam) !== sonSira);
    if (yeniBlok) { blokKapat(); aktif = []; }
    if (bankaHam) sonBanka = bankaHam;
    if (siraHam && /^\d+$/.test(siraHam)) sonSira = Number(siraHam);
    const b = bankaTani(sonBanka), bilgi = hesapTuruTani(kartHam);
    const topLim = paraCoz(al('toplam_limit')), kalLim = paraCoz(al('kalan_limit'));
    const oncekiKart = bilgi.tur === 'kart' ? aktif.filter(r => r.tur === 'kart').at(-1) : null;
    const devral = bilgi.tur === 'kart' && topLim === null && oncekiKart && oncekiKart.toplam_limit != null;
    aktif.push({
      sira: sonSira,
      banka: b.banka,
      banka_ham: sonBanka,
      banka_turu: b.banka_turu,
      tur: bilgi.tur,
      ad: bilgi.ad,
      kart_ham: kartHam,
      son4: bilgi.son4,
      ortak: false,
      toplam_limit: devral ? oncekiKart.toplam_limit : topLim,
      kalan_limit: devral && kalLim === null ? oncekiKart.kalan_limit : kalLim,
      limitDevraldi: devral,
      kesim_tarihi: tarihCozEsnek(al('kesim')),
      son_odeme_tarihi: tarihCozEsnek(al('son_odeme')),
      asgari: paraCoz(al('asgari')),
      aciklama: String(al('aciklama') || '').trim() || null,
      vizyon: String(al('vizyon') || '').trim() || null,
      guncelleme_tarihi: tarihCozEsnek(al('guncelleme')),
    });
  }
  blokKapat();
  return asgariSonucu(bloklar, belgeToplamAsgari, uyarilar);
}

/* Okunan satırları mevcut hesap ve ortak limit gruplarıyla eşleştirir (idempotent aktarım planı). */
export function durumAktarPlani(okunan, veri = {}, { varsayilanSegment = 'bireysel', bugun = '' } = {}) {
  const hesaplar = veri.hesaplar || [], gruplar = veri.limit_gruplari || [];
  const satirlar = okunan?.satirlar || [], uyarilar = [...(okunan?.uyarilar || [])];
  const bankaKartSayi = new Map(), ortakBankalar = new Set();
  for (const s of satirlar) {
    if (s.tur !== 'kart') continue;
    const bk = bankaAnahtar(s.banka);
    bankaKartSayi.set(bk, (bankaKartSayi.get(bk) || 0) + 1);
    if (s.ortak) ortakBankalar.add(bk);
  }
  const kullanilanMevcut = new Set(), kalemler = [];
  const eslestir = s => {
    const bk = bankaAnahtar(s.banka);
    const aday = hesaplar.filter(h => !kullanilanMevcut.has(h.id) && bankaAnahtar(h.banka) === bk && h.tur === s.tur);
    if (!aday.length) return null;
    if (s.son4) { const m = aday.find(h => h.son4 === s.son4); if (m) return m; }
    if (s.tur === 'kmh') {
      const m = aday.find(h => sadelestir(h.ad) === sadelestir(s.ad));
      return m || (aday.length === 1 ? aday[0] : null);
    }
    const m = aday.find(h => sadelestir(h.ad) === sadelestir(s.ad));
    if (m) return m;
    if (s.son4 == null) {
      const m2 = aday.find(h => h.son4 && sadelestir(s.ad).endsWith(h.son4));
      if (m2) return m2;
    }
    return null;
  };
  const yeniGrupBanka = new Set();
  for (const s of satirlar) {
    const bk = bankaAnahtar(s.banka);
    const mevcut = eslestir(s);
    if (mevcut) kullanilanMevcut.add(mevcut.id);
    const ortak = s.tur === 'kart' && (ortakBankalar.has(bk) || (bankaKartSayi.get(bk) || 0) >= 2 && !!s.ortak);
    const mevcutGrupId = ortak ? (mevcut?.grup_id || grupBul(s.banka, gruplar)) : null;
    if (ortak && !mevcutGrupId) yeniGrupBanka.add(bk);
    const fark = s.kesim_tarihi && s.son_odeme_tarihi ? Math.round(diffDays(s.kesim_tarihi, s.son_odeme_tarihi)) : null;
    const guncelleme = s.guncelleme_tarihi || bugun || null;
    const acilisKullanilan = s.tur === 'kmh' && s.toplam_limit != null && s.kalan_limit != null
      ? Math.max(0, tl(kurus(s.toplam_limit) - kurus(s.kalan_limit)))
      : 0;
    const kmhHareketVar = mevcut ? (veri.kmh_hareketleri || []).some(x => x.hesap_id === mevcut.id) : false;
    kalemler.push({
      secili: true,
      islem: mevcut ? 'guncelle' : 'ekle',
      mevcutId: mevcut?.id || null,
      banka: s.banka,
      banka_turu: s.banka_turu,
      tur: s.tur,
      segment: mevcut?.segment || varsayilanSegment,
      ad: s.ad,
      son4: s.son4 || mevcut?.son4 || null,
      ortak,
      grupId: mevcutGrupId || null,
      grupOlustur: ortak && !mevcutGrupId,
      toplam_limit: s.toplam_limit,
      kalan_limit: s.kalan_limit,
      kesim_tarihi: s.kesim_tarihi,
      son_odeme_tarihi: s.son_odeme_tarihi,
      kesim_gunu: s.tur === 'kart' && s.kesim_tarihi ? Number(s.kesim_tarihi.slice(8, 10)) : null,
      son_odeme_farki: fark && fark >= 1 && fark <= 40 ? fark : 10,
      asgari: s.asgari,
      aciklama: s.aciklama,
      vizyon: s.vizyon,
      guncelleme_tarihi: guncelleme,
      kmhAcilisTutar: acilisKullanilan > 0 && !kmhHareketVar ? acilisKullanilan : 0,
      kmhAcilisSecili: false,
      kmhAcilisTarih: guncelleme || bugun || '',
    });
  }
  return {
    kalemler,
    bankaSayisi: new Set(kalemler.map(k => bankaAnahtar(k.banka))).size,
    kartSayisi: kalemler.filter(k => k.tur === 'kart').length,
    kmhSayisi: kalemler.filter(k => k.tur === 'kmh').length,
    yeniSayisi: kalemler.filter(k => k.islem === 'ekle').length,
    guncellenenSayisi: kalemler.filter(k => k.islem === 'guncelle').length,
    grupSayisi: yeniGrupBanka.size,
    uyarilar,
  };
}

/* Kayıtlı hesap, ekstre, limit grubu ve ödeme verisinden banka gruplu durum tablosunu kuruşu kuruşuna üretir. */
export function kartDurumTablosu(veri = {}, rapor = {}, bugun = '', { pasifDahil = false, segment = '' } = {}) {
  const grupDurum = (veri.ayarlar || []).find(a => a.anahtar === 'kart_durum_gruplari')?.deger || {};
  const siraAyar = (veri.ayarlar || []).find(a => a.anahtar === 'kart_durum_sirasi')?.deger || [];
  const siraHarita = new Map(siraAyar.map((b, i) => [bankaAnahtar(b), i]));
  const tumOdemeler = odemeKaynagi({ ...veri, odemeler: veri.odemeler || [] });
  const hesaplar = (veri.hesaplar || []).filter(h => (pasifDahil || h.aktif !== false) && (!segment || h.segment === segment));

  const satirOlustur = h => {
    const a = h.ayarlar || {};
    if (h.tur === 'kmh') {
      const sonuc = (rapor.kmh || []).find(k => k.hesap_id === h.id)?.sonuc;
      const tah = tahakkukGunu(h, bugun.slice(0, 7), veri.tatiller);
      const kesim = a.durum_kesim || tah;
      const sonOdeme = a.durum_son_odeme || kesim;
      const asgari = a.durum_asgari != null
        ? tl(kurus(a.durum_asgari))
        : tl(kurus(sonuc?.faizBorcu) + kurus(sonuc?.acik?.toplam));
      const kaynak = a.durum_asgari != null ? 'durum' : 'kmh';
      const donem = kesim ? kesim.slice(0, 7) : bugun.slice(0, 7);
      return { hesap: h, donem, kesim_tarihi: kesim, son_odeme_tarihi: sonOdeme, odenmeyen_asgari: asgari, kaynak, aciklama: a.durum_notu || null, vizyon: a.vizyon || null, guncelleme_tarihi: a.guncelleme_tarihi || null, sonuc };
    }
    const sonEk = (veri.ekstreler || []).filter(e => e.hesap_id === h.id).sort((x, y) => String(y.kesim_tarihi).localeCompare(String(x.kesim_tarihi)))[0] || null;
    const sablon = sablonDonemi(h, bugun.slice(0, 7), veri.tatiller);
    let kesim, sonOdeme, asgari = 0, kaynak = 'sablon', donem = sablon.donem;
    if (sonEk && (!a.durum_kesim || sonEk.kesim_tarihi >= a.durum_kesim)) {
      kesim = sonEk.kesim_tarihi; sonOdeme = sonEk.son_odeme_tarihi; donem = sonEk.donem; kaynak = 'ekstre';
      const sonrakiKesim = donemBilgisi(h, ayEkle(sonEk.donem, 1), veri.ekstreler || [], veri.tatiller).kesim_tarihi;
      if (a.durum_asgari != null && a.durum_kesim === sonEk.kesim_tarihi) {
        const ref = a.guncelleme_tarihi || sonEk.kesim_tarihi;
        const sonradan = tumOdemeler.filter(o => o.hesap_id === h.id && o.tarih > ref).reduce((t, o) => t + kurus(o.tutar), 0);
        asgari = tl(Math.max(0, kurus(a.durum_asgari) - sonradan));
      } else {
        const odenen = donemOdemeleri(tumOdemeler, h.id, sonEk.kesim_tarihi, sonrakiKesim).reduce((t, o) => t + kurus(o.tutar), 0);
        asgari = tl(Math.max(0, kurus(sonEk.asgari_tutar) - odenen));
      }
    } else if (a.durum_kesim || a.durum_son_odeme || a.durum_asgari != null) {
      kesim = a.durum_kesim || sablon.kesim_tarihi;
      sonOdeme = a.durum_son_odeme || sablon.son_odeme_tarihi;
      donem = kesim ? kesim.slice(0, 7) : sablon.donem;
      kaynak = 'durum';
      const ref = a.guncelleme_tarihi || kesim;
      const sonradan = ref ? tumOdemeler.filter(o => o.hesap_id === h.id && o.tarih > ref).reduce((t, o) => t + kurus(o.tutar), 0) : 0;
      asgari = tl(Math.max(0, kurus(a.durum_asgari) - sonradan));
    } else {
      kesim = sablon.kesim_tarihi; sonOdeme = sablon.son_odeme_tarihi;
    }
    return { hesap: h, donem, kesim_tarihi: kesim, son_odeme_tarihi: sonOdeme, odenmeyen_asgari: asgari, kaynak, aciklama: a.durum_notu || null, vizyon: a.vizyon || null, guncelleme_tarihi: a.guncelleme_tarihi || null };
  };

  // Bankalara göre grupla
  const bankaHarita = new Map();
  for (const h of hesaplar) {
    const bk = bankaAnahtar(h.banka) || sadelestir(h.banka);
    if (!bankaHarita.has(bk)) bankaHarita.set(bk, { anahtar: bk, banka: h.banka, hesaplar: [] });
    bankaHarita.get(bk).hesaplar.push(h);
  }
  const siraliBankalar = [...bankaHarita.values()].sort((a, b) => {
    const ia = siraHarita.has(a.anahtar) ? siraHarita.get(a.anahtar) : 9999;
    const ib = siraHarita.has(b.anahtar) ? siraHarita.get(b.anahtar) : 9999;
    return ia !== ib ? ia - ib : a.banka.localeCompare(b.banka, 'tr');
  });

  let toplamKartLimit = 0, toplamKmhLimit = 0, toplamKalan = 0, toplamKalanTanimliLimit = 0, toplamAsgari = 0, kartSayisi = 0, kmhSayisi = 0;
  const bankalar = siraliBankalar.map((bg, i) => {
    const bloklar = [];
    // 1) Önce ek hesaplar (ayrı satır, ayrı limit)
    for (const h of bg.hesaplar.filter(x => x.tur === 'kmh')) {
      const s = satirOlustur(h), topLim = num(h.limit_tutari);
      const hesaplananKalan = topLim > 0 ? Math.max(0, tl(kurus(topLim) - kurus(s.sonuc?.anapara) - kurus(s.sonuc?.faizBorcu))) : null;
      const kalLim = h.ayarlar?.kalan_limit != null ? num(h.ayarlar.kalan_limit) : hesaplananKalan;
      const kalanHesaplanan = h.ayarlar?.kalan_limit == null && hesaplananKalan != null;
      bloklar.push({ tur: 'kmh', ortak: false, grupId: null, hesapId: h.id, toplamLimit: topLim || null, kalanLimit: kalLim, kalanHesaplanan, guncelleme: h.ayarlar?.guncelleme_tarihi || null, satirlar: [s] });
      toplamKmhLimit += kurus(topLim);
      if (kalLim != null) { toplamKalan += kurus(kalLim); toplamKalanTanimliLimit += kurus(topLim); }
      toplamAsgari += kurus(s.odenmeyen_asgari);
      kmhSayisi++;
    }
    // 2) Ortak limit grubundaki kredi kartları (tek blok)
    const gruplu = new Map();
    for (const h of bg.hesaplar.filter(x => x.tur === 'kart' && x.grup_id)) {
      if (!gruplu.has(h.grup_id)) gruplu.set(h.grup_id, []);
      gruplu.get(h.grup_id).push(h);
    }
    for (const [gid, uyeler] of gruplu) {
      const topLim = etkinLimit(uyeler[0], veri.limit_gecmisi || [], bugun);
      const gd = grupDurum[gid] || {};
      const kalLim = gd.kalan_limit != null ? num(gd.kalan_limit) : null;
      const satirlar = uyeler.map(satirOlustur);
      bloklar.push({ tur: 'kart', ortak: uyeler.length > 1 || !!gid, grupId: gid, hesapId: null, toplamLimit: topLim || null, kalanLimit: kalLim, kalanHesaplanan: false, guncelleme: gd.guncelleme || null, satirlar });
      toplamKartLimit += kurus(topLim);
      if (kalLim != null) { toplamKalan += kurus(kalLim); toplamKalanTanimliLimit += kurus(topLim); }
      for (const s of satirlar) toplamAsgari += kurus(s.odenmeyen_asgari);
      kartSayisi += satirlar.length;
    }
    // 3) Grupsuz kredi kartları (kendi limiti)
    for (const h of bg.hesaplar.filter(x => x.tur === 'kart' && !x.grup_id)) {
      const s = satirOlustur(h), topLim = num(h.limit_tutari);
      const kalLim = h.ayarlar?.kalan_limit != null ? num(h.ayarlar.kalan_limit) : null;
      bloklar.push({ tur: 'kart', ortak: false, grupId: null, hesapId: h.id, toplamLimit: topLim || null, kalanLimit: kalLim, kalanHesaplanan: false, guncelleme: h.ayarlar?.guncelleme_tarihi || null, satirlar: [s] });
      toplamKartLimit += kurus(topLim);
      if (kalLim != null) { toplamKalan += kurus(kalLim); toplamKalanTanimliLimit += kurus(topLim); }
      toplamAsgari += kurus(s.odenmeyen_asgari);
      kartSayisi++;
    }
    const satirSayisi = bloklar.reduce((t, b) => t + b.satirlar.length, 0);
    return { sira: i + 1, banka: bg.banka, anahtar: bg.anahtar, bloklar, satirSayisi };
  });

  const toplamLimit = toplamKartLimit + toplamKmhLimit;
  const kullanilanLimit = Math.max(0, toplamKalanTanimliLimit - toplamKalan);
  return {
    bankalar,
    ozet: {
      bankaSayisi: bankalar.length,
      kartSayisi,
      kmhSayisi,
      toplamKartLimit: tl(toplamKartLimit),
      toplamKmhLimit: tl(toplamKmhLimit),
      toplamLimit: tl(toplamLimit),
      kalanLimit: tl(toplamKalan),
      kullanilanLimit: tl(kullanilanLimit),
      kalanTanimliMi: toplamKalanTanimliLimit > 0,
      toplamAsgari: tl(toplamAsgari),
    },
  };
}

/* Nakit akışı ve paneldeki 7 günlük özet için: ekstre kaydı henüz girilmemiş asgarileri ve ek hesap tahminlerini döndürür (çift saymaz). */
export function durumNakitKalemleri(veri = {}, rapor = {}, bugun = '', ileriGun = 90) {
  const sinir = addDays(bugun, ileriGun);
  const tablo = kartDurumTablosu(veri, rapor, bugun);
  const cikti = [];
  for (const b of tablo.bankalar) {
    for (const bl of b.bloklar) {
      for (const r of bl.satirlar) {
        if (r.hesap.tur === 'kart' && r.kaynak === 'ekstre') continue;   // E.takvim zaten sayar
        if (!(r.odenmeyen_asgari > 0) || !r.son_odeme_tarihi || r.son_odeme_tarihi > sinir) continue;
        const ad = `${r.hesap.banka} · ${r.hesap.ad}${r.hesap.son4 ? ' •' + r.hesap.son4 : ''}${r.hesap.tur === 'kmh' ? ' (tahmin)' : ' (asgari)'}`;
        cikti.push({ tarih: r.son_odeme_tarihi, tutar: r.odenmeyen_asgari, ad });
      }
    }
  }
  return cikti;
}
