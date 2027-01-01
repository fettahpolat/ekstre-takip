import { sadelestir } from './belge.js';
import { tutarBul } from './engine.js';

const GECERLI_YONLER = new Set(['gelen', 'giden', 'sistem']);
const GECERLI_TURLER = new Set([
  'metin',
  'belge',
  'resim',
  'video',
  'ses',
  'cikartma',
  'konum',
  'kisi',
  'arama',
  'silindi',
  'sistem',
]);

const TUR_ETIKETLERI = {
  metin: '',
  belge: 'Belge',
  resim: 'Fotoğraf',
  video: 'Video',
  ses: 'Sesli mesaj',
  cikartma: 'Çıkartma',
  konum: 'Konum',
  kisi: 'Kişi',
  arama: 'Arama',
  silindi: 'Bu mesaj silindi',
  sistem: '',
};

const AYLAR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const ISO_DESEN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/;

const TR_BICIM = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Istanbul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// Hızlı dilimleme yolu destekleniyorsa tek format() çağrısı yeterlidir (24.000+ mesajda hızlı).
const HIZLI_BICIM =
  TR_BICIM.format(new Date('2026-01-01T21:00:00Z')) === '2026-01-02 00:00';

const URL_DESEN = /https?:\/\/[^\s<>]+/gi;
const KELIME_KAR = /[\p{L}\p{N}]/u;
const BICIM_TIPI = { '*': 'kalin', _: 'egik', '~': 'cizili' };
const SON_NOKTALAMA = new Set([
  '.',
  ',',
  ';',
  ':',
  '!',
  '?',
  '>',
  '\'',
  '"',
  '»',
  '”',
  '’',
  '*',
  '~',
]);

/** Yazılan numarayı tek biçime çevirir: + ve ülke kodu. Başında kod yoksa Türkiye sayılır. Numara değilse null. */
export function telefonDuzelt(metin) {
  const ham = String(metin ?? '').trim();
  if (!ham || /[^\d\s().+/-]/.test(ham)) return null;
  let n = ham.replace(/\D/g, '');
  if (ham.startsWith('+')) { /* ülke kodu yazılmış */ } else if (n.startsWith('00')) n = n.slice(2);
  else if (/^0[1-9]\d{9}$/.test(n)) n = `90${n.slice(1)}`;
  else if (/^[2-5]\d{9}$/.test(n)) n = `90${n}`;
  else if (!/^90\d{10}$/.test(n)) return null;
  return /^[1-9]\d{7,14}$/.test(n) ? `+${n}` : null;
}

/** Okunur yazılış: Türkiye numarası 3-3-2-2 ayrılır, öteki ülkeler olduğu gibi kalır. */
export function telefonYaz(telefon) {
  return String(telefon || '').replace(/^\+90(\d{3})(\d{3})(\d{2})(\d{2})$/, '+90 $1 $2 $3 $4');
}

