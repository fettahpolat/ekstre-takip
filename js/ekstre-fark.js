// Ekstre karşılaştırma, bilinmeyen başlık ayıklama ve güvenli okuma günlüğü (saf modül)
import { sadelestir } from './belge.js';

const ALANLAR = [
  ['kesim_tarihi', 'Hesap kesim tarihi', 'tarih'],
  ['son_odeme_tarihi', 'Son ödeme tarihi', 'tarih'],
  ['donem_borcu', 'Dönem borcu', 'para'],
  ['asgari_tutar', 'Asgari tutar', 'para'],
  ['nakit_tutar', 'Nakit tutar', 'para'],
  ['faizsiz_tutar', 'Faizsiz tutar', 'para'],
  ['gercek_faiz', 'Faiz', 'para'],
  ['gercek_kkdf', 'KKDF', 'para'],
  ['gercek_bsmv', 'BSMV', 'para'],
  ['gercek_ucret', 'Ücret', 'para'],
];

const BILINEN_ETIKETLER = [
  'hesap kesim tarihi',
  'son odeme tarihi',
  'donem borcu',
  'toplam donem borcu',
  'odenmesi gereken asgari',
  'asgari',
  'onceki donem hesap ozeti borcu',
  'donem ici harcamalar',
  'donem ici odemeler',
  'bir sonraki ay',
  'musteri limiti',
  'kart limiti',
  'nakit cekim limiti',
  'kart numarasi',
  'musteri numarasi',
  'otomatik odeme talimati',
  'kalan toplam taksit tutari',
  'akdi faiz',
  'gecikme faiz',
  'worldpuan',
];

const KISISEL_RE =
  /\b(?:mah|sok|cad|bulvar|apt|daire|kat|no|sn|sayin|adres|ad|soyad|tel|tc|vkn|iban|e[- ]posta)\b/;

const TABLO_BASLIK_RE = /\bislem tarihi\b/;
const TARIH_BASLIK_RE = /^tarih\b.*\b(?:aciklama|tutar|islem)\b/;
const TARIH_SATIR_RE = /^(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}-\d{2}-\d{2})\s+\S/;

const AY_AD =
  '(?:ocak|[şs][uü]bat|mart|n[iİı]san|may[iİı]s|haz[iİı]ran|temmuz|a[ğg]ustos|eyl[üu]l|ek[iİı]m|kas[iİı]m|aral[iİı]k|oca|[şs][uü]b|mar|n[iİı]s|may|haz|tem|a[ğg]u|eyl|ek[iİı]|kas|ara)';
const TARIH_PARCA =
  `(?<![\\d*])\\d{1,2}[./-]\\d{1,2}[./-](?:19|20)\\d{2}(?![\\d*])|` +
  `(?<![\\d*])(?:19|20)\\d{2}[./-]\\d{1,2}[./-]\\d{1,2}(?![\\d*])|` +
  `(?<![\\p{L}\\d])(?:\\d{1,2}\\s+)?${AY_AD}\\.?\\s+(?:19|20)\\d{2}(?![\\d*])`;
const TUTAR_PARCA =
  '(?<![\\d*])(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{1,3}(?:,\\d{3})+\\.\\d{1,2}|\\d+[,.]\\d{2})(?![\\d*]|[.,]\\d)';
const GRUP_DEVAM =
  ` (?!\\d{1,2}[./-]\\d{1,2}[./-](?:19|20)\\d{2}\\b)` +
  `(?!(?:19|20)\\d{2}[./-]\\d{1,2}[./-]\\d{1,2}\\b)` +
  `(?!\\d{1,2}\\s+${AY_AD}\\.?\\s+(?:19|20)\\d{2}\\b)` +
  `(?!\\d+[,.]\\d)[\\d*]+`;
const MASKE_RE = new RegExp(`(${TARIH_PARCA}|${TUTAR_PARCA})|([\\d*]+(?:${GRUP_DEVAM})*)`, 'giu');

