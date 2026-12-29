import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { sadelestir } from './belge.js';
import { KORUNAN, kapaliMi } from './ay-kapanis.js';
import { bellekOku } from './yerel-model.js';
import { ORTAK_TABLO, ayarAnahtari, ayarlariSuz, sirketEsle } from './sirket.js';
import { postaYolu } from './posta-parca.js';
// Sıra önemli: yedekten geri yüklemede önce bağlı olunan tablolar eklenir; cari_hareketleri, ona kendiliğinden yazan tablolardan önce gelir. 029'daki yedek_geri_yukle ile aynı sıra (tests/yedek.test.mjs denetler).
export const TABLOLAR = ['sirketler', 'limit_gruplari', 'limit_gecmisi', 'hesaplar', 'santiyeler', 'cariler', 'oranlar', 'ayarlar', 'belgeler', 'postalar', 'faturalar', 'cari_hareketleri', 'ekstreler', 'odemeler', 'islemler', 'kmh_hareketleri', 'para_hareketleri', 'gelen_kutusu', 'isciler', 'puantaj', 'yemek_kayitlari', 'hakedisler', 'bordro', 'cekler', 'daireler', 'taksitler', 'vergi_odemeleri', 'tesellum', 'yapi_denetim', 'ortaklik', 'sozlesmeler', 'abonelikler', 'abonelik_odemeleri', 'sgk_dosyalari', 'santiye_belgeleri', 'asistan_mesajlari', 'asistan_onerileri', 'gelistirme_istekleri', 'butce_kalemleri', 'santiye_gunlugu', 'ay_kapanislari'];
const SAATLI = new Set(['belgeler', 'para_hareketleri', 'gelen_kutusu', 'santiyeler', 'cariler', 'cari_hareketleri', 'postalar', 'asistan_mesajlari', 'asistan_onerileri', 'gelistirme_istekleri', 'faturalar', 'isciler', 'puantaj', 'yemek_kayitlari', 'hakedisler', 'bordro', 'cekler', 'daireler', 'taksitler', 'vergi_odemeleri', 'tesellum', 'yapi_denetim', 'ortaklik', 'sozlesmeler', 'abonelikler', 'abonelik_odemeleri', 'sgk_dosyalari', 'santiye_belgeleri', 'butce_kalemleri', 'santiye_gunlugu', 'ay_kapanislari']);
const V19 = new Set(['butce_kalemleri', 'ay_kapanislari', 'santiye_gunlugu']);   // 019_yonetim.sql
const V18 = new Set(['sgk_dosyalari', 'santiye_belgeleri']);   // 018_santiye_sgk.sql
const V11 = new Set(['hakedisler', 'bordro']);   // 011_asama1.sql
const V13 = new Set(['tesellum', 'yapi_denetim', 'ortaklik', 'sozlesmeler', 'abonelikler', 'abonelik_odemeleri']);   // 013_asama3.sql
const V12 = new Set(['cekler', 'daireler', 'taksitler', 'vergi_odemeleri']);   // 012_asama2.sql
const V9 = new Set(['isciler', 'puantaj', 'yemek_kayitlari']);   // 009_puantaj_yemek.sql
const V8 = new Set(['faturalar']);   // 008_faturalar.sql
const V6 = new Set(['postalar']);   // 006_posta.sql
const V7 = new Set(['asistan_mesajlari', 'asistan_onerileri', 'gelistirme_istekleri']);   // 007_asistan.sql
const V4 = new Set(['santiyeler', 'cariler', 'cari_hareketleri']);   // 004_santiye.sql ile gelen tablolar   // bu tablolarda 'olusturma' sütunu var
const YENI = new Set(['limit_gruplari', 'limit_gecmisi', 'belgeler', 'para_hareketleri', 'gelen_kutusu']);
export const DENEME = !(SUPABASE_URL && SUPABASE_KEY);

if (/^sb_secret_/.test(SUPABASE_KEY) || rol(SUPABASE_KEY) === 'service_role')
  { document.body.textContent = 'GÜVENLİK: config.js içine gizli anahtar yazılmış. Hemen silin ve Supabase panelinden anahtarı yenileyin.'; throw new Error('gizli anahtar'); }
function rol(k) { try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; } catch { return null; } }

// Şifre sıfırlama bağlantısından gelindiyse adres #...type=recovery taşır; kütüphane adresi temizlemeden önce okunur
let kurtarmaVar = !DENEME && /type=recovery/.test(location.hash);
const sb = DENEME ? null : window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storage: window.sessionStorage } }) /* sekme kapanınca şifre tekrar istenir */;
if (sb) sb.auth.onAuthStateChange(olay => { if (olay === 'PASSWORD_RECOVERY') kurtarmaVar = true; });
const hata = r => { if (r.error) throw new Error(r.error.message); return r.data; };

