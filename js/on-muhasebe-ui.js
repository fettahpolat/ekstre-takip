/* Cariler sayfası (ön muhasebe masası): Cariler, Belge kontrolü, Tutmayan yerler, Şantiyeler ve Paket yükle sekmeleri. Hesap js/on-muhasebe.js ve js/cari-paket.js'te.
   ui.js bağlamı: { veri, S, hareketler(), kilit, ciz, yenile, btn, kutu, uyari, rozet, tablo, cariAc, git, ayarYaz } */
import { el, tl, tr } from './dom.js';
import { indir } from './excel.js';
import * as M from './on-muhasebe.js';
import * as P from './cari-paket.js';
import { belgeKontrolu } from './karsilik.js';
import { BRANSLAR, CARI_TURLERI } from './santiye-hesap.js';

const para = k => tl(k / 100), XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SEKMELER = [['cariler', 'Cariler'], ['belge', 'Belge kontrolü'], ['kontrol', 'Tutmayan yerler'], ['santiyeler', 'Şantiyeler'], ['paket', 'Paket yükle']];
const bos = () => ({ sekme: 'cariler', santiyeId: '', ara: '', durum: '', birlestir: false, sira: ['kalan', -1], tur: '', paket: null, sonuc: null, suruyor: null, yeni: false });
let D = bos(), sirketId;

export function sayfa(ctx) {
  const v = ctx.veri, bas = el('h1', {}, 'Cariler');
  if (['v4Yok', 'v11Yok', 'v12Yok', 'v13Yok', 'v14Yok', 'v16Yok'].some(x => v[x])) return [bas, ctx.uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), 'Bu sayfa için supabase/migrations klasöründeki 004 ile 016 arası çalıştırılmış olmalı.')];
  const sirket = ctx.S.aktifSirket()?.id ?? null;
  if (sirketId !== sirket) { D = bos(); sirketId = sirket; }
  if (D.santiyeId && !v.santiyeler.some(s => s.id === D.santiyeId)) D.santiyeId = '';
  const veri = { hareketler: ctx.hareketler(), cariler: v.cariler, santiyeler: v.santiyeler, vergi: v.vergi_odemeleri || [] };
  const bulgu = M.kontroller(veri, { santiyeId: D.santiyeId }), sorular = soruOku(v).filter(s => !s.cevap);
  const sekme = el('div', { class: 'sekmeler', role: 'group', 'aria-label': 'Bölümler' }, SEKMELER.map(([k, ad]) =>
    el('button', { type: 'button', class: D.sekme === k ? 'secili' : '', 'aria-pressed': String(D.sekme === k), onclick: () => { D.sekme = k; ctx.ciz(); } }, ad, k === 'kontrol' && bulgu.length + sorular.length ? ` (${bulgu.filter(b => b.onem < 3).length + sorular.length})` : '')));
  const ic = D.sekme === 'belge' ? belge(ctx) : D.sekme === 'kontrol' ? kontrol(ctx, bulgu, sorular) : D.sekme === 'santiyeler' ? santiyeler(ctx, veri) : D.sekme === 'paket' ? paket(ctx) : cariler(ctx, veri);
  return [bas, sekme, ...ic];
}
const soruOku = v => { const d = v.ayarlar.find(a => a.anahtar === M.SORU_AYARI)?.deger; return Array.isArray(d) ? d : []; };
const santiyeSec = ctx => el('select', { 'aria-label': 'Şantiye', onchange: e => { D.santiyeId = e.target.value; ctx.ciz(); } },
  [['', 'Bütün şantiyeler'], ...ctx.veri.santiyeler.map(s => [s.id, s.ad])].map(([v, y]) => el('option', { value: v, selected: D.santiyeId === v }, y)));
const sayi = (ctx, ad, k, not) => ctx.kutu(el('div', { class: 'soluk' }, ad), el('b', { class: 'om-sayi' }, `${para(k)} TL`), not ? el('div', { class: 'soluk' }, not) : null);

