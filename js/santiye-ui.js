/* Şantiye çalışma alanı: şantiye listesi, şantiye başlığı ve sekmeleri, özet, SGK dosyası (018), şantiyenin faturaları.
   Diğer sekmeler mevcut sayfalardır; js/ui.js onları seçili şantiyeye kilitleyip burada gösterir. Hesaplar js/santiye-isler.js ve js/santiye-sgk.js'te. */
import { el, tl, tr } from './dom.js';
import * as C from './cari.js';
import * as K from './santiye-sgk.js';
import { SEKMELER, santiyeIsleri } from './santiye-isler.js';

let su = {};
export function sifirla() { su = { dosyaId: '', dosyaDuzen: null, kategori: 'isyeri_bildirgesi', belgeDuzen: null }; }
sifirla();

const RENK = { yuksek: 'k', orta: 's_', bilgi: '' };
export const DOSYA_DURUM = { acik: ['İnşaat sürüyor', ''], bitti: ['İnşaat bitti', 's_'], iliskisiz: ['İlişiksizlik alındı', 'y'] };
const UZUN_NUMARA = /\d(?: ?\d){9,}/;   // tarih aralığı (01.10.2026-31.10.2026) takılmasın diye yalnız boşluk ayırıcı
const numarasiz = (...metinler) => { if (metinler.some(m => UZUN_NUMARA.test(String(m || '')))) throw new Error('SGK sicil, TC kimlik, vergi veya IBAN numarası yazmayın. Numara yüklediğiniz belgenin içinde kalsın.'); };
const kaydir = id => document.getElementById(id)?.scrollIntoView();

