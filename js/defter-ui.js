/* Cari defteri ve aylık yevmiye çizelgesi sayfaları (016).
   Katmanlar: hesap ve doğrulama js/defter.js (saf) · ızgara js/izgara.js (veri bilmez) · kayıt js/store.js (Supabase veya deneme) · bu dosya ikisini bağlar.
   ui.js bu dosyaya bir bağlam (ctx) verir: { veri, S, bugun, ciz, yenile, btn, kutu, uyari, rozet, tablo, santiyeAdi, santiyeCariEkle, cariAc, git }.
   Yazma sonrası bütün veri yeniden okunmaz: değişen satır yerelde güncellenir, tetikleyici çalışan tablolar (bordro → cari) tek tek okunur. */
import { el, tl, tr } from './dom.js';
import * as D from './defter.js';
import { kayitYili } from './donem.js';
import { izgara, YENI } from './izgara.js';
import { indir } from './excel.js';

const ds = { bolum: 'odeme', taslak: {}, gecmis: null, gecmisAnahtar: '', yevSantiye: '', yevAy: '', yevTaslak: {} };
const sadeAd = x => String(x || '').trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ');
const SEVIYE = { yuksek: 'k', orta: 's_', bilgi: '' };

/* ---------- Kayıt yardımcıları (veriyi yerelde de günceller) ---------- */
const TABLO = { odeme: 'cari_hareketleri', is: 'cari_hareketleri', harcama: 'cari_hareketleri', asgari: 'bordro' };
async function tetikleyiciSonrasi(ctx, tablo) {
  ds.gecmis = null;
  if (tablo === 'bordro' && !ctx.S.DENEME) {   // bordro tetikleyicisi carinin ödemelerini değiştirir
    [ctx.veri.bordro, ctx.veri.cari_hareketleri] = await Promise.all([ctx.S.tabloOku('bordro'), ctx.S.tabloOku('cari_hareketleri')]);
  }
}
async function guncelle(ctx, tablo, id, alanlar) {
  await ctx.S.guncelle(tablo, id, alanlar);
  Object.assign(ctx.veri[tablo].find(x => x.id === id) || {}, alanlar);
  await tetikleyiciSonrasi(ctx, tablo);
}
async function ekle(ctx, tablo, kayitlar) {
  const y = await ctx.S.ekle(tablo, kayitlar);
  ctx.veri[tablo].push(...y);
  await tetikleyiciSonrasi(ctx, tablo);
  ctx.donemDisi(y.map(k => kayitYili({ donem: k.donem || k.ay, tarih: k.tarih })));
  return y;
}
async function sil(ctx, tablo, id) {
  await ctx.S.sil(tablo, id);
  ctx.veri[tablo] = ctx.veri[tablo].filter(x => x.id !== id);
  await tetikleyiciSonrasi(ctx, tablo);
}

const ayBicim = v => D.ayYazi(v) || String(v ?? '');
const sutunlar = (bolum, altlar = []) => D.bolumSutunlari(bolum, altlar).map(s => (s.tip === 'ay' ? { ...s, bicim: ayBicim } : s));
const yilOf = (satir, bugun) => String(satir?.donem || satir?.ay || satir?.tarih || bugun).slice(0, 4);

