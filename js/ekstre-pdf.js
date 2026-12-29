/* Kart ekstresi sayfasında bankanın orijinal PDF veya görselini sayfa içinde gösterir. */
import { el } from './dom.js';
import { driveAdresi } from './drive-yedek.js';

export function ekstreBelgesi(belgeler, hesapId, donem, adres = driveAdresi) {
  if (!Array.isArray(belgeler) || hesapId == null || donem == null) return null;
  const adaylar = belgeler.filter(
    b => b && b.belge_turu === 'ekstre' && b.hesap_id === hesapId && b.donem === donem
  );
  if (!adaylar.length) return null;
  adaylar.sort((a, b) => {
    const ad = adres(a) ? 1 : 0;
    const bd = adres(b) ? 1 : 0;
    if (ad !== bd) return ad - bd;
    const ao = a.olusturma ?? '';
    const bo = b.olusturma ?? '';
    return ao === bo ? 0 : bo > ao ? 1 : -1;
  });
  return adaylar[0];
}

export function driveOnizleme(b, adres = driveAdresi) {
  const u = b ? adres(b) : null;
  return u ? u.replace(/\/view$/, '/preview') : null;
}

function resimTipi(ad) {
  const m = /\.(jpe?g|png)$/i.exec(ad || '');
  if (!m) return null;
  return m[1].toLowerCase() === 'png' ? 'image/png' : 'image/jpeg';
}

/* Drive önizlemesi başka sitenin içinde (iframe) ancak tarayıcı Google çerezini oraya da gönderirse açılır.
   iPhone ve iPad'deki bütün tarayıcılar (hepsi WebKit), Mac'te Safari ve Firefox bu çerezi engeller ya da ayırır;
   önizleme "Google Hesabınıza erişilemiyor" der. Bu tarayıcılarda çerçeve hiç açılmaz, Drive kendi sekmesinde açılır. */
export function driveGomulebilir(ua = globalThis.navigator?.userAgent || '', dokunma = globalThis.navigator?.maxTouchPoints || 0) {
  if (!ua) return false;
  if (/iPhone|iPad|iPod/.test(ua)) return false;
  if (/Macintosh/.test(ua) && dokunma > 1) return false;   // iPadOS kendini Mac diye tanıtır
  if (/Firefox\/|FxiOS/.test(ua)) return false;
  if (/Chrome\/|Chromium\/|CriOS|Edg\//.test(ua)) return true;
  return !/Safari\//.test(ua);
}

function driveBaglantisi(adres, yazi) {
  return el('a', { class: 'dugme ana', href: adres, target: '_blank', rel: 'noopener noreferrer' }, yazi);
}

export function orijinal(b, { oku, ciz, ac, genislik, bellekte, driveOkunur = false, gomulebilir = driveGomulebilir() } = {}) {
  const onizleme = driveOnizleme(b);
  const yerelde = typeof bellekte === 'function' && Boolean(bellekte(b));

  if (onizleme && !yerelde && !driveOkunur) {   // betik kuruluysa dosya Drive'dan alınıp aşağıda sayfada çizilir
    const adres = driveAdresi(b);
    if (!gomulebilir) {
      return el('section', { class: 'ekstre-pdf' },
        el('div', { class: 'ekstre-pdf-not ekstre-pdf-drive' },
          el('p', {}, "Bu ekstrenin PDF'i Google Drive'ınızda duruyor. Bu tarayıcı Drive'ı sayfanın içinde göstermiyor; PDF Drive'da açılır."),
          driveBaglantisi(adres, "PDF'i Drive'da aç")
        )
      );
    }
    return el('section', { class: 'ekstre-pdf' },
      el('div', { class: 'ekstre-pdf-not' },
        el('p', {}, "Dosya Google Drive'ınızda duruyor. Aşağıda görünmüyorsa Drive'da açın."),
        driveBaglantisi(adres, "Drive'da aç")
      ),
      el('iframe', {
        class: 'ekstre-pdf-cerceve',
        src: onizleme,
        title: 'Orijinal ekstre',
        referrerpolicy: 'no-referrer',
        loading: 'lazy',
      })
    );
  }

  const durum = el('p', { class: 'ekstre-pdf-durum' }, 'Orijinal PDF açılıyor…');
  const kap = el('div', { class: 'ekstre-pdf-kap' });
  const bolum = el('section', { class: 'ekstre-pdf' }, durum, kap);

  queueMicrotask(async () => {
    try {
      const buffer = await oku(b);
      if (!buffer) throw new Error('Dosya okunamadı');
      const tip = resimTipi(b?.ad);
      if (tip) {
        const url = URL.createObjectURL(new Blob([buffer], { type: tip }));
        await new Promise((tamam, ret) => {
          const img = el('img', {
            class: 'ekstre-pdf-resim',
            alt: b?.ad || 'Orijinal ekstre',
            onload: () => { URL.revokeObjectURL(url); tamam(); },
            onerror: () => { URL.revokeObjectURL(url); ret(new Error('Görsel yüklenemedi')); },
            src: url,
          });
          kap.append(img);
        });
        durum.remove();
      } else {
        const sonuc = await ciz(buffer, kap, { genislik });
        durum.remove();
        if (sonuc && sonuc.toplam > sonuc.sayfa) {
          bolum.append(
            el('p', { class: 'ekstre-pdf-not' }, `İlk ${sonuc.sayfa} sayfa gösteriliyor (toplam ${sonuc.toplam}).`)
          );
        }
      }
    } catch (hata) {
      kap.replaceChildren();
      durum.remove();
      const neden = hata?.message || String(hata || 'bilinmeyen hata');
      bolum.append(
        el('div', { class: 'ekstre-pdf-hata' },
          el('p', {}, `Orijinal ekstre gösterilemedi (${neden}).`),
          el('button', { type: 'button', onclick: () => ac?.(b?.id) }, 'Dosyayı indir')
        )
      );
    }
  });

  return bolum;
}