/* ---------- Liste: yalnız şantiyeler ---------- */
export function santiyeListesi(ctx) {
  const { veri, bugun, btn, kutu, rozet } = ctx, bas = el('h1', {}, 'Şantiyeler');
  if (veri.v2Yok || veri.v4Yok) return [bas, ctx.uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Bu bölüm için Supabase SQL Editor'de supabase/migrations/004_santiye.sql bir kez çalıştırılmalı.")];
  const hepsi = ctx.hareketler();
  const kart = s => {
    const l = C.suz(hepsi, { santiyeId: s.id }), t = C.toplam(l), isler = santiyeIsleri(veri, s.id, bugun);
    const cariSayisi = new Set([...l.map(h => h.cari_id).filter(c => c !== C.FAIZ_CARI), ...cariListesi(veri)[s.id] || []]).size;
    return el('button', { type: 'button', class: 'santiye-kart', onclick: () => ctx.menudenGit('santiye', s.id) },
      el('b', { class: 'santiye-ad' }, s.ad, s.aktif === false ? el('span', { class: 'soluk' }, ' (pasif)') : null),
      el('span', { class: 'santiye-kalan' }, el('span', { class: 'soluk' }, 'Kalan borç'), el('b', {}, tl(t.kalan) + ' TL')),
      el('span', { class: 'soluk' }, `${cariSayisi} cari · iş / mal ${tl(t.borc)} · ödenen ${tl(t.odeme)}`),
      isler.length ? rozet(`${isler.length} bekleyen iş`, RENK[isler[0].seviye]) : rozet('Bekleyen iş yok', 'y'));
  };
  const sirali = [...veri.santiyeler].sort((a, b) => (a.aktif === false) - (b.aktif === false) || a.ad.localeCompare(b.ad, 'tr'));
  return [bas,
    el('p', { class: 'soluk' }, 'Bir şantiyeye tıklayın; yalnız o şantiyenin carileri, SGK dosyası, işçileri, çekleri ve belgeleri açılır.'),
    sirali.length ? el('div', { class: 'santiye-kartlar' }, sirali.map(kart)) : kutu(el('span', { class: 'soluk' }, 'Henüz şantiye yok. Aşağıdan ilk şantiyeyi ekleyin.')),
    el('details', { open: !sirali.length }, el('summary', {}, 'Yeni şantiye ekle'), kutu(ctx.form([{ ad: 'ad', etiket: 'Şantiye adı', zorunlu: true }], 'Şantiye ekle', async o => {
      if (veri.santiyeler.some(x => ctx.sadelestirAd(x.ad) === ctx.sadelestirAd(o.ad))) throw new Error('Bu adla şantiye zaten var.');
      const [y] = await ctx.S.ekle('santiyeler', { ad: o.ad, aktif: true }); await ctx.yukle(); ctx.menudenGit('santiye', y.id);
    }))),
    sirali.length ? el('div', { class: 'satir' }, btn('Bütün şantiyelerin carileri', () => ctx.menudenGit('cariler'))) : null];
}

const cariListesi = veri => veri.ayarlar.find(a => a.anahtar === 'santiye_carileri')?.deger || {};

/* ---------- Başlık ve sekmeler ---------- */
export function baslik(ctx, { id, sekme, grup }) {
  const s = ctx.veri.santiyeler.find(x => x.id === id), alt = SEKMELER.find(([g]) => g === grup)[1], aktif = sekme === 'cari' ? 'cariler' : sekme;
  const d = (ad, secili, tikla, sinif) => el('button', { type: 'button', class: sinif + (secili ? ' secili' : ''), 'aria-current': secili ? 'page' : null, onclick: tikla }, ad);
  return el('div', { class: 'santiye-ust yazdirma-yok' },
    ctx.btn('‹ Şantiyeler', () => ctx.menudenGit('santiyeler'), 'kucuk'), el('h1', {}, s.ad),
    el('div', { class: 'santiye-sekmeler' }, SEKMELER.map(([g, l]) => d(g, g === grup, () => ctx.git(l[0][0]), 'santiye-sekme'))),
    alt.length > 1 ? el('div', { class: 'santiye-altsekmeler' }, alt.map(([k, ad]) => d(ad, k === aktif, () => ctx.git(k), 'kucuk'))) : null);
}

/* ---------- Özet ---------- */
export function ozet(ctx) {
  const { veri, kilit: id, bugun, btn, kutu, rozet } = ctx, s = veri.santiyeler.find(x => x.id === id);
  const l = C.suz(ctx.hareketler(), { santiyeId: id }), t = C.toplam(l), isler = santiyeIsleri(veri, id, bugun);
  const borclu = C.grupla(l, 'cari_id').filter(x => x.kalan > 0).sort((a, b) => b.kalan - a.kalan).slice(0, 8);
  return [
    el('div', { class: 'izgara' }, [['Toplam iş / mal', t.borc], ['Ödenen', t.odeme], ['Kalan borç', t.kalan]].map(([a, n]) => kutu(el('div', { class: 'soluk' }, a), el('div', { class: 'sayi' }, tl(n) + ' TL')))),
    el('h2', {}, 'Bekleyen işler'),
    isler.length ? el('div', { class: 'kutu is-listesi' }, isler.map(i => el('div', { class: 'is-satiri' }, rozet({ yuksek: 'Acil', orta: 'Yakın', bilgi: 'Bilgi' }[i.seviye], RENK[i.seviye]), el('span', {}, i.metin), btn('Aç ›', () => ctx.git(i.sekme), 'kucuk'))))
      : kutu(el('span', { class: 'soluk' }, 'Bu şantiyede bekleyen iş görünmüyor.')),
    el('h2', {}, 'En çok borcumuz olan cariler'),
    ctx.tablo(['Cari', 'İş / mal', 'Ödenen', 'Kalan borç'], borclu.map(x => [el('b', {}, ctx.cariAdi(x.id)), tl(x.borc), tl(x.odeme), tl(x.kalan)]),
      { sayisal: [1, 2, 3], bos: 'Borç görünen cari yok.', tikla: j => (borclu[j].id === C.FAIZ_CARI ? ctx.git('cariler') : ctx.cariAc(borclu[j].id, id)) }),
    el('details', {}, el('summary', {}, 'Şantiye ayarları'), kutu(
      ctx.form([{ ad: 'ad', etiket: 'Şantiye adı', zorunlu: true, deger: s.ad }, { ad: 'aktif', etiket: 'Devam ediyor (menüde görünsün)', tip: 'onay', deger: s.aktif !== false }], 'Kaydet', async o => {
        if (veri.santiyeler.some(x => x.id !== id && ctx.sadelestirAd(x.ad) === ctx.sadelestirAd(o.ad))) throw new Error('Bu adla başka bir şantiye var.');
        await ctx.S.guncelle('santiyeler', id, { ad: o.ad, aktif: o.aktif }); await ctx.yenile();
      }, btn('Şantiyeyi sil', () => ctx.silOnayli('santiyeler', id, `"${s.ad}" şantiyesi silinsin mi? Kaydı olan şantiye silinemez.`), 'tehlike')))) ];
}

/* ---------- SGK dosyası ---------- */
export function sgkDosyasi(ctx) {
  const { veri, kilit: id, bugun, btn, kutu, rozet, tablo, uyari } = ctx;
  const bas = [el('div', { class: 'yazdirma-baslik' }, el('h2', {}, `${veri.santiyeler.find(x => x.id === id).ad} · SGK dosyası`), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)), el('h2', { class: 'yazdirma-yok' }, 'SGK dosyası'), el('p', { class: 'soluk yazdirma-yok' }, 'Her yapı ruhsatı için bir dosya açılır. Belgeleri buraya yükleyin; aylık prim durumu ve çalışan listesi asgari ücret bordrosundan kendiliğinden gelir. SGK sicil ve TC kimlik numarasını yazmayın, numara belgenin içinde kalsın.')];
  const ust = veri.v18Yok ? [uyari('k', el('b', {}, 'SGK dosyası için veritabanı güncellemesi gerekli. '), "supabase/migrations/018_santiye_sgk.sql bir kez çalıştırılınca dosya ve belge bölümü açılır. Aşağıdaki aylık durum ve çalışan listesi şimdiden çalışır.")] : dosyaBolumu(ctx);
  const aylar = veri.v11Yok ? [] : K.aylikSgk(veri.bordro, veri.vergi_odemeleri || [], { santiyeId: id, bugun, tatiller: veri.tatiller || [] });
  const kisiler = veri.v11Yok ? [] : K.personelListesi(veri.bordro, id);
  const primDugme = a => a.primDurum === 'kayit_yok' && !veri.v12Yok && a.prim > 0 ? btn('Prim ödemesini kaydet', async () => {
    if (!confirm(`${ctx.ayYazi(a.ay)} için ${tl(a.prim)} TL SGK primi, son ödeme günü ${tr(a.odeme)} olarak kaydedilsin mi? Tahakkuk fişindeki tutar farklıysa sonra düzeltin.`)) return;
    await ctx.S.ekle('vergi_odemeleri', { tur: 'sgk_prim', santiye_id: id, donem: a.ay, vade: a.odeme, ana_tutar: a.prim, gecikme: 0, komisyon: 0, odeyen: 'Germba', aciklama: 'Bordrodan' }); await ctx.yenile();
  }, 'kucuk ana') : btn('Ödemelere git', () => ctx.git('vergi'), 'kucuk');
  return [...bas, ...ust,
    el('h2', {}, 'Aylık SGK durumu'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Bildirge günü ayın 26\'sı, prim ödeme günü ay sonu olarak hesaplanır; tatile gelirse ilk iş gününe kayar. SGK süreyi uzatırsa duyurudaki tarih geçerlidir.'),
    tablo(['Ay', 'Kişi', 'Gün', 'Ödenmemiş asgari', 'SGK primi', 'Bildirge son gün', 'Prim son gün', 'Prim durumu', ''], aylar.map(a => [el('b', {}, ctx.ayYazi(a.ay)), String(a.kisi), String(a.gun), tl(a.asgariBekleyen), tl(a.prim), tr(a.beyan), tr(a.odeme),
      a.primDurum === 'odendi' ? rozet('Ödendi', 'y') : rozet((a.primDurum === 'kayit_yok' ? 'Kaydı yok' : 'Ödenecek') + (a.gecikti ? ', günü geçti' : ''), a.gecikti ? 'k' : 's_'), el('span', { class: 'yazdirma-yok' }, primDugme(a))]),
    { sayisal: [1, 2, 3, 4], bos: 'Bu şantiyenin asgari ücret bordrosu henüz girilmemiş.' }),
    aylar.length ? null : btn('Bordro gir', () => ctx.git('bordro'), 'ana'),
    el('h2', {}, `Bildirilen çalışanlar (${kisiler.length})`),
    tablo(['Ad soyad', 'Branş', 'Taşeron', 'Giriş', 'Çıkış', 'İlk ve son ay', 'Toplam gün', 'Durum'], kisiler.map(k => [el('b', {}, k.ad), k.brans || '—', k.cariId ? ctx.cariAdi(k.cariId) : rozet('Seçilmedi', 's_'), k.giris ? tr(k.giris) : rozet('Yazılmamış', 's_'), tr(k.cikis),
      k.ilkAy === k.sonAy ? ctx.ayYazi(k.ilkAy) : `${ctx.ayYazi(k.ilkAy)} – ${ctx.ayYazi(k.sonAy)}`, String(k.gun), k.calisiyor ? rozet('Çıkışı yok', 'y') : rozet('Çıkış yapıldı')]),
    { sayisal: [6], bos: 'Bordroya girilen kişiler burada listelenir.' }),
    el('div', { class: 'satir yazdirma-yok' }, btn('Yazdır / PDF olarak kaydet', () => window.print()))];
}

