/* Pencereli görünümün bağı: masaüstü ile pencerelerin içindeki sayfalar aynı veriyi kullanır. */

/* Bu sayfa bir pencerenin içindeyse masaüstüne giden kısa yol; değilse null */
export function kabukBul(w) {
  try {
    const no = Number(w.frameElement?.getAttribute('data-pencere')), k = no && w.parent.__kabuk;
    if (!k) return null;
    return { no, ortak: k.ortak, sirket: k.sirket, yil: k.yil, bellek: k.bellek, ac: k.ac, belge: k.belge, cikildi: k.cikildi,
      bilgi: () => k.bilgi(no), adla: (...a) => k.adla(no, ...a), odakla: () => k.odakla(no), kapat: () => k.kapat(no) };
  } catch { return null; }   // başka siteden çerçevelenmiş
}

/* Son okunan veri. Okuma başlarken bilet alınır: geç biten eski okuma, sonra başlayan yeni okumanın üstüne yazmaz.
   Herkese kopya verilir; bir pencerenin değiştirdiği dizi öbürünü etkilemez. */
export function ortakVeri(kopya = structuredClone) {
  let veri = null, sira = 0, son = 0, haber = null;
  return {
    basla: () => ++sira,
    koy(v, bilet, kimden) {
      if (bilet < son) return kopya(veri);
      son = bilet; veri = kopya(v); haber?.(kimden);
      return v;
    },
    al: () => kopya(veri),
    dinle(f) { haber = f; },
  };
}

/* Yükleme gibi süren işler sayfadan çıkışı "beforeunload" ile durdurur; aynı soru pencere kapanırken de sorulur */
export function mesgulMu(w) {
  const e = new w.Event('beforeunload', { cancelable: true });
  w.dispatchEvent(e);
  return e.defaultPrevented;
}

/* Başlık: şantiyedeyse adıyla, menüdeki sayfaysa menüdeki adıyla, değilse sayfa başlığıyla */
export function sayfaAdi({ sayfa, h1, menu, santiye }) {
  const ad = k => menu.flatMap(([, l]) => l).find(([x]) => x === k)?.[1];
  const ic = santiye ? (sayfa[2] && sayfa[2] !== 'ozet' ? ad(sayfa[2]) : null) : ad(sayfa[0]) || (h1 || '').trim() || 'Sayfa';
  return [santiye, ic].filter(Boolean).join(' · ').slice(0, 80);
}