function zamanMs(iso) {
  if (typeof iso !== 'string') return null;
  const m = ISO_DESEN.exec(iso);
  if (!m) return null;

  const yil = Number(m[1]);
  const ay = Number(m[2]);
  const gun = Number(m[3]);
  const saat = Number(m[4]);
  const dak = Number(m[5]);
  const san = m[6] ? Number(m[6]) : 0;

  if (ay < 1 || ay > 12 || gun < 1 || gun > 31 || saat > 23 || dak > 59 || san > 59) {
    return null;
  }
  const kontrol = new Date(Date.UTC(yil, ay - 1, gun));
  if (
    kontrol.getUTCFullYear() !== yil ||
    kontrol.getUTCMonth() !== ay - 1 ||
    kontrol.getUTCDate() !== gun
  ) {
    return null;
  }

  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function yerelZamanMs(ms) {
  const d = new Date(ms);
  if (HIZLI_BICIM) {
    const s = TR_BICIM.format(d);
    return { tarih: s.slice(0, 10), saat: s.slice(11, 16) };
  }

  let yil = '';
  let ay = '';
  let gun = '';
  let saat = '';
  let dak = '';
  for (const p of TR_BICIM.formatToParts(d)) {
    if (p.type === 'year') yil = p.value;
    else if (p.type === 'month') ay = p.value;
    else if (p.type === 'day') gun = p.value;
    else if (p.type === 'hour') saat = p.value === '24' ? '00' : p.value;
    else if (p.type === 'minute') dak = p.value;
  }
  return { tarih: `${yil}-${ay}-${gun}`, saat: `${saat}:${dak}` };
}

/**
 * ISO zaman damgasını Türkiye saatine (Europe/Istanbul) çevirir.
 * @param {string} iso
 * @returns {{ tarih: string, saat: string }}
 */
export function yerelZaman(iso) {
  const ms = zamanMs(iso);
  if (ms === null) {
    throw new Error(`Geçersiz zaman: ${iso}`);
  }
  return yerelZamanMs(ms);
}

/**
 * Sohbet paketinin yapısını denetler; bozuksa Türkçe Error atar.
 * @param {object} p
 * @returns {{ adet: number, ilk: string|null, son: string|null, belge: number, eksikDosya: number }}
 */
export function paketDenetle(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) {
    throw new Error('Paket geçerli bir nesne değil.');
  }
  if (p.surum !== 1) {
    throw new Error(`Desteklenmeyen paket sürümü: ${p.surum} (beklenen: 1).`);
  }
  if (!p.sohbet || typeof p.sohbet !== 'object' || Array.isArray(p.sohbet)) {
    throw new Error('Paket içinde sohbet bilgisi eksik.');
  }
  if (typeof p.sohbet.kimlik !== 'string' || !p.sohbet.kimlik.trim()) {
    throw new Error('Sohbet kimliği boş olamaz.');
  }
  if (typeof p.sohbet.ad !== 'string' || !p.sohbet.ad.trim()) {
    throw new Error('Sohbet adı boş olamaz.');
  }
  if (!Array.isArray(p.mesajlar)) {
    throw new Error('Paket içindeki mesajlar alanı dizi olmalıdır.');
  }

  let ilkMs = null;
  let sonMs = null;
  let belge = 0;
  let eksikDosya = 0;

  for (let i = 0; i < p.mesajlar.length; i++) {
    const m = p.mesajlar[i];
    const no = i + 1;

    if (!m || typeof m !== 'object' || Array.isArray(m)) {
      throw new Error(`${no}. mesaj geçerli bir nesne değil.`);
    }

    const kimlik =
      typeof m.kimlik === 'string'
        ? m.kimlik.trim()
        : typeof m.kimlik === 'number' && Number.isFinite(m.kimlik)
          ? String(m.kimlik)
          : '';
    if (!kimlik) {
      throw new Error(`${no}. mesajda kimlik eksik.`);
    }
    if (!GECERLI_YONLER.has(m.yon)) {
      throw new Error(`${no}. mesajda bilinmeyen yön: ${m.yon}.`);
    }
    if (!GECERLI_TURLER.has(m.tur)) {
      throw new Error(`${no}. mesajda bilinmeyen tür: ${m.tur}.`);
    }

    const ms = zamanMs(m.zaman);
    if (ms === null) {
      throw new Error(`${no}. mesajda geçersiz zaman: ${m.zaman}.`);
    }

    if (ilkMs === null || ms < ilkMs) ilkMs = ms;
    if (sonMs === null || ms > sonMs) sonMs = ms;

    if (m.ek && typeof m.ek === 'object') {
      belge++;
      if (m.ek.var === false) eksikDosya++;
    }
  }

  return {
    adet: p.mesajlar.length,
    ilk: ilkMs === null ? null : yerelZamanMs(ilkMs).tarih,
    son: sonMs === null ? null : yerelZamanMs(sonMs).tarih,
    belge,
    eksikDosya,
  };
}

