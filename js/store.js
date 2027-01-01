import { oturumYonet } from './oturum.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { kuryeKur, KURYE_ADRES } from './kurye.js';
import { sadelestir, ozet as belgeOzeti } from './belge.js';
import { KORUNAN, kapaliMi } from './ay-kapanis.js';
import { bellekOku } from './yerel-model.js';
import { ORTAK_TABLO, ayarAnahtari, ayarlariSuz, sirketEsle } from './sirket.js';
import { postaYolu } from './posta-parca.js';
import { aramaKelimeleri, icerikEslesir, metinHazirla } from './dosya-metin.js';
import { satirlar as sohbetSatirlari, onizleme as sohbetOnizleme, metinSatirlari, telefonDuzelt } from './sohbet.js';
// Sıra önemli: yedekten geri yüklemede önce bağlı olunan tablolar eklenir; cari_hareketleri, ona kendiliğinden yazan tablolardan önce gelir. 029'daki yedek_geri_yukle ile aynı sıra (tests/yedek.test.mjs denetler).
export const TABLOLAR = ['sirketler', 'limit_gruplari', 'limit_gecmisi', 'hesaplar', 'santiyeler', 'cariler', 'oranlar', 'ayarlar', 'belgeler', 'postalar', 'faturalar', 'cari_hareketleri', 'ekstreler', 'odemeler', 'islemler', 'kmh_hareketleri', 'para_hareketleri', 'gelen_kutusu', 'isciler', 'puantaj', 'yemek_kayitlari', 'hakedisler', 'bordro', 'cekler', 'daireler', 'taksitler', 'vergi_odemeleri', 'tesellum', 'yapi_denetim', 'ortaklik', 'sozlesmeler', 'abonelikler', 'abonelik_odemeleri', 'sgk_dosyalari', 'santiye_belgeleri', 'asistan_mesajlari', 'asistan_onerileri', 'gelistirme_istekleri', 'butce_kalemleri', 'santiye_gunlugu', 'ay_kapanislari'];
/* 038: başkalarının kişisel bilgisi (kimlik, telefon, IBAN). Bilerek TABLOLAR'da değildir: günlüğe, Drive yedeğine ve asistana gitmez; indirilen yedeğe ancak kullanıcı isterse girer. */
export const GIZLI_TABLOLAR = ['kisi_bilgileri', 'is_donemleri', 'ibanlar'];
const SAATLI = new Set([...GIZLI_TABLOLAR, 'belgeler', 'para_hareketleri', 'gelen_kutusu', 'santiyeler', 'cariler', 'cari_hareketleri', 'postalar', 'asistan_mesajlari', 'asistan_onerileri', 'gelistirme_istekleri', 'faturalar', 'isciler', 'puantaj', 'yemek_kayitlari', 'hakedisler', 'bordro', 'cekler', 'daireler', 'taksitler', 'vergi_odemeleri', 'tesellum', 'yapi_denetim', 'ortaklik', 'sozlesmeler', 'abonelikler', 'abonelik_odemeleri', 'sgk_dosyalari', 'santiye_belgeleri', 'butce_kalemleri', 'santiye_gunlugu', 'ay_kapanislari']);
const V38 = new Set(GIZLI_TABLOLAR);   // 038_kisi_karti.sql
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
// Oturum anahtarı sekmede ya da (kullanıcı isterse) bu cihazda durur; süre ve yer js/oturum.js'te
const OT = DENEME ? null : oturumYonet({ yerel: window.localStorage, sekme: window.sessionStorage });
const sb = DENEME ? null : window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storage: OT.depo } });
if (sb) sb.auth.onAuthStateChange(olay => { if (olay === 'PASSWORD_RECOVERY') kurtarmaVar = true; });
const hata = r => { if (r.error) throw new Error(r.error.message); return r.data; };

const LS = 'ekstre-takip-deneme';
let bellek = null;
function yerel() {
  if (bellek) return bellek;
  try { bellek = JSON.parse(localStorage.getItem(LS)); } catch { /* depolama kapalı */ }
  bellek ||= {}; for (const t of [...TABLOLAR, ...GIZLI_TABLOLAR]) bellek[t] ||= [];
  const ilk = !bellek.sirketler.length;
  if (ilk) bellek.sirketler.push({ id: crypto.randomUUID(), ad: 'Germba İnşaat', varsayilan: true });
  const s = bellek.sirketler.find(x => x.varsayilan).id;   // 029'dan önceki deneme kayıtları
  for (const t of TABLOLAR) if (!ORTAK_TABLO.has(t)) for (const x of bellek[t]) x.sirket_id ||= s;
  if (ilk) yaz();   // kimlik sabit kalsın; seçim onunla hatırlanır
  return bellek;
}
/* Pencereli görünüm, deneme modu: bütün pencereler aynı belleği kullanır, biri öbürünün kaydını ezmez */
export const bellekPaylas = b => { if (!DENEME) return null; if (b) bellek = b; return yerel(); };
function yaz() { try { localStorage.setItem(LS, JSON.stringify(bellek)); } catch { /* yalnız bellekte */ } }

