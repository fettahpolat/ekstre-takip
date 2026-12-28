/* Fatura ve mali müşavir ekranları (020): fatura firmaları, aylık KDV hazırlığı ve müşavir paketi, malzeme fiyatları, genel arama.
   Hesaplar js/firma.js, js/kdv.js ve js/malzeme.js'te; bağlamı (ctx) js/ui.js verir. */
import { el, tl, tr } from './dom.js';
import { firmalar as firmaListesi, kalemOner, KALEMLER, ara as aramaYap } from './firma.js';
import { kdvRaporu, kdvYili } from './kdv.js';
import { malzemeSatirlari, malzemeOzeti } from './malzeme.js';
import { ayFisleri } from './isletme-hesap.js';
import { CARI_TURLERI } from './santiye-hesap.js';
import { musavirExcel } from './excel.js';

let mu = {};
export function sifirla() { mu = { ...mu, malzemeAra: '', malzemeSec: '', firma: {} }; }
mu = { firmaAra: '', firmaDurum: 'eksik', kdvAy: '', arama: mu.arama || '' }; sifirla();

const soluk = m => el('p', { class: 'soluk yazdirma-yok' }, m);
const kutular = (ctx, l) => el('div', { class: 'izgara' }, l.map(([ad, t]) => ctx.kutu(el('div', { class: 'soluk' }, ad), el('b', {}, typeof t === 'number' ? tl(t) + ' TL' : t))));
const sec = (secenek, deger, degisti, etiket) => el('select', { 'aria-label': etiket, onchange: ev => degisti(ev.target.value) }, secenek.map(([v, y]) => el('option', { value: v, selected: v === (deger || '') }, y)));
const eksik = ctx => ctx.uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Bu bölüm için Supabase SQL Editor'de supabase/migrations/020_fatura_derin.sql bir kez çalıştırılmalı. Mevcut verilere dokunmaz.");
const engel = (ctx, ad) => (ctx.veri.v8Yok ? [el('h1', {}, ad), ctx.uyari('k', 'Bu bölüm için önce 008_faturalar.sql çalıştırılmalı.')] : ctx.veri.v20Yok ? [el('h1', {}, ad), eksik(ctx)] : null);

