/* Cari hesap ekstresi (Excel gibi): her cari kendi sayfasında Borç | Alacak | Bakiye. Kurallar js/cari-ekstre.js, belge karşılığı js/karsilik.js, ızgara js/izgara.js.
   ui.js bağlamı: defterCtx + { tum: bütün yılların verisi, altaYonlendir, dekontAc, turet } */
import { el, tl, tr } from './dom.js';
import * as E from './cari-ekstre.js';
import { KARSILIK, bekleyenFatura, karsiliklar } from './karsilik.js';
import { devirMi } from './defter.js';
import { kayitYili } from './donem.js';
import { izgara, YENI } from './izgara.js';
import { indir } from './excel.js';

const para = k => tl(k / 100), T = 'cari_hareketleri', XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
let D = { anahtar: '', suzgec: 'hepsi', taslak: {}, gec: [] };

/* Alt taşeronun satırları ana taşeronun carisinde durur; kendi sayfasında kendi payı görünür */
const satirlari = (hareketler, cari) => (cari.ust_cari_id ? hareketler.filter(h => h.alt_cari_id === cari.id || h.cari_id === cari.id).map(h => (h.cari_id === cari.id ? h : { ...h, cari_id: cari.id })) : hareketler);

export function bolum(ctx, { cari, santiyeId }) {
  const { veri } = ctx, anahtar = `${cari.id}|${santiyeId}`;
  if (D.anahtar !== anahtar) D = { anahtar, suzgec: 'hepsi', taslak: {}, gec: [] };
  const e = E.ekstre(satirlari([...veri.cari_hareketleri, ...ctx.turet(veri)], cari), { cariId: cari.id, santiyeId }), t = e.toplam, s = t.sinif;
  const kars = karsiliklar({ ...ctx.tum, hareketler: satirlari(ctx.tum.cari_hareketleri, cari) }, cari), gorunen = E.suz(e.satirlar, D.suzgec, kars), K = new Map(e.satirlar.map(x => [x.h.id, x]));
  const adet = k => E.suz(e.satirlar, k, kars).length, eksik = E.suz(e.satirlar, 'eksik', kars), eksikTop = eksik.reduce((a, x) => a + (kars.get(x.h.id)?.eksik || 0), 0), fatura = bekleyenFatura(cari, ctx.tum.faturalar);
  const altAd = h => (h.alt_cari_id && h.alt_cari_id !== cari.id ? veri.cariler.find(c => c.id === h.alt_cari_id)?.ad : null), cokSantiye = !santiyeId && new Set(e.satirlar.map(x => x.h.santiye_id)).size > 1;
  const kutu = (ad, k, ...not) => ctx.kutu(el('div', { class: 'soluk' }, ad), el('b', { class: 'om-sayi' }, `${para(k)} TL`), ...not);
  const pay = (ad, k) => (k ? el('div', { class: 'soluk kucuk-yazi' }, `${ad}: ${para(k)}`) : null);
  const ozet = el('div', { class: 'izgara-ozet' },
    kutu('Alacağı (yaptığı iş, mal, fatura)', t.alacak), kutu('Ödenen', t.borc, pay('Resmi', s.resmi + s.asgari), pay('Gayri resmi', s.gayri_resmi), pay('Fiş', s.slip), pay('Yazılmamış', s.belirsiz), pay('Devir', s.devir)),
    el('div', { class: `kutu kalan ${t.bakiye > 0 ? 'borclu' : t.bakiye < 0 ? 'fazla' : 'kapali'}` }, el('div', { class: 'soluk' }, 'Bakiye'), el('b', { class: 'om-sayi' }, `${E.bakiyeYazi(t.bakiye)}`), el('div', { class: 'kucuk-yazi' }, E.bakiyeDurumu(t.bakiye, cari.ad))),
    eksikTop ? kutu('Resmi gidip belgesi eksik', eksikTop, el('div', { class: 'soluk kucuk-yazi' }, `${eksik.length} ödeme`)) : null);
  const suzgec = el('div', { class: 'satir om-cipler yazdirma-yok', role: 'group', 'aria-label': 'Süzgeç' }, Object.entries(E.SUZGECLER).filter(([k]) => k === 'hepsi' || adet(k) || D.suzgec === k).map(([k, ad]) =>
    el('button', { type: 'button', class: 'kucuk' + (D.suzgec === k ? ' secili' : ''), 'aria-pressed': String(D.suzgec === k), onclick: () => { D.suzgec = k; ctx.ciz(); } }, `${ad} ${adet(k)}`)));
  const sut = [...E.SUTUNLAR.slice(0, 2), ...(cokSantiye ? [{ ad: 'santiye', etiket: 'Şantiye', tip: 'metin', salt: 'Şantiyeyi değiştirmek için Hareketler tablosunu kullanın.' }] : []), ...E.SUTUNLAR.slice(2),
    { ad: 'karsilik', etiket: 'Karşılığı (belge)', tip: 'metin', genis: true, salt: 'Karşılık bordro, puantaj ve faturalardan bulunur.' }, { ad: 'dekont', etiket: 'Dekont', tip: 'metin', salt: 'Dekontu "Dekont işle" sayfasından bağlayın.' }];
  const dugum = h => ad => {
    if (ad === 'karsilik') { const k = kars.get(h.id); if (!k) return null; const [yazi, sinif] = KARSILIK[k.durum]; return el('span', { class: 'ce-kars' }, yazi && !(k.durum === 'belirsiz') ? ctx.rozet(yazi, sinif) : null, el('span', { class: 'soluk' }, k.metin)); }
    if (ad === 'dekont' && h.dekont_ozet) return ctx.btn('Aç', () => ctx.dekontAc(h.dekont_ozet), 'kucuk');
    return null;
  };
  const satirlar = gorunen.map(x => ({ id: x.h.id, deger: ad => (ad === 'santiye' ? ctx.santiyeAdi(x.h.santiye_id) : ad === 'karsilik' ? kars.get(x.h.id)?.metin : ad === 'islem' ? [E.islemAdi(x.h), altAd(x.h)].filter(Boolean).join(' › ') : E.hucre(x, ad)), dugum: dugum(x.h),
    kilit: E.kilit(x.h), hucreKilit: ad => E.kilit(x.h, ad), rozet: E.kaynak(x.h), silinmez: !!x.h.fatura_id, sinif: x.h.fatura_turu === 'gayri_resmi' ? 'ce-gayri' : '' }));
  const yeniSantiye = santiyeId || (veri.santiyeler.length === 1 ? veri.santiyeler[0].id : ''), tas = D.taslak, eksikAlan = Object.keys(tas).length ? E.yeniSatir({ ...tas, alacak: tas.alacak, borc: tas.borc }, { cari, santiyeId: yeniSantiye }).eksik : [];
  const suzulu = gorunen.length !== e.satirlar.length;
  return [
    cari.ust_cari_id ? ctx.uyari('s_', `Bu cari ${veri.cariler.find(c => c.id === cari.ust_cari_id)?.ad || 'ana taşeron'} carisinin alt taşeronudur. Buraya yazdıklarınız ana taşeronun hesabına, bu kişinin adıyla geçer.`) : null,
    ozet, fatura.length ? el('p', { class: 'yazdirma-yok' }, `Bu firmanın cariye işlenmemiş ${fatura.length} faturası var. `, ctx.btn('Faturaları göster', () => ctx.faturaAra(fatura[0].karsi_unvan || cari.ad), 'kucuk')) : null,
    suzgec,
    el('div', { class: 'satir yazdirma-yok' }, ctx.btn('Geri al', () => geriAl(ctx), 'kucuk'), ctx.btn('Dekont işle', () => ctx.git('dekont'), 'kucuk'), ctx.btn("Excel'e indir", () => excel(ctx, cari, gorunen, t, kars), 'kucuk'), ctx.btn('Yazdır / PDF', () => window.print(), 'kucuk')),
    yeniSantiye ? el('p', { class: 'soluk yazdirma-yok' }, 'En alttaki boş satıra yazın: ödeme yaptıysanız tutarı Borç, iş veya mal aldıysanız Alacak sütununa. Enter kaydeder. Excel\'den kopyaladığınız satırları da yapıştırabilirsiniz.') : ctx.uyari('s_ yazdirma-yok', 'Yeni satır yazmak için yukarıdan şantiye seçin.'),
    eksikAlan.length ? ctx.uyari('s_ yazdirma-yok', `Yeni satır taslak: ${eksikAlan.join(' ve ')} yazılınca kaydedilir. `, ctx.btn('Taslağı sil', () => { D.taslak = {}; ctx.ciz(); }, 'kucuk')) : null,
    izgara({ id: 'cari-ekstre', sutunlar: sut, satirlar, yeniSatir: yeniSantiye && !suzulu ? { deger: ad => (ad === 'tarih' ? tas.tarih ?? null : tas[ad] ?? null), ipucu: 'Yeni satır…' } : null,
      alt: { tarih: suzulu ? 'Görünen' : 'Toplam', borc: para(gorunen.reduce((a, x) => a + x.borc, 0)), alacak: para(gorunen.reduce((a, x) => a + x.alacak, 0)), ...(suzulu ? {} : { bakiye: E.bakiyeYazi(t.bakiye) }) },
      yaz: (rid, ad, m) => yaz(ctx, { cari, santiyeId: yeniSantiye }, rid, ad, m), yapistir: yeniSantiye ? (rid, ad, m) => yapistir(ctx, { cari, santiyeId: yeniSantiye }, ad, m) : null,
      sil: async rid => { const x = K.get(rid); if (!confirm(`${tr(x.h.tarih)} tarihli ${para(x.borc || x.alacak)} TL satırı silinsin mi? "Geri al" ile geri gelir.`)) return; await uygula(ctx, { tur: 'sil', id: rid }); } }),
    el('p', { class: 'soluk' }, 'Bakiyede A: cari alacaklı, biz borçluyuz. B: cariye hak ettiğinden fazla ödenmiş.')].filter(Boolean);
}