const LS = 'ekstre-takip-deneme';
let bellek = null;
function yerel() {
  if (bellek) return bellek;
  try { bellek = JSON.parse(localStorage.getItem(LS)); } catch { /* depolama kapalı */ }
  bellek ||= {}; for (const t of TABLOLAR) bellek[t] ||= [];
  const ilk = !bellek.sirketler.length;
  if (ilk) bellek.sirketler.push({ id: crypto.randomUUID(), ad: 'Germba İnşaat', varsayilan: true });
  const s = bellek.sirketler.find(x => x.varsayilan).id;   // 029'dan önceki deneme kayıtları
  for (const t of TABLOLAR) if (!ORTAK_TABLO.has(t)) for (const x of bellek[t]) x.sirket_id ||= s;
  if (ilk) yaz();   // kimlik sabit kalsın; seçim onunla hatırlanır
  return bellek;
}
function yaz() { try { localStorage.setItem(LS, JSON.stringify(bellek)); } catch { /* yalnız bellekte */ } }

export async function oturum() { return DENEME ? { deneme: true } : (await sb.auth.getSession()).data.session; }
export async function giris(email, password) { hata(await sb.auth.signInWithPassword({ email, password })); }
export async function cikis() { if (!DENEME) await sb.auth.signOut(); }
export const kurtarma = () => kurtarmaVar;
export async function sifreSifirla(email) { hata(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); }
export async function sifreDegistir(yeni) { hata(await sb.auth.updateUser({ password: yeni })); kurtarmaVar = false; }