/* ---------- Fatura firmaları: firma bir kez tanımlanır; cari kartı açılır, faturaları şantiyeye bağlanır ---------- */
export function firmalar(ctx) {
  const e = engel(ctx, 'Fatura firmaları'); if (e) return e;
  const { veri, S, btn, tablo, rozet, kutu } = ctx, sade = ctx.sadelestirAd;
  const hepsi = firmaListesi(veri.faturalar, veri.cariler), tamam = f => !!f.cari && !f.bagsiz;
  const l = hepsi.filter(f => (!mu.firmaAra || sade(f.unvan).includes(sade(mu.firmaAra))) && (mu.firmaDurum === 'hepsi' || (mu.firmaDurum === 'eksik') !== tamam(f)));
  const deger = f => mu.firma[f.anahtar] ||= { tur: f.cari?.tur || 'tedarikci', kalem: f.cari?.gider_kalemi || kalemOner(f.unvan), santiye: f.cari?.varsayilan_santiye_id || '', sec: false };
  const kaydet = async () => {
    const secili = l.filter(f => deger(f).sec); if (!secili.length) throw new Error('Önce kaydedilecek firmaları işaretleyin.');
    const bag = secili.reduce((t, f) => t + (deger(f).santiye ? f.faturalar.filter(x => !x.santiye_id).length : 0), 0), yeni = secili.filter(f => !f.cari).length;
    if (!confirm(`${secili.length} firma kaydedilsin mi?\n${yeni} yeni cari kartı açılır, şantiyesi seçilmemiş ${bag} fatura seçtiğiniz şantiyeye bağlanır. Cariye borç yazılmaz.`)) return;
    try {
      const alan = f => { const d = deger(f); return { tur: d.tur || null, gider_kalemi: d.kalem.trim().slice(0, 60) || null, varsayilan_santiye_id: d.santiye || null }; };
      const adlar = new Set(veri.cariler.map(c => sade(c.ad))), kart = new Map(secili.filter(f => f.cari).map(f => [f, f.cari.id]));
      const acilacak = secili.filter(f => !f.cari).map(f => { let ad = f.unvan.slice(0, 110); if (adlar.has(sade(ad))) ad += ` (${(f.vkn || f.anahtar).slice(-4)})`; adlar.add(sade(ad)); return { f, y: { id: crypto.randomUUID(), ad, vkn: f.vkn || null, ...alan(f) } }; });
      for (const f of kart.keys()) await S.guncelle('cariler', f.cari.id, alan(f));
      if (acilacak.length) { await S.ekle('cariler', acilacak.map(x => x.y)); for (const x of acilacak) kart.set(x.f, x.y.id); }
      for (const f of secili) {
        const sid = deger(f).santiye, carisiz = f.faturalar.filter(x => !x.cari_id), bagla = sid ? f.faturalar.filter(x => !x.santiye_id && x.durum !== 'islendi') : [];
        if (carisiz.length) await S.topluGuncelle('faturalar', carisiz.map(x => x.id), { cari_id: kart.get(f) });
        if (bagla.length) await S.topluGuncelle('faturalar', bagla.map(x => x.id), { santiye_id: sid });
        delete mu.firma[f.anahtar];
      }
    } finally { await ctx.yenile(); }
  };
  const kutuSec = el('input', { type: 'checkbox', 'aria-label': 'Listedekilerin hepsini seç', checked: l.length > 0 && l.every(f => deger(f).sec), onchange: ev => { for (const f of l) deger(f).sec = ev.target.checked; ctx.ciz(); } });
  return [el('h1', {}, 'Fatura firmaları'),
    soluk('Faturası gelen her firmayı bir kez tanıtın: türü, gider kalemi ve hep aynı inşaata çalışıyorsa şantiyesi. Cari kartı açılır, bekleyen faturaları o şantiyeye bağlanır; sonra yüklenen faturalarda da şantiye kendiliğinden önerilir. Birden çok şantiyeye mal veren firmada şantiyeyi boş bırakın.'),
    kutular(ctx, [['Firma', String(hepsi.length)], ['Tanımlanan', String(hepsi.filter(f => f.cari).length)], ['Şantiyesi seçilmemiş fatura', String(hepsi.reduce((t, f) => t + f.bagsiz, 0))]]),
    el('datalist', { id: 'dl-kalem' }, KALEMLER.map(k => el('option', { value: k }))),
    el('div', { class: 'satir filtre' }, sec([['eksik', 'Eksiği olanlar'], ['tamam', 'Tamamlananlar'], ['hepsi', 'Hepsi']], mu.firmaDurum, v => { mu.firmaDurum = v; ctx.ciz(); }, 'Durum'),
      el('input', { type: 'search', placeholder: 'Firma ara', value: mu.firmaAra, onchange: ev => { mu.firmaAra = ev.target.value; ctx.ciz(); } }), btn('Seçilenleri kaydet', kaydet, 'ana')),
    l.length ? el('label', { class: 'onay' }, kutuSec, 'Listedekilerin hepsini seç') : null,
    tablo(['Seç', 'Firma', 'Fatura', 'Son fatura', 'Tür', 'Gider kalemi', 'Şantiyesi', 'Durum'], l.map(f => {
      const d = deger(f), degis = a => v => { d[a] = v; d.sec = true; isaret.checked = true; };
      const isaret = el('input', { type: 'checkbox', checked: d.sec, 'aria-label': `${f.unvan} seç`, onchange: ev => { d.sec = ev.target.checked; } });
      return [isaret, el('b', {}, f.unvan), String(f.adet), tr(f.son), sec([['', 'Seçin'], ...Object.entries(CARI_TURLERI)], d.tur, degis('tur'), 'Tür'),
        el('input', { type: 'text', size: 14, value: d.kalem, 'aria-label': 'Gider kalemi', list: 'dl-kalem', oninput: ev => degis('kalem')(ev.target.value) }),
        sec([['', 'Değişiyor / seçilmedi'], ...veri.santiyeler.map(s => [s.id, s.ad])], d.santiye, degis('santiye'), 'Şantiye'),
        el('div', { class: 'satir' }, f.cari ? rozet('Tanımlı', 'y') : rozet('Yeni', 's_'), f.bagsiz ? rozet(`${f.bagsiz} bağsız`, 's_') : null)];
    }), { sayisal: [2], bos: hepsi.length ? 'Bu seçimde firma yok.' : 'Henüz gelen fatura yok.' }),
    l.length > 8 ? kutu(btn('Seçilenleri kaydet', kaydet, 'ana')) : null];
}

