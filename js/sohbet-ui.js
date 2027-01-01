/* Sohbetler sayfası: WhatsApp Web görünümü, sayfalama, arama, belge işlemleri ve paket yükleme.
   Kendi kabını günceller (ctx.ciz çağırmaz) ve innerHTML kullanmaz. */
import { aramaKelimeleri } from './dosya-metin.js';
import { sadelestir } from './belge.js';
import { el, tr } from './dom.js';
import { paketDenetle, paketleriAyir, akis, yazilar, sureYazi, onizleme, turYazi, telefonDuzelt, telefonYaz, listeZamani, listeSuz, waBagi, yanitliMetin, disaAktar } from './sohbet.js';
import { simge, simgeDugme, menuAc, basiliTut, kaydir, sesOynatici, sesiDurdur, goruntuleyici } from './sohbet-parca.js';

const SAYFA_ADET = 60;
const ATLA_YARI = 30;
const KAYDIRMA_ESIK = 180;

const durum = {
  sohbetler: null,
  listeYukleniyor: false,
  seciliId: null,
  mesajlar: [],
  eskiVar: false,
  yeniVar: false,
  yukleniyor: false,
  istekNo: 0,
  kucukUrl: new Map(),
  kucukIstendi: new Set(),
  panel: null, // null | 'arama' | 'islemsiz' | 'bilgi' | 'medya' | 'yildiz'
  sekme: 'sohbetler', // alt çubuk: 'sohbetler' | 'aramalar' | 'yildizli'
  suz: 'tumu', // liste düğmeleri: 'tumu' | 'okunmamis' | 'favori' | 'grup'
  arsivAcik: false,
  listeKelime: '',
  listeSonuc: null, // null: aranmadı | { yukleniyor, l }
  listeIstekNo: 0,
  genel: { aramalar: null, yildizli: null },
  aramaAcik: false,
  medya: null, // { cesit, l, bitti, yukleniyor }
  yanit: null, // yazı kutusunda yanıtlanan mesaj
  taslak: new Map(), // sohbet → yazı kutusundaki yazı
  okunmamisBas: null, // açılışta okunmamış ilk mesajın kimliği
  panelIstekNo: 0,
  aramaKelime: '',
  aramaYer: { mesaj: true, belge: true, resim: true },
  aramaSonuc: [],
  aramaYukleniyor: false,
  tarihDeger: '',
  vurguluId: null,
  vurguZaman: null,
  notYazi: '',
  notZaman: null,
  darAcik: false,
  kaydirmaYeri: null,
  modal: null, // null | { tur: 'paket', ... } | { tur: 'kaldir', ... } | { tur: 'telefon', ... }
};

const ui = {
  ctx: null,
  kok: null,
  solBaslik: null,
  solListe: null,
  sag: null,
  ust: null,
  govde: null,
  akis: null,
  altIn: null,
  not: null,
  panel: null,
  modalKap: null,
  solAlt: null,
  yaz: null,
  orta: null,
  klavye: null,
  escDinleyici: null,
};

/* --- Yardımcılar --- */

// replaceChildren boş değeri "null" diye yazar; el() gibi boşlar atlanır
const koy = (kap, ...c) => kap.replaceChildren(...c.flat().filter(x => x !== null && x !== undefined && x !== false));

function siraKarsilastir(a, b) {
  const sa = a?.sira;
  const sb = b?.sira;
  if (sa === sb) return 0;
  if (typeof sa === 'number' && typeof sb === 'number') return sa - sb;
  try {
    const ba = BigInt(sa ?? 0);
    const bb = BigInt(sb ?? 0);
    return ba < bb ? -1 : ba > bb ? 1 : 0;
  } catch {
    return String(sa ?? '').localeCompare(String(sb ?? ''));
  }
}

function mesajBirlestir(eski, yeni) {
  const harita = new Map();
  for (const m of eski || []) if (m && m.id !== undefined) harita.set(m.id, m);
  for (const m of yeni || []) if (m && m.id !== undefined) harita.set(m.id, m);
  return Array.from(harita.values()).sort(siraKarsilastir);
}

function seciliSohbet() {
  return (durum.sohbetler || []).find(s => s.id === durum.seciliId) || null;
}

