/* Pencere yöneticisi: masaüstü, çoklu pencere, sürükleme, boyutlandırma ve menü. */
import { el } from './dom.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const EN_AZ_W = 320;
const EN_AZ_H = 220;
const VARSAYILAN_W = 640;
const VARSAYILAN_H = 460;

const IM = {
  sohbet: 'M4 5h16v11H9l-5 4z',
  cari: 'M5 4h14v16H5zM9 4v16M12 9h4M12 13h4',
  odeme: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  panel: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  dekont: 'M6 3h9l4 4v14H6zM14 3v5h5',
  santiye: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6',
};

const DUGME_IM = {
  kucult: 'M2 11h10',
  buyut: 'M2 2h10v10H2z',
  eski: 'M4 2h8v8M2 4h8v8H2z',
  kapat: 'M2 2l10 10M12 2L2 12',
};

const sayi = (v, yedek) => (typeof v === 'number' && Number.isFinite(v) ? v : yedek);

function svgYap(d, kutu = '0 0 24 24') {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', kutu);
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}

/* Pencereyi ekran sınırlarına sığdırır (tam sayı döner). */
export function sigdir(yer, W, H) {
  const g = Math.max(0, Math.floor(sayi(W, 0)));
  const yk = Math.max(0, Math.floor(sayi(H, 0)));
  const d = yer && typeof yer === 'object' ? yer : {};
  const enAzW = Math.min(EN_AZ_W, g);
  const enAzH = Math.min(EN_AZ_H, yk);
  const w = Math.round(Math.min(g, Math.max(enAzW, sayi(d.w, VARSAYILAN_W)))) + 0;
  const h = Math.round(Math.min(yk, Math.max(enAzH, sayi(d.h, VARSAYILAN_H)))) + 0;
  const x = Math.round(Math.min(Math.max(0, g - w), Math.max(0, sayi(d.x, 0)))) + 0;
  const y = Math.round(Math.min(Math.max(0, yk - h), Math.max(0, sayi(d.y, 0)))) + 0;
  return { x, y, w, h };
}

/* İmleç kenardaysa yaslama alanını döner, değilse null. */
export function kenar(x, y, W, H) {
  const ix = sayi(x, NaN);
  const iy = sayi(y, NaN);
  const g = Math.floor(sayi(W, 0));
  const yk = Math.floor(sayi(H, 0));
  if (!Number.isFinite(ix) || !Number.isFinite(iy) || g <= 0 || yk <= 0) return null;
  const yari = Math.floor(g / 2);
  if (ix < 14) return { x: 0, y: 0, w: yari, h: yk };
  if (ix > g - 14) return { x: yari, y: 0, w: g - yari, h: yk };
  if (iy < 6) return { x: 0, y: 0, w: g, h: yk };
  return null;
}

