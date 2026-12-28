/* Patron ekranları: ana paneldeki genel durum, borç ve alacak yaşları, aylık patron raporu. Hesaplar js/patron.js'te; bağlamı (ctx) js/ui.js verir. */
import { el, tl, tr } from './dom.js';
import { borcYaslari, aylikOzet, kurulumAdimlari } from './patron.js';
import { dagit, listeDurumu } from './odeme-listesi.js';
import { butceDurumu } from './butce.js';
import { firmalar } from './firma.js';
import { kdvYili, yasalTakvim } from './kdv.js';
import { ayFisleri } from './isletme-hesap.js';
import { addDays } from './engine.js';

let secilenAy = '', acikListe = '', taslak = null;   // taslak: { butce, tutar: Map(cariId → yazılan) }
const soluk = m => el('p', { class: 'soluk yazdirma-yok' }, m);
const olcu = (ctx, ad, t, not) => ctx.kutu(el('div', { class: 'soluk' }, ad), el('div', { class: 'sayi' }, tl(t) + ' TL'), not ? el('div', { class: 'soluk' }, not) : null);
const topla = l => l.reduce((t, x) => t + Math.round(x.tutar * 100), 0) / 100;
const butce = (ctx, id) => butceDurumu({ butce: ctx.veri.butce_kalemleri, hareketler: ctx.hareketler(), cariler: ctx.veri.cariler, vergi: ctx.veri.vergi_odemeleri, daireler: ctx.veri.daireler }, id);

/* ---------- Ana panelin üst bölümü ---------- */
export function panelOzeti(ctx) {
  const { veri, bugun, btn, kutu, rozet, tablo, git } = ctx;
  if (veri.v4Yok) return [];
  const gizli = veri.ayarlar.find(a => a.anahtar === 'kurulum_gizli')?.deger === true, eksikFirma = veri.v20Yok || veri.v8Yok ? 0 : firmalar(veri.faturalar, veri.cariler).filter(f => !f.cari).length;
  const adim = kurulumAdimlari(veri, { firmaSayisi: eksikFirma }), kalan = adim.filter(a => !a.tamam);
  const y = borcYaslari(ctx.hareketler(), veri.cariler, bugun), n = ctx.nakitKalemleri(), son = addDays(bugun, 30), giris = n.filter(x => x.yon === 'giris' && x.tarih >= bugun && x.tarih <= son), cikis = n.filter(x => x.yon === 'cikis' && x.tarih <= son);
  const s = veri.santiyeler.filter(x => x.aktif !== false).map(x => ({ x, d: butce(ctx, x.id), b: borcYaslari(ctx.hareketler(), veri.cariler, bugun, { santiyeId: x.id }) }));
  return [
    kalan.length && !gizli ? kutu(el('div', { class: 'satir', style: 'justify-content:space-between;margin:0' }, el('b', {}, `Kullanıma hazırlık: ${adim.length - kalan.length} / ${adim.length} adım tamam`), btn('Gizle', async () => { await ctx.ayarYaz('kurulum_gizli', true); await ctx.yenile(); }, 'kucuk')),
      el('progress', { value: adim.length - kalan.length, max: adim.length, 'aria-label': 'Hazırlık ilerlemesi' }),
      adim.map(a => el('div', { class: 'is-satiri' }, a.tamam ? rozet('Tamam', 'y') : rozet('Bekliyor', 's_'), el('span', {}, el('b', {}, a.ad), a.tamam ? null : el('div', { class: 'soluk' }, a.neden)), a.tamam ? null : btn('Aç ›', () => git(a.sayfa), 'kucuk')))) : null,
    el('div', { class: 'izgara' }, olcu(ctx, 'Carilere borcumuz', y.borcToplam.kalan, btn(y.borcToplam.ustu ? `${tl(y.borcToplam.ustu)} TL'si 90 günü geçti ›` : 'Kime ne kadar ›', () => git('borcYasi'), 'kucuk')),
      olcu(ctx, 'Carilerden alacağımız', y.alacakToplam.kalan, 'Fazla ödeme ve ödenmemiş satış'),
      olcu(ctx, '30 günde ödenecek (geciken dahil)', topla(cikis), btn('Nakit akışı ›', () => git('nakit'), 'kucuk')), olcu(ctx, '30 günde gelecek', topla(giris), 'Çek ve daire taksiti')),
    el('h2', {}, 'Şantiyeler'),
    tablo(['Şantiye', 'Maliyet', 'Carilere borç', 'Satış', 'Bugünkü sonuç', 'Bütçe'], s.map(({ x, d, b }) => { const asan = d.gider.filter(g => g.durum === 'asildi').length;
      return [el('b', {}, x.ad), tl(d.giderToplam.gerceklesen), tl(b.borcToplam.kalan), tl(d.gelir.satis), tl(d.sonuc.bugune), !d.giderToplam.butce ? rozet('Bütçe yok') : asan ? rozet(`${asan} kalem aşıldı`, 'k') : rozet('Uygun', 'y')]; }),
      { sayisal: [1, 2, 3, 4], bos: 'Devam eden şantiye yok.', tikla: j => ctx.menudenGit('santiye', s[j].x.id) }),
  ];
}

