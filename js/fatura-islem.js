/* Dosyası yüklenmiş faturayı cariye işleme (tek, toplu, şantiyelere bölerek). Satırları js/fatura.js hesaplar; bağlamı (ctx) js/ui.js verir. */
import { el, tl, tr } from './dom.js';
import * as F from './fatura.js';
import { kalemOner } from './firma.js';
import { irsaliyeEsle, miktarFarki } from './irsaliye.js';
import { belgesizIs, isKarsiligi } from './resmi.js';
import { TESELLUM_BIRIM } from './isletme-hesap.js';

const kurus = v => Math.round(Number(v || 0) * 100);

/* Faturanın carisi: seçili cari → vergi numarası → ad; yoksa açılır. ad: ekranda yazılan cari adı (varsa önceliklidir) */
export async function faturaCarisi(ctx, { ad = '', unvan = '', vkn = '', cari_id = null, yon = 'gelen' }) {
  const { veri, S, sadelestirAd } = ctx, yazili = String(ad).trim().slice(0, 120), isim = (yazili || String(unvan || '').trim()).slice(0, 120);
  let c = (yazili && veri.cariler.find(x => sadelestirAd(x.ad) === sadelestirAd(yazili))) || (cari_id && veri.cariler.find(x => x.id === cari_id)) || (vkn && veri.cariler.find(x => x.vkn === vkn)) || veri.cariler.find(x => isim && sadelestirAd(x.ad) === sadelestirAd(isim));
  if (!c) {
    if (!isim) throw new Error('Cari adı yok.');
    const kalem = yon === 'gelen' ? kalemOner(unvan || isim) : '';
    [c] = await S.ekle('cariler', { ad: isim, ...(vkn ? { vkn } : {}), ...(veri.v11Yok ? {} : { tur: yon === 'giden' ? 'musteri' : 'tedarikci' }), ...(kalem && !veri.v20Yok ? { gider_kalemi: kalem } : {}) }); veri.cariler.push(c);
  } else if (!c.vkn && vkn) { await S.guncelle('cariler', c.id, { vkn }); c.vkn = vkn; }
  return c;
}

const yaziliIs = (veri, f, cariId, santiyeId) => (veri.v26Yok || f.yon !== 'gelen' ? 0 : belgesizIs(veri.cari_hareketleri, veri.faturalar, { cariId, santiyeId, haricFatura: f.id }));

/* karsilik: faturanın caride zaten yazılı işe (hakediş, yevmiye) denk bölümü; o kadarı ikinci kez borç yazılmaz. Verilmezse ve yazılı iş varsa durulur, kullanıcıya sorulur.
   fatura: faturalar satırı (tutarı okunmuş). Hareketler tek seferde yazılır; önceki deneme yarıda kaldıysa ikinci kez yazılmaz. */