/* ---------- Cari defteri ---------- */
export function cariDefteri(ctx, { cari, santiyeId }) {
  const { veri, bugun } = ctx;
  if (!santiyeId) return [ctx.uyari('s_', 'Defter şantiye bazlıdır. Yukarıdaki listeden şantiye seçin.')];
  const salt = veri.v16Yok ? 'Bu sayfada düzenleme için Supabase SQL Editor\'de supabase/migrations/016_cari_defter.sql bir kez çalıştırılmalı.' : null;
  const altlar = D.altTaseronlar(veri.cariler, cari.id);
  const baglam = { santiyeId, cariId: cari.id, cariAd: cari.ad, bugun: ctx.donemGunu, altlar };
  const ust = cari.ust_cari_id && veri.cariler.find(c => c.id === cari.ust_cari_id);
  const d = D.defter({ hareketler: veri.cari_hareketleri, bordro: veri.bordro || [] }, { cariId: cari.id, santiyeId });
  const oz = D.ozet(d), uy = D.uyarilar(d, { bugun, cariAd: cari.ad });
  const uyariOf = new Map(); for (const u of uy) if (u.satirId) uyariOf.set(u.satirId, [uyariOf.get(u.satirId), u.mesaj].filter(Boolean).join(' · '));
  if (!D.BOLUMLER[ds.bolum] && ds.bolum !== 'gecmis') ds.bolum = 'odeme';
  const bolum = ds.bolum;
  const siraKaydi = d[bolum] && veri.ayarlar.find(a => a.anahtar === D.siraAnahtari({ ...baglam, bolum }));
  if (siraKaydi) d[bolum] = D.elleSirala(d[bolum], siraKaydi.deger);

  const ozetKutu = el('div', { class: 'izgara-ozet' },
    ctx.kutu(el('div', { class: 'soluk' }, 'Toplam alacak'), el('b', {}, tl(oz.alacak) + ' TL'),
      el('div', { class: 'soluk kucuk-yazi' }, [oz.devir ? `Devir ${tl(oz.devir)}` : null, oz.yevmiye ? `Yevmiye ${tl(oz.yevmiye)} (${String(oz.gun).replace('.', ',')} gün)` : null, oz.maas ? `Maaş ${tl(oz.maas)}` : null, oz.metraj ? `Metraj ${tl(oz.metraj)}` : null, oz.digerIs ? `Diğer ${tl(oz.digerIs)}` : null, oz.harcama ? `Harcama ${tl(oz.harcama)}` : null].filter(Boolean).join(' · ') || '—')),
    ctx.kutu(el('div', { class: 'soluk' }, 'Toplam ödenen'), el('b', {}, tl(oz.odenen) + ' TL'),
      el('div', { class: 'soluk kucuk-yazi' }, Object.entries(D.FATURA_TURLERI).map(([k, a]) => oz.sinif[k] ? `${a} ${tl(oz.sinif[k])}` : null).concat(oz.sinif.devir ? [`Devir ${tl(oz.sinif.devir)}`] : [], oz.sinif.asgari ? [`Asgari ${tl(oz.sinif.asgari)}`] : [], oz.sinif.belirsiz ? [`Belirtilmemiş ${tl(oz.sinif.belirsiz)}`] : []).filter(Boolean).join(' · ') || '—')),
    el('div', { class: 'kutu kalan ' + oz.durum }, el('div', { class: 'soluk' }, 'Kalan'), el('b', {}, tl(Math.abs(oz.kalan)) + ' TL'), el('div', { class: 'kucuk-yazi' }, oz.durumYazi)),
    oz.asgariBekleyen ? ctx.kutu(el('div', { class: 'soluk' }, 'Ödenmeyen asgari'), el('b', {}, tl(oz.asgariBekleyen) + ' TL')) : null);

  // Alt taşeronu olan taşeronda kimin için ne yazıldı; alt taşeronun kendi sayfasında ana taşeronun defterindeki payı
  const altTablo = l => ctx.tablo(['Kimin için', 'İş (alacak)', 'Ödenen', 'Kalan', 'Ödenmeyen asgari'], l.map(x => [x.ad, tl(x.alacak), tl(x.odenen), tl(x.kalan), x.asgariBekleyen ? tl(x.asgariBekleyen) : '—']), { sayisal: [1, 2, 3, 4] });
  const altKutu = altlar.length ? el('details', { open: true }, el('summary', {}, 'Alt taşeron dağılımı'),
    el('p', { class: 'soluk' }, `Alt taşeronlara yapılan ödeme, ekiplerine ödenen asgari ve metrajları bu defterdedir; kalan ${cari.ad} ile birlikte hesaplanır. Satırın kimin için olduğunu "Alt taşeron" sütununda seçin (boş = ${cari.ad}).`),
    altTablo(D.altOzet(d, altlar, cari.ad))) : null;
  let ustKutu = null;
  if (ust) {
    const ud = D.defter({ hareketler: veri.cari_hareketleri, bordro: veri.bordro || [] }, { cariId: ust.id, santiyeId });
    const pay = D.altOzet(ud, [cari], ust.ad).find(x => x.id === cari.id);
    ustKutu = ctx.uyari('s_', el('b', {}, `${cari.ad}, ${ust.ad} adlı taşeronun alt taşeronudur. `), `Hesabı ana taşeronun (${ust.ad}) defterinde tutulur; ödemeleri, ekibinin asgarisi ve metrajı oraya "Alt taşeron: ${cari.ad}" diye yazılır.`,
      pay ? el('div', {}, `Oradaki payı: iş ${tl(pay.alacak)} TL · ödenen ${tl(pay.odenen)} TL · kalan ${tl(pay.kalan)} TL${pay.asgariBekleyen ? ` · ödenmeyen asgari ${tl(pay.asgariBekleyen)} TL` : ''}.`) : null,
      ctx.cariAc ? ' ' : null, ctx.cariAc ? ctx.btn(`${ust.ad} defterini aç`, () => ctx.cariAc(ust.id, santiyeId), 'kucuk') : null);
  }
  const odeyenler = oz.odeyen.filter(x => !/^germba$/i.test(x.kisi));
  const virmanNot = odeyenler.length ? el('p', { class: 'soluk' }, 'Germba yerine ödeyenler (virman): ', odeyenler.map(x => `${x.kisi} ${tl(x.tutar)} TL`).join(' · ')) : null;
  const uyarilar = uy.length ? el('details', { class: 'yazdirma-yok', open: uy.some(u => u.seviye === 'yuksek') },
    el('summary', {}, `${uy.length} uyarı`), el('div', {}, uy.map(u => ctx.uyari(SEVIYE[u.seviye], el('b', {}, D.BOLUMLER[u.bolum]?.ad + ': '), u.mesaj)))) : null;

  const sekmeler = el('div', { class: 'satir sekmeler yazdirma-yok' },
    D.BOLUM_SIRA.map(b => el('button', { type: 'button', class: bolum === b ? 'ana' : '', onclick: () => { ds.bolum = b; ctx.ciz(); } }, `${D.BOLUMLER[b].ad} (${d[b].length})`)),
    el('button', { type: 'button', class: bolum === 'gecmis' ? 'ana' : '', onclick: () => { ds.bolum = 'gecmis'; ctx.ciz(); } }, 'İşlem geçmişi'));

  const araclar = el('div', { class: 'satir yazdirma-yok' },
    ctx.btn('Excel\'e indir', () => defterExcel(ctx, cari, santiyeId, d, oz)),
    ctx.btn('Yazdır / PDF', () => window.print()));

  let govde;
  if (bolum === 'gecmis') govde = gecmisBolumu(ctx, cari, santiyeId);
  else {
    const anahtar = `${cari.id}|${santiyeId}|${bolum}`;
    const tas = ds.taslak[anahtar] || {};
    const sut = sutunlar(bolum, altlar);
    const satirlar = d[bolum].map(h => ({ id: h.id, deger: a => D.hucreDeger(bolum, h, a), kilit: salt || D.kilit(h), rozet: D.kaynakAdi(h), uyari: uyariOf.get(h.id) }));
    const toplam = (alan, l = d[bolum]) => tl(l.reduce((t, x) => t + Math.round(Number(x[alan] || 0) * 100), 0) / 100);
    const alt = bolum === 'asgari' ? { ay: 'Toplam', asgari_tutar: toplam('asgari_tutar') }
      : bolum === 'is' ? { donem: 'Toplam', miktar: String(Math.round(d.is.reduce((t, x) => t + Number(x.miktar || 0), 0) * 100) / 100).replace('.', ','), tutar: toplam('tutar') }
        : { [sut[0].ad]: 'Toplam', tutar: toplam('tutar') };
    const eksik = Object.keys(tas).length ? D.kayitHazirla(bolum, {}, tas, baglam).eksik : [];
    govde = [
      el('p', { class: 'soluk yazdirma-yok' }, D.BOLUMLER[bolum].aciklama, ' ', el('span', { class: 'ipucu' }, 'Hücreye tıklayıp yazın; Enter kaydeder. Excel\'den satırları kopyalayıp bir hücreyi seçerek Ctrl+V ile yapıştırabilirsiniz. Satırın sırasını değiştirmek için başındaki ⠿ işaretini sürükleyin.')),
      eksik.length ? ctx.uyari('s_ yazdirma-yok', `Alttaki yeni satır taslak: ${eksik.join(', ')} girilince kaydedilir.`, ' ', ctx.btn('Taslağı sil', () => { delete ds.taslak[anahtar]; ctx.ciz(); }, 'kucuk')) : null,
      siraKaydi ? el('p', { class: 'soluk yazdirma-yok' }, 'Satırlar sizin verdiğiniz sırada; yeni satırlar sona eklenir. ', ctx.btn('Tarih sırasına dön', () => tarihSirasi(ctx, siraKaydi), 'kucuk')) : null,
      izgara({
        id: `defter-${bolum}`, sutunlar: sut, satirlar, alt,
        yeniSatir: salt ? null : { deger: a => tas[a] ?? null, taslak: Object.keys(tas).length > 0, ipucu: 'Yeni satır…' },
        yaz: (rid, alan, metin) => hucreYaz(ctx, bolum, d, baglam, rid, alan, metin),
        yapistir: (rid, alan, metin) => yapistir(ctx, bolum, d, baglam, rid, alan, metin),
        tasi: d[bolum].length > 1 ? (rid, hedef, sonra) => satirTasi(ctx, D.siraAnahtari({ ...baglam, bolum }), tumIdler(ctx, baglam, bolum), rid, hedef, sonra) : null,
        sil: salt ? null : async rid => { if (!confirm('Bu satır silinsin mi? Silinen satır "İşlem geçmişi"nden geri getirilebilir.')) return; await sil(ctx, TABLO[bolum], rid); ctx.ciz(); },
      })];
  }
  return [salt ? ctx.uyari('k', salt) : null, ustKutu, ozetKutu, altKutu, virmanNot, uyarilar, sekmeler, araclar,
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, `${cari.ad} · ${ctx.santiyeAdi(santiyeId)} · ${bolum === 'gecmis' ? 'İşlem geçmişi' : D.BOLUMLER[bolum].ad}`), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    govde];
}