/**
 * Paketteki mesajları zamana göre sıralayıp veritabanı satırlarına çevirir.
 * @param {object} p
 * @param {string|number} sohbetId
 * @returns {Array<object>}
 */
export function satirlar(p, sohbetId) {
  paketDenetle(p);

  const ad = p.sohbet.ad;
  const sirali = p.mesajlar
    .map((m, idx) => ({ m, idx, ms: zamanMs(m.zaman) }))
    .sort((a, b) => a.ms - b.ms || a.idx - b.idx);

  let oncekiMs = null;
  let ayniSira = 0;

  return sirali.map(({ m, ms }) => {
    if (ms === oncekiMs) {
      ayniSira++;
    } else {
      oncekiMs = ms;
      ayniSira = 0;
    }

    const { tarih, saat } = yerelZamanMs(ms);
    const gonderen =
      m.yon === 'giden'
        ? 'Ben'
        : m.yon === 'sistem'
          ? '—'
          : (typeof m.gonderen === 'string' && m.gonderen.trim()) || ad;

    const metin = typeof m.metin === 'string' ? m.metin : '';
    const ek = m.ek && typeof m.ek === 'object' ? m.ek : null;
    const ekAdi = ek && typeof ek.ad === 'string' && ek.ad ? ek.ad : null;

    const tutar = m.tur === 'kisi' ? null : tekTutar(tutarBul(metin || ''));   // kişi kartındaki telefon tutar sanılmasın

    const araKaynak = [gonderen, metin, ekAdi].filter(Boolean).join(' ');
    const tepkiler =
      Array.isArray(m.tepkiler) && m.tepkiler.length > 0 ? m.tepkiler : null;

    return {
      sohbet_id: sohbetId,
      sohbet: ad,
      tarih,
      saat,
      gonderen,
      metin,
      ek_adi: ekAdi,
      tutar,
      ara: sadelestir(araKaynak),
      ozet: `wa:${String(m.kimlik).trim()}`,
      sira: ms * 1000 + ayniSira,
      yon: m.yon,
      tur: m.tur,
      ek,
      yanit: m.yanit && typeof m.yanit === 'object' ? m.yanit : null,
      tepkiler,
      iletildi: !!m.iletildi,
      duzenlendi: !!m.duzenlendi,
    };
  });
}

function parcaEkle(liste, tip, metin, adres) {
  if (!metin) return;
  if (tip === 'yazi' && liste.length > 0 && liste[liste.length - 1].tip === 'yazi') {
    liste[liste.length - 1].metin += metin;
    return;
  }
  if (tip === 'bag') {
    liste.push({ tip, metin, adres });
  } else {
    liste.push({ tip, metin });
  }
}

function karakterSay(metin, aranan) {
  let n = 0;
  for (let i = 0; i < metin.length; i++) {
    if (metin[i] === aranan) n++;
  }
  return n;
}

function urlSoy(ham) {
  let bitis = ham.length;
  while (bitis > 0) {
    const ch = ham[bitis - 1];
    if (SON_NOKTALAMA.has(ch)) {
      bitis--;
      continue;
    }
    const parca = ham.slice(0, bitis);
    if (ch === ')' && karakterSay(parca, ')') > karakterSay(parca, '(')) {
      bitis--;
      continue;
    }
    if (ch === ']' && karakterSay(parca, ']') > karakterSay(parca, '[')) {
      bitis--;
      continue;
    }
    if (ch === '}' && karakterSay(parca, '}') > karakterSay(parca, '{')) {
      bitis--;
      continue;
    }
    break;
  }
  return {
    url: ham.slice(0, bitis),
    kuyruk: ham.slice(bitis),
  };
}

