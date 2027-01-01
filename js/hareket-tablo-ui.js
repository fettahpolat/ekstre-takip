/* Hareketler tablosu sayfası (Excel gibi): süz, sırala, hücreye yaz, topluca doldur, geri al. Kurallar js/hareket-tablo.js'te.
   Değişiklik önce ekranda görünür, sonra sırayla veritabanına yazılır; yazılamazsa liste kayıtlı hâline döner ve söylenir.
   Sayfa durumu (süzgeç, seçim, geri alma listesi) modüldedir: ciz() sayfayı yeniden kursa da kaybolmaz. */
import { el, tl } from './dom.js';
import { AYLAR, GERMBA, sayiCoz } from './defter.js';
import { turet } from './cari.js';
import { kapaliMi } from './ay-kapanis.js';
import { GIDER_KATEGORILERI } from './santiye-hesap.js';
import { indir } from './excel.js';
import * as H from './hareket-tablo.js';

const SUT = H.SUTUNLAR, SU = H.SUTUN, SAYI = new Intl.NumberFormat('tr-TR'), iki = n => String(n).padStart(2, '0'), para = k => tl(k / 100);
const simge = d => { const u = 'http://www.w3.org/2000/svg', s = document.createElementNS(u, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); for (const x of [].concat(d)) { const p = document.createElementNS(u, 'path'); p.setAttribute('d', x); s.append(p); } return s; };
const I = { kilit: ['M6 11h12v9H6z', 'M9 11V8a3 3 0 0 1 6 0v3'], huni: 'M4 5h16l-6 8v6l-4-2v-4z', asagi: 'm7 10 5 5 5-5', artan: 'M12 19V5m-5 5 5-5 5 5', azalan: 'M12 5v14m-5-5 5 5 5-5', x: 'M6 6l12 12M18 6 6 18', arti: 'M12 5v14M5 12h14', geri: ['M9 14 4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'], ileri: ['m15 14 5-5-5-5', 'M20 9H10a6 6 0 0 0 0 12h3'], indir: 'M12 4v11m-5-4 5 5 5-5M5 20h14' };
const CT = /Mac|iP/.test(navigator.platform || '') ? 'Cmd' : 'Ctrl';
const dar = () => matchMedia('(max-width:640px)').matches;

