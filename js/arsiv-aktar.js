/* Excel arşivinden aktarım (saf hesap, tarayıcı ve testlerde aynı çalışır).
   Girdi: bir Excel dosyasının sayfaları [{ ad, satirlar: [[hücre, ...], ...] }].
   Çıktı: her sayfadaki tablo blokları, blok türü tahmini ve kayda hazır satırlar.
   Kimlik, IBAN, kart, hesap ve sicil numarası sütunları hiç okunmaz; açıklamadaki bu tür numaralar silinir. */

export const BLOK_TURLERI = {
  gider: 'Ortak gider',
  odeme: 'Cari ödemesi',
  yevmiye: 'Yevmiye (cari borcu)',
  maas: 'Maaş (cari alacağı)',
  harcama: 'Harcama (kişiye iade edilecek)',
  bordro: 'Asgari ücret bordrosu',
  vergi: 'Vergi / SGK ödemesi',
  atla: 'Aktarma',
};

const AKSAN = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
export const sade = s => String(s ?? '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, c => AKSAN[c])
  .replace(/[^a-z0-9%]+/g, ' ').replace(/\s+/g, ' ').trim();

/* Gizli bilgi taşıyan sütunlar: değerleri hiç okunmaz */
const GIZLI = /(^| )(iban|tc|tckn|kimlik|kart no|kart numarasi|hesap no|hesap numarasi|sicil|vkn|vergi no|vergi numarasi)( |$)/;

/* Sütun eşleştirme: sade başlık → alan. Sıra önemli: daha özel olan önce. */
const ESLER = [
  ['gizli', h => GIZLI.test(h)],
  ['sira', h => /^sira( nu| no| numarasi)?$/.test(h) || h === 'no'],
  ['ana_tutar', h => /^ana tutar/.test(h)],
  ['gecikme', h => /^gec?ikme/.test(h)],
  ['komisyon', h => /^komisyon/.test(h)],
  ['asgari_tutar', h => /^asgari( ucret)?( tutar)?/.test(h)],
  ['sgk_gun', h => /^(sigo?r?ta|sgk) gun/.test(h)],
  ['sgk_tutar', h => /^(sigorta|sgk)( prim)? tutar/.test(h)],
  ['giris', h => /^giris( tarihi)?$/.test(h)],
  ['cikis', h => /^cikis( tarihi)?$/.test(h)],
  ['giris_cikis', h => /^giris cikis/.test(h)],
  ['brans', h => /^brans/.test(h)],
  ['yevmiye_sayisi', h => /^(yomye|yevmiye)( gun)?( sayisi)?$/.test(h)],
  ['gunluk', h => /^(yomye|yevmiye|gunluk) ucret/.test(h)],
  ['alacakli', h => /^alacakli/.test(h)],
  ['maas', h => /^(aylik )?maas( tutari?)?$|^aylik ucret$/.test(h)],
  ['alacak', h => /^toplam alacak|^alacak/.test(h)],
  ['vergi_turu', h => /^vergi turu/.test(h)],
  ['donem', h => /^(vergi )?donem/.test(h)],
  ['durum', h => /^(odeme|odenme) durumu|^durum$/.test(h)],
  ['kategori', h => /kategori|^gider kalemi/.test(h)],
  ['fatura', h => /^fatura( turu| statu| tipi)?$/.test(h)],
  ['odeme_turu', h => /^odeme (sekli|tipi|turu|bicimi)$|^gonderme bicimi|^bicim$|^yontem$/.test(h)],
  ['odeyen', h => /^odeme yapan|^gonder(en|ici)$|odeyen|^odemeyi yapan/.test(h)],
  ['alan', h => /^odeme (alan|yapilan)|^alan$|^alici$|^musteri$/.test(h)],
  ['blok', h => /^blok/.test(h)],
  ['ay', h => h === 'ay'],
  ['yil', h => h === 'yil'],
  ['ad', h => /^(ad soyad|personel ad|ad)$/.test(h)],
  ['tarih', h => /^(odeme )?tarih(i)?$/.test(h)],
  ['tutar', h => /^(toplam |odeme |islem )?tutar(i)?( tutar)?$/.test(h)],
  ['aciklama', h => /aciklama|^not$/.test(h)],
];
const alanBul = h => (ESLER.find(([, f]) => f(h)) || [null])[0];

/* Aktarılmayan tablo biçimleri ve nedeni */
const ATLA = [
  [b => [...b].some(h => /^(kdv|matrah)\b/.test(h)), 'Masraf listesi: kayıtlardan üretilir, aktarılmaz.'],
  [b => b.has('hesap kodu') || b.has('borc bakiyesi'), 'Mizan: muhasebecinin raporu, aktarılmaz.'],
  [b => b.has('bakiye') || b.has('guncel bakiye') || b.has('valor tarihi'), 'Banka ekstresi: Banka hareketlerini cariye at sayfasından girilir.'],
  [b => [...b].some(h => /hakedis|kesinti/.test(h)), 'Hakediş takip tablosu: hakedişler Taşeron sayfasından girilir.'],
  [b => b.has('fatura no') || b.has('mal cinsi'), 'Gelen fatura listesi: faturalar EDM\'den gelir.'],
  [b => b.has('hesaba gecti mi'), 'Gelen ödeme (tahsilat) tablosu: Daire satışı sayfasından girilir.'],
  [b => b.has('odenmis tutar') || (b.has('borc') && !b.has('tutar')), 'Kümülatif özet: kayıtlardan hesaplanır.'],
  [b => b.has('vade') && b.has('islem'), 'Kart ekstresi: kart ekstresi olarak yüklenir.'],
];

/* ---------- hücre okuma ---------- */
export function hucre(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') return hucre(v.result ?? v.text ?? (v.richText ? v.richText.map(t => t.text).join('') : null));
  if (typeof v === 'string') { const t = v.trim(); return t === '' ? null : t; }
  return v;
}
const metin = v => { const x = hucre(v); if (x === null) return null; return x instanceof Date ? tarihOku(x) : String(x).trim(); };

const iki = n => String(n).padStart(2, '0');
const gecerli = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y >= 2000 && y <= 2100; };
const ymd = (y, m, d) => (gecerli(y, m, d) ? `${y}-${iki(m)}-${iki(d)}` : null);