/* ---------- Borç ve alacak yaşları ---------- */
const YAS_BASLIK = ['Cari', 'Kalan', '0-30 gün', '31-60 gün', '61-90 gün', '90 günden eski', 'En eskisi'];
const yasTablo = (ctx, l, t, bos) => ctx.tablo(YAS_BASLIK, l.map(x => [el('b', {}, x.ad), tl(x.kalan), ...['gun30', 'gun60', 'gun90'].map(a => x[a] ? tl(x[a]) : '—'), x.ustu ? ctx.rozet(tl(x.ustu), 'k') : '—', tr(x.enEski)]),
  { sayisal: [1, 2, 3, 4, 5], bos, tikla: j => ctx.cariAc(l[j].cariId, ''), alt: l.length ? ['Toplam', tl(t.kalan), tl(t.gun30), tl(t.gun60), tl(t.gun90), tl(t.ustu), ''] : undefined });
export function borcYasi(ctx) {
  const y = borcYaslari(ctx.hareketler(), ctx.veri.cariler, ctx.bugun);
  return [el('h1', { class: 'yazdirma-yok' }, 'Borç ve alacak yaşları'), el('div', { class: 'yazdirma-baslik' }, el('h2', {}, 'Borç ve alacak yaşları'), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(ctx.bugun)}`)),
    soluk('Kime ne kadar zamandır borçluyuz? Yapılan ödeme en eski borçtan düşülür. Örnek: Eylül\'de 100.000, Kasım\'da 50.000 TL mal alıp 100.000 TL ödediyseniz Eylül kapanır, açık kalan Kasım\'ın 50.000 TL\'sidir.'),
    el('div', { class: 'satir yazdirma-yok', style: 'margin-bottom:12px' }, ctx.btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    el('h2', {}, `Borcumuz olanlar (${y.borc.length})`), yasTablo(ctx, y.borc, y.borcToplam, 'Borç görünen cari yok.'),
    el('h2', {}, `Alacağımız olanlar (${y.alacak.length})`), yasTablo(ctx, y.alacak, y.alacakToplam, 'Alacak görünen cari yok.')];
}

/* ---------- Haftalık ödeme listesi ---------- */
export function odemeListesi(ctx) {
  const { veri, bugun, btn, kutu, rozet, tablo } = ctx, h = ctx.hareketler(), cari = new Map(veri.cariler.map(c => [c.id, c.ad]));
  const listeler = veri.ayarlar.find(a => a.anahtar === 'odeme_listeleri')?.deger || [];   // en yeni başta
  const { borc, borcToplam } = borcYaslari(h, veri.cariler, bugun);
  const kaydet = async l => { await ctx.ayarYaz('odeme_listeleri', l.sort((a, b) => b.tarih.localeCompare(a.tarih)).slice(0, 52)); await ctx.yenile(); };
  const baslik = (alt) => [el('h1', { class: 'yazdirma-yok' }, 'Ödeme listesi'), el('div', { class: 'rapor-baslik' }, el('div', {}, el('b', {}, ctx.sirketAdi), el('div', {}, 'Ödeme listesi')), el('div', { class: 'soluk' }, alt))];

  if (taslak) {
    const t = taslak, toplamYazi = el('b'), girdiler = new Map();
    const oku = () => borc.map(b => ({ cariId: b.cariId, tutar: ctx.sayiOku(girdiler.get(b.cariId).value) || 0 }));
    const guncelle = () => { let l; try { l = oku(); } catch { toplamYazi.textContent = 'Tutarlardan biri okunamadı'; return; } const top = l.reduce((a, x) => a + Math.round(x.tutar * 100), 0) / 100, elde = t.butce || 0; toplamYazi.textContent = `Liste toplamı ${tl(top)} TL` + (elde ? (top > elde ? `, eldekinden ${tl(top - elde)} TL fazla` : `, elde kalan ${tl(elde - top)} TL`) : ''); };
    const yaz = v => (v ? tl(v) : '');
    for (const b of borc) girdiler.set(b.cariId, el('input', { inputMode: 'decimal', size: 10, 'aria-label': `${b.ad} ödenecek tutar`, value: t.tutar.get(b.cariId) || '', oninput: e => { t.tutar.set(b.cariId, e.target.value); guncelle(); } }));
    const eldeki = el('input', { inputMode: 'decimal', 'aria-label': 'Eldeki para', placeholder: 'örnek 500.000', value: t.butce ? yaz(t.butce) : '' });
    const yakin = ctx.nakitKalemleri().filter(x => x.yon === 'cikis' && x.tarih <= addDays(bugun, 7)), yakinT = topla(yakin);
    guncelle();
    return [el('h1', {}, 'Yeni ödeme listesi'),
      soluk('Bu hafta ödeyebileceğiniz parayı yazıp "Dağıt" deyin: para önce en eski borçlara paylaştırılır. Örnek: elde 100.000 TL, 90 günü geçmiş 60.000 ve yeni 80.000 TL borç varsa ilkine 60.000, ikinciye 40.000 yazılır. Tutarları elle değiştirebilirsiniz.'),
      yakinT ? el('div', { class: 'uyari s_' }, `Dikkat: 7 gün içinde ayrıca ${tl(yakinT)} TL çek, taksit, kart, vergi gibi vadesi belli ödeme var. Eldeki paradan önce onu ayırın.`) : null,
      kutu(el('div', { class: 'satir' }, el('label', {}, 'Eldeki para (TL)', eldeki), btn('Dağıt', () => { t.butce = ctx.sayiOku(eldeki.value) || 0; if (!(t.butce > 0)) throw new Error('Eldeki parayı yazın.'); t.tutar = new Map(dagit(borc, t.butce).map(x => [x.cariId, yaz(x.tutar)])); ctx.ciz(); }, 'ana'), btn('Tutarları temizle', () => { t.tutar = new Map(); ctx.ciz(); }))),
      tablo(['Cari', 'Borcumuz', '90 günden eski', 'En eskisi', 'Bu hafta ödenecek (TL)'], borc.map(b => [el('b', {}, b.ad), tl(b.kalan), b.ustu ? rozet(tl(b.ustu), 'k') : '—', tr(b.enEski), girdiler.get(b.cariId)]), { sayisal: [1, 2], bos: 'Borç görünen cari yok. Ödeme listesi, carilerdeki borçlardan oluşur.', alt: borc.length ? ['Toplam', tl(borcToplam.kalan), tl(borcToplam.ustu), '', ''] : undefined }),
      el('div', { style: 'height:12px' }), kutu(toplamYazi, el('div', { class: 'satir', style: 'margin-top:10px' }, btn('Listeyi kaydet', async () => {
        const satirlar = oku().filter(x => x.tutar);
        if (!satirlar.length) throw new Error('En az bir cariye tutar yazın.');
        if (satirlar.some(x => x.tutar < 0)) throw new Error('Tutar eksi olamaz.');
        const asan = satirlar.filter(x => Math.round(x.tutar * 100) > Math.round(borc.find(b => b.cariId === x.cariId).kalan * 100));
        if (asan.length && !confirm(`${asan.map(x => cari.get(x.cariId)).join(', ')} için borçtan fazla tutar yazılmış (avans olur). Devam?`)) return;
        if (listeler.some(x => x.tarih === bugun) && !confirm('Bugün için kayıtlı bir liste var; yerine bu konsun mu?')) return;
        taslak = null; acikListe = bugun; await kaydet([{ tarih: bugun, satirlar }, ...listeler.filter(x => x.tarih !== bugun)]);
      }, 'ana'), btn('Vazgeç', () => { taslak = null; ctx.ciz(); })))].filter(Boolean);
  }

  const i = Math.max(0, listeler.findIndex(x => x.tarih === acikListe)), l = listeler[i];
  const yeni = btn('Yeni liste hazırla', () => { taslak = { butce: 0, tutar: new Map() }; ctx.ciz(); }, 'ana');
  const aciklama = soluk('Kime bu hafta ne kadar ödenecek? Listeyi hazırlayıp yazdırın, onaylatın. Ödemeyi her zamanki gibi cariye girin (veya dekontu cariye atın); liste ödendiğini kendisi görür, ayrıca işaretlemeniz gerekmez.');
  if (!l) return [el('h1', {}, 'Ödeme listesi'), aciklama, kutu(el('p', {}, borc.length ? `Şu an ${borc.length} cariye toplam ${tl(borcToplam.kalan)} TL borç görünüyor.` : 'Borç görünen cari yok; önce faturaları ve taşeron kayıtlarını girin.'), yeni)];
  const d = listeDurumu(l, h, i > 0 ? listeler[i - 1].tarih : null);
  const DURUM = { odendi: ['Ödendi', 'y'], kismi: ['Bir kısmı ödendi', 's_'], bekliyor: ['Bekliyor', ''] };
  return [...baslik(tr(l.tarih)), aciklama,
    el('div', { class: 'satir filtre yazdirma-yok', style: 'margin-bottom:12px' }, el('select', { 'aria-label': 'Liste', onchange: e => { acikListe = e.target.value; ctx.ciz(); } }, listeler.map((x, j) => el('option', { value: x.tarih, selected: j === i }, `${tr(x.tarih)} listesi`))), yeni, btn('Yazdır / PDF olarak kaydet', () => window.print()),
      btn('Listeyi sil', async () => { if (confirm('Bu liste silinsin mi? Carilere girilen ödemeler silinmez.')) { acikListe = ''; await kaydet(listeler.filter(x => x !== l)); } })),
    tablo(['Cari', 'Ödenecek', 'Ödenen', 'Kalan', 'Durum'], d.satirlar.map(x => [el('b', {}, cari.get(x.cariId) || 'Silinmiş cari'), tl(x.tutar), x.odenen ? tl(x.odenen) : '—', tl(x.kalan), rozet(...DURUM[x.durum])]),
      { sayisal: [1, 2, 3], tikla: j => cari.has(d.satirlar[j].cariId) && ctx.cariAc(d.satirlar[j].cariId, ''), alt: ['Toplam', tl(d.toplam.tutar), tl(d.toplam.odenen), tl(d.toplam.kalan), ''] }),
    el('div', { class: 'imzalar yalniz-baski' }, el('div', {}, 'Hazırlayan'), el('div', {}, 'Onaylayan'))];
}

/* ---------- Aylık patron raporu ---------- */
export function patronRapor(ctx) {
  const { veri, bugun, btn, tablo } = ctx, [yy, mm] = ctx.donemGunu.split('-').map(Number), aylar = [];
  for (let i = 0, a = yy, b = mm; i < 24; i++) { aylar.push(`${a}-${String(b).padStart(2, '0')}`); if (--b === 0) { b = 12; a--; } }
  const ay = secilenAy || (ctx.donemGunu === bugun && Number(bugun.slice(8)) <= 10 ? aylar[1] : aylar[0]), o = aylikOzet({ hareketler: ctx.hareketler(), cariler: veri.cariler, santiyeler: veri.santiyeler, vergi: veri.vergi_odemeleri || [] }, ay);
  const y = borcYaslari(ctx.hareketler(), veri.cariler, bugun), son = addDays(bugun, 30), n = ctx.nakitKalemleri().filter(x => x.tarih <= son), cikis = n.filter(x => x.yon === 'cikis'), enCok = o.kalemler[0]?.tutar || 0;
  const dev = Number(veri.ayarlar.find(a => a.anahtar === 'kdv_devreden')?.deger?.[ay.slice(0, 4)] || 0), k = veri.v20Yok || veri.v8Yok ? null : kdvYili(veri.faturalar, { yil: ay.slice(0, 4), devreden: dev, fisAy: a => ayFisleri(veri.cari_hareketleri, a) })[Number(ay.slice(5)) - 1];
  const hareketli = o.santiyeler.filter(s => s.maliyet || s.odenen || s.satis || s.tahsilat);
  return [el('h1', { class: 'yazdirma-yok' }, 'Aylık patron raporu'), soluk('Ayın bütün şantiyelerdeki özeti, tek sayfa. Yazdırınca ya da PDF kaydedince yalnız rapor çıkar. Gayri resmi kayıtları da içerir; şirket içi içindir, resmi dosyaya konmaz.'),
    el('div', { class: 'satir filtre yazdirma-yok', style: 'margin-bottom:12px' }, el('select', { 'aria-label': 'Ay', onchange: ev => { secilenAy = ev.target.value; ctx.ciz(); } }, aylar.map(a => el('option', { value: a, selected: a === ay }, ctx.ayYazi(a)))), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    el('div', { class: 'rapor-baslik' }, el('div', {}, el('b', {}, ctx.sirketAdi), el('div', {}, `${ctx.ayYazi(ay)} özeti`)), el('div', { class: 'soluk' }, `Hazırlanma ${tr(bugun)}`)),
    el('div', { class: 'izgara rapor-izgara' }, olcu(ctx, 'Ayın maliyeti', o.toplam.maliyet, 'Yapılan iş ve alınan mal'), olcu(ctx, 'Ayda ödenen', o.toplam.odenen), olcu(ctx, 'Ayda satış', o.toplam.satis), olcu(ctx, 'Ayda tahsilat', o.toplam.tahsilat)),
    el('h2', {}, 'Şantiyelere göre'),
    tablo(['Şantiye', 'Maliyet', 'Ödenen', 'Satış', 'Tahsilat', 'Bugüne kadar maliyet', 'Bugünkü sonuç'], hareketli.map(s => { const d = butce(ctx, s.id); return [el('b', {}, s.ad), tl(s.maliyet), tl(s.odenen), tl(s.satis), tl(s.tahsilat), tl(d.giderToplam.gerceklesen), tl(d.sonuc.bugune)]; }), { sayisal: [1, 2, 3, 4, 5, 6], bos: 'Bu ayda kayıt yok.' }),
    o.kalemler.length ? [el('h2', {}, 'Maliyetin dağılımı'), ctx.kutu(o.kalemler.slice(0, 8).map(x => el('div', { class: 'cubuk' }, el('span', {}, x.ad), el('div', { class: 'doluluk' }, el('span', { style: `width:${enCok ? Math.max(1, Math.round(x.tutar / enCok * 100)) : 0}%` })), el('b', {}, tl(x.tutar)))))] : null,
    el('h2', {}, `En büyük borçlarımız (${tr(bugun)} itibarıyla, toplam ${tl(y.borcToplam.kalan)} TL)`),
    tablo(['Cari', 'Kalan', '90 günden eski', 'En eskisi'], y.borc.slice(0, 8).map(x => [x.ad, tl(x.kalan), x.ustu ? tl(x.ustu) : '—', tr(x.enEski)]), { sayisal: [1, 2], bos: 'Borç görünen cari yok.' }),
    el('h2', {}, `Önümüzdeki 30 günde ödenecekler (toplam ${tl(topla(cikis))} TL)`),
    tablo(['Tarih', 'Tür', 'Kime / ne', 'Tutar'], cikis.slice(0, 12).map(x => [tr(x.tarih), x.tur, x.ad, tl(x.tutar)]), { sayisal: [3], bos: 'Vadesi belli ödeme yok.' }), cikis.length > 12 ? el('p', { class: 'soluk' }, `Ve ${cikis.length - 12} ödeme daha.`) : null,
    k ? el('p', {}, el('b', {}, 'KDV ön hesabı: '), k.odenecek ? `${tl(k.odenecek)} TL ödenecek görünüyor` : `${tl(k.sonrakiDevreden)} TL sonraki aya devrediyor`, k.tutarsiz.length ? `; ancak ${k.tutarsiz.length} faturanın tutarı henüz yüklenmedi, sonuç değişecek.` : '.') : null].flat().filter(Boolean);
}