/* ---------- Cariler ---------- */
function cariler(ctx, veri) {
  const hepsi = M.cariTablosu(veri, { birlestir: D.birlestir, santiyeId: D.santiyeId }), ara = M.suzSirala(hepsi, { ara: D.ara }), l = M.suzSirala(hepsi, D), t = M.toplamlar(l);
  const say = d => ara.filter(r => r.durum === d).length;
  const cip = (k, ad, n, ipucu) => el('button', { type: 'button', class: 'kucuk' + (D.durum === k ? ' secili' : ''), title: ipucu || null, 'aria-pressed': String(D.durum === k), onclick: () => { D.durum = D.durum === k ? '' : k; ctx.ciz(); } }, `${ad} ${n}`);
  const baslik = a => el('button', { type: 'button', class: 'om-sirala', title: `${M.SIRALAMALAR[a]}: sırala`, onclick: () => { D.sira = D.sira[0] === a ? [a, -D.sira[1]] : [a, ['ad', 'brans', 'santiye', 'durum'].includes(a) ? 1 : -1]; ctx.ciz(); } }, M.SIRALAMALAR[a], D.sira[0] === a ? (D.sira[1] > 0 ? ' ▲' : ' ▼') : '');
  const aramaKutusu = el('input', { type: 'search', id: 'om-ara', placeholder: 'Cari, iş veya şantiye ara', 'aria-label': 'Carilerde ara', value: D.ara, oninput: e => { D.ara = e.target.value; clearTimeout(saat); saat = setTimeout(() => { ctx.ciz(); const k = document.getElementById('om-ara'); if (k) { k.focus(); k.setSelectionRange(k.value.length, k.value.length); } }, 250); } });
  return [
    el('div', { class: 'izgara' }, sayi(ctx, 'Borcumuz', t.borcumuz, 'Yapılan iş ödenenden fazla olanlar'), sayi(ctx, 'Fazla ödenen', t.fazla, 'İşi veya faturası eksik olanlar dahil'), sayi(ctx, 'Yapılan iş / mal', t.is), sayi(ctx, 'Ödenen', t.odenen)),
    D.yeni ? yeniCari(ctx) : null,
    el('div', { class: 'satir filtre' }, ctx.btn(D.yeni ? 'Vazgeç' : 'Yeni cari', () => { D.yeni = !D.yeni; ctx.ciz(); }, D.yeni ? 'kucuk' : 'ana'), aramaKutusu, santiyeSec(ctx), el('label', { class: 'onay' }, el('input', { type: 'checkbox', checked: D.birlestir, onchange: e => { D.birlestir = e.target.checked; ctx.ciz(); } }), 'Cariyi tek satırda topla'), ctx.btn("Excel'e indir", () => excel(l, t), 'kucuk')),
    el('div', { class: 'satir om-cipler' }, cip('', 'Hepsi', ara.length), Object.entries(M.DURUMLAR).filter(([k]) => say(k) || D.durum === k).map(([k, [ad, , ip]]) => cip(k, ad, say(k), ip))),
    ctx.tablo(Object.keys(M.SIRALAMALAR).map(baslik), l.map(r => () => [r.ad, r.brans || '', r.santiye, para(r.isTutar), para(r.odenen), el('b', {}, para(r.kalan)), para(r.resmi + r.asgari), para(r.gayri), tr(r.son), ctx.rozet(M.DURUMLAR[r.durum][0], M.DURUMLAR[r.durum][1])]),
      { sayisal: [3, 4, 5, 6, 7], bos: hepsi.length ? 'Bu süzgece uyan cari yok.' : 'Henüz cari hareketi yok.', tikla: i => ac(ctx, l[i]), alt: [`${t.adet} satır`, '', '', para(t.is), para(t.odenen), para(t.kalan), para(t.resmi), para(t.gayri), '', ''] }),
    el('p', { class: 'soluk' }, 'Satıra dokununca carinin hesap ekstresi açılır. Kalan artıysa biz borçluyuz, eksiyse fazla ödenmiştir. Resmi sütununa asgari ücret ödemeleri de girer.')].filter(Boolean);
}
let saat;
function yeniCari(ctx) {
  const v = ctx.veri;
  return ctx.kutu(el('h2', {}, 'Yeni cari'), ctx.form([{ ad: 'ad', etiket: 'Ad (kişi / firma)', zorunlu: true }, { ad: 'tur', etiket: 'Türü', tip: 'secim', zorunlu: true, secenek: [['', 'Seçin'], ...Object.entries(CARI_TURLERI)] }, ...(v.v15Yok ? [] : [{ ad: 'brans', etiket: 'İşi', ipucu: 'Örn. Sıvacı', oneri: BRANSLAR }]),
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', secenek: [['', 'Sonra seçerim'], ...v.santiyeler.map(s => [s.id, s.ad])], deger: D.santiyeId }], 'Cariyi ekle ve aç', async o => {
    const ayni = v.cariler.find(c => M.sade(c.ad) === M.sade(o.ad)); if (ayni) throw new Error(`"${ayni.ad}" zaten var; aynı cari ikinci kez açılmaz.`);
    const [c] = await ctx.S.ekle('cariler', { ad: o.ad.slice(0, 120), tur: o.tur, ...(v.v15Yok ? {} : { brans: o.brans?.slice(0, 60) || null }) });
    if (o.santiye_id) { const l = v.ayarlar.find(a => a.anahtar === 'santiye_carileri')?.deger || {}; await ctx.ayarYaz('santiye_carileri', { ...l, [o.santiye_id]: [...(l[o.santiye_id] || []), c.id] }); }
    D.yeni = false; await ctx.yukle(); ctx.cariAc(c.id, o.santiye_id || '');
  }));
}
/* ---------- Belge kontrolü: resmi giden paranın bordrosu, puantajı ya da faturası var mı ---------- */
function belge(ctx) {
  const v = ctx.veri, l = belgeKontrolu({ hareketler: v.cari_hareketleri.filter(h => !D.santiyeId || h.santiye_id === D.santiyeId), cariler: v.cariler, faturalar: v.faturalar || [], bordro: v.bordro || [], isciler: v.isciler || [], puantaj: v.puantaj || [] }), top = a => l.reduce((t, x) => t + x[a], 0), yok = l.filter(x => x.eksik), bel = l.filter(x => x.belirsiz);
  const git = x => ctx.cariAc(x.cari.id, D.santiyeId);
  return [el('p', { class: 'soluk' }, 'Resmi giden her ödemenin arkasında bir belge olmalı: personel ve taşeron işçisinde bordro, SGK günü ve puantaj; firmada e-fatura veya e-arşiv. Gayri resmi ödemede belge aranmaz.'),
    el('div', { class: 'satir filtre' }, santiyeSec(ctx)),
    el('div', { class: 'izgara' }, sayi(ctx, 'Resmi gidip belgesi eksik', top('eksik'), `${yok.length} cari`), sayi(ctx, 'Resmi mi yazılmamış', top('belirsiz'), `${bel.length} cari`)),
    el('h2', {}, `Resmi ödemesinin belgesi eksik olanlar (${yok.length})`),
    ctx.tablo(['Cari', 'Resmi ödenen', 'Belgeli', 'Belgesi eksik', 'Eksik olan', 'Bekleyen fatura'], yok.map(x => () => [el('b', {}, x.cari.ad), para(x.resmi), para(x.belgeli), el('b', {}, para(x.eksik)), x.nedenler, x.fatura ? `${x.fatura} fatura işlenmemiş` : '—']), { sayisal: [1, 2, 3], bos: 'Eksik belge yok.', tikla: i => git(yok[i]), alt: yok.length ? ['Toplam', para(top('resmi')), para(top('belgeli')), para(top('eksik')), '', ''] : undefined }),
    el('h2', {}, `Resmi mi gayri resmi mi yazılmamış (${bel.length})`),
    ctx.tablo(['Cari', 'Ödeme', 'Tutar (TL)'], bel.map(x => () => [x.cari.ad, String(x.belirsizAdet), para(x.belirsiz)]), { sayisal: [1, 2], bos: 'Hepsi yazılmış.', tikla: i => git(bel[i]) }),
    el('p', { class: 'soluk' }, 'Satıra dokununca carinin ekstresi açılır; "Karşılığı (belge)" sütununda her ödemenin belgesi yazar.')];
}
const ac = (ctx, r) => { if (ctx.veri.cariler.some(c => c.id === r.cariId)) ctx.cariAc(r.cariId, r.santiyeId || ''); };
async function excel(l, t) {
  const wb = new window.ExcelJS.Workbook(), ws = wb.addWorksheet('Cariler', { views: [{ state: 'frozen', ySplit: 1 }] });
  const sut = [['Cari', 32], ['İşi', 20], ['Şantiye', 22], ['Yapılan iş / mal', 18], ['Ödenen', 18], ['Kalan', 18], ['Resmi', 18], ['Gayri resmi', 18], ['Türü boş / slip', 18], ['Son hareket', 13], ['Durum', 17]];
  ws.columns = sut.map(([header, width], i) => ({ header, width, style: i >= 3 && i <= 8 ? { numFmt: '#,##0.00' } : i === 9 ? { numFmt: 'dd.mm.yyyy' } : {} }));
  for (const r of l) ws.addRow([r.ad, r.brans || '', r.santiye, r.isTutar / 100, r.odenen / 100, r.kalan / 100, (r.resmi + r.asgari) / 100, r.gayri / 100, (r.belirsiz + r.slip) / 100, r.son ? new Date(r.son + 'T00:00:00Z') : null, M.DURUMLAR[r.durum][0]]);
  const n = l.length + 1, top = ws.addRow(['TOPLAM', '', '', ...[t.is, t.odenen, t.kalan, t.resmi, t.gayri, t.belirsiz].map((k, i) => ({ formula: `SUBTOTAL(9,${'DEFGHI'[i]}2:${'DEFGHI'[i]}${Math.max(n, 2)})`, result: k / 100 }))]);
  top.font = { bold: true }; ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E5F' } }; });
  if (l.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: n, column: sut.length } };
  await indir('cariler-ozet.xlsx', await wb.xlsx.writeBuffer(), XLSX);
}

