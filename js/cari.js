/* Şantiye carileri: kümülatif hesap. Saf fonksiyonlar; tutarlar kuruş (tam sayı) üzerinden toplanır, kuruş kaybı olmaz.
   borc  = yapılan iş / alınan mal (Germba'nın cariye borcu artar)
   odeme = cariye yapılan ödeme (borç azalır)
   pesin = peşin alım: iş/mal ve ödeme aynı anda (kalan değişmez, maliyette görünür) */
const kurus = v => Math.round(Number(v) * 100);
const tl = k => k / 100;

export const TURLER = { borc: 'İş / mal (borç)', odeme: 'Ödeme', pesin: 'Peşin alım (iş/mal + ödeme)', satis: 'Satış faturası (cari bize borçlanır)', tahsilat: 'Tahsilat (cariden gelen ödeme)' };
// Kalan = bizim cariye borcumuz. Artıranlar: iş/mal, tahsilat; azaltanlar: ödeme, satış faturası. Peşin alım ikisine de yazılır (kalan değişmez).
export const ARTIRAN = new Set(['borc', 'pesin', 'tahsilat']), AZALTAN = new Set(['odeme', 'pesin', 'satis']);
export const KART_TURLERI = { odeme: 'Ödeme (borçtan düşer)', pesin: 'Peşin alım' };
export const FAIZ_CARI = 'faiz';   // her şantiyede görünen sanal cari
export const FAIZ_CARI_ADI = 'Faiz ve banka giderleri';

export const suz = (hareketler, { santiyeId, cariId } = {}) =>
  hareketler.filter(h => (!santiyeId || h.santiye_id === santiyeId) && (!cariId || h.cari_id === cariId));

const borcuVar = h => ARTIRAN.has(h.tur);
const odemesiVar = h => AZALTAN.has(h.tur);

export function toplam(hareketler) {
  let b = 0, o = 0;
  for (const h of hareketler) { const k = kurus(h.tutar); if (borcuVar(h)) b += k; if (odemesiVar(h)) o += k; }
  return { borc: tl(b), odeme: tl(o), kalan: tl(b - o), adet: hareketler.length };
}

export function grupla(hareketler, anahtar) {
  const m = new Map();
  for (const h of hareketler) { const k = h[anahtar]; if (!m.has(k)) m.set(k, []); m.get(k).push(h); }
  return [...m].map(([id, l]) => ({ id, ...toplam(l) })).sort((a, c) => c.kalan - a.kalan || c.borc - a.borc);
}

export function kumulatif(hareketler) {
  const l = [...hareketler].sort((a, c) => String(a.tarih).localeCompare(String(c.tarih)) || String(a.olusturma || '').localeCompare(String(c.olusturma || '')));
  let bakiye = 0;
  return l.map(h => { if (ARTIRAN.has(h.tur) && !AZALTAN.has(h.tur)) bakiye += kurus(h.tutar); else if (AZALTAN.has(h.tur) && !ARTIRAN.has(h.tur)) bakiye -= kurus(h.tutar); return { ...h, bakiye: tl(bakiye) }; });
}

export function dogrula(h) {
  const e = [];
  if (!h.santiye_id) e.push('Şantiye seçin.');
  if (!h.cari_id && !h.cari_ad) e.push('Cari seçin veya yeni cari adı yazın.');
  if (!h.tarih || !/^\d{4}-\d{2}-\d{2}$/.test(h.tarih)) e.push('Tarih girin.');
  if (!TURLER[h.tur]) e.push('Tür seçin.');
  if (!(Number(h.tutar) > 0)) e.push('Tutar sıfırdan büyük olmalı.');
  return e;
}

