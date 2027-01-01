/* Ön muhasebe masası: bütün carilerin tek tabloda özeti, tutmayan yerlerin listesi, şantiye özetleri.
   Saf fonksiyonlar: ağ, DOM, saat okuması yoktur. Yeni veritabanı alanı yoktur; her şey cari_hareketleri'nden hesaplanır.
   Toplamlar js/cari.js ile aynı kurala uyar (peşin alım hem işe hem ödemeye yazılır), bu yüzden cari kartıyla kuruşu kuruşuna aynı çıkar. */
import { ARTIRAN, AZALTAN, FAIZ_CARI, FAIZ_CARI_ADI } from './cari.js';
import { odemeSinifi } from './defter.js';

const kurus = v => Math.round(Number(v || 0) * 100);
export const sade = s => String(s ?? '').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();

/* Kalan 50 TL'nin altındaysa hesap kapanmış sayılır: kuruş ve yuvarlama farkı için "borcumuz var" denmez. Tutar yine aynen gösterilir. */
export const KAPALI_SINIR = 50_00;
export const DURUMLAR = {
  borclu: ['Borçluyuz', 's_', 'Yapılan iş, ödenenden fazla'],
  fazla: ['Fazla ödenmiş', 'k', 'Ödenen, yazılan işten fazla'],
  isYok: ['İşi yazılmamış', 'k', 'Ödeme var ama karşılığında iş, fatura veya yevmiye yok'],
  kapali: ['Kapandı', 'y', 'İş ve ödeme birbirini tutuyor'],
  gider: ['Gider', '', 'Yalnız peşin alım veya asgari ücret; borç hesabı tutulmaz'],
};

/* ---------- Cariler tablosu ---------- */
/* birlestir: şantiyeler ayrılmaz, her cari tek satır olur. Tutarlar kuruştur. */
export function cariTablosu({ hareketler = [], cariler = [], santiyeler = [] }, { birlestir = false, santiyeId = '' } = {}) {
  const C = new Map(cariler.map(c => [c.id, c])), S = new Map(santiyeler.map(s => [s.id, s.ad])), m = new Map();
  for (const h of hareketler) {
    if (!h.cari_id || (santiyeId && h.santiye_id !== santiyeId)) continue;
    const a = birlestir ? h.cari_id : `${h.santiye_id}|${h.cari_id}`, c = C.get(h.cari_id);
    if (!m.has(a)) m.set(a, { anahtar: a, cariId: h.cari_id, santiyeId: birlestir ? null : h.santiye_id, ad: h.cari_id === FAIZ_CARI ? FAIZ_CARI_ADI : c?.ad || '—', tur: c?.tur || null, santiyeler: new Set(),
      brans: c?.brans || null, isTutar: 0, odenen: 0, kalan: 0, pesin: 0, faturali: 0, resmiOdeme: 0, resmi: 0, gayri: 0, slip: 0, asgari: 0, belirsiz: 0, belirsizAdet: 0, sekilsizAdet: 0, adet: 0, son: null });
    const r = m.get(a), k = kurus(h.tutar), artar = ARTIRAN.has(h.tur), azalir = AZALTAN.has(h.tur);
    r.adet++; r.santiyeler.add(S.get(h.santiye_id) || '—');
    if (h.tarih && (!r.son || h.tarih > r.son)) r.son = h.tarih;
    if (artar) r.isTutar += k;
    if (azalir) r.odenen += k;
    if (artar && azalir) r.pesin += k;
    if (h.tur === 'borc' && h.fatura_turu === 'resmi') r.faturali += k;
    if (azalir) {
      const s = odemeSinifi(h); r[{ gayri_resmi: 'gayri' }[s] || s] += k;
      if (s === 'belirsiz') r.belirsizAdet++;
      if (h.tur === 'odeme' && s === 'resmi') r.resmiOdeme += k;
      if (!h.odeme_turu && s !== 'asgari') r.sekilsizAdet++;
    }
  }
  return [...m.values()].map(r => { r.kalan = r.isTutar - r.odenen; r.santiye = [...r.santiyeler].sort((a, b) => a.localeCompare(b, 'tr')).join(', '); r.durum = durumu(r); return r; });
}
export function durumu(r) {
  const is = r.isTutar - r.pesin, odeme = r.odenen - r.pesin;
  if (!is && odeme === r.asgari) return 'gider';   // yalnız asgari ücretle çalışanın maaşı bordrodadır, ayrıca iş yazılmaz
  if (!is && odeme > KAPALI_SINIR) return 'isYok';
  if (Math.abs(r.kalan) < KAPALI_SINIR) return 'kapali';
  return r.kalan > 0 ? 'borclu' : 'fazla';
}
export const SIRALAMALAR = { ad: 'Cari', brans: 'İşi', santiye: 'Şantiye', isTutar: 'Yapılan iş / mal', odenen: 'Ödenen', kalan: 'Kalan', resmi: 'Resmi', gayri: 'Gayri resmi', son: 'Son hareket', durum: 'Durum' };
export function suzSirala(l, { ara = '', durum = '', sira = ['kalan', -1] } = {}) {
  const p = sade(ara).split(' ').filter(Boolean), [alan, yon] = sira;
  return l.filter(r => (!durum || r.durum === durum) && p.every(x => sade(`${r.ad} ${r.brans || ''} ${r.santiye}`).includes(x)))
    .sort((a, b) => { const x = a[alan] ?? '', y = b[alan] ?? ''; return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'tr')) * yon || a.ad.localeCompare(b.ad, 'tr'); });
}
/* Borç ile fazla ödeme birbirini götürmez: birine borçluyken başkasına fazla ödemek iki ayrı iştir. */
export function toplamlar(l) {
  const t = { adet: l.length, is: 0, odenen: 0, kalan: 0, borcumuz: 0, fazla: 0, resmi: 0, gayri: 0, belirsiz: 0 };
  for (const r of l) { t.is += r.isTutar; t.odenen += r.odenen; t.kalan += r.kalan; if (r.kalan > 0) t.borcumuz += r.kalan; else if (r.durum !== 'gider') t.fazla -= r.kalan; t.resmi += r.resmi + r.asgari; t.gayri += r.gayri; t.belirsiz += r.belirsiz + r.slip; }
  return t;
}

