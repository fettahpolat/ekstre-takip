/* Dosyası yüklenmiş faturayı cariye işleme (tek, toplu, şantiyelere bölerek). Satırları js/fatura.js hesaplar; bağlamı (ctx) js/ui.js verir. */
import { el, tl } from './dom.js';
import * as F from './fatura.js';
import { kalemOner } from './firma.js';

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

/* fatura: faturalar satırı (tutarı okunmuş). Hareketler tek seferde yazılır; önceki deneme yarıda kaldıysa ikinci kez yazılmaz. */
export async function cariyeYaz(ctx, fatura, cari, paylar) {
  const { veri, S } = ctx, var_ = veri.cari_hareketleri.filter(h => h.fatura_id === fatura.id), buyuk = [...paylar].sort((a, b) => b.tutar - a.tutar)[0];
  if (!var_.length) { const y = await S.ekle('cari_hareketleri', F.faturaHareketleri(fatura, { cari_id: cari.id, paylar })); veri.cari_hareketleri.push(...y); }
  else if (var_.reduce((t, h) => t + kurus(h.tutar), 0) !== kurus(fatura.odenecek)) throw new Error('Bu faturanın bir bölümü cariye daha önce yazılmış; önce caridaki kaydını silin.');
  const alan = { durum: 'islendi', cari_id: var_[0]?.cari_id || cari.id, santiye_id: var_.length ? [...var_].sort((a, b) => b.tutar - a.tutar)[0].santiye_id : buyuk.santiye_id };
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
      await cariyeYaz(ctx, f, await faturaCarisi(ctx, { unvan: f.karsi_unvan, vkn: f.karsi_vkn, cari_id: f.cari_id, yon: f.yon }), paylar); bitti(); await ctx.yenile();
    }, 'ana'));
}