/* ---------- Kontrol ---------- */
function kontrol(ctx, bulgu, sorular) {
  const say = k => bulgu.filter(b => b.tur === k).length, l = D.tur === 'soru' ? [] : bulgu.filter(b => !D.tur || b.tur === D.tur);
  const cip = (k, ad, n) => el('button', { type: 'button', class: 'kucuk' + (D.tur === k ? ' secili' : ''), 'aria-pressed': String(D.tur === k), onclick: () => { D.tur = D.tur === k ? '' : k; ctx.ciz(); } }, `${ad} ${n}`);
  const grup = Object.keys(M.KONTROLLER).filter(k => l.some(b => b.tur === k));
  return [
    el('div', { class: 'satir filtre' }, santiyeSec(ctx)),
    el('div', { class: 'satir om-cipler' }, cip('', 'Hepsi', bulgu.length + sorular.length), sorular.length ? cip('soru', 'Cevap bekleyen soru', sorular.length) : null, Object.keys(M.KONTROLLER).filter(say).map(k => cip(k, M.KONTROLLER[k][0], say(k)))),
    !bulgu.length && !sorular.length ? ctx.uyari('y', 'Tutmayan bir yer yok.') : null,
    (!D.tur || D.tur === 'soru') && sorular.length ? [el('h2', {}, `Cevap bekleyen sorular (${sorular.length})`), el('p', { class: 'soluk' }, "Excel'lerde eksik veya çelişkili kalan yerler. Cevabı yazıp kaydedince listeden çıkar; cevap saklanır."), ...sorular.map(s => soruKutu(ctx, s))] : null,
    ...grup.flatMap(k => { const g = l.filter(b => b.tur === k); return [el('h2', {}, `${M.KONTROLLER[k][0]} (${g.length})`), el('p', { class: 'soluk' }, M.KONTROLLER[k][1]),
      ctx.tablo(['Cari', 'Şantiye', 'Tutar (TL)', 'Görünen'], g.map(b => [b.ad, b.santiye, para(b.tutar), b.metin]), { sayisal: [2], tikla: i => ac(ctx, g[i]) })]; })].filter(Boolean).flat();
}
function soruKutu(ctx, s) {
  const gir = el('input', { type: 'text', maxLength: 300, placeholder: 'Cevabınız', 'aria-label': `${s.cari || ''} sorusunun cevabı` });
  const kaydet = async () => {
    if (!gir.value.trim()) return gir.focus();
    const k = M.soruKimlik(s), l = soruOku({ ayarlar: await ctx.S.tabloOku('ayarlar') }).map(x => (M.soruKimlik(x) === k ? { ...x, cevap: gir.value.trim() } : x));   // başka pencerede verilen cevap ezilmesin
    try { await ctx.ayarYaz(M.SORU_AYARI, l); await ctx.yenile(); } catch (e) { alert('Hata: ' + e.message); }
  };
  gir.addEventListener('keydown', e => { if (e.key === 'Enter') kaydet(); });
  return ctx.kutu(el('div', { class: 'satir' }, el('b', {}, s.cari || 'Genel'), el('span', { class: 'soluk' }, s.santiye || ''), s.tutar ? el('span', {}, `${tl(s.tutar)} TL`) : null), el('p', {}, s.metin), el('div', { class: 'satir' }, gir, ctx.btn('Kaydet', kaydet, 'kucuk')));
}