/* ---------- Yazma ve geri alma ---------- */
const bul = (ctx, id) => ctx.tum[T].find(h => h.id === id);
async function uygula(ctx, i, geri = false) {
  const { S } = ctx;
  if (i.tur === 'guncelle') { const h = bul(ctx, i.id), eski = Object.fromEntries(Object.keys(i.alanlar).map(a => [a, h[a] ?? null])); await S.guncelle(T, i.id, i.alanlar); Object.assign(h, i.alanlar); if (!geri) D.gec.push({ tur: 'guncelle', id: i.id, alanlar: eski }); }
  else if (i.tur === 'sil') { for (const id of [].concat(i.id)) { const { user_id, olusturma, ...h } = bul(ctx, id); await S.sil(T, id); ctx.tum[T].splice(ctx.tum[T].findIndex(x => x.id === id), 1); if (!geri) D.gec.push({ tur: 'ekle', kayitlar: [h] }); } }
  else { const y = await S.ekle(T, i.kayitlar); ctx.tum[T].push(...y); ctx.donemDisi(y.map(k => kayitYili(k))); if (!geri) D.gec.push({ tur: 'sil', id: y.map(k => k.id) }); i.sonuc = y; }
  ctx.ciz();
}
async function geriAl(ctx) { const i = D.gec.pop(); if (!i) return alert('Bu sayfada geri alınacak işlem yok.'); await uygula(ctx, i, true); }