function boyutYazi(bayt) {
  const n = Number(bayt);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace('.', ',')} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',')} GB`;
}

function saatCikar(zaman) {
  if (!zaman) return '';
  const d = new Date(zaman);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

function tarihYazi(iso) {
  if (!iso) return '—';
  const s = String(iso);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return tr(s.slice(0, 10));
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const y = d.getFullYear();
  const a = String(d.getMonth() + 1).padStart(2, '0');
  const g = String(d.getDate()).padStart(2, '0');
  return `${g}.${a}.${y}`;
}

function sonZamanYazi(zaman, bugun) {
  if (!zaman) return '';
  const d = new Date(zaman);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const a = String(d.getMonth() + 1).padStart(2, '0');
  const g = String(d.getDate()).padStart(2, '0');
  const gun = `${y}-${a}-${g}`;
  if (gun === bugun) return saatCikar(zaman);
  return `${g}.${a}.${y}`;
}

function basHarf(ad) {
  const temiz = String(ad || '?').trim();
  const parca = temiz.split(/\s+/).filter(Boolean);
  if (parca.length >= 2) return (parca[0][0] + parca[1][0]).toLocaleUpperCase('tr-TR');
  return temiz.slice(0, 2).toLocaleUpperCase('tr-TR');
}

function gonderenRenkNo(ad) {
  let h = 0;
  const s = String(ad || '');
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 8;
}

function guvenliHref(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : null;
}

function metinParcalari(metin) {
  if (!metin) return [];
  try {
    const p = yazilar(metin);
    return Array.isArray(p) ? p : [String(metin)];
  } catch {
    return [String(metin)];
  }
}

function metinDugumleri(parcalar) {
  const cikti = [];
  for (const p of parcalar) {
    if (p === null || p === undefined || p === false) continue;
    if (typeof p === 'string') {
      cikti.push(p);
      continue;
    }
    const t = p.tip || p.tur || 'metin';
    const y = p.yazi ?? p.metin ?? p.deger ?? p.href ?? '';
    if (t === 'br' || t === 'satir') {
      cikti.push(el('br'));
    } else if (t === 'link' || t === 'bag' || t === 'url') {
      const href = guvenliHref(p.href || y);
      if (href) {
        cikti.push(el('a', {
          class: 'sb-link',
          href,
          target: '_blank',
          rel: 'noopener noreferrer',
        }, String(y || href)));
      } else {
        cikti.push(String(y));
      }
    } else if (t === 'kalin' || t === 'b') {
      cikti.push(el('strong', {}, String(y)));
    } else if (t === 'egik' || t === 'i') {
      cikti.push(el('em', {}, String(y)));
    } else if (t === 'cizili' || t === 's') {
      cikti.push(el('del', {}, String(y)));
    } else if (t === 'kod' || t === 'code') {
      cikti.push(el('code', { class: 'sb-kod' }, String(y)));
    } else if (t === 'tutar') {
      cikti.push(el('span', { class: 'sb-tutar' }, String(y)));
    } else {
      cikti.push(String(y));
    }
  }
  return cikti;
}

function tutarVarMi(m) {
  return m.tutar !== null && m.tutar !== undefined;
}

function akisGrupla(satirlar, bugun) {
  const gruplar = [];
  for (const o of akis(satirlar, bugun)) {
    if (o.tip === 'gun') gruplar.push({ etiket: o.yazi, mesajlar: [] });
    else gruplar.at(-1).mesajlar.push({ m: o.m, ilk: o.ilk, saat: o.m.saat || '' });
  }
  return gruplar;
}

function denetimCikar(paket, o) {
  return { hata: null, ad: paket.sohbet.ad, tur: paket.sohbet.tur, adet: o.adet, ilk: o.ilk, son: o.son, eksik: o.eksikDosya };
}

function uyariYap(sinif, ...cocuk) {
  if (ui.ctx && typeof ui.ctx.uyari === 'function') {
    return ui.ctx.uyari(sinif, ...cocuk);
  }
  return el('div', { class: `sb-uyari ${sinif || ''}`.trim() }, ...cocuk);
}

/* --- Bildirim & Vurgu --- */

function notGoster(yazi) {
  durum.notYazi = yazi;
  if (durum.notZaman) clearTimeout(durum.notZaman);
  if (ui.not) {
    ui.not.textContent = yazi;
    ui.not.classList.toggle('sb-gorunur', Boolean(yazi));
  }
  if (yazi) {
    durum.notZaman = setTimeout(() => {
      durum.notYazi = '';
      durum.notZaman = null;
      if (ui.not) ui.not.classList.remove('sb-gorunur');
    }, 3200);
  }
}

function mesajVurgula(id) {
  if (durum.vurguZaman) clearTimeout(durum.vurguZaman);
  if (ui.akis) {
    for (const n of ui.akis.querySelectorAll('.sb-vurgulu')) n.classList.remove('sb-vurgulu');
  }
  durum.vurguluId = id;
  const satir = ui.akis?.querySelector(`[data-mesaj-id="${CSS.escape(String(id))}"]`);
  if (satir) {
    satir.scrollIntoView({ behavior: 'smooth', block: 'center' });
    satir.classList.add('sb-vurgulu');
  }
  durum.vurguZaman = setTimeout(() => {
    durum.vurguluId = null;
    durum.vurguZaman = null;
    const eski = ui.akis?.querySelector(`[data-mesaj-id="${CSS.escape(String(id))}"]`);
    if (eski) eski.classList.remove('sb-vurgulu');
  }, 2400);
}

/* --- Küçük Resimler --- */

async function kucukleriGetir(satirlar) {
  if (!ui.ctx?.S?.sohbetKucukler || !Array.isArray(satirlar) || !satirlar.length) return;
  const eksikOzetler = [];
  for (const m of satirlar) {
    const ozet = m?.ek?.ozet;
    if (!ozet) continue;
    if (durum.kucukUrl.has(ozet) || durum.kucukIstendi.has(ozet)) continue;
    durum.kucukIstendi.add(ozet);
    eksikOzetler.push(ozet);
  }
  if (!eksikOzetler.length) return;
  try {
    const gelen = await ui.ctx.S.sohbetKucukler(eksikOzetler);
    if (!gelen) return;
    const eklenen = [];
    const ciftler = gelen instanceof Map ? Array.from(gelen.entries()) : Object.entries(gelen);
    for (const [ozet, url] of ciftler) {
      if (url) {
        durum.kucukUrl.set(ozet, url);
        eklenen.push(ozet);
      }
    }
    if (eklenen.length) kucukleriYerlestir(eklenen);
  } catch {
    // Küçük resim alınamazsa boş orantılı kutu korunur; tekrar denenebilmesi için işareti kaldır.
    for (const ozet of eksikOzetler) durum.kucukIstendi.delete(ozet);
  }
}

function kucukleriYerlestir(ozetler) {
  if (!ui.akis) return;
  for (const ozet of ozetler) {
    const url = durum.kucukUrl.get(ozet);
    if (!url) continue;
    const hedefler = (ui.kok || ui.akis).querySelectorAll(`[data-kucuk-ozet="${CSS.escape(ozet)}"]`);
    for (const kap of hedefler) {
      if (kap.querySelector('img')) continue;
      const tur = kap.getAttribute('data-kucuk-tur') || 'medya';
      const alt = kap.getAttribute('data-kucuk-alt') || 'Önizleme';
      const img = el('img', {
        class: tur === 'belge' ? 'sb-belge-kucuk' : 'sb-medya-img',
        src: url,
        alt,
        loading: 'lazy',
      });
      if (tur === 'belge') {
        kap.replaceChildren(img);
      } else {
        const bos = kap.querySelector('.sb-medya-bos');
        if (bos) bos.replaceWith(img);
        else kap.prepend(img);
      }
    }
  }
}

/* --- Veri Yükleme ve Gezinme --- */

async function sohbetleriYukle() {
  if (!ui.ctx?.S?.sohbetListe) return;
  durum.listeYukleniyor = true;
  solCiz();
  try {
    const liste = await ui.ctx.S.sohbetListe();
    durum.sohbetler = Array.isArray(liste) ? liste : [];
    if (durum.seciliId && !durum.sohbetler.some(s => s.id === durum.seciliId)) {
      durum.seciliId = null;
      durum.mesajlar = [];
      durum.darAcik = false;
    }
  } catch (e) {
    durum.sohbetler = durum.sohbetler || [];
    notGoster(e?.message || 'Sohbet listesi yüklenemedi.');
  } finally {
    durum.listeYukleniyor = false;
  }
  solCiz();
  if (!durum.seciliId && durum.sohbetler.length > 0 && window.innerWidth > 860) {
    sohbetAc(durum.sohbetler[0].id, { darAc: false });
  } else {
    ustCiz();
    akisCiz();
  }
}

async function sohbetAc(id, { darAc = true } = {}) {
  durum.seciliId = id;
  durum.darAcik = darAc;
  durum.istekNo += 1;
  const no = durum.istekNo;
  durum.mesajlar = [];
  durum.eskiVar = true;
  durum.yeniVar = false;
  durum.yukleniyor = true;
  durum.panel = null;
  durum.panelIstekNo += 1;
  durum.aramaKelime = '';
  durum.aramaAcik = false;
  durum.medya = null;
  durum.yanit = null;
  durum.aramaSonuc = [];
  durum.aramaYukleniyor = false;
  durum.tarihDeger = '';
  const okunmamis = seciliSohbet()?.okunmamis || 0;
  durum.okunmamisBas = null;
  if (okunmamis && darAc) isaretle(seciliSohbet(), { okunmamis: 0 }, { sessiz: true });
  sesiDurdur();
  durum.vurguluId = null;
  durum.kaydirmaYeri = null;

  darDurumGuncelle();
  solCiz();
  ustCiz();
  panelCiz();
  akisCiz();

  try {
    const satirlar = await ui.ctx.S.sohbetAkis({ sohbet_id: id, adet: SAYFA_ADET });
    if (no !== durum.istekNo) return;
    const dizi = Array.isArray(satirlar) ? satirlar : [];
    durum.mesajlar = mesajBirlestir([], dizi);
    durum.eskiVar = dizi.length >= SAYFA_ADET;
    durum.yeniVar = false;
    durum.yukleniyor = false;
    durum.okunmamisBas = okunmamis > 0 ? durum.mesajlar.filter(m => m.yon === 'gelen').slice(-okunmamis)[0]?.id ?? null : null;
    akisCiz({ altaIn: true });
    kucukleriGetir(durum.mesajlar);
  } catch (e) {
    if (no !== durum.istekNo) return;
    durum.yukleniyor = false;
    akisCiz();
    notGoster(e?.message || 'Mesajlar yüklenemedi.');
  }
}

/* --- İşaretler, menüler, WhatsApp'a geçiş --- */

function isaretle(s, d, { sessiz = false } = {}) {
  const eski = Object.fromEntries(Object.keys(d).map(k => [k, s[k]]));
  Object.assign(s, d);
  solCiz();
  const yaz = async () => {
    try { await ui.ctx.S.sohbetIsaretle(s.id, d); } catch (e) { Object.assign(s, eski); solCiz(); if (!sessiz) throw e; }
    if ('sabit' in d) { durum.sohbetler.sort((a, b) => Number(!!b.sabit) - Number(!!a.sabit) || String(b.son_zaman || '').localeCompare(String(a.son_zaman || ''))); solCiz(); }
    if (durum.panel === 'bilgi') panelCiz();
  };
  if (sessiz) yaz(); else ui.ctx.calistir(yaz);
}

function sohbetMenusu(s, x, y) {
  menuAc(ui.kok, { x, y, ust: s.ad, ogeler: [
    { yazi: s.okunmamis ? 'Okundu olarak işaretle' : 'Okunmadı olarak işaretle', simge: 'okunmadi', tikla: () => isaretle(s, { okunmamis: s.okunmamis ? 0 : -1 }) },
    { yazi: s.sabit ? 'Sabitlemeyi kaldır' : 'Sabitle', simge: 'pin', tikla: () => isaretle(s, { sabit: !s.sabit }) },
    { yazi: s.favori ? 'Favorilerden çıkar' : 'Favorilere ekle', simge: 'kalp', tikla: () => isaretle(s, { favori: !s.favori }) },
    { yazi: s.arsiv ? 'Arşivden çıkar' : 'Arşivle', simge: 'arsiv', tikla: () => isaretle(s, { arsiv: !s.arsiv }) },
    { yazi: s.tur === 'grup' ? 'Grup bilgisi' : 'Kişi bilgisi', simge: 'bilgi', tikla: async () => { await sohbetAc(s.id); panelAc('bilgi'); } },
    { yazi: 'Sohbeti kaldır', simge: 'sil', tehlike: true, tikla: () => kaldirModalAc(s) },
  ] });
}

const disariAc = adres => window.open(adres, '_blank', 'noopener');
const mesajYazisi = m => m.metin || m.ek?.ad || turYazi(m.tur) || '';

function yildizla(m) {
  const yeni = !m.yildiz;
  ui.ctx.calistir(async () => {
    await ui.ctx.S.mesajYildizla(m.id, yeni);
    m.yildiz = yeni;
    const yuklu = durum.mesajlar.find(x => x.id === m.id);
    if (yuklu) yuklu.yildiz = yeni;
    durum.genel.yildizli = null;
    akisCiz({ koru: true });
    if (durum.sekme === 'yildizli') sekmeAc('yildizli');
    if (durum.panel === 'yildiz') panelAc('yildiz');
    notGoster(yeni ? 'Mesaj yıldızlandı.' : 'Yıldız kaldırıldı.');
  });
}

async function ilet(m) {
  const yazi = mesajYazisi(m);
  if (navigator.share) { try { await navigator.share({ text: yazi }); } catch { /* vazgeçildi */ } return; }
  disariAc(waBagi('', yazi));
}

function yanitla(m) {
  durum.yanit = m;
  yazCiz();
  ui.yaz?.querySelector('textarea')?.focus();
}

function mesajMenusu(m, x, y) {
  const silindi = m.tur === 'silindi', belge = m.tur === 'belge' || m.tur === 'resim' || Boolean(m.islem) || tutarVarMi(m, metinParcalari(m.metin || ''));
  menuAc(ui.kok, { x, y, ust: `${tr(m.tarih)} ${m.saat || ''} · ${m.gonderen || ''}${m.duzenlendi ? ' · Düzenlendi' : ''}`, ogeler: [
    !silindi && { yazi: m.yildiz ? 'Yıldızı kaldır' : 'Yıldızla', simge: 'yildiz', tikla: () => yildizla(m) },
    !silindi && { yazi: 'Yanıtla', simge: 'yanit', tikla: () => yanitla(m) },
    !silindi && m.metin && { yazi: 'Kopyala', simge: 'kopya', tikla: () => ui.ctx.calistir(async () => { await navigator.clipboard.writeText(m.metin); notGoster('Kopyalandı.'); }) },
    !silindi && { yazi: 'İlet', simge: 'ilet', tikla: () => ilet(m) },
    belge && { yazi: 'Hareket yap', simge: 'para', tikla: () => ui.ctx.calistir(() => ui.ctx.hareketYap(m)) },
    belge && { yazi: m.islem === 'islendi' ? 'İşlendi işaretini kaldır' : 'İşlendi olarak işaretle', simge: 'tamam', tikla: () => islemDegistir(m, m.islem === 'islendi' ? null : 'islendi') },
    belge && { yazi: m.islem === 'gereksiz' ? '"Gerek yok" işaretini kaldır' : 'Gerek yok olarak işaretle', simge: 'kapat', tikla: () => islemDegistir(m, m.islem === 'gereksiz' ? null : 'gereksiz') },
  ] });
}

/* Fotoğraf ve video tam ekran açılır; pencereli görünümde eskisi gibi kendi penceresinde */
function medyaAc(m, liste = durum.mesajlar) {
  const acilir = x => x.ek && (x.ek.drive_id || ui.ctx.belgeVar(x.ek.ozet)) && ['resim', 'video'].includes(x.tur);
  if (ui.ctx.kabuk || !acilir(m)) return ui.ctx.calistir(() => ui.ctx.dosyaAc(m));
  sesiDurdur();
  goruntuleyici(document.body, liste.filter(acilir), m, {
    oku: ui.ctx.dosyaOku, kucuk: x => durum.kucukUrl.get(x.ek.ozet), ac: ui.ctx.dosyaAc,
    baslik: x => [el('b', {}, x.gonderen || ''), el('span', {}, `${tr(x.tarih)} ${x.saat || ''}`)],
    altlar: (x, kapat) => [
      simgeDugme('yildiz', x.yildiz ? 'Yıldızı kaldır' : 'Yıldızla', () => yildizla(x), x.yildiz ? 'sb-etkin' : ''),
      simgeDugme('sohbet', 'Sohbette göster', () => { kapat(); durum.panel = null; panelCiz(); mesajaGit(x); }),
      simgeDugme('para', 'Hareket yap', () => { kapat(); ui.ctx.calistir(() => ui.ctx.hareketYap(x)); }),
      simgeDugme('disa', 'Paylaş veya indir', () => { kapat(); ui.ctx.calistir(() => ui.ctx.dosyaAc(x)); }),
    ],
  });
}

/* --- Alt çubuk sekmeleri ve genel arama --- */

async function sekmeAc(sekme) {
  durum.sekme = sekme;
  durum.arsivAcik = false;
  solCiz();
  if (sekme === 'sohbetler') return;
  try {
    durum.genel[sekme] = await ui.ctx.S.mesajSuz({ cesit: sekme === 'aramalar' ? 'arama' : 'yildiz', adet: 200 });
  } catch (e) { durum.genel[sekme] = []; notGoster(e?.message || 'Liste alınamadı.'); }
  solCiz();
}

let listeZaman = null;
function listedeAra(kelime) {
  durum.listeKelime = kelime;
  durum.listeIstekNo += 1;
  const no = durum.listeIstekNo;
  clearTimeout(listeZaman);
  const k = kelime.trim();
  durum.listeSonuc = k.length >= 2 ? { yukleniyor: true, l: [] } : null;
  listeCiz();
  if (k.length < 2) return;
  listeZaman = setTimeout(async () => {
    let l = [];
    try { l = await ui.ctx.S.mesajSuz({ kelime: k, adet: 60 }); } catch (e) { notGoster(e?.message || 'Arama yapılamadı.'); }
    if (no !== durum.listeIstekNo) return;
    durum.listeSonuc = { yukleniyor: false, l };
    listeCiz();
  }, 350);
}

async function mesajdanAc(m) {
  if (m.sohbet_id !== durum.seciliId) await sohbetAc(m.sohbet_id);
  else { durum.darAcik = true; darDurumGuncelle(); }
  await mesajaGit(m);
}

async function enYenileriYukle() {
  if (!durum.seciliId) return;
  if (!durum.yeniVar && durum.mesajlar.length <= SAYFA_ADET * 2) {
    if (ui.akis) ui.akis.scrollTo({ top: ui.akis.scrollHeight, behavior: 'smooth' });
    return;
  }
  durum.istekNo += 1;
  const no = durum.istekNo;
  durum.yukleniyor = true;
  akisYuklemeGoster();
  try {
    const satirlar = await ui.ctx.S.sohbetAkis({ sohbet_id: durum.seciliId, adet: SAYFA_ADET });
    if (no !== durum.istekNo) return;
    const dizi = Array.isArray(satirlar) ? satirlar : [];
    durum.mesajlar = mesajBirlestir([], dizi);
    durum.eskiVar = dizi.length >= SAYFA_ADET;
    durum.yeniVar = false;
    durum.yukleniyor = false;
    akisCiz({ altaIn: true });
    kucukleriGetir(durum.mesajlar);
  } catch (e) {
    if (no !== durum.istekNo) return;
    durum.yukleniyor = false;
    akisCiz();
    notGoster(e?.message || 'En yeni mesajlar yüklenemedi.');
  }
}

async function eskileriYukle() {
  if (durum.yukleniyor || !durum.eskiVar || !durum.seciliId || !durum.mesajlar.length) return;
  durum.yukleniyor = true;
  const no = durum.istekNo;
  const ilkSira = durum.mesajlar[0].sira;
  akisYuklemeGoster('ust');
  try {
    const gelen = await ui.ctx.S.sohbetAkis({
      sohbet_id: durum.seciliId,
      once: ilkSira,
      adet: SAYFA_ADET,
    });
    if (no !== durum.istekNo) return;
    const dizi = Array.isArray(gelen) ? gelen : [];
    const eskiSayi = durum.mesajlar.length;
    durum.mesajlar = mesajBirlestir(dizi, durum.mesajlar);
    durum.eskiVar = dizi.length >= SAYFA_ADET && durum.mesajlar.length > eskiSayi;
    durum.yukleniyor = false;
    akisCiz({ koru: true });
    kucukleriGetir(dizi);
  } catch (e) {
    if (no !== durum.istekNo) return;
    durum.yukleniyor = false;
    akisYuklemeGoster();
    notGoster(e?.message || 'Eski mesajlar yüklenemedi.');
  }
}

async function yenileriYukle() {
  if (durum.yukleniyor || !durum.yeniVar || !durum.seciliId || !durum.mesajlar.length) return;
  durum.yukleniyor = true;
  const no = durum.istekNo;
  const sonSira = durum.mesajlar[durum.mesajlar.length - 1].sira;
  akisYuklemeGoster('alt');
  try {
    // sonra >= dahil olduğu için +1 fazla isteyip kimliğe göre tekilleştiririz (BigInt/string güvenli).
    const gelen = await ui.ctx.S.sohbetAkis({
      sohbet_id: durum.seciliId,
      sonra: sonSira,
      adet: SAYFA_ADET + 1,
    });
    if (no !== durum.istekNo) return;
    const dizi = Array.isArray(gelen) ? gelen : [];
    const eskiSayi = durum.mesajlar.length;
    durum.mesajlar = mesajBirlestir(durum.mesajlar, dizi);
    durum.yeniVar = dizi.length >= SAYFA_ADET + 1 && durum.mesajlar.length > eskiSayi;
    durum.yukleniyor = false;
    akisCiz({ koru: true });
    kucukleriGetir(dizi);
  } catch (e) {
    if (no !== durum.istekNo) return;
    durum.yukleniyor = false;
    akisYuklemeGoster();
    notGoster(e?.message || 'Yeni mesajlar yüklenemedi.');
  }
}

async function mesajaGit(hedef) {
  if (!hedef || !durum.seciliId) return;
  if (window.innerWidth <= 860 && durum.panel) {
    durum.panel = null;
    panelCiz();
    ustCiz();
  }
  const mevcut = durum.mesajlar.find(m => m.id === hedef.id);
  if (mevcut) {
    mesajVurgula(mevcut.id);
    return;
  }
  durum.istekNo += 1;
  const no = durum.istekNo;
  durum.yukleniyor = true;
  akisYuklemeGoster('ust');
  try {
    const [onceki, sonraki] = await Promise.all([
      ui.ctx.S.sohbetAkis({ sohbet_id: durum.seciliId, once: hedef.sira, adet: ATLA_YARI }),
      ui.ctx.S.sohbetAkis({ sohbet_id: durum.seciliId, sonra: hedef.sira, adet: ATLA_YARI }),
    ]);
    if (no !== durum.istekNo) return;
    const oDizi = Array.isArray(onceki) ? onceki : [];
    const sDizi = Array.isArray(sonraki) ? sonraki : [];
    durum.mesajlar = mesajBirlestir([...oDizi, hedef], sDizi);
    durum.eskiVar = oDizi.length >= ATLA_YARI;
    durum.yeniVar = sDizi.length >= ATLA_YARI;
    durum.yukleniyor = false;
    akisCiz();
    requestAnimationFrame(() => mesajVurgula(hedef.id));
    kucukleriGetir(durum.mesajlar);
  } catch (e) {
    if (no !== durum.istekNo) return;
    durum.yukleniyor = false;
    akisYuklemeGoster();
    notGoster(e?.message || 'Mesaja gidilemedi.');
  }
}

async function yanitaGit(yanit) {
  if (!yanit?.kimlik || !durum.seciliId) {
    notGoster('Yanıtlanan mesaj bilgisi eksik.');
    return;
  }
  const kimlik = String(yanit.kimlik);
  const ozet = kimlik.startsWith('wa:') ? kimlik : `wa:${kimlik}`;
  const yuklu = durum.mesajlar.find(m => m.ozet === ozet || m.ozet === kimlik);
  if (yuklu) {
    mesajVurgula(yuklu.id);
    return;
  }
  try {
    const satir = await ui.ctx.S.sohbetKimlikle(durum.seciliId, ozet);
    if (!satir) {
      notGoster('Yanıtlanan mesaj bu sohbette bulunamadı.');
      return;
    }
    await mesajaGit(satir);
  } catch {
    notGoster('Yanıtlanan mesaj bulunamadı.');
  }
}

async function tariheGit(tarih) {
  durum.tarihDeger = tarih;
  if (!tarih || !durum.seciliId) return;
  try {
    const satir = await ui.ctx.S.sohbetTarih(durum.seciliId, tarih);
    if (!satir) {
      notGoster(`${tr(tarih)} veya sonrasında mesaj bulunamadı.`);
      return;
    }
    await mesajaGit(satir);
  } catch (e) {
    notGoster(e?.message || 'Tarihe gidilemedi.');
  }
}

async function aramaYap(kelime) {
  const temiz = String(kelime || '').trim();
  durum.aramaKelime = temiz;
  if (!temiz || !durum.seciliId) {
    if (durum.panel === 'arama') {
      durum.panel = null;
      durum.aramaSonuc = [];
      panelCiz();
      ustCiz();
    }
    return;
  }
  durum.panel = 'arama';
  durum.panelIstekNo += 1;
  const pNo = durum.panelIstekNo;
  durum.aramaYukleniyor = true;
  durum.aramaSonuc = [];
  ustCiz();
  panelCiz();
  try {
    const sonuc = await ui.ctx.S.sohbetIcerikAra({
      sohbet_id: durum.seciliId,
      kelime: temiz,
      mesaj: Boolean(durum.aramaYer.mesaj),
      belge: Boolean(durum.aramaYer.belge),
      resim: Boolean(durum.aramaYer.resim),
      adet: 100,
    });
    if (pNo !== durum.panelIstekNo) return;
    durum.aramaSonuc = Array.isArray(sonuc) ? sonuc.slice() : [];
    durum.aramaYukleniyor = false;
    panelCiz();
  } catch (e) {
    if (pNo !== durum.panelIstekNo) return;
    durum.aramaYukleniyor = false;
    panelCiz();
    notGoster(e?.message || 'Arama yapılamadı.');
  }
}

async function islemsizleriAc() {
  if (!durum.seciliId) return;
  if (durum.panel === 'islemsiz') {
    durum.panel = null;
    durum.aramaSonuc = [];
    ustCiz();
    panelCiz();
    return;
  }
  durum.panel = 'islemsiz';
  durum.panelIstekNo += 1;
  const pNo = durum.panelIstekNo;
  durum.aramaYukleniyor = true;
  durum.aramaSonuc = [];
  ustCiz();
  panelCiz();
  try {
    const sonuc = await ui.ctx.S.sohbetAkis({
      sohbet_id: durum.seciliId,
      ekli: true,
      islemsiz: true,
      adet: 100,
    });
    if (pNo !== durum.panelIstekNo) return;
    durum.aramaSonuc = (Array.isArray(sonuc) ? sonuc : []).slice().reverse();
    durum.aramaYukleniyor = false;
    panelCiz();
  } catch (e) {
    if (pNo !== durum.panelIstekNo) return;
    durum.aramaYukleniyor = false;
    panelCiz();
    notGoster(e?.message || 'İşlenmemiş belgeler alınamadı.');
  }
}

function islemDegistir(m, yeniDurum) {
  ui.ctx.calistir(async () => {
    await ui.ctx.S.sohbetIslem(m.id, yeniDurum);
    m.islem = yeniDurum;
    // Kaydırma yerini bozmadan yalnız ilgili mesajın işlem çubuğunu güncelle
    const satir = ui.akis?.querySelector(`[data-mesaj-id="${CSS.escape(String(m.id))}"]`);
    if (satir) {
      const eskiBar = satir.querySelector('.sb-islem-bar');
      const yeniBar = islemBileseni(m, true);
      if (eskiBar && yeniBar) eskiBar.replaceWith(yeniBar);
    }
    if (durum.panel === 'islemsiz') {
      if (yeniDurum) {
        durum.aramaSonuc = durum.aramaSonuc.filter(x => x.id !== m.id);
      }
      panelCiz();
    }
  });
}

/* --- Paket Yükleme & Sohbet Kaldırma Modalları --- */

function paketModalAc() {
  durum.modal = {
    tur: 'paket',
    paketler: [],
    okunuyor: false,
    secimNo: 0,
    hata: '',
    suruyor: false,
    ilerleme: null,
    sonuc: null,
  };
  modalCiz();
}

function kaldirModalAc(sohbet) {
  if (!sohbet) return;
  durum.modal = {
    tur: 'kaldir',
    sohbet,
    girilen: '',
    suruyor: false,
  };
  modalCiz();
}

function telefonModalAc(sohbet) {
  durum.modal = { tur: 'telefon', sohbet, girilen: telefonYaz(sohbet.telefon), hata: '', suruyor: false };
  modalCiz();
  ui.modalKap?.querySelector('input')?.focus();
}

function telefonKaydet() {
  const m = durum.modal;
  if (!m || m.tur !== 'telefon' || m.suruyor) return;
  const telefon = telefonDuzelt(m.girilen);
  if (m.girilen.trim() && !telefon) {
    m.hata = 'Bu bir telefon numarası değil. Örnek: 05xx xxx xx xx; yurt dışı numarası + ile başlar.';
    modalCiz();
    return;
  }
  m.hata = '';
  m.suruyor = true;
  modalCiz();
  ui.ctx.calistir(async () => {
    try {
      await ui.ctx.S.sohbetTelefonYaz(m.sohbet.id, telefon);
      const s = (durum.sohbetler || []).find(x => x.id === m.sohbet.id);
      if (s) s.telefon = telefon;
      durum.modal = null;
      solCiz();
      ustCiz();
      notGoster(telefon ? 'Telefon numarası kaydedildi.' : 'Telefon numarası silindi.');
    } finally {
      m.suruyor = false;
      modalCiz();
    }
  });
}

function modalKapat() {
  if (durum.modal?.suruyor) return;
  durum.modal = null;
  modalCiz();
}

async function paketKlasorSec(dosyalar) {
  const m = durum.modal;
  if (!m || m.tur !== 'paket' || m.suruyor) return;
  const liste = Array.from(dosyalar || []);
  if (!liste.length) return;

  m.secimNo += 1;
  const no = m.secimNo;
  m.paketler = [];
  m.hata = '';
  m.ilerleme = null;
  m.sonuc = null;

  const bulunanlar = paketleriAyir(liste);
  if (!bulunanlar.length) {
    m.okunuyor = false;
    m.hata = 'Bu klasör sohbet paketi değil (paket.json yok). Fotoğraf, video, ses ve belge klasörünü Ayarlar > Dosya kuryesi > "Klasörden yükle" ile yükleyin.';
    modalCiz();
    return;
  }

  m.okunuyor = true;
  modalCiz();

  const okunan = [];
  const kimlikler = new Map();

  for (const { kok, dosya, kucukler } of bulunanlar) {
    const etiket = kok ? `${kok}/paket.json` : 'paket.json';
    let metin;
    try {
      metin = await dosya.text();
    } catch (e) {
      if (durum.modal !== m || m.secimNo !== no) return;
      m.okunuyor = false;
      m.hata = `${etiket} okunamadı: ${e?.message || 'dosya okuma hatası'}`;
      modalCiz();
      return;
    }
    if (durum.modal !== m || m.secimNo !== no) return;

    let paket;
    try {
      paket = JSON.parse(metin);
    } catch (e) {
      m.okunuyor = false;
      m.hata = `${etiket} okunamadı: ${e?.message || 'geçersiz JSON'}`;
      modalCiz();
      return;
    }

    let ozet;
    try {
      const sonuc = paketDenetle(paket);
      ozet = denetimCikar(paket, sonuc);
    } catch (e) {
      m.okunuyor = false;
      m.hata = `${kok ? `${kok}: ` : ''}${e?.message || 'Paket denetiminden geçemedi.'}`;
      modalCiz();
      return;
    }

    if (ozet.hata) {
      m.okunuyor = false;
      m.hata = `${kok ? `${kok}: ` : ''}${ozet.hata}`;
      modalCiz();
      return;
    }

    const kimlik = paket.sohbet.kimlik.trim();
    const onceki = kimlikler.get(kimlik);
    if (onceki !== undefined) {
      m.okunuyor = false;
      const ilkYer = onceki || 'paket.json';
      const buYer = kok || 'paket.json';
      m.hata = `Aynı sohbet kimliği birden çok pakette var (${ozet.ad}: ${ilkYer} ve ${buYer}).`;
      modalCiz();
      return;
    }
    kimlikler.set(kimlik, kok);

    okunan.push({
      paket,
      kucukler,
      denetim: ozet,
      sonuc: null,
      hata: null,
    });
  }

  if (durum.modal !== m || m.secimNo !== no) return;
  m.okunuyor = false;
  m.paketler = okunan;
  modalCiz();
}

function paketIlerlemeYazi(il) {
  if (!il) return '';
  const oran = il.toplam > 0 ? Math.min(100, Math.round((il.yapilan / il.toplam) * 100)) : 0;
  const adim = il.ne ? `${il.ne}: ${il.yapilan} / ${il.toplam}` : `${il.yapilan} / ${il.toplam}`;
  if (il.paketSayisi > 1) {
    return `${il.sira} / ${il.paketSayisi} · ${il.ad} · ${adim} (%${oran})`;
  }
  return `${adim} (%${oran})`;
}

function paketListeDurumGuncelle(m, p) {
  if (durum.modal !== m || !ui.modalKap) return;
  const idx = m.paketler.indexOf(p);
  if (idx < 0) return;
  const durumEl = ui.modalKap.querySelector(`[data-paket-idx="${idx}"] .sb-paket-durum`);
  if (!durumEl) return;
  if (p.hata) {
    koy(durumEl, ' · ', el('strong', { class: 'sb-metin-uyari' }, 'Olmadı'));
  } else if (p.sonuc) {
    koy(durumEl, ' · ', el('strong', {}, 'Tamam'));
  } else {
    durumEl.replaceChildren();
  }
}

function paketYukleBaslat() {
  const m = durum.modal;
  if (!m || m.tur !== 'paket' || !m.paketler.length || m.hata || m.okunuyor || m.suruyor) return;
  const hedefler = m.paketler.filter(p => !p.sonuc || p.hata);
  if (!hedefler.length) return;

  const coklu = m.paketler.length > 1;
  for (const p of hedefler) p.hata = null;
  m.suruyor = true;
  m.sonuc = null;
  const ilk = hedefler[0];
  m.ilerleme = coklu
    ? {
      yapilan: 0,
      toplam: ilk.denetim?.adet || 0,
      ne: 'Hazırlanıyor…',
      sira: 1,
      paketSayisi: hedefler.length,
      ad: ilk.denetim.ad,
    }
    : { yapilan: 0, toplam: ilk.denetim?.adet || 0, ne: 'Hazırlanıyor…' };
  modalCiz();

  ui.ctx.calistir(async () => {
    try {
      if (!coklu) {
        const p = hedefler[0];
        const sonuc = await ui.ctx.S.sohbetPaketYukle(
          p.paket,
          p.kucukler,
          (yapilan, toplam, ne) => {
            if (durum.modal !== m) return;
            m.ilerleme = { yapilan, toplam, ne };
            paketIlerlemeGuncelle();
          },
        );
        p.sonuc = sonuc || { eklenen: 0, atlanan: 0, resim: 0 };
        p.hata = null;
        m.sonuc = {
          eklenen: p.sonuc.eklenen ?? 0,
          atlanan: p.sonuc.atlanan ?? 0,
          resim: p.sonuc.resim ?? 0,
        };
      } else {
        for (let i = 0; i < hedefler.length; i++) {
          const p = hedefler[i];
          m.ilerleme = {
            yapilan: 0,
            toplam: p.denetim?.adet || 0,
            ne: 'Hazırlanıyor…',
            sira: i + 1,
            paketSayisi: hedefler.length,
            ad: p.denetim.ad,
          };
          paketIlerlemeGuncelle();
          try {
            const sonuc = await ui.ctx.S.sohbetPaketYukle(
              p.paket,
              p.kucukler,
              (yapilan, toplam, ne) => {
                if (durum.modal !== m) return;
                m.ilerleme = {
                  yapilan,
                  toplam,
                  ne,
                  sira: i + 1,
                  paketSayisi: hedefler.length,
                  ad: p.denetim.ad,
                };
                paketIlerlemeGuncelle();
              },
            );
            p.sonuc = sonuc || { eklenen: 0, atlanan: 0, resim: 0 };
            p.hata = null;
          } catch (e) {
            p.sonuc = null;
            p.hata = e?.message || 'Yükleme başarısız.';
          }
          paketListeDurumGuncelle(m, p);
        }

        const toplam = { eklenen: 0, atlanan: 0, resim: 0 };
        for (const p of m.paketler) {
          if (!p.sonuc) continue;
          toplam.eklenen += p.sonuc.eklenen ?? 0;
          toplam.atlanan += p.sonuc.atlanan ?? 0;
          toplam.resim += p.sonuc.resim ?? 0;
        }
        m.sonuc = toplam;
      }

      durum.kucukIstendi.clear();
      await sohbetleriYukle();
      if (durum.seciliId) await enYenileriYukle();
    } finally {
      m.suruyor = false;
      modalCiz();
    }
  });
}

function paketIlerlemeGuncelle() {
  const m = durum.modal;
  if (!m || !ui.modalKap) return;
  const yaziEl = ui.modalKap.querySelector('.sb-ilerleme-yazi');
  const dolguEl = ui.modalKap.querySelector('.sb-ilerleme-dolgu');
  const il = m.ilerleme;
  if (!il) return;
  const oran = il.toplam > 0 ? Math.min(100, Math.round((il.yapilan / il.toplam) * 100)) : 0;
  if (yaziEl) yaziEl.textContent = paketIlerlemeYazi(il);
  if (dolguEl) dolguEl.style.width = `${oran}%`;
}

function sohbetKaldirOnayla() {
  const m = durum.modal;
  if (!m || m.tur !== 'kaldir' || m.suruyor) return;
  if (m.girilen.trim() !== String(m.sohbet.ad || '').trim()) return;
  m.suruyor = true;
  modalCiz();

  const kaldirilanId = m.sohbet.id;
  ui.ctx.calistir(async () => {
    try {
      await ui.ctx.S.sohbetKaldir(kaldirilanId);
      durum.modal = null;
      if (durum.seciliId === kaldirilanId) {
        durum.seciliId = null;
        durum.mesajlar = [];
        durum.panel = null;
        durum.darAcik = false;
        durum.istekNo += 1;
      }
      darDurumGuncelle();
      await sohbetleriYukle();
      notGoster('Sohbet kaldırıldı.');
    } finally {
      if (durum.modal === m) m.suruyor = false;
      modalCiz();
    }
  });
}

/* --- Arayüz Çizimi --- */

function darDurumGuncelle() {
  if (!ui.kok) return;
  const acik = Boolean(durum.darAcik && durum.seciliId);
  ui.kok.classList.toggle('sb-acik', acik);
  document.documentElement.classList.toggle('sb-tam', acik);   // telefonda sohbet açıkken arkadaki sayfa kaymasın
}

const SEKMELER = [['sohbetler', 'Sohbetler', 'sohbet'], ['aramalar', 'Aramalar', 'telefon'], ['yildizli', 'Yıldızlı', 'yildiz']];
const SUZGECLER = [['tumu', 'Tümü'], ['okunmamis', 'Okunmamış'], ['favori', 'Favoriler'], ['grup', 'Gruplar']];

const avatar = (s, sinif = '') => el('span', { class: `sb-avatar ${sinif}${s.tur === 'grup' ? ' sb-avatar-grup' : ''}`.trim(), 'aria-hidden': 'true' }, basHarf(s.ad));

function solCiz() {
  if (!ui.solListe || !ui.solBaslik) return;
  const liste = durum.sohbetler || [], okunmamis = liste.filter(s => s.okunmamis && !s.arsiv).length;
  const baslik = SEKMELER.find(x => x[0] === durum.sekme)[1];
  koy(ui.solAlt, ...SEKMELER.map(([k, ad, sim]) => el('button', { type: 'button', role: 'tab', class: `sb-sekme${durum.sekme === k ? ' sb-etkin' : ''}`, 'aria-selected': durum.sekme === k ? 'true' : 'false', onclick: () => sekmeAc(k) },
    el('span', { class: 'sb-sekme-simge' }, simge(sim), k === 'sohbetler' && okunmamis ? el('span', { class: 'sb-sekme-sayi' }, String(okunmamis)) : null), el('span', {}, ad))));
  if (durum.sekme !== 'sohbetler' || durum.arsivAcik) {
    koy(ui.solBaslik, el('div', { class: 'sb-sol-cubuk' }, durum.arsivAcik ? simgeDugme('geri', 'Sohbetlere dön', () => { durum.arsivAcik = false; solCiz(); }) : null), el('h2', { class: 'sb-sol-ad' }, durum.arsivAcik ? 'Arşivlenmiş' : baslik));
    listeCiz();
    return;
  }
  const odakta = document.activeElement?.classList?.contains('sb-liste-ara');
  const ara = el('input', { type: 'search', class: 'sb-liste-ara', placeholder: 'Ara', 'aria-label': 'Sohbetlerde ve bütün mesajlarda ara', value: durum.listeKelime, oninput: e => listedeAra(e.target.value) });
  koy(ui.solBaslik,
    el('div', { class: 'sb-sol-cubuk' },
      el('span', {}),
      simgeDugme('arti', 'Paket yükle', paketModalAc, 'sb-yesil-btn'),
    ),
    el('h2', { class: 'sb-sol-ad' }, baslik),
    el('div', { class: 'sb-ara-kap' }, simge('ara'), ara),
    el('div', { class: 'sb-suzgec' }, ...SUZGECLER.map(([k, ad]) => el('button', { type: 'button', class: `sb-suz${durum.suz === k ? ' sb-etkin' : ''}`, 'aria-pressed': durum.suz === k ? 'true' : 'false', onclick: () => { durum.suz = k; solCiz(); } }, `${ad}${k === 'okunmamis' && okunmamis ? ` ${okunmamis}` : ''}`))),
  );
  if (odakta) { ara.focus(); ara.setSelectionRange(ara.value.length, ara.value.length); }
  listeCiz();
}

const bosSol = yazi => el('div', { class: 'sb-bos-sol' }, yazi);

function sohbetOgesi(s) {
  const secili = s.id === durum.seciliId, okunmamis = s.okunmamis || 0;
  const oge = el('button', {
    type: 'button',
    class: `sb-sohbet-oge${secili ? ' sb-secili' : ''}${okunmamis ? ' sb-okunmamis' : ''}`,
    'aria-current': secili ? 'true' : undefined,
    onclick: () => sohbetAc(s.id, { darAc: true }),
  },
    avatar(s),
    el('span', { class: 'sb-sohbet-govde' },
      el('span', { class: 'sb-sohbet-ust' },
        el('span', { class: 'sb-sohbet-ad' }, s.ad || 'Sohbet'),
        el('span', { class: 'sb-sohbet-zaman' }, listeZamani(s.son_zaman, ui.ctx?.bugun)),
      ),
      el('span', { class: 'sb-sohbet-alt' },
        el('span', { class: 'sb-sohbet-onizleme' }, s.son_metin || '—'),
        el('span', { class: 'sb-sohbet-isaret' },
          s.favori ? simge('kalp') : null,
          s.sabit ? simge('pin') : null,
          okunmamis ? el('span', { class: 'sb-okunmamis-sayi', 'aria-label': 'Okunmamış' }, okunmamis > 0 ? String(okunmamis) : '') : null,
        ),
      ),
    ),
  );
  basiliTut(oge, (x, y) => sohbetMenusu(s, x, y));
  return kaydir(oge, { sag: () => isaretle(s, { okunmamis: s.okunmamis ? 0 : -1 }), sol: () => isaretle(s, { arsiv: !s.arsiv }) });
}

/* Başka sohbetlerden gelen mesaj satırı: arama sonucu, yıldızlı */
function mesajOgesi(m, aranan = '') {
  const s = (durum.sohbetler || []).find(x => x.id === m.sohbet_id), metin = onizleme(m) || m.ek?.ad || 'Mesaj';
  return el('button', { type: 'button', class: 'sb-sohbet-oge sb-mesaj-oge', onclick: () => ui.ctx.calistir(() => mesajdanAc(m)) },
    el('span', { class: 'sb-sohbet-govde' },
      el('span', { class: 'sb-sohbet-ust' }, el('span', { class: 'sb-sohbet-ad' }, s?.ad || m.sohbet || 'Sohbet'), el('span', { class: 'sb-sohbet-zaman' }, tr(m.tarih))),
      el('span', { class: 'sb-sohbet-onizleme' }, `${m.yon === 'giden' ? 'Ben' : m.gonderen || ''}: `, ...(aranan ? vurguluDugumler(metin, aranan) : [metin])),
    ));
}

function aramaOgesi(m) {
  const s = (durum.sohbetler || []).find(x => x.id === m.sohbet_id), cevapsiz = /cevapsız/.test(m.metin || '') && m.yon === 'gelen';
  return el('div', { class: 'sb-sohbet-oge sb-arama-oge' },
    avatar(s || { ad: m.sohbet }),
    el('button', { type: 'button', class: 'sb-sohbet-govde sb-duz-btn', onclick: () => ui.ctx.calistir(() => mesajdanAc(m)) },
      el('span', { class: 'sb-sohbet-ust' }, el('span', { class: `sb-sohbet-ad${cevapsiz ? ' sb-cevapsiz' : ''}` }, s?.ad || m.sohbet || 'Sohbet'), el('span', { class: 'sb-sohbet-zaman' }, `${listeZamani(new Date(m.sira / 1000).toISOString(), ui.ctx?.bugun)}`)),
      el('span', { class: 'sb-sohbet-onizleme' }, `${m.yon === 'giden' ? '↗ Giden' : cevapsiz ? '↙ Cevapsız' : '↙ Gelen'} · ${(m.metin || 'Arama').replace(' · cevapsız', '')}`),
    ),
    s?.telefon ? el('a', { class: 'sb-simge-btn', href: `tel:${s.telefon}`, 'aria-label': `${s.ad} kişisini telefonla ara`, title: 'Telefonla ara' }, simge('telefon')) : null);
}

function listeCiz() {
  if (!ui.solListe) return;
  const liste = durum.sohbetler || [];
  if (durum.sekme !== 'sohbetler') {
    const l = durum.genel[durum.sekme];
    koy(ui.solListe, ...(l === null ? [bosSol('Yükleniyor…')] : l.length ? l.map(m => (durum.sekme === 'aramalar' ? aramaOgesi(m) : mesajOgesi(m))) : [bosSol(durum.sekme === 'aramalar' ? 'Sohbetlerde arama kaydı yok.' : 'Yıldızlı mesaj yok. Bir mesaja basılı tutup "Yıldızla" deyin.')]));
    return;
  }
  if (!liste.length) { koy(ui.solListe, bosSol(durum.listeYukleniyor || durum.sohbetler === null ? 'Sohbetler yükleniyor…' : 'Henüz yüklü sohbet yok.')); return; }
  const gorunen = listeSuz(liste, { sekme: durum.suz, kelime: durum.listeKelime, arsiv: durum.arsivAcik });
  const arsivde = !durum.arsivAcik && !durum.listeKelime.trim() && durum.suz === 'tumu' ? liste.filter(s => s.arsiv).length : 0, son = durum.listeSonuc;
  koy(ui.solListe,
    arsivde ? el('button', { type: 'button', class: 'sb-arsiv-oge', onclick: () => { durum.arsivAcik = true; solCiz(); } }, simge('arsiv'), el('span', {}, 'Arşivlenmiş'), el('span', { class: 'sb-sohbet-zaman' }, String(arsivde))) : null,
    son && gorunen.length ? el('div', { class: 'sb-liste-baslik' }, 'Sohbetler') : null,
    ...gorunen.map(sohbetOgesi),
    son ? el('div', { class: 'sb-liste-baslik' }, 'Mesajlar') : null,
    ...(son ? (son.yukleniyor ? [bosSol('Aranıyor…')] : son.l.length ? son.l.map(m => mesajOgesi(m, durum.listeKelime)) : [bosSol('Mesajlarda bulunmadı.')]) : []),
    !son && !gorunen.length ? bosSol(durum.listeKelime.trim() ? 'Bu adla sohbet yok.' : { okunmamis: 'Okunmamış sohbet yok.', favori: 'Favori sohbet yok. Bir sohbete basılı tutup "Favorilere ekle" deyin.', grup: 'Grup sohbeti yok.' }[durum.suz] || 'Arşivde sohbet yok.') : null,
  );
}

function ustCiz() {
  if (!ui.ust) return;
  const s = seciliSohbet();
  yazCiz();
  if (!s) { koy(ui.ust); ui.ust.hidden = true; return; }
  ui.ust.hidden = false;

  const aramaGirdi = el('input', {
    type: 'search',
    class: 'sb-arama-girdi',
    placeholder: 'Sohbette ara',
    'aria-label': 'Sohbette ara',
    value: durum.aramaKelime,
    oninput: (e) => {
      durum.aramaKelime = e.target.value;
      if (!e.target.value && durum.panel === 'arama') {
        durum.panel = null;
        durum.aramaSonuc = [];
        panelCiz();
      }
    },
    onkeydown: (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        aramaYap(e.target.value);
      }
    },
  });

  const aramaYerSecenek = [
    ['mesaj', 'Mesajlar'],
    ['belge', 'Belge içi'],
    ['resim', 'Resim içi'],
  ];

  const aramaYerGrup = el('fieldset', { class: 'sb-arama-yer' },
    el('legend', { class: 'sb-arama-yer-baslik' }, 'Nerede aransın'),
    ...aramaYerSecenek.map(([anahtar, etiket]) => {
      const kutu = el('input', {
        type: 'checkbox',
        class: 'sb-arama-yer-kutu',
        onchange: (e) => {
          const isaretli = e.target.checked;
          if (!isaretli) {
            const baskaSecili = aramaYerSecenek.some(([k]) => k !== anahtar && durum.aramaYer[k]);
            if (!baskaSecili) {
              e.target.checked = true;
              return;
            }
          }
          durum.aramaYer[anahtar] = isaretli;
          if (durum.panel === 'arama' && String(durum.aramaKelime || '').trim()) {
            aramaYap(durum.aramaKelime);
          }
        },
      });
      kutu.defaultChecked = Boolean(durum.aramaYer[anahtar]);
      kutu.checked = kutu.defaultChecked;
      return el('label', { class: 'sb-arama-yer-sec' },
        kutu,
        el('span', {}, etiket),
      );
    }),
  );

  const tarihGirdi = el('input', {
    type: 'date',
    class: 'sb-tarih-girdi',
    'aria-label': 'Tarihe git',
    title: 'Tarihe git',
    value: durum.tarihDeger,
    onchange: (e) => tariheGit(e.target.value),
  });

  const baskaOkunmamis = (durum.sohbetler || []).filter(x => x.okunmamis && !x.arsiv && x.id !== s.id).length;
  koy(ui.ust,
    el('div', { class: 'sb-ust-sol' },
      el('button', {
        type: 'button',
        class: 'sb-geri',
        'aria-label': 'Sohbet listesine dön',
        onclick: () => {
          durum.darAcik = false;
          sesiDurdur();
          darDurumGuncelle();
        },
      }, simge('geri'), baskaOkunmamis ? el('span', {}, String(baskaOkunmamis)) : null),
      el('button', { type: 'button', class: 'sb-ust-kisi', 'aria-label': `${s.ad}: bilgiler`, onclick: () => panelAc(durum.panel === 'bilgi' ? null : 'bilgi') },
        avatar(s, 'sb-avatar-kucuk'),
        el('span', { class: 'sb-ust-kimlik' },
          el('span', { class: 'sb-ust-baslik' }, s.ad || 'Sohbet'),
          el('span', { class: 'sb-ust-alt' }, s.telefon ? telefonYaz(s.telefon) : `bilgiler için dokunun`),
        ),
      ),
    ),
    el('div', { class: 'sb-ust-sag' },
      s.telefon ? el('a', { class: 'sb-simge-btn', href: `tel:${s.telefon}`, 'aria-label': 'Telefonla ara', title: 'Telefonla ara' }, simge('telefon')) : null,
      simgeDugme('ara', 'Sohbette ara', () => { durum.aramaAcik = !durum.aramaAcik; if (!durum.aramaAcik && durum.panel === 'arama') { durum.panel = null; panelCiz(); } ustCiz(); if (durum.aramaAcik) ui.ust.querySelector('.sb-arama-girdi')?.focus(); }, durum.aramaAcik ? 'sb-etkin' : ''),
      simgeDugme('menu', 'Sohbet menüsü', e => {
        const k = e.currentTarget.getBoundingClientRect();
        menuAc(ui.kok, { x: k.right, y: k.bottom, ogeler: [
          { yazi: 'İşlenmemiş belgeler', simge: 'belge', tikla: islemsizleriAc },
          { yazi: 'Medya, bağlantılar ve belgeler', simge: 'resim', tikla: () => panelAc('medya') },
          { yazi: 'Yıldızlı mesajlar', simge: 'yildiz', tikla: () => panelAc('yildiz') },
          { yazi: 'Tarihe git', simge: 'takvim', tikla: () => { durum.aramaAcik = true; ustCiz(); const t = ui.ust.querySelector('.sb-tarih-girdi'); t?.focus(); try { t?.showPicker(); } catch { /* seçici elle açılır */ } } },
          { yazi: s.tur === 'grup' ? 'Grup bilgisi' : 'Kişi bilgisi', simge: 'bilgi', tikla: () => panelAc('bilgi') },
        ] });
      }),
    ),
    durum.aramaAcik ? el('div', { class: 'sb-ust-arac' }, aramaGirdi, tarihGirdi, aramaYerGrup) : null,
  );
}

/* Yazı kutusu: site WhatsApp'a bağlı değildir, yazı kişinin WhatsApp'ında hazır açılır ve oradan gönderilir */
function yazCiz() {
  if (!ui.yaz) return;
  const s = seciliSohbet();
  if (!s || s.tur === 'grup') { koy(ui.yaz); ui.yaz.hidden = true; return; }
  ui.yaz.hidden = false;
  const gonder = () => {
    const metin = kutu.value.trim();
    if (!metin) return;
    if (!s.telefon) { notGoster('Önce bu kişinin telefon numarasını ekleyin.'); telefonModalAc(s); return; }
    disariAc(waBagi(s.telefon, yanitliMetin(durum.yanit, metin)));
    durum.taslak.delete(s.id);
    durum.yanit = null;
    yazCiz();
    notGoster("Yazınız WhatsApp'ta açıldı, oradan gönderin. Buraya bir sonraki paketle gelir.");
  };
  const dugme = simgeDugme('gonder', "WhatsApp'ta aç", gonder, 'sb-gonder');
  const boy = () => { kutu.style.height = 'auto'; kutu.style.height = `${Math.min(120, kutu.scrollHeight + 2)}px`; dugme.hidden = !kutu.value.trim(); };
  const kutu = el('textarea', {
    class: 'sb-yaz-kutu', rows: 1, placeholder: "WhatsApp'tan yaz", 'aria-label': "Mesaj: WhatsApp'ta açılır", value: durum.taslak.get(s.id) || '',
    oninput: () => { durum.taslak.set(s.id, kutu.value); boy(); },
    onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && innerWidth > 860) { e.preventDefault(); gonder(); } },
  });
  koy(ui.yaz,
    durum.yanit ? el('div', { class: 'sb-yaz-yanit' }, el('span', { class: 'sb-yanit' }, el('span', { class: 'sb-yanit-ad' }, durum.yanit.gonderen || ''), el('span', { class: 'sb-yanit-metin' }, onizleme(durum.yanit))), simgeDugme('kapat', 'Yanıttan vazgeç', () => { durum.yanit = null; yazCiz(); })) : null,
    el('div', { class: 'sb-yaz-satir' }, kutu, dugme));
  boy();
}

function akisYuklemeGoster(konum) {
  if (!ui.akis) return;
  for (const n of ui.akis.querySelectorAll('.sb-yukleniyor-serit')) n.remove();
  if (!konum || !durum.yukleniyor) return;
  const serit = el('div', { class: 'sb-yukleniyor-serit' }, 'Yükleniyor…');
  if (konum === 'ust') ui.akis.prepend(serit);
  else ui.akis.append(serit);
}

function gorunenCapayiAl() {
  if (!ui.akis) return null;
  const ust = ui.akis.scrollTop;
  const elemanlar = ui.akis.querySelectorAll('[data-mesaj-id]');
  for (const n of elemanlar) {
    if (n.offsetTop + n.offsetHeight >= ust) {
      return {
        id: n.getAttribute('data-mesaj-id'),
        fark: n.offsetTop - ust,
        scrollHeight: ui.akis.scrollHeight,
        scrollTop: ust,
      };
    }
  }
  return { id: null, fark: 0, scrollHeight: ui.akis.scrollHeight, scrollTop: ust };
}

function altInGuncelle() {
  if (!ui.altIn || !ui.akis) return;
  const alttanUzak = ui.akis.scrollHeight - ui.akis.scrollTop - ui.akis.clientHeight;
  const goster = Boolean(durum.seciliId) && (durum.yeniVar || alttanUzak > 220);
  ui.altIn.classList.toggle('sb-gorunur', goster);
}

function akisCiz({ koru = false, altaIn = false } = {}) {
  if (!ui.akis) return;
  const capa = koru ? gorunenCapayiAl() : null;
  const s = seciliSohbet();
  const liste = durum.sohbetler;

  if (liste && liste.length === 0) {
    koy(ui.akis, 
      el('div', { class: 'sb-bos-ekran' },
        el('div', { class: 'sb-bos-kart' },
          el('h3', { class: 'sb-bos-baslik' }, 'Sohbetler henüz boş'),
          el('p', { class: 'sb-bos-aciklama' },
            'WhatsApp yedeğinden üretilen paket klasörünü (paket.json ve kucuk klasörü) seçerek yazışmaları buraya aktarabilirsiniz. Aynı paket yeniden yüklenirse var olan mesajlar atlanır; belgeler muhasebeye kendiliğinden düşmez.',
          ),
          el('button', {
            type: 'button',
            class: 'sb-btn sb-birincil',
            onclick: paketModalAc,
          }, 'Paket yükle'),
        ),
      ),
    );
    altInGuncelle();
    return;
  }

  if (!s) {
    koy(ui.akis, 
      el('div', { class: 'sb-bos-ekran' },
        el('div', { class: 'sb-bos-kart' },
          el('p', { class: 'sb-bos-aciklama' },
            durum.listeYukleniyor ? 'Sohbetler yükleniyor…' : 'Mesajları görmek için soldan bir sohbet seçin.',
          ),
        ),
      ),
    );
    altInGuncelle();
    return;
  }

  if (durum.yukleniyor && !durum.mesajlar.length) {
    koy(ui.akis, 
      el('div', { class: 'sb-bos-ekran' },
        el('div', { class: 'sb-yukleniyor-serit' }, 'Mesajlar yükleniyor…'),
      ),
    );
    altInGuncelle();
    return;
  }

  if (!durum.mesajlar.length) {
    koy(ui.akis, 
      el('div', { class: 'sb-bos-ekran' },
        el('div', { class: 'sb-bos-kart' },
          el('p', { class: 'sb-bos-aciklama' }, 'Bu sohbette görüntülenecek mesaj yok.'),
        ),
      ),
    );
    altInGuncelle();
    return;
  }

  const grupMu = s.tur === 'grup';
  const gruplar = akisGrupla(durum.mesajlar, ui.ctx?.bugun);
  const parcalar = [];

  if (!durum.eskiVar) {
    parcalar.push(el('div', { class: 'sb-bas-not' }, 'Sohbetin başı'));
  }

  for (const g of gruplar) {
    parcalar.push(
      el('section', { class: 'sb-gun-grup' },
        g.etiket ? el('div', { class: 'sb-gun-kap' }, el('span', { class: 'sb-gun' }, g.etiket)) : null,
        ...g.mesajlar.flatMap((oge, i) => {
          const sonraki = g.mesajlar[i + 1], son = !sonraki || sonraki.ilk || ortaMi(sonraki.m);
          return [oge.m.id === durum.okunmamisBas ? el('div', { class: 'sb-okunmamis-cizgi' }, el('span', {}, 'Okunmamış mesajlar')) : null, balonSatir(oge, grupMu, son)];
        }),
      ),
    );
  }

  koy(ui.akis, ...parcalar);

  if (altaIn) {
    ui.akis.scrollTop = ui.akis.scrollHeight;
    durum.kaydirmaYeri = ui.akis.scrollTop;
  } else if (capa) {
    const hedef = capa.id
      ? ui.akis.querySelector(`[data-mesaj-id="${CSS.escape(capa.id)}"]`)
      : null;
    if (hedef) {
      ui.akis.scrollTop = hedef.offsetTop - capa.fark;
    } else {
      ui.akis.scrollTop = capa.scrollTop + (ui.akis.scrollHeight - capa.scrollHeight);
    }
    durum.kaydirmaYeri = ui.akis.scrollTop;
  }
  altInGuncelle();
}

const ortaMi = m => m.yon === 'sistem' || m.tur === 'sistem' || m.tur === 'arama';

function balonSatir(oge, grupMu, son) {
  const { m, ilk, saat, tutar } = oge;
  const vurgulu = durum.vurguluId === m.id;

  // Sistem veya arama mesajları ortada küçük rozet
  if (ortaMi(m)) {
    const yazi = m.tur === 'arama'
      ? [simge('telefon'), `${m.metin || turYazi('arama')}${saat ? ` · ${saat}` : ''}`]
      : (m.metin || turYazi('sistem'));
    return el('div', {
      class: `sb-satir sb-satir-orta${vurgulu ? ' sb-vurgulu' : ''}`,
      'data-mesaj-id': String(m.id),
    },
      el('div', { class: 'sb-balon sb-orta-not' }, ...[yazi].flat()),
    );
  }

  const giden = m.yon === 'giden';
  const silindi = m.tur === 'silindi';
  const parcalar = !silindi && m.metin ? metinParcalari(m.metin) : [];
  const tutarVar = !silindi && tutarVarMi(m, parcalar, tutar);
  const islemGoster = !silindi && (m.tur === 'belge' || m.tur === 'resim' || tutarVar || Boolean(m.islem));

  const icerik = [];

  if (grupMu && !giden && ilk && m.gonderen) {
    icerik.push(el('div', { class: `sb-gonderen sb-gond-${gonderenRenkNo(m.gonderen)}` }, m.gonderen));
  }

  if (m.iletildi && !silindi) {
    icerik.push(el('div', { class: 'sb-iletildi' }, '↪ İletildi'));
  }

  if (m.yanit && !silindi) {
    const yanitOzet = onizleme(m.yanit) || m.yanit.metin || turYazi(m.yanit.tur) || 'Mesaj';
    icerik.push(
      el('button', {
        type: 'button',
        class: 'sb-yanit',
        onclick: () => yanitaGit(m.yanit),
      },
        el('span', { class: 'sb-yanit-ad' }, m.yanit.gonderen || 'Mesaj'),
        el('span', { class: 'sb-yanit-metin' }, yanitOzet),
      ),
    );
  }

  if (silindi) {
    icerik.push(el('div', { class: 'sb-silindi' }, '⊘ Bu mesaj silindi'));
    if (m.ek) icerik.push(ekBileseni({ ...m, tur: 'belge' }));   // silinen mesajın sonradan bulunan dosyası
  } else {
    if (m.ek) {
      icerik.push(ekBileseni(m));
    } else if (m.tur && m.tur !== 'metin' && !m.metin) {
      icerik.push(el('div', { class: 'sb-tur-not' }, turYazi(m.tur) || m.tur));
    }
    if (m.metin) {
      icerik.push(el('div', { class: 'sb-metin' }, ...metinDugumleri(parcalar)));
    }
  }
  const yalnizMedya = !silindi && m.ek && !m.metin && ['resim', 'video'].includes(m.tur) && !(grupMu && !giden && ilk) && !m.iletildi && !m.yanit;

  // Alt bilgi: düzenlendi + saat
  icerik.push(
    el('div', { class: 'sb-alt-bilgi' },
      m.yildiz ? el('span', { class: 'sb-yildiz', title: 'Yıldızlı' }, simge('yildizDolu')) : null,
      m.duzenlendi && !silindi ? el('span', { class: 'sb-duzenlendi' }, 'Düzenlendi') : null,
      el('span', { class: 'sb-saat' }, saat),
    ),
  );

  const balon = el('div', { class: `sb-balon ${giden ? 'sb-giden' : 'sb-gelen'}${ilk ? ' sb-ilk' : ''}${son ? ' sb-son' : ''}${yalnizMedya ? ' sb-yalniz-medya' : ''}` },
    ...icerik,
    el('button', { type: 'button', class: 'sb-balon-menu', 'aria-label': 'Mesaj menüsü', onclick: e => { const k = e.currentTarget.getBoundingClientRect(); mesajMenusu(m, k.left, k.bottom); } }, simge('menu')),
  );
  basiliTut(balon, (x, y) => mesajMenusu(m, x, y));
  const tepkiEl = tepkiBileseni(m.tepkiler);
  const islemEl = islemGoster ? islemBileseni(m, true) : null;

  const satir = el('div', {
    class: `sb-satir ${giden ? 'sb-satir-giden' : 'sb-satir-gelen'}${ilk ? ' sb-satir-ilk' : ''}${vurgulu ? ' sb-vurgulu' : ''}`,
    'data-mesaj-id': String(m.id),
  },
    el('div', { class: 'sb-balon-sar' },
      balon,
      tepkiEl,
      islemEl,
    ),
  );
  return silindi ? satir : kaydir(satir, { sag: () => yanitla(m) });
}

function eksikRozet() {
  return el('span', {
    class: 'sb-rozet sb-rozet-eksik',
    title: 'Bu dosya elimizde yok; WhatsApp yedeğinde bulunamadı',
  }, 'Eksik');
}

function ekBileseni(m) {
  const ek = m.ek;
  const gorselMi = m.tur === 'resim' || m.tur === 'video' || m.tur === 'cikartma';
  const sesMi = m.tur === 'ses';
  const belgeMi = !gorselMi && !sesMi;
  const arsivBelge = ek.ozet ? ui.ctx.belgeVar(ek.ozet) : null, acilir = Boolean(ek.drive_id || arsivBelge);
  const eksikMi = !acilir && ek.var === false;
  const url = ek.ozet ? durum.kucukUrl.get(ek.ozet) : null;
  const dugumler = [];

  if (gorselMi) {
    const ic = [];
    if (url) {
      ic.push(el('img', {
        class: 'sb-medya-img',
        src: url,
        alt: ek.ad || turYazi(m.tur) || 'Medya',
        loading: 'lazy',
      }));
    } else {
      ic.push(el('div', { class: 'sb-medya-bos' },
        el('span', { class: 'sb-medya-etiket' }, turYazi(m.tur) || 'Medya'),
      ));
    }
    if (m.tur === 'video') {
      ic.push(el('span', { class: 'sb-video-rozet', 'aria-hidden': 'true' },
        `▶${ek.sure ? ` ${sureYazi(ek.sure)}` : ''}`,
      ));
    }

    const medyaKap = acilir
      ? el('button', {
        type: 'button',
        class: `sb-medya-kap sb-medya-btn${m.tur === 'cikartma' ? ' sb-cikartma' : ''}`,
        title: 'Aç',
        'data-kucuk-ozet': ek.ozet || undefined,
        'data-kucuk-tur': 'medya',
        'data-kucuk-alt': ek.ad || turYazi(m.tur) || 'Medya',
        onclick: () => medyaAc(m),
      }, ...ic)
      : el('div', {
        class: `sb-medya-kap${m.tur === 'cikartma' ? ' sb-cikartma' : ''}`,
        'data-kucuk-ozet': ek.ozet || undefined,
        'data-kucuk-tur': 'medya',
        'data-kucuk-alt': ek.ad || turYazi(m.tur) || 'Medya',
      }, ...ic);

    // Yer kayması olmasın: en/boy oranından kutu yüksekliği sabitlenir
    if (ek.en > 0 && ek.boy > 0) {
      const oran = Math.min(2.2, Math.max(0.5, ek.en / ek.boy));
      medyaKap.style.aspectRatio = String(oran);
    } else {
      medyaKap.style.aspectRatio = m.tur === 'cikartma' ? '1 / 1' : '4 / 3';
    }
    dugumler.push(medyaKap);
  } else if (sesMi) {
    if (acilir) dugumler.push(sesOynatici(m, { oku: async x => { try { return await ui.ctx.dosyaOku(x); } catch (e) { notGoster(`Ses açılamadı: ${e.message}`); throw e; } }, ac: x => ui.ctx.calistir(() => ui.ctx.dosyaAc(x)) }));
    else dugumler.push(el('div', { class: 'sb-ses-kart' }, `${turYazi('ses') || 'Sesli mesaj'}${ek.sure ? ` · ${sureYazi(ek.sure)}` : ''}`));
  } else {
    // Belge kartı (küçük resim, ad, sayfa · boyut · tür)
    const bilgiParca = [
      ek.sayfa ? `${ek.sayfa} sayfa` : null,
      ek.boyut ? boyutYazi(ek.boyut) : null,
      /\.([a-z0-9]{2,5})$/i.exec(ek.ad || '')?.[1].toLocaleUpperCase('en') || null,
    ].filter(Boolean).join(' · ');

    const kucukKap = el('span', {
      class: 'sb-belge-onizleme',
      'data-kucuk-ozet': ek.ozet || undefined,
      'data-kucuk-tur': 'belge',
      'data-kucuk-alt': ek.ad || 'Belge',
    },
      url
        ? el('img', { class: 'sb-belge-kucuk', src: url, alt: ek.ad || 'Belge', loading: 'lazy' })
        : el('span', { class: 'sb-belge-simge', 'aria-hidden': 'true' }, '📄'),
    );

    const kartIcerik = [
      kucukKap,
      el('span', { class: 'sb-belge-bilgi' },
        el('span', { class: 'sb-belge-ad-satir' },
          el('span', { class: 'sb-belge-ad' }, ek.ad || turYazi(m.tur) || 'Belge'),
          eksikMi ? eksikRozet() : null,
        ),
        bilgiParca ? el('span', { class: 'sb-belge-meta' }, bilgiParca) : null,
      ),
    ];

    if (acilir) {
      dugumler.push(el('button', {
        type: 'button',
        class: 'sb-belge-kart sb-tiklanir',
        title: 'Aç',
        onclick: () => ui.ctx.calistir(() => ui.ctx.dosyaAc(m)),
      }, ...kartIcerik));
    } else {
      dugumler.push(el('div', { class: 'sb-belge-kart' }, ...kartIcerik));
    }
  }

  // Dosya ve arşiv rozetleri
  const rozetler = [];
  if (!acilir) {
    if (eksikMi && !belgeMi) {
      rozetler.push(eksikRozet());
    } else if (ek.var === true) {
      rozetler.push(el('span', { class: 'sb-rozet sb-rozet-bekle' }, "Dosya henüz Drive'da değil"));
    }
  }

  if (arsivBelge) rozetler.push(el('span', { class: 'sb-rozet sb-rozet-arsiv' }, 'Arşivde var'));

  if (rozetler.length) {
    dugumler.push(el('div', { class: 'sb-ek-rozetler' }, ...rozetler));
  }

  return el('div', { class: 'sb-ek' }, ...dugumler);
}

function tepkiBileseni(tepkiler) {
  if (!Array.isArray(tepkiler) || !tepkiler.length) return null;
  const sayac = new Map();
  for (const t of tepkiler) {
    if (!t?.emoji) continue;
    sayac.set(t.emoji, (sayac.get(t.emoji) || 0) + 1);
  }
  if (!sayac.size) return null;
  return el('div', { class: 'sb-tepkiler', 'aria-label': 'Tepkiler' },
    ...Array.from(sayac.entries()).map(([emoji, adet]) =>
      el('span', { class: 'sb-tepki' }, adet > 1 ? `${emoji} ${adet}` : emoji),
    ),
  );
}

function islemBileseni(m, goster) {
  if (!goster) return null;
  const islendi = m.islem === 'islendi';
  const gereksiz = m.islem === 'gereksiz';

  return el('div', { class: 'sb-islem-bar' },
    islendi ? el('span', { class: 'sb-rozet sb-rozet-islendi' }, '✓ İşlendi') : null,
    gereksiz ? el('span', { class: 'sb-rozet sb-rozet-gereksiz' }, 'Gerek yok') : null,
    el('button', {
      type: 'button',
      class: 'sb-kucuk-btn sb-hareket-btn',
      onclick: () => ui.ctx.calistir(() => ui.ctx.hareketYap(m)),
    }, 'Hareket yap'),
    el('button', {
      type: 'button',
      class: `sb-kucuk-btn${islendi ? ' sb-etkin' : ''}`,
      'aria-pressed': islendi ? 'true' : 'false',
      onclick: () => islemDegistir(m, islendi ? null : 'islendi'),
    }, 'İşlendi'),
    el('button', {
      type: 'button',
      class: `sb-kucuk-btn${gereksiz ? ' sb-etkin' : ''}`,
      'aria-pressed': gereksiz ? 'true' : 'false',
      onclick: () => islemDegistir(m, gereksiz ? null : 'gereksiz'),
    }, 'Gerek yok'),
  );
}

function vurguluDugumler(yazi, aranan) {
  const metin = String(yazi ?? '');
  if (!metin) return [];
  const kelimeler = [...new Set(aramaKelimeleri(aranan).flatMap(k => k.split('|')))];
  if (!kelimeler.length) return [metin];

  // Karakter karakter sadeleştirerek özgün metindeki başlangıç/bitiş konumlarını koru
  let sade = '';
  const baslar = [];
  const sonlar = [];
  let i = 0;
  for (const ch of metin) {
    const bas = i;
    i += ch.length;
    if (/\p{M}/u.test(ch)) continue;
    const parca = /\s/.test(ch) ? ' ' : sadelestir(ch);
    if (!parca) {
      sade += ' ';
      baslar.push(bas);
      sonlar.push(i);
    } else {
      for (let j = 0; j < parca.length; j++) {
        sade += parca[j];
        baslar.push(bas);
        sonlar.push(i);
      }
    }
  }

  const araliklar = [];
  for (const k of kelimeler) {
    let ara = 0;
    while (ara <= sade.length - k.length) {
      const idx = sade.indexOf(k, ara);
      if (idx === -1) break;
      const bas = baslar[idx];
      let son = sonlar[idx + k.length - 1];
      while (son < metin.length && /\p{M}/u.test(metin[son])) son += 1;
      araliklar.push([bas, son]);
      ara = idx + k.length;
    }
  }
  if (!araliklar.length) return [metin];

  araliklar.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const birlesik = [];
  for (const [bas, son] of araliklar) {
    const onceki = birlesik[birlesik.length - 1];
    if (onceki && bas <= onceki[1]) {
      if (son > onceki[1]) onceki[1] = son;
    } else {
      birlesik.push([bas, son]);
    }
  }

  const dugumler = [];
  let konum = 0;
  for (const [bas, son] of birlesik) {
    if (bas > konum) dugumler.push(metin.slice(konum, bas));
    dugumler.push(el('mark', { class: 'sb-eslesme' }, metin.slice(bas, son)));
    konum = son;
  }
  if (konum < metin.length) dugumler.push(metin.slice(konum));
  return dugumler;
}

function panelCiz() {
  if (!ui.panel) return;
  if (!durum.panel) {
    ui.panel.classList.remove('sb-panel-acik');
    ui.panel.replaceChildren();
    return;
  }

  ui.panel.classList.add('sb-panel-acik');
  if (['bilgi', 'medya', 'yildiz'].includes(durum.panel)) { koy(ui.panel, ...({ bilgi: bilgiPaneli, medya: medyaPaneli, yildiz: yildizPaneli }[durum.panel])()); return; }
  const aramaMi = durum.panel === 'arama';
  const baslik = durum.panel === 'islemsiz'
    ? 'İşlenmemiş belgeler'
    : `Arama: "${durum.aramaKelime}"`;

  let govde;
  if (durum.aramaYukleniyor) {
    govde = el('div', { class: 'sb-panel-bos' }, 'Aranıyor…');
  } else if (!durum.aramaSonuc.length) {
    if (durum.panel === 'islemsiz') {
      govde = el('div', { class: 'sb-panel-bos' }, 'İşlenmemiş belge bulunmadı.');
    } else {
      const kapali = [];
      if (!durum.aramaYer.belge) kapali.push('Belge içi');
      if (!durum.aramaYer.resim) kapali.push('Resim içi');
      govde = el('div', { class: 'sb-panel-bos' },
        el('div', {}, 'Eşleşen bir şey bulunmadı.'),
        kapali.length
          ? el('div', { class: 'sb-panel-ipucu' }, `${kapali.join(' ve ')} işaretli değil.`)
          : null,
      );
    }
  } else {
    govde = el('div', { class: 'sb-panel-liste' },
      ...durum.aramaSonuc.map(m => {
        const metin = onizleme(m) || m.ek?.ad || m.metin || turYazi(m.tur) || 'Mesaj';
        const metinDugum = aramaMi ? vurguluDugumler(metin, durum.aramaKelime) : [metin];
        return el('button', {
          type: 'button',
          class: 'sb-panel-oge',
          onclick: () => mesajaGit(m),
        },
          el('span', { class: 'sb-panel-ust' },
            el('span', { class: 'sb-panel-gonderen' }, m.gonderen || (m.yon === 'giden' ? 'Ben' : 'Karşı taraf')),
            el('span', { class: 'sb-panel-tarih' }, `${tr(m.tarih)} ${m.saat || ''}`.trim()),
          ),
          el('span', { class: 'sb-panel-metin-satir' },
            el('span', { class: 'sb-panel-metin' }, ...metinDugum),
            m.ek?.var === false ? eksikRozet() : null,
          ),
          aramaMi && m.parca
            ? el('span', { class: 'sb-panel-parca' }, ...vurguluDugumler(m.parca, durum.aramaKelime))
            : null,
        );
      }),
    );
  }

  koy(ui.panel,
    el('div', { class: 'sb-panel-baslik' },
      el('span', { class: 'sb-panel-ad' }, `${baslik} (${durum.aramaSonuc.length === 100 ? 'son 100' : durum.aramaSonuc.length})`),
      el('button', {
        type: 'button',
        class: 'sb-btn sb-kapat-btn',
        'aria-label': 'Paneli kapat',
        onclick: () => {
          durum.panel = null;
          panelCiz();
          ustCiz();
        },
      }, '✕'),
    ),
    govde,
  );
}

/* --- Kişi bilgisi, medya ve yıldızlı paneli --- */

async function panelAc(tur) {
  durum.panel = tur;
  durum.panelIstekNo += 1;
  const no = durum.panelIstekNo;
  if (tur === 'yildiz') {
    durum.yildizli = null;
    panelCiz();
    try { durum.yildizli = await ui.ctx.S.mesajSuz({ sohbet_id: durum.seciliId, cesit: 'yildiz', adet: 200 }); } catch (e) { durum.yildizli = []; notGoster(e?.message || 'Liste alınamadı.'); }
    if (no !== durum.panelIstekNo) return;
  }
  if (tur === 'medya') { medyaGetir(durum.medya?.cesit || 'medya'); return; }
  panelCiz();
}

const panelUst = (ad, geri) => el('div', { class: 'sb-panel-baslik' },
  geri ? simgeDugme('geri', 'Geri', geri) : null,
  el('span', { class: 'sb-panel-ad' }, ad),
  simgeDugme('kapat', 'Paneli kapat', () => panelAc(null)));

function bilgiPaneli() {
  const s = seciliSohbet(); if (!s) return [];
  const satir = (sim, yazi, tikla, { tehlike = false, sag = null } = {}) => el('button', { type: 'button', class: `sb-bilgi-satir${tehlike ? ' sb-menu-tehlike' : ''}`, onclick: tikla }, simge(sim), el('span', {}, yazi), sag ? el('span', { class: 'sb-bilgi-sag' }, sag) : null, tehlike ? null : simge('ileri'));
  const buyuk = (sim, yazi, ozellik) => el(ozellik.href ? 'a' : 'button', { class: 'sb-bilgi-dugme', ...(ozellik.href ? {} : { type: 'button' }), ...ozellik }, simge(sim), el('span', {}, yazi));
  return [
    panelUst(s.tur === 'grup' ? 'Grup bilgisi' : 'Kişi bilgisi'),
    el('div', { class: 'sb-panel-liste sb-bilgi' },
      el('div', { class: 'sb-bilgi-ust' }, avatar(s, 'sb-avatar-buyuk'), el('h3', {}, s.ad), s.telefon ? el('span', { class: 'sb-bilgi-tel' }, telefonYaz(s.telefon)) : null),
      el('div', { class: 'sb-bilgi-dugmeler' },
        s.telefon ? buyuk('telefon', 'Ara', { href: `tel:${s.telefon}` }) : null,
        s.telefon ? buyuk('sohbet', 'WhatsApp', { href: waBagi(s.telefon), target: '_blank', rel: 'noopener noreferrer' }) : null,
        buyuk('ara', 'Sohbette ara', { onclick: () => { durum.aramaAcik = true; panelAc(null); ustCiz(); ui.ust.querySelector('.sb-arama-girdi')?.focus(); } }),
      ),
      el('div', { class: 'sb-bilgi-kutu' },
        satir('resim', 'Medya, bağlantılar ve belgeler', () => panelAc('medya')),
        satir('yildiz', 'Yıldızlı mesajlar', () => panelAc('yildiz')),
        satir('belge', 'İşlenmemiş belgeler', () => { durum.panel = null; islemsizleriAc(); }),
      ),
      el('div', { class: 'sb-bilgi-kutu' },
        s.tur === 'grup' ? null : satir('kalem', s.telefon ? 'Telefon numarasını değiştir' : 'Telefon numarası ekle', () => telefonModalAc(s)),
        satir('kalp', s.favori ? 'Favorilerden çıkar' : 'Favorilere ekle', () => isaretle(s, { favori: !s.favori })),
        satir('pin', s.sabit ? 'Sabitlemeyi kaldır' : 'Sohbeti sabitle', () => isaretle(s, { sabit: !s.sabit })),
        satir('arsiv', s.arsiv ? 'Arşivden çıkar' : 'Sohbeti arşivle', () => isaretle(s, { arsiv: !s.arsiv })),
        satir('disa', 'Sohbeti dışa aktar', () => ui.ctx.calistir(() => sohbetiAktar(s))),
      ),
      el('div', { class: 'sb-bilgi-kutu' }, satir('sil', 'Sohbeti kaldır', () => kaldirModalAc(s), { tehlike: true })),
      el('p', { class: 'sb-bilgi-not' }, `${(s.adet ?? 0).toLocaleString('tr-TR')} mesaj`),
    ),
  ];
}

async function sohbetiAktar(s) {
  const l = []; let sonra = 0;
  notGoster('Sohbet hazırlanıyor…');
  for (;;) {
    const p = await ui.ctx.S.sohbetAkis({ sohbet_id: s.id, sonra, adet: 1000 });
    l.push(...p);
    if (p.length < 1000) break;
    sonra = p.at(-1).sira + 1;
  }
  const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff', disaAktar(l)], { type: 'text/plain;charset=utf-8' })), download: `${(s.ad || 'sohbet').replace(/[\\/:*?"<>|]+/g, ' ').trim()}.txt` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  notGoster(`${l.length.toLocaleString('tr-TR')} mesaj dosyaya yazıldı.`);
}

async function medyaGetir(cesit, devam = false) {
  const eski = devam ? durum.medya.l : [], no = durum.panelIstekNo, sohbet_id = durum.seciliId, benim = { cesit, l: eski, bitti: false, yukleniyor: true };
  durum.medya = benim;
  panelCiz();
  let p = [];
  try { p = await ui.ctx.S.mesajSuz({ sohbet_id, cesit, once: eski.at(-1)?.sira ?? null, adet: 90 }); } catch (e) { notGoster(e?.message || 'Liste alınamadı.'); }
  if (durum.medya !== benim || no !== durum.panelIstekNo) return;
  Object.assign(benim, { l: [...eski, ...p], bitti: p.length < 90, yukleniyor: false });
  panelCiz();
  kucukleriGetir(p);
}

function medyaPaneli() {
  const { cesit, l, bitti, yukleniyor } = durum.medya, aylar = new Map(), eskidenYeniye = l.slice().reverse();
  for (const m of l) { const a = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(m.tarih)); aylar.set(a, [...(aylar.get(a) || []), m]); }
  const oge = {
    medya: m => el('button', { type: 'button', class: 'sb-izgara-oge', 'aria-label': `${turYazi(m.tur)} ${tr(m.tarih)}`, 'data-kucuk-ozet': m.ek?.ozet || undefined, 'data-kucuk-tur': 'medya', 'data-kucuk-alt': '', onclick: () => medyaAc(m, eskidenYeniye) },
      durum.kucukUrl.get(m.ek?.ozet) ? el('img', { class: 'sb-medya-img', src: durum.kucukUrl.get(m.ek.ozet), alt: '', loading: 'lazy' }) : el('div', { class: 'sb-medya-bos' }, simge('resim')), m.tur === 'video' ? el('span', { class: 'sb-video-rozet' }, simge('oynat'), m.ek?.sure ? sureYazi(m.ek.sure) : '') : null),
    belge: m => el('div', { class: 'sb-medya-belge' }, ekBileseni(m), el('button', { type: 'button', class: 'sb-duz-btn sb-medya-tarih', onclick: () => mesajaGit(m) }, `${m.gonderen} · ${tr(m.tarih)} · sohbette göster`)),
    baglanti: m => el('div', { class: 'sb-medya-belge' }, ...metinDugumleri(metinParcalari(m.metin)), el('button', { type: 'button', class: 'sb-duz-btn sb-medya-tarih', onclick: () => mesajaGit(m) }, `${m.gonderen} · ${tr(m.tarih)} · sohbette göster`)),
  }[cesit];
  return [
    panelUst('Medya, bağlantılar ve belgeler', () => panelAc('bilgi')),
    el('div', { class: 'sb-parcali', role: 'tablist' }, ...[['medya', 'Medya'], ['baglanti', 'Bağlantılar'], ['belge', 'Belgeler']].map(([k, ad]) => el('button', { type: 'button', role: 'tab', 'aria-selected': cesit === k ? 'true' : 'false', class: cesit === k ? 'sb-etkin' : '', onclick: () => medyaGetir(k) }, ad))),
    el('div', { class: 'sb-panel-liste' },
      ...[...aylar].flatMap(([ay, ms]) => [el('div', { class: 'sb-liste-baslik' }, ay), el('div', { class: cesit === 'medya' ? 'sb-izgara' : '' }, ...ms.map(oge))]),
      yukleniyor ? el('div', { class: 'sb-panel-bos' }, 'Yükleniyor…') : !l.length ? el('div', { class: 'sb-panel-bos' }, { medya: 'Fotoğraf veya video yok.', belge: 'Belge yok.', baglanti: 'Bağlantı yok.' }[cesit]) : !bitti ? el('button', { type: 'button', class: 'sb-btn sb-daha', onclick: () => medyaGetir(cesit, true) }, 'Daha eskiler') : null,
    ),
  ];
}

function yildizPaneli() {
  const l = durum.yildizli;
  return [panelUst('Yıldızlı mesajlar', () => panelAc('bilgi')), el('div', { class: 'sb-panel-liste' }, ...(l === null || l === undefined ? [el('div', { class: 'sb-panel-bos' }, 'Yükleniyor…')] : l.length ? l.map(m => mesajOgesi(m)) : [el('div', { class: 'sb-panel-bos' }, 'Bu sohbette yıldızlı mesaj yok.')]))];
}

function modalCiz() {
  if (!ui.modalKap) return;
  const m = durum.modal;
  if (!m) {
    ui.modalKap.classList.remove('sb-modal-acik');
    ui.modalKap.replaceChildren();
    return;
  }

  ui.modalKap.classList.add('sb-modal-acik');
  const ic = { paket: paketModalIcerik, kaldir: kaldirModalIcerik, telefon: telefonModalIcerik }[m.tur](m);

  koy(ui.modalKap, 
    el('div', {
      class: 'sb-modal-perde',
      onclick: (e) => { if (e.target === e.currentTarget) modalKapat(); },
    },
      el('div', {
        class: 'sb-modal',
        role: 'dialog',
        'aria-modal': 'true',
      }, ic),
    ),
  );
}

function paketModalIcerik(m) {
  const dosyaGirdi = el('input', {
    type: 'file',
    class: 'sb-gizli-girdi',
    multiple: true,
    disabled: m.suruyor,
    onchange: (e) => paketKlasorSec(e.target.files),
  });
  dosyaGirdi.webkitdirectory = true;
  dosyaGirdi.setAttribute('webkitdirectory', '');

  const coklu = m.paketler.length > 1;
  const tek = m.paketler.length === 1 ? m.paketler[0] : null;
  const hatalilar = m.paketler.filter(p => p.hata);
  const basariliSayi = m.paketler.filter(p => p.sonuc && !p.hata).length;
  const hepsiTamam = Boolean(m.sonuc) && hatalilar.length === 0;
  const il = m.ilerleme;
  const oran = il && il.toplam > 0 ? Math.min(100, Math.round((il.yapilan / il.toplam) * 100)) : 0;

  let ozetEl = null;
  if (!m.hata && !m.okunuyor && tek) {
    const d = tek.denetim;
    const tarihAraligi = `${tarihYazi(d.ilk)} — ${tarihYazi(d.son)}`;
    ozetEl = el('div', { class: 'sb-paket-ozet' },
      el('div', { class: 'sb-ozet-satir' }, el('span', {}, 'Sohbet:'), el('strong', {}, d.ad)),
      el('div', { class: 'sb-ozet-satir' }, el('span', {}, 'Mesaj sayısı:'), el('strong', {}, String(d.adet))),
      el('div', { class: 'sb-ozet-satir' }, el('span', {}, 'Tarih aralığı:'), el('strong', {}, tarihAraligi)),
      el('div', { class: 'sb-ozet-satir' }, el('span', {}, 'Küçük resim:'), el('strong', {}, String(tek.kucukler.size))),
      el('div', { class: 'sb-ozet-satir' },
        el('span', {}, 'Eksik dosya:'),
        el('strong', { class: d.eksik > 0 ? 'sb-metin-uyari' : '' }, String(d.eksik)),
      ),
    );
  } else if (!m.hata && !m.okunuyor && coklu) {
    let toplamMesaj = 0;
    let toplamResim = 0;
    let toplamEksik = 0;
    for (const p of m.paketler) {
      toplamMesaj += p.denetim.adet;
      toplamResim += p.kucukler.size;
      toplamEksik += p.denetim.eksik;
    }
    ozetEl = el('div', { class: 'sb-paket-ozet' },
      el('div', { class: 'sb-ozet-satir' }, el('span', {}, 'Sohbet sayısı:'), el('strong', {}, String(m.paketler.length))),
      el('div', { class: 'sb-ozet-satir' }, el('span', {}, 'Toplam mesaj:'), el('strong', {}, String(toplamMesaj))),
      el('div', { class: 'sb-ozet-satir' }, el('span', {}, 'Küçük resim:'), el('strong', {}, String(toplamResim))),
      el('div', { class: 'sb-ozet-satir' },
        el('span', {}, 'Eksik dosya:'),
        el('strong', { class: toplamEksik > 0 ? 'sb-metin-uyari' : '' }, String(toplamEksik)),
      ),
      el('div', { class: 'sb-paket-liste' },
        ...m.paketler.map((p, idx) =>
          el('div', { class: 'sb-ozet-satir', 'data-paket-idx': String(idx) },
            el('span', {}, p.denetim.ad),
            el('span', {},
              `${p.denetim.adet} mesaj`,
              el('span', { class: 'sb-paket-durum' },
                p.hata || p.sonuc ? ' · ' : null,
                p.hata
                  ? el('strong', { class: 'sb-metin-uyari' }, 'Olmadı')
                  : p.sonuc
                    ? el('strong', {}, 'Tamam')
                    : null,
              ),
            ),
          ),
        ),
      ),
    );
  }

  return el('div', { class: 'sb-modal-govde' },
    el('div', { class: 'sb-modal-ust' },
      el('h3', { class: 'sb-modal-baslik' }, 'Sohbet paketi yükle'),
      el('button', {
        type: 'button',
        class: 'sb-btn sb-kapat-btn',
        'aria-label': 'Kapat',
        disabled: m.suruyor,
        onclick: modalKapat,
      }, '✕'),
    ),
    el('p', { class: 'sb-modal-aciklama' },
      'paket.json ve kucuk klasörü bulunan paket klasörünü ya da içinde birden çok paket olan üst klasörü seçin. Var olan mesajlar atlanır.',
    ),
    el('div', { class: 'sb-secim-satir' },
      dosyaGirdi,
      el('button', {
        type: 'button',
        class: 'sb-btn',
        disabled: m.suruyor,
        onclick: () => dosyaGirdi.click(),
      }, 'Paket klasörü seç'),
    ),
    m.okunuyor ? el('div', { class: 'sb-yukleniyor-serit' }, 'Okunuyor…') : null,
    m.hata ? uyariYap('sb-uyari-hata', m.hata) : null,
    ozetEl,
    il ? el('div', { class: 'sb-ilerleme', 'aria-live': 'polite' },
      el('div', { class: 'sb-ilerleme-yazi' }, paketIlerlemeYazi(il)),
      el('div', { class: 'sb-ilerleme-cubuk' },
        el('div', { class: 'sb-ilerleme-dolgu', style: `width:${oran}%` }),
      ),
    ) : null,
    m.sonuc && (!coklu || basariliSayi > 0) ? uyariYap('sb-uyari-tamam',
      coklu && hatalilar.length > 0
        ? `${basariliSayi} sohbet yüklendi — Eklenen: ${m.sonuc.eklenen ?? 0}, Atlanan: ${m.sonuc.atlanan ?? 0}, Küçük resim: ${m.sonuc.resim ?? 0}.`
        : `Yükleme tamamlandı — Eklenen: ${m.sonuc.eklenen ?? 0}, Atlanan: ${m.sonuc.atlanan ?? 0}, Küçük resim: ${m.sonuc.resim ?? 0}.`,
    ) : null,
    coklu && hatalilar.length > 0 && !m.suruyor ? uyariYap('sb-uyari-hata',
      `${hatalilar.length} sohbet yüklenemedi (${hatalilar.map(p => p.denetim.ad).join(', ')}). İlk hata: ${hatalilar[0].hata}`,
    ) : null,
    el('div', { class: 'sb-modal-alt' },
      el('button', {
        type: 'button',
        class: 'sb-btn',
        disabled: m.suruyor,
        onclick: modalKapat,
      }, m.sonuc ? 'Kapat' : 'Vazgeç'),
      !hepsiTamam ? el('button', {
        type: 'button',
        class: 'sb-btn sb-birincil',
        disabled: !m.paketler.length || Boolean(m.hata) || m.okunuyor || m.suruyor,
        onclick: paketYukleBaslat,
      }, m.suruyor ? 'Yükleniyor…' : (hatalilar.length > 0 ? 'Kalanları yükle' : 'Yükle')) : null,
    ),
  );
}

function kaldirModalIcerik(m) {
  const ad = String(m.sohbet.ad || '').trim();
  const eslesti = m.girilen.trim() === ad;

  const onayBtn = el('button', {
    type: 'button',
    class: 'sb-btn sb-tehlike-dolu',
    disabled: !eslesti || m.suruyor,
    onclick: sohbetKaldirOnayla,
  }, m.suruyor ? 'Kaldırılıyor…' : 'Sohbeti kaldır');

  return el('div', { class: 'sb-modal-govde' },
    el('div', { class: 'sb-modal-ust' },
      el('h3', { class: 'sb-modal-baslik' }, 'Sohbeti kaldır'),
      el('button', {
        type: 'button',
        class: 'sb-btn sb-kapat-btn',
        'aria-label': 'Kapat',
        disabled: m.suruyor,
        onclick: modalKapat,
      }, '✕'),
    ),
    uyariYap('sb-uyari-hata',
      'Bu sohbet ve içindeki tüm mesaj kayıtları siteden silinir. Drive dosyaları ve arşivdeki muhasebe belgeleri etkilenmez.',
    ),
    el('label', { class: 'sb-onay-etiket' },
      'Onaylamak için sohbet adını aynen yazın: ',
      el('strong', {}, ad),
      el('input', {
        type: 'text',
        class: 'sb-onay-girdi',
        value: m.girilen,
        placeholder: ad,
        disabled: m.suruyor,
        oninput: (e) => {
          m.girilen = e.target.value;
          onayBtn.disabled = m.girilen.trim() !== ad || m.suruyor;
        },
        onkeydown: (e) => {
          if (e.key === 'Enter' && m.girilen.trim() === ad && !m.suruyor) {
            e.preventDefault();
            sohbetKaldirOnayla();
          }
        },
      }),
    ),
    el('div', { class: 'sb-modal-alt' },
      el('button', {
        type: 'button',
        class: 'sb-btn',
        disabled: m.suruyor,
        onclick: modalKapat,
      }, 'Vazgeç'),
      onayBtn,
    ),
  );
}

function telefonModalIcerik(m) {
  return el('form', { class: 'sb-modal-govde', onsubmit: (e) => { e.preventDefault(); telefonKaydet(); } },
    el('div', { class: 'sb-modal-ust' },
      el('h3', { class: 'sb-modal-baslik' }, 'Telefon numarası'),
      el('button', { type: 'button', class: 'sb-btn sb-kapat-btn', 'aria-label': 'Kapat', disabled: m.suruyor, onclick: modalKapat }, '✕'),
    ),
    m.hata ? uyariYap('sb-uyari-hata', m.hata) : null,
    el('label', { class: 'sb-onay-etiket' }, m.sohbet.ad || 'Sohbet',
      el('input', {
        type: 'tel', class: 'sb-onay-girdi', autocomplete: 'off', value: m.girilen, placeholder: '05xx xxx xx xx', disabled: m.suruyor,
        oninput: (e) => { m.girilen = e.target.value; },
      }),
    ),
    el('div', { class: 'sb-modal-alt' },
      el('button', { type: 'button', class: 'sb-btn', disabled: m.suruyor, onclick: modalKapat }, 'Vazgeç'),
      el('button', { type: 'submit', class: 'sb-btn sb-birincil', disabled: m.suruyor }, m.suruyor ? 'Kaydediliyor…' : 'Kaydet'),
    ),
  );
}

/* --- Kaydırma Olayı --- */

function akisKaydirildi() {
  if (!ui.akis || !durum.seciliId) return;
  durum.kaydirmaYeri = ui.akis.scrollTop;
  altInGuncelle();
  if (durum.yukleniyor) return;

  if (ui.akis.scrollTop < KAYDIRMA_ESIK && durum.eskiVar) {
    eskileriYukle();
    return;
  }
  const kalanAlt = ui.akis.scrollHeight - ui.akis.scrollTop - ui.akis.clientHeight;
  if (kalanAlt < KAYDIRMA_ESIK && durum.yeniVar) {
    yenileriYukle();
  }
}

/* --- Sayfa Giriş Noktası --- */

export function sayfa(ctx) {
  ui.ctx = ctx;

  if (ui.escDinleyici) window.removeEventListener('keydown', ui.escDinleyici);
  ui.escDinleyici = (e) => {
    if (e.key === 'Escape' && durum.modal && !durum.modal.suruyor) modalKapat();
  };
  window.addEventListener('keydown', ui.escDinleyici);

  ui.solBaslik = el('div', { class: 'sb-sol-baslik' });
  ui.solListe = el('div', { class: 'sb-liste', role: 'navigation', 'aria-label': 'Sohbet listesi' });
  ui.solAlt = el('div', { class: 'sb-sekmeler', role: 'tablist', 'aria-label': 'Sohbet bölümleri' });
  const sol = el('aside', { class: 'sb-sol' }, ui.solBaslik, ui.solListe, ui.solAlt);

  ui.ust = el('header', { class: 'sb-ust' });
  ui.akis = el('div', {
    class: 'sb-akis',
    onscroll: akisKaydirildi,
  });
  ui.not = el('div', { class: 'sb-not', role: 'status', 'aria-live': 'polite' });
  ui.altIn = el('button', {
    type: 'button',
    class: 'sb-alta-in',
    'aria-label': 'En alta in ve en yeni mesajları yükle',
    title: 'En alta in',
    onclick: enYenileriYukle,
  }, '↓');
  ui.panel = el('aside', { class: 'sb-panel', 'aria-label': 'Sohbet yan paneli' });

  const akisSar = el('div', { class: 'sb-akis-sar' }, ui.akis, ui.not, ui.altIn);
  ui.yaz = el('div', { class: 'sb-yaz' });
  ui.orta = el('div', { class: 'sb-orta' }, ui.ust, akisSar, ui.yaz);
  ui.sag = el('section', { class: 'sb-sag' }, ui.orta, ui.panel);
  ui.modalKap = el('div', { class: 'sb-modal-kap' });

  ui.kok = el('div', { class: 'sb-kap' }, sol, ui.sag, ui.modalKap);
  darDurumGuncelle();
  if (!ui.klavye && window.visualViewport) {   // iPhone klavyesi açılınca yazı kutusu üstünde kalsın
    ui.klavye = () => ui.kok?.style.setProperty('--sb-boy', `${visualViewport.height}px`);
    visualViewport.addEventListener('resize', ui.klavye);
  }
  ui.klavye?.();

  if (durum.sohbetler === null) {
    solCiz();
    ustCiz();
    akisCiz();
    sohbetleriYukle();
  } else {
    solCiz();
    ustCiz();
    panelCiz();
    modalCiz();
    akisCiz();
    requestAnimationFrame(() => {
      if (!ui.akis || !durum.seciliId) return;
      if (durum.kaydirmaYeri !== null) ui.akis.scrollTop = durum.kaydirmaYeri;
      else ui.akis.scrollTop = ui.akis.scrollHeight;
      altInGuncelle();
    });
  }

  return [ui.kok];
}
