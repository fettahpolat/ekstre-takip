/* Sohbetler sayfası: WhatsApp Web görünümü, sayfalama, arama, belge işlemleri ve paket yükleme.
   Kendi kabını günceller (ctx.ciz çağırmaz) ve innerHTML kullanmaz. */
import { aramaKelimeleri } from './dosya-metin.js';
import { sadelestir } from './belge.js';
import { el, tr } from './dom.js';
import { paketDenetle, paketleriAyir, akis, yazilar, sureYazi, onizleme, turYazi, telefonDuzelt, telefonYaz } from './sohbet.js';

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
  panel: null, // null | 'arama' | 'islemsiz'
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
    const hedefler = ui.akis.querySelectorAll(`[data-kucuk-ozet="${CSS.escape(ozet)}"]`);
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
  durum.aramaSonuc = [];
  durum.aramaYukleniyor = false;
  durum.tarihDeger = '';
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
    akisCiz({ altaIn: true });
    kucukleriGetir(durum.mesajlar);
  } catch (e) {
    if (no !== durum.istekNo) return;
    durum.yukleniyor = false;
    akisCiz();
    notGoster(e?.message || 'Mesajlar yüklenemedi.');
  }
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
  ui.kok.classList.toggle('sb-acik', Boolean(durum.darAcik && durum.seciliId));
}

function solCiz() {
  if (!ui.solListe || !ui.solBaslik) return;
  const liste = durum.sohbetler || [];
  koy(ui.solBaslik, 
    el('span', { class: 'sb-sol-ad' }, 'Sohbetler'),
    liste.length ? el('span', { class: 'sb-sayi-rozet' }, String(liste.length)) : null,
  );

  if (durum.listeYukleniyor && !liste.length) {
    koy(ui.solListe, el('div', { class: 'sb-bos-sol' }, 'Sohbetler yükleniyor…'));
    return;
  }

  if (!liste.length) {
    koy(ui.solListe, 
      el('div', { class: 'sb-bos-sol' },
        el('p', { class: 'sb-bos-metin' }, 'Henüz yüklü sohbet yok.'),
      ),
    );
    return;
  }

  const dugumler = liste.map(s => {
    const secili = s.id === durum.seciliId;
    return el('button', {
      type: 'button',
      class: `sb-sohbet-oge${secili ? ' sb-secili' : ''}`,
      'aria-current': secili ? 'true' : undefined,
      onclick: () => sohbetAc(s.id, { darAc: true }),
    },
      el('span', { class: `sb-avatar${s.tur === 'grup' ? ' sb-avatar-grup' : ''}`, 'aria-hidden': 'true' }, basHarf(s.ad)),
      el('span', { class: 'sb-sohbet-govde' },
        el('span', { class: 'sb-sohbet-ust' },
          el('span', { class: 'sb-sohbet-ad' },
            s.sabit ? el('span', { class: 'sb-sabit', title: 'Sabitlenmiş' }, '📌 ') : null,
            s.ad || 'Sohbet',
          ),
          el('span', { class: 'sb-sohbet-zaman' }, sonZamanYazi(s.son_zaman, ui.ctx?.bugun)),
        ),
        s.telefon ? el('span', { class: 'sb-sohbet-tel' }, telefonYaz(s.telefon)) : null,
        el('span', { class: 'sb-sohbet-alt' },
          el('span', { class: 'sb-sohbet-onizleme' }, s.son_metin || '—'),
          el('span', { class: 'sb-sohbet-adet' }, `${s.adet ?? 0}`),
        ),
      ),
    );
  });

  koy(ui.solListe, ...dugumler);
}

