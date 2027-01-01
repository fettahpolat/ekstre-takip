/* Dekont işle sayfası: dekontu yükle, alıcının IBAN'ından carisi bulunsun, onaylayınca cariye yazılsın. Arşivdeki dekontlardan IBAN toplar ve duran ödemelere dekontu bağlar.
   Kurallar js/dekont-esle.js'te. Siz "Yaz" demeden hiçbir kayıt yazılmaz; resmi / gayri resmi tahmin edilmez.
   ui.js bağlamı: masaCtx + { tum, dekontOku(dosya), kutudakiler(), belgeYaz(dosya, tarih), altaYonlendir, santiyeCariEkle, odeyenler(), bizimAdlar() } */
import { el, tl, tr } from './dom.js';
import * as E from './dekont-esle.js';
import { ibanBankasi, ibanGizli } from './iban.js';
import { ibanEkle } from './kisi-ui.js';
import { FATURA_TURLERI, GERMBA } from './defter.js';

let D = { l: [], is: null, sonuc: null, arsiv: null, sirket: undefined };
const sec = (deger, secenek, f, ad) => el('select', { 'aria-label': ad, onchange: e => f(e.target.value) }, secenek.map(([v, y]) => el('option', { value: v, selected: v === (deger ?? '') }, y)));
const TUR = [['', 'Seçin'], ...Object.entries(FATURA_TURLERI).filter(([k]) => k !== 'slip')];