export async function oturum() { return DENEME ? { deneme: true } : (await sb.auth.getSession()).data.session; }
export async function giris(email, password) { hata(await sb.auth.signInWithPassword({ email, password })); }
/* Yalnız bu cihazdan çıkar; öbür cihazlardaki oturum açık kalır */
export async function cikis() { if (!DENEME) await sb.auth.signOut({ scope: 'local' }); }
export const oturumAyari = () => OT.ayar();
export const oturumAyarYaz = a => OT.ayarYaz(a, sb.auth.storageKey);
export const hareket = hemen => OT?.hareket(hemen);
export const sureDoldu = () => !!OT?.sureDoldu();
/* Oturum başka cihazdan sonlandırıldıysa false; ağ hatasında true */
export async function oturumGecerli() {
  const { error: e } = await sb.auth.getUser();
  return !(e && (e.code === 'session_not_found' || e.name === 'AuthSessionMissingError' || e.status === 401 || e.status === 403));
}
/* Açık oturumlar (034). Göç yoksa null */
export async function oturumlar() {
  const r = await sb.rpc('oturumlarim');
  if (r.error && /PGRST202|42883/.test(r.error.code)) return null;
  return hata(r);
}
export async function oturumKapat(id) { hata(await sb.rpc('oturum_kapat', { p_id: id })); }
export async function digerOturumlariKapat() { hata(await sb.rpc('diger_oturumlari_kapat')); }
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
  if (DENEME) return structuredClone(hepsi ? yerel() : Object.fromEntries(Object.entries(yerel()).map(([t, l]) => [t, TABLOLAR.includes(t) || V38.has(t) ? suzDizi(l, t) : l])));
  const v = {};
  if (sirketYok) v.v29Yok = true;
  await Promise.all([...TABLOLAR, ...GIZLI_TABLOLAR].map(async t => {
    v[t] = [];
    if (t === 'sirketler' && sirketYok) return;
    for (let i = 0; ; i += 1000) {   // sunucu sayfa başına en çok 1000 satır verir
      const r = await (hepsi ? sb.from(t).select('*') : suz(sb.from(t).select('*'), t)).order('id').range(i, i + 999);
      // 002 güncellemesi yapılmadıysa yeni tablolar yoktur; eski özellikler çalışmaya devam etsin, ekran uyarı göstersin
      if (r.error && V38.has(t) && /PGRST205|42P01|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) { v.v38Yok = true; break; }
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
    if (tablo === 'isciler') { for (const t of GIZLI_TABLOLAR) v[t] = v[t].filter(x => x.isci_id !== id); for (const b of v.bordro || []) if (b.isci_id === id) b.isci_id = null; }   // 038: on delete cascade / set null
    if (tablo === 'cariler') for (const t of ['kisi_bilgileri', 'ibanlar']) v[t] = v[t].filter(x => x.cari_id !== id);
    if (tablo === 'santiyeler') for (const d of v.is_donemleri) if (d.santiye_id === id) d.santiye_id = null;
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
  const b = tablo === 'belgeler' ? hata(await sb.from('belgeler').select('*').eq('id', id).single()) : null;
  hata(await sb.from(tablo).delete().eq('id', id));
  if (b?.kurye) await kuryeSil(b.ozet);
  else if (b) await dosyaSil(b.yol);   // kayıt silindikten sonra dosya silinir; ters sırada kalırsa dosyasız kayıt oluşur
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
/* ---------- Dosya kuryesi (kurye/OKU.md): dosya Drive'da durur, açılınca getirilir. drive_dosyalari (033) içeriğin yerini tutar. ---------- */
let kuryeIzni = false, kuryeNesne = null;
export const kuryeVar = () => !DENEME && !!KURYE_ADRES;
export const kuryeAyar = acik => { kuryeIzni = acik === true && kuryeVar(); };
export const kuryeAcik = () => kuryeIzni;
const kurye = () => (kuryeNesne ||= kuryeKur({ adres: KURYE_ADRES, jeton: async () => (await sb.auth.getSession()).data.session?.access_token }));
export const kuryeDurum = () => kurye().durum();
const ozetMi = o => /^[0-9a-f]{64}$/.test(o || '');
/* ozetler → Map(özet → Drive kimliği) */
export async function kuryeYerleri(ozetler, cesit = 'asil') {
  const out = new Map(), l = [...new Set(ozetler)].filter(ozetMi);
  for (let i = 0; i < l.length; i += 80) for (const x of hata(await sb.from('drive_dosyalari').select('ozet,drive_id').eq('cesit', cesit).in('ozet', l.slice(i, i + 80)))) out.set(x.ozet, x.drive_id);
  return out;
}
/* ozet: dosyanın özeti; küçük resimde asıl dosyanınki (resmin kendi özeti burada hesaplanır) */
export async function kuryeKoy({ blob, ad, tur, ozet, klasor, cesit = 'asil' }, ilerleme) {
  const icerik = cesit === 'asil' ? ozet : await belgeOzeti(await blob.arrayBuffer());
  const id = await kurye().yukle({ ad, tur, blob, ozet: icerik, klasor }, ilerleme);
  hata(await sb.from('drive_dosyalari').upsert({ ozet, cesit, drive_id: id, boyut: blob.size }, { onConflict: 'user_id,ozet,cesit' }));
  hareket();   // uzun yükleme sürerken oturum kapanmasın
  return id;
}
/* Dosya henüz kuryeye taşınmadıysa null */
export async function kuryeOku({ ozet, ad, tur }, ilerleme) {
  const id = (await kuryeYerleri([ozet])).get(ozet);
  return id ? kurye().oku({ id, ad, tur: tur || 'application/octet-stream' }, ilerleme) : null;
}
/* İçeriği bu özet olan ilk sohbet mesajı: cari satırına bağlı dekont arşivden açılır */
export async function ozetMesaji(ozet) {
  if (DENEME) return null;
  return hata(await sb.from('sohbet_mesajlari').select('id,ek').eq('ek->>ozet', ozet).order('id').limit(1))[0] || null;
}
/* Aynı içerik başka belgede veya sohbette kullanılıyorsa Drive'daki dosya durur; silinen 30 gün Drive çöp kutusundadır */
async function kuryeSil(ozet) {
  if (!ozetMi(ozet)) return;
  const b = hata(await sb.from('belgeler').select('id').eq('ozet', ozet).limit(1)), m = hata(await sb.from('sohbet_mesajlari').select('id').eq('ek->>ozet', ozet).limit(1));
  const id = b.length || m.length ? null : (await kuryeYerleri([ozet])).get(ozet);
  if (!id) return;
  await kurye().sil(id);
  hata(await sb.from('drive_dosyalari').delete().eq('ozet', ozet).eq('cesit', 'asil'));
  if (!metinYok) await sb.from('dosya_metinleri').delete().eq('ozet', ozet);   // okunan yazı da dosyayla gider
}
const sayfaSayfa = async q => { const out = []; for (let i = 0; ; i += 1000) { const p = hata(await q().range(i, i + 999)); out.push(...p); if (p.length < 1000) return out; } };
/* Kuryede olmayan dosyalar. belgeler ve mesajlar: Map(özet → { ad, tur, boyut, klasor, ... }); depodaki: Supabase'de duran belge satırları */
export async function kuryeEksikleri() {
  const [yer, belge, mesaj, sohbet] = await Promise.all([
    sayfaSayfa(() => sb.from('drive_dosyalari').select('ozet').eq('cesit', 'asil').order('id')), sayfaSayfa(() => sb.from('belgeler').select('*').order('id')),
    sayfaSayfa(() => sb.from('sohbet_mesajlari').select('id,ek,sohbet_id').not('ek->>ozet', 'is', null).order('id')), sayfaSayfa(() => sb.from('sohbetler').select('id,ad').order('id'))]);
  const var_ = new Set(yer.map(x => x.ozet)), ad = new Map(sohbet.map(x => [x.id, x.ad.replace(/[\\/]/g, ' ').trim().slice(0, 80) || 'Sohbet'])), eksik = new Map();
  for (const m of mesaj) {
    if (var_.has(m.ek.ozet)) continue;
    const e = eksik.get(m.ek.ozet) || { ad: m.ek.ad, tur: m.ek.tur, boyut: m.ek.boyut, klasor: ['Sohbetler', ad.get(m.sohbet_id) || 'Sohbet'], mesajlar: [], elde: false };
    e.mesajlar.push(m); e.elde ||= !!m.ek.var; eksik.set(m.ek.ozet, e);
  }
  for (const b of belge) if (!var_.has(b.ozet)) eksik.set(b.ozet, { ad: b.ad, tur: b.tur, boyut: b.boyut, klasor: ['Belgeler', ...b.yol.split('/').slice(-3, -1)], mesajlar: eksik.get(b.ozet)?.mesajlar || [], elde: true });
  return { eksik, tasinan: var_.size, depodaki: belge.filter(b => !b.depodan_silindi && !postaYolu(b.yol)) };
}
/* Sohbette "elde yok" görünen dosya sonradan bulununca açılır olur */
export async function kuryeMesajYaz(mesajlar, drive_id) {
  for (const m of mesajlar) if (!m.ek.var || !m.ek.drive_id) { m.ek = { ...m.ek, var: true, drive_id: m.ek.drive_id || drive_id }; hata(await sb.from('sohbet_mesajlari').update({ ek: m.ek }).eq('id', m.id)); }
}
/* Supabase'de duran belgeyi Drive'a taşır. Dosya ancak Drive'daki kopyanın özeti tuttuktan ve yeri yazıldıktan sonra Supabase'den silinir. */
export async function kuryeBelgeTasi(b) {
  const blob = await dosyaOku(b.yol);
  if (await belgeOzeti(await blob.arrayBuffer()) !== b.ozet) throw new Error(`${b.ad}: sitedeki dosyanın içeriği kayıttakiyle aynı değil; taşınmadı.`);
  const id = await kuryeKoy({ blob, ad: b.ad, tur: b.tur, ozet: b.ozet, klasor: ['Belgeler', ...b.yol.split('/').slice(-3, -1)] }), simdi = new Date().toISOString();
  hata(await sb.from('belgeler').update({ kurye: true, drive_id: id, drive_tarihi: simdi, depodan_silindi: simdi }).eq('id', b.id));
  await dosyaSil(b.yol);
}
export async function depodakiKucukler() {
  const kok = await dosyaKoku();
  return (await (async () => { const out = []; for (let i = 0; ; i += 1000) { const p = hata(await sb.storage.from('belgeler').list(`${kok}/sohbet`, { limit: 1000, offset: i, sortBy: { column: 'name', order: 'asc' } })); out.push(...p); if (p.length < 1000) return out; } })())
    .map(x => x.name).filter(n => /^[0-9a-f]{64}\.jpg$/.test(n)).map(n => n.slice(0, 64));
}
export async function kucukTasi(ozet) {
  const yol = await kucukYol(ozet), blob = new Blob([await (await dosyaOku(yol)).arrayBuffer()], { type: 'image/jpeg' });
  await kuryeKoy({ blob, ad: `${ozet}.jpg`, tur: 'image/jpeg', ozet, klasor: ['Küçük resimler', ozet.slice(0, 1)], cesit: 'kucuk' });
  await dosyaSil(yol); kucukAdres.delete(ozet);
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
    return Object.values(hata(r)).reduce((a, b) => a + b, 0) + await gizliGeriYukle(yedek);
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
  return sayi + await gizliGeriYukle(yedek);
}
/* Kişi kartı ve IBAN'lar yedeğe isteyince girer; duran kayda dokunulmaz, bağlı olduğu kişi yoksa atlanır */
async function gizliGeriYukle(yedek) {
  if (!GIZLI_TABLOLAR.some(t => yedek[t]?.length)) return 0;
  const v = await hepsiniOku({ hepsi: true }); let n = 0;
  if (v.v38Yok) throw new Error("Kayıtlar yüklendi; kişi kartları ve IBAN'lar için önce supabase/migrations/038_kisi_karti.sql çalıştırılmalı.");
  const y = sirketEsle(yedek, v.sirketler), isci = new Set(v.isciler.map(x => x.id)), cari = new Set(v.cariler.map(x => x.id)), ibanlar = new Set(v.ibanlar.map(x => x.sirket_id + x.iban));
  const varsayilan = v.sirketler.find(x => x.varsayilan)?.id;
  for (const t of GIZLI_TABLOLAR) {
    const var_ = new Set(v[t].map(x => x.id)), yeni = (y[t] || []).filter(x => !var_.has(x.id) && (!x.isci_id || isci.has(x.isci_id)) && (!x.cari_id || cari.has(x.cari_id)) && !(x.iban && ibanlar.has((x.sirket_id || varsayilan) + x.iban))).map(({ user_id, ...x }) => ({ ...x, sirket_id: x.sirket_id || varsayilan }));
    await hamEkle(t, yeni); n += yeni.length;
  }
  return n;
}

/* ---------- Sohbet geçmişi: canlıda sohbet_mesajlari tablosu; deneme modunda IndexedDB.
   Çok satır olabileceği için hepsiniOku'ya girmez; sayfa sayfa sorgulanır. ---------- */
const sohbetHepsi = async () => (await idbIs('readonly', o => o.getAll(), 's')).filter(x => !sirket || (x.sirket_id || (sirket.varsayilan && sirket.id)) === sirket.id);
const kacis = s => String(s).replace(/[\\%_]/g, c => '\\' + c);
export async function sohbetEkle(satirlar) {
  if (!satirlar.length) return 0;
  satirlar = metinSatirlari(satirlar).map(x => damgala('sohbet_mesajlari', x));
  if (DENEME) {
    for (const ad of new Set(satirlar.map(x => x.sohbet))) {   // canlıda 032 tetikleyicisi açar
      const l = yerelSohbetler(), sid = satirlar.find(x => x.sohbet === ad).sirket_id; let s = l.find(x => x.ad === ad && x.sirket_id === sid);
      if (!s) { s = damgala('sohbetler', { id: crypto.randomUUID(), ad, kimlik: 'metin:' + ad, tur: 'kisi', kaynak: 'metin', adet: 0, sabit: false }); l.push(s); yerelSohbetYaz(l); }
      satirlar = satirlar.map(x => (x.sohbet === ad ? { ...x, sohbet_id: s.id } : x));
    }
    akisBellek = null;
    await idbIs('readwrite', o => { for (const s of satirlar) o.put({ id: crypto.randomUUID(), olusturma: new Date().toISOString(), ...s }); }, 's'); return satirlar.length; }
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
/* ---------- Sohbetler (032): WhatsApp görünümü. Mesajlar sira'ya göre parça parça okunur; bütün sohbet bir kerede inmez. ---------- */
const SOHBET_YOK = 'Bu sayfa için Supabase SQL Editor\'de supabase/migrations/032_sohbetler.sql bir kez çalıştırılmalı.';
const sohbetHata = r => { if (r.error && /PGRST20[45]|42P01|42703|does not exist|schema cache/.test(`${r.error.code} ${r.error.message}`)) throw new Error(SOHBET_YOK); return hata(r); };
const LS_SOHBET = 'ekstre-takip-sohbetler';
const yerelSohbetler = () => { try { return JSON.parse(localStorage.getItem(LS_SOHBET)) || []; } catch { return []; } };
const yerelSohbetYaz = l => localStorage.setItem(LS_SOHBET, JSON.stringify(l));
let akisBellek = null;   // deneme modu: { id, l } sohbetin sıralı mesajları
async function yerelAkis(id) {
  if (akisBellek?.id !== id) akisBellek = { id, l: (await idbIs('readonly', o => o.getAll(), 's')).filter(x => x.sohbet_id === id).sort((a, b) => a.sira - b.sira) };
  return akisBellek.l;
}
export async function sohbetListe() {
  if (DENEME) return suzDizi(yerelSohbetler(), 'sohbetler').sort((a, b) => Number(!!b.sabit) - Number(!!a.sabit) || String(b.son_zaman).localeCompare(String(a.son_zaman)));
  return sohbetHata(await suz(sb.from('sohbetler').select('*'), 'sohbetler').order('sabit', { ascending: false }).order('son_zaman', { ascending: false, nullsFirst: false }));   // '*': 036 ve 037 çalışmadan da liste açılır
}
/* telefon: telefonDuzelt'ten geçmiş numara veya boş */
export const sohbetTelefonYaz = (id, telefon) => sohbetIsaretle(id, { telefon });
/* d: { telefon, sabit, arsiv, favori, okunmamis } alanlarından biri veya birkaçı */
export async function sohbetIsaretle(id, d) {
  if (DENEME) { yerelSohbetYaz(yerelSohbetler().map(x => (x.id === id ? { ...x, ...d } : x))); return; }
  if (!isaretHata(await sb.from('sohbetler').update(d).eq('id', id).select('id')).length) throw new Error('Sohbet bulunamadı; sayfayı yenileyin.');
}
/* Sütun yoksa hangi göçün eksik olduğu söylenir */
const isaretHata = r => {
  const ad = r.error && /\b(telefon|arsiv|favori|okunmamis|yildiz)\b/.exec(r.error.message)?.[1];
  if (ad && ['42703', 'PGRST204'].includes(r.error.code)) throw new Error(`Bunun için Supabase SQL Editor'de supabase/migrations/${ad === 'telefon' ? '036_sohbet_telefon' : '037_sohbet_isaretleri'}.sql bir kez çalıştırılmalı.`);
  return sohbetHata(r);
};
export async function mesajYildizla(id, yildiz) {
  if (DENEME) { const x = akisBellek?.l.find(m => m.id === id) || await idbIs('readonly', o => o.get(id), 's'); if (x) { x.yildiz = yildiz; await idbIs('readwrite', o => o.put(x), 's'); } return; }
  if (!isaretHata(await sb.from('sohbet_mesajlari').update({ yildiz }).eq('id', id).select('id')).length) throw new Error('Mesaj bulunamadı; sayfayı yenileyin.');
}
/* Sohbetler arası veya tek sohbette süzülmüş mesajlar, yeniden eskiye. cesit: yildiz, arama (arama kaydı), medya, belge, baglanti; yoksa yalnız kelime. once: sira'sı küçük olanlar */
const CESIT = { yildiz: x => x.yildiz, arama: x => x.tur === 'arama', medya: x => x.tur === 'resim' || x.tur === 'video', belge: x => x.tur === 'belge', baglanti: x => /https?:\/\//.test(x.metin || '') };
export async function mesajSuz({ sohbet_id = null, cesit = null, kelime = '', once = null, adet = 60 }) {
  const sade = sadelestir(kelime).split(' ').filter(Boolean);
  if (DENEME) {
    const ids = sohbet_id ? [sohbet_id] : suzDizi(yerelSohbetler(), 'sohbetler').map(s => s.id), l = (await idbIs('readonly', o => o.getAll(), 's')).filter(x => ids.includes(x.sohbet_id));
    return l.filter(x => (!cesit || CESIT[cesit](x)) && (once === null || x.sira < once) && sade.every(k => (x.ara || '').includes(k))).sort((a, b) => b.sira - a.sira).slice(0, adet);
  }
  let q = suz(sb.from('sohbet_mesajlari').select('*'), 'sohbet_mesajlari');
  if (sohbet_id) q = q.eq('sohbet_id', sohbet_id);
  if (cesit === 'yildiz') q = q.eq('yildiz', true); else if (cesit === 'medya') q = q.in('tur', ['resim', 'video']); else if (cesit === 'baglanti') q = q.like('metin', '%http%://%'); else if (cesit) q = q.eq('tur', cesit);
  if (once !== null) q = q.lt('sira', once);
  for (const k of sade) q = q.ilike('ara', `%${kacis(k)}%`);
  return isaretHata(await q.order('sira', { ascending: false }).order('id', { ascending: false }).limit(adet)) || [];
}
/* once: sira'sı küçük olan son `adet` satır · sonra: sira'sı en az bu olan ilk `adet` satır · ikisi de yoksa en yeniler. Dönüş hep eskiden yeniye. */
export async function sohbetAkis({ sohbet_id, once = null, sonra = null, adet = 60, kelime = '', ekli = false, islemsiz = false }) {
  const sade = sadelestir(kelime).split(' ').filter(Boolean);
  if (DENEME) {
    const l = (await yerelAkis(sohbet_id)).filter(x => (once === null || x.sira < once) && (sonra === null || x.sira >= sonra) && (!ekli || x.ek) && (!islemsiz || !x.islem) && sade.every(k => (x.ara || '').includes(k)));
    return sonra !== null ? l.slice(0, adet) : l.slice(-adet);
  }
  let q = sb.from('sohbet_mesajlari').select('*').eq('sohbet_id', sohbet_id);
  if (once !== null) q = q.lt('sira', once);
  if (sonra !== null) q = q.gte('sira', sonra);
  if (ekli) q = q.not('ek', 'is', null);
  if (islemsiz) q = q.is('islem', null);
  for (const k of sade) q = q.ilike('ara', `%${kacis(k)}%`);
  const ileri = sonra !== null, l = sohbetHata(await q.order('sira', { ascending: ileri }).order('id', { ascending: ileri }).limit(adet)) || [];
  return ileri ? l : l.reverse();
}
/* Belge ve resim içinde arama (035). yer: { mesaj, belge, resim }. Dönüş: yeniden eskiye mesajlar, her birinde `parca` */
let metinYok = false;
const metinHata = r => { if (r.error && (['42P01', 'PGRST202', 'PGRST205'].includes(r.error.code))) { metinYok = true; throw new Error('Belge ve resim içinde arama için 035 kurulum adımı gerekli (KURULUM.md).'); } return hata(r); };
export async function sohbetIcerikAra({ sohbet_id, kelime, mesaj = true, belge = true, resim = true, adet = 100 }) {
  const kelimeler = aramaKelimeleri(kelime), yer = { mesaj, belge, resim }; if (!kelimeler.length) return [];
  if (DENEME) {
    const out = [], l = await yerelAkis(sohbet_id);
    for (let i = l.length - 1; i >= 0 && out.length < adet; i--) { const e = icerikEslesir(l[i], l[i].ek?.ozet ? await idbIs('readonly', o => o.get('metin:' + l[i].ek.ozet)) : null, kelimeler, yer); if (e) out.push({ ...l[i], ...e }); }
    return out;
  }
  try { return metinHata(await sb.rpc('sohbet_icerik_ara', { p_sohbet: sohbet_id, p_kelimeler: kelimeler, p_mesaj: mesaj, p_belge: belge, p_resim: resim, p_adet: adet })).map(x => ({ ...x.mesaj, parca: x.parca })); }
  catch (e) { if (metinYok && mesaj) return (await sohbetAkis({ sohbet_id, kelime, adet })).reverse(); throw e; }   // 035 yoksa eski arama
}
/* satirlar: [{ ozet, metin }]; var olan yazının yerine geçer */
export async function metinleriYaz(satirlar, ilerleme = () => {}) {
  for (let i = 0; i < satirlar.length; i += 100) {
    const p = satirlar.slice(i, i + 100).map(x => ({ ozet: x.ozet, metin: metinHazirla(x.metin) }));
    if (DENEME) for (const x of p) await idbIs('readwrite', o => o.put(x.metin, 'metin:' + x.ozet));
    else metinHata(await sb.from('dosya_metinleri').upsert(p, { onConflict: 'user_id,ozet' }));
    hareket(); ilerleme(Math.min(i + 100, satirlar.length), satirlar.length);
  }
}
/* Yazısı okunmuş banka dekontları (IBAN geçenler): [{ ozet, metin }]. Yalnız bu sayfada kullanılır, bir yere yazılmaz. */
export async function dekontMetinleri(ilerleme = () => {}) {
  if (DENEME) return [];
  const out = [];
  for (let son = '00000000-0000-0000-0000-000000000000'; ;) {
    const p = metinHata(await sb.from('dosya_metinleri').select('id,ozet,metin').gt('id', son).like('ara', '%tr%').or('ara.like.%iban%,ara.like.%alici hesap%').order('id').limit(400));
    out.push(...p.filter(x => x.metin.length < 8000)); ilerleme(out.length); hareket();
    if (p.length < 400) return out; son = p.at(-1).id;
  }
}
/* Drive'da duran ama yazısı okunmamış sohbet dosyaları: Map(özet → { ozet, ad, tur, boyut }) */
export async function metniOkunmamis() {
  metinHata(await sb.from('dosya_metinleri').select('ozet').limit(1));   // tablo yoksa anlaşılır hata
  const [okunan, mesaj] = await Promise.all([
    sayfaSayfa(() => sb.from('dosya_metinleri').select('ozet').order('id')),
    sayfaSayfa(() => sb.from('sohbet_mesajlari').select('id,ek').eq('ek->>var', 'true').order('id'))]);
  const var_ = new Set(okunan.map(x => x.ozet)), out = new Map();
  for (const { ek } of mesaj) if (ozetMi(ek.ozet) && !var_.has(ek.ozet) && /^(application\/pdf|image\/(jpeg|png))$/.test(ek.tur || '')) out.set(ek.ozet, { ozet: ek.ozet, ad: ek.ad, tur: ek.tur, boyut: ek.boyut });
  return out;
}
export async function sohbetKimlikle(sohbet_id, oz) {
  if (DENEME) return (await yerelAkis(sohbet_id)).find(x => x.ozet === oz) || null;
  return sohbetHata(await sb.from('sohbet_mesajlari').select('*').eq('sohbet_id', sohbet_id).eq('ozet', oz).limit(1))[0] || null;
}
export async function sohbetTarih(sohbet_id, tarih) {
  if (DENEME) return (await yerelAkis(sohbet_id)).find(x => x.tarih >= tarih) || null;
  return sohbetHata(await sb.from('sohbet_mesajlari').select('*').eq('sohbet_id', sohbet_id).gte('tarih', tarih).order('sira').limit(1))[0] || null;
}
export async function sohbetIslem(id, islem) {
  if (DENEME) { const x = akisBellek?.l.find(m => m.id === id) || await idbIs('readonly', o => o.get(id), 's'); if (x) { x.islem = islem; await idbIs('readwrite', o => o.put(x), 's'); } return; }
  if (!sohbetHata(await sb.from('sohbet_mesajlari').update({ islem }).eq('id', id).select('id')).length) throw new Error('Mesaj bulunamadı; sayfayı yenileyin.');
}
/* Küçük resimler özel kovadadır; adı dosyanın SHA-256 özetidir, aynı dosya bir kez durur. */
const kucukYol = async oz => `${await dosyaKoku()}/sohbet/${oz}.jpg`;
const kucukAdres = new Map();   // özet → { url, son }
export async function sohbetKucukler(ozetler) {
  const out = new Map(), iste = [], simdi = Date.now();
  for (const o of new Set(ozetler)) if (/^[0-9a-f]{64}$/.test(o || '')) { const v = kucukAdres.get(o); if (v && v.son > simdi) { if (v.url) out.set(o, v.url); } else iste.push(o); }
  if (!iste.length) return out;
  const yaz = (o, url) => { kucukAdres.set(o, { url, son: simdi + 50 * 60000 }); if (url) out.set(o, url); };
  const kok = await dosyaKoku();
  if (DENEME) { for (const o of iste) { const b = await idbIs('readonly', d => d.get(`${kok}/sohbet/${o}.jpg`)); yaz(o, b ? URL.createObjectURL(b) : null); } return out; }
  if (kuryeIzni) {
    const yer = await kuryeYerleri(iste, 'kucuk'), a = await kurye().adresler([...yer].map(([o, id]) => ({ id, ad: `${o}.jpg`, tur: 'image/jpeg' })));
    for (const [o, id] of yer) yaz(o, a.get(id));
    iste.splice(0, iste.length, ...iste.filter(o => !yer.has(o)));
    if (!iste.length) return out;
  }
  const r = hata(await sb.storage.from('belgeler').createSignedUrls(iste.map(o => `${kok}/sohbet/${o}.jpg`), 3600));
  r.forEach((x, i) => yaz(iste[i], x.error ? null : x.signedUrl));
  return out;
}
/* Kişi kartı mesajları: eskiden yalnız ad yazılıydı, numaralı paket yüklenince aynı mesaja numara eklenir */
async function kisiKartlariniTamamla(sohbet_id, tum) {
  const kart = new Map(tum.filter(x => x.tur === 'kisi' && / · \+\d/.test(x.metin)).map(x => [x.ozet, x])); if (!kart.size) return;
  const eski = DENEME ? (await yerelAkis(sohbet_id)).filter(x => x.tur === 'kisi') : sohbetHata(await sb.from('sohbet_mesajlari').select('id,ozet,metin').eq('sohbet_id', sohbet_id).eq('tur', 'kisi').limit(1000));
  for (const b of eski) {
    const x = kart.get(b.ozet); if (!x || x.metin === b.metin) continue;
    const d = { metin: x.metin, ara: x.ara };
    if (DENEME) await idbIs('readwrite', o => o.put({ ...b, ...d }), 's'); else sohbetHata(await sb.from('sohbet_mesajlari').update(d).eq('id', b.id));
  }
  akisBellek = null;
}
/* Paket yükleme: var olan mesaj atlanır, yarıda kalan yükleme aynı paketle sürer. kucukler: Map(özet → File) */
export async function sohbetPaketYukle(paket, kucukler = new Map(), ilerleme = () => {}) {
  const bas = damgala('sohbetler', { ad: paket.sohbet.ad, kimlik: paket.sohbet.kimlik, tur: paket.sohbet.tur, kaynak: paket.kaynak }); let s;
  if (DENEME) {
    const l = yerelSohbetler(); s = l.find(x => x.kimlik === bas.kimlik && x.sirket_id === bas.sirket_id);
    if (!s) { s = { id: crypto.randomUUID(), adet: 0, sabit: false, ...bas }; l.push(s); yerelSohbetYaz(l); }
  } else {
    s = sohbetHata(await suz(sb.from('sohbetler').select('*'), 'sohbetler').eq('kimlik', bas.kimlik).limit(1))[0];
    s ||= sohbetHata(await sb.from('sohbetler').insert(bas).select().single());
  }
  const bilinen = new Map();   // özet → { id, ek }: sonradan gelen dosyanın bilgisi güncellenir
  if (DENEME) for (const x of await yerelAkis(s.id)) bilinen.set(x.ozet, x);
  else for (let i = 0; ; i += 1000) {
    const p = sohbetHata(await sb.from('sohbet_mesajlari').select('id,ozet,ek').eq('sohbet_id', s.id).order('id').range(i, i + 999));
    for (const x of p) bilinen.set(x.ozet, x);
    if (p.length < 1000) break;
  }
  const tum = sohbetSatirlari(paket, s.id).map(x => ({ ...x, sohbet: s.ad })), yersiz = x => x.ek?.ozet && !x.ek.drive_id && !bilinen.get(x.ozet)?.ek?.drive_id;
  // Dosyası kuryeye daha önce konmuş mesaj, Drive adresiyle yazılır; yoksa "henüz Drive'da değil" görünürdü
  if (!DENEME && kuryeIzni) { const yer = await kuryeYerleri(tum.filter(yersiz).map(x => x.ek.ozet)); for (const x of tum) if (yersiz(x) && yer.has(x.ek.ozet)) x.ek = { ...x.ek, var: true, drive_id: yer.get(x.ek.ozet) }; }
  const yeni = tum.filter(x => !bilinen.has(x.ozet)).map(x => damgala('sohbet_mesajlari', x));
  for (let i = 0; i < yeni.length; i += 500) {
    const p = yeni.slice(i, i + 500);
    if (DENEME) await idbIs('readwrite', o => { for (const x of p) o.put({ id: crypto.randomUUID(), ...x }); }, 's');
    else sohbetHata(await sb.from('sohbet_mesajlari').insert(p));
    hareket(); ilerleme(Math.min(i + 500, yeni.length), yeni.length, 'mesaj');
  }
  akisBellek = null;
  await kisiKartlariniTamamla(s.id, tum);
  // Sonradan bulunan dosya: yalnız eksikken tamamlanan ekler yazılır, tersi yazılmaz
  const tamam = tum.filter(x => { const b = bilinen.get(x.ozet); return b && x.ek && ((x.ek.drive_id && x.ek.drive_id !== b.ek?.drive_id) || (x.ek.var && !b.ek?.var)); });
  for (let i = 0; i < tamam.length; i += 10) {
    await Promise.all(tamam.slice(i, i + 10).map(async x => {
      const b = bilinen.get(x.ozet), ek = { ...x.ek, drive_id: x.ek.drive_id || b.ek?.drive_id || null };
      if (DENEME) await idbIs('readwrite', o => o.put({ ...b, ek }), 's'); else sohbetHata(await sb.from('sohbet_mesajlari').update({ ek }).eq('id', b.id));
    }));
    ilerleme(Math.min(i + 10, tamam.length), tamam.length, 'dosya bilgisi');
  }
  let resim = 0, bitti = 0; const l = [...kucukler].filter(([o]) => /^[0-9a-f]{64}$/.test(o)), kok = await dosyaKoku(), duran = new Set();
  if (!DENEME) for (let i = 0; ; i += 1000) {
    const p = hata(await sb.storage.from('belgeler').list(`${kok}/sohbet`, { limit: 1000, offset: i, sortBy: { column: 'name', order: 'asc' } }));
    for (const x of p) duran.add(x.name.slice(0, 64));
    if (p.length < 1000) break;
  }
  if (kuryeIzni) for (const o of (await kuryeYerleri(l.map(x => x[0]), 'kucuk')).keys()) duran.add(o);
  const resimYaz = async (o, blob) => (kuryeIzni ? kuryeKoy({ blob, ad: `${o}.jpg`, tur: 'image/jpeg', ozet: o, klasor: ['Küçük resimler', o.slice(0, 1)], cesit: 'kucuk' }) : dosyaYaz(await kucukYol(o), blob));
  for (let i = 0; i < l.length; i += 6) {
    await Promise.all(l.slice(i, i + 6).map(async ([o, d]) => { if (!duran.has(o)) { await resimYaz(o, new Blob([await d.arrayBuffer()], { type: 'image/jpeg' })); resim++; } kucukAdres.delete(o); }));
    bitti = Math.min(i + 6, l.length); ilerleme(bitti, l.length, 'küçük resim');
  }
  const son = tum.at(-1), ozetle = { adet: bilinen.size + yeni.length };
  const telefon = s.tur === 'kisi' ? telefonDuzelt(paket.sohbet.telefon) : null;
  if (telefon && !s.telefon && (DENEME || 'telefon' in s)) ozetle.telefon = telefon;   // elle yazılmış numara değişmez; 036 çalışmadıysa atlanır
  const gelen = bilinen.size ? yeni.filter(x => x.yon === 'gelen').length : 0;   // ilk yüklenen sohbet okunmuş sayılır, sonra gelenler okunmamıştır
  if (gelen && (DENEME || 'okunmamis' in s)) ozetle.okunmamis = Math.max(0, s.okunmamis || 0) + gelen;
  if (son && !(s.son_zaman && Date.parse(s.son_zaman) > son.sira / 1000)) Object.assign(ozetle, { son_zaman: new Date(son.sira / 1000).toISOString(), son_metin: sohbetOnizleme(son) });
  if (DENEME) { akisBellek = null; yerelSohbetYaz(yerelSohbetler().map(x => (x.id === s.id ? { ...x, ...ozetle } : x))); } else sohbetHata(await sb.from('sohbetler').update(ozetle).eq('id', s.id));
  return { id: s.id, eklenen: yeni.length, atlanan: tum.length - yeni.length, guncellenen: tamam.length, resim };
}
/* Metin dosyasından gelen sohbetin listedeki sayısını ve son mesajını tazeler */
export async function sohbetOzetle(ad) {
  const s = (await sohbetListe()).find(x => x.ad === ad); if (!s) return;
  const [son] = await sohbetAkis({ sohbet_id: s.id, adet: 1 }); if (!son) return;
  let adet;
  if (DENEME) adet = (await yerelAkis(s.id)).length;
  else { const r = await sb.from('sohbet_mesajlari').select('id', { count: 'exact', head: true }).eq('sohbet_id', s.id); sohbetHata(r); adet = r.count ?? 0; }
  const o = { adet, son_zaman: new Date(son.sira / 1000).toISOString(), son_metin: sohbetOnizleme(son) };
  if (DENEME) yerelSohbetYaz(yerelSohbetler().map(x => (x.id === s.id ? { ...x, ...o } : x))); else sohbetHata(await sb.from('sohbetler').update(o).eq('id', s.id));
}
/* Sohbeti mesajlarıyla kaldırır. Küçük resimler başka sohbette de kullanılıyor olabileceği için durur. */
export async function sohbetKaldir(id) {
  if (DENEME) { const l = await yerelAkis(id); await idbIs('readwrite', o => { for (const x of l) o.delete(x.id); }, 's'); akisBellek = null; yerelSohbetYaz(yerelSohbetler().filter(x => x.id !== id)); return; }
  sohbetHata(await sb.from('sohbetler').delete().eq('id', id));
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