/* Satır sırası: kayda dokunmaz, yalnız ayarlar tablosundaki sıra listesini yazar. Kayıt sürerken gelen ikinci taşıma yok sayılır (sıra eski listeyle ezilmesin). */
let siraYaziliyor = false;
async function siraYaz(ctx, f) {
  if (siraYaziliyor) return;
  siraYaziliyor = true;
  try { await f(); ctx.veri.ayarlar = await ctx.S.tabloOku('ayarlar'); } finally { siraYaziliyor = false; }
  ctx.ciz();
}
/* Sıra bütün yılların satırlarıyla yazılır; seçili dönemde görünmeyen satırların yeri bozulmaz */
const tumSatirlar = (ctx, baglam, bolum) => D.defter({ hareketler: ctx.veri.cari_hareketleri, bordro: ctx.veri.bordro || [] }, baglam)[bolum];
const tumIdler = (ctx, baglam, bolum) => D.elleSirala(tumSatirlar(ctx, baglam, bolum), ctx.veri.ayarlar.find(a => a.anahtar === D.siraAnahtari({ ...baglam, bolum }))?.deger).map(x => x.id);
async function satirTasi(ctx, anahtar, idler, rid, hedef, sonra) {
  const yeni = D.siraTasi(idler, rid, hedef, sonra);
  if (yeni) await siraYaz(ctx, () => ctx.ayarYaz(anahtar, yeni));
}
const tarihSirasi = (ctx, kayit) => siraYaz(ctx, () => ctx.S.sil('ayarlar', kayit.id));