function dosyaBolumu(ctx) {
  const { veri, kilit: id, btn, kutu, rozet, tablo } = ctx;
  const dosyalar = veri.sgk_dosyalari.filter(x => x.santiye_id === id).sort((a, b) => a.ad.localeCompare(b.ad, 'tr', { numeric: true }));
  const yeni = su.dosyaDuzen === 'yeni' || !dosyalar.length;
  if (!dosyalar.some(x => x.id === su.dosyaId)) su.dosyaId = dosyalar[0]?.id || '';
  const d = dosyalar.find(x => x.id === su.dosyaId);
  const sec = el('div', { class: 'satir yazdirma-yok' }, dosyalar.map(x => btn(x.ad, () => { su.dosyaId = x.id; su.dosyaDuzen = null; su.belgeDuzen = null; ctx.ciz(); }, x.id === su.dosyaId && !yeni ? 'secili' : null)),
    dosyalar.length ? btn('+ Yeni ruhsat dosyası', () => { su.dosyaDuzen = 'yeni'; ctx.ciz(); }, yeni ? 'secili' : null) : null);
  const dosyaFormu = x => ctx.form([
    { ad: 'ad', etiket: 'Dosya adı', zorunlu: true, ipucu: 'Örn. A blok ruhsatı', deger: x?.ad },
    { ad: 'durum', etiket: 'Durum', tip: 'secim', secenek: Object.entries(DOSYA_DURUM).map(([k, [ad]]) => [k, ad]), deger: x?.durum || 'acik' },
    { ad: 'ruhsat_tarihi', etiket: 'Ruhsat tarihi', tip: 'tarih', deger: x?.ruhsat_tarihi },
    { ad: 'ise_baslama', etiket: 'İnşaata başlama', tip: 'tarih', deger: x?.ise_baslama },
    { ad: 'bitis', etiket: 'İnşaatın bitişi', tip: 'tarih', deger: x?.bitis },
    { ad: 'iliskisizlik_tarihi', etiket: 'İlişiksizlik belgesi tarihi', tip: 'tarih', deger: x?.iliskisizlik_tarihi },
    { ad: 'alan_m2', etiket: 'Ruhsattaki inşaat alanı (m²)', tip: 'para', deger: x?.alan_m2 },
    { ad: 'yapi_sinifi', etiket: 'Yapı sınıfı', ipucu: 'Örn. III-B', deger: x?.yapi_sinifi },
    { ad: 'birim_maliyet', etiket: 'Birim maliyet (TL/m²)', tip: 'para', ipucu: 'Tebliğdeki tutar', deger: x?.birim_maliyet },
    { ad: 'iscilik_orani', etiket: 'Asgari işçilik oranı (%)', tip: 'para', ipucu: 'Betonarme 9', deger: x?.iscilik_orani },
    { ad: 'bildirilen_kazanc', etiket: "SGK'ya bildirilen toplam kazanç (TL)", tip: 'para', ipucu: 'Hizmet listesindeki toplam', deger: x?.bildirilen_kazanc },
    { ad: 'aciklama', etiket: 'Not', tip: 'uzun', deger: x?.aciklama },
  ], x ? 'Değişikliği kaydet' : 'SGK dosyasını aç', async o => {
    numarasiz(o.ad, o.aciklama);
    if (o.bitis && o.ise_baslama && o.bitis < o.ise_baslama) throw new Error('Bitiş tarihi başlama tarihinden önce olamaz.');
    for (const [a, ad] of [['alan_m2', 'Alan'], ['birim_maliyet', 'Birim maliyet'], ['iscilik_orani', 'İşçilik oranı']]) if (o[a] != null && !(o[a] > 0)) throw new Error(`${ad} sıfırdan büyük olmalı.`);
    if (o.iscilik_orani > 100) throw new Error('İşçilik oranı en çok 100 olabilir.');
    if (o.bildirilen_kazanc < 0) throw new Error('Bildirilen kazanç eksi olamaz.');
    if (o.durum === 'iliskisiz' && !o.iliskisizlik_tarihi) throw new Error('İlişiksizlik belgesinin tarihini yazın.');
    const y = { ...o, ad: o.ad.slice(0, 120), yapi_sinifi: o.yapi_sinifi ? o.yapi_sinifi.slice(0, 20) : null, aciklama: o.aciklama ? o.aciklama.slice(0, 2000) : null };
    if (x) await ctx.S.guncelle('sgk_dosyalari', x.id, y); else { const [k] = await ctx.S.ekle('sgk_dosyalari', { ...y, santiye_id: id }); su.dosyaId = k.id; }
    su.dosyaDuzen = null; await ctx.yenile();
  }, dosyalar.length ? btn('Vazgeç', () => { su.dosyaDuzen = null; ctx.ciz(); }) : null);
  if (yeni) return [sec, el('h3', {}, dosyalar.length ? 'Yeni ruhsat dosyası' : 'Bu şantiyenin SGK dosyasını açın'), kutu(el('p', { class: 'soluk' }, 'Yalnız dosya adı zorunlu. Alan, birim maliyet ve oranı yazarsanız asgari işçilik tahmini hesaplanır.'), dosyaFormu(null))];
  if (su.dosyaDuzen === d.id) return [sec, el('h3', {}, 'Dosyayı düzenle'), kutu(dosyaFormu(d))];

  const h = K.iscilikHesabi(d), hepsi = veri.santiye_belgeleri.filter(b => b.santiye_id === id && (!b.sgk_dosya_id || b.sgk_dosya_id === d.id));
  const iscilik = h.durum === 'bilgi_eksik'
    ? kutu(el('span', { class: 'soluk' }, 'Asgari işçilik tahmini için alan, birim maliyet ve işçilik oranını yazın. '), btn('Bilgileri tamamla', () => { su.dosyaDuzen = d.id; ctx.ciz(); }, 'kucuk'))
    : kutu(el('div', { class: 'satir' }, el('b', {}, 'Asgari işçilik tahmini'), h.durum === 'yeterli' ? rozet('Yeterli görünüyor', 'y') : rozet(`${tl(h.fark)} TL eksik görünüyor`, d.durum === 'bitti' ? 'k' : 's_')),
      el('p', {}, `${Number(d.alan_m2).toLocaleString('tr-TR')} m² × ${tl(d.birim_maliyet)} TL × %${String(h.uygulananOran).replace('.', ',')} = ${tl(h.gereken)} TL. Bildirilen ${tl(h.bildirilen)} TL (%${String(h.yuzde).replace('.', ',')}).`),
      el('progress', { max: 100, value: Math.min(100, h.yuzde), 'aria-label': 'Bildirilen işçilik oranı' }),
      el('p', { class: 'soluk' }, 'Oranın %25 eksiği uygulanır (%9 yerine %6,75). Bu bir tahmindir; hangi yılın birim maliyetinin alınacağını ve kesin tutarı SGK belirler, mali müşavirinize onaylatın.'));

  const kontrol = K.belgeDurumu(hepsi);
  const b = su.belgeDuzen ? hepsi.find(x => x.id === su.belgeDuzen) : null;
  const dosyaGir = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png' });
  const belgeFormu = ctx.form([
    { ad: 'kategori', etiket: 'Belge türü', tip: 'secim', secenek: Object.entries(K.BELGE_TURLERI), deger: b?.kategori || su.kategori },
    ...(dosyalar.length > 1 ? [{ ad: 'kapsam', etiket: 'Hangi dosya', tip: 'secim', secenek: [['dosya', d.ad], ['hepsi', 'Şantiyenin bütün ruhsatları']], deger: b && !b.sgk_dosya_id ? 'hepsi' : 'dosya' }] : []),
    { ad: 'cari', etiket: 'Taşeron (varsa)', oneri: veri.cariler.filter(c => c.tur === 'taseron').map(c => c.ad), deger: b?.cari_id ? ctx.cariAdi(b.cari_id) : '' },
    { ad: 'donem', tip: 'ay', etiket: 'Ait olduğu ay (tahakkuk, dekont)', ipucu: '11.2026 veya Kasım 2026', deger: b?.donem },
    { ad: 'tarih', etiket: 'Belge tarihi', tip: 'tarih', deger: b?.tarih },
    { ad: 'gecerlilik', etiket: 'Geçerlilik sonu (varsa)', tip: 'tarih', deger: b?.gecerlilik },
    { ad: 'aciklama', etiket: 'Açıklama', deger: b?.aciklama },
  ], b ? 'Değişikliği kaydet' : 'Belgeyi kaydet', async o => {
    numarasiz(o.aciklama);
    if (o.donem && !/^\d{4}-(0[1-9]|1[0-2])$/.test(o.donem)) throw new Error('Ayı 2026-11 biçiminde yazın.');
    const f = dosyaGir.files[0];
    if (f && !/\.(pdf|jpe?g|png)$/i.test(f.name)) throw new Error('Yalnız PDF, JPG veya PNG yüklenebilir.');
    if (!f && !b?.belge_id && !confirm('Dosya seçmediniz. Belge yalnız "kâğıt olarak var" diye işaretlensin mi?')) return;
    const cari = o.cari ? await ctx.cariBul(o.cari) : null; await ctx.cariTurYaz(cari, 'taseron');
    const y = { kategori: o.kategori, sgk_dosya_id: o.kapsam === 'hepsi' ? null : d.id, cari_id: cari?.id || null, donem: o.donem, tarih: o.tarih, gecerlilik: o.gecerlilik, aciklama: o.aciklama ? o.aciklama.slice(0, 500) : null };
    if (f) y.belge_id = (await ctx.dosyaKaydet(f, o.tarih)).id;
    if (b) await ctx.S.guncelle('santiye_belgeleri', b.id, y); else await ctx.S.ekle('santiye_belgeleri', { ...y, santiye_id: id });
    su.belgeDuzen = null; await ctx.yenile();
  }, b ? btn('Vazgeç', () => { su.belgeDuzen = null; ctx.ciz(); }) : null);
  const liste = [...hepsi].sort((x, y) => Object.keys(K.BELGE_TURLERI).indexOf(x.kategori) - Object.keys(K.BELGE_TURLERI).indexOf(y.kategori) || String(y.donem || y.tarih || '').localeCompare(String(x.donem || x.tarih || '')));
  const [durumAd, durumRenk] = DOSYA_DURUM[d.durum];
  return [sec,
    kutu(el('div', { class: 'satir' }, el('b', {}, d.ad), rozet(durumAd, durumRenk), btn('Düzenle', () => { su.dosyaDuzen = d.id; ctx.ciz(); }, 'kucuk'), btn('Sil', () => ctx.silOnayli('sgk_dosyalari', d.id, `"${d.ad}" SGK dosyası silinsin mi? Bağlı belgesi varsa silinemez.`), 'kucuk tehlike')),
      el('p', { class: 'soluk' }, [d.ruhsat_tarihi && `Ruhsat ${tr(d.ruhsat_tarihi)}`, d.ise_baslama && `Başlama ${tr(d.ise_baslama)}`, d.bitis && `Bitiş ${tr(d.bitis)}`, d.iliskisizlik_tarihi && `İlişiksizlik ${tr(d.iliskisizlik_tarihi)}`, d.yapi_sinifi && `Yapı sınıfı ${d.yapi_sinifi}`].filter(Boolean).join(' · ') || 'Tarihler henüz yazılmamış.'),
      d.aciklama ? el('p', {}, d.aciklama) : null),
    iscilik,
    el('h2', {}, 'Belge kontrol listesi'),
    el('div', { class: 'belge-kontrol' }, kontrol.map(x => el('button', { type: 'button', class: 'belge-kutu', onclick: () => { su.kategori = x.kategori; su.belgeDuzen = null; ctx.ciz(); kaydir('sgk-belge-formu'); } },
      el('span', {}, x.ad), x.adet ? rozet(x.adet > 1 ? `${x.adet} belge` : 'Var', 'y') : x.zorunlu ? rozet('Eksik', 'k') : rozet('Yok')))),
    el('p', { class: 'soluk yazdirma-yok' }, 'Eksik belgeye tıklayınca yükleme formu o belge için açılır. Kırmızılar işyeri dosyasında genelde istenen temel belgelerdir; SGK müdürlüğünüz ek belge isteyebilir.'),
    el('h2', { id: 'sgk-belge-formu', class: 'yazdirma-yok' }, b ? 'Belgeyi düzenle' : 'Belge ekle'),
    el('div', { class: 'yazdirma-yok' }, kutu(el('label', {}, b?.belge_id ? 'Dosyayı değiştir (PDF / JPG / PNG)' : 'Dosya (PDF / JPG / PNG)', dosyaGir), belgeFormu)),
    el('h2', {}, `Belgeler (${liste.length})`),
    tablo(['Belge', 'Ay', 'Tarih', 'Geçerlilik', 'Taşeron', 'Açıklama', ''], liste.map(x => [el('span', {}, el('b', {}, K.BELGE_TURLERI[x.kategori]), dosyalar.length > 1 && !x.sgk_dosya_id ? el('span', { class: 'soluk' }, ' · bütün ruhsatlar') : null), x.donem ? ctx.ayYazi(x.donem) : '—', tr(x.tarih), x.gecerlilik ? ctx.vadeRozet(x.gecerlilik, false) : '—', x.cari_id ? ctx.cariAdi(x.cari_id) : '—', x.aciklama || '—',
      el('div', { class: 'satir yazdirma-yok' }, x.belge_id && veri.belgeler.some(k => k.id === x.belge_id) ? btn('İndir', () => ctx.belgeIndir(x.belge_id), 'kucuk') : rozet('Kâğıt'),
        btn('Düzenle', () => { su.belgeDuzen = x.id; ctx.ciz(); kaydir('sgk-belge-formu'); }, 'kucuk'), btn('Sil', () => ctx.silOnayli('santiye_belgeleri', x.id, 'Belge bu dosyadan çıkarılsın mı? Yüklenen dosya Arşiv sayfasında kalır.'), 'kucuk tehlike'))]),
    { bos: 'Henüz belge yok.' })];
}