/* ---------- Durum ---------- */
let ctx = null, kok = null, A = null, K = new Map(), gor = [], sirketId;
let F = H.bosSuzgec(), secili = new Set(), sonSecilen = null, akt = { r: null, a: 'tarih' }, duz = null, secKip = false, kartSayi = 60, yer = null;
let gec = [], ilr = [], taslak = {}, sonEklenen = null, adSor = false, bellek = {}, hata = null;
let kuyruk = Promise.resolve(), bekleyen = 0, nesil = 0, surum = 0, yenidenOku = false;   // yazmalar sırayla gider; nesil: hata olunca sıradakiler atlanır
const $ = ad => kok?.querySelector('#ht-' + ad);
const acikMi = () => !!kok?.isConnected;
const kapanislar = () => ctx.veri.ay_kapanislari;
const kilit = (r, ad) => H.kilit(r, ad, { A, kapanislar: kapanislar() });
const ayKapali = (santiye, tarih) => !!santiye && !!tarih && kapaliMi(kapanislar(), santiye, tarih);
const yazilamaz = (santiye, tarih) => (ayKapali(santiye, tarih) ? H.ayKapaliMesaj(A, santiye, tarih) : null);
const benzersiz = l => [...new Set(l.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
/* Liste sütunlarının önerileri (ad olarak) */
const degerler = ad => (bellek[ad] ||= ad === 'santiye' ? A.santiyeler.map(x => x.ad) : ad === 'cari' ? A.cariSecenek.map(x => x.ad)
  : benzersiz([...(ad === 'kategori' ? GIDER_KATEGORILERI : ad === 'odeyen' ? [GERMBA] : []), ...[...K.values()].map(r => r[ad])]).filter(x => ad !== 'kategori' || !H.defterTuru({ kategori: x })));
const coz = (ad, m) => H.coz(ad, m, { A, yil: F.yil || (sonEklenen?.tarih || ctx.donemGunu).slice(0, 4), degerler: ['odeyen', 'alan', 'kategori', 'blok'].includes(ad) ? degerler(ad) : [] });

function veriAl() {
  A = H.adlar(ctx.veri); bellek = {};
  K = H.satirlar(ctx.veri.cari_hareketleri, turet(ctx.veri));
  for (const id of [...secili]) if (!K.has(id)) secili.delete(id);
}

/* ---------- Sayfa ---------- */
export function sayfa(c) {
  ctx = c;
  const v = ctx.veri, eski = ['v4Yok', 'v5Yok', 'v11Yok', 'v16Yok', 'v28Yok'].some(x => v[x]);
  if (eski) return [el('h1', {}, 'Hareketler tablosu'), ctx.uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), 'Bu sayfa için supabase/migrations klasöründeki 004, 005, 011, 016 ve 028 çalıştırılmış olmalı.')];
  const sirket = ctx.S.aktifSirket()?.id ?? null;
  if (sirketId !== undefined && sirketId !== sirket) { F = H.bosSuzgec(); gec = []; ilr = []; taslak = {}; sonEklenen = null; yer = null; }
  sirketId = sirket; duz = null; acik = null; olcer?.disconnect();
  const ilk = !yer; secili = new Set(); secKip = false; veriAl();
  const dugme = (id, sinif, ad, ic, f) => el('button', { type: 'button', id: 'ht-' + id, class: sinif, title: ad, 'aria-label': ad, onclick: f }, ic);
  kok = el('section', { class: 'ht' },
    el('div', { class: 'baslik' }, el('h1', {}, 'Hareketler tablosu'), el('span', { class: 'durum', id: 'ht-durum', role: 'status' }), el('span', { class: 'bosluk' }),
      el('input', { class: 'ara', id: 'ht-ara', type: 'search', placeholder: 'Bütün sütunlarda ara', 'aria-label': 'Bütün sütunlarda ara', autocomplete: 'off', value: F.ara, oninput: e => { clearTimeout(aramaSaati); aramaSaati = setTimeout(() => { F.ara = e.target.value.trim(); suz(); }, 160); } }),
      el('select', { id: 'ht-yil', class: 'mas', 'aria-label': 'Yıl', onchange: e => { F.yil = e.target.value; suz({ son: sonaMi() }); } }),
      dugme('geri', '', 'Geri al', simge(I.geri), geriAl), dugme('ileri', 'mas', 'Yinele', simge(I.ileri), yinele),
      dugme('excel', 'mas', "Görünen satırları Excel'e indir", [simge(I.indir), "Excel'e indir"], excelIndir), dugme('yardim', '', 'Nasıl kullanılır?', [el('span', { class: 'mas' }, 'Nasıl kullanılır?'), el('span', { class: 'tel' }, 'Yardım')], yardim)),
    el('div', { id: 'ht-gorunumler', role: 'group', 'aria-label': 'Görünümler' }),
    el('div', { class: 'telarac tel' }, dugme('telsuz', '', 'Süz ve sırala', 'Süz', telSuz), dugme('telsec', '', 'Satır seç', 'Seç', () => { secKip = !secKip; if (!secKip) secili.clear(); ciz(); }), dugme('telexcel', '', "Excel'e indir", 'Excel', excelIndir)),
    el('div', { id: 'ht-cipler' }), el('div', { id: 'ht-toplu', hidden: true }),
    el('div', { id: 'ht-kap', tabIndex: 0, role: 'grid', 'aria-label': 'Hareketler tablosu', onkeydown: tus, onmousedown: tikla, onpaste: yapistirOlayi }),
    el('div', { id: 'ht-alt' }), dugme('arti', 'ana tel', 'Yeni hareket', simge(I.arti), () => formAc(null)));
  $('kap').addEventListener('scroll', kaydi, { passive: true });
  olaylariKur();
  const [b, k] = [kok, yer];
  queueMicrotask(() => {   // ciz() sayfayı yerine koyduktan sonra: genişlik ancak o zaman bilinir
    if (kok !== b) return;
    genislik = $('kap').clientWidth; tabloKur(); suz({ son: ilk && sonaMi() });
    if (k) { $('kap').scrollTop = k.y; $('kap').scrollLeft = k.x; pencere(); } else yerAl();
    olcer = new ResizeObserver(() => { if (kok !== b) return; const kap = $('kap'), g = kap.clientWidth; if (!g || g === genislik) return pencere(); if (duz) return; genislik = g; const y = kap.scrollTop; tabloKur(); ciz(); kap.scrollTop = y; pencere(); });
    olcer.observe($('kap'));
  });
  return [kok];
}
let olcer = null, genislik = 0, aramaSaati, yatay = 0, kuruldu = false;
const sonaMi = () => F.sira[0] === 'tarih' && F.sira[1] > 0;
const yerAl = () => { const k = $('kap'); yer = { y: k.scrollTop, x: k.scrollLeft }; };
function kaydi() {
  const kap = $('kap'); pencere(); yerAl(); if (duz?.ops.length) oneriCiz();
  if (kap.scrollLeft !== yatay) { yatay = kap.scrollLeft; if (acik && !dar()) kapat(); }
}
function olaylariKur() {
  if (kuruldu) return; kuruldu = true;
  document.addEventListener('mousedown', e => { if (acik && !acik.n.contains(e.target) && !e.target.closest('[data-sut]')) kapat(); });
  document.addEventListener('keydown', e => {
    if (!acikMi()) return;
    if (e.key === 'Escape' && acik) return kapat(true);
    if (!(e.ctrlKey || e.metaKey) || duz || (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox')) return;
    const t = e.key.toLowerCase(); if (t === 'z') { e.preventDefault(); e.shiftKey ? yinele() : geriAl(); } else if (t === 'y') { e.preventDefault(); yinele(); }
  });
  addEventListener('beforeunload', e => { if (bekleyen || (acikMi() && (duz || Object.keys(taslak).length))) e.preventDefault(); });   // pencereli görünüm de buna bakar (js/pencere-bag.js mesgulMu)
}

/* ---------- Listeyi kurma ---------- */
const uyar = (r, haric) => H.uyar(r, F, { A, haric });
/* Düzeltilen satır süzgece uymasa da yerinde kalır; "Listeyi yenile" denince gider (Excel'deki gibi). */
function suz({ son } = {}) {
  gor = H.sirala([...K.values()].filter(r => uyar(r)), F.sira, A).map(r => r.id);
  for (const id of [...secili]) if (!gor.includes(id)) secili.delete(id);
  kartSayi = 60; satirSil(); ciz();
  const kap = $('kap'); kap.scrollTop = !dar() && son ? kap.scrollHeight : 0; pencere();
}

/* ---------- Yazma, geri alma ---------- */
/* degisim: [{ id, eski: kayıt | null, yeni: kayıt | null }]. Veritabanı işlemleri aynı ters alma fonksiyonundan çıkar. */
function uygula(ad, degisim, yineleme) {
  if (!degisim.length) return false;
  const p = H.tersi(degisim.map(d => ({ id: d.id, eski: d.yeni, yeni: d.eski })), id => K.get(id)?.h);
  if (p.catisma) { bildir('Bu satırlar bu arada başka yerde değişmiş. Yeni bilgi silinmesin diye işlem yapılmadı.'); return false; }
  gec.push({ ad, degisim }); if (!yineleme) ilr = [];
  ekranaYaz(degisim); sirayaKoy(p); return true;
}
function ekranaYaz(degisim) {
  const l = ctx.veri.cari_hareketleri, sira = new Map(l.map((h, i) => [h.id, i])), eklenen = [], giden = new Set();
  for (const { id, yeni } of degisim) {
    if (!yeni) { giden.add(id); K.delete(id); secili.delete(id); continue; }
    const r = H.satirYap(yeni); if (!K.has(id) && uyar(r)) eklenen.push(id);
    K.set(id, r); if (sira.has(id)) l[sira.get(id)] = yeni; else l.push(yeni);
  }
  if (giden.size) ctx.veri.cari_hareketleri = l.filter(h => !giden.has(h.id));
  bellek = {};
  if (giden.size || eklenen.length) { gor = gor.filter(id => K.has(id)); if (eklenen.length) gor = H.sirala([...gor, ...eklenen].map(id => K.get(id)), F.sira, A).map(r => r.id); }
  satirSil(); ciz();
}
function sirayaKoy(p) {
  const n = nesil, T = 'cari_hareketleri', { S } = ctx; bekleyen++; surum++; hata = null; durumCiz();
  kuyruk = kuyruk.then(async () => {
    if (n !== nesil) return;
    for (const g of p.guncelle) await (g.idler.length === 1 ? S.guncelle(T, g.idler[0], g.alanlar) : S.topluGuncelle(T, g.idler, g.alanlar));
    if (p.ekle.length) await S.ekle(T, p.ekle);
    for (const id of p.sil) await S.sil(T, id);
  }).catch(async e => {
    nesil++; gec = []; ilr = []; yenidenOku = bekleyen > 1;   // sırada yeni iş varsa bitince liste bir kez daha okunur
    hata = `Kaydedilemedi: ${e.message}`;
    try { await ctx.yukle(); hata += ' Liste kayıtlı hâline döndü.'; } catch { hata += ' Bağlantı gelince sayfayı yenileyin; ekrandaki son değişiklik kayıtlı değil.'; return; }
    if (acikMi()) tazele();
  }).finally(() => { bekleyen--; if (acikMi()) { durumCiz(); dugmeler(); } if (!bekleyen && (ctx.cokPencere || yenidenOku)) { yenidenOku = false; digerleriYenile(); } });
}
/* Pencereli görünüm: öbür pencereler yeni veriyi ancak yukle() ile alır. Ard arda yazarken her hücrede bütün veri okunmasın. */
let yenilemeSaati;
function digerleriYenile() {
  clearTimeout(yenilemeSaati);
  yenilemeSaati = setTimeout(async () => { if (bekleyen) return; const s = surum; try { await ctx.yukle(); } catch { return; } if (s === surum && acikMi() && !duz) tazele(); }, 1200);
}
function tazele() { const kap = $('kap'), y = kap.scrollTop; veriAl(); gor = gor.filter(id => K.has(id)); const var_ = new Set(gor), yeni = [...K.values()].filter(r => !var_.has(r.id) && uyar(r)); if (yeni.length) gor = H.sirala([...gor.map(id => K.get(id)), ...yeni], F.sira, A).map(r => r.id); satirSil(); ciz(); kap.scrollTop = y; pencere(); }
function geriAl() {
  const i = gec.pop(); if (!i) return; const g = gec, t = i.degisim.map(d => ({ id: d.id, eski: d.yeni, yeni: d.eski }));
  gec = []; const il = ilr, oldu = uygula(i.ad, t, true); gec = g;
  if (!oldu) { dugmeler(); return; }
  ilr = [...il, i]; dugmeler(); gosterSatir(i.degisim[0].id); bildir(`Geri alındı: ${i.ad}`);
}
function yinele() { const i = ilr.pop(); if (!i) return; if (uygula(i.ad, i.degisim, true)) { gosterSatir(i.degisim[0].id); bildir(`Yinelendi: ${i.ad}`); } else dugmeler(); }
const durumCiz = () => { const d = $('durum'); if (!d) return; d.className = 'durum' + (hata ? ' hatali' : ''); d.textContent = hata || (bekleyen ? 'Kaydediliyor…' : ''); };
let bildirimSaati;
function bildir(m, dugme) {   // dugme: true = Geri al, [ad, işlev] = başka eylem
  $('bildirim')?.remove(); clearTimeout(bildirimSaati); if (!kok) return;
  const [ad, f] = dugme === true ? ['Geri al', geriAl] : dugme || [], b = el('div', { id: 'ht-bildirim', role: 'status' }, el('span', {}, m), ad ? el('button', { type: 'button', onclick: () => { b.remove(); f(); } }, ad) : null);
  kok.append(b); bildirimSaati = setTimeout(() => b.remove(), ad ? 7000 : 4500);
}
const kilitBildir = (r, m) => bildir(m, ctx.veri.cariler.some(c => c.id === r.cari) ? ['Carisini aç', () => ctx.cariAc(r.cari, r.santiye)] : null);
function hucreYaz(r, ad, deger, alt) {
  const yeni = { ...r.h, ...H.alanlar(r, ad, deger, alt) };
  if (Object.keys(yeni).every(k => (yeni[k] ?? null) === (r.h[k] ?? null))) return;
  if (uygula(`${SU[ad].etiket} düzeltmesi`, [{ id: r.id, eski: r.h, yeni }]) && ad === 'kategori' && deger && H.odemeMi(r.tur)) bildir(`Kategori yazıldı. Bu satır artık Ortak gider sayfasında da "${deger}" altında görünür.`, true);
}
/* Listede olmayan cari ancak sorulunca açılır: yazım hatası ikinci bir cari doğurmasın */
async function cariAcSor(ad, santiye) {
  if (!confirm(`"${ad}" adında cari yok. Yeni cari olarak açılsın mı?`)) return null;
  const [c] = await ctx.S.ekle('cariler', { ad }); ctx.veri.cariler.push(c);
  if (santiye) await ctx.santiyeCariEkle(santiye, c.id);
  A = H.adlar(ctx.veri); bellek = {}; return c.id;
}
const dene = async f => { try { return await f(); } catch (e) { hata = `Kaydedilemedi: ${e.message}`; durumCiz(); return null; } };

/* ---------- Tablo: yalnız ekrandaki satırlar çizilir, binlerce satırda da akıcı kalır ---------- */
const BOY = 34, noG = [38, 52]; let govde, yeniSatir, cizili = new Map(), don = 0;
function tabloKur() {
  const kap = $('kap'); kap.replaceChildren(); cizili.clear(); govde = yeniSatir = null;
  if (dar()) { kap.append(el('div', { id: 'ht-kartlar' })); return; }
  const W = kap.clientWidth, top = noG[0] + noG[1] + SUT.reduce((a, s) => a + s.g, 0), fazla = Math.max(0, W - top); don = W >= 1000 ? 3 : 0;
  const ic = el('div', { id: 'ht-ic' });
  ic.style.setProperty('--sut', [...noG, ...SUT.map(s => (s.ad === 'aciklama' ? s.g + fazla : s.g))].map(x => x + 'px').join(' ')); ic.style.width = top + fazla + 'px';
  govde = el('div', { id: 'ht-govde' }); yeniSatir = el('div', { id: 'ht-yeni', class: 'sr', role: 'row' });
  ic.append(el('div', { class: 'sr bas', role: 'row' }), govde, yeniSatir); kap.append(ic);
}
const sol = i => (i === 0 ? 0 : i === 1 ? noG[0] : noG[0] + noG[1] + SUT.slice(0, i - 2).reduce((a, s) => a + s.g, 0));
const yapis = (n, i) => { if (don && i < 2 + don) { n.classList.add('don'); n.style.left = sol(i) + 'px'; if (i === 1 + don) n.classList.add('son-don'); } return n; };
function basliklar() {
  const b = kok.querySelector('.bas'); if (!b) return;
  const hepsi = gor.length && secili.size === gor.length, kutu = el('input', { type: 'checkbox', checked: !!hepsi, 'aria-label': 'Görünen bütün satırları seç', onchange: e => { secili = new Set(e.target.checked ? gor : []); satirSil(); ciz(); } });
  kutu.indeterminate = secili.size > 0 && !hepsi;
  b.replaceChildren(yapis(el('div', { class: 'no' }, kutu), 0), yapis(el('div', { class: 'no' }, 'No'), 1), ...SUT.map((s, i) => yapis(el('div', { class: s.tip === 'para' ? 'p' : '', role: 'columnheader' },
    el('button', { type: 'button', 'data-sut': s.ad, class: F.sut[s.ad] ? 'acik' : '', title: s.ipucu || `${s.etiket}: sırala ve süz`, 'aria-haspopup': 'dialog', onclick: e => suzgecAc(s, e.currentTarget) }, el('span', {}, s.etiket), F.sira[0] === s.ad ? simge(F.sira[1] > 0 ? I.artan : I.azalan) : null, simge(F.sut[s.ad] ? I.huni : I.asagi))), i + 2)));
}
function satirSil() { if (duz && duz.r !== 'yeni') { duz = null; kapatOneri(); } for (const n of cizili.values()) n.remove(); cizili.clear(); }
const bosMu = (r, ad) => !r[ad] && !r.kilitli && (ad === 'fatura' || ad === 'sekil') && H.odemeMi(r.tur);
function satirCiz(id, i) {
  const r = K.get(id), kapali = ayKapali(r.santiye, r.tarih), tam = kilit(r), n = el('div', { class: 'sr' + (tam ? ' kilit' : '') + (secili.has(id) ? ' secili' : ''), role: 'row', 'data-r': id });
  n.style.top = i * BOY + 'px';
  n.append(yapis(el('div', { class: 'no' }, el('input', { type: 'checkbox', checked: secili.has(id), tabIndex: -1, 'aria-label': `${i + 1}. satırı seç`, onclick: e => satirSec(id, e.target.checked, e.shiftKey) })), 0),
    yapis(el('div', { class: 'no', title: tam || (kapali ? 'Kapalı ay' : null) }, String(i + 1), tam || kapali ? simge(I.kilit) : null), 1),
    ...SUT.map((s, j) => {
      const m = H.goster(s.ad, r, A), bos = bosMu(r, s.ad);
      return yapis(el('div', { role: 'gridcell', 'data-a': s.ad, class: [s.tip === 'para' ? 'p' : '', !tam && kilit(r, s.ad) ? 'kh' : '', bos ? 'bos' : '', akt.r === id && akt.a === s.ad ? 'aktif' : ''].join(' ').trim(), title: m.length > 14 ? m : null }, bos ? 'boş' : m), j + 2);
    }));
  return n;
}
function pencere() {
  if (dar() || !govde) return;
  const kap = $('kap'), b = Math.max(0, Math.floor(kap.scrollTop / BOY) - 8), s = Math.min(gor.length, Math.ceil((kap.scrollTop + kap.clientHeight) / BOY) + 8), kalacak = new Set(gor.slice(b, s));
  if (duz && duz.r !== 'yeni') kalacak.add(duz.r);
  for (const [id, n] of cizili) if (!kalacak.has(id)) { n.remove(); cizili.delete(id); }
  for (let i = b; i < s; i++) if (!cizili.has(gor[i])) { const n = satirCiz(gor[i], i); cizili.set(gor[i], n); govde.append(n); }
}
/* En alttaki boş satır: şantiye, cari ve ödeyen süzgeçten, yoksa son eklenen satırdan hazır gelir. Resmi / gayri hazır gelmez. */
function onDeger() {
  const s0 = sonEklenen, o = { tarih: s0?.tarih || ctx.donemGunu, tur: s0?.tur || 'odeme', santiye: s0?.santiye || (A.santiyeler.length === 1 ? A.santiyeler[0].id : null), odeyen: s0?.odeyen || GERMBA };
  for (const s of SUT) { const v = F.sut[s.ad]?.v; if (v?.length === 1 && v[0] && v[0] !== 'asgari') o[s.ad] = v[0]; }
  if (!H.odemeMi(taslak.tur || o.tur)) o.odeyen = null;
  return o;
}
const yeniDegerler = () => { const o = { ...onDeger(), ...taslak }; if (!('cari' in taslak)) o.alt = null; return o; };
const taslakVar = () => Object.keys(taslak).length > 0;
const yeniYazi = (ad, o) => (ad === 'cari' && o.yeniCari ? `${o.yeniCari} (yeni)` : H.goster(ad, { asgari: false, ...Object.fromEntries(SUT.map(s => [s.ad, null])), ...o }, A));
function yeniCiz() {
  if (!yeniSatir || dar() || duz?.r === 'yeni') return;
  const o = yeniDegerler();
  yeniSatir.replaceChildren(yapis(el('div', { class: 'no' }), 0), yapis(el('div', { class: 'no' }, taslakVar() ? el('button', { type: 'button', title: 'Satırı ekle', 'aria-label': 'Satırı ekle', onclick: () => yeniEkle() }, simge(I.arti)) : simge(I.arti)), 1),
    ...SUT.map((s, j) => { const m = yeniYazi(s.ad, o); return yapis(el('div', { role: 'gridcell', 'data-a': s.ad, class: [s.tip === 'para' ? 'p' : '', m ? (s.ad in taslak ? '' : 'hazir') : 'ipucu', akt.r === 'yeni' && akt.a === s.ad ? 'aktif' : ''].join(' ').trim() }, m || (s.ad === 'cari' ? 'Yeni satır: cari yaz' : s.ad === 'tutar' ? 'tutar' : '')), j + 2); }));
}
const ad = s => SU[s].etiket.replace(' (TL)', '').toLocaleLowerCase('tr');
/* Kaydı veritabanına verilecek hâle getirir; kapalı ay, yeni cari ve aynı kayıt sorularını sorar. Döner: kayıt veya null */
async function kaydiHazirla(o) {
  const { eksik } = H.yeniKayit(o);
  if (eksik.length) return { eksik };
  const k = yazilamaz(o.santiye, o.tarih); if (k) return { hata: k + ' Yeni satır da eklenmez.', alan: 'tarih' };
  if (o.yeniCari) { const id = await dene(() => cariAcSor(o.yeniCari, o.santiye)); if (!id) return { hata: 'Cari seçilmeden satır eklenmez.', alan: 'cari' }; o = { ...o, cari: id, alt: null, yeniCari: null }; if (taslak.yeniCari) taslak = { ...taslak, cari: id, alt: null, yeniCari: null }; }
  const { kayit } = H.yeniKayit(o), b = H.benzer(K, kayit);
  if (b && !confirm(`${H.trTarih(b.tarih)} tarihli, ${A.cari(b.cari)}, ${para(b.tutar)} TL aynı kayıt zaten var. Yine de eklensin mi?`)) return { hata: 'Satır eklenmedi.', alan: 'cari' };
  return { kayit: { ...kayit, id: crypto.randomUUID(), olusturma: new Date().toISOString() } };
}
let ekleniyor = false;
async function yeniEkle() {
  if (ekleniyor) return; ekleniyor = true;
  try {
    const h = await kaydiHazirla(yeniDegerler());
    if (h.eksik) { sec('yeni', h.eksik[0]); return bildir(`Satırı eklemek için ${h.eksik.map(ad).join(' ve ')} gerekli.`); }
    if (h.hata) { sec('yeni', h.alan); return bildir(h.hata); }
    taslak = {}; if (!eklendi(h.kayit)) return;
    sec('yeni', 'cari', true);
  } finally { ekleniyor = false; }
}
function eklendi(kayit) {
  sonEklenen = H.satirYap(kayit); if (!uygula('Yeni satır', [{ id: kayit.id, eski: null, yeni: kayit }])) return false;
  const g = gor.includes(kayit.id); if (g) gosterSatir(kayit.id, true);
  bildir(`Eklendi: ${H.goster('cari', sonEklenen, A)}, ${para(sonEklenen.tutar)} TL${g ? '' : '. Açık süzgece uymadığı için listede görünmüyor'}`, true); return true;
}
function gosterSatir(id, parla) {
  const i = gor.indexOf(id); if (i < 0 || dar()) return;
  const kap = $('kap'), ust = i * BOY; if (ust < kap.scrollTop || ust + BOY > kap.scrollTop + kap.clientHeight - 80) kap.scrollTop = Math.max(0, ust - kap.clientHeight / 2 + 60);
  pencere(); if (parla) cizili.get(id)?.classList.add('yeniden');
}

/* ---------- Seçim ve klavye ---------- */
function satirSec(id, durum, aralik) {
  const yaz = x => (durum ? secili.add(x) : secili.delete(x));
  if (aralik && sonSecilen && gor.includes(sonSecilen)) { const [a, b] = [gor.indexOf(sonSecilen), gor.indexOf(id)].sort((x, y) => x - y); for (let i = a; i <= b; i++) yaz(gor[i]); } else yaz(id);
  sonSecilen = id; satirSil(); ciz();
}
const hucre = (r, a) => (r === 'yeni' ? yeniSatir : cizili.get(r))?.querySelector(`[data-a="${a}"]`);
function sec(r, a, sessiz) {
  if (dar()) return;
  hucre(akt.r, akt.a)?.classList.remove('aktif'); akt = { r, a };
  const kap = $('kap');
  if (r !== 'yeni' && !sessiz) { const u = gor.indexOf(r) * BOY; if (u < kap.scrollTop) kap.scrollTop = u; else if (u + BOY > kap.scrollTop + kap.clientHeight - 76) kap.scrollTop = u + BOY - kap.clientHeight + 76; pencere(); }
  const h = hucre(r, a); if (!h) return; h.classList.add('aktif');
  if (!h.classList.contains('don')) { const s = don ? sol(2 + don) : 0, x = h.offsetLeft; if (x - s < kap.scrollLeft) kap.scrollLeft = x - s; else if (x + h.offsetWidth > kap.scrollLeft + kap.clientWidth) kap.scrollLeft = x + h.offsetWidth - kap.clientWidth; }
  kap.focus({ preventScroll: true });
}
function komsu(r, a, dr, dc) {
  const n = gor.length; let i = r === 'yeni' ? n : gor.indexOf(r), j = SUT.findIndex(s => s.ad === a) + dc;
  if (j >= SUT.length) { j = 0; i++; } else if (j < 0) { j = SUT.length - 1; i--; }
  i = Math.max(0, Math.min(n, i + dr)); return [i === n ? 'yeni' : gor[i], SUT[j].ad];
}
function tus(e) {
  const mod = e.ctrlKey || e.metaKey, kap = $('kap');
  if (duz || dar() || e.target !== kap) return;
  if (!akt.r || (akt.r !== 'yeni' && !gor.includes(akt.r))) { if (/^(Arrow|Enter|F2)/.test(e.key)) { e.preventDefault(); sec(gor[Math.floor(kap.scrollTop / BOY)] || 'yeni', akt.a); } return; }
  const git = (dr, dc) => { e.preventDefault(); sec(...komsu(akt.r, akt.a, dr, dc)); }, sayfa = Math.max(1, Math.floor(kap.clientHeight / BOY) - 4);
  if (e.key === 'ArrowDown') mod ? (e.preventDefault(), sec('yeni', akt.a)) : git(1, 0);
  else if (e.key === 'ArrowUp') mod && gor.length ? (e.preventDefault(), sec(gor[0], akt.a)) : git(-1, 0);
  else if (e.key === 'ArrowRight') git(0, 1); else if (e.key === 'ArrowLeft') git(0, -1);
  else if (e.key === 'PageDown') git(sayfa, 0); else if (e.key === 'PageUp') git(-sayfa, 0);
  else if (e.key === 'Tab') { if (akt.r === 'yeni' && !e.shiftKey && akt.a === 'aciklama') { if (taslakVar()) { e.preventDefault(); yeniEkle(); } } else git(0, e.shiftKey ? -1 : 1); }
  else if (e.key === 'Escape') { if (akt.r === 'yeni' && taslakVar()) { taslak = {}; yeniCiz(); } else if (secili.size) { secili.clear(); satirSil(); ciz(); } }
  else if (e.key === 'Enter' && akt.r === 'yeni' && taslakVar() && !H.yeniKayit(yeniDegerler()).eksik.length) { e.preventDefault(); yeniEkle(); }
  else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); basla(akt.r, akt.a); }
  else if (e.key === ' ' && e.shiftKey && !mod && akt.r !== 'yeni') { e.preventDefault(); satirSec(akt.r, !secili.has(akt.r)); }
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    if (akt.r === 'yeni') { taslak[akt.a] = null; if (akt.a === 'cari') taslak.yeniCari = taslak.alt = null; return yeniCiz(); }
    const r = K.get(akt.r), k = kilit(r, akt.a); if (k) return kilitBildir(r, k);
    if (SU[akt.a].zorunlu) return bildir(`${SU[akt.a].etiket} boş bırakılamaz. Satırı silmek için soldaki kutuyu işaretleyin.`);
    hucreYaz(r, akt.a, null);
  }
  else if (mod && e.key.toLowerCase() === 'c') { e.preventDefault(); kopyala(secili.size ? tsv(gor.filter(id => secili.has(id)).map(id => K.get(id))) : akt.r === 'yeni' ? yeniYazi(akt.a, yeniDegerler()) : H.goster(akt.a, K.get(akt.r), A), secili.size ? `${SAYI.format(secili.size)} satır kopyalandı, Excel'e yapıştırabilirsiniz.` : null); }
  else if (e.key.length === 1 && !mod && !e.altKey) { e.preventDefault(); basla(akt.r, akt.a, e.key); }
}
function tikla(e) {
  const h = e.target.closest('[data-a]'); if (!h || e.target.tagName === 'INPUT' || e.button) return; e.preventDefault();
  const r = h.parentElement.id === 'ht-yeni' ? 'yeni' : h.parentElement.dataset.r, a = h.dataset.a, ayni = akt.r === r && akt.a === a;
  if (duz && !bitir(true)) return;
  ayni || e.detail > 1 ? basla(r, a) : sec(r, a, true);
}

