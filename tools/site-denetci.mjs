#!/usr/bin/env node
// Site denetçisi: sitenin geçici bir kopyasını uydurma kayıtlarla başsız Chrome'da gezer, hata arar (Node 24+).
// Canlı kayıtlara bağlanmaz, siteyi değiştirmez; yalnız rapor yazar. Kullanım: docs/SITE_DENETCISI.md

import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VARSAYILAN_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const VARSAYILAN_MODEL = 'qwen3-coder:30b';
const VARSAYILAN_SURE_SN = 240;
const OLLAMA_ADRESI = 'http://127.0.0.1:11434';
const BOS_CONFIG = "export const SUPABASE_URL='';export const SUPABASE_KEY='';";
const HARIC_KLASORLER = new Set(['.git', 'node_modules', 'tests', 'docs']);
const YASAKLI_DUGME_DESENI = /(?<![a-zçğıöşü])(sil|kaldır|geri\s+al|çıkış|indir|gönder|temizle|sıfırla)/u;

const MIME_TURLERI = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const GORUNUMLER = [
  { ad: 'standart', genislik: 1280, yukseklik: 800, mobil: false, duzen: 'standart' },
  { ad: 'masaustu', genislik: 1280, yukseklik: 800, mobil: false, duzen: 'masaustu' },
  { ad: 'telefon', genislik: 375, yukseklik: 812, mobil: true, duzen: 'standart' },
];

// --- Saf yardımcılar (ağ, DOM ve saat kullanmaz) ---

/* Kesin hata olmayan, erişilebilirlik gibi iyileştirme notları */
export const NOT_TURLERI = new Set(['etiketsiz-input']);

export function bulguAnahtari(bulgu) {
  const sayfa = String(bulgu?.sayfa ?? '').trim().replace(/\s+/g, ' ');
  const tur = String(bulgu?.tur ?? '').trim().toLowerCase();
  const metin = String(bulgu?.metin ?? '').trim().replace(/\s+/g, ' ');
  return `${sayfa}||${tur}||${metin}`;
}

export function karsilastir(onceki = [], simdiki = []) {
  const oncekiHarita = new Map();
  for (const b of Array.isArray(onceki) ? onceki : []) {
    const anahtar = bulguAnahtari(b);
    if (!oncekiHarita.has(anahtar)) oncekiHarita.set(anahtar, b);
  }
  const simdikiHarita = new Map();
  for (const b of Array.isArray(simdiki) ? simdiki : []) {
    const anahtar = bulguAnahtari(b);
    if (!simdikiHarita.has(anahtar)) simdikiHarita.set(anahtar, b);
  }

  const yeni = [];
  const suren = [];
  const giden = [];
  for (const [anahtar, b] of simdikiHarita) {
    if (oncekiHarita.has(anahtar)) suren.push(b);
    else yeni.push(b);
  }
  for (const [anahtar, b] of oncekiHarita) {
    if (!simdikiHarita.has(anahtar)) giden.push(b);
  }
  return { yeni, suren, giden };
}

export function guvenliDugme(metin) {
  const duz = String(metin ?? '').toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();
  return !YASAKLI_DUGME_DESENI.test(duz);
}

export function modelCevabiOku(metin) {
  if (typeof metin !== 'string' || !metin.trim()) return null;

  // Düşünme bloklarını ve kod çitlerini temizle
  let temiz = metin.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const cit = temiz.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (cit) temiz = cit[1].trim();

  let veri = null;
  const adaylar = [temiz];
  const ilkKose = temiz.indexOf('[');
  const sonKose = temiz.lastIndexOf(']');
  if (ilkKose !== -1 && sonKose > ilkKose) {
    adaylar.push(temiz.slice(ilkKose, sonKose + 1));
  }

  for (const aday of adaylar) {
    try {
      veri = JSON.parse(aday);
      break;
    } catch {
      // Sıradaki adayı dene
    }
  }
  if (veri === null) return null;

  let liste = null;
  if (Array.isArray(veri)) {
    liste = veri;
  } else if (veri && typeof veri === 'object') {
    const diziAlani = Object.values(veri).find((v) => Array.isArray(v));
    if (diziAlani) liste = diziAlani;
  }
  if (!liste) return null;

  const oncelikDuzelt = (deger) => {
    const k = String(deger ?? '')
      .toLocaleLowerCase('tr-TR')
      .trim()
      .replaceAll('ü', 'u')
      .replaceAll('ş', 's');
    return k === 'yuksek' || k === 'orta' || k === 'dusuk' ? k : null;
  };

  const sonuc = [];
  for (const oge of liste) {
    if (!oge || typeof oge !== 'object') continue;
    const sayfa = typeof oge.sayfa === 'string' ? oge.sayfa.trim() : '';
    const baslik = typeof oge.baslik === 'string' ? oge.baslik.trim() : '';
    const aciklama = typeof oge.aciklama === 'string' ? oge.aciklama.trim() : '';
    const oncelik = oncelikDuzelt(oge.oncelik);
    if (!sayfa || !baslik || !aciklama || !oncelik) continue;
    sonuc.push({ sayfa, baslik, aciklama, oncelik });
  }

  if (liste.length > 0 && sonuc.length === 0) return null;
  return sonuc;
}

// --- Yardımcı işlevler ---

function argumanlariOku(argv) {
  const secenek = {
    yerel: false,
    bildir: false,
    kur: false,
    kaldir: false,
    saat: 6,
    model: VARSAYILAN_MODEL,
    cikti: path.join(os.homedir(), 'Library', 'Application Support', 'muhasebe-denetci', 'rapor.md'),
    sure: VARSAYILAN_SURE_SN,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--yerel') {
      secenek.yerel = true;
    } else if (a === '--bildir' || a === '--kur' || a === '--kaldir') {
      secenek[a.slice(2)] = true;
    } else if (a === '--saat' && argv[i + 1]) {
      secenek.saat = Number(argv[++i]);
    } else if (a === '--model' && argv[i + 1]) {
      secenek.model = argv[++i];
    } else if (a.startsWith('--model=')) {
      secenek.model = a.slice('--model='.length);
    } else if (a === '--cikti' && argv[i + 1]) {
      secenek.cikti = yoluGenislet(argv[++i]);
    } else if (a.startsWith('--cikti=')) {
      secenek.cikti = yoluGenislet(a.slice('--cikti='.length));
    } else if (a === '--sure' && argv[i + 1]) {
      secenek.sure = Number(argv[++i]);
    } else if (a.startsWith('--sure=')) {
      secenek.sure = Number(a.slice('--sure='.length));
    }
  }

  if (!Number.isFinite(secenek.sure) || secenek.sure <= 0) {
    throw new Error('--sure pozitif bir saniye değeri olmalıdır.');
  }
  return secenek;
}

function yoluGenislet(yol) {
  if (yol === '~') return os.homedir();
  if (yol.startsWith('~/')) return path.join(os.homedir(), yol.slice(2));
  return path.resolve(yol);
}

