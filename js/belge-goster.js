/* Dekont, ekstre ve diğer belgeleri indirmeden sayfanın üstünde açılan bir pencerede gösterir.
   PDF sayfa sayfa çizilir (js/okuma.js pdfCiz), resim/video/ses doğrudan gösterilir; başka tür için indirme önerilir. */
import { el } from './dom.js';

export function dosyaTuru(ad, tur) {
  const t = String(tur || '').split(';')[0].trim().toLowerCase(), a = String(ad || '').trim().toLowerCase();
  if (t === 'application/pdf' || /\.pdf$/.test(a)) return 'pdf';
  if (/^image\/(png|jpe?g|gif|webp)$/.test(t) || /\.(png|jpe?g|gif|webp)$/.test(a)) return 'resim';
  if (/^audio\/.+/.test(t)) return 'ses';
  if (/^video\/.+/.test(t)) return 'video';
  if (/\.(mp4|3gp|mov|webm)$/.test(a)) return 'video';
  if (/\.(opus|ogg|m4a|mp3|aac|wav|amr)$/.test(a)) return 'ses';
  return null;
}

const resimTipi = (ad, tur) => (/^image\//i.test(tur || '') ? tur.trim() : /\.png$/i.test(ad) ? 'image/png' : /\.gif$/i.test(ad) ? 'image/gif' : /\.webp$/i.test(ad) ? 'image/webp' : 'image/jpeg');
const MEDYA_TIPI = {
  mp4: 'video/mp4', '3gp': 'video/3gpp', mov: 'video/quicktime', webm: 'video/webm',
  opus: 'audio/ogg', ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg', aac: 'audio/aac', wav: 'audio/wav', amr: 'audio/amr',
};
const medyaTipi = (b, tur) => {
  const t = String(b?.tur || '').trim();
  if (t && (tur === 'video' ? /^video\//i : /^audio\//i).test(t)) return t;
  const uz = String(b?.ad || '').trim().toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return MEDYA_TIPI[uz] || (tur === 'video' ? 'video/mp4' : 'audio/mpeg');
};

/* b: belge satırı; oku(b) → ArrayBuffer; ciz(buffer, kap, {genislik}); indir(id); kaydet(b, buffer); paylas(b, buffer); drive: yalnız Drive'daysa Drive adresi */
export function belgePenceresi(b, { oku, ciz, indir, kaydet, paylas, drive, genislik = 900, kap = document.body } = {}) {
  const tur = dosyaTuru(b?.ad, b?.tur);
  const durum = el('p', { class: 'belge-durum' }, 'Belge açılıyor…'), icerik = el('div', { class: 'belge-icerik' });
  const govde = el('div', { class: 'belge-govde' }, durum, icerik);
  let kapandi = false, adres = null, oynatici = null, okuma = null, hazirBuffer = null;
  let aciliyor = Boolean(tur), durumAcik = true, durumHata = false, paylasDugme = null;

  const durumGizle = () => { if (durumAcik) { durum.remove(); durumAcik = false; } };
  const durumGoster = mesaj => {
    if (kapandi) return;
    durum.replaceChildren(mesaj);
    if (!durumAcik) {
      if (govde.insertBefore) govde.insertBefore(durum, icerik);
      else govde.append(durum);
      durumAcik = true;
    }
  };
  const kapat = () => {
    if (kapandi) return;
    kapandi = true;
    try { oynatici?.pause?.(); } catch {}
    oynatici = null;
    if (adres) { URL.revokeObjectURL(adres); adres = null; }
    perde.remove();
    document.removeEventListener('keydown', tus);
  };
  const tus = e => { if (e.key === 'Escape') kapat(); };

  const paylasTikla = async () => {
    if (!hazirBuffer || paylasDugme.disabled) return;
    if (durumHata) { durumHata = false; if (!aciliyor) durumGizle(); }
    paylasDugme.disabled = true;
    try {
      await paylas(b, hazirBuffer);
    } catch (e) {
      if (e?.name !== 'AbortError' && !kapandi) { durumHata = true; durumGoster(`Paylaşılamadı (${e?.message || e}).`); }
    } finally {
      paylasDugme.disabled = false;
    }
  };
  const paylasGoster = () => {
    if (!paylas || paylasDugme || kapandi) return;
    paylasDugme = el('button', { type: 'button', class: 'kucuk', onclick: paylasTikla }, 'Paylaş');
    if (ust.insertBefore) ust.insertBefore(paylasDugme, kapatDugme);
    else ust.append(paylasDugme);
  };

  const icerikOku = () => {
    if (!okuma) {
      okuma = (async () => {
        const buffer = await oku(b);
        if (!buffer || !buffer.byteLength) throw new Error('dosya boş geldi');
        hazirBuffer = buffer;
        if (!kapandi && paylas) paylasGoster();
        return buffer;
      })().catch(e => { okuma = null; throw e; });
    }
    return okuma;
  };

  const indirTikla = async () => {
    if (indirDugme.disabled) return;
    if (durumHata) { durumHata = false; if (!aciliyor) durumGizle(); }
    indirDugme.disabled = true;
    indirDugme.replaceChildren('İndiriliyor…');
    try {
      const buffer = await icerikOku();
      if (kapandi) return;
      await kaydet(b, buffer);
    } catch (e) {
      if (!kapandi) { durumHata = true; durumGoster(`İndirilemedi (${e?.message || e}).`); }
    } finally {
      indirDugme.disabled = false;
      indirDugme.replaceChildren('İndir');
    }
  };

  const indirDugme = kaydet
    ? el('button', { type: 'button', class: 'kucuk', onclick: indirTikla }, 'İndir')
    : el('button', { type: 'button', class: 'kucuk', onclick: () => indir?.(b.id) }, drive ? "Drive'da aç" : 'İndir');
  const kapatDugme = el('button', { type: 'button', class: 'kucuk', 'aria-label': 'Kapat', onclick: kapat }, 'Kapat');
  const ust = el('div', { class: 'belge-ust' },
    el('b', { class: 'belge-ad' }, b?.ad || 'Belge'),
    kaydet && drive ? el('a', { class: 'dugme kucuk', href: drive, target: '_blank', rel: 'noopener noreferrer' }, "Drive'da aç") : null,
    indirDugme,
    kapatDugme);
  const perde = el('div', { class: 'belge-perde', onclick: e => { if (e.target === perde) kapat(); } },
    el('div', { class: 'belge-pencere', role: 'dialog', 'aria-modal': 'true', 'aria-label': b?.ad || 'Belge' }, ust, govde));
  document.addEventListener('keydown', tus);
  kap.append(perde);

  const hata = mesaj => {
    if (!durumHata) durumGizle();
    icerik.replaceChildren(el('div', { class: 'belge-hata' }, el('p', {}, mesaj),
      drive ? el('a', { class: 'dugme ana', href: drive, target: '_blank', rel: 'noopener noreferrer' }, tur === 'pdf' ? "PDF'i Drive'da aç" : "Drive'da aç") : null));
  };
  if (!tur) {
    hata(kaydet ? 'Bu dosya türü sayfada gösterilemiyor; İndir düğmesiyle indirip açın.' : 'Bu dosya türü sayfada gösterilemiyor; indirip açın.');
    return { perde, kapat };
  }
  (async () => {
    try {
      const buffer = await icerikOku();
      if (kapandi) return;
      if (tur === 'resim') {
        adres = URL.createObjectURL(new Blob([buffer], { type: resimTipi(b?.ad, b?.tur) }));
        icerik.append(el('img', { class: 'belge-resim', alt: b?.ad || 'Belge', src: adres }));
        aciliyor = false;
        if (!durumHata) durumGizle();
        return;
      }
      if (tur === 'video' || tur === 'ses') {
        adres = URL.createObjectURL(new Blob([buffer], { type: medyaTipi(b, tur) }));
        oynatici = el(tur === 'video' ? 'video' : 'audio',
          tur === 'video'
            ? { class: 'belge-video', controls: true, playsinline: true, src: adres }
            : { class: 'belge-ses', controls: true, src: adres });
        oynatici.addEventListener('error', () => {
          if (!kapandi) hata('Tarayıcı bu biçimi oynatamıyor; indirip açın.');
        });
        icerik.append(oynatici);
        aciliyor = false;
        if (!durumHata) durumGizle();
        return;
      }
      const sonuc = await ciz(buffer, icerik, { genislik });
      if (kapandi) return;
      aciliyor = false;
      if (!durumHata) durumGizle();
      if (sonuc && sonuc.toplam > sonuc.sayfa) icerik.append(el('p', { class: 'soluk' }, `İlk ${sonuc.sayfa} sayfa gösteriliyor (toplam ${sonuc.toplam}).`));
    } catch (e) {
      aciliyor = false;
      if (!kapandi) hata(`Belge gösterilemedi (${e?.message || e}).`);
    }
  })();
  return { perde, kapat };
}