/* ---------- Aylık KDV hazırlığı ---------- */
export function kdv(ctx) {
  const e = engel(ctx, 'KDV hazırlığı'); if (e) return e;
  const { veri, bugun, btn, tablo, uyari, form, kutu } = ctx;
  const [y, m] = ctx.donemGunu.split('-').map(Number), gecen = ctx.donemGunu !== bugun ? ctx.donemGunu.slice(0, 7) : m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  const ay = mu.kdvAy || gecen, yil = ay.slice(0, 4), aylar = [];
  for (let i = 0, a = y, b = m; i < 24; i++) { aylar.push(`${a}-${String(b).padStart(2, '0')}`); if (--b === 0) { b = 12; a--; } }
  const kayit = veri.ayarlar.find(a => a.anahtar === 'kdv_devreden')?.deger || {}, fisAy = a => ayFisleri(veri.cari_hareketleri, a);
  const yillik = kdvYili(veri.faturalar, { yil, devreden: Number(kayit[yil] || 0), fisAy }), r = yillik[Number(ay.slice(5)) - 1], fisler = fisAy(ay);
  const gorunen = yillik.filter(x => x.ay <= bugun.slice(0, 7));
  const oncekiEksik = gorunen.filter(x => x.ay < ay).reduce((t, x) => t + x.tutarsiz.length, 0);
  const liste = (l, bos) => tablo(['Tarih', 'Fatura no', 'Firma', 'Matrah', 'KDV', 'Tevkifat', 'Diğer vergi', 'Ödenecek'], l.map(f => [tr(f.tarih), f.fatura_no, f.karsi_unvan || '—', tl(f.matrah), tl(f.kdv), f.tevkifat ? tl(f.tevkifat) : '—', f.diger_vergi ? tl(f.diger_vergi) : '—', tl(f.odenecek)]), { sayisal: [3, 4, 5, 6, 7], bos });
  return [el('h1', {}, 'KDV hazırlığı'),
    soluk('Yüklenen faturalardan ve KDV oranı girilmiş fişlerden ayın KDV\'sini önceden gösterir. Beyanname değildir; son sözü mali müşaviriniz söyler. Gayri resmi kayıtlar buraya hiç girmez.'),
    el('div', { class: 'satir filtre yazdirma-yok' }, sec(aylar.map(a => [a, ctx.ayYazi(a)]), ay, v => { mu.kdvAy = v; ctx.ciz(); }, 'Ay'),
      btn('Müşavir paketi (Excel)', () => musavirExcel({ r, yillik: gorunen, fisler, bordro: (veri.bordro || []).filter(b => b.ay === ay), vergi: (veri.vergi_odemeleri || []).filter(v => v.donem === ay || String(v.vade).startsWith(ay)),
        cariAdi: ctx.cariAdi, santiyeAdi: id => veri.santiyeler.find(s => s.id === id)?.ad || '', ayAdi: ctx.ayYazi(ay) }), 'ana'), btn('Yazdır / PDF olarak kaydet', () => window.print())),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, `KDV hazırlığı · ${ctx.ayYazi(ay)}`), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    r.tutarsiz.length ? uyari('k', el('b', {}, `${r.tutarsiz.length} faturanın tutarı bilinmiyor, sonuç eksik. `), `EDM'den ${ctx.ayYazi(ay)} faturalarını indirip yükleyin. `, btn('Faturalar sayfasını aç', () => ctx.git('faturalar'), 'kucuk')) : null,
    oncekiEksik ? uyari('s_', `Yılın önceki aylarında da tutarı bilinmeyen ${oncekiEksik} fatura var; devreden KDV bu yüzden eksik olabilir.`) : null,
    r.dovizli.length ? uyari('s_', `${r.dovizli.length} dövizli fatura toplama girmedi: ${r.dovizli.slice(0, 5).map(f => f.fatura_no).join(', ')}`) : null,
    kutular(ctx, [['Hesaplanan KDV (kestiğimiz)', r.hesaplanan], ['İndirilecek KDV (bize kesilen)', r.indirilecek], ['Önceki aydan devreden', r.devreden], r.odenecek > 0 ? ['Ödenecek KDV', r.odenecek] : ['Sonraki aya devreden', r.sonrakiDevreden], ['KDV 2 (bizim kestiğimiz tevkifat)', r.kdv2]]),
    el('h2', {}, 'Orana göre'),
    tablo(['', 'Oran', 'Matrah', 'KDV'], [...r.oranlar.giden.map(o => ['Kestiğimiz', `%${o.oran}`, tl(o.matrah), tl(o.kdv)]), ...r.oranlar.gelen.map(o => ['Bize kesilen ve fişler', `%${o.oran}`, tl(o.matrah), tl(o.kdv)])], { sayisal: [2, 3], bos: 'Bu ayda tutarı bilinen fatura veya fiş yok.' }),
    el('h2', {}, `Bize kesilen faturalar (${r.gelen.length})`), liste(r.gelen, 'Bu ayda tutarı okunmuş gelen fatura yok.'),
    el('h2', {}, `Kestiğimiz faturalar (${r.giden.length})`), liste(r.giden, 'Bu ayda tutarı okunmuş giden fatura yok.'),
    fisler.length ? el('p', {}, `Fişlerden indirilecek KDV: ${tl(r.fisKdv)} TL (${fisler.length} fiş). Ayrıntısı Masraf listesinde.`) : null,
    el('h2', {}, `${yil} yılı`),
    tablo(['Ay', 'Hesaplanan', 'İndirilecek', 'Devreden', 'Ödenecek', 'Sonraki aya', 'Tutarı eksik'], gorunen.map(x => [ctx.ayYazi(x.ay), tl(x.hesaplanan), tl(x.indirilecek), tl(x.devreden), tl(x.odenecek), tl(x.sonrakiDevreden), x.tutarsiz.length ? String(x.tutarsiz.length) : '—']), { sayisal: [1, 2, 3, 4, 5, 6], tikla: i => { mu.kdvAy = gorunen[i].ay; ctx.ciz(); } }),
    el('details', { class: 'yazdirma-yok' }, el('summary', {}, `${yil} başında önceki yıldan devreden KDV`), kutu(form([{ ad: 'tutar', etiket: `${Number(yil) - 1} Aralık beyannamesindeki devreden (TL)`, tip: 'para', deger: kayit[yil] ?? null }], 'Kaydet',
      async o => { if (o.tutar < 0) throw new Error('Tutar eksi olamaz.'); await ctx.ayarYaz('kdv_devreden', { ...kayit, [yil]: o.tutar || 0 }); await ctx.yenile(); })))];
}