function kurus(v) {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

function tarihNorm(v) {
  if (v == null || v === '') return null;
  return String(v).trim().slice(0, 10) || null;
}

function sadeNorm(s) {
  return sadelestir(String(s ?? '')).replace(/\s+/g, ' ').trim();
}

function satirAnahtar(s) {
  const taksitNo = s?.taksit?.no ?? s?.taksit_no ?? '';
  const taksitAdet = s?.taksit?.adet ?? s?.taksit_adet ?? '';
  return [
    tarihNorm(s?.islem_tarihi) ?? '',
    sadeNorm(s?.aciklama),
    kurus(s?.tutar) ?? 0,
    s?.alacak ? 1 : 0,
    taksitNo,
    taksitAdet,
  ].join('\x1f');
}

function satirCokluKumeFarki(yeniSatirlar, eskiSatirlar) {
  const sayac = new Map();
  for (const s of eskiSatirlar) {
    const k = satirAnahtar(s);
    sayac.set(k, (sayac.get(k) || 0) - 1);
  }
  for (const s of yeniSatirlar) {
    const k = satirAnahtar(s);
    sayac.set(k, (sayac.get(k) || 0) + 1);
  }
  let yeni = 0;
  let eksik = 0;
  for (const d of sayac.values()) {
    if (d > 0) yeni += d;
    else if (d < 0) eksik += -d;
  }
  return { yeni, eksik };
}

export function ekstreFarki(ekstre, mevcut) {
  const y = ekstre || {};
  const e = mevcut || {};
  const farklar = [];

  for (const [alan, ad, tip] of ALANLAR) {
    if (tip === 'tarih') {
      const yeniT = tarihNorm(y[alan]);
      if (yeniT == null) continue;
      const eskiT = tarihNorm(e[alan]);
      if (eskiT !== yeniT) {
        farklar.push({ alan, ad, tip, eski: eskiT, yeni: yeniT });
      }
    } else {
      const yeniK = kurus(y[alan]);
      if (yeniK == null) continue;
      const eskiK = kurus(e[alan]);
      if (eskiK == null && yeniK === 0) continue;
      if (eskiK !== yeniK) {
        farklar.push({
          alan,
          ad,
          tip,
          eski: eskiK == null ? null : eskiK / 100,
          yeni: yeniK / 100,
        });
      }
    }
  }

  const yeniBanka = y.ek?.banka;
  if (yeniBanka && Array.isArray(yeniBanka.satirlar)) {
    const eskiBanka = e.ek?.banka;
    if (!eskiBanka) {
      farklar.push({
        alan: 'banka',
        ad: 'Banka özeti',
        tip: 'metin',
        eski: 'yok',
        yeni: `${yeniBanka.satirlar.length} satır`,
      });
    } else {
      const eskiSatirlar = Array.isArray(eskiBanka.satirlar) ? eskiBanka.satirlar : [];
      const { yeni, eksik } = satirCokluKumeFarki(yeniBanka.satirlar, eskiSatirlar);
      if (yeni > 0 || eksik > 0) {
        farklar.push({
          alan: 'satirlar',
          ad: 'Ekstre satırları',
          tip: 'metin',
          eski: `${eskiSatirlar.length} satır`,
          yeni: `${yeniBanka.satirlar.length} satır (${yeni} yeni, ${eksik} eksik)`,
        });
      }
    }
  }

  return { ayni: farklar.length === 0, farklar };
}

export function eksikKayitlar(oneri) {
  const say = (liste) => (Array.isArray(liste) ? liste.filter((x) => !x?.mukerrer).length : 0);
  const islem = say(oneri?.islemler);
  const odeme = say(oneri?.odemeler);
  const iade = say(oneri?.iadeler);
  return { islem, odeme, iade, toplam: islem + odeme + iade };
}

export function tekrarSonucu(oneri) {
  if (!oneri?.mevcutEkstre) return null;
  const { ayni, farklar } = ekstreFarki(oneri.ekstre, oneri.mevcutEkstre);
  const eksik = eksikKayitlar(oneri);
  const limitFarkli = Boolean(oneri.limitFarki);
  const tamam = ayni && eksik.toplam === 0 && !limitFarkli;

  const donem =
    oneri.ekstre?.donem ||
    oneri.mevcutEkstre?.donem ||
    tarihNorm(oneri.ekstre?.kesim_tarihi)?.slice(0, 7) ||
    tarihNorm(oneri.mevcutEkstre?.kesim_tarihi)?.slice(0, 7) ||
    '';
  const bas = donem ? `Ekstre zaten kayıtlı (${donem})` : 'Ekstre zaten kayıtlı';

  let metin;
  if (tamam) {
    metin = `${bas}: karşılaştırıldı, fark yok`;
  } else {
    const parcalar = [];
    if (farklar.length > 0) parcalar.push(`${farklar.length} alan farklı`);
    if (eksik.toplam > 0) parcalar.push(`${eksik.toplam} kayıt eksik`);
    if (limitFarkli) parcalar.push('limit farklı');
    metin = `${bas}: ${parcalar.join(', ')}`;
  }

  return { tamam, farklar, eksik, metin };
}

export function taninmayanAlanlar(metin) {
  if (typeof metin !== 'string' || !metin) return [];
  const sonuc = [];
  const gorulen = new Set();

  for (const ham of metin.split(/\r?\n/)) {
    const satir = ham.trim();
    if (!satir) continue;
    const sadeSatir = sadeNorm(satir);

    if (!satir.includes(':') && (TABLO_BASLIK_RE.test(sadeSatir) || TARIH_BASLIK_RE.test(sadeSatir))) {
      break;
    }
    if (TARIH_SATIR_RE.test(satir)) break;

    const idx = satir.indexOf(':');
    if (idx === -1) continue;

    const etiket = satir.slice(0, idx).replace(/\s+/g, ' ').trim();
    if (etiket.length < 3 || etiket.length > 60 || /\d/.test(etiket)) continue;

    const sade = sadeNorm(etiket);
    if (!sade || gorulen.has(sade)) continue;
    if (BILINEN_ETIKETLER.some((b) => sade.startsWith(b))) continue;
    if (KISISEL_RE.test(sade)) continue;

    gorulen.add(sade);
    sonuc.push(etiket);
  }

  return sonuc;
}

export function maskele(s) {
  if (s == null) return '';
  return String(s).replace(MASKE_RE, (eslesen, korunan, aday) => {
    if (korunan) return korunan;
    return aday.replace(/ /g, '').length >= 4 ? '####' : eslesen;
  });
}

export function ekstreLoglari(a) {
  if (!a) return [];
  const banka = String(a.banka ?? '').trim() || 'banka bilinmiyor';
  const loglar = [];

  if (Array.isArray(a.eksik) && a.eksik.length > 0) {
    loglar.push({
      baslik: `Ekstre okuma (${banka}): bulunamayan alanlar`,
      aciklama: a.eksik.map((x) => maskele(x)).join(', '),
      oncelik: 'yuksek',
    });
  }

  if (Array.isArray(a.taninmayan) && a.taninmayan.length > 0) {
    loglar.push({
      baslik: `Ekstre okuma (${banka}): anlaşılamayan satırlar`,
      aciklama: a.taninmayan.slice(0, 10).map((x) => maskele(String(x).trim())).join(' | '),
      oncelik: 'yuksek',
    });
  }

  if (Array.isArray(a.yersiz) && a.yersiz.length > 0) {
    loglar.push({
      baslik: `Ekstre okuma (${banka}): sistemde yeri olmayan bilgiler`,
      aciklama: a.yersiz.map((x) => maskele(x)).join(', '),
      oncelik: 'orta',
    });
  }

  return loglar;
}

export function yeniLoglar(loglar, istekler) {
  if (!Array.isArray(loglar) || loglar.length === 0) return [];
  const acik = new Set();
  for (const i of istekler || []) {
    if (i && (i.durum === 'acik' || i.durum === 'yapiliyor')) {
      acik.add(`${i.baslik ?? ''}\x1f${i.aciklama ?? ''}`);
    }
  }
  return loglar.filter((l) => !acik.has(`${l.baslik ?? ''}\x1f${l.aciklama ?? ''}`));
}