/* ---------- Kontrol: neyin tutmadığı ve ne yapılacağı ---------- */
export const KONTROLLER = {
  isYok: ['Ödeme var, işi yazılmamış', 'Anlaşma bedelini, hakedişini veya faturasını cariye girin. Girilmeden ne kadar borcumuz kaldığı bilinemez.'],
  fazla: ['Yazılan işten fazla ödenmiş', 'Eksik fatura mı var, anlaşma mı arttı, yoksa para geri mi alınacak? Hangisiyse kaydını girin.'],
  fatura: ['Resmi ödemenin faturası eksik', 'Firmadan fatura isteyin. Faturasız resmi ödeme gider yazılamaz.'],
  cift: ['Aynı ödeme iki kez yazılmış olabilir', 'İki dekont varsa dokunmayın, tek dekont varsa birini silin.'],
  ikiSantiye: ['Aynı ödeme iki şantiyede de yazılı', 'Yarı yarıya bölündüyse dokunmayın, tek ödemeyse birini silin.'],
  faturaNo: ['Aynı fatura numarası birden çok kez', 'Faturanın aslına bakın: numara yanlış yazılmış veya fatura iki kez girilmiş olabilir.'],
  metraj: ['Aynı metraj iki kez yazılmış', 'Aynı iş ve aynı miktar iki satırda. İki ayrı blok mu, yoksa aynı işin iki fiyatı mı? Aynı işse birini silin.'],
  bilgi: ['Resmi mi, gayri resmi mi belli değil', 'Hareketler tablosunda "Eksikler" görünümünden topluca doldurun.'],
};
const ONEM = { isYok: 1, fazla: 1, cift: 1, metraj: 1, fatura: 2, ikiSantiye: 2, faturaNo: 2, bilgi: 3 };
const CIFT_SINIR = 1000_00, FATURA_SINIR = 1000_00;
/* Yuvarlak tutarlar (5.000, 10.000) aynı gün başka başka kişilere de gider. İki satır ancak aynı kişiyi gösteriyorsa ya da ikisi de ortak giderse aynı ödeme olabilir. */
const kisiler = (h, ad) => [ad, h.alan].map(x => sade(x).replace(/\(.*?\)/g, '').trim()).filter(x => x.length > 3);
const ayniKisi = (a, b, ad) => { const x = kisiler(a, ad(a)), y = kisiler(b, ad(b)); return (/gider/.test(x[0]) && /gider/.test(y[0])) || x.some(p => y.includes(p)); };
/* Açıklaması farklı iki satır (iki parsel, iki dekont no) aynı gün aynı tutarda olsa da ayrı ödemedir */
const ayniYazi = (a, b) => { const x = sade(a.aciklama), y = sade(b.aciklama); return !x || !y || x === y; };
const faturaNo = h => (h.tur === 'borc' ? (h.belge_no || /\bFatura\s+([A-Z0-9]{6,20})\b/.exec(h.aciklama || '')?.[1] || null) : null);

