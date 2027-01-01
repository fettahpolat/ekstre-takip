/* Sohbet ekranının küçük parçaları: simgeler, basılı tutma menüsü, yana kaydırma, sesli mesaj oynatıcı, fotoğraf görüntüleyici.
   Durum tutmaz; veriyi ve işlevleri js/sohbet-ui.js verir. innerHTML kullanılmaz. */
import { el } from './dom.js';
import { sureYazi } from './sohbet.js';

const YOL = {
  geri: 'M15 5l-7 7 7 7', ara: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.2 16.2L21 21', menu: 'M5 12h.01M12 12h.01M19 12h.01', arti: 'M12 5v14M5 12h14',
  telefon: 'M6.5 3.5l3 .8 1.3 4-2 1.7a12 12 0 0 0 5.2 5.2l1.7-2 4 1.3.8 3c-.2 1.7-1.6 3-3.3 3C9.800 20.500 3.500 14.200 3.500 6.800c0-1.700 1.300-3.100 3-3.300z',
  sohbet: 'M4 11.500C4 7.400 7.600 4 12 4s8 3.400 8 7.500S16.400 19 12 19c-1.100 0-2.200-.2-3.200-.6L4.500 20l1.300-3.600A7.200 7.200 0 0 1 4 11.500z', yildiz: 'M12 3.800l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z',
  arsiv: 'M4 5h16v4H4zM5.500 9v10h13V9M10 13h4', pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7', kalp: 'M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0 1 12 7.300 4.200 4.200 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z', okunmadi: 'M4 11.500C4 7.400 7.600 4 12 4s8 3.400 8 7.500S16.400 19 12 19c-1.100 0-2.200-.2-3.200-.6L4.500 20l1.300-3.600A7.200 7.200 0 0 1 4 11.500zM12 11.500h.01',
  kopya: 'M9 9h11v11H9zM5 15H4V4h11v1', ilet: 'M14 5l6 6-6 6v-4c-5 0-8 1.500-10 5 .5-5.500 4-9 10-9z', yanit: 'M10 5l-6 6 6 6v-4c5 0 8 1.500 10 5-.5-5.500-4-9-10-9z', bilgi: 'M12 3.500a8.500 8.500 0 1 1 0 17 8.500 8.500 0 0 1 0-17zM12 11v5M12 8h.01', sil: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', disa: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7',
  resim: 'M4 5h16v14H4zM4 16l5-5 5 5 2-2 4 4M15.500 9.500h.01', belge: 'M7 3.500h7l4 4v13H7zM14 3.500v4h4', takvim: 'M5 6h14v14H5zM5 10h14M9 3.500V7M15 3.500V7', para: 'M4 7h16v10H4zM12 9.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z', tamam: 'M5 12.500l4.500 4.500L19 7.500', kapat: 'M6 6l12 12M18 6L6 18', gonder: 'M4.500 12L20 4.500 15.500 20l-3.700-6.200z', oynat: 'M8 5.500v13l10.500-6.500z', durdur: 'M8.500 5.500v13M15.500 5.500v13', ileri: 'M9 5l7 7-7 7', kalem: 'M5 19l1-4L16 5l3 3L9 18z',
};
const DOLU = new Set(['gonder', 'oynat', 'yildizDolu']);
const NS = 'http://www.w3.org/2000/svg';
export function simge(ad) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'), dolu = DOLU.has(ad);
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'sb-simge'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', YOL[ad === 'yildizDolu' ? 'yildiz' : ad]);
  for (const [k, v] of Object.entries({ fill: dolu ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': ad === 'menu' ? 3 : 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
  s.append(p); return s;
}
export const simgeDugme = (ad, etiket, tikla, sinif = '') => el('button', { type: 'button', class: `sb-simge-btn ${sinif}`.trim(), 'aria-label': etiket, title: etiket, onclick: tikla }, simge(ad));

/* Menü: geniş ekranda tıklanan yerde, telefonda alttan açılır. ogeler: [{ yazi, simge, tikla, tehlike }] (boşlar atlanır) */
export function menuAc(kap, { x = 0, y = 0, ogeler, ust = null }) {
  const onceki = document.activeElement;
  const kapat = () => { perde.remove(); removeEventListener('keydown', tus, true); onceki?.focus?.({ preventScroll: true }); };
  const dugmeler = ogeler.filter(Boolean).map(o => el('button', { type: 'button', role: 'menuitem', class: `sb-menu-oge${o.tehlike ? ' sb-menu-tehlike' : ''}`, onclick: () => { kapat(); o.tikla(); } }, el('span', {}, o.yazi), o.simge ? simge(o.simge) : null));
  const tus = e => {
    if (e.key === 'Escape') { e.stopPropagation(); kapat(); }
    const i = dugmeler.indexOf(document.activeElement), yon = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (yon) { e.preventDefault(); dugmeler[(i + yon + dugmeler.length) % dugmeler.length].focus(); }
  };
  const menu = el('div', { class: 'sb-menu', role: 'menu' }, ust ? el('div', { class: 'sb-menu-ust' }, ust) : null, ...dugmeler);
  const perde = el('div', { class: 'sb-menu-perde', onclick: e => { if (e.target === perde) kapat(); }, oncontextmenu: e => { e.preventDefault(); kapat(); } }, menu);
  kap.append(perde); addEventListener('keydown', tus, true);
  const k = perde.getBoundingClientRect(), m = menu.getBoundingClientRect();
  if (innerWidth > 860) { menu.style.left = `${Math.max(8, Math.min(x - k.left, k.width - m.width - 8))}px`; menu.style.top = `${Math.max(8, Math.min(y - k.top, k.height - m.height - 8))}px`; }
  dugmeler[0]?.focus({ preventScroll: true });
}

/* Sağ tık veya parmakla basılı tutma: f(x, y). Basılı tutunca arkadan gelen tıklama yutulur. */
export function basiliTut(n, f) {
  let t = null, bx = 0, by = 0, acildi = false;
  const birak = () => { clearTimeout(t); t = null; };
  n.addEventListener('contextmenu', e => { e.preventDefault(); if (!acildi) f(e.clientX, e.clientY); });
  n.addEventListener('touchstart', e => { acildi = false; if (e.touches.length !== 1) return; ({ clientX: bx, clientY: by } = e.touches[0]); t = setTimeout(() => { acildi = true; f(bx, by); }, 480); }, { passive: true });
  n.addEventListener('touchmove', e => { const p = e.touches[0]; if (Math.hypot(p.clientX - bx, p.clientY - by) > 10) birak(); }, { passive: true });
  n.addEventListener('touchend', e => { birak(); if (acildi) e.preventDefault(); });
  n.addEventListener('touchcancel', birak);
  return n;
}
/* Yana kaydırma: bırakıldığında esik geçildiyse sag() veya sol() çalışır; dikey kaydırmaya karışmaz */
export function kaydir(n, { sag = null, sol = null, esik = 60 }) {
  let bx = null, by = 0, d = 0, yatay = false;
  n.addEventListener('touchstart', e => { bx = e.touches.length === 1 ? e.touches[0].clientX : null; by = e.touches[0].clientY; d = 0; yatay = false; }, { passive: true });
  n.addEventListener('touchmove', e => {
    if (bx === null) return; const dx = e.touches[0].clientX - bx, dy = e.touches[0].clientY - by;
    if (!yatay) { if (Math.abs(dy) > 10) { bx = null; return; } if (Math.abs(dx) < 12) return; yatay = true; n.classList.add('sb-kayiyor'); }
    d = Math.max(sol ? -90 : 0, Math.min(sag ? 90 : 0, dx)); n.style.transform = `translateX(${d}px)`;
  }, { passive: true });
  const birak = () => { if (!yatay) return; n.classList.remove('sb-kayiyor'); n.style.transform = ''; const x = d; bx = null; yatay = false; if (x >= esik) sag?.(); else if (x <= -esik) sol?.(); };
  n.addEventListener('touchend', birak); n.addEventListener('touchcancel', birak);
  return n;
}

/* Sesli mesaj: ilk dokunuşta indirilir, aynı anda tek ses çalar. oku(m) → ArrayBuffer (hatayı kendisi bildirir); ac(m): tarayıcı çalamazsa dosya penceresi */
let calan = null;
export function sesOynatici(m, { oku, ac }) {
  const sure = m.ek?.sure || 0; let ses = null, adres = null, hiz = 1, yukleniyor = false;
  const dolgu = el('input', { type: 'range', class: 'sb-ses-cubuk', min: '0', max: '1000', value: '0', 'aria-label': 'Ses konumu', oninput: e => { if (ses?.duration) ses.currentTime = (e.target.value / 1000) * toplam(); } });
  const zaman = el('span', { class: 'sb-ses-zaman' }, sureYazi(sure)), hizDugme = el('button', { type: 'button', class: 'sb-ses-hiz', hidden: true, 'aria-label': 'Oynatma hızı', onclick: () => { hiz = hiz === 1 ? 1.5 : hiz === 1.5 ? 2 : 1; ses.playbackRate = hiz; hizDugme.textContent = `${String(hiz).replace('.', ',')}×`; } }, '1×');
  const dugme = simgeDugme('oynat', 'Dinle', bas, 'sb-ses-dugme');
  const toplam = () => (Number.isFinite(ses?.duration) && ses.duration ? ses.duration : sure || 1);
  const ciz = () => { const c = ses && !ses.paused; dugme.replaceChildren(simge(c ? 'durdur' : 'oynat')); dugme.setAttribute('aria-label', c ? 'Duraklat' : 'Dinle'); hizDugme.hidden = !c; };
  async function bas() {
    if (yukleniyor) return;
    if (!ses) {
      yukleniyor = true; zaman.textContent = 'Açılıyor…';
      try {
        adres = URL.createObjectURL(new Blob([await oku(m)], { type: m.ek?.tur || 'audio/ogg' })); ses = new Audio(adres);
        ses.addEventListener('timeupdate', () => { dolgu.value = String(Math.round((ses.currentTime / toplam()) * 1000)); dolgu.style.setProperty('--dolu', `${dolgu.value / 10}%`); zaman.textContent = sureYazi(ses.currentTime); });
        for (const o of ['play', 'pause']) ses.addEventListener(o, ciz);
        ses.addEventListener('ended', () => { ses.currentTime = 0; zaman.textContent = sureYazi(sure); ciz(); });
      } catch { zaman.textContent = sureYazi(sure); return; } finally { yukleniyor = false; }
    }
    if (!ses.paused) { ses.pause(); return; }
    if (calan && calan !== ses) calan.pause();
    calan = ses; ses.playbackRate = hiz;
    try { await ses.play(); } catch { ses = null; URL.revokeObjectURL(adres); zaman.textContent = sureYazi(sure); ac(m); }
  }
  return el('div', { class: 'sb-ses' }, dugme, el('div', { class: 'sb-ses-orta' }, dolgu, el('div', { class: 'sb-ses-alt' }, zaman, hizDugme)));
}
export const sesiDurdur = () => { calan?.pause(); calan = null; };

/* Tam ekran fotoğraf ve video: yana kaydırma veya ok tuşlarıyla gezilir. liste: eskiden yeniye mesajlar; altlar(m) → alttaki düğmeler */
export function goruntuleyici(kap, liste, bas, { oku, kucuk, ac, baslik, altlar }) {
  let i = liste.indexOf(bas), adres = null, no = 0; const onceki = document.activeElement;
  const sahne = el('div', { class: 'sb-gor-sahne' }), ust = el('div', { class: 'sb-gor-baslik' }), alt = el('div', { class: 'sb-gor-alt' });
  const birak = () => { if (adres) URL.revokeObjectURL(adres); adres = null; };
  const kapat = () => { no = -1; birak(); perde.remove(); removeEventListener('keydown', tus, true); onceki?.focus?.({ preventScroll: true }); };
  const git = d => { if (liste[i + d]) { i += d; goster(); } };
  const tus = e => { if (e.key === 'Escape') { e.stopPropagation(); kapat(); } else if (e.key === 'ArrowLeft') git(-1); else if (e.key === 'ArrowRight') git(1); };
  async function goster() {
    const m = liste[i], n = ++no, k = kucuk(m), video = m.tur === 'video' || /^video\//.test(m.ek.tur || ''); birak();
    ust.replaceChildren(...baslik(m)); alt.replaceChildren(...altlar(m, kapat)); oncekiD.hidden = !liste[i - 1]; sonrakiD.hidden = !liste[i + 1];
    sahne.replaceChildren(...[k ? el('img', { src: k, alt: '', class: 'sb-gor-kucuk' }) : null, el('span', { class: 'sb-gor-durum' }, 'Açılıyor…')].filter(Boolean));
    try {
      const b = await oku(m); if (n !== no) return;
      adres = URL.createObjectURL(new Blob([b], { type: m.ek.tur || (video ? 'video/mp4' : 'image/jpeg') }));
      const o = video ? el('video', { src: adres, controls: true, playsInline: true, class: 'sb-gor-medya' }) : el('img', { src: adres, alt: m.ek.ad || 'Fotoğraf', class: 'sb-gor-medya' });
      o.addEventListener('error', () => { if (n === no) { kapat(); ac(m); } });   // tarayıcının açamadığı biçim
      sahne.replaceChildren(o);
    } catch (e) { if (n === no) sahne.querySelector('.sb-gor-durum').textContent = `Açılamadı: ${e.message}`; }
  }
  const oncekiD = simgeDugme('geri', 'Önceki', () => git(-1), 'sb-gor-ok sb-gor-onceki'), sonrakiD = simgeDugme('ileri', 'Sonraki', () => git(1), 'sb-gor-ok sb-gor-sonraki');
  const kapatD = simgeDugme('geri', 'Kapat', kapat);
  const perde = el('div', { class: 'sb-gor', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Fotoğraf' }, el('div', { class: 'sb-gor-ust' }, kapatD, ust), sahne, oncekiD, sonrakiD, alt);
  kaydir(sahne, { sag: () => git(-1), sol: () => git(1) });
  addEventListener('keydown', tus, true); kap.append(perde); kapatD.focus(); goster();
}