export function sayfa(ctx) {
  const v = ctx.veri, bas = el('h1', {}, 'Dekont işle'), sirket = ctx.S.aktifSirket()?.id ?? null;
  if (v.v11Yok) return [bas, ctx.uyari('k', 'Bu sayfa için supabase/migrations klasöründeki 011 çalıştırılmış olmalı.')];
  if (v.v38Yok) return [bas, ctx.uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Dekonttan cari bulmak için Supabase SQL Editor'de supabase/migrations/038_kisi_karti.sql bir kez çalıştırılmalı.")];
  if (D.sirket !== sirket) D = { l: [], is: null, sonuc: null, arsiv: null, sirket };
  const kutuda = ctx.kutudakiler();
  const giris = el('input', { type: 'file', multiple: true, accept: '.pdf,.jpg,.jpeg,.png', disabled: !!D.is, onchange: e => { const f = [...e.target.files]; e.target.value = ''; oku(ctx, f.map(x => ({ dosya: x }))); } });
  return [bas,
    el('p', { class: 'soluk' }, `Dekontu seçin: alıcının IBAN'ı kayıtlıysa kime ait olduğu, hangi carinin hesabına yazılacağı kendiliğinden bulunur. Kayıtlı ${v.ibanlar.length} IBAN var.`),
    el('div', { class: 'satir filtre' }, el('label', { class: 'dugme-dosya' }, 'Dekont seç (PDF veya resim) ', giris), kutuda.length ? ctx.btn(`Gelen kutusundaki ${kutuda.length} dosyayı oku`, () => oku(ctx, kutuda.map(k => ({ kutu: k }))), 'kucuk') : null),
    D.is ? ctx.uyari('', el('span', { role: 'status', id: 'dk-is' }, D.is)) : null, D.sonuc ? ctx.uyari('y', D.sonuc) : null,
    D.l.length ? okunanlar(ctx) : null, arsiv(ctx)].flat().filter(Boolean);
}
const isYaz = (ctx, m) => { const k = document.getElementById('dk-is'); const ilk = !D.is; D.is = m; if (k && m) k.textContent = m; else if (ilk || !m) ctx.ciz(); };
const bulucu = ctx => ({ ...ctx.tum, hareketler: ctx.tum.cari_hareketleri, odeyenler: ctx.odeyenler() });

async function oku(ctx, liste) {
  if (D.is) return; D.sonuc = null; const hatalar = [];
  for (const [n, x] of liste.entries()) {
    isYaz(ctx, `${n + 1} / ${liste.length} dekont okunuyor…`);
    try {
      const o = await ctx.dekontOku(x); if (D.l.some(y => y.ozet === o.ozet)) continue;
      const d = E.dekontCoz(o.metin, o.kaynak); D.l.push(hazirla(ctx, { ...x, ad: o.ad, ozet: o.ozet, d }));
    } catch (e) { hatalar.push(`${x.dosya?.name || x.kutu?.dosya_adi || 'dosya'}: ${e.message}`); }
  }
  await ctx.okumaBitti(); D.is = null; if (hatalar.length) alert(`Okunamayan dosya:\n${hatalar.slice(0, 10).join('\n')}`); ctx.ciz();
}
function hazirla(ctx, x) {
  const o = E.oner(x.d, bulucu(ctx)), islenmis = ctx.tum.cari_hareketleri.find(h => h.dekont_ozet === x.ozet);
  return { ...x, o, islenmis, cari_id: o.cari_id || '', isci: o.isci, santiye_id: o.santiye_id || '', tarih: x.d.tarih || '', tutar: x.d.tutar, fatura_turu: o.kayitli?.fatura_turu || o.fatura_turu || '', odeyen: o.odeyen || GERMBA, ibanYaz: !!x.d.aliciIban && o.durum !== 'bizim', secili: !islenmis && !x.d.gelen && o.durum === 'bulundu' && !!x.d.tarih && !!x.d.tutar && !!(o.santiye_id) };
}
const kisiListesi = V => [...V.cariler.map(c => ({ ad: c.ad, cari_id: c.id, isci: null })), ...V.isciler.filter(i => i.cari_id && !V.cariler.some(c => c.id === i.cari_id && E.ad_(c.ad) === E.ad_(i.ad))).map(i => ({ ad: `${i.ad} (${V.cariler.find(c => c.id === i.cari_id)?.ad} ekibi)`, cari_id: i.cari_id, isci: i }))].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
/* Kime: listeden seçilir; listede yoksa yeni cari açılır */
function kimeGir(ctx, kisiler, deger, f) {
  return el('input', { type: 'text', list: 'dk-kisiler', value: deger, placeholder: 'Cari veya kişi adı', 'aria-label': 'Kime', onchange: async e => {
    const m = e.target.value.trim(); if (!m) return f(null);
    const k = kisiler.find(x => E.ad_(x.ad) === E.ad_(m)); if (k) return f(k);
    if (!confirm(`"${m}" adında cari yok. Yeni cari olarak açılsın mı?`)) { e.target.value = deger; return; }
    try { const [c] = await ctx.S.ekle('cariler', { ad: m.slice(0, 120) }); ctx.tum.cariler.push(c); f({ ad: c.ad, cari_id: c.id, isci: null }); } catch (h) { alert('Hata: ' + h.message); }
  } });
}
const kisiAdi = (V, cari_id, isci) => (isci && !V.cariler.some(c => c.id === cari_id && E.ad_(c.ad) === E.ad_(isci.ad)) ? `${isci.ad} (${V.cariler.find(c => c.id === cari_id)?.ad} ekibi)` : V.cariler.find(c => c.id === cari_id)?.ad || '');

function okunanlar(ctx) {
  const V = ctx.tum, kisiler = kisiListesi(V), yaz = D.l.filter(x => x.secili).length;
  const durum = x => (x.islenmis ? ctx.rozet('Zaten işlenmiş', 'y') : x.d.gelen ? ctx.rozet('Bize gelen para: ödeme olarak yazılmaz', '') : x.o.durum === 'bizim' ? ctx.rozet('Kendi hesabımıza', '') : x.o.kayitli ? ctx.rozet('Cariye yazılmış, dekontu bağlanacak', 'y') : x.o.bordro ? ctx.rozet(`${ctx.ayYazi(x.o.bordro.ay)} asgarisi ödendi olacak`, 'y') : x.o.nasil === 'iban' ? ctx.rozet("IBAN'dan bulundu", 'y') : x.o.nasil === 'ad' ? ctx.rozet('Adından bulundu', 'y') : x.o.nasil === 'benzer' ? ctx.rozet('Adı benziyor, kontrol edin', 's_') : x.cari_id ? ctx.rozet('Siz seçtiniz', 'y') : ctx.rozet('Kim olduğunu seçin', 's_'));
  const degis = (x, a) => v => { x[a] = v; if (['cari_id', 'tutar', 'tarih'].includes(a)) { const y = E.oner({ ...x.d, tutar: x.tutar, tarih: x.tarih }, bulucu(ctx)); x.o.kayitli = y.kayitli; } ctx.ciz(); };
  return [el('h2', {}, `Okunan dekontlar (${D.l.length})`), el('datalist', { id: 'dk-kisiler' }, kisiler.map(k => el('option', { value: k.ad }))),
    ctx.tablo(['Yaz', 'Dekont', 'Tarih', 'Tutar (TL)', 'Kime', 'Şantiye', 'Resmi / gayri', 'Ödeyen', 'Durum'], D.l.map(x => { const kapali = x.islenmis || x.d.gelen || x.o.durum === 'bizim'; return [
      el('input', { type: 'checkbox', checked: x.secili, disabled: kapali, 'aria-label': `${x.ad} yazılsın`, onchange: e => { x.secili = e.target.checked; ctx.ciz(); } }),
      el('div', {}, x.ad, el('div', { class: 'soluk' }, [x.d.alici, x.d.aliciIban ? ibanGizli(x.d.aliciIban) : 'IBAN okunamadı', ibanBankasi(x.d.aliciIban)].filter(Boolean).join(' · ')), x.d.aciklama ? el('div', { class: 'soluk' }, x.d.aciklama) : null),
      kapali ? tr(x.tarih) : el('input', { type: 'date', value: x.tarih, 'aria-label': 'Tarih', onchange: e => degis(x, 'tarih')(e.target.value) }),
      kapali ? tl(x.tutar) : el('input', { type: 'text', inputMode: 'decimal', size: 11, value: x.tutar == null ? '' : String(x.tutar).replace('.', ','), 'aria-label': 'Tutar', onchange: e => { try { degis(x, 'tutar')(ctx.sayiOku(e.target.value)); } catch (h) { alert(h.message); } } }),
      kapali ? '—' : el('div', {}, kimeGir(ctx, kisiler, kisiAdi(V, x.cari_id, x.isci), k => { const y = E.oner({ ...x.d, tutar: x.tutar, tarih: x.tarih }, { ...bulucu(ctx), ibanlar: k ? [{ iban: x.d.aliciIban || 'x', cari_id: k.isci ? null : k.cari_id, isci_id: k.isci?.id || null }] : [] });
        x.cari_id = k?.cari_id || ''; x.isci = k?.isci || null; x.o = { ...x.o, durum: k ? 'bulundu' : 'bilinmiyor', nasil: null, kayitli: x.d.aliciIban ? y.kayitli : null, bordro: x.d.aliciIban ? y.bordro : null }; x.santiye_id ||= (x.d.aliciIban && y.santiye_id) || ''; x.secili = !!k && !!x.tarih && !!x.tutar && !!x.santiye_id; ctx.ciz(); }),
        x.d.aliciIban && x.o.nasil !== 'iban' && x.cari_id ? el('label', { class: 'onay' }, el('input', { type: 'checkbox', checked: x.ibanYaz, onchange: e => { x.ibanYaz = e.target.checked; } }), "IBAN'ı bu kişiye kaydet") : null),
      kapali ? '—' : sec(x.santiye_id, [['', 'Seçin'], ...V.santiyeler.map(s => [s.id, s.ad])], v => { x.santiye_id = v; x.secili ||= !!v && !!x.cari_id && !!x.tarih && !!x.tutar; ctx.ciz(); }, 'Şantiye'),
      kapali ? '—' : x.o.bordro ? 'Resmi' : sec(x.fatura_turu, TUR, v => { x.fatura_turu = v; }, 'Resmi / gayri'),
      kapali ? '—' : el('input', { type: 'text', size: 12, list: 'dk-odeyenler', value: x.odeyen, 'aria-label': 'Ödeyen', onchange: e => { x.odeyen = e.target.value.trim() || GERMBA; } }), durum(x)]; }), { sayisal: [] }),
    el('datalist', { id: 'dk-odeyenler' }, ctx.odeyenler().map(o => el('option', { value: o }))),
    el('div', { class: 'satir' }, ctx.btn(`${yaz} dekontu yaz`, () => yazHepsi(ctx), 'ana'), ctx.btn('Listeyi temizle', () => { D.l = []; D.sonuc = null; ctx.ciz(); }, 'kucuk')),
    el('p', { class: 'soluk' }, 'Resmi / gayri boş bırakılırsa ödeme yazılır ama "Resmi mi yazılmamış" listesinde kalır. Kişinin kartında o IBAN için seçim yapılmışsa buraya hazır gelir.')];
}
async function yazHepsi(ctx) {
  const l = D.l.filter(x => x.secili); if (!l.length) return alert('Yazılacak dekont işaretleyin.');
  const eksik = l.filter(x => !x.cari_id || !x.santiye_id || !x.tarih || !(x.tutar > 0)); if (eksik.length) return alert(`Eksik bilgi var: ${eksik.map(x => x.ad).slice(0, 5).join(', ')}. Kime, şantiye, tarih ve tutar gerekli.`);
  const bosluk = l.filter(x => !x.fatura_turu && !x.o.bordro && !x.o.kayitli).length;
  if (!confirm(`${l.length} dekont yazılacak: ${l.filter(x => x.o.kayitli).length} duran ödemeye bağlanacak, ${l.filter(x => x.o.bordro).length} asgari ödendi olacak, ${l.filter(x => !x.o.kayitli && !x.o.bordro).length} yeni ödeme eklenecek.${bosluk ? `\n${bosluk} ödemede resmi / gayri seçilmedi.` : ''}\n\nDevam edilsin mi?`)) return;
  const { S } = ctx, bitti = new Set(), bordrolu = []; let hata = null;
  try {
    for (const [n, x] of l.entries()) {
      isYaz(ctx, `${n + 1} / ${l.length} dekont yazılıyor…`);
      const dosya = x.dosya ? await ctx.belgeYaz(x.dosya, x.tarih) : null, ozet = dosya?.ozet || x.ozet;
      if (x.o.kayitli) await S.guncelle('cari_hareketleri', x.o.kayitli.id, { dekont_ozet: ozet, ...(x.o.kayitli.odeme_turu ? {} : { odeme_turu: 'eft' }), ...(!x.o.kayitli.fatura_turu && x.fatura_turu ? { fatura_turu: x.fatura_turu } : {}) });
      else if (x.o.bordro) { await S.guncelle('bordro', x.o.bordro.id, { durum: 'odendi', odeme_tarihi: x.tarih, odeyen: x.odeyen }); bordrolu.push(['bordro:' + x.o.bordro.id, ozet]); }
      else { const k = ctx.altaYonlendir({ santiye_id: x.santiye_id, cari_id: x.cari_id, tarih: x.tarih, tur: 'odeme', tutar: x.tutar, fatura_turu: x.fatura_turu || null, odeme_turu: 'eft', odeyen: x.odeyen.slice(0, 60), alan: (x.isci?.ad || x.d.alici || '').slice(0, 120) || null, aciklama: x.d.aciklama?.slice(0, 500) || 'Dekonttan', dekont_ozet: ozet }); await S.ekle('cari_hareketleri', k); await ctx.santiyeCariEkle(x.santiye_id, x.cari_id); }
      if (x.ibanYaz && x.d.aliciIban && !ctx.tum.ibanlar.some(i => i.iban === x.d.aliciIban)) await ibanEkle(ctx, { ...(x.isci ? { isci_id: x.isci.id } : { cari_id: x.cari_id }), iban: x.d.aliciIban, sahip_ad: E.adPuani(x.d.alici, x.isci?.ad || kisiAdi(ctx.tum, x.cari_id)) ? null : x.d.alici });
      if (x.kutu) await S.guncelle('gelen_kutusu', x.kutu.id, { durum: 'islendi', neden: null });
      bitti.add(x);
    }
    if (bordrolu.length) { const h = await S.tabloOku('cari_hareketleri'); for (const [k, ozet] of bordrolu) { const y = h.find(x => x.kaynak === k); if (y) await S.guncelle('cari_hareketleri', y.id, { dekont_ozet: ozet }); } }
  } catch (e) { hata = e.message; }
  D.is = null; D.l = D.l.filter(x => !bitti.has(x)); D.sonuc = `${bitti.size} dekont yazıldı.`; await ctx.yenile();
  D.l = D.l.map(x => hazirla(ctx, x)); ctx.ciz(); if (hata) alert(`Yarıda kaldı: ${bitti.size} dekont yazıldı. Nedeni: ${hata}`);
}

/* ---------- Arşiv: WhatsApp'tan gelen dekontların okunmuş yazısı ---------- */
function arsiv(ctx) {
  const V = ctx.tum, a = D.arsiv, bas = el('h2', {}, 'Arşivdeki dekontlar');
  if (!a) return [bas, el('p', { class: 'soluk' }, "WhatsApp'tan gelen dekontların yazısı sitede okunmuş durumda. Tarayınca kime hangi IBAN'dan para gittiği bulunur; onayladığınız IBAN kişinin kartına yazılır ve duran ödemelere dekontu bağlanır. Taramak hiçbir şey yazmaz."), ctx.btn('Arşivi tara', () => tara(ctx), 'ana')];
  const kisiler = kisiListesi(V), secili = a.kisiler.filter(x => x.secili && x.cari_id), tanidik = a.kisiler.filter(x => x.cari_id), yabanci = a.kisiler.filter(x => !x.cari_id), goster = a.hepsi ? yabanci : yabanci.slice(0, 25);
  const satir = x => [el('input', { type: 'checkbox', checked: x.secili, disabled: !x.cari_id, 'aria-label': `${x.ad} IBAN'ı kaydedilsin`, onchange: e => { x.secili = e.target.checked; ctx.ciz(); } }), x.ad || '—', el('span', {}, ibanGizli(x.iban), el('div', { class: 'soluk' }, ibanBankasi(x.iban))), String(x.adet), tl(x.toplam / 100), tr(x.son || null), kimeGir(ctx, kisiler, kisiAdi(V, x.cari_id, x.isci), k => { x.cari_id = k?.cari_id || ''; x.isci = k?.isci || null; x.nasil = 'siz'; x.secili = !!k; ctx.ciz(); }), x.nasil === 'ad' ? ctx.rozet('Aynı ad', 'y') : x.nasil === 'benzer' ? ctx.rozet('Adı benziyor', 's_') : x.nasil === 'siz' ? ctx.rozet('Siz seçtiniz', 'y') : '—', sec(x.fatura_turu, [['', 'Her seferinde sor'], ...TUR.slice(1)], v => { x.fatura_turu = v; }, 'Bu hesaba giden para')];
  const BAS = ['Kaydet', 'Dekonttaki ad', 'IBAN', 'Dekont', 'Toplam (TL)', 'Son', 'Kime ait', 'Nasıl bulundu', 'Giden para'];
  return [bas, el('p', {}, `${a.adet} dekont okundu. ${tanidik.length} IBAN'ın sahibi bulundu, ${yabanci.length} IBAN'ın sahibi kayıtlı değil.`),
    el('datalist', { id: 'dk-kisiler' }, kisiler.map(k => el('option', { value: k.ad }))),
    a.bizim.length ? [el('h3', {}, 'Bizim hesaplarımız'), el('p', { class: 'soluk' }, 'Para buralardan çıkıyor. Kime ait olduğunu işaretleyince dekontta kimin ödediği kendiliğinden yazılır. Bizim olmayanı işaretlemeyin.'),
      ctx.tablo(['Kaydet', 'Dekonttaki ad', 'IBAN', 'Dekont', 'Ödeyen adı'], a.bizim.map(x => [el('input', { type: 'checkbox', checked: x.secili, 'aria-label': `${x.ad} bizim hesap`, onchange: e => { x.secili = e.target.checked; } }), x.ad || '—', el('span', {}, ibanGizli(x.iban), el('div', { class: 'soluk' }, ibanBankasi(x.iban))), String(x.adet), el('input', { type: 'text', list: 'dk-odeyenler', value: x.odeyen, 'aria-label': 'Ödeyen adı', onchange: e => { x.odeyen = e.target.value.trim(); } })]), { sayisal: [3] }), D.l.length ? null : el('datalist', { id: 'dk-odeyenler' }, ctx.odeyenler().map(o => el('option', { value: o })))] : null,
    tanidik.length ? [el('h3', {}, `Sahibi bulunan IBAN'lar (${tanidik.length})`), ctx.tablo(BAS, tanidik.map(x => () => satir(x)), { sayisal: [3, 4] })] : null,
    yabanci.length ? [el('h3', {}, `Sahibi kayıtlı olmayanlar (${yabanci.length})`), el('p', { class: 'soluk' }, 'Cariniz olan birini görürseniz "Kime ait" kutusuna yazın; ilgisiz olanları boş bırakın.'), ctx.tablo(BAS, goster.map(x => () => satir(x)), { sayisal: [3, 4] }), goster.length < yabanci.length ? ctx.btn(`Kalan ${yabanci.length - goster.length} tanesini göster`, () => { a.hepsi = true; ctx.ciz(); }, 'kucuk') : null] : null,
    el('div', { class: 'satir' }, ctx.btn(`${secili.length + a.bizim.filter(x => x.secili).length} IBAN'ı kaydet`, () => ibanlariYaz(ctx), 'ana'), ctx.btn('Kapat', () => { D.arsiv = null; ctx.ciz(); }, 'kucuk')),
    el('h3', {}, 'Duran ödemelere dekont bağla'), a.bag.length ? [el('p', {}, `${a.bag.length} ödemenin dekontu arşivde bulundu (aynı kişi, aynı tutar, en çok 3 gün fark). Bağlanınca satırda "Aç" düğmesi çıkar; ödeme şekli boşsa EFT yazılır. Tutar ve tarih değişmez.`),
      ctx.tablo(['Cari', 'Ödeme tarihi', 'Dekont tarihi', 'Tutar (TL)', 'Dekonttaki alıcı'], a.bag.slice(0, 15).map(b => [V.cariler.find(c => c.id === b.hareket.cari_id)?.ad || '—', tr(b.hareket.tarih), tr(b.dekont.tarih), tl(b.hareket.tutar), b.dekont.alici || '—']), { sayisal: [3] }), a.bag.length > 15 ? el('p', { class: 'soluk' }, `ve ${a.bag.length - 15} ödeme daha`) : null, ctx.btn(`${a.bag.length} ödemeye dekontunu bağla`, () => bagla(ctx), 'ana')] : el('p', { class: 'soluk' }, 'Bağlanacak ödeme bulunamadı. Önce IBAN\'ları kaydederseniz daha çok eşleşme çıkar.')].flat(Infinity).filter(Boolean);
}
const aramayiKur = (ctx, dekontlar) => {
  const V = bulucu(ctx), t = E.ibanTopla(dekontlar, { ...V, bizimAdlar: ctx.bizimAdlar() }), od = ctx.odeyenler();
  D.arsiv = { dekontlar, adet: dekontlar.length, hepsi: false, bag: E.dekontBagla(dekontlar, V), bizim: t.bizim.map(x => ({ ...x, secili: x.kesin, odeyen: E.odeyenOner(x.ad, od) || x.ad })),
    kisiler: t.kisiler.map(x => ({ ...x, cari_id: x.oneri?.cari_id || '', isci: x.oneri?.isci || null, nasil: x.oneri?.nasil || null, secili: x.oneri?.nasil === 'ad', fatura_turu: '' })) };
};
async function tara(ctx) {
  if (D.is) return; isYaz(ctx, 'Arşiv okunuyor…');
  try { const l = await ctx.S.dekontMetinleri(n => isYaz(ctx, `${n.toLocaleString('tr-TR')} dosya okundu…`)); aramayiKur(ctx, l.map(x => ({ ozet: x.ozet, ...E.dekontCoz(x.metin) })).filter(d => d.aliciIban)); } catch (e) { alert('Hata: ' + e.message); }
  D.is = null; ctx.ciz();
}
async function ibanlariYaz(ctx) {
  const a = D.arsiv, kisi = a.kisiler.filter(x => x.secili && x.cari_id), biz = a.bizim.filter(x => x.secili && x.odeyen); if (!kisi.length && !biz.length) return alert('Kaydedilecek IBAN işaretleyin.');
  if (!confirm(`${kisi.length} kişi ya da firmanın, ${biz.length} bizim hesabın IBAN'ı kaydedilsin mi?`)) return;
  let n = 0, hata = null; isYaz(ctx, "IBAN'lar yazılıyor…");
  try { for (const x of biz) { await ibanEkle(ctx, { odeyen: x.odeyen.slice(0, 60), iban: x.iban }); n++; } for (const x of kisi) { await ibanEkle(ctx, { ...(x.isci ? { isci_id: x.isci.id } : { cari_id: x.cari_id }), iban: x.iban, fatura_turu: x.fatura_turu, sahip_ad: E.adPuani(x.ad, x.isci?.ad || kisiAdi(ctx.tum, x.cari_id)) ? null : x.ad.slice(0, 120) || null }); n++; } } catch (e) { hata = e.message; }
  D.is = null; D.sonuc = `${n} IBAN kaydedildi.`; await ctx.yenile(); aramayiKur(ctx, a.dekontlar); ctx.ciz(); if (hata) alert(`${n} IBAN yazıldı, sonra durdu: ${hata}`);
}
async function bagla(ctx) {
  const a = D.arsiv, l = a.bag; if (!confirm(`${l.length} ödemeye arşivdeki dekontu bağlansın mı? Tutar, tarih ve resmi / gayri bilgisi değişmez.`)) return;
  let n = 0, hata = null;
  try { for (const b of l) { isYaz(ctx, `${n + 1} / ${l.length} dekont bağlanıyor…`); await ctx.S.guncelle('cari_hareketleri', b.hareket.id, { dekont_ozet: b.dekont.ozet, ...(b.hareket.odeme_turu ? {} : { odeme_turu: 'eft' }) }); n++; } } catch (e) { hata = e.message; }
  D.is = null; D.sonuc = `${n} ödemeye dekontu bağlandı.`; await ctx.yenile(); aramayiKur(ctx, a.dekontlar); ctx.ciz(); if (hata) alert(`${n} ödeme bağlandı, sonra durdu: ${hata}`);
}