async function yaz(ctx, baglam, rid, ad, metin) {
  const c = E.coz(ad, metin); if (c.hata) throw new Error(c.hata);
  if (rid !== YENI) { const a = E.degisiklik(bul(ctx, rid), ad, c.deger); if (Object.keys(a).length) await uygula(ctx, { tur: 'guncelle', id: rid, alanlar: a }); return rid; }
  const t = { ...D.taslak, [ad]: c.deger }; if (c.deger === null) delete t[ad]; if (Object.keys(t).length && !t.tarih) t.tarih = ctx.donemGunu;
  const { kayit, eksik } = E.yeniSatir(t, baglam); D.taslak = t;
  if (eksik.length || !['borc', 'alacak'].includes(ad)) { ctx.ciz(); if (eksik.length) return null; }
  const ayni = ctx.tum[T].find(h => h.cari_id === kayit.cari_id && h.santiye_id === kayit.santiye_id && h.tarih === kayit.tarih && h.tur === kayit.tur && Math.round(h.tutar * 100) === Math.round(kayit.tutar * 100));
  if (ayni && !confirm(`${tr(ayni.tarih)} tarihli ${tl(ayni.tutar)} TL aynı satır zaten var. Yine de eklensin mi?`)) return null;
  const i = { tur: 'ekle', kayitlar: [ctx.altaYonlendir(kayit)] }; D.taslak = {};
  try { await uygula(ctx, i); } catch (e) { D.taslak = t; throw e; }
  await ctx.santiyeCariEkle(baglam.santiyeId, baglam.cari.id);
  return i.sonuc[0].id;
}
async function yapistir(ctx, baglam, ad, metin) {
  const hatalar = [], l = [];
  E.yapistir(metin, ad).forEach((x, n) => {
    const d = {}, once = hatalar.length; for (const [k, m] of Object.entries(x)) { const c = E.coz(k, m); if (c.hata) hatalar.push(`${n + 1}. satır: ${c.hata}`); else if (c.deger !== null && !(c.deger === 0)) d[k] = c.deger; }
    if (hatalar.length > once) return;   // okunamayan hücresi olan satır yarım yazılmaz
    try { const { kayit, eksik } = E.yeniSatir(d, baglam); if (eksik.length) hatalar.push(`${n + 1}. satır: ${eksik.join(', ')} yok`); else l.push(ctx.altaYonlendir({ kategori: null, ...kayit })); } catch (e) { hatalar.push(`${n + 1}. satır: ${e.message}`); }
  });
  if (!l.length) throw new Error(`Alınacak satır bulunamadı.\n${hatalar.slice(0, 6).join('\n')}`);
  const var_ = l.filter(k => ctx.tum[T].some(h => h.cari_id === k.cari_id && h.tarih === k.tarih && h.tur === k.tur && Math.round(h.tutar * 100) === Math.round(k.tutar * 100))).length;
  if (!confirm(`${l.length} satır eklenecek.${var_ ? ` ${var_} tanesi zaten kayıtlı görünüyor (aynı gün ve tutar).` : ''}${hatalar.length ? `\nAlınmayacak ${hatalar.length} yer:\n${hatalar.slice(0, 6).join('\n')}` : ''}\n\nDevam edilsin mi?`)) return;
  await uygula(ctx, { tur: 'ekle', kayitlar: l });
}

