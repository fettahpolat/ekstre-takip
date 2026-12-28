/* Yönetim ekranları (019): bütçe ve kâr/zarar, nakit akışı, ay kapanışı, şantiye günlüğü, hakediş icmali, cari mutabakatı.
   Hesaplar js/butce.js, js/nakit.js ve js/ay-kapanis.js'te; buraya js/ui.js bağlam (ctx) verir. */
import { el, tl, tr } from './dom.js';
import * as C from './cari.js';
import { BRANSLAR, GIDER_KATEGORILERI } from './santiye-hesap.js';
import { butceDurumu, hakedisIcmali, maliyetKdv } from './butce.js';
import { nakitAkisi, nakitKalemleri } from './nakit.js';
import { ayKontrol, ayOzeti, kapanmamisAylar, mutabakat as mutabakatHesabi } from './ay-kapanis.js';

let yu = {};
export function sifirla() { yu = { butceId: '', butceKalem: '', ay: '', gunlukId: '', icmalCari: '', mutCari: '', mutBas: '', mutBit: '' }; }
sifirla();

const soluk = m => el('p', { class: 'soluk yazdirma-yok' }, m);
const kutular = (ctx, l) => el('div', { class: 'izgara' }, l.map(([ad, t]) => ctx.kutu(el('div', { class: 'soluk' }, ad), el('b', {}, typeof t === 'number' ? tl(t) + ' TL' : t))));
const yazdir = ctx => el('div', { class: 'satir yazdirma-yok' }, ctx.btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana'));
const eksik = ctx => ctx.uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Bu bölüm için Supabase SQL Editor'de supabase/migrations/019_yonetim.sql bir kez çalıştırılmalı. Mevcut verilere dokunmaz.");
const santiyeAdi = (ctx, id) => ctx.veri.santiyeler.find(x => x.id === id)?.ad;
const sade = s => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');
const imzalar = (...l) => el('div', { class: 'imzalar' }, l.map(x => el('div', {}, x)));
const secici = (ctx, etiket, secenek, deger, degisti) => el('label', {}, etiket, el('select', { onchange: ev => { degisti(ev.target.value); ctx.ciz(); } }, secenek.map(([v, y]) => el('option', { value: v, selected: v === deger }, y))));

/* ---------- Bütçe ve kâr / zarar ---------- */
const DURUM = { butcesiz: ['Bütçesi yok', ''], asildi: ['Aşıldı', 'k'], sinirda: ['Dolmak üzere', 's_'], normal: ['Uygun', 'y'] };
const durum = (ctx, id) => butceDurumu({ butce: ctx.veri.butce_kalemleri, hareketler: ctx.hareketler(), cariler: ctx.veri.cariler, vergi: ctx.veri.vergi_odemeleri, daireler: ctx.veri.daireler }, id);

export function butce(ctx) {
  const { veri, kilit: id, btn, rozet, tablo } = ctx, bas = el('h1', {}, 'Bütçe ve kâr / zarar');
  if (veri.v19Yok) return [bas, eksik(ctx)];
  if (!id) {
    const l = veri.santiyeler.map(s => ({ s, d: durum(ctx, s.id) }));
    return [bas, soluk('Şantiyelerin yan yana durumu. Ayrıntı ve bütçe girişi için satıra tıklayın.'),
      tablo(['Şantiye', 'Gider bütçesi', 'Bugüne kadar maliyet', 'Satış geliri', 'Bugünkü sonuç', 'İnşaat sonu tahmini'],
        l.map(({ s, d }) => [el('b', {}, s.ad), tl(d.giderToplam.butce), tl(d.giderToplam.gerceklesen), tl(d.gelir.satis), tl(d.sonuc.bugune), tl(d.sonuc.tahmini)]),
        { sayisal: [1, 2, 3, 4, 5], bos: 'Henüz şantiye yok.', tikla: j => ctx.menudenGit('santiye', l[j].s.id, 'butce') }), yazdir(ctx)];
  }
  const d = durum(ctx, id), satirlar = veri.butce_kalemleri.filter(b => b.santiye_id === id), duzen = satirlar.find(b => b.id === yu.butceId);
  const forma = () => { ctx.ciz(); document.getElementById('butce-form')?.scrollIntoView(); };
  const dugmeler = b => el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', () => { yu.butceId = b; yu.butceKalem = ''; forma(); }, 'kucuk'), btn('Sil', () => ctx.silOnayli('butce_kalemleri', b, 'Bütçe satırı silinsin mi? Cari kayıtlarına dokunulmaz.'), 'kucuk tehlike'));
  const f = ctx.form([
    { ad: 'tur', etiket: 'Tür', tip: 'secim', secenek: [['gider', 'Gider'], ['gelir', 'Gelir']], deger: duzen?.tur || 'gider' },
    { ad: 'kalem', etiket: 'Kalem', zorunlu: true, ipucu: 'Örn. Kalıpçı, Demir, Daire satışı', oneri: [...new Set([...d.gider.map(x => x.kalem), ...BRANSLAR, ...GIDER_KATEGORILERI])], deger: duzen?.kalem || yu.butceKalem },
    { ad: 'tutar', etiket: 'Bütçe (TL)', tip: 'para', zorunlu: true, deger: duzen?.tutar },
    { ad: 'aciklama', etiket: 'Not', deger: duzen?.aciklama },
  ], duzen ? 'Değişikliği kaydet' : 'Bütçeye ekle', async o => {
    if (!(o.tutar > 0)) throw new Error('Bütçe tutarı sıfırdan büyük olmalı.');
    const kalem = o.kalem.trim().slice(0, 80);
    if (satirlar.some(b => b.id !== duzen?.id && b.tur === o.tur && sade(b.kalem) === sade(kalem))) throw new Error(`"${kalem}" için bütçe satırı zaten var; onu düzenleyin.`);
    const y = { santiye_id: id, tur: o.tur, kalem, tutar: o.tutar, aciklama: o.aciklama?.slice(0, 500) || null };
    if (duzen) await ctx.S.guncelle('butce_kalemleri', duzen.id, y); else await ctx.S.ekle('butce_kalemleri', y);
    yu.butceId = ''; yu.butceKalem = ''; await ctx.yenile();
  }, duzen || yu.butceKalem ? btn('Vazgeç', () => { yu.butceId = ''; yu.butceKalem = ''; ctx.ciz(); }) : null);
  const alan = (veri.sgk_dosyalari || []).filter(x => x.santiye_id === id).reduce((t, x) => t + Number(x.alan_m2 || 0), 0);
  const kdv = maliyetKdv({ hareketler: ctx.hareketler(), faturalar: veri.faturalar }, id), eks = d.isiGirilmemis, gelirler = satirlar.filter(b => b.tur === 'gelir');
  return [bas, soluk('Maliyet, carilere yazdığınız iş ve maldan kendiliğinden hesaplanır; ödeme maliyet değildir. Örnek: ustanın 500.000 TL hakedişi maliyettir, ona yaptığınız 200.000 TL ödeme yalnız borcu azaltır.'),
    kutular(ctx, [['Gider bütçesi', d.giderToplam.butce], ['Bugüne kadar maliyet', d.giderToplam.gerceklesen], ['Satış geliri', d.gelir.satis], ['Tahsil edilen', d.gelir.tahsil], ['Bugünkü sonuç', d.sonuc.bugune]]),
    alan ? el('p', {}, `İnşaat alanı ${alan.toLocaleString('tr-TR')} m². m² başına bugüne kadarki maliyet ${tl(d.giderToplam.gerceklesen / alan)} TL, inşaat sonu tahmini ${tl(d.giderToplam.tahmini / alan)} TL. `, el('span', { class: 'soluk' }, 'Alan, SGK dosyasındaki ruhsat alanıdır.')) : null,
    kdv.kdv ? el('p', {}, `Carilere yazılan maliyetin ${tl(kdv.kdv)} TL'si KDV; KDV hariç ${tl(kdv.haric)} TL. `, el('span', { class: 'soluk' }, 'KDV indirilebildiği ölçüde gerçek maliyet değildir; yukarıdaki tutarlar KDV dahildir.')) : null,
    eks.length ? ctx.uyari('s_', el('b', {}, 'Maliyet eksik görünüyor. '), `${eks.length} cariye, girilen işten fazla ödeme var: ${eks.slice(0, 5).map(x => `${x.ad} (${tl(x.fazla)} TL)`).join(', ')}${eks.length > 5 ? '…' : ''}. Yaptıkları işi (hakediş, yevmiye, fatura) girince sonuç düzelir; avanssa sorun yok.`) : null,
    el('h2', {}, 'Gider kalemleri'),
    tablo(['Kalem', 'Bütçe', 'Gerçekleşen', 'Kalan', 'Doluluk', 'Durum', ''], d.gider.map(x => [el('b', {}, x.kalem), x.butce === null ? '—' : tl(x.butce), tl(x.gerceklesen), x.kalan === null ? '—' : tl(x.kalan),
      x.yuzde === null ? '—' : el('div', {}, el('div', { class: 'doluluk ' + x.durum }, el('span', { style: `width:${Math.min(100, x.yuzde)}%` })), `%${String(x.yuzde).replace('.', ',')}`),
      rozet(...DURUM[x.durum]), x.id ? dugmeler(x.id) : el('div', { class: 'yazdirma-yok' }, btn('Bütçe ver', () => { yu.butceKalem = x.kalem; yu.butceId = ''; forma(); }, 'kucuk'))]),
    { sayisal: [1, 2, 3], bos: 'Henüz bütçe satırı ve maliyet kaydı yok.', alt: ['Toplam', tl(d.giderToplam.butce), tl(d.giderToplam.gerceklesen), '', '', '', ''] }),
    gelirler.length ? [el('h2', {}, 'Beklenen gelir'), tablo(['Kalem', 'Bütçe', 'Not', ''], gelirler.map(b => [el('b', {}, b.kalem), tl(b.tutar), b.aciklama, dugmeler(b.id)]), { sayisal: [1], alt: ['Toplam', tl(d.gelir.butce), '', ''] })] : null,
    el('h2', {}, 'İnşaat sonu tahmini'), kutular(ctx, [['Tahmini gider', d.giderToplam.tahmini], ['Tahmini gelir', d.gelir.tahmini], [d.sonuc.tahmini < 0 ? 'Tahmini zarar' : 'Tahmini kâr', Math.abs(d.sonuc.tahmini)]]),
    soluk('Tahminde her kalem için bütçe ile gerçekleşenin büyüğü alınır; gelirde de beklenen ile satılanın büyüğü.'),
    el('h2', { id: 'butce-form', class: 'yazdirma-yok' }, duzen ? 'Bütçe satırını düzenle' : 'Bütçeye satır ekle'), el('div', { class: 'yazdirma-yok' }, ctx.kutu(f)), yazdir(ctx)];
}

/* ---------- Nakit akışı ---------- */
export function nakit(ctx) {
  const { veri, kilit, bugun, btn, rozet, tablo } = ctx, kayit = kilit ? null : veri.ayarlar.find(a => a.anahtar === 'nakit_mevcut')?.deger, mevcut = kayit ? Number(kayit.tutar) : null;
  const a = nakitAkisi(ctx.nakitKalemleri(kilit || ''), { bugun, mevcut }), ilk = a.haftalar[0], bakiyeli = mevcut !== null;
  const gun = k => k.tarih < bugun ? el('span', {}, tr(k.tarih), ' ', rozet('Gecikti', 'k')) : tr(k.tarih);
  const liste = l => tablo(['Gün', 'Kim / ne', 'Tür', ...(kilit ? [] : ['Şantiye']), 'Girecek', 'Çıkacak', ''], l.map(k => [gun(k), k.ad, k.tur, ...(kilit ? [] : [santiyeAdi(ctx, k.santiyeId) || 'Şirket geneli']), k.yon === 'giris' ? tl(k.tutar) : '', k.yon === 'cikis' ? tl(k.tutar) : '',
    el('div', { class: 'yazdirma-yok' }, btn('Aç ›', () => ctx.git(k.sayfa), 'kucuk'))]), { sayisal: kilit ? [3, 4] : [4, 5], bos: 'Kayıt yok.' });
  const simdi = [...ctx.nakitKalemleri(kilit || '').filter(k => k.tarih < bugun), ...ilk.kalemler], top = (l, f) => l.reduce((t, h) => t + Math.round(h[f] * 100), 0) / 100;
  return [el('h1', {}, 'Nakit akışı'),
    soluk('Vadesi bilinen her şey tek takvimde: çek, daire taksiti, vergi ve SGK, sabit ödeme, asgari ücret' + (kilit ? '. Kart ekstreleri şirket geneli olduğu için yalnız menüdeki Nakit akışı sayfasındadır.' : ' ve girilmiş kart ekstreleri.') + ' Vadesi yazılmamış cari borçları burada görünmez.'),
    kutular(ctx, [['Geciken ödeme', a.gecikmis.cikis], ['Bu hafta çıkacak', ilk.cikis], ['Bu hafta girecek', ilk.giris], ['12 haftada girecek', top(a.haftalar, 'giris')], ['12 haftada çıkacak', top(a.haftalar, 'cikis')]]),
    a.acik ? ctx.uyari('k', el('b', {}, `${tr(a.acik)} haftasında para yetmiyor görünüyor. `), `En düşük nokta ${tr(a.enDusuk.bas)} haftası: ${tl(a.enDusuk.bakiye)} TL.`) : null,
    a.gecikmis.giris ? ctx.uyari('s_', `Gecikmiş ${tl(a.gecikmis.giris)} TL alacak var. Gelmesi kesin olmadığı için hesaba katılmadı.`) : null,
    kilit ? null : el('div', { class: 'yazdirma-yok' }, ctx.kutu(ctx.form([{ ad: 'tutar', etiket: 'Bugün kasada ve bankada olan para (TL)', tip: 'para', zorunlu: true, deger: kayit?.tutar }], 'Hesapla', async o => {
      if (o.tutar === null || !Number.isFinite(o.tutar)) throw new Error('Tutarı rakamla yazın.');
      await ctx.ayarYaz('nakit_mevcut', { tutar: o.tutar, tarih: bugun }); await ctx.yenile();
    }), kayit && kayit.tarih !== bugun ? el('p', { class: 'soluk' }, `Bu tutar ${tr(kayit.tarih)} günü girildi; güncel değilse yenileyin.`) : null)),
    el('h2', {}, 'Bu hafta ve gecikenler'), liste(simdi),
    el('h2', {}, 'Önümüzdeki 12 hafta'),
    tablo(['Hafta', 'Girecek', 'Çıkacak', 'Fark', ...(bakiyeli ? ['Hafta sonu elde kalan'] : [])], a.haftalar.map(h => [`${tr(h.bas)} – ${tr(h.bit)}`, tl(h.giris), tl(h.cikis), tl(h.net), ...(bakiyeli ? [h.bakiye < 0 ? rozet(tl(h.bakiye), 'k') : tl(h.bakiye)] : [])]), { sayisal: [1, 2, 3, 4] }),
    a.sonrasi.giris || a.sonrasi.cikis ? el('p', { class: 'soluk' }, `Daha sonrası: girecek ${tl(a.sonrasi.giris)} TL, çıkacak ${tl(a.sonrasi.cikis)} TL.`) : null,
    el('details', {}, el('summary', {}, 'Sonraki haftaların kalemleri'), liste(a.haftalar.slice(1).flatMap(h => h.kalemler))), yazdir(ctx)];
}

/* ---------- Ay kapanışı (şantiye içinde) ---------- */
export function ayKapanis(ctx) {
  const { kilit: id, btn, rozet, tablo, ayYazi } = ctx, bas = el('h1', {}, 'Ay kapanışı');
  if (ctx.veri.v19Yok) return [bas, eksik(ctx)];
  const veri = { ...ctx.veri, cari_hareketleri: ctx.hareketler() }, aylar = kapanmamisAylar(veri, { santiyeId: id, bugun: ctx.bugun });
  if (!aylar.includes(yu.ay)) yu.ay = aylar[0] || '';
  const ay = yu.ay, kapali = veri.ay_kapanislari.filter(k => k.santiye_id === id).sort((a, b) => b.ay.localeCompare(a.ay));
  const oz = ay && ayOzeti(veri, { santiyeId: id, ay }), kontrol = ay ? ayKontrol(veri, { santiyeId: id, ay, yevmiye: ctx.islenecekYevmiyeler() }) : [], acik = kontrol.filter(k => !k.tamam && k.onemli).length;
  return [bas, soluk('Ay bitince eksikleri tamamlayıp ayı kapatın. Kapanan ayda cari kaydı eklenemez, silinemez; tutarı, tarihi ve carisi değişmez. Böylece geçen ayın hesabı yanlışlıkla bozulmaz. Gerekirse ay yeniden açılır.'),
    ay ? [el('div', { class: 'satir filtre yazdirma-yok' }, secici(ctx, 'Kapatılacak ay', aylar.map(a => [a, ayYazi(a)]), ay, v => (yu.ay = v))),
      kutular(ctx, [['Yapılan iş / mal', oz.is], ['Ödenen', oz.odeme], ['Satış', oz.satis], ['Tahsilat', oz.tahsilat], ['Ay sonu kalan borç', oz.kalan]]),
      el('h2', {}, `${ayYazi(ay)} kontrol listesi`),
      tablo(['Kontrol', 'Durum', ''], kontrol.map(k => [k.ad, k.tamam ? rozet('Tamam', 'y') : rozet(`${k.sayi} eksik`, k.onemli ? 'k' : 's_'), k.tamam ? '' : btn('Aç ›', () => ctx.git(k.sekme), 'kucuk')])),
      el('div', { class: 'satir yazdirma-yok' }, btn(`${ayYazi(ay)} ayını kapat`, async () => {
        if (!confirm(`${acik ? `${acik} önemli eksik var. Yine de ` : ''}${ayYazi(ay)} kapatılsın mı? Bu ayın cari kayıtları kilitlenir.`)) return;
        await ctx.S.ekle('ay_kapanislari', { santiye_id: id, ay, ozet: oz }); yu.ay = ''; await ctx.yenile();
      }, 'ana'))] : ctx.kutu(el('span', { class: 'soluk' }, 'Kapatılacak ay yok. İçinde bulunulan ay bitince burada çıkar.')),
    el('h2', {}, 'Kapatılan aylar'),
    tablo(['Ay', 'Yapılan iş / mal', 'Ödenen', 'Ay sonu kalan borç', 'Kapatıldığı gün', ''], kapali.map(k => [el('span', {}, el('b', {}, ayYazi(k.ay)), ' ', ayOzeti(veri, { santiyeId: id, ay: k.ay }).kalan !== k.ozet?.kalan ? rozet('Sonradan değişti', 's_') : null),
      tl(k.ozet?.is), tl(k.ozet?.odeme), tl(k.ozet?.kalan), tr(String(k.olusturma).slice(0, 10)), btn('Yeniden aç', () => ctx.silOnayli('ay_kapanislari', k.id, `${ayYazi(k.ay)} yeniden açılsın mı? Kayıtları değiştirilebilir olur.`), 'kucuk')]), { sayisal: [1, 2, 3], bos: 'Henüz kapatılan ay yok.' })];
}

/* ---------- Şantiye günlüğü (şantiye içinde) ---------- */
export function gunluk(ctx) {
  const { veri, kilit: id, bugun, btn } = ctx, bas = el('h1', {}, 'Şantiye günlüğü');
  if (veri.v19Yok) return [bas, eksik(ctx)];
  const l = veri.santiye_gunlugu.filter(g => g.santiye_id === id).sort((a, b) => b.tarih.localeCompare(a.tarih)), d = l.find(g => g.id === yu.gunlukId);
  const kisi = t => new Set((veri.puantaj || []).filter(p => p.santiye_id === id && p.tarih === t).map(p => p.isci_id)).size;
  const f = ctx.form([
    { ad: 'tarih', etiket: 'Gün', tip: 'tarih', zorunlu: true, deger: d?.tarih || bugun }, { ad: 'hava', etiket: 'Hava', oneri: ['Güneşli', 'Bulutlu', 'Yağmurlu', 'Karlı', 'Rüzgârlı'], deger: d?.hava },
    { ad: 'kisi', etiket: 'Sahadaki kişi sayısı', tip: 'sayi', deger: d?.kisi }, { ad: 'yapilan', etiket: 'Bugün ne yapıldı', tip: 'uzun', zorunlu: true, deger: d?.yapilan }, { ad: 'sorun', etiket: 'Sorun / eksik malzeme', tip: 'uzun', deger: d?.sorun },
  ], d ? 'Değişikliği kaydet' : 'Günü kaydet', async o => {
    if (o.tarih > bugun) throw new Error('Gelecek bir gün yazılamaz.');
    if (l.some(g => g.id !== d?.id && g.tarih === o.tarih)) throw new Error('Bu günün kaydı var; listeden düzenleyin.');
    if (o.kisi !== null && !(Number.isInteger(o.kisi) && o.kisi >= 0 && o.kisi <= 2000)) throw new Error('Kişi sayısı tam sayı olmalı.');
    const y = { santiye_id: id, tarih: o.tarih, hava: o.hava?.slice(0, 40) || null, kisi: o.kisi, yapilan: o.yapilan.slice(0, 2000), sorun: o.sorun?.slice(0, 1000) || null };
    if (d) await ctx.S.guncelle('santiye_gunlugu', d.id, y); else await ctx.S.ekle('santiye_gunlugu', y);
    yu.gunlukId = ''; await ctx.yenile();
  }, d ? btn('Vazgeç', () => { yu.gunlukId = ''; ctx.ciz(); }) : null);
  return [bas, soluk('Her gün bir satır: kaç kişi çalıştı, ne yapıldı, ne eksikti. Taşeronla anlaşmazlıkta ve hakediş hazırlarken dayanak olur.'),
    el('div', { class: 'yazdirma-yok' }, ctx.kutu(f)),
    ctx.tablo(['Gün', 'Hava', 'Kişi', 'Puantajda', 'Yapılan iş', 'Sorun / eksik', ''], l.map(g => [tr(g.tarih), g.hava, g.kisi === null || g.kisi === undefined ? '—' : String(g.kisi), String(kisi(g.tarih) || '—'), g.yapilan, g.sorun,
      el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', () => { yu.gunlukId = g.id; ctx.ciz(); window.scrollTo(0, 0); }, 'kucuk'), btn('Sil', () => ctx.silOnayli('santiye_gunlugu', g.id, `${tr(g.tarih)} kaydı silinsin mi?`), 'kucuk tehlike'))]), { sayisal: [2, 3], bos: 'Henüz günlük kaydı yok.' }), yazdir(ctx)];
}

/* ---------- Hakediş icmali (şantiye içinde, yazdırılır) ---------- */
export function icmal(ctx) {
  const { veri, kilit: id, btn, tablo } = ctx, bas = el('h1', {}, 'Hakediş icmali');
  const cariler = [...new Set((veri.hakedisler || []).filter(h => h.santiye_id === id).map(h => h.cari_id))].sort((a, b) => ctx.cariAdi(a).localeCompare(ctx.cariAdi(b), 'tr'));
  if (!cariler.length) return [bas, ctx.kutu(el('span', { class: 'soluk' }, 'Bu şantiyede hakediş yok. '), btn('Hakediş gir', () => ctx.git('taseron'), 'kucuk'))];
  if (!cariler.includes(yu.icmalCari)) yu.icmalCari = cariler[0];
  const r = hakedisIcmali({ hakedisler: veri.hakedisler, hareketler: ctx.hareketler() }, { cariId: yu.icmalCari, santiyeId: id });
  const iade = (h, t) => async () => { await ctx.S.guncelle('hakedisler', h.id, { teminat_iade: t }); await ctx.yenile(); };
  return [bas, soluk('Taşerona imzalatılacak hesap özeti. Teminat, iş bitene kadar elde tutulan paydır: borçtan silinmez, yalnız şimdi ödenmez. Örnek: 100.000 TL iş, %10 teminat → şimdi 90.000 TL ödenir, 10.000 TL iş tesliminde. Teminat yüzdesi hakediş girilirken yazılır.'),
    el('div', { class: 'satir filtre yazdirma-yok' }, secici(ctx, 'Taşeron', cariler.map(c => [c, ctx.cariAdi(c)]), yu.icmalCari, v => (yu.icmalCari = v))),
    el('p', {}, el('b', {}, ctx.cariAdi(yu.icmalCari)), ` · ${santiyeAdi(ctx, id)} · ${tr(ctx.bugun)}`),
    tablo(['Tarih', 'Yapılan iş', 'Metraj', 'Birim fiyat', 'Tutar', 'Teminat', ''], r.satirlar.map(h => [tr(h.tarih), h.kalem + (h.blok ? ` · ${h.blok}` : ''), `${ctx.sayiYazi(h.metraj)} ${ctx.BIRIMLER[h.birim] || ''}`, tl(h.birim_fiyat), tl(h.tutar),
      h.teminat ? `%${ctx.sayiYazi(h.teminat_orani)} · ${tl(h.teminat)}${h.iade ? ' (iade edildi)' : ''}` : '—', h.teminat ? btn(h.iade ? 'İadeyi geri al' : 'Teminatı serbest bırak', iade(h, h.iade ? null : ctx.bugun), 'kucuk') : '']),
    { sayisal: [2, 3, 4, 5], alt: ['Toplam', '', '', '', tl(r.isToplam), tl(r.teminat), ''] }),
    el('h2', {}, 'Hesap'),
    tablo(['', 'TL'], [['Hakediş toplamı', r.isToplam], ['Yevmiye ve diğer iş / mal', r.digerIs], ['Yapılan işin toplamı', r.brut], ['Bugüne kadar ödenen (−)', r.odenen], ['Tutulan teminat (−)', r.teminat]].map(([a, t]) => [a, tl(t)]),
      { sayisal: [1], alt: [r.odenecek < 0 ? 'Fazla ödenen' : 'Şimdi ödenebilecek', tl(Math.abs(r.odenecek))] }),
    imzalar('Taşeron', 'Şirket yetkilisi'), yazdir(ctx)];
}

/* ---------- Cari mutabakatı (yazdırılır) ---------- */
export function mutabakat(ctx) {
  const { kilit } = ctx, hepsi = ctx.hareketler(), bas = el('h1', {}, 'Cari hesap mutabakatı');
  const cariler = [...new Set(hepsi.filter(h => (!kilit || h.santiye_id === kilit) && h.cari_id !== C.FAIZ_CARI).map(h => h.cari_id))].sort((a, b) => ctx.cariAdi(a).localeCompare(ctx.cariAdi(b), 'tr'));
  if (!cariler.length) return [bas, ctx.kutu(el('span', { class: 'soluk' }, 'Hareketi olan cari yok.'))];
  if (!cariler.includes(yu.mutCari)) yu.mutCari = cariler[0];
  const t1 = yu.mutBas || `${ctx.donemGunu.slice(0, 4)}-01-01`, t2 = yu.mutBit || ctx.donemGunu, ad = ctx.cariAdi(yu.mutCari);
  const r = mutabakatHesabi(hepsi, { cariId: yu.mutCari, santiyeId: kilit || '', bas: t1, bit: t2 });
  const tarih = (etiket, deger, alan) => el('label', {}, etiket, el('input', { type: 'date', value: deger, onchange: ev => { if (ev.target.value) { yu[alan] = ev.target.value; ctx.ciz(); } } }));
  // Dışarı verilen belge: serbest açıklama ve kimin ödediği gibi iç notlar yazılmaz
  const satir = h => [tr(h.tarih), [h.kategori || C.TURLER[h.tur], h.kalem, h.belge_no ? `belge ${h.belge_no}` : null].filter(Boolean).join(' · '), C.ARTIRAN.has(h.tur) ? tl(h.tutar) : '', C.AZALTAN.has(h.tur) ? tl(h.tutar) : '', tl(h.bakiye)];
  return [bas, soluk('Cariye gönderip "hesabımız tutuyor mu" diye imzalatacağınız döküm. Kayıtlardaki açıklama ve iç notlar belgeye yazılmaz.'),
    el('div', { class: 'satir filtre yazdirma-yok' }, secici(ctx, 'Cari', cariler.map(c => [c, ctx.cariAdi(c)]), yu.mutCari, v => (yu.mutCari = v)), tarih('Başlangıç', t1, 'mutBas'), tarih('Bitiş', t2, 'mutBit')),
    t1 > t2 ? ctx.uyari('k', 'Başlangıç tarihi bitişten sonra.') : null,
    r.gayriResmi ? ctx.uyari('s_', `Dökümde ${r.gayriResmi} gayri resmi kayıt var; bakiye gerçek hesaptır. Bu kâğıt cariyle aranızdadır, resmi dosyaya (fatura, beyan, SGK) koymayın. Bu uyarı yazdırılmaz.`) : null,
    el('p', {}, el('b', {}, ad), `${kilit ? ` · ${santiyeAdi(ctx, kilit)}` : ''} · ${tr(t1)} – ${tr(t2)}`),
    ctx.tablo(['Tarih', 'Açıklama', 'Yapılan iş / mal', 'Ödeme', 'Bakiye'], [[tr(t1), 'Önceki dönemden devir', '', '', tl(r.devir)], ...r.satirlar.map(satir)], { sayisal: [2, 3, 4], alt: ['Toplam', '', tl(r.borc), tl(r.odeme), tl(r.bakiye)] }),
    el('p', {}, r.bakiye === 0 ? `${tr(t2)} tarihi itibarıyla ${ad} ile aramızda borç veya alacak yoktur.` : `${tr(t2)} tarihi itibarıyla ${ad} hesabında ${r.bakiye > 0 ? 'borcumuz' : 'alacağımız'} ${tl(Math.abs(r.bakiye))} TL'dir.`),
    el('p', {}, '☐ Mutabıkız\u2003\u2003☐ Mutabık değiliz (farkı ve dayanağını yazınız)'), imzalar(ad, 'Şirket yetkilisi'), yazdir(ctx)];
}
export { nakitKalemleri };