/* ---------- Hücrede yazma ---------- */
function basla(rid, a, ilk) {
  if (duz && !bitir(true)) return;
  const s = SU[a], yeni = rid === 'yeni', r = yeni ? null : K.get(rid), k = r && kilit(r, a);
  if (k) { sec(rid, a); return kilitBildir(r, k); }
  const td = hucre(rid, a); if (!td) return;
  const o = yeni ? yeniDegerler() : null, eski = yeni ? (a === 'cari' && o.yeniCari) || (o[a] ? H.duzenMetni(a, { asgari: false, alt: null, ...o }, A) : '') : H.duzenMetni(a, r, A);
  const kutu = el('input', { type: 'text', class: 'hucre', value: ilk ?? eski, inputMode: s.tip === 'para' ? 'decimal' : 'text', 'aria-label': s.etiket, placeholder: s.tip === 'tarih' ? 'gg.aa.yyyy' : '', autocomplete: 'off', spellcheck: false });
  duz = { r: rid, a, s, td, kutu, eski, yeni, ust: -1, ops: [] };
  td.classList.add('duzende'); td.replaceChildren(kutu); kutu.focus({ preventScroll: true });
  ilk === undefined ? kutu.select() : kutu.setSelectionRange(9999, 9999);
  kutu.addEventListener('input', () => { hataSil(); oneri(true); });
  kutu.addEventListener('blur', () => setTimeout(() => { if (duz?.kutu === kutu) bitir(true, 0, 0, true); }, 0));
  kutu.addEventListener('paste', e => { const m = e.clipboardData.getData('text/plain'); if (/[\t\n]/.test(m.replace(/\r?\n$/, ''))) { e.preventDefault(); e.stopPropagation(); const [r0, a0] = [duz.r, duz.a]; bitir(false); yapistir(r0, a0, m); } });
  kutu.addEventListener('keydown', e => {
    e.stopPropagation(); const n = duz.ops.length;
    if (e.key === 'Enter') { e.preventDefault(); bitir(true, e.shiftKey ? -1 : 1, 0); }
    else if (e.key === 'Tab') { e.preventDefault(); bitir(true, 0, e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); bitir(false); }
    else if (n && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); duz.ust = (duz.ust + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; oneriCiz(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bitir(true, e.key === 'ArrowDown' ? 1 : -1, 0); }
  });
  oneri(ilk !== undefined);
}
function oneri(yazildi) {
  const { s, kutu } = duz; if (s.tip !== 'liste' && s.tip !== 'secim') return;
  const q = yazildi ? H.ascii(kutu.value) : '', hepsi = s.secenek ? Object.values(s.secenek) : degerler(s.ad), bas = x => x.split(' › ').some(p => H.ascii(p).startsWith(q));
  const l = hepsi.filter(x => H.ascii(x).includes(q)).sort((a, b) => (q ? bas(b) - bas(a) : 0)).slice(0, 60).map(x => ({ m: x, d: x }));
  duz.ust = q && l.length && (s.secenek || s.kapali || s.ad === 'cari' || bas(l[0].m)) ? 0 : -1;
  if (q && !s.secenek && !s.kapali && !hepsi.some(x => H.ascii(x) === q)) { l.push({ m: kutu.value.trim(), d: `${s.ad === 'cari' ? 'Yeni cari' : 'Yeni değer'}: ${kutu.value.trim()}` }); if (duz.ust < 0) duz.ust = l.length - 1; }
  duz.ops = l; oneriCiz();
}
const yerlestir = (n, b, bosluk) => { const h = n.offsetHeight; n.style.left = Math.max(6, Math.min(b.left, innerWidth - n.offsetWidth - 6)) + 'px'; n.style.top = (b.bottom + h + 6 > innerHeight && b.top > h + 6 ? b.top - h - bosluk : b.bottom + bosluk) + 'px'; };
function oneriCiz() {
  let k = $('oneri'); if (!duz?.ops.length) { k?.remove(); return; }
  if (!k) { k = el('div', { id: 'ht-oneri', class: 'acilir', role: 'listbox' }); kok.append(k); }
  k.replaceChildren(...duz.ops.map((o, i) => el('div', { role: 'option', 'aria-selected': String(i === duz.ust), class: i === duz.ust ? 'ust' : '', onpointerdown: e => { e.preventDefault(); duz.kutu.value = o.m; duz.ust = i; bitir(true, 0, 1); } }, o.d)));
  const b = duz.td.getBoundingClientRect(); k.style.minWidth = Math.max(190, b.width) + 'px'; yerlestir(k, b, 2);
  k.querySelector('.ust')?.scrollIntoView({ block: 'nearest' });
}
function hataSil() { $('hata')?.remove(); duz?.td.classList.remove('hatali'); }
function kapatOneri() { $('oneri')?.remove(); hataSil(); }
function hataGoster(m) { kapatOneri(); duz.ops = []; duz.td.classList.add('hatali'); const h = el('div', { id: 'ht-hata', class: 'acilir', role: 'alert' }, m); kok.append(h); yerlestir(h, duz.td.getBoundingClientRect(), 3); }
function bitir(kaydet, dr = 0, dc = 0, odaksiz) {
  const d = duz; if (!d) return true;
  let m = d.kutu.value; if (kaydet && d.ust >= 0 && d.ops[d.ust]) m = d.ops[d.ust].m;
  let c = null; const r = d.yeni ? null : K.get(d.r);
  if (kaydet && m !== d.eski) {
    c = coz(d.a, m);
    if (!c.hata && r && (d.a === 'tarih' || d.a === 'santiye')) { const k = yazilamaz(d.a === 'santiye' ? c.deger : r.santiye, d.a === 'tarih' ? c.deger : r.tarih); if (k) c = { hata: k }; }
    if (c.hata) { if (!odaksiz) { hataGoster(c.hata); d.kutu.focus(); return false; } bildir(`${c.hata} Değişiklik kaydedilmedi.`); c = null; }
  }
  const [hr, ha] = dr || dc ? komsu(d.r, d.a, dr, dc) : [d.r, d.a];
  duz = null; kapatOneri(); d.td.classList.remove('duzende', 'hatali');
  if (d.yeni) {
    if (c) {
      taslak[d.a] = c.deger ?? null;
      if (d.a === 'cari') { taslak.yeniCari = c.yeniCari || null; taslak.alt = c.alt || null; const o = c.deger && [...K.values()].findLast(x => x.cari === c.deger && x.alt === (c.alt || null) && x.alan && !x.kilitli); if (o && !('alan' in taslak)) taslak.alan = o.alan; }
    }
    yeniCiz(); if (odaksiz) return true;
    if (taslakVar() && (dr > 0 || (dc > 0 && d.a === 'aciklama'))) yeniEkle(); else sec(hr, ha);
    return true;
  }
  d.td.replaceChildren(H.goster(d.a, r, A) || (bosMu(r, d.a) ? 'boş' : ''));
  if (c?.yeniCari) dene(() => cariAcSor(c.yeniCari, r.santiye)).then(id => { if (id) hucreYaz(K.get(r.id), 'cari', id); });
  else if (c) hucreYaz(r, d.a, c.deger, c.alt);
  if (!odaksiz) sec(hr, ha);
  return true;
}

/* ---------- Excel'den yapıştırma ve kopyalama ---------- */
function yapistirOlayi(e) { if (duz || !akt.r || e.target.tagName === 'INPUT') return; const m = e.clipboardData.getData('text/plain'); if (!m) return; e.preventDefault(); yapistir(akt.r, akt.a, m); }
function yapistir(rid, a, metin) {
  const { basli, satirlar } = H.yapistirCoz(metin, a), i0 = rid === 'yeni' ? gor.length : gor.indexOf(rid), deg = [], hatalar = [], yeniCari = new Set(), bekle = []; let atla = 0;
  const ortak = yeniDegerler(); if (basli || rid !== 'yeni') { delete ortak.yeniCari; }
  satirlar.forEach((h, n) => {
    const eski = basli ? null : K.get(gor[i0 + n]), no = `${n + 1}. satır`;
    if (!eski && Object.values(h).every(m => !m)) return;
    let y = eski ? { ...eski.h } : { ...ortak }, oldu = 0;
    for (const [k, m] of Object.entries(h)) {
      if (!eski && !m) continue;
      if (eski && kilit(eski, k)) { atla++; continue; }
      const c = coz(k, m); if (c.hata) { hatalar.push(`${no}, ${SU[k].etiket}: "${m}"`); continue; }
      if (c.yeniCari) { if (eski) { hatalar.push(`${no}: "${m}" adında cari yok`); continue; } y.yeniCari = c.yeniCari; y.cari = null; yeniCari.add(c.yeniCari); continue; }
      if (eski) { if ((eski[k] ?? null) !== (c.deger ?? null) || (k === 'cari' && eski.alt !== c.alt)) { y = { ...y, ...H.alanlar(eski, k, c.deger, c.alt) }; oldu++; } } else { y[k] = c.deger; if (k === 'cari') { y.alt = c.alt; y.yeniCari = null; } }
    }
    if (eski) { if (!oldu) return; if (!ayKapali(eski.santiye, eski.tarih) && ayKapali(y.santiye_id, y.tarih)) hatalar.push(`${no}: ay kapalı`); else deg.push({ id: eski.id, eski: eski.h, yeni: y }); return; }
    const e = H.yeniKayit(y).eksik; if (e.length) hatalar.push(`${no}: ${e.map(ad).join(', ')} yok`); else if (ayKapali(y.santiye, y.tarih)) hatalar.push(`${no}: ay kapalı`); else bekle.push(y);
  });
  dene(async () => {
    const acilan = new Map(), gerekli = [...yeniCari].filter(x => bekle.some(y => y.yeniCari === x));
    if (gerekli.length) {
      if (!confirm(`Listede olmayan ${gerekli.length} cari var: ${gerekli.slice(0, 8).join(', ')}${gerekli.length > 8 ? '…' : ''}. Yeni cari olarak açılsın mı? İptal derseniz bu satırlar alınmaz.`)) { hatalar.push(`${bekle.filter(y => y.yeniCari).length} satırın carisi listede yok`); }
      else { const l = await ctx.S.ekle('cariler', gerekli.map(x => ({ ad: x }))); ctx.veri.cariler.push(...l); l.forEach((c, i) => acilan.set(gerekli[i], c.id)); A = H.adlar(ctx.veri); bellek = {}; }
    }
    let eklenecek = bekle.map(y => (y.yeniCari ? { ...y, cari: acilan.get(y.yeniCari), alt: null, yeniCari: null } : y)).filter(y => y.cari).map(y => H.yeniKayit(y).kayit);
    const ayni = eklenecek.filter(k => H.benzer(K, k));
    if (ayni.length && !confirm(`${ayni.length} satır zaten kayıtlı görünüyor (aynı şantiye, cari, gün ve tutar). Bunlar da eklensin mi? İptal derseniz yalnız yeni olanlar eklenir.`)) { eklenecek = eklenecek.filter(k => !ayni.includes(k)); hatalar.push(`${ayni.length} satır zaten kayıtlı`); }
    for (const k of eklenecek) { const id = crypto.randomUUID(); deg.push({ id, eski: null, yeni: { ...k, id, olusturma: new Date().toISOString() } }); }
    if (rid === 'yeni' && eklenecek.length) taslak = {};
    const oldu = deg.length ? uygula('Yapıştırma', deg) : false; yeniCiz(); if (deg.length && !oldu) return;
    const degisen = deg.length - eklenecek.length;
    bildir([degisen ? `${SAYI.format(degisen)} satır değişti.` : '', eklenecek.length ? `${SAYI.format(eklenecek.length)} satır eklendi.` : '', atla ? `${SAYI.format(atla)} kilitli hücreye dokunulmadı.` : '', hatalar.length ? `Alınmadı: ${hatalar.slice(0, 2).join('; ')}${hatalar.length > 2 ? ` ve ${hatalar.length - 2} tane daha` : ''}` : ''].filter(Boolean).join(' ') || 'Değişen bir şey yok.', oldu);
  });
}
const tsv = l => [SUT.map(s => s.etiket).join('\t'), ...l.map(r => SUT.map(s => (s.tip === 'para' ? H.duzenMetni(s.ad, r, A) : H.goster(s.ad, r, A).replace(/[\t\n]/g, ' '))).join('\t'))].join('\n');
async function kopyala(m, mesaj) { try { await navigator.clipboard.writeText(m); if (mesaj) bildir(mesaj); } catch { bildir('Tarayıcı kopyalamaya izin vermedi.'); } }

/* ---------- Süzgeç penceresi ---------- */
let acik = null;
function kapat(odak) { if (!acik) return; acik.n.remove(); const o = acik.o; acik = null; if (odak && !dar()) kok.querySelector(`[data-sut="${o}"]`)?.focus({ preventScroll: true }); }
function suzgecAc(s, d) {
  const ayni = acik?.o === s.ad; kapat(); if (ayni) return;
  const b = d.getBoundingClientRect(), n = el('div', { class: 'acilir', role: 'dialog', 'aria-label': `${s.etiket} süzgeci` }, suzgecIc(s)); kok.append(n); acik = { n, o: s.ad };
  n.style.left = Math.max(8, Math.min(b.left, innerWidth - n.offsetWidth - 8)) + 'px'; n.style.top = b.bottom + 4 + 'px'; n.style.maxHeight = Math.max(240, innerHeight - b.bottom - 16) + 'px';
  (n.querySelector('input:not([type=checkbox])') || n.querySelector('button')).focus({ preventScroll: true });
}
const anahtarAd = (ad, k) => (k === '' ? 'boş' : k === 'asgari' ? 'Asgari (bordro)' : ad === 'santiye' ? A.santiye(k) : ad === 'cari' ? A.cari(k) : SU[ad].secenek ? SU[ad].secenek[k] ?? k : k);
function suzgecIc(s) {
  const ic = el('div', { class: 'ic' }), yenile = () => { const o = document.activeElement?.dataset?.k; kur(); if (o) ic.querySelector(`[data-k="${o}"]`)?.focus(); };
  const koy = v => { if (v) F.sut[s.ad] = v; else delete F.sut[s.ad]; suz({ son: sonaMi() }); };
  let q = '';
  const kur = () => {
    const f = F.sut[s.ad] || {}, y = s.tip === 'para' ? ['Küçükten büyüğe', 'Büyükten küçüğe'] : s.tip === 'tarih' ? ['Eskiden yeniye', 'Yeniden eskiye'] : ['A’dan Z’ye', 'Z’den A’ya'], dg = (o, ...c) => el('button', { type: 'button', ...o }, ...c);
    const c = [el('div', { class: 'ikili' }, [1, -1].map((v, i) => dg({ 'data-k': 's' + i, class: F.sira[0] === s.ad && F.sira[1] === v ? 'secik' : '', onclick: () => { F.sira = [s.ad, v]; suz(); yenile(); } }, y[i])))];
    if (s.tip === 'tarih') {
      const [yy, aa] = ctx.bugun.split('-').map(Number), ay = n => { const g = new Date(Date.UTC(yy, aa - 1 + n, 1)), e = new Date(Date.UTC(yy, aa + n, 0)); return { bas: g.toISOString().slice(0, 10), bit: e.toISOString().slice(0, 10) }; };
      c.push(el('div', { class: 'uclu' }, [['Bu ay', ay(0)], ['Geçen ay', ay(-1)], ['Son 3 ay', { bas: ay(-2).bas, bit: ay(0).bit }]].map(([m, v], i) => dg({ 'data-k': 'h' + i, class: f.bas === v.bas && f.bit === v.bit ? 'secik' : '', onclick: () => { F.yil = ''; koy(v); yenile(); } }, m))),
        ...[['bas', 'Başlangıç'], ['bit', 'Bitiş']].map(([k, m]) => el('label', { class: 'alan' }, m, el('input', { type: 'date', 'data-k': k, value: f[k] || '', onchange: e => { const v = { ...F.sut[s.ad], [k]: e.target.value }; koy(v.bas || v.bit ? v : null); } }))));
    } else if (s.tip === 'para') {
      c.push(el('div', { class: 'ikili' }, [['bas', 'En az'], ['bit', 'En çok']].map(([k, m]) => el('label', { class: 'alan' }, m, el('input', { type: 'text', inputMode: 'decimal', 'data-k': k, value: f[k] ? String(f[k] / 100).replace('.', ',') : '', placeholder: 'TL', onchange: e => { const n = sayiCoz(e.target.value), v = { ...F.sut[s.ad], [k]: n ? Math.round(n * 100) : '' }; koy(v.bas || v.bit ? v : null); } })))));
    } else if (s.tip === 'metin') {
      c.push(el('label', { class: 'alan' }, 'İçinde geçen', el('input', { type: 'text', 'data-k': 'm', value: f.m || '', placeholder: 'örneğin avans', oninput: e => koy(e.target.value.trim() ? { m: e.target.value } : null) })));
    } else {
      const say = new Map(); for (const r of K.values()) if (uyar(r, s.ad)) { const k = H.anahtar(r, s.ad); say.set(k, (say.get(k) || 0) + 1); }
      for (const v of f.v || []) if (!say.has(v)) say.set(v, 0);
      const yazi = k => (k === '' ? '(boş)' : anahtarAd(s.ad, k)), l = [...say].sort((a, b) => (a[0] === '') - (b[0] === '') || yazi(a[0]).localeCompare(yazi(b[0]), 'tr')), liste = el('div', { class: 'liste' });
      const doldur = () => liste.replaceChildren(...l.filter(([k]) => !q || H.ascii(yazi(k)).includes(H.ascii(q))).map(([k, n]) => el('label', {}, el('input', { type: 'checkbox', checked: !!F.sut[s.ad]?.v?.includes(k), onchange: e => { const v = new Set(F.sut[s.ad]?.v || []); e.target.checked ? v.add(k) : v.delete(k); koy(v.size ? { v: [...v] } : null); kaldir.disabled = !F.sut[s.ad]; } }), el('span', {}, yazi(k)), el('span', {}, SAYI.format(n)))));
      if (l.length > 7) c.push(el('input', { type: 'search', placeholder: 'Listede ara', 'aria-label': 'Listede ara', value: q, oninput: e => { q = e.target.value; doldur(); } }));
      doldur(); c.push(liste);
    }
    const kaldir = dg({ 'data-k': 't', disabled: !F.sut[s.ad], onclick: () => { koy(null); yenile(); } }, 'Bu süzgeci kaldır');
    c.push(kaldir); ic.replaceChildren(...c);
    ic.onchange = ic.oninput = () => { kaldir.disabled = !F.sut[s.ad]; };
  };
  kur(); return ic;
}
const suzgecYazi = (ad, f) => (f.v ? f.v.map(k => anahtarAd(ad, k)).join(', ') : f.m ? `"${f.m}" geçen` : SU[ad].tip === 'tarih' ? `${f.bas ? H.trTarih(f.bas) : 'baştan'} – ${f.bit ? H.trTarih(f.bit) : 'bugüne'}` : [f.bas ? 'en az ' + para(f.bas) : '', f.bit ? 'en çok ' + para(f.bit) : ''].filter(Boolean).join(', '));

/* ---------- Görünümler: adıyla saklanan süzgeçler (ayarlar tablosunda, bütün cihazlarda aynı) ---------- */
const gorunumler = () => H.gorunumOku(ctx.veri.ayarlar.find(a => a.anahtar === 'hareket_gorunumleri')?.deger);
const gorunumSakla = l => dene(async () => { await ctx.ayarYaz('hareket_gorunumleri', l); ctx.veri.ayarlar = await ctx.S.tabloOku('ayarlar'); gorunumCiz(); return true; });
function gorunumAc(f) { F = { ...H.bosSuzgec(), ...structuredClone(f) }; $('ara').value = F.ara; suz({ son: sonaMi() }); }
function gorunumCiz() {
  const k = $('gorunumler'); if (!k) return;
  const su = H.imza(F), e = [...K.values()].filter(H.eksikMi).length, benim = gorunumler(), hepsi = [...H.HAZIR_GORUNUMLER, ...benim];
  const d = (m, f, i) => [el('button', { type: 'button', 'aria-pressed': String(H.imza(f) === su), onclick: () => gorunumAc(f) }, m, m === 'Eksikler' && i < 0 ? el('span', {}, SAYI.format(e)) : null),
    i >= 0 && H.imza(f) === su ? el('button', { type: 'button', class: 'duz sil', title: 'Bu görünümü sil', 'aria-label': `${m} görünümünü sil`, onclick: () => { if (confirm(`"${m}" görünümü silinsin mi? Kayıtlar silinmez.`)) gorunumSakla(benim.filter((_, j) => j !== i)); } }, simge(I.x)) : null];
  const kaydet = async x => { x.preventDefault(); const m = $('gorunumad').value.trim().slice(0, 30); if (!m) return; adSor = false; if (await gorunumSakla([...benim.filter(([y]) => y !== m), [m, structuredClone(F)]])) bildir(`"${m}" görünümü kaydedildi.`); };
  k.replaceChildren(...[...H.HAZIR_GORUNUMLER.map(([m, f]) => d(m, f, -1)), ...benim.map(([m, f], i) => d(m, f, i))].flat().filter(Boolean),
    ...(adSor ? [el('form', { onsubmit: kaydet }, el('input', { id: 'ht-gorunumad', placeholder: 'Görünümün adı', maxLength: 30, 'aria-label': 'Görünümün adı', onkeydown: x => { if (x.key === 'Escape') { adSor = false; gorunumCiz(); } } }), el('button', { class: 'ana' }, 'Kaydet'))]
      : hepsi.some(([, f]) => H.imza(f) === su) ? [] : [el('button', { type: 'button', class: 'duz', onclick: () => { adSor = true; gorunumCiz(); $('gorunumad').focus(); } }, simge(I.arti), 'Bu görünümü kaydet')]));
}

/* ---------- Ekranın geri kalanı ---------- */
function dugmeler() {
  const g = $('geri'); if (!g) return;
  g.disabled = !gec.length; $('ileri').disabled = !ilr.length; g.title = gec.length ? `Geri al: ${gec.at(-1).ad} (${CT}+Z)` : 'Geri alınacak işlem yok';
}
function ciz() {
  if (!kok) return;
  const suzulu = Object.entries(F.sut), eski = gor.filter(id => !uyar(K.get(id))).length, cip = (m, f) => el('button', { type: 'button', class: 'cip', title: 'Süzgeci kaldır', onclick: f }, el('span', {}, m), simge(I.x)), kaldir = f => () => { f(); suz({ son: sonaMi() }); };
  dugmeler(); durumCiz();
  $('yil').replaceChildren(el('option', { value: '' }, 'Bütün yıllar'), ...[...new Set([...K.values()].map(r => r.yil).filter(Boolean))].sort((a, b) => b - a).map(y => el('option', { value: String(y) }, String(y)))); $('yil').value = F.yil;
  gorunumCiz();
  $('cipler').replaceChildren(...[F.ara ? cip(`Arama: ${F.ara}`, kaldir(() => { F.ara = ''; $('ara').value = ''; })) : null, F.yil ? cip(`Yıl: ${F.yil}`, kaldir(() => { F.yil = ''; })) : null, F.eksik ? cip('Ödemede resmi / gayri ya da ödeme şekli boş', kaldir(() => { F.eksik = false; })) : null,
    ...suzulu.map(([a, f]) => cip(`${SU[a].etiket.replace(' (TL)', '')}: ${suzgecYazi(a, f)}`, kaldir(() => { delete F.sut[a]; }))),
    suzulu.length + !!F.ara + !!F.yil + !!F.eksik > 1 ? el('button', { type: 'button', class: 'duz ince', onclick: () => gorunumAc({}) }, 'Hepsini kaldır') : null,
    eski ? el('span', { class: 'haber' }, `Düzelttiğiniz ${SAYI.format(eski)} satır artık bu süzgece uymuyor`, el('button', { type: 'button', onclick: () => suz() }, 'Listeyi yenile')) : null].filter(Boolean));
  topluCiz(); altCiz();
  $('telsuz').textContent = suzulu.length + !!F.yil ? `Süz (${suzulu.length + !!F.yil})` : 'Süz'; $('telsec').textContent = secKip ? 'Seçimi bitir' : 'Seç';
  if (dar()) return kartCiz();
  if (!govde) return;
  basliklar(); govde.style.height = gor.length * BOY + 'px'; govde.style.minHeight = gor.length ? '' : '180px';
  govde.querySelector('.yok')?.remove(); if (!gor.length) govde.append(yokKutu());
  $('kap').setAttribute('aria-rowcount', gor.length); yeniCiz(); pencere();
}
const yokKutu = () => el('div', { class: 'yok' }, K.size ? 'Bu süzgece uyan hareket yok.' : 'Henüz hareket yok. Alttaki boş satırdan başlayabilirsiniz.', K.size ? el('button', { type: 'button', onclick: () => gorunumAc({}) }, 'Süzgeçleri kaldır') : null);
function altCiz() {
  const yaz = k => (dar() ? SAYI.format(Math.round(k / 100)) : para(k)), sc = secili.size > 0, t = H.toplam((sc ? [...secili] : gor).map(id => K.get(id)).filter(Boolean)), s = t.sinif, o = (a, v, c) => el('div', { class: 'olcu ' + (c || '') }, a, el('b', {}, v));
  $('alt').replaceChildren(...[o(sc ? 'Seçilen' : 'Görünen', `${SAYI.format(t.adet)} satır`), o('İş / mal', yaz(t.is)), o('Ödenen', yaz(t.odenen)), !sc && H.kalanGosterilir(F) ? o(t.kalan < 0 ? 'Fazla ödenen / alacak' : 'Kalan borç', yaz(Math.abs(t.kalan))) : null, el('div', { class: 'ayir' }),
    o('Ödenen, resmi', yaz(s.resmi)), o('Gayri resmi', yaz(s.gayri_resmi)), o('Slip / fiş', yaz(s.slip)), s.asgari ? o('Asgari', yaz(s.asgari)) : null, o(`Belirtilmemiş${t.belirsizAdet ? ` (${SAYI.format(t.belirsizAdet)})` : ''}`, yaz(s.belirsiz), s.belirsiz ? 'vurgu' : '')].filter(Boolean));
  kok.style.setProperty('--alth', $('alt').offsetHeight + 'px');
}

/* ---------- Toplu doldurma: dolu hücreye, siz söylemeden yazmaz ---------- */
let tp = { a: 'fatura', v: '', bos: true };
function topluCiz() {
  const k = $('toplu'); k.hidden = !secili.size; $('gorunumler').hidden = secili.size > 0; if (!secili.size) return k.replaceChildren();
  const s = SU[tp.a], deger = s.secenek ? el('select', { id: 'ht-tpv', 'aria-label': 'Yazılacak değer', onchange: e => { tp.v = e.target.value; } }, el('option', { value: '' }, 'Değer seç'), ...Object.entries(s.secenek).map(([v, m]) => el('option', { value: v }, m)))
    : el('input', { id: 'ht-tpv', type: 'text', placeholder: 'Değer yaz', 'aria-label': 'Yazılacak değer', list: 'ht-tpl', value: tp.v, oninput: e => { tp.v = e.target.value; } });
  k.replaceChildren(el('b', {}, `${SAYI.format(secili.size)} satır seçili`), el('select', { id: 'ht-tpa', 'aria-label': 'Doldurulacak sütun', onchange: e => { tp = { ...tp, a: e.target.value, v: '' }; topluCiz(); } }, H.TOPLU_ALANLAR.map(a => el('option', { value: a }, SU[a].etiket))), deger, ...(s.secenek ? [] : [el('datalist', { id: 'ht-tpl' }, degerler(s.ad).map(v => el('option', { value: v })))]),
    el('label', {}, el('input', { type: 'checkbox', checked: tp.bos, onchange: e => { tp.bos = e.target.checked; } }), 'Yalnız boşları doldur'), el('button', { type: 'button', onclick: topluYaz }, 'Doldur'), el('span', { class: 'bosluk' }), el('button', { type: 'button', class: 'tehlike', onclick: topluSil }, 'Satırları sil'), el('button', { type: 'button', class: 'duz', onclick: () => { secili.clear(); secKip = false; satirSil(); ciz(); } }, 'Seçimi kaldır'));
  $('tpa').value = tp.a; if (s.secenek) $('tpv').value = tp.v;
}
function topluYaz() {
  const s = SU[tp.a]; if (!String(tp.v).trim()) { bildir('Önce yazılacak değeri seçin.'); return $('tpv').focus(); }
  const c = coz(s.ad, tp.v); if (c.hata) return bildir(c.hata);
  const d = []; let kl = 0, dolu = 0;
  for (const id of secili) { const r = K.get(id); if (kilit(r, s.ad)) kl++; else if (r[s.ad] && tp.bos) dolu++; else if (r[s.ad] !== c.deger) d.push({ id, eski: r.h, yeni: { ...r.h, ...H.alanlar(r, s.ad, c.deger) } }); }
  if (d.length && !uygula(`${SAYI.format(d.length)} satırda ${s.etiket}`, d)) return;
  bildir(`${SAYI.format(d.length)} satıra "${s.secenek ? s.secenek[c.deger] : c.deger}" yazıldı.${dolu ? ` ${SAYI.format(dolu)} satır doluydu, dokunulmadı.` : ''}${kl ? ` ${SAYI.format(kl)} kilitli satır atlandı.` : ''}`, d.length > 0);
}
function silinecek(r) { return kilit(r, 'tutar') || (r.h.fatura_id ? 'Faturadan gelir.' : null); }
function topluSil() {
  const d = [...secili].map(id => K.get(id)).filter(r => !silinecek(r)), kl = secili.size - d.length, k = kl ? ` ${SAYI.format(kl)} kilitli satır silinmez.` : '';
  if (!d.length) return bildir('Seçilen satırlar kilitli, buradan silinmez.');
  if (!confirm(`${SAYI.format(d.length)} satır silinsin mi?${k} Geri al düğmesiyle veya Rapor > Silinenler sayfasından geri gelir.`)) return;
  if (uygula(`${SAYI.format(d.length)} satır silme`, d.map(r => ({ id: r.id, eski: r.h, yeni: null })))) bildir(`${SAYI.format(d.length)} satır silindi.${k}`, true);
}

/* ---------- Excel'e indirme: görünen satırlar, süzgeçle aynı ---------- */
export async function excelYap() {
  const l = gor.map(id => K.get(id)), wb = new window.ExcelJS.Workbook(), ws = wb.addWorksheet('Hareketler', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.addRow(['Sıra', ...SUT.map(s => s.etiket), 'Kaynak']);
  l.forEach((r, i) => ws.addRow([i + 1, ...SUT.map(s => (s.tip === 'para' ? r.tutar / 100 : s.tip === 'tarih' ? (r.tarih ? new Date(r.tarih + 'T00:00:00Z') : null) : H.goster(s.ad, r, A) || null)), r.kaynak]));
  [7, 12, 20, 26, 14, 15, 18, 22, 16, 16, 16, 8, 42, 20].forEach((w, i) => { ws.getColumn(i + 1).width = w; }); ws.getColumn(2).numFmt = 'dd.mm.yyyy'; ws.getColumn(6).numFmt = '#,##0.00';
  const oz = wb.addWorksheet('Özet'), t = H.toplam(l), s = t.sinif; oz.getColumn(1).width = 34; oz.getColumn(2).width = 18; oz.getColumn(2).numFmt = '#,##0.00'; oz.addRow(['Kalem', 'Tutar (TL)']);
  for (const [a, v] of [['İş / mal', t.is], ['Ödenen', t.odenen], ...(H.kalanGosterilir(F) ? [['Kalan borç', t.kalan]] : []), ['Ödenen, resmi', s.resmi], ['Ödenen, gayri resmi', s.gayri_resmi], ['Ödenen, slip / fiş', s.slip], ['Ödenen, asgari (bordro)', s.asgari], ['Ödenen, belirtilmemiş', s.belirsiz]]) oz.addRow([a, v / 100]);
  for (const w of [ws, oz]) w.getRow(1).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E5F' } }; });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: l.length + 1, column: SUT.length + 2 } };
  return { adet: l.length, veri: await wb.xlsx.writeBuffer() };
}
async function excelIndir() {
  bildir('Excel dosyası hazırlanıyor.');
  try { const x = await excelYap(); await indir(`hareketler-${ctx.bugun}.xlsx`, x.veri, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); bildir(`${SAYI.format(x.adet)} satır Excel dosyası olarak indirildi.`); } catch (e) { bildir(`Excel dosyası hazırlanamadı: ${e.message}`); }
}

/* ---------- Telefon: kartlar ve kısa form ---------- */
function kartCiz() {
  const k = $('kartlar'); if (!k) return; const l = sonaMi() ? [...gor].reverse() : gor, c = []; let ay = '';
  const tut = f => { const y = $('kap').scrollTop; f(); $('kap').scrollTop = y; };
  for (const id of l.slice(0, kartSayi)) {
    const r = K.get(id), a = r.tarih ? `${AYLAR[+r.tarih.slice(5, 7) - 1]} ${r.tarih.slice(0, 4)}` : 'Tarihsiz', g = x => H.goster(x, r, A); if (F.sira[0] === 'tarih' && a !== ay) c.push(el('div', { class: 'ay' }, ay = a));
    c.push(el('button', { type: 'button', class: 'kart' + (secili.has(id) ? ' isaretli' : ''), 'aria-pressed': secKip ? String(secili.has(id)) : null, onclick: () => { if (secKip) { secili.has(id) ? secili.delete(id) : secili.add(id); tut(ciz); } else formAc(K.get(id)); } },
      el('b', {}, g('cari')), el('span', { class: 't' }, para(r.tutar)), el('span', { class: 'a' }, [g('tarih'), g('santiye') + (r.blok ? ` ${r.blok} blok` : ''), g('tur'), r.odeyen].filter(Boolean).join(' · ')), r.aciklama ? el('span', { class: 'a' }, r.aciklama) : null,
      el('span', { class: 'r' }, r.kaynak ? el('span', { class: 'etk' }, simge(I.kilit), r.kaynak) : null, r.kilitli || (!r.fatura && !H.odemeMi(r.tur)) ? null : el('span', { class: 'etk' + (r.fatura ? '' : ' bos') }, g('fatura') || 'Resmi / gayri boş'), r.kilitli || !H.odemeMi(r.tur) ? null : el('span', { class: 'etk' + (r.sekil ? '' : ' bos') }, g('sekil') || 'Ödeme şekli boş'))));
  }
  if (l.length > kartSayi) c.push(el('button', { type: 'button', onclick: () => { kartSayi += 60; tut(kartCiz); } }, `Daha fazla göster (${SAYI.format(l.length - kartSayi)} kaldı)`));
  if (!l.length) c.push(el('div', { class: 'yok duran' }, ...yokKutu().childNodes)); k.replaceChildren(...c);
}
function panel(baslik, ...ic) {
  $('perde')?.remove(); const on = document.activeElement;
  const kapa = () => { p.remove(); on?.focus?.({ preventScroll: true }); }, p = el('div', { id: 'ht-perde', class: 'ortu', onclick: e => { if (e.target === p) kapa(); }, onkeydown: e => { if (e.key === 'Escape') kapa(); } }, el('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': baslik }, el('div', { class: 'ust' }, el('h2', {}, baslik), el('button', { type: 'button', class: 'duz', 'aria-label': 'Kapat', onclick: kapa }, simge(I.x))), ...ic));
  kok.append(p); p.querySelector('.ust button').focus({ preventScroll: true }); return kapa;
}
function formAc(r) {
  const yeni = !r, kl = r && kilit(r), v = r || yeniDegerler(), uyari = el('p', { role: 'alert', class: 'form-hata', hidden: true }), kapali = r && !kl && ayKapali(r.santiye, r.tarih);
  const hataYaz = (m, g) => { uyari.textContent = m; uyari.hidden = false; g?.closest('details')?.setAttribute('open', ''); g?.focus(); };
  const alan = a => {
    const s = SU[a], sabit = !!r && !!kilit(r, a), secenek = s.secenek ? Object.entries(s.secenek) : s.kapali ? A.santiyeler.map(x => [x.id, x.ad]) : null;
    const g = secenek ? el('select', { id: 'ht-f-' + a, disabled: sabit }, s.zorunlu && v[a] ? null : el('option', { value: '' }, s.zorunlu ? 'Seçin' : 'Boş'), ...secenek.map(([k, m]) => el('option', { value: k }, m)))
      : el('input', { id: 'ht-f-' + a, disabled: sabit, type: s.tip === 'tarih' ? 'date' : 'text', inputMode: s.tip === 'para' ? 'decimal' : null, list: s.tip === 'liste' ? 'ht-fl-' + a : null, autocomplete: 'off', placeholder: s.tip === 'para' ? '0,00' : '' });
    g.value = s.tip === 'tarih' || secenek ? v[a] || '' : v[a] ? H.duzenMetni(a, { asgari: false, alt: null, ...v }, A) : '';
    return el('label', { class: 'alan' }, s.etiket, g, s.tip === 'liste' && !s.kapali ? el('datalist', { id: 'ht-fl-' + a }, degerler(a).map(x => el('option', { value: x }))) : null);
  };
  const kaydet = async () => {
    let o = {}, h = r ? { ...r.h } : null;
    for (const s of SUT) {
      const g = $('f-' + s.ad); if (g.disabled) continue;
      if (r && g.value === ilkler[s.ad]) continue;   // dokunulmayan alan olduğu gibi kalır
      const c = s.kapali ? (g.value ? { deger: g.value } : { hata: 'Şantiye seçin.' }) : s.tip === 'secim' ? (g.value || !s.zorunlu ? { deger: g.value || null } : { hata: `${s.etiket} seçin.` }) : coz(s.ad, g.value); if (c.hata) return hataYaz(c.hata, g);
      if (c.yeniCari && r) { const id = await dene(() => cariAcSor(c.yeniCari, r.santiye)); if (!id) return hataYaz('Cari listede yok.', g); c.deger = id; c.alt = null; }
      if (r) h = { ...h, ...H.alanlar(r, s.ad, c.deger, c.alt) }; else { o[s.ad] = c.deger ?? null; if (s.ad === 'cari') { o.alt = c.alt || null; o.yeniCari = c.yeniCari || null; } }
    }
    if (r) {
      if (!ayKapali(r.santiye, r.tarih) && ayKapali(h.santiye_id, h.tarih)) return hataYaz(yazilamaz(h.santiye_id, h.tarih), $('f-tarih'));
      const y = $('kap').scrollTop; kapa(); if (Object.keys(h).some(k => (h[k] ?? null) !== (r.h[k] ?? null)) && uygula(`${A.cari(r.cari)} düzeltmesi`, [{ id: r.id, eski: r.h, yeni: h }])) bildir('Kaydedildi.', true); $('kap').scrollTop = y; return;
    }
    const k = await kaydiHazirla(o); if (k.eksik) return hataYaz(`${k.eksik.map(ad).join(' ve ')} gerekli.`, $('f-' + k.eksik[0])); if (k.hata) return hataYaz(k.hata, $('f-' + k.alan));
    kapa(); taslak = {}; eklendi(k.kayit);
  };
  const ikili = (...x) => el('div', { class: 'ikili' }, x.map(alan));
  const kapa = panel(yeni ? 'Yeni hareket' : kl ? 'Hareket (kilitli)' : 'Hareketi düzelt', kl ? el('p', { class: 'haber' }, kl) : kapali ? el('p', { class: 'haber' }, 'Bu ay kapatılmış. Yalnız resmi / gayri, ödeme şekli, açıklama gibi bilgiler değişir.') : r?.h.fatura_id ? el('p', { class: 'haber' }, 'Faturadan gelir. Tutar ve cari Faturalar sayfasından düzeltilir.') : null,
    alan('cari'), ikili('tutar', 'tarih'), ikili('santiye', 'tur'), ikili('fatura', 'sekil'), alan('odeyen'),
    el('details', { open: !yeni }, el('summary', {}, 'Diğer bilgiler'), el('div', { class: 'dizi' }, alan('alan'), ikili('kategori', 'blok'), el('p', { class: 'soluk' }, 'Kategori yazılan ödeme Ortak gider sayfasında da görünür.'), alan('aciklama'))), uyari,
    kl ? null : el('button', { type: 'button', class: 'ana', onclick: e => { const b = e.currentTarget; b.disabled = true; Promise.resolve(kaydet()).finally(() => { b.disabled = false; }); } }, yeni ? 'Ekle' : 'Kaydet'),
    r && ctx.veri.cariler.some(c => c.id === r.cari) ? el('button', { type: 'button', onclick: () => ctx.cariAc(r.cari, r.santiye) }, 'Carisini aç') : null,
    r && !silinecek(r) ? el('button', { type: 'button', class: 'tehlike', onclick: () => { if (!confirm('Bu satır silinsin mi? Geri al düğmesiyle geri gelir.')) return; kapa(); if (uygula('Satır silme', [{ id: r.id, eski: r.h, yeni: null }])) bildir('Satır silindi.', true); } }, 'Satırı sil') : null);
  const ilkler = Object.fromEntries(SUT.map(s => [s.ad, $('f-' + s.ad).value]));
  if (yeni) $('f-cari').focus();
}
function telSuz() {
  const ic = el('div', { class: 'dizi' }), y = el('select', { 'aria-label': 'Yıl', onchange: e => { F.yil = e.target.value; suz(); } }, ...[...$('yil').options].map(o => el('option', { value: o.value }, o.text))); y.value = F.yil;
  const ana = () => ic.replaceChildren(y, ...SUT.map(s => el('button', { type: 'button', class: 'sutun', onclick: () => ic.replaceChildren(el('button', { type: 'button', class: 'duz geri', onclick: ana }, '‹ Bütün sütunlar'), el('h2', {}, s.etiket), el('div', { class: 'acilir tabaka' }, suzgecIc(s))) }, el('span', {}, s.etiket), el('span', { class: 'soluk' }, F.sut[s.ad] ? suzgecYazi(s.ad, F.sut[s.ad]) : 'hepsi'))));
  ana(); const kapa = panel('Süz ve sırala', ic, el('button', { type: 'button', class: 'ana', onclick: () => kapa() }, 'Listeyi göster'));
}
function yardim() {
  const k = m => el('kbd', {}, m);
  panel('Nasıl kullanılır?', el('p', {}, 'Her satır bir ödeme ya da iştir; bütün şantiyeler ve yıllar tek tabloda durur. Alttaki toplamlar o an görünen satırlarındır.'),
    el('ol', {}, (dar() ? [['Sağ alttaki artıdan yeni hareket ekleyin.'], ['Bir karta dokunup bilgisini düzeltin.'], ['Süz düğmesinden cari, şantiye ya da tarih seçin.'], ['Seç deyip birkaç karta dokunun, hepsini birden doldurun.'], ['Üstteki geri oku son işlemi geri alır.']]
      : [['En alttaki boş satıra cariyi yazıp ', k('Tab'), ' ile tutara geçin, ', k('Enter'), ' ile ekleyin.'], ['Hücreye tıklayıp yazın. Tutara ', k('=5000-2250'), ' gibi hesap da yazılır.'], ['Sütun başlığına tıklayıp sıralayın ya da süzün. Kalan borç yalnız şantiye ve cari süzülünce görünür; yıl ya da başka süzgeç açıkken yanıltmasın diye gizlenir.'], ['Eksikler görünümünü açın, soldan satırları seçin, çıkan çubuktan resmi ya da gayri resmi doldurun.'], [k(CT + '+Z'), ' son işlemi geri alır. Excel’den kopyaladığınız satırlar ', k(CT + '+V'), ' ile alttaki boş satıra yapışır.']]).map(x => el('li', {}, x))),
    el('p', {}, el('b', {}, 'Kilitli satırlar: '), 'asgari, hakediş, çek gibi başka sayfadan gelenler burada değişmez, kendi sayfasından düzeltilir. Kapatılmış ayda tarih, şantiye, cari, tür ve tutar değişmez.'),
    el('p', { class: 'soluk' }, 'Yazdıklarınız hemen kaydedilir. Geri alma listesi sayfa yenilenince boşalır; eski işlemler Cari defterinin "İşlem geçmişi" sekmesindedir.'));
}
/* Testler için */
export const ic = { get K() { return K; }, get gor() { return gor; }, get F() { return F; }, get A() { return A; }, bitti: () => kuyruk };