/* ---------- Şantiyeler ---------- */
function santiyeler(ctx, veri) {
  const l = M.santiyeOzeti(veri);
  if (!l.length) return [ctx.uyari('', 'Henüz cari hareketi olan şantiye yok.')];
  return [ctx.tablo(['Şantiye', 'Cari', 'Yapılan iş / mal', 'Ödenen', 'Borcumuz', 'Fazla ödenen', 'Resmi', 'Gayri resmi', 'Vergi ve SGK'], l.map(s => [s.ad, String(s.cariSayisi), para(s.is), para(s.odenen), para(s.borcumuz), para(s.fazla), para(s.resmi), para(s.gayri), para(s.vergi)]),
    { sayisal: [1, 2, 3, 4, 5, 6, 7, 8], tikla: i => { D.santiyeId = l[i].id; D.sekme = 'cariler'; ctx.ciz(); } }),
    ...l.map(s => ctx.kutu(el('h2', {}, s.ad), el('div', { class: 'om-iki' },
      el('div', {}, el('h3', {}, 'Nereye gitti?'), ctx.tablo(['Kalem', 'İş / mal', 'Ödenen'], s.kalemler.slice(0, 12).map(k => [k.ad, para(k.is), para(k.odenen)]), { sayisal: [1, 2] }), s.kalemler.length > 12 ? el('p', { class: 'soluk' }, `ve ${s.kalemler.length - 12} küçük kalem daha`) : null),
      el('div', {}, el('h3', {}, 'Kim ödedi?'), ctx.tablo(['Ödeyen', 'Tutar'], s.odeyenler.slice(0, 12).map(k => [k.ad, para(k.tutar)]), { sayisal: [1] }), el('p', { class: 'soluk' }, 'Germba dışındakiler Germba yerine ödemiştir (virman). Geri ödenenler burada düşülmez.')))))];
}

