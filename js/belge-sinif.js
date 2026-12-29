// Belge türü sınıflandırması: saf fonksiyonlar (DOM, ağ, saat yok).
import { sadelestir as n } from './belge.js';
import { ekstreMi } from './ekstre.js';

export const SINIFLAR = {
  ekstre: 'Kart ekstresi',
  dekont: 'Dekont',
  fatura: 'Fatura',
  resmi: 'Vergi / SGK',
  diger: 'Diğer belge',
};

// Veritabanının izin verdiği türler
export const BELGE_TURU = {
  ekstre: 'ekstre',
  dekont: 'dekont',
  fatura: 'fatura',
  resmi: 'diger',
  diger: 'diger',
};

// Kelime sınırı: harf ve rakam dışındaki karakterler (_, -, . dahil) sınır sayılır
const kel = desen => new RegExp(`(?:^|[^a-z0-9])(?:${desen})(?=$|[^a-z0-9])`);
const herhangibiri = liste => s => liste.some(r => r.test(s));

const EKSTRE_SON_ODEME = kel('son[\\s_.-]+odeme[\\s_.-]+tarihi');
const EKSTRE_ASGARI = kel('asgari');
const EKSTRE_BASLIK = herhangibiri([
  kel('kesim[\\s_.-]+tarihi'),
  kel('hesap[\\s_.-]+ozet(?:i|iniz|leri)?'),
  kel('ekstre[\\s_.-]+tarihi'),
  kel('donem[\\s_.-]+borc(?:u|unuz)?'),
]);
const EKSTRE_AD_KONU = herhangibiri([
  kel('ekstre(?:si|niz|ler[a-z]*|yi|sini|ye|de|den)?'),
  kel('hesap[\\s_.-]+ozet(?:i|iniz|leri)?'),
]);
const CARI_VAR = kel('cari');

const RESMI_GUCLU = herhangibiri([
  kel('tahakkuk(?:u|lar[a-z]*)?'),
  kel('vergi[\\s_.-]+levhasi'),
  kel('prim[\\s_.-]+borc(?:u|unuz)?'),
  kel('e[-_\\s]+tebligat(?:i|lar[a-z]*)?'),
  kel('muhtasar'),
  kel('kgecici'),
  kel('kdv1'),
  kel('kdv2'),
]);
const RESMI_ZAYIF = herhangibiri([
  kel('sgk'),
  kel('beyanname(?:si|ler[a-z]*|yi|sini)?'),
]);

const FATURA_KESIN = herhangibiri([
  kel('fatura[\\s_.-]+no'),
  kel('ettn'),
]);
const FATURA_METIN = herhangibiri([
  kel('e[-_\\s]+fatura(?:si|niz|lar[a-z]*)?'),
  kel('e[-_\\s]+arsiv'),
]);
const FATURA_AD_KONU = herhangibiri([
  kel('fatura(?:si|niz|lar[a-z]*|sini|yi|ya|da|dan)?'),
  kel('einvoice'),
  kel('e[-_\\s]+arsiv'),
]);

const DEKONT_ISARET = herhangibiri([
  kel('dekont(?:u|unuz|lar[a-z]*|udur|unu|ta|tan)?'),
  kel('islem[\\s_.-]+tutari'),
  kel('havale(?:si|ler[a-z]*)?'),
  kel('eft'),
  kel('fast'),
  kel('alici[\\s_.-]+iban'),
  kel('gonderen'),
  kel('sorgu[\\s_.-]+no'),
  kel('makbuz(?:u|unuz|lar[a-z]*|unu|da|dan)?'),
]);
const DEKONT_AD = herhangibiri([
  kel('dekont(?:u|unuz|lar[a-z]*|udur|unu|ta|tan)?'),
  kel('makbuz(?:u|unuz|lar[a-z]*|unu|da|dan)?'),
]);

// Türkçe para biçimi (ör. 1.234,56 veya 250,00)
const PARA_BICIMI = /(?:^|[^\d])(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?!\d)/;

const gecerliSinif = s => typeof s === 'string' && Object.hasOwn(SINIFLAR, s);
const tutarVarMi = t => t !== null && t !== undefined && t !== '' && Number.isFinite(Number(t)) && Number(t) !== 0;

function guvenliEkstreMi(metin) {
  try { return Boolean(ekstreMi(metin)); } catch { return false; }
}