/* Tek hücre yazma: metni çöz → satırı hazırla → kaydet. Yeni satırda zorunlu alanlar dolana kadar taslakta bekler. */
async function hucreYaz(ctx, bolum, d, baglam, rid, alan, metin) {
  const sutun = D.bolumSutunlari(bolum, baglam.altlar).find(s => s.ad === alan);
  const anahtar = `${baglam.cariId}|${baglam.santiyeId}|${bolum}`;
  const eski = rid === YENI ? null : d[bolum].find(x => x.id === rid);
  const r = D.hucreCoz(rid === YENI ? { ...sutun, zorunlu: false } : sutun, metin, { varsayilanYil: yilOf(eski || ds.taslak[anahtar], ctx.donemGunu) });
  if (r.hata) throw new Error(r.hata);
  if (rid === YENI) {
    const tas = { ...(ds.taslak[anahtar] || {}), [alan]: r.deger };
    if (r.deger === null) delete tas[alan];
    const { kayit, eksik } = D.kayitHazirla(bolum, {}, tas, baglam);
    if (eksik.length) { ds.taslak[anahtar] = tas; ctx.ciz(); return null; }
    const [y] = await ekle(ctx, TABLO[bolum], kayit);
    delete ds.taslak[anahtar]; ctx.ciz();
    return y.id;
  }
  const { kayit } = D.kayitHazirla(bolum, eski, { [alan]: r.deger }, baglam);
  if (Object.keys(kayit).length) await guncelle(ctx, TABLO[bolum], rid, kayit);
  ctx.ciz();
  return null;
}

/* Excel'den yapıştırma: tek satır mevcut satıra yan yana yazılır; birden çok satır (veya başlıklı tablo) yeni satır olarak eklenir. */
async function yapistir(ctx, bolum, d, baglam, rid, alan, metin) {
  const { satirlar, baslikli } = D.yapistirCoz(bolum, metin, alan);
  if (!satirlar.length) throw new Error('Yapıştırılan metinde satır bulunamadı.');
  const coz = ham => {
    const v = {}, h = [];
    for (const [a, m] of Object.entries(ham)) {
      const s = D.bolumSutunlari(bolum, baglam.altlar).find(x => x.ad === a); if (!s) continue;
      const r = D.hucreCoz({ ...s, zorunlu: false }, m, { varsayilanYil: (String(ham.donem || ham.ay || ham.tarih || '').match(/20\d\d/) || [ctx.donemGunu.slice(0, 4)])[0] });
      if (r.hata) h.push(r.hata); else if (r.deger !== null) v[a] = r.deger;
    }
    return { v, h };
  };
  if (rid !== YENI && satirlar.length === 1 && !baslikli) {
    const eski = d[bolum].find(x => x.id === rid);
    const kil = D.kilit(eski); if (kil) throw new Error(kil);
    const { v, h } = coz(satirlar[0]);
    if (h.length) throw new Error(h.join('\n'));
    const { kayit } = D.kayitHazirla(bolum, eski, v, baglam);
    if (Object.keys(kayit).length) await guncelle(ctx, TABLO[bolum], rid, kayit);
    ctx.ciz(); return;
  }
  const iyi = [], kotu = [], tekrar = [];
  const imza = k => bolum === 'asgari' ? `${k.ay}|${sadeAd(k.ad)}|${Math.round(Number(k.asgari_tutar) * 100)}` : bolum === 'is' ? `${k.donem}|${sadeAd(k.kalem)}|${Math.round(Number(k.tutar) * 100)}` : `${k.tarih}|${Math.round(Number(k.tutar) * 100)}|${sadeAd(k.alan)}`;
  const mevcut = new Set(tumSatirlar(ctx, baglam, bolum).map(imza));   // başka yılda kayıtlı satır da ikinci kez eklenmesin
  satirlar.forEach((ham, i) => {
    const { v, h } = coz(ham);
    const { kayit, eksik } = D.kayitHazirla(bolum, {}, v, baglam);
    if (h.length || eksik.length) kotu.push(`${i + 1}. satır: ${[...h, ...(eksik.length ? [`${eksik.join(', ')} yok`] : [])].join(' ')}`);
    else if (mevcut.has(imza(kayit))) tekrar.push(i + 1);
    else { iyi.push(kayit); mevcut.add(imza(kayit)); }
  });
  const mesaj = [`${iyi.length} satır eklenecek (${D.BOLUMLER[bolum].ad}).`, tekrar.length ? `${tekrar.length} satır zaten kayıtlı olduğu için atlanacak (${tekrar.join(', ')}).` : '',
    kotu.length ? `${kotu.length} satır okunamadı ve eklenmeyecek:\n${kotu.slice(0, 8).join('\n')}${kotu.length > 8 ? '\n…' : ''}` : ''].filter(Boolean).join('\n\n');
  if (!iyi.length) throw new Error(mesaj);
  if (!confirm(mesaj + '\n\nDevam edilsin mi?')) return;
  await ekle(ctx, TABLO[bolum], iyi);
  ctx.ciz();
}

