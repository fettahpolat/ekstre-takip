import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
export const TABLOLAR = ['hesaplar', 'ekstreler', 'odemeler', 'islemler', 'kmh_hareketleri', 'oranlar', 'ayarlar'];
export const DENEME = !(SUPABASE_URL && SUPABASE_KEY);

if (/^sb_secret_/.test(SUPABASE_KEY) || rol(SUPABASE_KEY) === 'service_role')
  { document.body.textContent = 'GÜVENLİK: config.js içine gizli anahtar yazılmış. Hemen silin ve Supabase panelinden anahtarı yenileyin.'; throw new Error('gizli anahtar'); }
function rol(k) { try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; } catch { return null; } }

const sb = DENEME ? null : window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storage: window.sessionStorage } }) /* sekme kapanınca şifre tekrar istenir */;
const hata = r => { if (r.error) throw new Error(r.error.message); return r.data; };

const LS = 'ekstre-takip-deneme';
let bellek = null;
function yerel() {
  if (bellek) return bellek;
  try { bellek = JSON.parse(localStorage.getItem(LS)); } catch { /* depolama kapalı */ }
  bellek ||= {}; for (const t of TABLOLAR) bellek[t] ||= [];
  return bellek;
}
function yaz() { try { localStorage.setItem(LS, JSON.stringify(bellek)); } catch { /* yalnız bellekte */ } }

export async function oturum() { return DENEME ? { deneme: true } : (await sb.auth.getSession()).data.session; }
export async function giris(email, password) { hata(await sb.auth.signInWithPassword({ email, password })); }
export async function cikis() { if (!DENEME) await sb.auth.signOut(); }

export async function hepsiniOku() {
  if (DENEME) return structuredClone(yerel());
  const v = {};
  await Promise.all(TABLOLAR.map(async t => {
    v[t] = [];
    for (let i = 0; ; i += 1000) {   // sunucu sayfa başına en çok 1000 satır verir
      const p = hata(await sb.from(t).select('*').order('id').range(i, i + 999));
      v[t].push(...p);
      if (p.length < 1000) break;
    }
  }));
  return v;
}
export async function ekle(tablo, satirlar) {
  const dizi = [].concat(satirlar);
  if (!dizi.length) return [];
  if (DENEME) {
    const y = dizi.map(s => ({ id: crypto.randomUUID(), ...s }));
    yerel()[tablo].push(...y); yaz(); return y;
  }
  const out = [];
  for (let i = 0; i < dizi.length; i += 500) out.push(...hata(await sb.from(tablo).insert(dizi.slice(i, i + 500)).select()));
  return out;
}
export async function guncelle(tablo, id, alanlar) {
  if (DENEME) { Object.assign(yerel()[tablo].find(x => x.id === id), alanlar); yaz(); return; }
  hata(await sb.from(tablo).update(alanlar).eq('id', id));
}
export async function sil(tablo, id) {
  if (DENEME) {
    const v = yerel(); v[tablo] = v[tablo].filter(x => x.id !== id);
    if (tablo === 'hesaplar') for (const t of ['ekstreler', 'odemeler', 'islemler', 'kmh_hareketleri']) v[t] = v[t].filter(x => x.hesap_id !== id);
    yaz(); return;
  }
  hata(await sb.from(tablo).delete().eq('id', id));
}
// Yedekten geri yükleme: aynı kimlikli satır varsa dokunmaz, olmayanı ekler
export async function geriYukle(yedek) {
  const mevcut = await hepsiniOku(); let sayi = 0;
  for (const t of TABLOLAR) {
    const var_ = new Set(mevcut[t].map(x => x.id));
    const yeni = (yedek[t] || []).filter(x => !var_.has(x.id)).map(({ user_id, ...x }) => x);
    await ekle(t, yeni); sayi += yeni.length;
  }
  return sayi;
}