/* ---------- Şirket (029): girişte seçilir; bundan sonra bütün okuma ve ekleme yalnız o şirketindir ---------- */
let sirket = null, sirketYok = false;   // sirketYok: 029 çalıştırılmadı, tek şirket var ve hiçbir şey süzülmez
const ayarEki = () => (sirket && !sirket.varsayilan ? sirket.id : '');
const suzulur = t => !!sirket && !ORTAK_TABLO.has(t);
const suz = (q, t) => (suzulur(t) ? q.eq('sirket_id', sirket.id) : q);
const suzDizi = (l, t) => (t === 'ayarlar' ? ayarlariSuz(l, ayarEki()) : suzulur(t) ? l.filter(x => x.sirket_id === sirket.id) : l);
const damgala = (t, x) => (t === 'ayarlar' ? { ...x, anahtar: ayarAnahtari(x.anahtar, ayarEki()) } : suzulur(t) ? { sirket_id: sirket.id, ...x } : x);
/* Şirketler, varsayılan başta. 029 yoksa boş dizi. */
export async function sirketleriOku() {
  const sirali = l => l.sort((a, b) => Number(b.varsayilan) - Number(a.varsayilan) || a.ad.localeCompare(b.ad, 'tr'));
  if (DENEME) return sirali(structuredClone(yerel().sirketler));
  let r = await sb.from('sirketler').select('*');
  if (r.error && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { sirketYok = true; return []; }
  if (!hata(r).some(x => x.varsayilan)) { hata(await sb.rpc('varsayilan_sirket', { p_user: await kullaniciKimligi() })); r = await sb.from('sirketler').select('*'); }
  return sirali(hata(r));
}
export const sirketSec = s => { sirket = s || null; };
export const aktifSirket = () => sirket;
export async function sirketEkle(ad) { return (await hamEkle('sirketler', [{ ad, ...(DENEME ? { varsayilan: false } : {}) }]))[0]; }
/* Seçilen şirketin en eski kaydının tarihi (dönem listesi için) */
export async function ilkTarih() {
  const alanlar = [['cari_hareketleri', 'tarih'], ['para_hareketleri', 'tarih'], ['faturalar', 'tarih'], ['odemeler', 'tarih'], ['islemler', 'tarih'], ['ekstreler', 'kesim_tarihi'], ['bordro', 'ay'], ['puantaj', 'tarih']];
  const l = DENEME ? alanlar.flatMap(([t, a]) => suzDizi(yerel()[t], t).map(x => x[a]))
    : await Promise.all(alanlar.map(async ([t, a]) => (await suz(sb.from(t).select(a), t).gte(a, a === 'ay' ? '2000-01' : '2000-01-01').order(a).limit(1)).data?.[0]?.[a]));   // tablo yoksa atlanır
  return l.filter(x => x && x >= '2000').sort()[0] || null;
}

/* hepsi: bütün şirketler (yedek ve geri yükleme için) */
export async function hepsiniOku({ hepsi = false } = {}) {
  if (DENEME) return structuredClone(hepsi ? yerel() : Object.fromEntries(Object.entries(yerel()).map(([t, l]) => [t, TABLOLAR.includes(t) ? suzDizi(l, t) : l])));
  const v = {};
  if (sirketYok) v.v29Yok = true;
  await Promise.all(TABLOLAR.map(async t => {
    v[t] = [];
    if (t === 'sirketler' && sirketYok) return;
    for (let i = 0; ; i += 1000) {   // sunucu sayfa başına en çok 1000 satır verir
      const r = await (hepsi ? sb.from(t).select('*') : suz(sb.from(t).select('*'), t)).order('id').range(i, i + 999);
      // 002 güncellemesi yapılmadıysa yeni tablolar yoktur; eski özellikler çalışmaya devam etsin, ekran uyarı göstersin
      if (r.error && V19.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v19Yok = true; break; }
      if (r.error && V18.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v18Yok = true; break; }
      if (r.error && V13.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v13Yok = true; break; }
      if (r.error && V12.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v12Yok = true; break; }
      if (r.error && V11.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v11Yok = true; break; }
      if (r.error && V9.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v9Yok = true; break; }
      if (r.error && V8.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v8Yok = true; break; }
      if (r.error && V7.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v7Yok = true; break; }
      if (r.error && V6.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v6Yok = true; break; }
      if (r.error && V4.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v4Yok = true; break; }
      if (r.error && YENI.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v2Yok = true; break; }
      const p = hata(r);
      v[t].push(...p);
      if (p.length < 1000) break;
    }
  }));
  if (!hepsi) v.ayarlar = ayarlariSuz(v.ayarlar, ayarEki());
  // 005 yapılmadıysa kart harcaması şantiyeye bağlanamaz; ekran uyarı gösterir
  if (!v.v4Yok) { const r = await sb.from('islemler').select('santiye_id').limit(1); if (r.error) v.v5Yok = true; }
  // 014 yapılmadıysa arşiv anahtarı sütunu yoktur; Arşivden aktar sayfası uyarı gösterir
  if (!v.v11Yok) { const r = await sb.from('cari_hareketleri').select('arsiv_anahtar').limit(1); if (r.error) v.v14Yok = true; }
  // 015 yapılmadıysa carilerde branş ve not sütunu yoktur; cari kartı bu alanları gizler
  if (!v.v11Yok) { const r = await sb.from('cariler').select('brans').limit(1); if (r.error) v.v15Yok = true; }
  // 016 yapılmadıysa cari defteri (miktar, birim fiyat, ay) ve işlem günlüğü yoktur; defter uyarı gösterir
  if (!v.v11Yok) { const r = await sb.from('cari_hareketleri').select('miktar').limit(1); if (r.error) v.v16Yok = true; }
  // 020 yapılmadıysa faturanın vergi ayrımı ve satırları saklanamaz, firma varsayılanları yoktur
  if (!v.v8Yok) { const r = await sb.from('faturalar').select('satirlar').limit(1); if (r.error) v.v20Yok = true; }
  // 024 yapılmadıysa faturadaki irsaliye numaraları saklanamaz
  if (!v.v8Yok) { const r = await sb.from('faturalar').select('irsaliyeler').limit(1); if (r.error) v.v24Yok = true; }
  // 026 yapılmadıysa fatura, caride yazılı işe bağlanamaz (tamamı borç yazılır)
  if (!v.v8Yok) { const r = await sb.from('faturalar').select('is_karsiligi').limit(1); if (r.error) v.v26Yok = true; }
  // 027 yapılmadıysa personelin SGK durumu ve aylık ücreti saklanamaz
  if (!v.v9Yok) { const r = await sb.from('isciler').select('sgkli').limit(1); if (r.error) v.v27Yok = true; }
  // 028 yapılmadıysa alt taşeron (cariler.ust_cari_id, satırlarda alt_cari_id) yoktur; defter sütunu ve cari alanı gizlenir
  if (!v.v11Yok) { const r = await sb.from('cariler').select('ust_cari_id').limit(1); if (r.error) v.v28Yok = true; }
  // 017 yapılmadıysa postalarda etiket, taslak, planlı gönderim sütunları yoktur; posta kutusu bu klasörleri gizler
  if (!v.v6Yok) { const r = await sb.from('postalar').select('etiketler').limit(1); if (r.error) v.v17Yok = true; }
  return v;
}
/* İşlem günlüğü (016): canlıda veritabanı tetikleyicisi yazar (islem_gunlugu); deneme modunda aynı biçimde burada tutulur. */
export const GUNLUKLU = new Set(['cari_hareketleri', 'bordro', 'hakedisler', 'cariler', 'sgk_dosyalari', 'santiye_belgeleri', 'butce_kalemleri', 'ay_kapanislari', 'santiye_gunlugu']);
// 025: silinen kaydı günlüğe yazılan bütün tablolar
const SIL_GUNLUK = new Set([...GUNLUKLU, 'hesaplar', 'santiyeler', 'ekstreler', 'odemeler', 'islemler', 'kmh_hareketleri', 'para_hareketleri', 'faturalar', 'isciler', 'puantaj', 'yemek_kayitlari', 'cekler', 'daireler', 'taksitler', 'vergi_odemeleri', 'tesellum', 'yapi_denetim', 'ortaklik', 'sozlesmeler', 'abonelikler', 'abonelik_odemeleri']);
/* Silineni, onunla birlikte silinenlerle geri getirir. gunlukNo: islem_gunlugu.id */
export async function silineniGetir(gunlukNo) {
  if (!DENEME) return hata(await sb.rpc('silineni_getir', { gunluk_no: gunlukNo }));
  const v = yerel(), g = v.islem_gunlugu.find(x => x.id === gunlukNo), l = v.islem_gunlugu.filter(x => x.islem === 'sil' && x.zaman === g.zaman && !v[x.tablo].some(r => r.id === x.kayit_id));
  for (const x of l) { kapaliAyKoru(x.tablo, x.eski); v[x.tablo].push(structuredClone(x.eski)); }
  yaz(); return { [g.tablo]: l.length };
}
// Deneme modunda 019'daki kapalı ay kilidinin karşılığı (canlıda veritabanı tetikleyicisi korur)
function kapaliAyKoru(tablo, ...satirlar) {
  const k = tablo === 'cari_hareketleri' && satirlar.find(h => h && kapaliMi(yerel().ay_kapanislari, h.santiye_id, h.tarih));
  if (k) throw new Error(`${String(k.tarih).slice(0, 7)} ayı bu şantiyede kapatılmış. Değiştirmek için önce Ay kapanışı sekmesinden ayı yeniden açın.`);
}
function gunlukYaz(tablo, islem, eski, yeni, zaman = new Date().toISOString()) {
  if (!(islem === 'sil' ? SIL_GUNLUK : GUNLUKLU).has(tablo)) return;
  const v = yerel(); v.islem_gunlugu ||= [];
  const alanlar = islem === 'guncelle' ? Object.keys(yeni).filter(a => JSON.stringify(yeni[a] ?? null) !== JSON.stringify(eski[a] ?? null)).sort() : null;
  if (islem === 'guncelle' && !alanlar.length) return;
  v.islem_gunlugu.push({ id: (v.islem_gunlugu.at(-1)?.id || 0) + 1, zaman, tablo, kayit_id: (yeni || eski).id, islem, alanlar, eski: eski ? structuredClone(eski) : null, yeni: yeni ? structuredClone(yeni) : null });
  if (v.islem_gunlugu.length > 5000) v.islem_gunlugu.splice(0, v.islem_gunlugu.length - 5000);
}
/* Günlükten okuma: { tablo, kayitIdler, limit } → en yeni önce */
export async function gunlukOku({ tablo, kayitIdler, islem, limit = 200 } = {}) {
  if (DENEME) {
    let l = (yerel().islem_gunlugu || []).filter(g => !sirket || ((g.yeni || g.eski).sirket_id || (sirket.varsayilan && sirket.id)) === sirket.id);
    if (tablo) l = l.filter(g => [].concat(tablo).includes(g.tablo));
    if (islem) l = l.filter(g => g.islem === islem);
    if (kayitIdler) { const k = new Set(kayitIdler); l = l.filter(g => k.has(g.kayit_id)); }
    return structuredClone(l.reverse().slice(0, limit));
  }
  let q = sb.from('islem_gunlugu').select('*');
  if (sirket) q = sirket.varsayilan ? q.or(`sirket_id.eq.${sirket.id},sirket_id.is.null`) : q.eq('sirket_id', sirket.id);   // 029'dan önceki günlükte şirket yazmaz
  if (tablo) q = q.in('tablo', [].concat(tablo));
  if (islem) q = q.eq('islem', islem);
  if (kayitIdler) q = q.in('kayit_id', kayitIdler.slice(0, 300));
  return hata(await q.order('zaman', { ascending: false }).order('id', { ascending: false }).limit(limit));
}
/* Tek tabloyu yeniden okur (bütün veriyi okumadan; tetikleyicinin değiştirdiği satırlar için) */
export async function tabloOku(tablo) {
  if (DENEME) return structuredClone(suzDizi(yerel()[tablo] || [], tablo));
  const out = [];
  for (let i = 0; ; i += 1000) { const p = hata(await suz(sb.from(tablo).select('*'), tablo).order('id').range(i, i + 999)); out.push(...p); if (p.length < 1000) return tablo === 'ayarlar' ? ayarlariSuz(out, ayarEki()) : out; }
}
/* Yerel asistanın okuması; q js/asistan.js sorguDogrula çıktısıdır. Sahip denetimi veritabanındadır (RLS). */
export async function sorguOku(q) {
  if (DENEME) return bellekOku({ [q.tablo]: suzDizi(yerel()[q.tablo] || [], q.tablo) }, q);
  let s = suz(sb.from(q.tablo).select(q.alanlar.length ? q.alanlar.join(',') : '*'), q.tablo);
  for (const [a, op, d] of q.filtre) s = s[op](a, d);
  if (q.sirala) s = s.order(q.sirala.replace(/^-/, ''), { ascending: !q.sirala.startsWith('-') });
  return (hata(await s.limit(q.sinir)) || []).map(({ user_id, sirket_id, ...x }) => x);
}
export const ekle = (tablo, satirlar) => hamEkle(tablo, [].concat(satirlar).map(x => damgala(tablo, x)));
async function hamEkle(tablo, satirlar) {
  const dizi = [].concat(satirlar);
  if (!dizi.length) return [];
  if (DENEME) {
    kapaliAyKoru(tablo, ...dizi);
    const y = dizi.map(s => ({ id: crypto.randomUUID(), ...(SAATLI.has(tablo) ? { olusturma: new Date().toISOString() } : {}), ...s }));
    yerel()[tablo].push(...y); for (const r of y) gunlukYaz(tablo, 'ekle', null, r); yaz(); return y;
  }
  const out = [];
  for (let i = 0; i < dizi.length; i += 500) out.push(...hata(await sb.from(tablo).insert(dizi.slice(i, i + 500)).select()));
  return out;
}
export async function guncelle(tablo, id, alanlar) {
  if (DENEME) { const r = yerel()[tablo].find(x => x.id === id); const eski = structuredClone(r); if (KORUNAN.some(a => a in alanlar && String(alanlar[a]) !== String(r[a]))) kapaliAyKoru(tablo, r, { ...r, ...alanlar }); Object.assign(r, alanlar); gunlukYaz(tablo, 'guncelle', eski, r); yaz(); return; }
  hata(await sb.from(tablo).update(alanlar).eq('id', id));
}
/* Aynı değişikliği birçok kayda yazar: yüzlerce satır için yüzlerce istek yerine birkaç istek */
export async function topluGuncelle(tablo, idler, alanlar) {
  if (DENEME) { for (const id of idler) await guncelle(tablo, id, alanlar); return; }
  for (let i = 0; i < idler.length; i += 150) hata(await sb.from(tablo).update(alanlar).in('id', idler.slice(i, i + 150)));
}
export async function sil(tablo, id) {
  if (DENEME) {
    const v = yerel();
    const once = [...SIL_GUNLUK].map(t => [t, v[t] || []]);
    kapaliAyKoru(tablo, v[tablo].find(x => x.id === id));
    if (tablo === 'santiyeler' && [...V19].some(t => (v[t] || []).some(x => x.santiye_id === id))) throw new Error('Bu şantiyenin bütçesi, kapanışı veya günlüğü var; önce onları silin.');
    if (tablo === 'hesaplar') {
      if (v.para_hareketleri.some(x => x.hesap_id === id)) throw new Error('Bu karta bağlı para hareketleri var. Önce onları silin veya kartı pasif yapın.');
      for (const t of ['ekstreler', 'odemeler', 'islemler', 'kmh_hareketleri']) v[t] = v[t].filter(x => x.hesap_id !== id);
      for (const b of v.belgeler) if (b.hesap_id === id) b.hesap_id = null;
    }
    if (tablo === 'limit_gruplari') { v.limit_gecmisi = v.limit_gecmisi.filter(x => x.grup_id !== id); for (const h of v.hesaplar) if (h.grup_id === id) h.grup_id = null; }
    if (tablo === 'belgeler') {
      const b = v.belgeler.find(x => x.id === id);
      for (const h of v.para_hareketleri) if (h.belge_id === id) h.belge_id = null;
      for (const g of v.gelen_kutusu) if (g.belge_id === id) g.belge_id = null;
      for (const g of v.santiye_belgeleri || []) if (g.belge_id === id) g.belge_id = null;
      if (b) await dosyaSil(b.yol);
    }
    if (tablo === 'santiyeler' && v.cari_hareketleri.some(x => x.santiye_id === id)) throw new Error('Bu şantiyede cari hareketi var; önce onları silin.');
    if (tablo === 'santiyeler' && [...(v.sgk_dosyalari || []), ...(v.santiye_belgeleri || [])].some(x => x.santiye_id === id)) throw new Error('Bu şantiyenin SGK dosyası veya belgesi var; önce onları silin.');
    if (tablo === 'sgk_dosyalari' && (v.santiye_belgeleri || []).some(x => x.sgk_dosya_id === id)) throw new Error('Bu SGK dosyasına bağlı belgeler var; önce onları silin.');
    if (tablo === 'cariler') for (const g of v.santiye_belgeleri || []) if (g.cari_id === id) g.cari_id = null;
    if (tablo === 'cariler' && v.cari_hareketleri.some(x => x.cari_id === id)) throw new Error('Bu cariye ait hareket var; önce onları silin.');
    if (tablo === 'santiyeler' && [...(v.puantaj || []), ...(v.yemek_kayitlari || [])].some(x => x.santiye_id === id)) throw new Error('Bu şantiyede puantaj veya yemek kaydı var; önce onları silin.');
    if (tablo === 'isciler' && (v.puantaj || []).some(x => x.isci_id === id)) throw new Error('Bu işçinin puantajı var; silmek yerine pasif yapın.');
    if (tablo === 'santiyeler') for (const i of v.isciler || []) if (i.santiye_id === id) i.santiye_id = null;
    if (tablo === 'cariler') for (const y of v.yemek_kayitlari || []) if (y.cari_id === id) y.cari_id = null;
    if (tablo === 'cariler') for (const t of ['cari_hareketleri', 'hakedisler', 'bordro', 'cariler']) for (const r of v[t] || []) { if (r.alt_cari_id === id) r.alt_cari_id = null; if (r.ust_cari_id === id) r.ust_cari_id = null; }   // 028: on delete set null
    if (tablo === 'cari_hareketleri') for (const f of v.faturalar || []) if (v.cari_hareketleri.some(h => h.id === id && h.fatura_id === f.id) && !v.cari_hareketleri.some(h => h.id !== id && h.fatura_id === f.id)) f.durum = 'dosya';
    if (tablo === 'para_hareketleri') for (const g of v.gelen_kutusu) if (g.hareket_id === id) g.hareket_id = null;
    v[tablo] = v[tablo].filter(x => x.id !== id);
    if (tablo === 'daireler') v.taksitler = v.taksitler.filter(x => x.daire_id !== id);
    if (tablo === 'abonelikler') v.abonelik_odemeleri = v.abonelik_odemeleri.filter(x => x.abonelik_id !== id);
    const zaman = new Date().toISOString();   // birlikte silinenler aynı zamanla yazılır (canlıda 025 tetikleyicisi)
    for (const [t, l] of once) if (l !== v[t]) { const duran = new Set((v[t] || []).map(x => x.id)); for (const x of l) if (!duran.has(x.id)) gunlukYaz(t, 'sil', x, null, zaman); }
    yaz(); return;
  }
  let yol = null;
  if (tablo === 'belgeler') yol = hata(await sb.from('belgeler').select('yol').eq('id', id).single()).yol;
  hata(await sb.from(tablo).delete().eq('id', id));
  if (yol) await dosyaSil(yol);   // kayıt silindikten sonra dosya silinir; ters sırada kalırsa dosyasız kayıt oluşur
}

/* ---------- Dosya depolama: canlıda Supabase Storage (özel kova), deneme modunda bu tarayıcının IndexedDB'si ---------- */
const IDB = 'ekstre-takip-dosyalar';
const idb = () => new Promise((ok, red) => {
  const r = indexedDB.open(IDB, 2);   // sürüm 2: 's' deposu (sohbet mesajları) eklendi
  r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('f')) r.result.createObjectStore('f'); if (!r.result.objectStoreNames.contains('s')) r.result.createObjectStore('s', { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => red(new Error('Tarayıcı dosya depolaması açılamadı.'));
});
const idbIs = async (mod, f, depo = 'f') => { const d = await idb(); return new Promise((ok, red) => { const t = d.transaction(depo, mod); const q = f(t.objectStore(depo)); t.oncomplete = () => ok(q?.result); t.onerror = () => red(t.error); }); };
export async function kullaniciKimligi() { return DENEME ? 'deneme' : (await sb.auth.getUser()).data.user.id; }
/* Arşiv yolunun başı. Aynı dosya iki şirkette de saklanabilsin diye öbür şirketlerin klasörü ayrıdır. */
export const dosyaKoku = async () => [await kullaniciKimligi(), ayarEki()].filter(Boolean).join('/');
export async function dosyaYaz(yol, blob) {
  if (DENEME) return idbIs('readwrite', o => o.put(blob, yol));
  hata(await sb.storage.from('belgeler').upload(yol, blob, { upsert: false, contentType: blob.type || 'application/octet-stream' }));
}
/* Posta ekinin arşiv kaydı: dosya depoda değil posta sunucusundadır (yedekten geri konmuşsa depodadır). */
export async function dosyaOku(yol) {
  if (DENEME) { const b = await idbIs('readonly', o => o.get(yol)); if (!b) throw new Error('Dosya bu tarayıcıda bulunamadı.'); return b; }
  let postaHatasi = null;
  if (postaYolu(yol)) try { const b = await fonksiyon('posta', { islem: 'belge', yol }); if (b instanceof Blob) return b; } catch (e) { postaHatasi = e; }
  const r = await sb.storage.from('belgeler').download(yol);
  if (r.error && postaHatasi) throw postaHatasi;
  if (r.error) throw new Error('Dosya indirilemedi: ' + r.error.message);
  return r.data;
}
export async function dosyaSil(yol) {
  if (DENEME) return idbIs('readwrite', o => o.delete(yol));
  const r = await sb.storage.from('belgeler').remove([yol]);
  if (r.error) throw new Error('Dosya silinemedi: ' + r.error.message);
}
/* Yedekten gelen belge dosyalarını yerine koyar; duran dosyaya dokunmaz. dosyalar: Map(yol → Uint8Array). Dönüş: { konan, duran, olmayan: [ad] } */
export async function dosyalariGeriKoy(belgeler, dosyalar, ilerleme = () => {}) {
  const s = { konan: 0, duran: 0, olmayan: [] };
  for (const [i, b] of belgeler.entries()) {
    ilerleme(i + 1, belgeler.length);
    if (b.depodan_silindi) { s.duran++; continue; }   // yalnız Drive'da duruyor
    if (await dosyaOku(b.yol).then(() => true, () => false)) { s.duran++; continue; }
    const v = dosyalar.get(b.yol);
    if (!v) { s.olmayan.push(b.ad); continue; }
    try { await dosyaYaz(b.yol, new Blob([v], { type: b.tur || '' })); s.konan++; } catch { s.olmayan.push(b.ad); }
  }
  return s;
}
// Yedekten geri yükleme: var olan satıra dokunmaz, olmayanı ekler. Canlıda tek işlemdir (023): bir satır bile yazılamazsa hiçbiri yazılmaz.
export async function geriYukle(yedek) {
  if (!DENEME) {
    const r = await sb.rpc('yedek_geri_yukle', { yedek: Object.fromEntries(TABLOLAR.map(t => [t, yedek[t] || []])) });
    if (r.error && /PGRST202|42883|schema cache/.test(`${r.error.code} ${r.error.message}`)) throw new Error("Geri yükleme için Supabase SQL Editor'de supabase/migrations/029_sirket.sql bir kez çalıştırılmalı.");
    return Object.values(hata(r)).reduce((a, b) => a + b, 0);
  }
  const mevcut = await hepsiniOku({ hepsi: true }); let sayi = 0;
  yedek = sirketEsle(yedek, mevcut.sirketler);
  const varsayilan = mevcut.sirketler.find(x => x.varsayilan).id;
  for (const t of TABLOLAR) {
    const var_ = new Set(mevcut[t].map(x => x.id));
    const yeni = (yedek[t] || []).filter(x => !var_.has(x.id)).map(({ user_id, ...x }) => x);
    if (!ORTAK_TABLO.has(t)) for (const x of yeni) x.sirket_id ||= varsayilan;
    await hamEkle(t, yeni); sayi += yeni.length;
  }
  return sayi;
}

/* ---------- Sohbet geçmişi: canlıda sohbet_mesajlari tablosu; deneme modunda IndexedDB.
   Çok satır olabileceği için hepsiniOku'ya girmez; sayfa sayfa sorgulanır. ---------- */
const sohbetHepsi = async () => (await idbIs('readonly', o => o.getAll(), 's')).filter(x => !sirket || (x.sirket_id || (sirket.varsayilan && sirket.id)) === sirket.id);
const kacis = s => String(s).replace(/[\\%_]/g, c => '\\' + c);
export async function sohbetEkle(satirlar) {
  if (!satirlar.length) return 0;
  satirlar = satirlar.map(x => damgala('sohbet_mesajlari', x));
  if (DENEME) { await idbIs('readwrite', o => { for (const s of satirlar) o.put({ id: crypto.randomUUID(), olusturma: new Date().toISOString(), ...s }); }, 's'); return satirlar.length; }
  for (let i = 0; i < satirlar.length; i += 500) hata(await sb.from('sohbet_mesajlari').insert(satirlar.slice(i, i + 500)));
  return satirlar.length;
}
export async function sohbetOzetleri(sohbet) {
  if (DENEME) return new Set((await sohbetHepsi()).filter(x => x.sohbet === sohbet).map(x => x.ozet));
  const out = new Set();
  for (let i = 0; ; i += 1000) {
    const p = hata(await suz(sb.from('sohbet_mesajlari').select('ozet'), 'sohbet_mesajlari').eq('sohbet', sohbet).order('id').range(i, i + 999));
    for (const x of p) out.add(x.ozet);
    if (p.length < 1000) return out;
  }
}
/* f: { sohbet, kelime, gonderen, bas, bit, tutarli, ekli, eskiOnce, sayfa, boyut } → { satirlar, toplam } */
export async function sohbetSorgu(f) {
  const boyut = f.boyut || 50, a = (f.sayfa || 0) * boyut, sade = sadelestir(f.kelime).split(' ').filter(Boolean);
  if (DENEME) {
    let l = (await sohbetHepsi()).filter(x => x.sohbet === f.sohbet);
    if (f.gonderen) l = l.filter(x => x.gonderen === f.gonderen);
    if (f.bas) l = l.filter(x => x.tarih >= f.bas);
    if (f.bit) l = l.filter(x => x.tarih <= f.bit);
    if (f.tutarli) l = l.filter(x => x.tutar !== null && x.tutar !== undefined);
    if (f.ekli) l = l.filter(x => x.ek_adi);
    for (const k of sade) l = l.filter(x => (x.ara || '').includes(k));
    const yon = f.eskiOnce ? 1 : -1;
    l.sort((x, y) => yon * ((x.tarih + (x.saat || '')).localeCompare(y.tarih + (y.saat || '')) || String(x.id).localeCompare(String(y.id))));
    return { satirlar: l.slice(a, a + boyut), toplam: l.length };
  }
  let q = suz(sb.from('sohbet_mesajlari').select('*', { count: 'exact' }), 'sohbet_mesajlari').eq('sohbet', f.sohbet);
  if (f.gonderen) q = q.eq('gonderen', f.gonderen);
  if (f.bas) q = q.gte('tarih', f.bas);
  if (f.bit) q = q.lte('tarih', f.bit);
  if (f.tutarli) q = q.not('tutar', 'is', null);
  if (f.ekli) q = q.not('ek_adi', 'is', null);
  for (const k of sade) q = q.ilike('ara', `%${kacis(k)}%`);
  const r = await q.order('tarih', { ascending: !!f.eskiOnce }).order('saat', { ascending: !!f.eskiOnce }).order('id').range(a, a + boyut - 1);
  return { satirlar: hata(r) || [], toplam: r.count ?? 0 };
}
export async function sohbetSil(sohbet) {
  if (DENEME) { const l = (await sohbetHepsi()).filter(x => x.sohbet === sohbet); await idbIs('readwrite', o => { for (const x of l) o.delete(x.id); }, 's'); return; }
  hata(await suz(sb.from('sohbet_mesajlari').delete(), 'sohbet_mesajlari').eq('sohbet', sohbet));
}
export async function sohbetMesajSil(id) {
  if (DENEME) return idbIs('readwrite', o => o.delete(id), 's');
  hata(await sb.from('sohbet_mesajlari').delete().eq('id', id));
}

/* Supabase fonksiyonu çağırır (oturum anahtarı otomatik eklenir). Hata metni fonksiyonun döndürdüğü Türkçe açıklamadır. */
export async function fonksiyon(ad, govde = {}) {
  if (DENEME) throw new Error('Deneme modunda sunucu fonksiyonu yok.');
  const { data, error } = await sb.functions.invoke(ad, { body: govde });
  if (error) {
    let m = error.message;
    try { const j = await error.context?.json?.(); if (j?.hata) m = j.hata; } catch { /* gövde okunamadı */ }
    if (/Failed to send|not found|404/i.test(m)) m = `"${ad}" fonksiyonu Supabase'de bulunamadı veya kurulmamış.`;
    throw new Error(m);
  }
  return data;
}