/* ---------- İşlem geçmişi: bu carinin bu şantiyedeki satırlarında yapılan her ekleme, değişiklik ve silme ---------- */
function gecmisBolumu(ctx, cari, santiyeId) {
  const anahtar = `${cari.id}|${santiyeId}`;
  if (ds.gecmisAnahtar !== anahtar) { ds.gecmis = null; ds.gecmisAnahtar = anahtar; }
  if (ctx.veri.v16Yok) return [ctx.uyari('s_', 'İşlem geçmişi için 016_cari_defter.sql çalıştırılmalı.')];
  if (!ds.gecmis) {
    ds.gecmis = 'yukleniyor';
    ctx.S.gunlukOku({ tablo: ['cari_hareketleri', 'bordro'], limit: 1000 })
      .then(l => { ds.gecmis = l.filter(g => { const r = g.yeni || g.eski || {}; return r.cari_id === cari.id && r.santiye_id === santiyeId; }).slice(0, 300); })
      .catch(e => { ds.gecmis = { hata: e.message }; })
      .finally(() => ctx.ciz());
  }
  if (ds.gecmis === 'yukleniyor') return [ctx.kutu(el('span', { class: 'soluk' }, 'Geçmiş yükleniyor…'))];
  if (ds.gecmis.hata) return [ctx.uyari('k', 'Geçmiş okunamadı: ' + ds.gecmis.hata)];
  const ISLEM = { ekle: 'Eklendi', guncelle: 'Değişti', sil: 'Silindi' };
  const bolumAdi = g => g.tablo === 'bordro' ? 'Asgari ücret' : D.BOLUMLER[D.bolumu(g.yeni || g.eski || {})]?.ad || 'Cari';
  return [el('p', { class: 'soluk' }, 'Her değişiklik kaydedilir ve silinemez. "Geri al" o işlemi tersine çevirir (geri alma da geçmişe yazılır).'),
    ctx.tablo(['Zaman', 'Bölüm', 'İşlem', 'Ayrıntı', ''], ds.gecmis.map(g => [
      new Date(g.zaman).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }), bolumAdi(g), ctx.rozet(ISLEM[g.islem], g.islem === 'sil' ? 'k' : g.islem === 'ekle' ? 'y' : 's_'), D.gunlukOzet(g),
      String((g.yeni || g.eski)?.kaynak || '') ? el('span', { class: 'soluk' }, 'otomatik') : ctx.btn('Geri al', () => geriAl(ctx, g), 'kucuk')]),
    { bos: 'Bu cari için henüz kayıtlı işlem yok (geçmiş 016 kurulduktan sonra tutulur).' })];
}
async function geriAl(ctx, g) {
  const x = D.geriAl(g);
  if (!x) throw new Error('Bu işlem geri alınamıyor.');
  const soru = { guncelle: 'Değişiklik eski hâline döndürülsün mü?', ekle: 'Silinen satır geri getirilsin mi?', sil: 'Eklenen satır silinsin mi?' }[x.tur];
  if (!confirm(soru)) return;
  if (x.tur === 'guncelle') { if (!ctx.veri[x.tablo].some(r => r.id === x.id)) throw new Error('Satır artık yok (silinmiş). Önce silme işlemini geri alın.'); await ctx.S.guncelle(x.tablo, x.id, x.alanlar); }
  else if (x.tur === 'ekle') { if (ctx.veri[x.tablo].some(r => r.id === x.kayit.id)) throw new Error('Bu satır zaten var.'); await ctx.S.ekle(x.tablo, x.kayit); }
  else { if (!ctx.veri[x.tablo].some(r => r.id === x.id)) throw new Error('Satır zaten silinmiş.'); await ctx.S.sil(x.tablo, x.id); }
  ds.gecmis = null;
  await ctx.yenile();
}