function bicimle(parca, sonuc) {
  let duz = '';
  let i = 0;

  while (i < parca.length) {
    const ch = parca[i];
    const tip = BICIM_TIPI[ch];

    if (
      tip &&
      (i === 0 || (!KELIME_KAR.test(parca[i - 1]) && parca[i - 1] !== ch)) &&
      i + 1 < parca.length &&
      !/\s/.test(parca[i + 1]) &&
      parca[i + 1] !== ch
    ) {
      let kapanis = -1;
      for (let j = i + 1; j < parca.length; j++) {
        const c = parca[j];
        if (c === '\n') break;
        if (
          c === ch &&
          !/\s/.test(parca[j - 1]) &&
          (j + 1 === parca.length || !KELIME_KAR.test(parca[j + 1]))
        ) {
          kapanis = j;
          break;
        }
      }

      if (kapanis !== -1) {
        if (duz) {
          parcaEkle(sonuc, 'yazi', duz);
          duz = '';
        }
        parcaEkle(sonuc, tip, parca.slice(i + 1, kapanis));
        i = kapanis + 1;
        continue;
      }
    }

    duz += ch;
    i++;
  }

  if (duz) {
    parcaEkle(sonuc, 'yazi', duz);
  }
}

/**
 * WhatsApp biçimlendirmesini ve http/https bağlarını parçalara ayırır.
 * @param {string} metin
 * @returns {Array<{ tip: 'yazi'|'kalin'|'egik'|'cizili'|'bag', metin: string, adres?: string }>}
 */
