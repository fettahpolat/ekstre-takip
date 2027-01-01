/* Açılış ekranı: logo, altında yüzde. Yüzde gerçek yüklemeyi sayar: inen site dosyaları ve veritabanından dönen cevaplar.
   Toplam, o açılış türünün bu cihazdaki son sayısından bilinir; iş bitmeden 100 yazılmaz. Modül değildir: ui.js inerken de çalışmalı. */
(function () {
  'use strict';
  var ANAHTAR = 'acilis-sayi', VARSAYILAN = { giris: 85, hepsi: 140, veri: 56 }, BEKLEME = 20000;
  var kap = document.getElementById('acilis'), tur = null, yapilan = 0, yuzde = 0, sayac = null, izleyici = null;

  function oran(n, toplam, onceki) { return Math.max(onceki, Math.min(99, Math.floor((n / Math.max(1, toplam)) * 100))); }
  function sayilar() { try { return JSON.parse(localStorage.getItem(ANAHTAR)) || {}; } catch (_) { return {}; } }
  function toplam() { var n = Number(sayilar()[tur]); return n > 0 ? n : VARSAYILAN[tur]; }
  function yaz(n) {
    yuzde = n;
    kap.style.setProperty('--dolu', n + '%');
    kap.setAttribute('aria-valuenow', String(n));
    kap.querySelector('.acilis-yuzde').textContent = '%' + n;
  }
  function kur() {   // uzun süre hiçbir şey inmezse kullanıcı boş ekrana bakmasın
    clearTimeout(sayac);
    sayac = setTimeout(function () { kap.querySelector('.acilis-yavas').hidden = false; }, BEKLEME);
  }
  function ilerle(adet) {
    if (!tur || !adet) return;
    yapilan += adet; yaz(oran(yapilan, toplam(), yuzde));
    kap.querySelector('.acilis-yavas').hidden = true; kur();
  }
  function basla(yeniTur) {
    if (!kap || tur) return;
    tur = yeniTur; yapilan = 0; yaz(0);
    kap.hidden = false; kap.classList.remove('acilis-bitti'); kap.querySelector('.acilis-yavas').hidden = true; kur();
    if (!window.PerformanceObserver) return;
    izleyici = new PerformanceObserver(function (l) { ilerle(l.getEntries().length); });
    try { izleyici.observe({ type: 'resource', buffered: tur !== 'veri' }); } catch (_) { /* eski tarayıcı: yüzde bitişte dolar */ }
  }
  function bitir(olan) {   // olan: gerçekleşen açılış türü, sayı ona yazılır (kayıtlı dönem varken giriş ekranı gelebilir); hata olduysa boş
    if (!tur) return;
    if (izleyici) { ilerle(izleyici.takeRecords().length); izleyici.disconnect(); izleyici = null; }
    clearTimeout(sayac);
    if (olan && yapilan) try { var s = sayilar(); s[olan] = yapilan; localStorage.setItem(ANAHTAR, JSON.stringify(s)); } catch (_) { /* depolama kapalı */ }
    tur = null; yaz(100);
    setTimeout(function () { if (!tur) kap.classList.add('acilis-bitti'); }, 200);
    setTimeout(function () { if (!tur) kap.hidden = true; }, 500);
  }
  window.Acilis = { basla: basla, bitir: bitir, oran: oran };

  if (!kap) return;
  kap.querySelector('button').addEventListener('click', function () { location.reload(); });
  if (window.parent !== window) { kap.hidden = true; return; }   // pencereli görünümde her pencere ayrı açılış göstermesin
  var acik = null; try { acik = sessionStorage.getItem('muhasebe_donem'); } catch (_) { /* depolama kapalı */ }
  basla(acik ? 'hepsi' : 'giris');   // dönem seçiliyse veriler de aynı açılışta gelir
})();