/* ---------- Malzeme miktarı ve fiyatları (fatura satırlarından) ---------- */
const fiyat = v => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const miktar = v => Number(v).toLocaleString('tr-TR', { maximumFractionDigits: 3 });
const yuzde = d => (d == null ? '—' : `${d > 0 ? '+' : ''}${String(d).replace('.', ',')}%`);
export function malzeme(ctx) {
  const e = engel(ctx, 'Malzeme fiyatları'); if (e) return e;
  const { veri, kilit, btn, tablo } = ctx, satirlar = malzemeSatirlari(veri.faturalar, { santiyeId: kilit || '' });
  const l = malzemeOzeti(satirlar, { ara: mu.malzemeAra }), s = l.find(x => `${x.ad}|${x.birim}` === mu.malzemeSec);
  const santiye = id => veri.santiyeler.find(x => x.id === id)?.ad || '—';
  return [el('h1', {}, 'Malzeme fiyatları'),
    soluk('Yüklediğiniz e-faturaların satırlarından çıkar, ayrıca giriş istemez: hangi malzemeden ne kadar aldık, birim fiyatı nereden nereye geldi, kim daha ucuza verdi. Fiyatlar KDV hariç ve iskonto düşülmüştür.'),
    el('div', { class: 'satir filtre yazdirma-yok' }, el('input', { type: 'search', placeholder: 'Malzeme ara (örn. C30 beton)', value: mu.malzemeAra, onchange: ev => { mu.malzemeAra = ev.target.value; mu.malzemeSec = ''; ctx.ciz(); } }), btn('Yazdır / PDF olarak kaydet', () => window.print())),
    s ? ctx.kutu(el('div', { class: 'satir' }, el('h2', {}, s.ad), btn('Kapat', () => { mu.malzemeSec = ''; ctx.ciz(); }, 'kucuk yazdirma-yok')),
      el('p', {}, `Toplam ${miktar(s.miktar)} ${s.birim}, ortalama ${fiyat(s.ortalama)} TL. En ucuz alım: ${s.enUcuz.firma}, ${tr(s.enUcuz.tarih)}, ${fiyat(s.enUcuz.birimFiyat)} TL.`),
      tablo(['Firma', 'Miktar', 'Tutar', 'Ortalama fiyat', 'Son fiyat', 'Son alım'], s.firmalar.map(f => [f.firma || '—', miktar(f.miktar), tl(f.tutar), fiyat(f.ortalama), fiyat(f.sonFiyat), tr(f.sonTarih)]), { sayisal: [1, 2, 3, 4] }),
      el('h3', {}, 'Alımlar'), tablo(['Tarih', 'Firma', 'Fatura', 'Şantiye', 'Miktar', 'Birim fiyat', 'Tutar'], s.satirlar.slice(0, 100).map(x => [tr(x.tarih), x.firma, x.fatura_no, santiye(x.santiye_id), miktar(x.miktar), fiyat(x.birimFiyat), tl(x.tutar)]), { sayisal: [4, 5, 6] })) : null,
    tablo(['Malzeme', 'Miktar', 'Tutar', 'Ortalama', 'İlk fiyat', 'Son fiyat', 'Değişim', 'Son alım'], l.slice(0, 200).map(x => [x.ad, `${miktar(x.miktar)} ${x.birim}`, tl(x.tutar), fiyat(x.ortalama), fiyat(x.ilkFiyat), fiyat(x.sonFiyat), yuzde(x.degisim), tr(x.sonTarih)]),
      { sayisal: [1, 2, 3, 4, 5, 6], tikla: i => { mu.malzemeSec = `${l[i].ad}|${l[i].birim}`; ctx.ciz(); window.scrollTo(0, 0); }, bos: satirlar.length ? 'Bu aramada malzeme yok.' : "Henüz satırı okunmuş fatura yok. EDM'den indirdiğiniz dosyayı Faturalar sayfasından yükleyin." }),
    l.length > 200 ? el('p', { class: 'soluk' }, `İlk 200 malzeme gösteriliyor (toplam ${l.length}); aramayla daraltın.`) : null];
}