async function excel(ctx, cari, satirlar, t, kars) {
  const wb = new window.ExcelJS.Workbook(), ws = wb.addWorksheet('Ekstre', { views: [{ state: 'frozen', ySplit: 1 }] });
  const sut = [['Tarih', 12], ['İşlem', 18], ['Şantiye', 20], ['Açıklama', 44], ['Borç (ödediğimiz)', 18], ['Alacak (hak ettiği)', 18], ['Bakiye', 18], ['Resmi / gayri', 14], ['Ödeme şekli', 14], ['Ödeyen', 16], ['Parayı alan', 20], ['Karşılığı (belge)', 44]];
  ws.columns = sut.map(([header, width], i) => ({ header, width, style: i >= 4 && i <= 6 ? { numFmt: '#,##0.00' } : i === 0 ? { numFmt: 'dd.mm.yyyy' } : {} }));
  for (const x of satirlar) { const g = ad => E.hucre(x, ad), S = Object.fromEntries(E.SUTUNLAR.filter(s => s.secenek).map(s => [s.ad, s.secenek])); ws.addRow([x.h.tarih ? new Date(x.h.tarih + 'T00:00:00Z') : null, E.islemAdi(x.h), ctx.santiyeAdi(x.h.santiye_id), g('aciklama'), x.borc ? x.borc / 100 : null, x.alacak ? x.alacak / 100 : null, x.bakiye / 100, S.fatura_turu[g('fatura_turu')] || null, S.odeme_turu[g('odeme_turu')] || null, g('odeyen'), g('alan'), devirMi(x.h) ? null : kars.get(x.h.id)?.metin || null]); }
  const n = satirlar.length + 1, r = ws.addRow(['Toplam', null, null, null, ...['E', 'F'].map(s => ({ formula: `SUM(${s}2:${s}${Math.max(2, n)})`, result: satirlar.reduce((a, x) => a + (s === 'E' ? x.borc : x.alacak), 0) / 100 })), t.bakiye / 100]); r.font = { bold: true };
  ws.getRow(1).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E5F' } }; });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: n, column: sut.length } };
  await indir(`${cari.ad.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60)} ekstre.xlsx`, await wb.xlsx.writeBuffer(), XLSX);
}