function ustCiz() {
  if (!ui.ust) return;
  const s = seciliSohbet();
  if (!s) {
    koy(ui.ust,
      el('div', { class: 'sb-ust-sol' },
        el('span', { class: 'sb-ust-baslik' }, 'Sohbet seçilmedi'),
      ),
    );
    return;
  }

  const aramaGirdi = el('input', {
    type: 'search',
    class: 'sb-arama-girdi',
    placeholder: 'Sohbette ara…',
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

  const islemsizAktif = durum.panel === 'islemsiz';

  koy(ui.ust,
    el('div', { class: 'sb-ust-sol' },
      el('button', {
        type: 'button',
        class: 'sb-btn sb-geri',
        'aria-label': 'Sohbet listesine dön',
        onclick: () => {
          durum.darAcik = false;
          darDurumGuncelle();
        },
      }, '←'),
      el('span', { class: `sb-avatar sb-avatar-kucuk${s.tur === 'grup' ? ' sb-avatar-grup' : ''}`, 'aria-hidden': 'true' }, basHarf(s.ad)),
      el('div', { class: 'sb-ust-kimlik' },
        el('div', { class: 'sb-ust-baslik' }, s.ad || 'Sohbet'),
        el('div', { class: 'sb-ust-alt' },
          `${s.adet ?? 0} mesaj${s.tur === 'grup' ? ' · Grup' : ''}`,
          s.telefon ? el('a', { class: 'sb-tel', href: `tel:${s.telefon}` }, telefonYaz(s.telefon)) : null,
          s.tur === 'grup' ? null : el('button', { type: 'button', class: 'sb-tel-btn', onclick: () => telefonModalAc(s) }, s.telefon ? 'Değiştir' : 'Telefon ekle'),
        ),
      ),
    ),
    el('div', { class: 'sb-ust-arac' },
      aramaGirdi,
      aramaYerGrup,
      tarihGirdi,
      el('button', {
        type: 'button',
        class: `sb-btn sb-arac-btn${islemsizAktif ? ' sb-etkin' : ''}`,
        'aria-pressed': islemsizAktif ? 'true' : 'false',
        onclick: islemsizleriAc,
      }, 'İşlenmemiş belgeler'),
      el('button', {
        type: 'button',
        class: 'sb-btn sb-arac-btn sb-tehlike-btn',
        title: 'Sohbeti kaldır',
        onclick: () => kaldirModalAc(s),
      }, 'Kaldır'),
    ),
  );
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
        ...g.mesajlar.map(oge => balonSatir(oge, grupMu)),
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

function balonSatir(oge, grupMu) {
  const { m, ilk, saat, tutar } = oge;
  const vurgulu = durum.vurguluId === m.id;

  // Sistem veya arama mesajları ortada küçük rozet
  if (m.yon === 'sistem' || m.tur === 'sistem' || m.tur === 'arama') {
    const yazi = m.tur === 'arama'
      ? `📞 ${m.metin || turYazi('arama')}${saat ? ` · ${saat}` : ''}`
      : (m.metin || turYazi('sistem'));
    return el('div', {
      class: `sb-satir sb-satir-orta${vurgulu ? ' sb-vurgulu' : ''}`,
      'data-mesaj-id': String(m.id),
    },
      el('div', { class: 'sb-balon sb-orta-not' }, yazi),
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

  // Alt bilgi: düzenlendi + saat
  icerik.push(
    el('div', { class: 'sb-alt-bilgi' },
      m.duzenlendi && !silindi ? el('span', { class: 'sb-duzenlendi' }, 'Düzenlendi') : null,
      el('span', { class: 'sb-saat' }, saat),
    ),
  );

  const tepkiEl = tepkiBileseni(m.tepkiler);
  const islemEl = islemGoster ? islemBileseni(m, true) : null;

  return el('div', {
    class: `sb-satir ${giden ? 'sb-satir-giden' : 'sb-satir-gelen'}${ilk ? ' sb-satir-ilk' : ''}${vurgulu ? ' sb-vurgulu' : ''}`,
    'data-mesaj-id': String(m.id),
  },
    el('div', { class: 'sb-balon-sar' },
      el('div', { class: `sb-balon ${giden ? 'sb-giden' : 'sb-gelen'}${ilk ? ' sb-ilk' : ''}` },
        ...icerik,
      ),
      tepkiEl,
      islemEl,
    ),
  );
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
        onclick: () => ui.ctx.calistir(() => ui.ctx.dosyaAc(m)),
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
    const sesYazi = `🎤 ${turYazi('ses') || 'Sesli mesaj'}${ek.sure ? ` · ${sureYazi(ek.sure)}` : ''}`;
    if (acilir) {
      dugumler.push(el('button', {
        type: 'button',
        class: 'sb-ses-kart sb-tiklanir',
        title: 'Dinle',
        onclick: () => ui.ctx.calistir(() => ui.ctx.dosyaAc(m)),
      }, sesYazi));
    } else {
      dugumler.push(el('div', { class: 'sb-ses-kart' }, sesYazi));
    }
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
  const solAlt = el('div', { class: 'sb-sol-alt' },
    el('button', {
      type: 'button',
      class: 'sb-btn sb-birincil sb-tam-btn',
      onclick: paketModalAc,
    }, 'Paket yükle'),
  );
  const sol = el('aside', { class: 'sb-sol' }, ui.solBaslik, ui.solListe, solAlt);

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
  ui.govde = el('div', { class: 'sb-govde' }, akisSar, ui.panel);
  ui.sag = el('section', { class: 'sb-sag' }, ui.ust, ui.govde);
  ui.modalKap = el('div', { class: 'sb-modal-kap' });

  ui.kok = el('div', { class: 'sb-kap' }, sol, ui.sag, ui.modalKap);
  darDurumGuncelle();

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