/* Tutarı ağırlıklara göre kuruşu kuruşuna böler (en büyük kalan yöntemi): parçaların toplamı tam olarak tutara eşittir */
export function bol(tutarKurus, agirliklar) {
  const top = agirliklar.reduce((a, b) => a + b, 0);
  if (!top) return agirliklar.map(() => 0);
  const ham = agirliklar.map(a => (tutarKurus * a) / top), taban = ham.map(Math.floor);
  let artan = tutarKurus - taban.reduce((a, b) => a + b, 0);
  ham.map((h, i) => [h - taban[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (artan > 0) { taban[i]++; artan--; } });
  return taban;
}
const ayGeri = t => { const [y, m, d] = t.split('-').map(Number); const x = new Date(Date.UTC(y, m - 2, Math.min(d, 28))); return x.toISOString().slice(0, 10); };

/* Kartlardan türetilen cari satırları (kaydedilmez, her açılışta hesaplanır):
   1) şantiye carisine bağlanmış kart harcamaları
   2) her ekstrenin faiz, KKDF, BSMV ve ücretleri: o ekstredeki harcamaların şantiyelere düşen payı kadar, şantiyenin "Faiz ve banka giderleri" carisine.
      Kişisel veya şantiyeye bağlanmamış harcamanın payına düşen kısım şantiyelere yazılmaz. */
export function turet({ islemler = [], ekstreler = [], hesaplar = [], turetilmis }) {
  if (turetilmis) return turetilmis;   // dönem görünümü: devir ve yılın satırları hazır gelir (js/donem.js)
  const kart = id => { const h = hesaplar.find(x => x.id === id); return h ? `${h.banka}${h.son4 ? ' •' + h.son4 : ''}` : 'Kart'; };
  const out = [];
  for (const i of islemler) {
    if (!i.santiye_id || !i.cari_id || !(Number(i.tutar) > 0)) continue;
    out.push({ id: 'k:' + i.id, kaynak: 'kart', kaynak_id: i.id, hesap_id: i.hesap_id, santiye_id: i.santiye_id, cari_id: i.cari_id, tarih: i.tarih, tur: i.cari_tur === 'pesin' ? 'pesin' : 'odeme',
      tutar: Number(i.tutar), aciklama: `Kredi kartı (${kart(i.hesap_id)}): ${i.alici}${i.aciklama ? ' · ' + i.aciklama : ''}` });
  }
  for (const e of ekstreler) {
    const gider = ['gercek_faiz', 'gercek_kkdf', 'gercek_bsmv', 'gercek_ucret'].reduce((a, k) => a + kurus(e[k] || 0), 0);
    if (gider <= 0 || !e.kesim_tarihi) continue;
    const onceki = ekstreler.filter(x => x.hesap_id === e.hesap_id && x.kesim_tarihi && x.kesim_tarihi < e.kesim_tarihi).map(x => x.kesim_tarihi).sort().at(-1) || ayGeri(e.kesim_tarihi);
    const pencere = islemler.filter(i => i.hesap_id === e.hesap_id && i.tarih > onceki && i.tarih <= e.kesim_tarihi && Number(i.tutar) > 0);
    const hepsi = pencere.reduce((a, i) => a + kurus(i.tutar), 0);
    if (!hepsi) continue;
    const pay = new Map();
    for (const i of pencere) if (i.santiye_id) pay.set(i.santiye_id, (pay.get(i.santiye_id) || 0) + kurus(i.tutar));
    if (!pay.size) continue;
    const santiyeler = [...pay.keys()], bagli = [...pay.values()].reduce((a, b) => a + b, 0);
    const dagitilan = Math.round((gider * bagli) / hepsi);   // şantiyelere düşen toplam; kalanı kişisel/bağlanmamış harcamaların payı
    bol(dagitilan, santiyeler.map(s => pay.get(s))).forEach((k, n) => {
      if (k <= 0) return;
      const oran = Math.round((pay.get(santiyeler[n]) / hepsi) * 1000) / 10;
      out.push({ id: `f:${e.id}:${santiyeler[n]}`, kaynak: 'ekstre', kaynak_id: e.id, hesap_id: e.hesap_id, donem: e.donem, santiye_id: santiyeler[n], cari_id: FAIZ_CARI, tarih: e.kesim_tarihi, tur: 'pesin', tutar: tl(k),
        aciklama: `${kart(e.hesap_id)} ${e.donem} ekstresi: faiz, KKDF/BSMV ve ücretlerin %${String(oran).replace('.', ',')}'i (toplam ${tl(gider).toFixed(2).replace('.', ',')} TL)` });
    });
  }
  return out;
}

/* Asistan için hazır bakiye: şantiye ve cari bazında iş/mal, ödenen, kalan. Ad süzgeçleri parça ile, Türkçe harf duyarsız. */
export function cariDurumu({ hareketler = [], cariler = [], santiyeler = [] }, { santiye = '', cari = '' } = {}) {
  const kucuk = s => String(s || '').toLocaleLowerCase('tr').trim(), cAd = new Map([...cariler.map(c => [c.id, c.ad]), [FAIZ_CARI, FAIZ_CARI_ADI]]), sAd = new Map(santiyeler.map(s => [s.id, s.ad]));
  const m = new Map();
  for (const h of hareketler) {
    if (!h.cari_id || !kucuk(sAd.get(h.santiye_id)).includes(kucuk(santiye)) || !kucuk(cAd.get(h.cari_id)).includes(kucuk(cari))) continue;
    const a = JSON.stringify([h.santiye_id || null, h.cari_id]); if (!m.has(a)) m.set(a, []); m.get(a).push(h);
  }
  const tek = l => { const t = toplam(l); return { is_mal: t.borc, odenen: t.odeme, kalan_borc: t.kalan }; };
  const yaz = k => k.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL', arti = (l, y) => tl(l.reduce((t, x) => t + Math.max(0, y * kurus(x.kalan_borc)), 0));   // borcun yönünü model yorumlamasın
  const satirlar = [...m.values()].map(l => ({ santiye: sAd.get(l[0].santiye_id) || 'şantiyesiz', cari: cAd.get(l[0].cari_id) || '?', ...tek(l) })).map(x => ({ ...x, durum: x.kalan_borc > 0 ? `Biz bu cariye ${yaz(x.kalan_borc)} borçluyuz` : x.kalan_borc < 0 ? `Bu cariye ${yaz(-x.kalan_borc)} fazla ödenmiş veya bize borçlu` : 'Hesap kapalı' })).sort((a, b) => b.kalan_borc - a.kalan_borc);
  return { satirlar, toplam_borcumuz: arti(satirlar, 1), toplam_fazla_odenen: arti(satirlar, -1) };
}
