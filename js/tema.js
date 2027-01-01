/* Tema ve düzen tercihi — sayfa çizilmeden önce <head> içinde çalışır */
(function () {
  'use strict';

  var ANAHTAR = 'gorunum';
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var durum = { tema: 'otomatik', duzen: 'standart' };

  function gecerliTema(v) {
    return v === 'otomatik' || v === 'acik' || v === 'koyu';
  }

  function gecerliDuzen(v) {
    return v === 'standart' || v === 'masaustu' || v === 'pencereli';
  }

  function birlestir(temel, kismi) {
    var sonuc = { tema: temel.tema, duzen: temel.duzen };
    if (!kismi || typeof kismi !== 'object') return sonuc;
    if (gecerliTema(kismi.tema)) sonuc.tema = kismi.tema;
    if (gecerliDuzen(kismi.duzen)) sonuc.duzen = kismi.duzen;
    return sonuc;
  }

  function depodanOku() {
    try {
      var ham = window.localStorage.getItem(ANAHTAR);
      if (ham) durum = birlestir(durum, JSON.parse(ham));
    } catch (_) {
      /* Depolama kapalıysa veya bozuksa varsayılanı koru */
    }
  }

  function depoyaYaz() {
    try {
      window.localStorage.setItem(ANAHTAR, JSON.stringify(durum));
    } catch (_) {
      /* Depolama kapalıysa hata verme */
    }
  }

  function uygula() {
    var etkinTema = durum.tema === 'otomatik'
      ? (mq && mq.matches ? 'koyu' : 'acik')
      : durum.tema;
    var kok = document.documentElement;
    kok.setAttribute('data-tema', etkinTema);
    kok.setAttribute('data-duzen', durum.duzen);
  }

  depodanOku();
  uygula();

  /* Sistem teması değiştiğinde otomatik modu güncelle */
  if (mq) {
    var degisti = function () {
      if (durum.tema === 'otomatik') uygula();
    };
    if (mq.addEventListener) mq.addEventListener('change', degisti);
    else if (mq.addListener) mq.addListener(degisti);
  }

  /* Başka sekmede veya pencerede değişen seçim burada da uygulanır */
  window.addEventListener('storage', function (e) {
    if (e.key === ANAHTAR) { depodanOku(); uygula(); }
  });

  window.Gorunum = {
    oku: function () {
      return { tema: durum.tema, duzen: durum.duzen };
    },
    yaz: function (kismi) {
      durum = birlestir(durum, kismi);
      depoyaYaz();
      uygula();
      return { tema: durum.tema, duzen: durum.duzen };
    }
  };
})();