export function belgeSinifla(girdi = {}) {
  const { metin = '', ad = '', konu = '', beklenen = '', tutar = null } = girdi || {};
  const hamMetin = String(metin ?? '');
  const m = n(hamMetin);
  const a = n(ad);
  const k = n(konu);
  const ak = [a, k].filter(Boolean).join(' ');
  const metinVar = m.length > 0;
  const tutarVar = tutarVarMi(tutar);

  // 1. Kart ekstresi
  if (metinVar && guvenliEkstreMi(hamMetin)) {
    return { sinif: 'ekstre', neden: 'Metin kart ekstresi olarak tanındı' };
  }
  if (metinVar && !DEKONT_AD(m) && EKSTRE_SON_ODEME.test(m) && EKSTRE_ASGARI.test(m) && EKSTRE_BASLIK(m)) {
    return { sinif: 'ekstre', neden: 'Metinde kart ekstresi başlıkları var' };
  }
  if (beklenen === 'ekstre') {
    return { sinif: 'ekstre', neden: 'Ekstre olarak yüklendi' };
  }
  if (ak && EKSTRE_AD_KONU(ak) && !CARI_VAR.test(ak)) {
    return { sinif: 'ekstre', neden: 'Ad veya konuda ekstre geçiyor' };
  }

  const metinDekont = metinVar && DEKONT_ISARET(m) && (tutarVar || PARA_BICIMI.test(m));
  const adDekont = Boolean(a) && DEKONT_AD(a);
  const dekontKazanir = metinDekont || adDekont;

  // 2. Vergi / SGK
  if ((metinVar && RESMI_GUCLU(m) && !dekontKazanir) || (ak && RESMI_GUCLU(ak) && !adDekont)) {
    return { sinif: 'resmi', neden: 'Vergi veya SGK anahtar sözcüğü var' };
  }
  if (((metinVar && RESMI_ZAYIF(m)) || (ak && RESMI_ZAYIF(ak))) && !dekontKazanir) {
    return { sinif: 'resmi', neden: 'SGK veya beyanname geçiyor' };
  }

  // 3. Fatura
  if (metinVar && FATURA_KESIN(m)) {
    return { sinif: 'fatura', neden: 'Metinde fatura numarası veya ETTN var' };
  }
  if (((metinVar && FATURA_METIN(m)) || (ak && FATURA_AD_KONU(ak))) && !dekontKazanir) {
    return { sinif: 'fatura', neden: metinVar && FATURA_METIN(m) ? 'Metinde e-fatura veya e-arşiv geçiyor' : 'Ad veya konuda fatura geçiyor' };
  }

  // 4. Dekont
  if (metinDekont) {
    return { sinif: 'dekont', neden: 'Metinde dekont işareti ve tutar var' };
  }
  if (adDekont) {
    return { sinif: 'dekont', neden: 'Dosya adında dekont veya makbuz geçiyor' };
  }

  // 5-6. Kalan durumlar
  if (!metinVar && tutarVar) {
    return { sinif: 'dekont', neden: 'Metin yok, tutar ipucu var' };
  }
  return { sinif: 'diger', neden: metinVar ? 'Belge türü tanınmadı' : 'Yeterli ipucu yok' };
}

export function kutuSinifi(k) {
  try {
    if (!k || typeof k !== 'object') return 'diger';
    if (k.tur !== 'dosya') return 'dekont';

    const t = k.taslak && typeof k.taslak === 'object' ? k.taslak : {};
    if (gecerliSinif(t.sinif_elle)) return t.sinif_elle;
    if (t.ekstre || t.durum_listesi) return 'ekstre';
    if (gecerliSinif(t.sinif)) return t.sinif;

    const ad = typeof k.dosya_adi === 'string' ? k.dosya_adi : '';
    const neden = typeof k.neden === 'string' ? k.neden : '';
    const konu = neden.startsWith('E-posta: ') ? neden.slice('E-posta: '.length).trim() : '';
    const beklenen = typeof t.beklenen === 'string' ? t.beklenen : '';
    const oneri = t.oneri && typeof t.oneri === 'object' ? t.oneri : null;
    const tutar = oneri ? oneri.tutar : null;

    const adKonuSinif = belgeSinifla({ ad, konu, beklenen, tutar: null }).sinif;
    if (adKonuSinif !== 'diger') return adKonuSinif;

    // Eski e-posta kayıtlarında metin saklanmadığı için referanssız tutar dekont sayılmaz
    if (konu && tutarVarMi(tutar) && !oneri?.referans_no) return 'diger';

    return belgeSinifla({ ad, konu, beklenen, tutar }).sinif;
  } catch {
    return 'diger';
  }
}

export function sinifSayilari(liste) {
  const s = { ekstre: 0, dekont: 0, fatura: 0, resmi: 0, diger: 0 };
  if (!Array.isArray(liste)) return s;
  for (const k of liste) {
    if (k && k.durum === 'onay_bekliyor') {
      const sinif = kutuSinifi(k);
      s[gecerliSinif(sinif) ? sinif : 'diger'] += 1;
    }
  }
  return s;
}
