// Dosya yardımcıları: özet (SHA-256), güvenli ad ve arşiv yolu, tür denetimi.
export const ENCOK = 15 * 1024 * 1024;   // Supabase kovasındaki sınırla aynı
const TURLER = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', txt: 'text/plain', xml: 'application/xml', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
export const uzanti = ad => (/\.([A-Za-z0-9]{1,5})$/.exec(ad) || [])[1]?.toLowerCase() || '';
export const turBul = (ad, mime = '') => (TURLER[uzanti(ad)] && (mime === '' || mime === 'application/octet-stream' || mime === TURLER[uzanti(ad)] || mime.split('/')[0] === TURLER[uzanti(ad)].split('/')[0]) ? TURLER[uzanti(ad)] : null);

export async function ozet(veri) {
  const b = await crypto.subtle.digest('SHA-256', veri instanceof ArrayBuffer || ArrayBuffer.isView(veri) ? veri : new TextEncoder().encode(String(veri)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
// Depolama anahtarında Türkçe harf ve boşluk sorun çıkarabilir; özgün ad ayrıca tabloda durur.
const CEVIR = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U' };
export const guvenliAd = ad => ad.replace(/[çğıöşüÇĞİÖŞÜ]/g, c => CEVIR[c]).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^\.+/, '').slice(-60) || 'dosya';
export const arsivYolu = (kullanici, tarih, ozetHex, ad) => `${kullanici}/${tarih.slice(0, 4)}/${tarih.slice(5, 7)}/${ozetHex.slice(0, 10)}-${guvenliAd(ad)}`;

/* Arama ve ad karşılaştırması için: küçük harf, Türkçe harfler aksansız (OCR aksanları sık kaçırır) */
const AKSAN = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
export const sadelestir = s => String(s ?? '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, c => AKSAN[c]).replace(/\s+/g, ' ').trim();
