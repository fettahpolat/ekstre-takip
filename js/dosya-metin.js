/* Belge ve resim içinde arama (035): dosyadan okunan yazının saklanacak biçimi ve arama kelimeleri. Saf dosya. */
import { sadelestir } from './belge.js';

export const METIN_SINIR = 40000;
const luhn = s => { let t = 0; [...s].reverse().forEach((c, i) => { let n = +c; if (i % 2) { n *= 2; if (n > 9) n -= 9; } t += n; }); return t % 10 === 0; };

/* Banka kartı numarası saklanmaz, yalnız son dört hanesi kalır. Kart fotoğrafında dağınık okunan rakamlar da gizlenir. */
export function kartGizle(metin) {
  const m = String(metin ?? '').replace(/(?<!\d)(?:\d[ -]?){15}\d(?!\d)/g, x => { const s = x.replace(/\D/g, ''); return /^([3-6]|2[2-7]|9792)/.test(s) && luhn(s) ? '**** **** **** ' + s.slice(-4) : x; });
  return m.length < 700 && /\b(cvv2?|cvc2?|skt|valid thru|expires?|good thru|month\/year|son kullanma)\b/i.test(m) ? m.replace(/(?<![\d*] ?)(?<!\d)\d{3,4}(?!\d)/g, '***') : m;
}
/* Saklanan yazı: tek satır, kart numarasız, sınırlı uzunlukta */
export const metinHazirla = metin => kartGizle(String(metin ?? '').replace(/\u0000/g, '').replace(/\s+/g, ' ').trim()).slice(0, METIN_SINIR).replace(/[\uD800-\uDBFF]$/, '');

/* "12500", "12.500" ve "12.500,00" aynı tutarı bulsun diye yazılışları | ile yan yana verir */
function yazilislar(k) {
  const m = /^(\d{1,3}(?:[.,]\d{3})+|\d{4,})(?:[.,](\d{2}))?$/.exec(k); if (!m) return k;
  const tam = m[1].replace(/\D/g, ''), grup = a => tam.replace(/\B(?=(\d{3})+$)/g, a), s = new Set([k]);
  for (const [t, o] of [[tam, ','], [tam, '.'], [grup('.'), ','], [grup(','), '.']]) s.add(m[2] ? t + o + m[2] : t);
  return [...s].join('|');
}
export const aramaKelimeleri = kelime => sadelestir(kelime).replace(/\|/g, ' ').split(' ').filter(Boolean).map(yazilislar);

/* Klasördeki metinler.jsonl: her satır { ozet, metin } */
export function metinDosyasi(yazi) {
  const m = new Map();
  for (const s of String(yazi).split('\n')) { if (!s.trim()) continue; let x; try { x = JSON.parse(s); } catch { throw new Error('metinler.jsonl bozuk; dosyayı yeniden hazırlatın.'); } if (/^[0-9a-f]{64}$/.test(x?.ozet || '')) m.set(x.ozet, metinHazirla(x.metin)); }
  return [...m].map(([ozet, metin]) => ({ ozet, metin }));
}
export const resimMi = ek => String(ek?.tur || '').startsWith('image/');
/* Deneme modu: SQL'deki sohbet_icerik_ara ile aynı kural. metin: dosyanın yazısı veya null. Dönüş: bulunmadıysa null */
export function icerikEslesir(m, metin, kelimeler, yer) {
  const d = metin && (resimMi(m.ek) ? yer.resim : yer.belge) ? metin : '', da = [...d].map(c => sadelestir(c) || ' ').join(''), ma = yer.mesaj ? m.ara || '' : ''; let ilk = Infinity;
  for (const k of kelimeler) { let var_ = false; for (const a of k.split('|')) { const i = da.indexOf(a); if (i >= 0) ilk = Math.min(ilk, i); if (i >= 0 || ma.includes(a)) var_ = true; } if (!var_) return null; }
  return { parca: ilk === Infinity ? null : d.slice(Math.max(0, ilk - 60), Math.max(0, ilk - 60) + 180) };
}