export async function cariyeYaz(ctx, fatura, cari, paylar, karsilik = null) {
  const { veri, S } = ctx, var_ = veri.cari_hareketleri.filter(h => h.fatura_id === fatura.id), buyuk = [...paylar].sort((a, b) => b.tutar - a.tutar)[0];
  if (karsilik == null && !var_.length) for (const p of paylar) { const t = yaziliIs(veri, fatura, cari.id, p.santiye_id); if (t > 0) throw new Error(`${cari.ad} için ${tl(t)} TL iş caride zaten yazılı. Borç iki kez yazılmasın diye fatura "Ayrıntı"dan, seçerek işlenir.`); }
  const yazilacak = (karsilik > 0 ? [{ ...paylar[0], tutar: (kurus(fatura.odenecek) - kurus(karsilik)) / 100 }] : paylar).filter(p => p.tutar > 0);
  // Aynı irsaliyeyle girilmiş tesellüm önce faturasına bağlanır: tesellümün yazdığı borç kalkar, yerine fatura gelir
  if (!veri.v13Yok) for (const t of irsaliyeEsle({ ...fatura, cari_id: cari.id }, veri.tesellum || [])) { await S.guncelle('tesellum', t.id, { fatura_id: fatura.id }); t.fatura_id = fatura.id; }
  if (!var_.length) { F.faturaHareketleri(fatura, { cari_id: cari.id, paylar }); const y = !yazilacak.length ? [] : await S.ekle('cari_hareketleri', F.faturaHareketleri(karsilik > 0 ? { ...fatura, odenecek: yazilacak[0].tutar } : fatura, { cari_id: cari.id, paylar: yazilacak }).map(h => (karsilik > 0 ? { ...h, aciklama: `${h.aciklama} · işin bedeli caride yazılı, farkı (KDV)` } : h))); veri.cari_hareketleri.push(...y); }
  else if (var_.reduce((t, h) => t + kurus(h.tutar), 0) !== kurus(fatura.odenecek) - kurus(karsilik ?? fatura.is_karsiligi)) throw new Error('Bu faturanın bir bölümü cariye daha önce yazılmış; önce caridaki kaydını silin.');
  const alan = { durum: 'islendi', cari_id: var_[0]?.cari_id || cari.id, santiye_id: var_.length ? [...var_].sort((a, b) => b.tutar - a.tutar)[0].santiye_id : buyuk.santiye_id, ...(veri.v26Yok || (var_.length && karsilik == null) ? {} : { is_karsiligi: karsilik }) };
  await S.guncelle('faturalar', fatura.id, alan); Object.assign(fatura, alan);
}

export const islenebilir = f => f.durum === 'dosya' && f.odenecek > 0 && (!f.para_birimi || f.para_birimi === 'TRY') && !!f.tarih;

/* Uzun süren toplu işlerde ekranın altında ilerleme yazar */
export async function ilerleyerek(liste, is, ad = 'fatura') {
  const kutu = el('div', { class: 'ilerleme', role: 'status' }), hatalar = []; let n = 0; document.body.append(kutu);
  try { for (const x of liste) { kutu.textContent = `${++n} / ${liste.length} ${ad} işleniyor… Sayfayı kapatmayın.`; try { await is(x); } catch (e) { hatalar.push([x, e.message]); } } } finally { kutu.remove(); }
  return hatalar;
}

export async function toplu(ctx, liste) {
  const l = liste.filter(f => islenebilir(f) && f.santiye_id);
  if (!l.length) throw new Error('İşlenecek fatura yok: dosyası yüklenmiş ve şantiyesi seçilmiş fatura gerekir.');
  if (!confirm(`${l.length} fatura carilere işlensin mi? Toplam ${tl(l.reduce((t, f) => t + kurus(f.odenecek), 0) / 100)} TL.`)) return;
  const h = await ilerleyerek(l, async f => cariyeYaz(ctx, f, await faturaCarisi(ctx, { unvan: f.karsi_unvan, vkn: f.karsi_vkn, cari_id: f.cari_id, yon: f.yon }), [{ santiye_id: f.santiye_id, tutar: Number(f.odenecek) }]));
  await ctx.yenile();
  alert(`${l.length - h.length} fatura cariye işlendi.${h.length ? '\n\nİşlenemeyenler:\n' + h.map(([f, m]) => `${f.fatura_no}: ${m}`).join('\n') : ''}`);
}

