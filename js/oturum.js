/* Oturumun bu cihazda ne kadar açık kalacağı. Ayar ve son hareket bu tarayıcıda durur; hesapla eşitlenmez. */
export const SURELER = [[30, '30 dakika'], [120, '2 saat'], [480, '8 saat'], [1440, '1 gün'], [10080, '7 gün']];
const AYAR = 'muhasebe_oturum', HAREKET = 'muhasebe_son_hareket', VARSAYILAN = { dk: 480, kalici: false };

/* yerel: localStorage, sekme: sessionStorage. kalici kapalıysa anahtar yalnız sekmede durur, sekme kapanınca silinir. */
export function oturumYonet({ yerel, sekme, simdi = Date.now }) {
  const al = (d, k) => { try { return d.getItem(k); } catch { return null; } };
  const koy = (d, k, v) => { try { d.setItem(k, v); return true; } catch { return false; } };
  const sil = (d, k) => { try { d.removeItem(k); } catch { /* depolama kapalı */ } };
  let sonYazim = 0, bellek = 0;
  const ayar = () => {
    let a; try { a = JSON.parse(al(yerel, AYAR)); } catch { a = null; }
    return { dk: SURELER.some(([d]) => d === a?.dk) ? a.dk : VARSAYILAN.dk, kalici: a?.kalici === true };
  };
  const depo = {
    getItem: k => al(sekme, k) ?? al(yerel, k),
    setItem: (k, v) => {
      if (ayar().kalici && koy(yerel, k, v)) sil(sekme, k);
      else { koy(sekme, k, v); sil(yerel, k); }
    },
    removeItem: k => { sil(sekme, k); sil(yerel, k); },
  };
  /* Anahtarlar yeni yerine taşınır; açık oturum ayar değişince kapanmaz */
  const ayarYaz = (yeni, anahtar) => {
    koy(yerel, AYAR, JSON.stringify({ ...ayar(), ...yeni }));
    const v = anahtar && depo.getItem(anahtar); if (v) depo.setItem(anahtar, v);
  };
  /* Bütün sekmeler aynı saati paylaşır: birinde çalışılırken öbürü oturumu kapatmaz */
  const hareket = (hemen = false) => { bellek = simdi(); if (hemen || bellek - sonYazim > 15000) { sonYazim = bellek; koy(yerel, HAREKET, String(bellek)); } };
  const sureDoldu = () => { const son = Math.max(bellek, Number(al(yerel, HAREKET)) || 0); return son > 0 && simdi() - son > ayar().dk * 60000; };
  return { depo, ayar, ayarYaz, hareket, sureDoldu };
}

/* Tarayıcının kendini tanıttığı yazıdan okunur ad: "Chrome · Mac" */
export function cihazAdi(ua) {
  const s = String(ua || ''), bul = l => l.find(([d]) => d.test(s))?.[1];
  const cihaz = bul([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Macintosh|Mac OS X/, 'Mac'], [/CrOS/, 'Chromebook'], [/Linux/, 'Linux']]);
  const tarayici = bul([[/Electron|Claude\//, 'Claude uygulaması'], [/Edg(A|iOS)?\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]);
  return [tarayici, cihaz].filter(Boolean).join(' · ') || 'Bilinmeyen cihaz';
}