/* Metrajın adı ve miktarı (fiyat dışarıda): hakedişten gelen satırda açıklamada, elle girilende sütunlardadır */
const metrajAdi = h => (h.tur !== 'borc' || !['Hakediş', 'Metraj'].includes(h.kategori) ? null : h.miktar != null && h.kalem ? sade(`${h.kalem} ${Number(h.miktar)} ${h.birim || ''}`) : sade(/^Hakediş: (.+?) × /.exec(h.aciklama || '')?.[1] || '') || null);

export function kontroller({ hareketler = [], cariler = [], santiyeler = [] }, { santiyeId = '' } = {}) {
  const veri = { hareketler, cariler, santiyeler }, l = cariTablosu(veri, { santiyeId }), cAd = new Map(cariler.map(c => [c.id, c.ad])), sAd = new Map(santiyeler.map(s => [s.id, s.ad]));
  const out = [], ekle = (tur, r, tutar, metin) => out.push({ tur, onem: ONEM[tur], cariId: r.cariId, santiyeId: r.santiyeId, ad: r.ad, santiye: r.santiye, tutar, metin });
  const yaz = k => (k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL', gun = t => t.split('-').reverse().join('.');
  /* Aynı cariye bir şantiyede fazla, öbüründe eksik ödenmişse gerçek durum toplamdır */
  const butun = new Map(cariTablosu(veri, { birlestir: true }).map(r => [r.cariId, r]));
  for (const r of l) {
    const odeme = r.odenen - r.pesin, faturasiz = ['isYok', 'gider'].includes(r.durum) || r.tur === 'personel' ? 0 : r.resmiOdeme - r.faturali, b = butun.get(r.cariId), dengeli = b.santiyeler.size > 1 && b.kalan > -KAPALI_SINIR;
    if (r.durum === 'isYok') ekle('isYok', r, odeme, `${yaz(odeme)} ödenmiş; iş, fatura veya yevmiye yazılmamış${dengeli ? '. Öbür şantiyedeki kaydıyla birlikte hesabı tutuyor' : ''}.`);
    else if (r.durum === 'fazla' && Math.abs(faturasiz + r.kalan) > FATURA_SINIR) ekle('fazla', r, -r.kalan, `Yazılan iş ${yaz(r.isTutar)}, ödenen ${yaz(r.odenen)}${dengeli ? '. Öbür şantiyedeki kaydıyla birlikte hesabı tutuyor' : ''}.`);
    if (faturasiz > FATURA_SINIR) ekle('fatura', r, faturasiz, `Resmi ödeme ${yaz(r.resmiOdeme)}, gelen fatura ${yaz(r.faturali)}.`);   // fazla ödeme yalnız eksik faturadan geliyorsa üstteki satır yazılmaz
    if (r.belirsizAdet) ekle('bilgi', r, r.belirsiz, `${r.belirsizAdet} ödemede resmi / gayri resmi boş.`);
  }
  const ayni = new Map(), no = new Map(), met = new Map(), secilen = hareketler.filter(h => h.cari_id && h.cari_id !== FAIZ_CARI);
  for (const h of secilen) {
    const n = faturaNo(h); if (n) { const a = `${h.cari_id}|${n}`; if (!no.has(a)) no.set(a, []); no.get(a).push(h); }
    const mt = metrajAdi(h); if (mt) { const a = `${h.santiye_id}|${h.cari_id}|${mt}`; if (!met.has(a)) met.set(a, []); met.get(a).push(h); }
    if (!AZALTAN.has(h.tur) || h.tur === 'satis' || kurus(h.tutar) < CIFT_SINIR || String(h.kaynak || '').startsWith('bordro:')) continue;
    const a = `${h.tarih}|${kurus(h.tutar)}`; if (!ayni.has(a)) ayni.set(a, []); ayni.get(a).push(h);
  }
  const satir = h => ({ cariId: h.cari_id, santiyeId: h.santiye_id, ad: cAd.get(h.cari_id) || '—', santiye: sAd.get(h.santiye_id) || '—' });
  const ilgili = g => !santiyeId || g.some(h => h.santiye_id === santiyeId);
  for (const g of ayni.values()) {
    if (g.length < 2 || !ilgili(g)) continue;
    const grup = new Map(); for (const h of g) { const a = `${h.santiye_id}|${h.cari_id}`; if (!grup.has(a)) grup.set(a, []); grup.get(a).push(h); }
    for (const x of [...grup.values()].map(y => y.filter((a, i) => y.some((b, j) => i !== j && ayniYazi(a, b))))) if (x.length > 1) ekle('cift', satir(x[0]), kurus(x[0].tutar) * (x.length - 1), `${gun(x[0].tarih)} tarihinde ${x.length} kez ${yaz(kurus(x[0].tutar))}.`);
    const ad = h => cAd.get(h.cari_id), sant = [...new Map(g.filter(a => g.some(b => a.santiye_id !== b.santiye_id && ayniKisi(a, b, ad))).map(h => [h.santiye_id, h])).values()];
    if (sant.length > 1) ekle('ikiSantiye', satir(sant[0]), kurus(g[0].tutar), `${gun(g[0].tarih)}, ${yaz(kurus(g[0].tutar))}: ${sant.map(h => `${sAd.get(h.santiye_id) || '—'} (${cAd.get(h.cari_id) || '—'}${h.alan ? `, ${h.alan}` : ''})`).join(' ve ')}.`);
  }
  for (const [a, g] of no) if (g.length > 1 && ilgili(g) && new Set(g.map(h => h.santiye_id)).size < g.length) ekle('faturaNo', satir(g[0]), g.slice(1).reduce((t, h) => t + kurus(h.tutar), 0), `${a.split('|')[1]}: ${g.map(h => `${gun(h.tarih)} ${yaz(kurus(h.tutar))}`).join(' ve ')}.`);
  const metGrup = new Map();   // aynı carinin bütün tekrar eden metrajları tek satırda toplanır; tutar, ucuz olanların toplamıdır
  for (const [a, g] of met) if (g.length > 1 && ilgili(g)) { const k = a.split('|').slice(0, 2).join('|'); if (!metGrup.has(k)) metGrup.set(k, { h: g[0], k: 0, ad: [] }); const m = metGrup.get(k), t = g.map(h => kurus(h.tutar)).sort((x, y) => x - y); m.k += t.slice(0, -1).reduce((x, y) => x + y, 0); m.ad.push(a.split('|')[2]); }
  for (const m of metGrup.values()) ekle('metraj', satir(m.h), m.k, `${m.ad.length} işte aynı miktar iki kez: ${m.ad.join(', ')}.`);
  return out.sort((a, b) => a.onem - b.onem || b.tutar - a.tutar);
}

/* ---------- Şantiye özeti ---------- */
export function santiyeOzeti({ hareketler = [], cariler = [], santiyeler = [], vergi = [] }) {
  const C = new Map(cariler.map(c => [c.id, c]));
  return santiyeler.map(s => {
    const h = hareketler.filter(x => x.santiye_id === s.id), l = cariTablosu({ hareketler: h, cariler, santiyeler }), kalem = new Map(), kim = new Map();
    for (const x of h) {
      const k = kurus(x.tutar), c = C.get(x.cari_id), ad = x.cari_id === FAIZ_CARI ? 'Banka gideri' : c?.gider_kalemi || (x.tur === 'pesin' && x.kategori) || c?.brans || x.kategori || 'Diğer';
      if (!kalem.has(ad)) kalem.set(ad, { ad, is: 0, odenen: 0 });
      if (ARTIRAN.has(x.tur) && x.tur !== 'tahsilat') kalem.get(ad).is += k;
      if (AZALTAN.has(x.tur) && x.tur !== 'satis') { kalem.get(ad).odenen += k; const o = x.odeyen || 'Germba'; kim.set(o, (kim.get(o) || 0) + k); }
    }
    const v = vergi.filter(x => x.santiye_id === s.id && x.odendi).reduce((t, x) => t + kurus(x.ana_tutar) + kurus(x.gecikme) + kurus(x.komisyon), 0);
    return { id: s.id, ad: s.ad, adet: h.length, ...toplamlar(l), cariSayisi: l.length, vergi: v, kalemler: [...kalem.values()].sort((a, b) => Math.max(b.is, b.odenen) - Math.max(a.is, a.odenen)), odeyenler: [...kim].map(([ad, tutar]) => ({ ad, tutar })).sort((a, b) => b.tutar - a.tutar) };
  }).filter(x => x.adet || x.vergi).sort((a, b) => b.odenen - a.odenen);
}

/* ---------- Açık sorular (paketle gelir, ayarlarda durur) ---------- */
export const SORU_AYARI = 'on_muhasebe_sorular';
export const soruKimlik = s => sade(`${s.santiye || ''}|${s.cari || ''}|${s.metin}`).slice(0, 200);
/* Yeni sorular eskilere eklenir; cevaplanmış bir soru paket yeniden yüklenince geri açılmaz */
export function soruBirlestir(eski = [], yeni = []) {
  const m = new Map((Array.isArray(eski) ? eski : []).map(s => [soruKimlik(s), s]));
  for (const s of yeni) if (!m.has(soruKimlik(s))) m.set(soruKimlik(s), { santiye: s.santiye || null, cari: s.cari || null, metin: s.metin, tutar: s.tutar ?? null, cevap: null });
  return [...m.values()];
}