function bekle(ms, sinyal) {
  return new Promise((resolve, reject) => {
    if (sinyal?.aborted) {
      reject(sinyal.reason ?? new Error('İşlem iptal edildi.'));
      return;
    }
    const z = setTimeout(() => {
      sinyal?.removeEventListener('abort', iptal);
      resolve();
    }, ms);
    const iptal = () => {
      clearTimeout(z);
      reject(sinyal.reason ?? new Error('İşlem iptal edildi.'));
    };
    sinyal?.addEventListener('abort', iptal, { once: true });
  });
}

function izinliUrlMi(hamUrl, sunucuPortu) {
  if (hamUrl.startsWith('data:') || hamUrl.startsWith('blob:')) return true;
  try {
    const u = new URL(hamUrl);
    return u.protocol === 'http:' && u.hostname === '127.0.0.1' && Number(u.port) === sunucuPortu;
  } catch {
    return false;
  }
}

// --- 1) Güvenli geçici kopya ve boş config doğrulaması ---

async function geciciKopyaHazirla(depoKoku, geciciKok) {
  const kopyaDizin = await fs.mkdtemp(path.join(geciciKok, 'site-denetci-site-'));

  await fs.cp(depoKoku, kopyaDizin, {
    recursive: true,
    filter: (kaynak) => {
      const goreli = path.relative(depoKoku, kaynak);
      if (!goreli) return true;
      return !goreli.split(path.sep).some((p) => HARIC_KLASORLER.has(p));
    },
  });

  // Asıl depo köküne asla dokunmadığımızı doğrula
  const gercekKopya = await fs.realpath(kopyaDizin);
  const gercekDepo = await fs.realpath(depoKoku);
  if (gercekKopya === gercekDepo || !gercekKopya.startsWith(geciciKok + path.sep)) {
    throw new Error('Geçici kopya yolu doğrulanamadı.');
  }

  const kopyaConfig = path.join(gercekKopya, 'js', 'config.js');
  await fs.mkdir(path.dirname(kopyaConfig), { recursive: true });
  await fs.writeFile(kopyaConfig, BOS_CONFIG, 'utf8');

  // Kopyadaki config.js gerçekten boş mu kontrol et
  const okunan = await fs.readFile(kopyaConfig, 'utf8');
  const urlEsles = okunan.match(/SUPABASE_URL\s*=\s*(['"`])(.*?)\1/);
  const keyEsles = okunan.match(/SUPABASE_KEY\s*=\s*(['"`])(.*?)\1/);
  if (
    okunan.trim() !== BOS_CONFIG ||
    !urlEsles ||
    urlEsles[2] !== '' ||
    !keyEsles ||
    keyEsles[2] !== ''
  ) {
    throw new Error('Kopyadaki js/config.js boş doğrulanamadı; denetim durduruldu.');
  }

  return gercekKopya;
}

// --- 2) Statik yerel sunucu ---

async function statikSunucuBaslat(kokDizin) {
  const gercekKok = await fs.realpath(kokDizin);

  const sunucu = http.createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Yalnız GET ve HEAD desteklenir');
        return;
      }

      const parsed = new URL(req.url || '/', 'http://127.0.0.1');
      let cozulmusYol;
      try {
        cozulmusYol = decodeURIComponent(parsed.pathname);
      } catch {
        res.writeHead(400);
        res.end('Geçersiz yol');
        return;
      }
      if (cozulmusYol.includes('\0')) {
        res.writeHead(400);
        res.end('Geçersiz yol');
        return;
      }

      const goreli = cozulmusYol.replace(/^\/+/, '') || 'index.html';
      let hedef = path.resolve(gercekKok, goreli);
      if (hedef !== gercekKok && !hedef.startsWith(gercekKok + path.sep)) {
        res.writeHead(403);
        res.end('Erişim yasak');
        return;
      }

      let durum;
      try {
        durum = await fs.stat(hedef);
        if (durum.isDirectory()) {
          hedef = path.join(hedef, 'index.html');
          durum = await fs.stat(hedef);
        }
      } catch {
        res.writeHead(404);
        res.end('Bulunamadı');
        return;
      }

      // Sembolik bağ ile kök dışına kaçışı engelle
      const gercekHedef = await fs.realpath(hedef);
      if (!gercekHedef.startsWith(gercekKok + path.sep)) {
        res.writeHead(403);
        res.end('Erişim yasak');
        return;
      }

      const uzanti = path.extname(gercekHedef).toLowerCase();
      const icerik = await fs.readFile(gercekHedef);
      res.writeHead(200, {
        'Content-Type': MIME_TURLERI[uzanti] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Content-Length': icerik.length,
      });
      res.end(req.method === 'HEAD' ? undefined : icerik);
    } catch {
      res.writeHead(500);
      res.end('Sunucu hatası');
    }
  });

  await new Promise((resolve, reject) => {
    sunucu.once('error', reject);
    sunucu.listen(0, '127.0.0.1', resolve);
  });

  const adres = sunucu.address();
  return { sunucu, port: adres.port };
}

// --- 3) Başsız Chrome ve CDP istemcisi ---

async function chromeBaslat(profilDizini, sinyal, basladi) {
  const chromeYolu = process.env.CHROME || VARSAYILAN_CHROME;
  const arglar = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profilDizini}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--mute-audio',
    'about:blank',
  ];

  const cocuk = spawn(chromeYolu, arglar, { stdio: ['ignore', 'ignore', 'pipe'] });
  basladi(cocuk);   // açılış yarıda kalsa da temizlik onu kapatabilsin
  let hataCiktisi = '';
  cocuk.stderr?.on('data', (parca) => {
    if (hataCiktisi.length < 4000) hataCiktisi += String(parca);
  });

  let erkenHata = null;
  cocuk.once('error', (err) => {
    erkenHata = err;
  });
  cocuk.once('exit', (kod) => {
    if (!erkenHata) erkenHata = new Error(`Chrome beklenmeden kapandı (kod ${kod}): ${hataCiktisi.trim()}`);
  });

  const portDosyasi = path.join(profilDizini, 'DevToolsActivePort');
  let cdpPort = 0;
  for (let i = 0; i < 150; i += 1) {
    if (erkenHata) throw erkenHata;
    try {
      const metin = await fs.readFile(portDosyasi, 'utf8');
      const ilkSatir = metin.split(/\r?\n/)[0]?.trim();
      const sayi = Number(ilkSatir);
      if (Number.isInteger(sayi) && sayi > 0) {
        cdpPort = sayi;
        break;
      }
    } catch {
      // Dosya henüz oluşmadı
    }
    await bekle(100, sinyal);
  }

  if (!cdpPort) {
    throw new Error('DevToolsActivePort okunamadı (Chrome zaman aşımı).');
  }

  return { cocuk, cdpPort };
}