/* ---------- Paket yükle ---------- */
const DURUM = { yeni: ['Yeni', ''], sor: ['Sorulacak', 's_'], benzer: ['Sitede benzeri var', 's_'], aktarilmis: ['Aktarılmış', 'y'] };
const satirYazi = k => { const s = k.satir; return k.tablo === 'bordro' ? [s.ay, `${s.ad} (asgari)`, s.asgari_tutar] : k.tablo === 'vergi_odemeleri' ? [tr(s.vade), s.aciklama || 'Vergi / SGK', s.ana_tutar] : [tr(s.tarih), [s.alan, s.aciklama].filter(Boolean).join(' · '), s.tutar]; };
function paket(ctx) {
  const giris = el('input', { type: 'file', accept: '.json,application/json', onchange: async e => {
    const d = e.target.files[0]; if (!d) return;
    const r = P.paketOku(await d.text()); e.target.value = '';
    if (r.hata) return alert(r.hata);
    D.paket = { p: r.paket, l: P.paketDurumu(r.paket, ctx.veri) }; D.sonuc = null; ctx.ciz();
  } });
  const ust = [el('p', { class: 'soluk' }, 'Hazırlanan cari paketini (.json) seçin. Önce ne yazılacağı gösterilir; siz "Siteye yaz" demeden hiçbir şey yazılmaz. Aynı paketi ikinci kez yüklerseniz yazılmış kayıtlar tekrar eklenmez.'),
    el('div', { class: 'satir filtre' }, el('label', { class: 'dugme-dosya' }, 'Paket dosyası seç ', giris)), D.sonuc ? ctx.uyari('y', D.sonuc) : null].filter(Boolean);
  if (!D.paket) return ust;
  const { p, l } = D.paket, oz = P.paketOzeti(l), acik = P.acilacaklar(l, p, ctx.veri), bekleyen = l.filter(k => k.durum === 'sor' || k.durum === 'benzer'), yazilmis = l.filter(k => k.durum === 'aktarilmis').length;
  const yaz = l.filter(k => k.secili && k.durum !== 'aktarilmis').length;
  return [...ust, el('h2', {}, p.ad || 'Cari paketi'),
    el('div', { class: 'izgara' }, [['Yazılacak kayıt', yaz], ['Cari hareketi', oz.tablo.cari_hareketleri], ['Bordro satırı', oz.tablo.bordro], ['Vergi ve SGK', oz.tablo.vergi_odemeleri], ['Yapı denetim', oz.tablo.yapi_denetim], ['Açılacak cari', acik.cariler.length], ['Daha önce yazılmış', yazilmis], ['Size sorulan satır', bekleyen.length], ['Açık soru', p.sorular.length]].map(([a, n]) => ctx.kutu(el('div', { class: 'soluk' }, a), el('b', { class: 'om-sayi' }, n.toLocaleString('tr-TR'))))),
    acik.santiyeler.length ? el('p', {}, `Açılacak şantiye: ${acik.santiyeler.map(s => s.ad).join(', ')}`) : null,
    el('div', { class: 'satir' }, D.suruyor ? el('b', { role: 'status', id: 'om-ilerleme' }, D.suruyor) : ctx.btn(yaz ? `${yaz.toLocaleString('tr-TR')} kaydı siteye yaz` : 'Yazılacak yeni kayıt yok', () => yaz && paketYaz(ctx), 'ana'), D.suruyor ? null : ctx.btn('Paketi kapat', () => { D.paket = null; ctx.ciz(); }, 'kucuk')),
    bekleyen.length ? [el('h2', {}, `Size sorulan satırlar (${bekleyen.length})`), el('p', { class: 'soluk' }, 'Bunlar işaretlenmeden yazılmaz. Ayrı bir ödemeyse işaretleyin, aynı ödemeyse boş bırakın.'),
      ctx.tablo(['Yaz', 'Cari', 'Tarih', 'Açıklama', 'Tutar (TL)', 'Neden soruluyor'], bekleyen.map(k => { const [t, a, n] = satirYazi(k); return [el('input', { type: 'checkbox', checked: k.secili, 'aria-label': `${k.cari || ''} ${t} yazılsın`, onchange: e => { k.secili = e.target.checked; ctx.ciz(); } }), `${k.cari || '—'} (${k.santiye})`, t, a, tl(n), k.neden]; }), { sayisal: [4] })] : null,
    el('h2', {}, 'Cari cari yazılacaklar'), el('p', { class: 'soluk' }, "Kalanı kendi Excel'inizle karşılaştırın; sitedeki eski kayıtlar bu tabloya dahil değildir."),
    ctx.tablo(['Şantiye', 'Cari', 'Kayıt', 'Yapılan iş / mal', 'Ödenen', 'Kalan'], oz.cariler.map(r => [r.santiye, r.cari, String(r.adet), para(r.is), para(r.odenen), el('b', {}, para(r.kalan))]), { sayisal: [2, 3, 4, 5] }),
    p.sorular.length ? el('details', {}, el('summary', {}, `Paketle gelecek ${p.sorular.length} soru (Kontrol sekmesine eklenir)`), el('ul', {}, p.sorular.map(s => el('li', {}, el('b', {}, s.cari ? `${s.cari}: ` : ''), s.metin)))) : null].flat().filter(Boolean);
}
async function paketYaz(ctx) {
  const { p, l } = D.paket, { S } = ctx, n = l.filter(k => k.secili && k.durum !== 'aktarilmis').length, acik = P.acilacaklar(l, p, ctx.veri);
  if (D.suruyor || !confirm(`${n.toLocaleString('tr-TR')} kayıt siteye yazılacak.${acik.cariler.length ? `\n${acik.cariler.length} yeni cari açılacak.` : ''}${acik.santiyeler.length ? `\nYeni şantiye: ${acik.santiyeler.map(s => s.ad).join(', ')}` : ''}\n\nDevam edilsin mi?`)) return;
  const ilerle = m => { D.suruyor = m; const k = document.getElementById('om-ilerleme'); if (k) k.textContent = m; };
  let yazilan = 0, vardi = 0, sorun = null; ilerle('Şantiye ve cariler açılıyor…'); ctx.ciz();
  try {
    const san = [...ctx.veri.santiyeler, ...(acik.santiyeler.length ? await S.ekle('santiyeler', acik.santiyeler) : [])], car = [...ctx.veri.cariler];
    for (const c of acik.cariler) car.push(...await S.ekle('cariler', [c]));   // alanları farklı satırlar tek istekte gitmez
    for (const [t, sat] of P.yazilacak(l, { santiyeler: san, cariler: car })) for (const grup of ayniAlanlar(sat)) for (let i = 0; i < grup.length; i += 100) {
      const parca = grup.slice(i, i + 100);
      try { yazilan += (await S.ekle(t, parca)).length; } catch (e) {
        if (!/duplicate|23505|unique/i.test(e.message)) throw e;
        for (const s of parca) try { await S.ekle(t, [s]); yazilan++; } catch (e2) { if (!/duplicate|23505|unique/i.test(e2.message)) throw e2; vardi++; }
      }
      ilerle(`${(yazilan + vardi).toLocaleString('tr-TR')} / ${n.toLocaleString('tr-TR')} kayıt yazıldı…`);
    }
    if (p.sorular.length) await ctx.ayarYaz(M.SORU_AYARI, M.soruBirlestir(soruOku({ ayarlar: await S.tabloOku('ayarlar') }), p.sorular));
  } catch (e) { sorun = e.message; }
  D.suruyor = null; await ctx.yenile();
  D.paket.l = P.paketDurumu(p, ctx.taze().veri);
  D.sonuc = sorun ? null : `${yazilan.toLocaleString('tr-TR')} kayıt yazıldı${vardi ? `, ${vardi} kayıt zaten vardı` : ''}.`;
  if (sorun) alert(`Yarıda kaldı: ${yazilan} kayıt yazıldı. Nedeni: ${sorun}\n\nPaketi yeniden yazdırabilirsiniz; yazılmış olanlar tekrar eklenmez.`);
  ctx.ciz();
}
/* PostgREST toplu eklemede bütün satırlar aynı sütunları taşımalıdır; eksik sütun varsayılan yerine boş yazılırdı */
export function ayniAlanlar(l) { const m = new Map(); for (const x of l) { const a = Object.keys(x).sort().join(); if (!m.has(a)) m.set(a, []); m.get(a).push(x); } return [...m.values()]; }
