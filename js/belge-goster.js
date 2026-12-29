/* Dekont, ekstre ve diğer belgeleri indirmeden sayfanın üstünde açılan bir pencerede gösterir.
   PDF sayfa sayfa çizilir (js/okuma.js pdfCiz), resim olduğu gibi gösterilir; başka tür için yalnız indirme önerilir. */
import { el } from './dom.js';

export function dosyaTuru(ad, tur) {
  const t = String(tur || '').toLowerCase(), a = String(ad || '').toLowerCase();
  if (t === 'application/pdf' || /\.pdf$/.test(a)) return 'pdf';
  if (/^image\/(png|jpe?g|gif|webp)$/.test(t) || /\.(png|jpe?g|gif|webp)$/.test(a)) return 'resim';
  return null;
}
const resimTipi = ad => (/\.png$/i.test(ad) ? 'image/png' : /\.gif$/i.test(ad) ? 'image/gif' : /\.webp$/i.test(ad) ? 'image/webp' : 'image/jpeg');

/* b: belge satırı; oku(b) → ArrayBuffer; ciz(buffer, kap, {genislik}); indir(id); drive: yalnız Drive'daysa Drive adresi */
export function belgePenceresi(b, { oku, ciz, indir, drive, genislik = 900, kap = document.body } = {}) {
  const tur = dosyaTuru(b?.ad, b?.tur);
  const durum = el('p', { class: 'belge-durum' }, 'Belge açılıyor…'), icerik = el('div', { class: 'belge-icerik' });
  let kapandi = false, adres = null;
  const kapat = () => { kapandi = true; if (adres) URL.revokeObjectURL(adres); perde.remove(); document.removeEventListener('keydown', tus); };
  const tus = e => { if (e.key === 'Escape') kapat(); };
  const perde = el('div', { class: 'belge-perde', onclick: e => { if (e.target === perde) kapat(); } },
    el('div', { class: 'belge-pencere', role: 'dialog', 'aria-modal': 'true', 'aria-label': b?.ad || 'Belge' },
      el('div', { class: 'belge-ust' },
        el('b', { class: 'belge-ad' }, b?.ad || 'Belge'),
        el('button', { type: 'button', class: 'kucuk', onclick: () => indir?.(b.id) }, drive ? "Drive'da aç" : 'İndir'),
        el('button', { type: 'button', class: 'kucuk', 'aria-label': 'Kapat', onclick: kapat }, 'Kapat')),
      el('div', { class: 'belge-govde' }, durum, icerik)));
  document.addEventListener('keydown', tus);
  kap.append(perde);

  const hata = mesaj => {
    durum.remove(); icerik.replaceChildren(el('div', { class: 'belge-hata' }, el('p', {}, mesaj),
      drive ? el('a', { class: 'dugme ana', href: drive, target: '_blank', rel: 'noopener noreferrer' }, "PDF'i Drive'da aç") : null));
  };
  if (!tur) { hata('Bu dosya türü sayfada gösterilemiyor; indirip açın.'); return { perde, kapat }; }
  (async () => {
    try {
      const buffer = await oku(b);
      if (kapandi) return;
      if (!buffer || !buffer.byteLength) throw new Error('dosya boş geldi');
      if (tur === 'resim') {
        adres = URL.createObjectURL(new Blob([buffer], { type: resimTipi(b?.ad) }));
        icerik.append(el('img', { class: 'belge-resim', alt: b?.ad || 'Belge', src: adres }));
        durum.remove();
        return;
      }
      const sonuc = await ciz(buffer, icerik, { genislik });
      durum.remove();
      if (sonuc && sonuc.toplam > sonuc.sayfa) icerik.append(el('p', { class: 'soluk' }, `İlk ${sonuc.sayfa} sayfa gösteriliyor (toplam ${sonuc.toplam}).`));
    } catch (e) {
      if (!kapandi) hata(`Belge gösterilemedi (${e?.message || e}).`);
    }
  })();
  return { perde, kapat };
}