async function sayfaWsAdresiBul(cdpPort, sinyal) {
  const listeUrl = `http://127.0.0.1:${cdpPort}/json/list`;
  for (let i = 0; i < 50; i += 1) {
    try {
      const yanit = await fetch(listeUrl, { signal: sinyal });
      if (yanit.ok) {
        const hedefler = await yanit.json();
        const sayfa = hedefler.find((h) => h.type === 'page' && h.webSocketDebuggerUrl);
        if (sayfa) return sayfa.webSocketDebuggerUrl;
      }
    } catch {
      // Kısa bekleme sonrası tekrar dene
    }
    await bekle(100, sinyal);
  }

  const yeniYanit = await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, {
    method: 'PUT',
    signal: sinyal,
  });
  if (!yeniYanit.ok) throw new Error('CDP sayfa hedefi bulunamadı.');
  const hedef = await yeniYanit.json();
  if (!hedef?.webSocketDebuggerUrl) throw new Error('CDP WebSocket adresi alınamadı.');
  return hedef.webSocketDebuggerUrl;
}

async function cdpBaglan(wsUrl, sinyal) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    const acildi = () => {
      temizleDinle();
      resolve();
    };
    const hata = () => {
      temizleDinle();
      reject(new Error('CDP WebSocket bağlantısı kurulamadı.'));
    };
    const iptal = () => {
      temizleDinle();
      ws.close();
      reject(sinyal.reason ?? new Error('Bağlantı iptal edildi.'));
    };
    const temizleDinle = () => {
      ws.removeEventListener('open', acildi);
      ws.removeEventListener('error', hata);
      sinyal?.removeEventListener('abort', iptal);
    };
    ws.addEventListener('open', acildi);
    ws.addEventListener('error', hata);
    sinyal?.addEventListener('abort', iptal, { once: true });
  });

  let sonId = 0;
  const bekleyenler = new Map();
  const olayDinleyiciler = new Map();

  ws.addEventListener('message', (ev) => {
    let mesaj;
    try {
      mesaj = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    if (mesaj.id && bekleyenler.has(mesaj.id)) {
      const kayit = bekleyenler.get(mesaj.id);
      bekleyenler.delete(mesaj.id);
      clearTimeout(kayit.zamanlayici);
      if (mesaj.error) kayit.reject(new Error(`CDP ${kayit.method}: ${mesaj.error.message}`));
      else kayit.resolve(mesaj.result);
    } else if (mesaj.method) {
      const liste = olayDinleyiciler.get(mesaj.method);
      if (liste) {
        for (const fn of liste) fn(mesaj.params);
      }
    }
  });

  ws.addEventListener('close', () => {
    for (const [, kayit] of bekleyenler) {
      clearTimeout(kayit.zamanlayici);
      kayit.reject(new Error('CDP bağlantısı kapandı.'));
    }
    bekleyenler.clear();
  });

  const gonder = (method, params = {}, zamanAsimiMs = 15000) =>
    new Promise((resolve, reject) => {
      if (ws.readyState !== WebSocket.OPEN) {
        reject(new Error(`CDP açık değil (${method}).`));
        return;
      }
      const id = ++sonId;
      const zamanlayici = setTimeout(() => {
        bekleyenler.delete(id);
        reject(new Error(`CDP zaman aşımı (${method}).`));
      }, zamanAsimiMs);
      bekleyenler.set(id, { resolve, reject, zamanlayici, method });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const dinle = (method, fn) => {
    if (!olayDinleyiciler.has(method)) olayDinleyiciler.set(method, []);
    olayDinleyiciler.get(method).push(fn);
  };

  const calistir = async (ifade) => {
    const sonuc = await gonder('Runtime.evaluate', {
      expression: ifade,
      returnByValue: true,
      awaitPromise: true,
    });
    if (sonuc?.exceptionDetails) {
      const aciklama =
        sonuc.exceptionDetails.exception?.description || sonuc.exceptionDetails.text || 'Bilinmeyen JS hatası';
      throw new Error(`Sayfa değerlendirme hatası: ${aciklama}`);
    }
    return sonuc?.result?.value;
  };

  const kapat = () => {
    try {
      ws.close();
    } catch {
      // Yoksay
    }
  };

  return { gonder, dinle, calistir, kapat };
}

// --- 4) Sayfa inceleme ve gezinti ---

function bulguToplayiciOlustur() {
  const harita = new Map();
  const ekle = (sayfa, tur, metin, gorunum) => {
    const kayit = { sayfa, tur, metin: String(metin ?? '').trim().slice(0, 400) };
    const anahtar = bulguAnahtari(kayit);
    if (!harita.has(anahtar)) {
      harita.set(anahtar, { ...kayit, gorunumler: gorunum ? [gorunum] : [] });
    } else if (gorunum) {
      const mevcut = harita.get(anahtar);
      if (!mevcut.gorunumler.includes(gorunum)) mevcut.gorunumler.push(gorunum);
    }
  };
  return {
    ekle,
    liste: () => Array.from(harita.values()),
  };
}

async function sayfaDurumunuDenetle(cdp, sayfaAdi, gorunumAdi, bulgular) {
  const rapor = await cdp.calistir(`(() => {
    const gorunurMu = (el) => {
      if (!el || !el.isConnected) return false;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    // Sayfada bozuk değer metinleri tara
    const bozuklar = [];
    const atlaEtiket = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
    const yuruyucu = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
    let dugum;
    while ((dugum = yuruyucu.nextNode())) {
      const ebeveyn = dugum.parentElement;
      if (!ebeveyn || atlaEtiket.has(ebeveyn.tagName) || !gorunurMu(ebeveyn)) continue;
      const t = dugum.nodeValue || '';
      if (!t.trim()) continue;
      if (/\\bundefined\\b/.test(t) || /\\bNaN\\b/.test(t) || t.includes('[object Object]')) {
        bozuklar.push(t.trim().replace(/\\s+/g, ' ').slice(0, 120));
        if (bozuklar.length >= 10) break;
      }
    }

    // Yatay taşma kontrolü
    const scrollW = document.documentElement.scrollWidth;
    const innerW = window.innerWidth;
    const yatayTasma = scrollW > innerW + 2;

    // Etiketsiz görünür form alanı sayısı
    const alanlar = document.querySelectorAll(
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), select, textarea'
    );
    let etiketsizSayi = 0;
    for (const alan of alanlar) {
      if (!gorunurMu(alan)) continue;
      const etiketli =
        (alan.labels && alan.labels.length > 0) ||
        Boolean(alan.getAttribute('aria-label')?.trim()) ||
        Boolean(alan.getAttribute('aria-labelledby')?.trim());
      if (!etiketli) etiketsizSayi += 1;
    }

    const metin = (document.querySelector('main')?.innerText || '').replace(/^DENEME MODU:[^\\n]*\\n/, '').trim().slice(0, 1500);
    return { bozuklar, yatayTasma, scrollW, innerW, etiketsizSayi, metin };
  })()`);

  if (!rapor) return '';

  for (const parca of rapor.bozuklar) {
    bulgular.ekle(sayfaAdi, 'bozuk-metin', parca, gorunumAdi);
  }
  if (rapor.yatayTasma) {
    bulgular.ekle(
      sayfaAdi,
      'yatay-tasma',
      `[${gorunumAdi}] Yatay taşma: scrollWidth=${rapor.scrollW} > innerWidth=${rapor.innerW}`,
      gorunumAdi
    );
  }
  if (rapor.etiketsizSayi > 0 && gorunumAdi === 'standart') {
    bulgular.ekle(
      sayfaAdi,
      'etiketsiz-input',
      'Etiketi olmayan giriş alanı var (ekran okuyucu ne istendiğini söyleyemez)',
      gorunumAdi
    );
  }

  return rapor.metin || '';
}

/* Sayfanın içinde çalışır. Bütün adlar ve tutarlar uydurmadır. */
async function uydurmaVeri() {
  const S = await import('/js/store.js');
  const sirket = (await S.sirketleriOku())[0];
  S.sirketSec(sirket);
  const bugun = new Date(), gun = (n) => new Date(bugun.getTime() - n * 864e5).toISOString().slice(0, 10);
  const ekle = async (t, o) => (await S.ekle(t, o))[0];
  const kart = await ekle('hesaplar', { banka: 'Deneme Bankası', banka_turu: 'ozel', tur: 'kart', segment: 'bireysel', ad: 'Deneme Kartı', son4: '0000', limit_tutari: 100000, kesim_gunu: 5, son_odeme_farki: 10, baslangic_donem: gun(90).slice(0, 7), aktif: true, ayarlar: {} });
  for (const n of [60, 30]) await ekle('ekstreler', { hesap_id: kart.id, donem: gun(n).slice(0, 7), kesim_tarihi: gun(n), son_odeme_tarihi: gun(n - 10), donem_borcu: 12000 + n, asgari_tutar: 2400, nakit_tutar: 0, faizsiz_tutar: 0, ek: {} });
  await ekle('islemler', { hesap_id: kart.id, tarih: gun(12), alici: 'Deneme Market', tutar: 750.5, aciklama: 'uydurma' });
  const s = await ekle('santiyeler', { ad: 'Deneme Şantiyesi', aktif: true }), c = await ekle('cariler', { ad: 'Deneme Tedarikçi' });
  await ekle('cari_hareketleri', [{ santiye_id: s.id, cari_id: c.id, tarih: gun(20), tur: 'borc', tutar: 50000, aciklama: 'uydurma beton', ek: {} }, { santiye_id: s.id, cari_id: c.id, tarih: gun(10), tur: 'odeme', tutar: 20000, aciklama: 'uydurma ödeme', ek: {} }]);
  await ekle('faturalar', { yon: 'gelen', fatura_no: 'DNM2026000000001', tarih: gun(15), karsi_unvan: 'Deneme Tedarikçi', tip: 'SATIS', para_birimi: 'TRY', matrah: 10000, kdv: 2000, toplam: 12000, odenecek: 12000, durum: 'dosya' });
  const i = await ekle('isciler', { ad: 'Deneme Usta', kategori: 'usta', gunluk_ucret: 2500, mesai_ucret: 300, santiye_id: s.id, aktif: true });
  await ekle('puantaj', { santiye_id: s.id, isci_id: i.id, tarih: gun(1), saat: 9, fazla_mesai: 1, yevmiye: 1, gunluk_ucret: 2500, mesai_ucret: 300 });
  await ekle('cekler', { yon: 'verilen', santiye_id: s.id, cari_id: c.id, banka: 'Deneme Bankası', cek_no: '1', tutar: 15000, tarih: gun(5), vade: gun(-20), durum: 'portfoy' });
  await ekle('para_hareketleri', { tarih: gun(3), tutar: 1250, kim: 'siz', nasil: 'havale', kime: 'satici', ne_icin: 'harcama_karsiligi', taraf: 'Deneme Tedarikçi', yontem: 'elle', dogrulandi: false });
  const kutu = (dosya_adi, taslak, ek = {}) => ({ yontem: 'bilgisayar', tur: 'dosya', durum: 'onay_bekliyor', dosya_adi, taslak, ...ek });
  await ekle('gelen_kutusu', [
    kutu('deneme-dekont.pdf', { sinif: 'dekont', oneri: { tutar: 1500, tarih: gun(2), taraf: 'Deneme Tedarikçi' }, eksik: ['kim'], uyarilar: [], hazir: false, okuma: { kaynak: 'pdf' } }),
    kutu('deneme-fatura.pdf', { sinif: 'fatura', oneri: {} }), kutu('deneme_kdv1_tahakkuk.pdf', { oneri: {} }), kutu('katalog.pdf', { sinif: 'diger', oneri: {} }),
    kutu('deneme-ekstre.pdf', { sinif: 'ekstre', beklenen: 'ekstre', oneri: {} }), kutu('bozuk-dekont.pdf', { okuma_hata: 'uydurma hata' }),
    { yontem: 'sohbet', tur: 'metin', durum: 'onay_bekliyor', metin: 'uydurma mesaj 500 TL', gonderen: 'Deneme Kişi', tutar_ipucu: 500 },
    kutu('eski-katalog.pdf', null, { durum: 'ilgisiz' }),
  ]);
}

async function donemAc(cdp, sinyal) {
  for (let i = 0; i < 40; i += 1) {
    const sonuc = await cdp.calistir(`(() => {
      const gorunur = (el) => {
        if (!el) return false;
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      const dugmeler = Array.from(document.querySelectorAll('button, [role="button"]')).filter(gorunur);
      const tam = dugmeler.find((d) => (d.innerText || d.textContent || '').trim() === 'Aç');
      if (tam) {
        const t0 = performance.now();
        tam.click();
        return new Promise((res) =>
          requestAnimationFrame(() => requestAnimationFrame(() => res({ durum: 'tiklandi', sureMs: performance.now() - t0 })))
        );
      }
      if (document.querySelector('.menu-oge')) return { durum: 'zaten-acik', sureMs: 0 };
      return { durum: 'bekle', sureMs: 0 };
    })()`);

    if (sonuc?.durum === 'tiklandi' || sonuc?.durum === 'zaten-acik') {
      // Menü öğelerinin DOM'da belirmesini bekle
      const t0 = Date.now();
      for (let j = 0; j < 40; j += 1) {
        const menuVar = await cdp.calistir(`document.querySelectorAll('.menu-oge').length > 0`);
        if (menuVar) return { acildi: true, sureMs: Math.max(sonuc.sureMs || 0, Date.now() - t0) };
        await bekle(125, sinyal);
      }
      return { acildi: true, sureMs: Date.now() - t0 };
    }
    await bekle(150, sinyal);
  }
  return { acildi: false, sureMs: 0 };
}

async function gorunumuGez({ cdp, gorunum, baseUrl, bulgular, durum, sayfaMetinleri, sinyal }) {
  durum.gorunum = gorunum.ad;
  durum.sayfa = 'Açılış';

  await cdp.gonder('Emulation.setDeviceMetricsOverride', {
    width: gorunum.genislik,
    height: gorunum.yukseklik,
    deviceScaleFactor: gorunum.mobil ? 2 : 1,
    mobile: gorunum.mobil,
  });

  // Önceki görünümün kayıtlı durumunu temizleyip taze yükle
  await cdp.gonder('Page.navigate', { url: 'about:blank' });
  await bekle(100, sinyal);

  const yuklemeBaslangic = Date.now();
  await cdp.gonder('Page.navigate', { url: baseUrl });
  for (let i = 0; i < 60; i += 1) {
    const hazir = await cdp.calistir(`document.readyState === 'complete'`);
    if (hazir) break;
    await bekle(100, sinyal);
  }
  const yuklemeSure = Date.now() - yuklemeBaslangic;
  if (yuklemeSure > 3000) {
    bulgular.ekle('Açılış', 'yavas-cizim', `İlk yükleme ${yuklemeSure} ms sürdü`, gorunum.ad);
  }

  // Masaüstü veya standart görünüm ayarını uygula
  await cdp.calistir(`(() => {
    try { localStorage.clear(); sessionStorage.clear(); } catch {}
    if (${JSON.stringify(gorunum.duzen)} === 'masaustu') {
      window.Gorunum?.yaz({ duzen: 'masaustu' });
    }
  })()`);
  await bekle(150, sinyal);

  await cdp.gonder('Page.reload', {});   // bellekteki eski deneme kayıtları da gitsin
  await bekle(400, sinyal);
  if (gorunum.duzen === 'masaustu') await cdp.calistir(`window.Gorunum?.yaz({ duzen: 'masaustu' })`);

  // Sayfalar dolu gezilsin: uydurma kayıtlar kopyanın deneme deposuna yazılır, sonra sayfa yeniden açılır
  await cdp.calistir(`(${uydurmaVeri.toString()})()`);
  await cdp.gonder('Page.reload', {});
  await bekle(400, sinyal);

  const donem = await donemAc(cdp, sinyal);
  if (!donem.acildi) {
    bulgular.ekle('Açılış', 'donem-ekrani', "'Aç' düğmesi veya menü öğeleri bulunamadı", gorunum.ad);
    await sayfaDurumunuDenetle(cdp, 'Açılış', gorunum.ad, bulgular);
    return;
  }
  if (donem.sureMs > 3000) {
    bulgular.ekle('Açılış', 'yavas-cizim', `Dönem açılışı ${Math.round(donem.sureMs)} ms sürdü`, gorunum.ad);
  }

  // Dönem açıldıktan sonra masaüstü düzenini garantiye al
  if (gorunum.duzen === 'masaustu') {
    await cdp.calistir(`window.Gorunum?.yaz({ duzen: 'masaustu' })`);
    await bekle(200, sinyal);
  }

  const menuler = await cdp.calistir(`Array.from(document.querySelectorAll('.menu-oge')).map((el, i) => ({
    index: i,
    metin: (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ') || ('Menü ' + (i + 1))
  }))`);

  if (!Array.isArray(menuler) || menuler.length === 0) {
    bulgular.ekle('Açılış', 'menu-yok', 'Solda .menu-oge düğmesi bulunamadı', gorunum.ad);
    return;
  }

  for (const menu of menuler) {
    if (!guvenliDugme(menu.metin)) continue;
    durum.sayfa = menu.metin;

    const cizimMs = await cdp.calistir(`(() => {
      const el = document.querySelectorAll('.menu-oge')[${menu.index}];
      if (!el) return -1;
      const t0 = performance.now();
      el.click();
      return new Promise((res) =>
        requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - t0)))
      );
    })()`);

    if (cizimMs < 0) continue;
    if (cizimMs > 3000) {
      bulgular.ekle(menu.metin, 'yavas-cizim', `Sayfa çizimi ${Math.round(cizimMs)} ms sürdü`, gorunum.ad);
    }
    await bekle(180, sinyal);

    const anaMetin = await sayfaDurumunuDenetle(cdp, menu.metin, gorunum.ad, bulgular);
    if (gorunum.ad === 'standart' && !sayfaMetinleri.has(menu.metin)) {
      sayfaMetinleri.set(menu.metin, anaMetin);
    }

    // Sayfa içi sekmeler; bir sekme açılınca çıkan alt sekmeler de gezilir
    const gezilen = new Set();
    for (let n = 0; n < 60; n += 1) {
      const sekme = await cdp.calistir(`(() => {
        const gezilen = new Set(${JSON.stringify([...gezilen])});
        const yazi = (el) => (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ');
        const el = Array.from(document.querySelectorAll('.sekmeler button, .santiye-sekmeler button, .santiye-altsekmeler button'))
          .find((x) => x.getBoundingClientRect().width > 0 && yazi(x) && !gezilen.has(yazi(x)));
        if (!el) return null;
        const ad = yazi(el);
        if (${YASAKLI_DUGME_DESENI.toString()}.test(ad.toLocaleLowerCase('tr'))) return { ad, ms: -1 };
        window.__denetciSekme = el;
        return { ad, ms: 0 };
      })()`);
      if (!sekme) break;
      gezilen.add(sekme.ad);
      if (sekme.ms < 0) continue;
      const sekmeSayfa = `${menu.metin} > ${sekme.ad.replace(/\s*\(\d+\)$/, '')}`;
      durum.sayfa = sekmeSayfa;   // tıklamadan önce: çıkan hata doğru sekmeye yazılsın
      sekme.ms = await cdp.calistir(`(() => {
        const t0 = performance.now();
        window.__denetciSekme.click();
        return new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - t0))));
      })()`);
      if (sekme.ms > 3000) bulgular.ekle(sekmeSayfa, 'yavas-cizim', `Sekme çizimi ${Math.round(sekme.ms)} ms sürdü`, gorunum.ad);
      await bekle(120, sinyal);
      await sayfaDurumunuDenetle(cdp, sekmeSayfa, gorunum.ad, bulgular);
    }

    // details > summary öğelerini açıp denetle
    durum.sayfa = menu.metin;
    const ozetler = await cdp.calistir(`(() => {
      const gorunur = (el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      return Array.from(document.querySelectorAll('.icerik details > summary'))
        .map((el, i) => ({
          index: i,
          gorunur: gorunur(el),
          acik: Boolean(el.parentElement?.open),
          metin: (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ') || ('Detay ' + (i + 1))
        }))
        .filter((x) => x.gorunur && !x.acik);
    })()`);

    for (const ozet of Array.isArray(ozetler) ? ozetler : []) {
      if (!guvenliDugme(ozet.metin)) continue;
      const detaySayfa = `${menu.metin} (${ozet.metin})`;
      durum.sayfa = detaySayfa;

      const detayMs = await cdp.calistir(`(() => {
        const el = document.querySelectorAll('.icerik details > summary')[${ozet.index}];
        if (!el || el.parentElement?.open) return -1;
        const t0 = performance.now();
        el.click();
        return new Promise((res) =>
          requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - t0)))
        );
      })()`);

      if (detayMs > 3000) {
        bulgular.ekle(detaySayfa, 'yavas-cizim', `Detay açılışı ${Math.round(detayMs)} ms sürdü`, gorunum.ad);
      }
      await bekle(100, sinyal);
      await sayfaDurumunuDenetle(cdp, detaySayfa, gorunum.ad, bulgular);
    }
  }
}

// --- 5) Yerel Ollama değerlendirmesi (yalnız öneri, değişiklik yapmaz) ---

async function yerelModelOnerileriAl({ model, sayfaMetinleri, bulgular, kalanMs, baslangicSirasi = 0 }) {
  const sonuc = { etkin: true, model, durum: 'atlanmis', oneriler: [], not: '' };
  if (kalanMs < 5000) {
    sonuc.not = 'Kalan süre yetersiz olduğu için yerel model çalıştırılmadı.';
    return sonuc;
  }

  try {
    const kontrol = await fetch(`${OLLAMA_ADRESI}/api/tags`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!kontrol.ok) {
      sonuc.not = `Ollama erişilemedi (HTTP ${kontrol.status}).`;
      return sonuc;
    }
  } catch {
    sonuc.not = 'Ollama (127.0.0.1:11434) çalışmıyor; yerel öneri atlandı.';
    return sonuc;
  }

  // Bütün sayfalar tek istekte modele ağır gelir: altışar sayfa sorulur, sonraki çalışma kaldığı yerden sürer
  const sayfalar = Array.from(sayfaMetinleri.entries());
  const son = Date.now() + kalanMs - 5000;
  let sira = sayfalar.length ? baslangicSirasi % sayfalar.length : 0, sorulan = 0;
  while (sorulan < sayfalar.length && son - Date.now() > 20000) {
    const grup = [];
    while (grup.length < 6 && sorulan + grup.length < sayfalar.length) grup.push(sayfalar[(sira + grup.length) % sayfalar.length]);
    const adlar = grup.map(([ad]) => ad);
    const istem = [
      'Bir ön muhasebe sitesinin kalite denetçisisin. Kayıtlar uydurmadır. Boş liste, kısaltılmış yazı ve veri azlığı hata DEĞİLDİR, bunları yazma.',
      'Aşağıdaki sayfa yazılarında gördüğün somut hata, çelişki veya anlaşılmaz yazıyı bul. En çok 4 madde; emin değilsen yazma, sorun yoksa [] döndür.',
      'Yalnız JSON dizisi döndür: [{"sayfa":"...","baslik":"...","aciklama":"...","oncelik":"yuksek"|"orta"|"dusuk"}]',
      JSON.stringify({ sayfalar: grup.map(([sayfa, metin]) => ({ sayfa, metin: metin.length > 1200 ? `${metin.slice(0, 1200)} …(devamı var, burada kısaltıldı)` : metin })), bulgular: bulgular.filter((b) => adlar.includes(b.sayfa) && !NOT_TURLERI.has(b.tur)) }),
    ].join('\n');
    try {
      const yanit = await fetch(`${OLLAMA_ADRESI}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, stream: false, think: false, keep_alive: '2m', options: { num_ctx: 8192, num_predict: 700, temperature: 0.1 }, messages: [{ role: 'user', content: istem }] }),
        signal: AbortSignal.timeout(Math.max(1000, son - Date.now())),
      });
      if (!yanit.ok) { sonuc.not = `Ollama yanıtı başarısız oldu (HTTP ${yanit.status}); hata sayılmadı.`; break; }
      const okunan = modelCevabiOku((await yanit.json())?.message?.content ?? '');
      if (okunan) sonuc.oneriler.push(...okunan.filter((o) => adlar.includes(o.sayfa)));
      else sonuc.not = 'Bazı cevaplar okunamadı; hata sayılmadı.';
    } catch (err) {
      sonuc.not = `Model süresinde bitiremedi (${err.message}); kalan sayfalar sonraki çalışmaya kaldı.`;
      break;
    }
    sorulan += grup.length;
    sira = (sira + grup.length) % sayfalar.length;
  }
  sonuc.durum = sorulan ? 'tamam' : 'gecersiz';
  sonuc.sonrakiSira = sira;
  sonuc.kapsam = `${sorulan}/${sayfalar.length} sayfa`;
  return sonuc;
}

// --- 6) Rapor oluşturma ---

function markdownRaporUret({ tarih, sureMs, bulgular, fark, engellenenler, yerelModel }) {
  const satirlar = [
    '# Site Denetim Raporu',
    '',
    `- Tarih: ${tarih}`,
    `- Süre: ${(sureMs / 1000).toFixed(1)} sn`,
    `- Toplam bulgu: ${bulgular.length} (Yeni: ${fark.yeni.length}, Süren: ${fark.suren.length}, Giden: ${fark.giden.length})`,
    `- Engellenen dış adres: ${engellenenler.length}`,
    '',
  ];

  const bolumYaz = (baslik, liste) => {
    satirlar.push(`## ${baslik} (${liste.length})`, '');
    if (liste.length === 0) {
      satirlar.push('_Kayıt yok._', '');
      return;
    }
    for (const b of liste) {
      const gorunumEk = Array.isArray(b.gorunumler) && b.gorunumler.length ? ` [${b.gorunumler.join(', ')}]` : '';
      satirlar.push(`- **${b.sayfa}** (\`${b.tur}\`)${gorunumEk}: ${b.metin}`);
    }
    satirlar.push('');
  };

  const hata = (l) => l.filter((b) => !NOT_TURLERI.has(b.tur));
  bolumYaz('Yeni hatalar', hata(fark.yeni));
  bolumYaz('Süren hatalar', hata(fark.suren));
  bolumYaz('Düzelenler', hata(fark.giden));
  bolumYaz('Notlar (hata değil)', bulgular.filter((b) => NOT_TURLERI.has(b.tur)));

  satirlar.push(`## Engellenen Canlı/Dış Adresler (${engellenenler.length})`, '');
  if (engellenenler.length === 0) {
    satirlar.push('_Dış istek engellenmedi._', '');
  } else {
    for (const adres of engellenenler) satirlar.push(`- \`${adres}\``);
    satirlar.push('');
  }

  if (yerelModel?.etkin) {
    satirlar.push(`## Doğrulanmamış Öneri — Yerel Model (${yerelModel.model})`, '');
    if (yerelModel.kapsam) satirlar.push(`Bakılan: ${yerelModel.kapsam}`, '');
    if (yerelModel.not) {
      satirlar.push(`> Not: ${yerelModel.not}`, '');
    }
    if (yerelModel.oneriler.length > 0) {
      for (const o of yerelModel.oneriler) {
        satirlar.push(`- **[${o.oncelik}] ${o.sayfa} — ${o.baslik}**: ${o.aciklama}`);
      }
      satirlar.push('');
    } else if (!yerelModel.not) {
      satirlar.push('_Model öneri üretmedi._', '');
    }
  }

  return satirlar.join('\n');
}

// --- 7) Düzenli çalıştırma (macOS launchd) ve bildirim ---

const AJAN = 'dev.muhasebe.site-denetci';

const XML_KACIS = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

// XML metin değerlerindeki özel karakterleri kaçırır
function xmlKacir(deger) {
  return String(deger).replace(/[&<>"']/g, (k) => XML_KACIS[k]);
}

function plistYolu() {
  return path.join(os.homedir(), 'Library', 'LaunchAgents', `${AJAN}.plist`);
}

function gunlukYolu() {
  return path.join(
    os.homedir(),
    'Library',
    'Application Support',
    'muhasebe-denetci',
    'gunluk.txt',
  );
}

// Homebrew güncellenince sürüm klasörü silinir; aynı Node'u gösteren sabit yol varsa o yazılır
function sabitNode() {
  for (const yol of ['/opt/homebrew/bin/node', '/usr/local/bin/node']) {
    try { if (realpathSync(yol) === realpathSync(process.execPath)) return yol; } catch { /* yok */ }
  }
  return process.execPath;
}

function guiAlani() {
  return `gui/${os.userInfo().uid}`;
}

// Komutu kabuk kullanmadan çalıştırır ve çıkış kodu ile hata metnini döndürür
function komutCalistir(dosya, argumanlar) {
  return new Promise((coz) => {
    const surec = spawn(dosya, argumanlar, {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let cikti = '';
    let hata = '';
    let tamamlandi = false;

    const bitir = (sonuc) => {
      if (tamamlandi) return;
      tamamlandi = true;
      coz(sonuc);
    };

    surec.stdout.setEncoding('utf8');
    surec.stderr.setEncoding('utf8');
    surec.stdout.on('data', (parca) => { cikti += parca; });
    surec.stderr.on('data', (parca) => { hata += parca; });

    surec.on('error', (err) => {
      bitir({ kod: -1, hata: err.message });
    });

    surec.on('close', (kod, sinyal) => {
      const sonucKodu = kod ?? 1;
      const hataMetni =
        hata.trim() ||
        (sonucKodu !== 0 ? cikti.trim() || (sinyal ? `Sinyal: ${sinyal}` : '') : '');
      bitir({ kod: sonucKodu, hata: hataMetni });
    });
  });
}

// launchd ajan plist içeriğini üretir
export function ajanPlist({ node, betik, saat, gunluk }) {
  if (!Number.isInteger(saat) || saat < 1 || saat > 168) {
    throw new Error('Saat değeri 1 ile 168 arasında tam sayı olmalıdır.');
  }
  const gunlukXml = xmlKacir(gunluk);

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    '  <key>Label</key>',
    `  <string>${xmlKacir(AJAN)}</string>`,
    '  <key>ProgramArguments</key>',
    '  <array>',
    `    <string>${xmlKacir(node)}</string>`,
    `    <string>${xmlKacir(betik)}</string>`,
    '    <string>--yerel</string>',
    '    <string>--bildir</string>',
    '  </array>',
    '  <key>StartInterval</key>',
    `  <integer>${saat * 3600}</integer>`,
    '  <key>RunAtLoad</key>',
    '  <false/>',
    '  <key>ProcessType</key>',
    '  <string>Background</string>',
    '  <key>LowPriorityIO</key>',
    '  <true/>',
    '  <key>Nice</key>',
    '  <integer>10</integer>',
    '  <key>StandardOutPath</key>',
    `  <string>${gunlukXml}</string>`,
    '  <key>StandardErrorPath</key>',
    `  <string>${gunlukXml}</string>`,
    '</dict>',
    '</plist>',
    '',
  ].join('\n');
}

// LaunchAgent dosyasını yazar ve launchd'ye kaydeder
export async function ajanKur({ betik, saat = 6 }) {
  if (typeof betik !== 'string' || !betik.trim()) {
    throw new Error('Geçerli bir betik yolu belirtilmelidir.');
  }
  const plistYol = plistYolu();
  const gunlukYol = gunlukYolu();
  const icerik = ajanPlist({
    node: sabitNode(),
    betik: path.resolve(betik),
    saat,
    gunluk: gunlukYol,
  });

  await fs.mkdir(path.dirname(plistYol), { recursive: true });
  await fs.mkdir(path.dirname(gunlukYol), { recursive: true });
  await fs.writeFile(plistYol, icerik, 'utf8');

  const alan = guiAlani();
  await komutCalistir('launchctl', ['bootout', `${alan}/${AJAN}`]);

  const sonuc = await komutCalistir('launchctl', ['bootstrap', alan, plistYol]);
  if (sonuc.kod !== 0) {
    await fs.unlink(plistYol).catch(() => {});
    const ayrinti = sonuc.hata ? `: ${sonuc.hata}` : '';
    throw new Error(`Ajan kaydedilemedi (launchctl bootstrap kod ${sonuc.kod})${ayrinti}`);
  }

  return `Ajan kuruldu (her ${saat} saatte bir): ${plistYol}`;
}

// LaunchAgent kaydını kaldırır ve yalnız kendi plist dosyasını siler
export async function ajanKaldir() {
  const plistYol = plistYolu();
  const sonuc = await komutCalistir('launchctl', ['bootout', `${guiAlani()}/${AJAN}`]);

  let silindi = false;
  try {
    await fs.unlink(plistYol);
    silindi = true;
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }

  if (!silindi && sonuc.kod !== 0) {
    return 'Kurulu ajan bulunamadı.';
  }
  return `Ajan kaldırıldı: ${plistYol}`;
}

// macOS bildirimi gösterir; metin betiğe gömülmeden argüman olarak geçirilir
export async function bildir(metin) {
  const betik = [
    'on run argv',
    '  display notification (item 1 of argv) with title "Site denetçisi"',
    'end run',
  ].join('\n');

  try {
    await komutCalistir('osascript', ['-e', betik, '--', String(metin ?? '')]);
  } catch {
    // Bildirim hatası yok sayılır
  }
}

// --- 8) Ana akış ve garanti temizlik ---

async function ana(argv = process.argv.slice(2)) {
  const baslangic = Date.now();
  const secenek = argumanlariOku(argv);
  const dosyaYolu = fileURLToPath(import.meta.url);
  if (secenek.kur || secenek.kaldir) {
    console.log(secenek.kur ? await ajanKur({ betik: dosyaYolu, saat: secenek.saat }) : await ajanKaldir());
    return 0;
  }
  const depoKoku = path.resolve(path.dirname(dosyaYolu), '..');
  const geciciKok = await fs.realpath(os.tmpdir());

  const iptal = new AbortController();
  const geciciKlasorler = [];
  let sunucu = null;
  let chrome = null;
  let cdp = null;
  let temizlendi = false;

  const temizle = async () => {
    if (temizlendi) return;
    temizlendi = true;

    cdp?.kapat();

    if (chrome && chrome.exitCode === null && !chrome.killed) {
      try {
        chrome.kill('SIGTERM');
      } catch {
        // Yoksay
      }
      await new Promise((res) => {
        const z = setTimeout(() => {
          try {
            if (chrome.exitCode === null) chrome.kill('SIGKILL');
          } catch {
            // Yoksay
          }
          res();
        }, 2000);
        chrome.once('exit', () => {
          clearTimeout(z);
          res();
        });
      });
    }

    if (sunucu) {
      try {
        sunucu.closeAllConnections?.();
        await new Promise((res) => sunucu.close(() => res()));
      } catch {
        // Yoksay
      }
    }

    // Yalnız kendi oluşturduğumuz mkdtemp klasörlerini sil
    for (const klasor of geciciKlasorler) {
      if (klasor.startsWith(geciciKok + path.sep)) {
        await fs.rm(klasor, { recursive: true, force: true }).catch(() => {});
      }
    }
  };

  const sureZamanlayici = setTimeout(() => {
    iptal.abort(new Error(`Toplam süre sınırı aşıldı (${secenek.sure} sn).`));
  }, secenek.sure * 1000);
  sureZamanlayici.unref();

  const sinyalYakala = (sinyalAdi) => {
    iptal.abort(new Error(`${sinyalAdi} sinyali alındı.`));
    temizle().finally(() => process.exit(2));
  };
  process.once('SIGINT', () => sinyalYakala('SIGINT'));
  process.once('SIGTERM', () => sinyalYakala('SIGTERM'));

  try {
    const geciciSite = await geciciKopyaHazirla(depoKoku, geciciKok);
    geciciKlasorler.push(geciciSite);

    const geciciProfil = await fs.mkdtemp(path.join(geciciKok, 'site-denetci-profil-'));
    geciciKlasorler.push(geciciProfil);

    const sunucuSonuc = await statikSunucuBaslat(geciciSite);
    sunucu = sunucuSonuc.sunucu;
    const baseUrl = `http://127.0.0.1:${sunucuSonuc.port}/`;

    const chromeSonuc = await chromeBaslat(geciciProfil, iptal.signal, (c) => { chrome = c; });

    const wsUrl = await sayfaWsAdresiBul(chromeSonuc.cdpPort, iptal.signal);
    cdp = await cdpBaglan(wsUrl, iptal.signal);

    const bulgular = bulguToplayiciOlustur();
    const engellenenKume = new Set();
    const sayfaMetinleri = new Map();
    const durum = { sayfa: 'Açılış', gorunum: 'standart' };

    // CDP olaylarını dinle
    cdp.dinle('Fetch.requestPaused', (p) => {
      const url = p?.request?.url || '';
      if (izinliUrlMi(url, sunucuSonuc.port)) {
        cdp.gonder('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
      } else {
        engellenenKume.add(url);
        bulgular.ekle(durum.sayfa, 'dis-istek', `Engellenen canlı/dış istek: ${url}`, durum.gorunum);
        cdp
          .gonder('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' })
          .catch(() => {});
      }
    });

    cdp.dinle('Runtime.consoleAPICalled', (p) => {
      if (p?.type !== 'error' && p?.type !== 'assert') return;
      const metin = (p.args || [])
        .map((a) => a.value ?? a.description ?? a.type)
        .filter((x) => x !== undefined)
        .join(' ');
      if (metin) bulgular.ekle(durum.sayfa, 'konsol-hatasi', metin, durum.gorunum);
    });

    cdp.dinle('Log.entryAdded', (p) => {
      const kayit = p?.entry;
      if (kayit?.level !== 'error') return;
      const metin = String(kayit.text || '');
      // Bilinçli engellediğimiz dış isteklerin ağ günlük gürültüsünü yineleme
      if (metin.includes('ERR_BLOCKED_BY_CLIENT') || /favicon\.ico$/.test(kayit.url || '')) return;
      bulgular.ekle(durum.sayfa, 'konsol-hatasi', metin, durum.gorunum);
    });

    cdp.dinle('Runtime.exceptionThrown', (p) => {
      const detay = p?.exceptionDetails;
      const metin = detay?.exception?.description || detay?.text || 'Yakalanmamış istisna';
      bulgular.ekle(durum.sayfa, 'istisna', metin, durum.gorunum);
    });

    cdp.dinle('Page.javascriptDialogOpening', (p) => {
      const tur = p?.type || 'alert';
      const mesaj = p?.message || '';
      bulgular.ekle(durum.sayfa, 'diyalog', `[${tur}] ${mesaj}`, durum.gorunum);
      // confirm'e hayır de, alert'i kapat
      cdp
        .gonder('Page.handleJavaScriptDialog', { accept: tur === 'alert' })
        .catch(() => {});
    });

    await cdp.gonder('Page.enable');
    await cdp.gonder('Runtime.enable');
    await cdp.gonder('Log.enable');
    await cdp.gonder('Network.enable');
    await cdp.gonder('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });

    for (const gorunum of GORUNUMLER) {
      if (iptal.signal.aborted) throw iptal.signal.reason;
      await gorunumuGez({
        cdp,
        gorunum,
        baseUrl,
        bulgular,
        durum,
        sayfaMetinleri,
        sinyal: iptal.signal,
      });
    }

    const simdikiBulgular = bulgular.liste();
    const engellenenler = Array.from(engellenenKume);

    // Önceki rapor.json ile karşılaştır ve raporları yaz
    const ciktiDizini = path.dirname(secenek.cikti);
    const jsonYolu = path.join(ciktiDizini, 'rapor.json');
    let oncekiBulgular = [], baslangicSirasi = 0;
    try {
      const eski = JSON.parse(await fs.readFile(jsonYolu, 'utf8'));
      if (Array.isArray(eski?.bulgular)) oncekiBulgular = eski.bulgular;
      baslangicSirasi = Number(eski?.yerelModel?.sonrakiSira) || 0;
    } catch {
      // İlk çalıştırma veya okunamayan eski rapor
    }

    let yerelModel = { etkin: false, model: secenek.model, durum: 'kapali', oneriler: [], not: '' };
    if (secenek.yerel) {
      const kalanMs = secenek.sure * 1000 - (Date.now() - baslangic);
      yerelModel = await yerelModelOnerileriAl({
        model: secenek.model,
        sayfaMetinleri,
        bulgular: simdikiBulgular,
        kalanMs,
        baslangicSirasi,
      });
    }

    const fark = karsilastir(oncekiBulgular, simdikiBulgular);
    const kesin = simdikiBulgular.filter((b) => !NOT_TURLERI.has(b.tur));
    const sureMs = Date.now() - baslangic;
    const tarih = new Date().toISOString();

    await fs.mkdir(ciktiDizini, { recursive: true });
    await fs.writeFile(
      jsonYolu,
      JSON.stringify(
        {
          tarih,
          sureMs,
          gorunumler: GORUNUMLER.map((g) => g.ad),
          bulgular: simdikiBulgular,
          karsilastirma: fark,
          engellenenAdresler: engellenenler,
          yerelModel,
        },
        null,
        2
      ),
      'utf8'
    );

    const mdIcerik = markdownRaporUret({
      tarih,
      sureMs,
      bulgular: simdikiBulgular,
      fark,
      engellenenler,
      yerelModel,
    });
    await fs.writeFile(secenek.cikti, mdIcerik, 'utf8');

    console.log(
      `ÖZET: ${kesin.length} hata, ${simdikiBulgular.length - kesin.length} not (yeni: ${fark.yeni.length}, süren: ${fark.suren.length}, giden: ${fark.giden.length}) | engellenen dış istek: ${engellenenler.length} | rapor: ${secenek.cikti}`
    );

    const yeniHata = fark.yeni.filter((b) => !NOT_TURLERI.has(b.tur));
    if (secenek.bildir && yeniHata.length) await bildir(`${yeniHata.length} yeni hata bulundu: ${yeniHata[0].sayfa}`);

    return kesin.length > 0 ? 1 : 0;
  } finally {
    clearTimeout(sureZamanlayici);
    await temizle();
  }
}

function dogrudanCalistiMi() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (dogrudanCalistiMi()) {
  ana()
    .then((kod) => process.exit(kod))
    .catch((err) => {
      console.error(`BETİK HATASI: ${err?.message || err}`);
      process.exit(2);
    });
}