export function yazilar(metin) {
  if (typeof metin !== 'string' || !metin) return [];

  const sonuc = [];
  let son = 0;
  URL_DESEN.lastIndex = 0;

  let es;
  while ((es = URL_DESEN.exec(metin)) !== null) {
    const bas = es.index;
    const ham = es[0];

    // Adresin hemen önünde harf/rakam varsa bağ sayılmaz.
    if (bas > 0 && KELIME_KAR.test(metin[bas - 1])) {
      continue;
    }

    const { url, kuyruk } = urlSoy(ham);
    const govde = url.replace(/^https?:\/\//i, '');
    if (!govde) {
      continue;
    }

    if (bas > son) {
      bicimle(metin.slice(son, bas), sonuc);
    }
    parcaEkle(sonuc, 'bag', url, url);
    if (kuyruk) {
      bicimle(kuyruk, sonuc);
    }
    son = bas + ham.length;
  }

  if (son < metin.length) {
    bicimle(metin.slice(son), sonuc);
  }

  return sonuc;
}

function oncekiGun(tarih) {
  if (typeof tarih !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tarih);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1));
  const y = String(d.getUTCFullYear()).padStart(4, '0');
  const a = String(d.getUTCMonth() + 1).padStart(2, '0');
  const g = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${a}-${g}`;
}

function gunYazisi(tarih, bugun, dun) {
  if (bugun && tarih === bugun) return 'Bugün';
  if (dun && tarih === dun) return 'Dün';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tarih);
  if (!m) return tarih || '';
  const ay = AYLAR[Number(m[2]) - 1];
  if (!ay) return tarih;
  return `${Number(m[3])} ${ay} ${Number(m[1])}`;
}

/**
 * Eskiden yeniye sıralı mesaj satırlarından gün başlıklarıyla ekran akışı üretir.
 * @param {Array<object>} liste
 * @param {string} [bugun] YYYY-AA-GG
 * @returns {Array<{ tip: 'gun', tarih: string, yazi: string } | { tip: 'mesaj', m: object, ilk: boolean }>}
 */
export function akis(liste, bugun) {
  if (!Array.isArray(liste) || liste.length === 0) return [];

  const dun = oncekiGun(bugun);
  const sonuc = [];
  let sonTarih = null;
  let oncekiYon = null;
  let oncekiGonderen = null;

  for (const m of liste) {
    if (m.tarih !== sonTarih) {
      sonTarih = m.tarih;
      oncekiYon = null;
      oncekiGonderen = null;
      sonuc.push({
        tip: 'gun',
        tarih: m.tarih,
        yazi: gunYazisi(m.tarih, bugun, dun),
      });
    }

    const ilk = m.yon !== oncekiYon || m.gonderen !== oncekiGonderen;
    sonuc.push({ tip: 'mesaj', m, ilk });
    oncekiYon = m.yon;
    oncekiGonderen = m.gonderen;
  }

  return sonuc;
}

/**
 * Saniyeyi okunabilir süre metnine çevirir (65 → '1:05').
 * @param {number} sn
 * @returns {string}
 */
export function sureYazi(sn) {
  if (typeof sn !== 'number' || !Number.isFinite(sn) || sn < 0) return '';
  const toplam = Math.floor(sn);
  const saat = Math.floor(toplam / 3600);
  const dak = Math.floor((toplam % 3600) / 60);
  const san = toplam % 60;
  const sanYazi = String(san).padStart(2, '0');
  if (saat > 0) {
    return `${saat}:${String(dak).padStart(2, '0')}:${sanYazi}`;
  }
  return `${dak}:${sanYazi}`;
}

/**
 * Mesaj türü için liste önizleme metnini döner.
 * @param {string} tur
 * @returns {string}
 */
export function turYazi(tur) {
  return Object.prototype.hasOwnProperty.call(TUR_ETIKETLERI, tur)
    ? TUR_ETIKETLERI[tur]
    : '';
}

/**
 * Sohbet listesi için kısa mesaj önizlemesi üretir.
 * @param {object} m
 * @returns {string}
 */
export function onizleme(m) {
  if (!m || typeof m !== 'object') return '';
  const temiz = typeof m.metin === 'string' ? m.metin.replace(/\s+/g, ' ').trim() : '';
  if (temiz) {
    const harfler = Array.from(temiz);
    return harfler.length > 80 ? harfler.slice(0, 80).join('') : temiz;
  }
  const ekAdi =
    (typeof m.ek_adi === 'string' && m.ek_adi.trim()) ||
    (m.ek && typeof m.ek.ad === 'string' && m.ek.ad.trim()) ||
    '';
  if (ekAdi) return ekAdi;
  return turYazi(m.tur);
}

/**
 * Metin dosyasından (WhatsApp "dışa aktar") gelen satırlara sıra no verir: dakika çözünürlüğündedir, aynı dakikadakiler dosyadaki sırayla dizilir.
 * Türkiye 2016'dan beri hep UTC+3'tür; önceki yıllarda sıra yine doğru, saat farkı en çok bir saattir.
 */
export function metinSatirlari(liste) {
  const sayac = new Map();
  return liste.map((x) => {
    const ms = Date.parse(`${x.tarih}T${x.saat || '00:00'}:00+03:00`);
    const n = sayac.get(ms) || 0;
    sayac.set(ms, n + 1);
    return { ...x, sira: ms * 1000 + n };
  });
}

/** Mesajdaki tek tutar; birden çoksa veya 1 milyar ve üstüyse (abone no, hesap no) boş. */
export const tekTutar = (l) => (l.length === 1 && l[0] < 1e9 ? l[0] : null);

const KUCUK_RESIM_DESEN = /^(.+)\.(?:jpe?g|png|webp)$/i;

/**
 * Klasör seçiminden gelen dosyaları paket.json konumlarına göre sohbet paketlerine ayırır.
 * @param {Iterable<{ name?: string, webkitRelativePath?: string }>} dosyalar
 * @returns {Array<{ kok: string, dosya: object, kucukler: Map<string, object> }>}
 */
export function paketleriAyir(dosyalar) {
  if (!dosyalar) return [];

  const paketMap = new Map();
  const kucukMap = new Map();

  for (const f of dosyalar) {
    if (!f) continue;
    const ham =
      typeof f.webkitRelativePath === 'string' && f.webkitRelativePath
        ? f.webkitRelativePath
        : typeof f.name === 'string'
          ? f.name
          : '';
    if (!ham) continue;

    const yol = ham.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!yol) continue;

    const sonBol = yol.lastIndexOf('/');
    const dizin = sonBol === -1 ? '' : yol.slice(0, sonBol);
    const ad = sonBol === -1 ? yol : yol.slice(sonBol + 1);

    if (ad.toLowerCase() === 'paket.json') {
      if (!paketMap.has(dizin)) paketMap.set(dizin, f);
      continue;
    }

    const ustBol = dizin.lastIndexOf('/');
    const sonKlasor = ustBol === -1 ? dizin : dizin.slice(ustBol + 1);
    if (sonKlasor.toLowerCase() !== 'kucuk') continue;

    const es = KUCUK_RESIM_DESEN.exec(ad);
    if (!es) continue;

    const kok = ustBol === -1 ? '' : dizin.slice(0, ustBol);
    let harita = kucukMap.get(kok);
    if (!harita) {
      harita = new Map();
      kucukMap.set(kok, harita);
    }
    harita.set(es[1], f);
  }

  if (paketMap.size === 0) return [];

  return Array.from(paketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'tr', { numeric: true }))
    .map(([kok, dosya]) => ({
      kok,
      dosya,
      kucukler: kucukMap.get(kok) || new Map(),
    }));
}

/** Sohbet listesindeki zaman: bugün saat, dün "Dün", son bir hafta gün adı, öncesi tarih. */
export function listeZamani(iso, bugun) {
  const ms = zamanMs(typeof iso === 'string' ? iso.replace(/([+-]\d{2})$/, '$1:00') : iso);
  if (ms === null) return '';
  const { tarih, saat } = yerelZamanMs(ms), fark = Math.round((Date.parse(bugun) - Date.parse(tarih)) / 864e5);
  if (fark <= 0) return saat;
  if (fark === 1) return 'Dün';
  if (fark < 7) return ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'][new Date(tarih).getUTCDay()];
  return tarih.split('-').reverse().join('.');
}

/** Listede görünecek sohbetler. sekme: tumu, okunmamis, favori, grup; kelime ad veya numarada aranır (arşivdekiler de). */
export function listeSuz(liste, { sekme = 'tumu', kelime = '', arsiv = false } = {}) {
  const k = sadelestir(kelime), no = k.replace(/\D/g, '').replace(/^0/, '');
  if (k) return liste.filter(s => sadelestir(s.ad || '').includes(k) || (no.length >= 3 && (s.telefon || '').includes(no)));
  return liste.filter(s => Boolean(s.arsiv) === arsiv && (arsiv || sekme === 'tumu' || (sekme === 'okunmamis' ? Boolean(s.okunmamis) : sekme === 'favori' ? s.favori : s.tur === 'grup')));
}

/** WhatsApp'ı bu kişiye yazılmış hazır mesajla açan bağ; telefon yoksa kişi WhatsApp'ta seçilir. Mesajı kullanıcı WhatsApp'tan gönderir. */
export function waBagi(telefon, metin = '') {
  return `https://wa.me/${String(telefon || '').replace(/\D/g, '')}${metin ? `?text=${encodeURIComponent(metin)}` : ''}`;
}

/** Yanıtlanan mesaj, WhatsApp'ın alıntı biçimiyle (> ) yazının üstüne eklenir. */
export function yanitliMetin(yanit, metin) {
  const a = yanit ? onizleme(yanit).slice(0, 160) : '';
  return a ? `> ${a}\n${metin}` : metin;
}

/** Sohbeti WhatsApp'ın "Sohbeti dışa aktar" dosyasının biçiminde yazar. */
export function disaAktar(mesajlar) {
  return mesajlar.map(m => {
    const govde = m.tur === 'silindi' ? 'Bu mesaj silindi' : [m.ek?.ad ? `<ekli: ${m.ek.ad}>` : '', m.metin || ''].filter(Boolean).join(' ') || turYazi(m.tur);
    return `[${String(m.tarih).split('-').reverse().join('.')} ${m.saat || '00:00'}] ${m.yon === 'sistem' ? '' : `${m.gonderen}: `}${govde}`;
  }).join('\n') + '\n';
}