/* Tarih: Date, Excel seri numarası, 2025-03-14, 14.03.2025, 14/03/25. Okunamazsa null. */
export function tarihOku(v) {
  const x = hucre(v);
  if (x === null) return null;
  if (x instanceof Date) return isNaN(x) ? null : ymd(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
  if (typeof x === 'number') {
    if (x < 30000 || x > 80000) return null;   // 1982-2119 arası seri numarası
    const t = new Date(Math.round((x - 25569) * 86400000));
    return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  const s = String(x).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})\b/.exec(s);
  if (m) return ymd(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  return null;
}

/* Tutar: 12500, "12.500,00 TL", "12,500.50", "₺ 3.000". Okunamazsa null. */
export function tutarOku(v) {
  const x = hucre(v);
  if (x === null || x instanceof Date) return null;
  if (typeof x === 'number') return Number.isFinite(x) ? Math.round(x * 100) / 100 : null;
  let s = String(x).replace(/tl|₺|try/gi, '').replace(/\s/g, '');
  if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const v1 = s.lastIndexOf(','), n1 = s.lastIndexOf('.');
  if (v1 >= 0 && n1 >= 0) s = v1 > n1 ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (v1 >= 0) s = /^-?\d{1,3}(,\d{3})+$/.test(s) && s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(/,/g, '.');
  else if (n1 >= 0 && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/* Metindeki IBAN, kimlik, kart ve hesap numaralarını siler */
export function temizle(s, uzunluk = 500) {
  if (s === null || s === undefined) return null;
  const t = String(s)
    .replace(/\bTR\s?\d{2}(?:[\s-]?\d{2,4}){4,7}\b/gi, '[gizli]')
    .replace(/\b\d(?:[\s-]?\d){15,}\b/g, '[gizli]')
    .replace(/\b\d{10,11}\b/g, '[gizli]')
    .replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, uzunluk) : null;
}

const AYLAR = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agos', 'eylul', 'ekim', 'kasim', 'aralik'];
/* Metindeki ay adı (aralıkta "Haziran-Temmuz" ise sonuncusu) → 1-12 */
export function ayNo(v) {
  const s = sade(v); let en = -1, no = null;
  AYLAR.forEach((a, i) => { const k = s.lastIndexOf(a); if (k > en) { en = k; no = i + 1; } });
  return no;
}
/* "Ekim 2025", "2025-10", "10.2025", tarih → "2025-10". Yıl yoksa varsayilanYil kullanılır. */
export function ayOku(v, varsayilanYil = null) {
  const x = hucre(v);
  if (x === null) return null;
  const t = tarihOku(x); if (t) return t.slice(0, 7);
  if (typeof x === 'number' && x >= 1 && x <= 12 && varsayilanYil) return `${varsayilanYil}-${iki(x)}`;
  const s = sade(x);
  let m = /^(\d{4}) (\d{1,2})$/.exec(s) || /^(\d{4}) (\d{1,2})\b/.exec(s);
  if (m && +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 2000) return `${m[1]}-${iki(+m[2])}`;
  m = /^(\d{1,2}) (\d{4})$/.exec(s);
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${iki(+m[1])}`;
  const a = ayNo(s);
  if (a) { const y = yilBul(s) || varsayilanYil; return y ? `${y}-${iki(a)}` : null; }
  return null;
}
export const yilBul = (...metinler) => { for (const m of metinler) { const y = /\b(20[2-3]\d)\b/.exec(String(m ?? ''))?.[1]; if (y) return +y; } return null; };
export const aySonu = ay => { const [y, m] = ay.split('-').map(Number); return `${ay}-${iki(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; };

/* ---------- eşleme tabloları ---------- */
export function odemeTuru(v) {
  const s = sade(v); if (!s) return null;
  if (/cek/.test(s)) return 'cek';
  if (/virman/.test(s)) return 'virman';
  if (/kart|kredi|pos/.test(s)) return 'kart';
  if (/nakit|elden|pesin/.test(s)) return 'nakit';
  if (/eft|havale|fast|banka|swift|transfer|hesap/.test(s)) return 'eft';
  return 'diger';
}
export function faturaTuru(v) {
  const s = sade(v); if (!s) return null;
  if (/gayri|faturasiz|yok|hayir/.test(s)) return 'gayri_resmi';
  if (/slip|fis/.test(s)) return 'slip';
  if (/resmi|fatura|e arsiv|e fatura|var|evet/.test(s)) return 'resmi';
  return null;
}
const BANKA = /germba|vakif|ziraat|halk|enpara|garanti|akbank|yapi kredi|is bank|qnb|deniz|kuveyt|albaraka|teb|ing\b/;
export function odeyenOku(v) {
  const s = sade(v);
  if (!s || BANKA.test(s)) return 'Germba';
  if (/alim|abdulalim|gecmen/.test(s)) return 'Alim GEÇMEN';
  if (/fettah/.test(s)) return 'Fettah POLAT';
  return temizle(v, 60) || 'Germba';
}
export function vergiTuru(...ipucu) {
  const s = sade(ipucu.filter(Boolean).join(' '));
  if (/7440|yapilandirma/.test(s)) return 'yapilandirma_7440';
  if (/6183|tecil/.test(s)) return 'tecil_6183';
  if (/4017|tevkifat/.test(s)) return 'kdv_tevkifat';
  if (/sgk|prim|sigorta/.test(s)) return 'sgk_prim';
  if (/muhtasar/.test(s)) return 'muhtasar';
  if (/gecici/.test(s)) return 'gecici';
  if (/kdv|katma/.test(s)) return 'kdv';
  return 'diger';
}
const vergiOdemeTuru = t => (['eft', 'nakit', 'kart'].includes(t) ? t : t ? 'diger' : null);
const odendiMi = v => { const s = sade(v); return !!s && /odendi|yatti|yatirildi|tamam|evet|ok\b/.test(s) && !/odenmedi|odenmeyen|bekl|yatmadi/.test(s); };

/* ---------- blok bulma ---------- */
const BOS = x => hucre(x) === null;
const BILINEN = /^(kdv|matrah|hesap kodu|hesap adi|borc|bakiye|guncel bakiye|valor|fatura no|fatura tarihi|mal cinsi|islem|vade|kalem|saticinin)/;
const baslikPuan = satir => satir.reduce((p, c) => { const h = typeof hucre(c) === 'string' ? sade(c) : ''; if (!h || h.length >= 45) return p; const a = alanBul(h); return p + ((a && a !== 'gizli') || BILINEN.test(h) ? 1 : 0); }, 0);

/* Başlık satırındaki sütunları yan yana bloklara böler: boş sütun aralığı veya yeniden başlayan "Sıra" sütunu ayırır. */
function bloklaraBol(baslik) {
  const gruplar = []; let g = null, bosluk = 0;
  for (let i = 0; i < baslik.length; i++) {
    const h = typeof hucre(baslik[i]) === 'string' || typeof hucre(baslik[i]) === 'number' ? sade(hucre(baslik[i])) : '';
    if (!h) { bosluk++; if (g && bosluk >= 1) g = null; continue; }
    bosluk = 0;
    const alan = alanBul(h);
    if (g && alan === 'sira' && g.sutunlar.some(x => x.alan === 'sira' || x.alan === 'tutar')) g = null;   // yan yana ikinci tablo
    if (!g) { g = { sutunlar: [] }; gruplar.push(g); }
    g.sutunlar.push({ i, ham: String(hucre(baslik[i])).trim(), h, alan });
  }
  return gruplar;
}

/* Sayfa adı yalnız genel kelimelerden oluşuyorsa ("EFT", "yömyeler", "Asgari ödeme", "Sayfa1") kişi adı değildir; cari adı dosya adından alınır */
const GENEL_SAYFA = new Set(['sayfa', 'sheet', 'eft', 'odeme', 'odemeler', 'odemeleri', 'yomye', 'yomyeler', 'yevmiye', 'yevmiyeler', 'asgari', 'asgariler', 'maas', 'maaslar',
  'harcama', 'harcamalar', 'tablo', 'tablosu', 'alacakli', 'cari', 'ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik']);
const genelSayfaMi = ad => sade(ad).split(' ').every(k => /^\d+$/.test(k) || GENEL_SAYFA.has(k.replace(/\d+$/, '')));

/* ipucu: dosya + sayfa adı; baslikIpucu: sayfa adı + tablonun üstündeki başlık yazıları */
function blokTuru(g, ipucu, baslikIpucu) {
  const alanlar = new Set(g.sutunlar.map(s => s.alan)), hs = new Set(g.sutunlar.map(s => s.h));
  for (const [f, neden] of ATLA) if (f(hs)) return { tur: 'atla', neden };
  if (alanlar.has('asgari_tutar') || (alanlar.has('sgk_gun') && alanlar.has('brans'))) return { tur: 'bordro' };
  if (alanlar.has('ana_tutar') || alanlar.has('gecikme') || alanlar.has('vergi_turu')) return { tur: 'vergi' };
  if (alanlar.has('yevmiye_sayisi') && (alanlar.has('alacak') || alanlar.has('maas') || alanlar.has('tutar') || alanlar.has('gunluk'))) return { tur: 'yevmiye' };
  const ip = sade(baslikIpucu);
  if ((alanlar.has('ay') || alanlar.has('donem')) && !alanlar.has('odeyen') && !alanlar.has('yevmiye_sayisi')
    && (alanlar.has('maas') || (/maas/.test(ip) && (alanlar.has('tutar') || alanlar.has('alacak'))))) return { tur: 'maas' };
  if (alanlar.has('tarih') && !alanlar.has('kategori') && (alanlar.has('tutar') || alanlar.has('alacakli'))
    && (alanlar.has('alacakli') || /harcama|alacakli/.test(ip))) return { tur: 'harcama' };
  if (!alanlar.has('tutar')) return { tur: 'atla', neden: 'Tutar sütunu bulunamadı.' };
  if (!alanlar.has('odeyen') && !alanlar.has('alan')) return { tur: 'atla', neden: 'Kimin ödediği veya kime ödendiği sütunu yok.' };
  const s = sade(ipucu);
  if (/sgk|vergi/.test(s) && !alanlar.has('kategori')) return { tur: 'vergi' };
  return { tur: alanlar.has('kategori') || /gider/.test(s) ? 'gider' : 'odeme' };
}

/* Bir dosyanın sayfalarını bloklara ayırır. Her blok: { anahtar, dosya, sayfa, no, tur, onerilenTur, neden, sutunlar, satirlar(ham), cariModu, cariAd } */
export function dosyaAyristir(dosyaAdi, sayfalar) {
  const bloklar = [];
  for (const sy of sayfalar) {
    const rows = sy.satirlar || [];
    let bi = -1, enIyi = 0;
    for (let r = 0; r < Math.min(rows.length, 20); r++) { const p = baslikPuan(rows[r] || []); if (p > enIyi) { enIyi = p; bi = r; } }
    if (bi < 0 || enIyi < 3) {
      if (rows.some(r => (r || []).some(c => !BOS(c)))) bloklar.push({ anahtar: `${dosyaAdi}|${sy.ad}|0`, dosya: dosyaAdi, sayfa: sy.ad, no: 0, tur: 'atla', onerilenTur: 'atla', neden: 'Tablo başlığı bulunamadı.', sutunlar: [], satirlar: [] });
      continue;
    }
    const gruplar = bloklaraBol(rows[bi]).filter(g => g.sutunlar.length >= 3);
    gruplar.forEach((g, no) => {
      const ipucu = `${dosyaAdi} ${sy.ad}`;
      const ilk = g.sutunlar[0].i, son = g.sutunlar.at(-1).i;
      const ustYazi = rows.slice(0, bi).flatMap(r => (r || []).slice(ilk, son + 1)).map(hucre).filter(x => typeof x === 'string');
      const { tur, neden } = blokTuru(g, ipucu, [sy.ad, ...ustYazi].join(' '));
      const cariDosyasi = /cari|hesap/.test(sade(dosyaAdi)) && !/gider/.test(sade(ipucu));
      const genelSayfa = genelSayfaMi(sy.ad);
      const govde = rows.slice(bi + 1).map((r, k) => ({ satirNo: bi + 2 + k, hucreler: g.sutunlar.map(s => (r || [])[s.i]) }));
      bloklar.push({
        anahtar: `${dosyaAdi}|${sy.ad}|${no}`, dosya: dosyaAdi, sayfa: sy.ad, no, tur, onerilenTur: tur, neden: neden || null,
        sutunlar: g.sutunlar.map(s => ({ ham: s.alan === 'gizli' ? `${s.ham} (okunmaz)` : s.ham, alan: s.alan })),
        satirlar: govde.filter(r => r.hucreler.some(c => !BOS(c))),
        cariModu: tur === 'maas' ? (g.sutunlar.some(s => s.alan === 'ad' || s.alan === 'alan') ? 'satir' : 'sabit') : tur === 'yevmiye' || tur === 'harcama' || (cariDosyasi && tur === 'odeme') || !g.sutunlar.some(s => s.alan === 'alan') ? 'sabit' : 'satir',
        cariAd: genelSayfa ? String(dosyaAdi).replace(/\.xlsx?$/i, '') : String(sy.ad).trim(),
        yil: yilBul(sy.ad, dosyaAdi),
      });
    });
  }
  return bloklar;
}

/* ---------- satırları kayda çevirme ---------- */
const TOPLAM = /^(genel |ara )?topla(m)?\b|^kalan|^devreden|^devir|^yekun/;

function karma(s) {   // iki tohumlu FNV-1a: içerik anahtarı (kriptografik değil, yalnız tekrar engeli)
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x5bd1e995) >>> 0; }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/* Bloğun satırlarını tabloya yazılacak kayıtlara çevirir.
   Dönen: { kayitlar: [{ tablo, satir, cariAd?, arsiv, satirNo, uyari? }], uyarilar: [{satirNo, mesaj}], atlanan } */
export function blokKayitlari(blok, { tur = blok.tur, cariModu = blok.cariModu, cariAd = blok.cariAd, santiyeId = null, yil = null } = {}) {
  const out = { kayitlar: [], uyarilar: [], atlanan: 0 };
  if (tur === 'atla') return out;
  const idx = {}; blok.sutunlar.forEach((s, i) => { if (s.alan && s.alan !== 'gizli' && idx[s.alan] === undefined) idx[s.alan] = i; });
  const aciklamaIdx = blok.sutunlar.map((s, i) => (s.alan === 'aciklama' ? i : -1)).filter(i => i >= 0);
  const say = new Map();
  const varsayilanYil = yil || blok.yil || null;
  let baglamAy = null, sonYil = null, sonAy = null;
  /* Ay sütunu: "Ocak", "Kasım 2025", "Haziran-Temmuz"; yıl yoksa yıl sütunu, önceki satır (Aralık → Ocak yıl artar) veya seçilen yıl */
  const ayCoz = (ham, yilHam) => {
    if (hucre(ham) === null) return null;
    const t = tarihOku(ham); if (t) return t.slice(0, 7);
    const dolu = ayOku(ham, null); if (dolu) return dolu;
    const m = ayNo(ham) || (typeof hucre(ham) === 'number' && hucre(ham) >= 1 && hucre(ham) <= 12 ? hucre(ham) : null); if (!m) return null;
    const yk = tutarOku(yilHam);
    const y = (yk >= 2000 && yk <= 2100 ? yk : null) || (sonYil ? (sonAy && m < sonAy ? sonYil + 1 : sonYil) : null) || varsayilanYil;
    return y ? `${y}-${iki(m)}` : null;
  };
  const ayHatirla = ay => { if (ay) { sonYil = +ay.slice(0, 4); sonAy = +ay.slice(5, 7); } return ay; };
  for (const r of blok.satirlar) {
    const c = a => (idx[a] === undefined ? null : r.hucreler[idx[a]]);
    const metinler = r.hucreler.map(x => (typeof hucre(x) === 'string' ? sade(x) : ''));
    if (metinler.some(m => TOPLAM.test(m))) { out.atlanan++; continue; }
    const dolu = r.hucreler.filter(x => hucre(x) !== null);
    if (dolu.length <= 2 && dolu.some(x => typeof hucre(x) === 'string' && ayNo(x) && yilBul(sade(x)))) {   // "GERMBA İNŞ. BELEN ŞUBAT 2025" gibi ara başlık
      const x = dolu.find(y => typeof hucre(y) === 'string' && ayNo(y) && yilBul(sade(y)));
      baglamAy = ayHatirla(`${yilBul(sade(x))}-${iki(ayNo(x))}`); out.atlanan++; continue;
    }
    const uyar = m => out.uyarilar.push({ satirNo: r.satirNo, mesaj: m });
    const aciklama = temizle(aciklamaIdx.map(i => metin(r.hucreler[i])).filter(Boolean).join(' · '));
    const tarihHam = c('tarih'), tarih = tarihOku(tarihHam);
    let kayit = null, anahtarParca;
    if (tur === 'gider' || tur === 'odeme') {
      const tutar = tutarOku(c('tutar'));
      if (tutar === null || tutar === 0) { out.atlanan++; continue; }
      if (tutar < 0) { uyar('Eksi tutar aktarılmadı.'); out.atlanan++; continue; }
      if (!tarih) { uyar(hucre(tarihHam) === null ? 'Tarih boş; aktarılmadı.' : `Tarih okunamadı ("${temizle(metin(tarihHam), 20)}"); aktarılmadı.`); out.atlanan++; continue; }
      const alanAd = temizle(metin(c('alan')), 120);
      const cari = cariModu === 'sabit' ? temizle(cariAd, 120) : alanAd;
      if (!cari) { uyar('Kime ödendiği boş; aktarılmadı.'); out.atlanan++; continue; }
      if (cariModu === 'satir' && odeyenOku(alanAd) === 'Germba' && /germba/.test(sade(alanAd))) { uyar('Germba\'ya gelen ödeme (tahsilat) aktarılmadı.'); out.atlanan++; continue; }
      const kat = temizle(metin(c('kategori')), 60);
      const blok_ = temizle(metin(c('blok')), 30);
      kayit = { tablo: 'cari_hareketleri', cariAd: cari, satir: {
        santiye_id: santiyeId, tarih, tur: tur === 'gider' ? 'pesin' : 'odeme', tutar,
        kategori: tur === 'gider' ? (kat || 'Diğer') : kat, odeyen: odeyenOku(metin(c('odeyen'))),
        odeme_turu: odemeTuru(metin(c('odeme_turu'))), fatura_turu: faturaTuru(metin(c('fatura'))), blok: blok_,
        aciklama: aciklama || (cariModu === 'sabit' && alanAd && sade(alanAd) !== sade(cari) ? `Alan: ${alanAd}` : null) || kat || 'Arşivden aktarıldı',
      } };
      if (cariModu === 'sabit' && alanAd && sade(alanAd) !== sade(cari) && aciklama) kayit.satir.aciklama = temizle(`${aciklama} · Alan: ${alanAd}`);
      anahtarParca = [tarih, tutar, sade(cari), sade(aciklama)];
    } else if (tur === 'yevmiye') {
      const ay = ayHatirla(ayCoz(c('ay'), c('yil')) || (tarih ? tarih.slice(0, 7) : null) || baglamAy);
      const gun = tutarOku(c('yevmiye_sayisi')), gunluk = tutarOku(c('gunluk'));
      const tutar = gunluk && gun ? Math.round(gun * gunluk * 100) / 100 : tutarOku(c('alacak')) ?? tutarOku(c('maas')) ?? tutarOku(c('tutar'));
      if (!tutar || tutar <= 0) { out.atlanan++; continue; }
      if (!ay) { uyar('Yevmiye ayı veya yılı okunamadı; aktarılmadı.'); out.atlanan++; continue; }
      const cari = temizle(cariModu === 'sabit' ? cariAd : metin(c('ad')) || cariAd, 120);
      if (!cari) { uyar('Taşeron adı yok; aktarılmadı.'); out.atlanan++; continue; }
      const kisi = temizle(metin(c('ad')), 120);
      kayit = { tablo: 'cari_hareketleri', cariAd: cari, satir: {
        santiye_id: santiyeId, tarih: tarih || aySonu(ay), tur: 'borc', tutar, kategori: 'Yevmiye',
        aciklama: temizle(`Yevmiye ${ay}${gun ? `: ${gun} gün` : ''}${kisi && sade(kisi) !== sade(cari) ? ` (${kisi})` : ''}${aciklama ? ' · ' + aciklama : ''} (arşivden)`),
      } };
      anahtarParca = [ay, tutar, sade(cari), sade(kisi)];
    } else if (tur === 'maas') {
      const tutar = tutarOku(c('maas')) ?? tutarOku(c('alacak')) ?? tutarOku(c('tutar'));
      if (!tutar || tutar <= 0) { out.atlanan++; continue; }
      // Ay yazılmış ama okunamıyorsa ("?") tahmin edilmez; ay hücresi boşsa dönem, tarih veya ara başlık kullanılır
      const ay = ayHatirla(hucre(c('ay')) !== null ? ayCoz(c('ay'), c('yil')) : ayCoz(c('donem'), c('yil')) || (tarih ? tarih.slice(0, 7) : null) || baglamAy);
      if (!ay) { uyar('Maaş ayı veya yılı okunamadı; aktarılmadı.'); out.atlanan++; continue; }
      const cari = temizle(cariModu === 'sabit' ? cariAd : metin(c('ad')) || metin(c('alan')) || cariAd, 120);
      if (!cari) { uyar('Kişi adı yok; aktarılmadı.'); out.atlanan++; continue; }
      kayit = { tablo: 'cari_hareketleri', cariAd: cari, satir: {
        santiye_id: santiyeId, tarih: aySonu(ay), tur: 'borc', tutar, kategori: 'Maaş', donem: ay, miktar: 1, birim: 'ay', birim_fiyat: tutar,
        aciklama: temizle(`Maaş ${ay}${aciklama ? ' · ' + aciklama : ''} (arşivden)`),
      } };
      anahtarParca = [ay, tutar, sade(cari)];
    } else if (tur === 'harcama') {
      const tutar = tutarOku(c('tutar')) ?? tutarOku(c('alacakli'));
      if (!tutar) { out.atlanan++; continue; }
      if (tutar < 0) { uyar('Eksi tutar aktarılmadı.'); out.atlanan++; continue; }
      if (!tarih) { uyar(hucre(tarihHam) === null ? 'Tarih boş; aktarılmadı.' : `Tarih okunamadı ("${temizle(metin(tarihHam), 20)}"); aktarılmadı.`); out.atlanan++; continue; }
      if (/germba/.test(sade(metin(c('odeyen'))))) { uyar('Ödemeyi Germba yapmış; kişiye iade edilecek harcama değil, aktarılmadı.'); out.atlanan++; continue; }
      const cari = temizle(cariAd, 120);   // cari her zaman harcamayı yapan kişidir; "Ödeme alan" dükkândır
      if (!cari) { uyar('Harcamayı yapan kişi yok; aktarılmadı.'); out.atlanan++; continue; }
      const alan = temizle(metin(c('alan')), 120);
      kayit = { tablo: 'cari_hareketleri', cariAd: cari, satir: {
        santiye_id: santiyeId, tarih, tur: 'borc', tutar, kategori: 'Harcama', odeyen: cari.slice(0, 60), alan,
        odeme_turu: odemeTuru(metin(c('odeme_turu'))), fatura_turu: faturaTuru(metin(c('fatura'))) || 'slip', aciklama: aciklama || 'Harcama (arşivden)',
      } };
      anahtarParca = [tarih, tutar, sade(cari), sade(alan), sade(aciklama)];
    } else if (tur === 'bordro') {
      const asgari = tutarOku(c('asgari_tutar')) ?? tutarOku(c('tutar'));
      const ad = temizle(metin(c('alan')) || metin(c('ad')), 120);
      if (asgari === null || asgari <= 0 || !ad) { out.atlanan++; continue; }
      let giris = tarihOku(c('giris')), cikis = tarihOku(c('cikis'));
      const gc = metin(c('giris_cikis'));
      if (gc && !giris) { const t = gc.split(/[-–/ ]+(?=\d{1,2}[./])/).map(tarihOku).filter(Boolean); giris = t[0] || null; cikis = cikis || t[1] || null; }
      if (giris && cikis && cikis < giris) { uyar('Çıkış tarihi girişten önce; çıkış boş bırakıldı.'); cikis = null; }
      const ay = ayHatirla(ayCoz(c('ay'), c('yil')) || baglamAy || ayOku(blok.sayfa, null) || (tarih ? tarih.slice(0, 7) : null));
      if (!ay) { uyar(`${ad}: bordro ayı okunamadı; aktarılmadı.`); out.atlanan++; continue; }
      const durumYazi = metin(c('durum'));
      const odendi = durumYazi ? odendiMi(durumYazi) : !!tarih;
      if (odendi && !tarih) uyar(`${ad}: ödendi yazıyor ama ödeme tarihi yok; "Ödenecek" olarak aktarılacak.`);
      const gunSay = tutarOku(c('sgk_gun'));
      kayit = { tablo: 'bordro', satir: {
        santiye_id: santiyeId, cari_id: null, ay, ad, brans: temizle(metin(c('brans')), 60), giris, cikis, asgari_tutar: asgari,
        sgk_gun: gunSay !== null && gunSay >= 0 && gunSay <= 31 ? Math.round(gunSay) : null, sgk_tutar: (() => { const t = tutarOku(c('sgk_tutar')); return t !== null && t >= 0 ? t : null; })(),
        odeyen: odeyenOku(metin(c('odeyen'))), durum: odendi && tarih ? 'odendi' : 'bekliyor', odeme_tarihi: odendi && tarih ? tarih : null,
        aciklama: aciklama ? temizle(`${aciklama} (arşivden)`) : 'Arşivden aktarıldı',
      } };
      anahtarParca = [ay, sade(ad), asgari, tarih || ''];
    } else if (tur === 'vergi') {
      const ana = tutarOku(c('ana_tutar')), toplam = tutarOku(c('tutar'));
      const gecikme = Math.max(0, tutarOku(c('gecikme')) || 0), komisyon = Math.max(0, tutarOku(c('komisyon')) || 0);
      const anaTutar = ana ?? (toplam !== null ? Math.round((toplam - gecikme - komisyon) * 100) / 100 : null);
      if (anaTutar === null || anaTutar <= 0) { out.atlanan++; continue; }
      if (!tarih) { uyar('Vergi/SGK ödemesinin tarihi yok; aktarılmadı.'); out.atlanan++; continue; }
      const vt = vergiTuru(metin(c('vergi_turu')), metin(c('kategori')), metin(c('alan')), aciklama, blok.sayfa, blok.dosya);
      const donem = ayOku(c('donem'), varsayilanYil);
      kayit = { tablo: 'vergi_odemeleri', satir: {
        santiye_id: santiyeId, tur: vt, donem, vade: tarih, ana_tutar: anaTutar, gecikme, komisyon, odendi: true, odeme_tarihi: tarih,
        odeyen: odeyenOku(metin(c('odeyen'))), odeme_turu: vergiOdemeTuru(odemeTuru(metin(c('odeme_turu')))),
        aciklama: temizle(`${aciklama ? aciklama + ' ' : ''}(arşivden)`),
      } };
      anahtarParca = [tarih, anaTutar, gecikme, vt, donem || ''];
    }
    const temel = [tur, sade(blok.dosya), sade(blok.sayfa), ...anahtarParca].join('|');
    const n = (say.get(temel) || 0) + 1; say.set(temel, n);
    kayit.arsiv = `arsiv:${karma(temel)}#${n}`;
    kayit.satir.arsiv_anahtar = kayit.arsiv;
    kayit.satirNo = r.satirNo;
    out.kayitlar.push(kayit);
  }
  return out;
}

/* Tekrar kontrolü: zaten aktarılmış (aynı arşiv anahtarı) veya aynı şantiye, cari, tarih ve tutarla kayıtlı olanları işaretler.
   mevcut: { cari_hareketleri, bordro, vergi_odemeleri, cariler } ; kayitlar yerinde değişir (k.durum = 'yeni' | 'aktarilmis' | 'tekrar') */
export function tekrarIsaretle(kayitlar, mevcut) {
  const anahtarlar = new Set([...(mevcut.cari_hareketleri || []), ...(mevcut.bordro || []), ...(mevcut.vergi_odemeleri || [])].map(x => x.arsiv_anahtar).filter(Boolean));
  const cariAd = new Map((mevcut.cariler || []).map(c => [c.id, sade(c.ad)]));
  const imza = (tablo, s, cari) => tablo === 'cari_hareketleri' ? ['c', s.santiye_id, cari, s.tarih, Number(s.tutar).toFixed(2), s.tur === 'borc' ? 'b' : 'o'].join('|')
    : tablo === 'bordro' ? ['b', s.santiye_id, s.ay, sade(s.ad), Number(s.asgari_tutar).toFixed(2)].join('|')
      : ['v', s.santiye_id, s.vade, Number(s.ana_tutar).toFixed(2)].join('|');
  const gorulen = new Set([
    ...(mevcut.cari_hareketleri || []).map(h => imza('cari_hareketleri', h, cariAd.get(h.cari_id))),
    ...(mevcut.bordro || []).map(b => imza('bordro', b)),
    ...(mevcut.vergi_odemeleri || []).map(v => imza('vergi_odemeleri', v)),
  ]);
  for (const k of kayitlar) {
    if (anahtarlar.has(k.arsiv)) { k.durum = 'aktarilmis'; continue; }
    const i = imza(k.tablo, k.satir, sade(k.cariAd));
    k.durum = gorulen.has(i) ? 'tekrar' : 'yeni';
    gorulen.add(i);
    anahtarlar.add(k.arsiv);
  }
  return kayitlar;
}

/* Aktarım özeti: tabloya göre sayı ve toplam, yeni açılacak cariler */
export function ozet(kayitlar, cariler = []) {
  const var_ = new Set(cariler.map(c => sade(c.ad)));
  const o = { cari_hareketleri: { adet: 0, tutar: 0 }, bordro: { adet: 0, tutar: 0 }, vergi_odemeleri: { adet: 0, tutar: 0 }, yeniCariler: [], tekrar: 0, aktarilmis: 0 };
  const yeni = new Map();
  for (const k of kayitlar) {
    if (k.durum === 'aktarilmis') { o.aktarilmis++; continue; }
    if (k.durum === 'tekrar' && !k.secili) { o.tekrar++; continue; }
    if (k.secili === false) continue;
    const t = o[k.tablo]; t.adet++;
    t.tutar = Math.round((t.tutar + Number(k.satir.tutar ?? k.satir.asgari_tutar ?? (k.satir.ana_tutar + k.satir.gecikme + k.satir.komisyon))) * 100) / 100;
    if (k.cariAd && !var_.has(sade(k.cariAd)) && !yeni.has(sade(k.cariAd))) yeni.set(sade(k.cariAd), k.cariAd);
  }
  o.yeniCariler = [...yeni.values()].sort((a, b) => a.localeCompare(b, 'tr'));
  return o;
}

/* Dosya adından şantiye tahmini: adı dosya adında geçen ilk şantiye */
export function santiyeTahmin(dosyaAdi, santiyeler) {
  const d = sade(dosyaAdi);
  const es = santiyeler.map(s => ({ s, k: sade(s.ad).split(' ').filter(w => w.length >= 4) })).filter(x => x.k.some(w => d.includes(w)));
  return es.length === 1 ? es[0].s.id : null;
}