/* Fatura ayrıntısında: fatura, caride yazılı işin (hakediş, yevmiye) belgesi mi, yeni iş mi? */
export function isBelgesiKutusu(ctx, f, bitti) {
  const { veri, S, btn } = ctx;
  if (veri.v26Yok || f.yon !== 'gelen') return null;
  if (f.durum === 'islendi') return Number(f.is_karsiligi) > 0 ? el('p', {}, `Bu faturanın ${tl(f.is_karsiligi)} TL'si caride yazılı işin belgesi olarak bağlı. `, btn('Bağı kaldır', async () => {
    if (!confirm('Bağ kaldırılsın mı? Faturanın cariye yazdığı fark (KDV) silinir, fatura "cariye işlenmedi" olur. Hakediş ve yevmiye kayıtlarına dokunulmaz.')) return;
    for (const h of veri.cari_hareketleri.filter(h => h.fatura_id === f.id)) await S.sil('cari_hareketleri', h.id);
    await S.guncelle('faturalar', f.id, { is_karsiligi: null, durum: 'dosya' }); bitti(); await ctx.yenile();
  }, 'kucuk')) : null;
  const cari = veri.cariler.find(c => c.id === f.cari_id) || veri.cariler.find(c => f.karsi_vkn && c.vkn === f.karsi_vkn) || veri.cariler.find(c => ctx.sadelestirAd(c.ad) === ctx.sadelestirAd(f.karsi_unvan || ''));
  if (!islenebilir(f) || !cari) return null;
  const yerler = veri.santiyeler.map(s => ({ s, t: yaziliIs(veri, f, cari.id, s.id) })).filter(x => x.t > 0 && (!f.santiye_id || x.s.id === f.santiye_id));
  if (!yerler.length) return null;
  const isle = (s, k) => async () => { await cariyeYaz(ctx, f, cari, [{ santiye_id: s.id, tutar: Number(f.odenecek) }], k); bitti(); await ctx.yenile(); };
  return yerler.map(({ s, t }) => {
    const ayri = isKarsiligi(f, t, true), dahil = isKarsiligi(f, t, false), borc = k => tl((kurus(f.odenecek) - kurus(k)) / 100);
    return el('details', { open: true }, el('summary', {}, `Bu fatura hangi işin faturası? (${s.ad})`),
      el('p', { class: 'soluk' }, `${cari.ad} için ${tl(t)} TL iş caride zaten yazılı, faturası yok. Taşeron önce işi yapar, faturasını sonra keser; aynı işi ikinci kez borç yazmayın.`),
      el('div', { class: 'is-satiri' }, btn(dahil === ayri ? 'Yazılı işin faturası' : 'Yazılı işin faturası, KDV ayrıca', isle(s, ayri), 'ana'), el('span', {}, `${dahil === ayri ? '' : 'Anlaşılan bedel KDV hariçti. '}Cariye yalnız ${borc(ayri)} TL borç eklenir.`)),
      dahil === ayri ? null : el('div', { class: 'is-satiri' }, btn('Yazılı işin faturası, KDV dahil', isle(s, dahil)), el('span', {}, `Anlaşılan bedelin içinde KDV vardı. Cariye ${borc(dahil)} TL borç eklenir.`)),
      el('div', { class: 'is-satiri' }, btn('Yeni iş', isle(s, 0)), el('span', {}, `Caride yazılı değil. ${tl(f.odenecek)} TL'nin tamamı borç yazılır.`)));
  });
}

/* Fatura ayrıntısında: tutarı şantiyelere bölerek işleme */
export function bolmeKutusu(ctx, f, bitti) {
  if (!islenebilir(f) || ctx.veri.santiyeler.length < 2) return null;
  const para = s => { const t = String(s).trim().replace(/\s/g, ''); return kurus(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t); };
  const kalan = el('b', {}), gir = ctx.veri.santiyeler.filter(s => s.aktif !== false || s.id === f.santiye_id).map(s => ({ s, i: el('input', { type: 'text', inputMode: 'decimal', value: s.id === f.santiye_id ? tl(f.odenecek) : '', 'aria-label': `${s.ad} payı`, oninput: () => yaz() }) }));
  const toplam = () => gir.reduce((t, x) => t + (para(x.i.value) || 0), 0), yaz = () => { const k = kurus(f.odenecek) - toplam(); kalan.textContent = k === 0 ? 'Tutar tamam.' : k > 0 ? `Dağıtılacak ${tl(k / 100)} TL kaldı.` : `${tl(-k / 100)} TL fazla yazıldı.`; };
  yaz();
  return el('details', {}, el('summary', {}, 'Birden çok şantiyeye böl ve cariye işle'), el('p', { class: 'soluk' }, `Ödenecek ${tl(f.odenecek)} TL. Örnek: 100.000 TL'lik demirin 60.000'i bir şantiyeye, 40.000'i ötekine gittiyse iki kutuya yazın.`),
    el('div', { class: 'satir' }, gir.map(({ s, i }) => el('label', {}, s.ad, i))), el('p', {}, kalan),
    ctx.btn('Böl ve cariye işle', async () => {
      const paylar = gir.map(({ s, i }) => ({ santiye_id: s.id, tutar: para(i.value) / 100 })).filter(p => p.tutar);
      F.faturaHareketleri(f, { cari_id: 'x', paylar });   // önce denetle: hatalı bölmede cari kartı açılmasın
      const cari = await faturaCarisi(ctx, { unvan: f.karsi_unvan, vkn: f.karsi_vkn, cari_id: f.cari_id, yon: f.yon }), var_ = paylar.reduce((t, p) => t + yaziliIs(ctx.veri, f, cari.id, p.santiye_id), 0);
      if (var_ > 0 && !confirm(`${cari.ad} için ${tl(var_)} TL iş caride zaten yazılı. Bu fatura o işten ayrı, yeni bir iş mi? "Tamam" derseniz tamamı borç yazılır.`)) return;
      await cariyeYaz(ctx, f, cari, paylar, var_ > 0 ? 0 : null); bitti(); await ctx.yenile();
    }, 'ana'));
}