/* ---------- Excel'e indirme: Excel dosyasındaki düzen (Özet, Ödemeler, Yevmiye, Harcamalar, Asgari) ---------- */
async function defterExcel(ctx, cari, santiyeId, d, oz) {
  const altlar = D.altTaseronlar(ctx.veri.cariler, cari.id), altAd = h => (altlar.find(a => a.id === h.alt_cari_id)?.ad || ''), ek = altlar.length ? ['Alt taşeron'] : [], ekD = h => (altlar.length ? [altAd(h)] : []);
  if (!window.ExcelJS) throw new Error('Excel kütüphanesi yüklenemedi.');
  const wb = new window.ExcelJS.Workbook();
  const ust = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E5F' } } };
  const sayfa = (ad, basliklar, satirlar, paraSutun = []) => {
    const ws = wb.addWorksheet(ad);
    ws.addRow([`${cari.ad} · ${ctx.santiyeAdi(santiyeId)} · ${ad}`]).font = { bold: true, size: 13 };
    ws.addRow([]);
    const b = ws.addRow(['Sıra No', ...basliklar]); b.eachCell(c => Object.assign(c, { font: ust.font, fill: ust.fill }));
    satirlar.forEach((s, i) => ws.addRow([i + 1, ...s]));
    ws.columns.forEach((c, i) => { c.width = i === 0 ? 8 : Math.min(48, Math.max(12, ...[basliklar[i - 1] || '', ...satirlar.map(s => s[i - 1])].map(v => String(v ?? '').length + 2))); if (paraSutun.includes(i)) c.numFmt = '#,##0.00'; });
    ws.views = [{ state: 'frozen', ySplit: 3 }];
    return ws;
  };
  const tarih = t => (t ? new Date(t + 'T00:00:00Z') : null);
  const ozet = wb.addWorksheet('Özet');
  ozet.addRow([`${cari.ad} · ${ctx.santiyeAdi(santiyeId)}`]).font = { bold: true, size: 14 };
  ozet.addRow([`Hazırlanma tarihi ${tr(ctx.bugun)}`]);
  ozet.addRow([]);
  for (const [a, v] of [...(oz.devir || oz.sinif.devir ? [['Önceki yıldan devir', oz.devir - oz.sinif.devir]] : []), ['Yevmiye (' + String(oz.gun).replace('.', ',') + ' gün)', oz.yevmiye], ['Maaş', oz.maas], ['Metraj / hakediş', oz.metraj], ['Diğer iş / mal', oz.digerIs], ['Harcamalar (iade edilecek)', oz.harcama], ['TOPLAM ALACAK', oz.alacak], [],
    ['Asgari ücret ödemeleri', oz.sinif.asgari], ['Resmi ödemeler', oz.sinif.resmi], ['Gayri resmi ödemeler', oz.sinif.gayri_resmi], ['Slip / fiş', oz.sinif.slip], ['Belirtilmemiş', oz.sinif.belirsiz], ['TOPLAM ÖDENEN', oz.odenen], [],
    ['KALAN', Math.abs(oz.kalan)], [oz.durumYazi], ['Ödenmeyen asgari', oz.asgariBekleyen]]) {
    const r = ozet.addRow(a === undefined ? [] : [a, v]); if (/^(TOPLAM|KALAN)/.test(a || '')) r.font = { bold: true };
  }
  ozet.getColumn(1).width = 34; ozet.getColumn(2).width = 18; ozet.getColumn(2).numFmt = '#,##0.00';
  sayfa('Ödemeler', ['Tarih', 'Ödeme yapan', 'Ödeme alan', 'Tutar', 'Ödeme şekli', 'Resmi / gayri', ...ek, 'Açıklama'],
    d.odeme.map(h => [tarih(h.tarih), h.odeyen || D.GERMBA, h.alan || '', Number(h.tutar), D.ODEME_TURLERI[h.odeme_turu] || '', D.FATURA_TURLERI[h.fatura_turu] || (String(h.kaynak || '').startsWith('bordro:') ? 'Asgari' : ''), ...ekD(h), h.aciklama || '']), [4]).getColumn(2).numFmt = 'dd.mm.yyyy';
  sayfa('Yevmiye ve işler', ['Ay', 'Tür', 'İş / kalem', 'Miktar', 'Birim', 'Birim fiyat', 'Toplam alacak', ...ek, 'Açıklama'],
    d.is.map(h => [D.ayYazi(D.hucreDeger('is', h, 'donem')), D.hucreDeger('is', h, 'kategori'), h.kalem || '', h.miktar === null || h.miktar === undefined ? '' : Number(h.miktar), h.birim || '', h.birim_fiyat === null || h.birim_fiyat === undefined ? '' : Number(h.birim_fiyat), Number(h.tutar), ...ekD(h), h.aciklama || '']), [6, 7]);
  sayfa('Harcamalar', ['Tarih', 'Nereye / kime', 'Tutar', 'Ödeme şekli', 'Belge', 'Açıklama'],
    d.harcama.map(h => [tarih(h.tarih), h.alan || '', Number(h.tutar), D.ODEME_TURLERI[h.odeme_turu] || '', D.FATURA_TURLERI[h.fatura_turu] || '', h.aciklama || '']), [3]).getColumn(2).numFmt = 'dd.mm.yyyy';
  sayfa('Asgari ücret', ['Ay', 'SGK\'lı kişi', 'Asgari tutar', 'SGK gün', 'Durum', 'Ödeme tarihi', 'Ödeme yapan', ...ek, 'Açıklama'],
    d.asgari.map(b => [D.ayYazi(b.ay), b.ad, Number(b.asgari_tutar), b.sgk_gun ?? '', D.BORDRO_DURUM[b.durum] || b.durum, tarih(b.odeme_tarihi), b.odeyen || '', ...ekD(b), b.aciklama || '']), [3]).getColumn(7).numFmt = 'dd.mm.yyyy';
  const dosya = `${cari.ad} ${ctx.santiyeAdi(santiyeId)} cari ${ctx.bugun}.xlsx`.replace(/[\\/:*?"<>|]/g, '-');
  await indir(dosya, await wb.xlsx.writeBuffer(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/* ---------- Şantiyenin aylık yevmiye çizelgesi (Excel'deki "yömyeler" sayfası) ----------
   Her satır bir personelin o ayki yevmiyesidir ve doğrudan o kişinin carisine yazılır ("işlendi" diye ayrıca işaretlemeye gerek yok).
   Önceki ay çalışıp bu ay satırı olmayanlar soluk "taslak" satır olarak gelir; gün yazılınca kaydedilir. */
export const yevmiyeSantiyesi = id => { ds.yevSantiye = id; };   // şantiye çalışma alanı kilitler
export function yevmiyeCizelgesi(ctx) {
  const { veri, bugun } = ctx;
  const baslik = el('h1', {}, 'Aylık yevmiye çizelgesi');
  if (veri.v4Yok || veri.v11Yok) return [baslik, ctx.uyari('k', 'Bu sayfa için 004 ve 011 veritabanı güncellemeleri gerekli.')];
  if (!veri.santiyeler.length) return [baslik, ctx.kutu(el('span', { class: 'soluk' }, 'Önce "Şantiyeler ve cariler" sayfasından bir şantiye ekleyin.'))];
  if (!veri.santiyeler.some(s => s.id === ds.yevSantiye)) ds.yevSantiye = veri.santiyeler.length === 1 ? veri.santiyeler[0].id : '';
  ds.yevAy ||= ctx.donemGunu === bugun ? D.oncekiAy(bugun.slice(0, 7)) : ctx.donemGunu.slice(0, 7);
  const santiyeId = ds.yevSantiye, ay = ds.yevAy;
  const salt = veri.v16Yok ? 'Düzenleme için Supabase SQL Editor\'de supabase/migrations/016_cari_defter.sql bir kez çalıştırılmalı.' : null;
  const secim = el('div', { class: 'satir filtre' },
    ctx.kilit ? null : el('label', {}, 'Şantiye', el('select', { onchange: e => { ds.yevSantiye = e.target.value; ctx.ciz(); } }, [['', 'Seçin'], ...veri.santiyeler.map(s => [s.id, s.ad])].map(([v, y]) => el('option', { value: v, selected: v === santiyeId }, y)))),
    el('label', {}, 'Ay', el('input', { type: 'month', value: ay, onchange: e => { if (e.target.value) { ds.yevAy = e.target.value; ctx.ciz(); } } })),
    ctx.btn('‹ Önceki ay', () => { ds.yevAy = D.oncekiAy(ay); ctx.ciz(); }, 'kucuk'),
    ctx.btn('Sonraki ay ›', () => { const [y, m] = ay.split('-').map(Number); ds.yevAy = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; ctx.ciz(); }, 'kucuk'));
  if (!santiyeId) return [baslik, secim, ctx.uyari('s_', 'Şantiye seçin.')];

  const cari = id => veri.cariler.find(c => c.id === id);
  const r = D.aylikYevmiye(veri.cari_hareketleri, veri.cariler, { santiyeId, ay });
  const taslakAnahtar = `${santiyeId}|${ay}`, yeniTas = ds.yevTaslak[taslakAnahtar] || {};
  const SUT = [
    { ad: 'brans', etiket: 'Branş', tip: 'metin', ipucu: 'Carinin branşı (değiştirirseniz carinin kaydı da değişir)' },
    { ad: 'cari', etiket: 'Personel / ekip', tip: 'metin', zorunlu: true },
    { ad: 'kalem', etiket: 'İş', tip: 'metin', ipucu: 'Aynı kişi farklı iş yaptıysa (kalıp, duvar, bekçi) ayrı satır açın' },
    { ad: 'miktar', etiket: 'Yevmiye gün', tip: 'sayi' },
    { ad: 'birim_fiyat', etiket: 'Günlük ücret', tip: 'para' },
    { ad: 'tutar', etiket: 'Toplam alacak', tip: 'para' },
    { ad: 'tarih', etiket: 'İşlendiği tarih', tip: 'tarih' },
    { ad: 'aciklama', etiket: 'Açıklama', tip: 'metin', genis: true },
  ];
  const degerOf = h => a => a === 'brans' ? cari(h.cari_id)?.brans ?? null : a === 'cari' ? cari(h.cari_id)?.ad ?? null : h[a] ?? null;
  const satirlar = [
    ...r.satirlar.map(h => ({ id: h.id, deger: degerOf(h), kilit: salt || D.kilit(h), rozet: D.kaynakAdi(h), uyari: !(Number(h.tutar) > 0) ? 'Günlük ücret girilmemiş' : null })),
    ...(salt ? [] : r.taslaklar.map(t => ({ id: `taslak:${t.cari_id}:${t.kalem || ''}`, deger: degerOf(t), sinif: 'taslak', silinmez: true, uyari: 'Önceki ay çalıştı; bu ayın gününü yazın (boş kalırsa kaydedilmez).' }))),
  ];
  const kaydetYevmiye = async (eski, degisen) => {
    const cariId = degisen.cari_id || eski?.cari_id;
    const { kayit, eksik } = D.kayitHazirla('is', eski || {}, { kategori: 'Yevmiye', donem: ay, ...degisen }, { santiyeId, cariId, bugun });
    if (!eski) { if (!cariId) eksik.push('Personel'); if (eksik.length) return { eksik }; }
    if (eski) { if (Object.keys(kayit).length) await guncelle(ctx, 'cari_hareketleri', eski.id, kayit); return {}; }
    const [y] = await ekle(ctx, 'cari_hareketleri', { ...kayit, cari_id: cariId });
    await ctx.santiyeCariEkle(santiyeId, cariId);
    return { id: y.id };
  };
  const cariBulVeyaEkle = async (ad, brans) => {
    let c = veri.cariler.find(x => sadeAd(x.ad) === sadeAd(ad));
    if (c) return c;
    if (!confirm(`"${ad}" kayıtlı değil. Yeni cari (taşeron) olarak eklensin mi?`)) throw new Error('Personel seçilmedi.');
    [c] = await ctx.S.ekle('cariler', { ad: ad.slice(0, 120), tur: 'taseron', ...(brans && !veri.v15Yok ? { brans: brans.slice(0, 60) } : {}) });
    veri.cariler.push(c);
    return c;
  };
  const yaz = async (rid, alan, metin) => {
    const taslakSatir = String(rid).startsWith('taslak:') ? r.taslaklar.find(t => `taslak:${t.cari_id}:${t.kalem || ''}` === rid) : null;
    const eski = rid === YENI || taslakSatir ? null : r.satirlar.find(h => h.id === rid);
    if (alan === 'brans') {
      const c = eski ? cari(eski.cari_id) : taslakSatir ? cari(taslakSatir.cari_id) : null;
      if (!c) { ds.yevTaslak[taslakAnahtar] = { ...yeniTas, brans: String(metin).trim() || null }; ctx.ciz(); return null; }
      if (veri.v15Yok) throw new Error('Branş için 015_cari_kart.sql çalıştırılmalı.');
      await ctx.S.guncelle('cariler', c.id, { brans: String(metin).trim().slice(0, 60) || null }); c.brans = String(metin).trim().slice(0, 60) || null; ctx.ciz(); return null;
    }
    let degisen = {};
    if (alan === 'cari') {
      if (!String(metin).trim()) throw new Error('Personel adı boş bırakılamaz.');
      const c = await cariBulVeyaEkle(String(metin).trim(), (eski ? null : (taslakSatir ? null : yeniTas.brans)));
      degisen.cari_id = c.id;
    } else {
      const s = D.BOLUMLER.is.sutunlar.find(x => x.ad === alan);
      const c = D.hucreCoz({ ...s, zorunlu: false }, metin, { varsayilanYil: ay.slice(0, 4) });
      if (c.hata) throw new Error(c.hata);
      degisen[alan] = c.deger;
    }
    if (taslakSatir) {
      if (alan === 'cari' || degisen[alan] === null) return null;
      const sonuc = await kaydetYevmiye(null, { cari_id: taslakSatir.cari_id, kalem: taslakSatir.kalem, birim_fiyat: taslakSatir.birim_fiyat, ...degisen });
      ctx.ciz(); return sonuc.id || null;
    }
    if (rid === YENI) {
      const tas = { ...yeniTas, ...degisen };
      for (const [a, v] of Object.entries(tas)) if (v === null) delete tas[a];
      const { brans, ...kay } = tas;
      const sonuc = await kaydetYevmiye(null, kay);
      if (sonuc.id) { delete ds.yevTaslak[taslakAnahtar]; if (brans && !veri.v15Yok) { const c = cari(kay.cari_id); if (c && !c.brans) { await ctx.S.guncelle('cariler', c.id, { brans }); c.brans = brans; } } }
      else ds.yevTaslak[taslakAnahtar] = tas;
      ctx.ciz(); return sonuc.id || null;
    }
    await kaydetYevmiye(eski, degisen); ctx.ciz(); return null;
  };
  const kisiler = [...new Map(r.satirlar.map(h => [h.cari_id, cari(h.cari_id)])).values()].filter(Boolean);
  return [baslik,
    el('p', { class: 'soluk' }, 'Excel\'deki "yömyeler" sayfasının karşılığı. Her satır o kişinin carisine yevmiye alacağı olarak yazılır: ayrıca "işlendi" işaretine gerek yoktur. Tutar = gün × günlük ücret.'),
    secim, salt ? ctx.uyari('k', salt) : null,
    el('h2', {}, `${ctx.santiyeAdi(santiyeId)} · ${D.ayYazi(ay)} yevmiyeleri`),
    r.taslaklar.length && !salt ? ctx.uyari('s_', `${r.taslaklar.length} kişi önceki ay çalıştı ama bu ay satırı yok; soluk satırlarda gün sayısını yazın.`) : null,
    izgara({
      id: 'yevmiye-cizelge', sutunlar: SUT, satirlar,
      yeniSatir: salt ? null : { deger: a => yeniTas[a] ?? null, taslak: Object.keys(yeniTas).length > 0, ipucu: 'Yeni personel…' },
      alt: { cari: 'Toplam', miktar: String(r.toplam.gun).replace('.', ','), tutar: tl(r.toplam.tutar) },
      yaz,
      sil: salt ? null : async rid => { if (String(rid).startsWith('taslak:')) return; if (!confirm('Bu yevmiye satırı silinsin mi? İşlem geçmişinden geri getirilebilir.')) return; await sil(ctx, 'cari_hareketleri', rid); ctx.ciz(); },
    }),
    kisiler.length ? el('div', { class: 'satir yazdirma-yok' }, el('span', { class: 'soluk' }, 'Carisini aç:'), kisiler.map(c => ctx.btn(c.ad, () => ctx.cariAc(c.id, santiyeId), 'kucuk'))) : null,
    el('div', { class: 'satir yazdirma-yok' }, ctx.btn('Yazdır / PDF', () => window.print()))];
}