/* ---------- Genel arama ---------- */
export function arama(ctx, metin) {
  if (metin !== undefined) mu.arama = metin;
  const { veri, tablo } = ctx, santiyeAdi = id => veri.santiyeler.find(s => s.id === id)?.ad || '';
  const l = aramaYap(veri, mu.arama, { cariAdi: id => (id ? ctx.cariAdi(id) : ''), santiyeAdi });
  const g = el('input', { type: 'search', placeholder: 'Ad, fatura no, çek no, tutar…', value: mu.arama, size: 34, 'aria-label': 'Ara' });
  return [el('h1', {}, 'Ara'), soluk('Bütün şantiyelerde arar: cari, fatura, çek, daire, sözleşme, işçi, cari kaydı, para hareketi ve kart harcaması. Tutar da yazabilirsiniz (örn. 12.500,00).'),
    el('form', { class: 'satir filtre', onsubmit: ev => { ev.preventDefault(); mu.arama = g.value; ctx.ciz(); } }, g, el('button', { type: 'submit', class: 'ana' }, 'Ara')),
    mu.arama.trim().length >= 2 ? tablo(['Tür', 'Kayıt', 'Bilgi', 'Tutar'], l.map(x => [x.tur, el('b', {}, x.ad), x.bilgi || '—', x.tutar == null ? '—' : tl(x.tutar)]), { sayisal: [3], bos: 'Bulunamadı. Daha kısa yazmayı deneyin.', tikla: i => ctx.aramaGit(l[i].git) }) : el('p', { class: 'soluk' }, 'En az iki harf yazın.')];
}