/* Fatura ayrıntısında: sahada teslim alınan malzeme. Bağlı tesellümler, miktar farkı, bağlanabilecek olanlar */
export function teslimKutusu(ctx, f) {
  const { veri, S, btn, rozet } = ctx;
  if (veri.v13Yok || f.yon !== 'gelen') return null;
  const bagli = veri.tesellum.filter(t => t.fatura_id === f.id), cari = f.cari_id || veri.cariler.find(c => f.karsi_vkn && c.vkn === f.karsi_vkn)?.id;
  const aday = cari ? veri.tesellum.filter(t => !t.fatura_id && t.cari_id === cari && (!f.tarih || t.tarih <= f.tarih)).sort((a, b) => b.tarih.localeCompare(a.tarih)).slice(0, 30) : [];
  if (!bagli.length && !aday.length && !f.irsaliyeler?.length) return null;
  const sayi = n => Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 3 }), yaz = t => `${tr(t.tarih)} · ${t.malzeme} · ${sayi(t.miktar)} ${TESELLUM_BIRIM[t.birim] || t.birim}${t.irsaliye_no ? ` · irsaliye ${t.irsaliye_no}` : ''}`;
  const bagla = (t, id) => async () => { await S.guncelle('tesellum', t.id, { fatura_id: id }); await ctx.yenile(); };
  return el('details', { open: true }, el('summary', {}, 'Sahada teslim alınan malzeme'),
    f.irsaliyeler?.length ? el('p', { class: 'soluk' }, `Faturada yazan irsaliyeler: ${f.irsaliyeler.slice(0, 12).join(', ')}${f.irsaliyeler.length > 12 ? ` ve ${f.irsaliyeler.length - 12} tane daha` : ''}`) : null,
    miktarFarki(f, bagli).map(x => el('p', {}, `Faturada ${sayi(x.faturada)} ${x.birim}, sahada teslim alınan ${sayi(x.sahada)} ${x.birim}. `, Math.abs(x.yuzde) <= 1 ? rozet('Tutuyor', 'y') : rozet(x.fark > 0 ? `Faturada ${sayi(x.fark)} ${x.birim} fazla` : `Faturada ${sayi(-x.fark)} ${x.birim} eksik`, x.fark > 0 ? 'k' : 's_'))),
    bagli.map(t => el('div', { class: 'is-satiri' }, rozet('Bağlı', 'y'), el('span', {}, yaz(t)), btn('Ayır', bagla(t, null), 'kucuk'))),
    aday.length ? [el('p', { class: 'soluk' }, 'Bu firmanın faturası bekleyen teslimatları. Bu faturaya aitse bağlayın; borç iki kez yazılmaz, miktar karşılaştırılır.'), aday.map(t => el('div', { class: 'is-satiri' }, rozet('Fatura bekliyor', 's_'), el('span', {}, yaz(t)), btn('Bu faturaya bağla', bagla(t, f.id), 'kucuk')))] : null);
}