/* n pencereyi son satırda boşluk bırakmadan W×H ızgarasına dizer. */
export function dizilim(n, W, H) {
  const k = Math.floor(sayi(n, 0));
  const g = Math.max(0, Math.floor(sayi(W, 0)));
  const yk = Math.max(0, Math.floor(sayi(H, 0)));
  if (k <= 0 || g <= 0 || yk <= 0) return [];
  const sutun = Math.ceil(Math.sqrt(k));
  const satir = Math.ceil(k / sutun);
  const sonuc = [];
  for (let r = 0; r < satir; r++) {
    const y0 = Math.round((r * yk) / satir);
    const y1 = Math.round(((r + 1) * yk) / satir);
    const adet = r === satir - 1 ? k - sutun * (satir - 1) : sutun;
    for (let c = 0; c < adet; c++) {
      const x0 = Math.round((c * g) / adet);
      const x1 = Math.round(((c + 1) * g) / adet);
      sonuc.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
  }
  return sonuc;
}

/* Kayıtlı pencere düzeni JSON'unu güvenli biçimde çözer (en çok 12 kayıt). */
export function duzenCoz(yazi) {
  if (typeof yazi !== 'string' || !yazi) return [];
  let ham;
  try { ham = JSON.parse(yazi); } catch { return []; }
  if (!Array.isArray(ham)) return [];
  const sonuc = [];
  for (const o of ham) {
    if (sonuc.length >= 12) break;
    if (!o || typeof o !== 'object') continue;
    if (!Array.isArray(o.yol) || !o.yol.length || typeof o.yol[0] !== 'string') continue;
    sonuc.push({
      yol: o.yol.map(v => (typeof v === 'string' ? v : null)),
      x: sayi(o.x, 0),
      y: sayi(o.y, 0),
      w: sayi(o.w, VARSAYILAN_W),
      h: sayi(o.h, VARSAYILAN_H),
      buyuk: Boolean(o.buyuk),
      kucuk: Boolean(o.kucuk),
    });
  }
  return sonuc;
}

export function masaustuKur({
  kap,
  sirket = '',
  menu,
  kisayollar = [],
  sag = [],
  icerikYap,
  kapanabilir,
  duzenDegisti,
}) {
  kap.classList.add('pm');

  const kisayolEl = el('div', { class: 'pm-kisayol' });
  const iz = el('div', { class: 'pm-iz' });
  const masa = el('div', { class: 'pm-masa' }, kisayolEl, iz);

  const araInput = el('input', {
    type: 'search',
    placeholder: 'Sayfa ara',
    'aria-label': 'Sayfa ara',
  });
  const grupEl = el('div', { class: 'pm-gr' });
  const sagOgeler = Array.isArray(sag) ? sag.filter(Boolean) : [];
  const sagEl = sagOgeler.length ? el('div', { class: 'pm-sag' }, sagOgeler) : null;   // menünün altı: görünüm, dönem, çıkış
  const menuEl = el('div', { class: 'pm-menu', role: 'dialog', 'aria-label': 'Menü' }, araInput, grupEl, sagEl);

  const menuDugme = el('button', { type: 'button', class: 'pm-menu-btn' }, 'Menü');
  const sirketEl = sirket ? el('span', { class: 'pm-sirket' }, sirket) : null;
  const acikEl = el('div', { class: 'pm-acik' });
  const dizDugme = el('button', { type: 'button', class: 'pm-genis', onclick: () => dizYanYana() }, 'Yan yana diz');
  const saatEl = el('span', { class: 'pm-saat' });

  const cubuk = el('div', { class: 'pm-cubuk' }, menuDugme, sirketEl, acikEl, dizDugme, saatEl);
  kap.replaceChildren(masa, menuEl, cubuk);

  const pencereler = new Map();
  const icler = new Map();
  let siraNo = 0;
  let z = 10;
  let basamak = 0;
  let etkinNo = null;
  let menuVeri = [];
  let ilkSonuc = null;

  const dar = () => window.innerWidth <= 860;
  const masaOlcu = () => ({
    W: masa.clientWidth || window.innerWidth || 1024,
    H: masa.clientHeight || Math.max(220, (window.innerHeight || 768) - 46),
  });

  function yerUygula(p, y) {
    Object.assign(p.kok.style, {
      left: `${y.x}px`,
      top: `${y.y}px`,
      width: `${y.w}px`,
      height: `${y.h}px`,
    });
  }

  function buyukGorunum(p) {
    const ic = icler.get(p.no);
    p.kok.classList.toggle('buyuk', p.buyuk);
    if (!ic) return;
    ic.buyDugme.setAttribute('aria-label', p.buyuk ? 'Eski boy' : 'Büyüt');
    ic.buyDugme.replaceChildren(svgYap(p.buyuk ? DUGME_IM.eski : DUGME_IM.buyut, '0 0 14 14'));
  }

  function cubukDurumuGuncelle() {
    for (const p of pencereler.values()) {
      const ic = icler.get(p.no);
      if (!ic) continue;
      ic.dugme.classList.toggle('on', p.no === etkinNo && !p.kucuk);
      ic.dugme.classList.toggle('kucuk', p.kucuk);
    }
  }

  function bildir() {
    if (typeof duzenDegisti !== 'function') return;
    const d = [];
    for (const p of pencereler.values()) {
      if (p.saklanmaz) continue;
      d.push({
        yol: Array.isArray(p.yol) ? [...p.yol] : [String(p.yol ?? '')],
        x: p.yer.x,
        y: p.yer.y,
        w: p.yer.w,
        h: p.yer.h,
        buyuk: p.buyuk,
        kucuk: p.kucuk,
      });
    }
    duzenDegisti(d);
  }

  function enUst() {
    let en = null;
    let enZ = -1;
    for (const p of pencereler.values()) {
      if (p.kucuk) continue;
      const pz = Number(p.kok.style.zIndex) || 0;
      if (pz > enZ) { enZ = pz; en = p; }
    }
    return en;
  }

  function menuKapat() {
    menuEl.classList.remove('ac');
  }

  function menuCiz(sorgu) {
    const q = sorgu.trim().toLocaleLowerCase('tr');
    ilkSonuc = null;
    const gruplar = [];
    for (const [grupAdi, ogeler] of menuVeri) {
      const uyan = (ogeler || []).filter(([ad]) => String(ad).toLocaleLowerCase('tr').includes(q));
      if (!uyan.length) continue;
      const dugmeler = uyan.map(([ad, yol]) => {
        if (!ilkSonuc) ilkSonuc = { ad, yol };
        return el('button', {
          type: 'button',
          onclick: () => {
            menuKapat();
            ac(yol, { baslik: ad });
          },
        }, ad);
      });
      gruplar.push(el('div', {}, el('h4', {}, grupAdi), ...dugmeler));
    }
    grupEl.replaceChildren(...gruplar);
  }

  menuDugme.addEventListener('click', () => {
    if (menuEl.classList.toggle('ac')) {
      menuVeri = typeof menu === 'function' ? (menu() || []) : (Array.isArray(menu) ? menu : []);
      araInput.value = '';
      menuCiz('');
      araInput.focus();
    }
  });

  araInput.addEventListener('input', () => menuCiz(araInput.value));
  araInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && ilkSonuc) {
      e.preventDefault();
      const { ad, yol } = ilkSonuc;
      menuKapat();
      ac(yol, { baslik: ad });
    }
  });

  document.addEventListener('click', e => {
    if (menuEl.classList.contains('ac') && !menuEl.contains(e.target) && !menuDugme.contains(e.target)) {
      menuKapat();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menuEl.classList.contains('ac')) menuKapat();
  });

  for (const [simge, ad, yol] of kisayollar || []) {
    kisayolEl.append(
      el('button', {
        type: 'button',
        onclick: () => {
          menuKapat();
          ac(yol, { baslik: ad });
        },
      }, el('span', { class: 'pm-im' }, svgYap(IM[simge] || IM.dekont)), ad),
    );
  }

  function odakla(no) {
    menuKapat();
    const p = pencereler.get(no);
    if (!p) {
      for (const x of pencereler.values()) x.kok.classList.remove('on');
      etkinNo = null;
      cubukDurumuGuncelle();
      return;
    }
    const kucuktu = p.kucuk;
    if (kucuktu) {
      p.kucuk = false;
      p.kok.classList.remove('pm-gizli');
    }
    if (etkinNo !== p.no || kucuktu) {
      for (const x of pencereler.values()) x.kok.classList.remove('on');
      p.kok.classList.add('on');
      p.kok.style.zIndex = String(++z);
      etkinNo = p.no;
      cubukDurumuGuncelle();
    }
    if (kucuktu) bildir();
  }

  function kucult(p) {
    if (p.kucuk) return;
    p.kucuk = true;
    p.kok.classList.add('pm-gizli');
    p.kok.classList.remove('on');
    const ust = enUst();
    if (ust) {
      for (const x of pencereler.values()) x.kok.classList.remove('on');
      ust.kok.classList.add('on');
      ust.kok.style.zIndex = String(++z);
      etkinNo = ust.no;
    } else {
      etkinNo = null;
    }
    cubukDurumuGuncelle();
    bildir();
  }

  function buyutDegistir(p) {
    const { W, H } = masaOlcu();
    if (p.buyuk) {
      p.buyuk = false;
      yerUygula(p, sigdir(p.yer, W, H));
    } else {
      p.buyuk = true;
      yerUygula(p, { x: 0, y: 0, w: W, h: H });
    }
    buyukGorunum(p);
    bildir();
  }

  function basSurukleKur(bas, p) {
    bas.addEventListener('pointerdown', e => {
      if (dar() || e.button !== 0 || e.target.closest('button')) return;
      e.preventDefault();
      try { bas.setPointerCapture(e.pointerId); } catch {}
      kap.classList.add('surukleniyor');

      const basYer = { ...p.yer };
      const basBuyuk = p.buyuk;
      let startX = e.clientX;
      let startY = e.clientY;
      let o = basBuyuk ? null : sigdir(p.yer, masaOlcu().W, masaOlcu().H);
      let sonX = o ? o.x : basYer.x;
      let sonY = o ? o.y : basYer.y;
      let tasindi = false;
      let kon = null;
      let bitti = false;

      const hareket = m => {
        let dx = m.clientX - startX;
        let dy = m.clientY - startY;
        const { W, H } = masaOlcu();
        const r = masa.getBoundingClientRect();

        if (!tasindi) {
          if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
          tasindi = true;
          if (p.buyuk) {
            const br = p.kok.getBoundingClientRect();
            const oran = br.width > 0 ? Math.min(1, Math.max(0, (startX - br.left) / br.width)) : 0.5;
            const ustFark = Math.min(34, Math.max(0, startY - br.top));
            const { w, h } = sigdir(p.yer, W, H);
            p.buyuk = false;
            buyukGorunum(p);
            o = {
              x: Math.round(m.clientX - r.left - w * oran),
              y: Math.max(0, Math.round(m.clientY - r.top - ustFark)),
              w,
              h,
            };
            startX = m.clientX;
            startY = m.clientY;
            dx = 0;
            dy = 0;
          }
        }

        sonX = Math.round(Math.max(60 - o.w, Math.min(W - 60, o.x + dx)));
        sonY = Math.round(Math.max(0, Math.min(H - 34, o.y + dy)));
        yerUygula(p, { x: sonX, y: sonY, w: o.w, h: o.h });

        kon = kenar(m.clientX - r.left, m.clientY - r.top, W, H);
        if (kon) {
          Object.assign(iz.style, {
            display: 'block',
            left: `${kon.x}px`,
            top: `${kon.y}px`,
            width: `${kon.w}px`,
            height: `${kon.h}px`,
            zIndex: String(z - 1),
          });
        } else {
          iz.style.display = 'none';
        }
      };

      const bitir = iptal => {
        if (bitti) return;
        bitti = true;
        bas.removeEventListener('pointermove', hareket);
        bas.removeEventListener('pointerup', yukari);
        bas.removeEventListener('pointercancel', vazgec);
        try { bas.releasePointerCapture(e.pointerId); } catch {}
        kap.classList.remove('surukleniyor');
        iz.style.display = 'none';
        if (!tasindi) return;

        const { W, H } = masaOlcu();
        if (!iptal && kon) {
          if (kon.x === 0 && kon.y === 0 && kon.w === W && kon.h === H) {
            p.yer = sigdir(basYer, W, H);
            p.buyuk = true;
            buyukGorunum(p);
            yerUygula(p, { x: 0, y: 0, w: W, h: H });
          } else {
            p.buyuk = false;
            p.yer = sigdir(kon, W, H);
            buyukGorunum(p);
            yerUygula(p, p.yer);
          }
        } else if (iptal) {
          p.buyuk = basBuyuk;
          p.yer = sigdir(basYer, W, H);
          buyukGorunum(p);
          yerUygula(p, p.buyuk ? { x: 0, y: 0, w: W, h: H } : p.yer);
        } else {
          p.buyuk = false;
          p.yer = sigdir({ x: sonX, y: sonY, w: o.w, h: o.h }, W, H);
          buyukGorunum(p);
          yerUygula(p, p.yer);
        }
        bildir();
      };

      const yukari = () => bitir(false);
      const vazgec = () => bitir(true);
      bas.addEventListener('pointermove', hareket);
      bas.addEventListener('pointerup', yukari);
      bas.addEventListener('pointercancel', vazgec);
    });
  }

  function tutamacKur(tut, p, yon) {
    tut.addEventListener('pointerdown', e => {
      if (dar() || p.buyuk || e.button !== 0) return;
      e.preventDefault();
      try { tut.setPointerCapture(e.pointerId); } catch {}
      kap.classList.add('surukleniyor');

      const { W, H } = masaOlcu();
      const o = sigdir(p.yer, W, H);
      const startX = e.clientX;
      const startY = e.clientY;
      let son = { ...o };
      let degisti = false;
      let bitti = false;

      const hareket = m => {
        const olc = masaOlcu();
        const enAzW = Math.min(EN_AZ_W, olc.W);
        const enAzH = Math.min(EN_AZ_H, olc.H);
        const w = yon === 'alt'
          ? o.w
          : Math.round(Math.min(olc.W - o.x, Math.max(enAzW, o.w + m.clientX - startX)));
        const h = yon === 'sag'
          ? o.h
          : Math.round(Math.min(olc.H - o.y, Math.max(enAzH, o.h + m.clientY - startY)));
        son = { x: o.x, y: o.y, w, h };
        degisti = true;
        yerUygula(p, son);
      };

      const bitir = iptal => {
        if (bitti) return;
        bitti = true;
        tut.removeEventListener('pointermove', hareket);
        tut.removeEventListener('pointerup', yukari);
        tut.removeEventListener('pointercancel', vazgec);
        try { tut.releasePointerCapture(e.pointerId); } catch {}
        kap.classList.remove('surukleniyor');
        if (!degisti) return;
        const olc = masaOlcu();
        p.yer = sigdir(iptal ? o : son, olc.W, olc.H);
        yerUygula(p, p.yer);
        if (!iptal) bildir();
      };

      const yukari = () => bitir(false);
      const vazgec = () => bitir(true);
      tut.addEventListener('pointermove', hareket);
      tut.addEventListener('pointerup', yukari);
      tut.addEventListener('pointercancel', vazgec);
    });
  }

  function ac(yol, { yer, baslik, icerik, saklanmaz = false, yeni = false, ek } = {}) {
    menuKapat();
    const anahtar = JSON.stringify(yol);
    if (!yeni) {
      for (const mevcut of pencereler.values()) {
        if (JSON.stringify(mevcut.yol) === anahtar) {
          odakla(mevcut.no);
          return mevcut;
        }
      }
    }

    const { W, H } = masaOlcu();
    let ilkYer;
    if (yer && typeof yer === 'object') {
      ilkYer = sigdir(yer, W, H);
    } else {
      const adim = (basamak++ % 8) * 28;
      ilkYer = sigdir({
        x: 116 + adim,
        y: 18 + adim,
        w: Math.max(480, Math.round(W * 0.58)),
        h: Math.max(360, Math.round(H * 0.78)),
      }, W, H);
    }

    const no = ++siraNo;
    const ad = baslik !== undefined ? String(baslik) : String(Array.isArray(yol) ? (yol[0] ?? '') : (yol ?? ''));
    const basYazi = el('b', {}, ad);
    const kucDugme = el('button', {
      type: 'button',
      class: 'pm-kuc',
      'aria-label': 'Küçült',
      onclick: () => kucult(p),
    }, svgYap(DUGME_IM.kucult, '0 0 14 14'));
    const buyDugme = el('button', {
      type: 'button',
      class: 'pm-buy pm-genis',
      'aria-label': 'Büyüt',
      onclick: () => buyutDegistir(p),
    }, svgYap(DUGME_IM.buyut, '0 0 14 14'));
    const kapatDugme = el('button', {
      type: 'button',
      class: 'pm-kapat',
      'aria-label': 'Kapat',
      onclick: () => kapat(no),
    }, svgYap(DUGME_IM.kapat, '0 0 14 14'));

    const bas = el('div', {
      class: 'pm-bas',
      ondblclick: e => {
        if (!dar() && !e.target.closest('button')) buyutDegistir(p);
      },
    }, basYazi, kucDugme, buyDugme, kapatDugme);

    const govde = el('div', { class: 'pm-ic' });
    const tutSag = el('div', { class: 'pm-tut pm-tut-sag' });
    const tutAlt = el('div', { class: 'pm-tut pm-tut-alt' });
    const tutKose = el('div', { class: 'pm-tut pm-tut-kose' });

    const kok = el('section', { class: 'pm-p', 'aria-label': ad }, bas, govde, tutSag, tutAlt, tutKose);
    const dugme = el('button', {
      type: 'button',
      title: ad,
      onclick: () => {
        if (p.no === etkinNo && !p.kucuk) kucult(p);
        else odakla(p.no);
      },
    }, ad);

    const p = {
      no,
      yol: Array.isArray(yol) ? [...yol] : yol,
      baslik: ad,
      kok,
      govde,
      yer: ilkYer,
      buyuk: Boolean(yer && yer.buyuk),
      kucuk: Boolean(yer && yer.kucuk),
      saklanmaz: Boolean(saklanmaz),
      ek,
    };

    pencereler.set(no, p);
    icler.set(no, { basYazi, buyDugme, dugme });

    kok.addEventListener('pointerdown', () => odakla(no), true);
    basSurukleKur(bas, p);
    tutamacKur(tutSag, p, 'sag');
    tutamacKur(tutAlt, p, 'alt');
    tutamacKur(tutKose, p, 'kose');

    yerUygula(p, p.buyuk ? { x: 0, y: 0, w: W, h: H } : p.yer);
    buyukGorunum(p);
    if (p.kucuk) kok.classList.add('pm-gizli');

    const oge = icerik !== undefined ? icerik : (typeof icerikYap === 'function' ? icerikYap(p) : null);
    if (oge) govde.append(oge);

    masa.append(kok);
    acikEl.append(dugme);

    if (p.kucuk) {
      cubukDurumuGuncelle();
    } else {
      odakla(no);
    }
    bildir();
    return p;
  }

  function kapat(no, zorla = false) {
    const p = pencereler.get(no);
    if (!p) return false;
    if (!zorla && typeof kapanabilir === 'function' && kapanabilir(p) === false) return false;
    const ic = icler.get(no);
    pencereler.delete(no);
    icler.delete(no);
    p.kok.remove();
    if (ic) ic.dugme.remove();
    const ust = enUst();
    if (ust) {
      for (const x of pencereler.values()) x.kok.classList.remove('on');
      ust.kok.classList.add('on');
      ust.kok.style.zIndex = String(++z);
      etkinNo = ust.no;
    } else {
      etkinNo = null;
    }
    cubukDurumuGuncelle();
    bildir();
    return true;
  }

  function liste() {
    return [...pencereler.values()];
  }

  function bul(no) {
    return pencereler.get(no) || null;
  }

  function adla(no, baslik, yol) {
    const p = pencereler.get(no);
    if (!p) return;
    const ic = icler.get(no);
    if (baslik !== undefined) {
      p.baslik = String(baslik);
      p.kok.setAttribute('aria-label', p.baslik);
      if (ic) {
        ic.basYazi.textContent = p.baslik;
        ic.dugme.textContent = p.baslik;
        ic.dugme.title = p.baslik;
      }
    }
    if (yol !== undefined) {
      p.yol = Array.isArray(yol) ? [...yol] : yol;
      bildir();
    }
  }

  function dizYanYana() {
    const gorunur = [...pencereler.values()].filter(p => !p.kucuk);
    if (!gorunur.length) return;
    const { W, H } = masaOlcu();
    const yerler = dizilim(gorunur.length, W, H);
    gorunur.forEach((p, i) => {
      p.buyuk = false;
      p.yer = yerler[i];
      buyukGorunum(p);
      yerUygula(p, p.yer);
    });
    bildir();
  }

  function yenidenOlc() {
    const W = masa.clientWidth;
    const H = masa.clientHeight;
    if (W <= 0 || H <= 0) return;
    for (const p of pencereler.values()) {
      if (p.buyuk) yerUygula(p, { x: 0, y: 0, w: W, h: H });
      else yerUygula(p, sigdir(p.yer, W, H));
    }
  }

  window.addEventListener('resize', yenidenOlc);

  const saatGuncelle = () => {
    saatEl.textContent = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  };
  saatGuncelle();
  setInterval(saatGuncelle, 20000);

  return { ac, kapat, odakla, liste, bul, adla, dizYanYana };
}