/* ---------- Şantiyeye bağlı faturalar ---------- */
export function faturalar(ctx) {
  const { veri, kilit: id, btn, rozet } = ctx, bas = el('h2', {}, 'Bu şantiyenin faturaları');
  if (veri.v8Yok) return [bas, ctx.uyari('k', 'Faturalar için 008 veritabanı güncellemesi gerekli.')];
  const l = veri.faturalar.filter(f => f.santiye_id === id).sort((a, b) => String(b.tarih || b.bildirim_tarihi || '').localeCompare(String(a.tarih || a.bildirim_tarihi || '')));
  const top = yon => l.filter(f => f.yon === yon && f.durum !== 'yok').reduce((t, f) => t + Math.round(Number(f.odenecek || 0) * 100), 0) / 100;
  const tutarsiz = l.filter(f => f.odenecek == null).length, bagsiz = veri.faturalar.filter(f => !f.santiye_id && f.durum !== 'yok').length;
  return [bas,
    el('div', { class: 'izgara' }, [['Gelen fatura toplamı', top('gelen')], ['Kesilen fatura toplamı', top('giden')]].map(([a, t]) => ctx.kutu(el('div', { class: 'soluk' }, a), el('b', {}, tl(t) + ' TL')))),
    tutarsiz ? ctx.uyari('s_', `${tutarsiz} faturanın tutarı henüz bilinmiyor; toplama girmedi. Faturalar sayfasından EDM dosyasını yükleyince dolar.`) : null,
    bagsiz ? ctx.uyari('s_ yazdirma-yok', `${bagsiz} faturanın şantiyesi seçilmemiş. `, btn('Faturaları şantiyeye bağla', () => ctx.menudenGit('faturalar'), 'kucuk')) : null,
    ctx.tablo(['Tarih', 'Yön', 'Fatura no', 'Karşı taraf', 'Ödenecek', 'Durum', ''], l.map(f => [tr(f.tarih || f.bildirim_tarihi), f.yon === 'giden' ? rozet('Giden', 'y') : 'Gelen', f.fatura_no, f.karsi_unvan || '—', tl(f.odenecek), rozet(...ctx.FATURA_DURUM[f.durum]),
      el('div', { class: 'satir yazdirma-yok' }, f.pdf_belge_id && veri.belgeler.some(b => b.id === f.pdf_belge_id) ? btn('PDF', () => ctx.belgeIndir(f.pdf_belge_id), 'kucuk') : null, f.cari_id ? btn('Cariyi aç', () => ctx.cariAc(f.cari_id, id), 'kucuk') : null)]),
    { sayisal: [4], bos: 'Bu şantiyeye bağlı fatura yok.' })];
}
