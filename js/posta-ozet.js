/* Gelen posta özeti (saf): postaları okuyup türüne ayırır (fatura, borç, tebligat, ihtar…). Hiçbir kayıt yazmaz; ekranı js/posta-ozet-ui.js çizer.
   Kaynak postanın 300 karakterlik önizlemesidir: tutar yazmıyorsa null döner, tahmin edilmez. */
import { kategoriBul } from './posta-analiz.js';

export const TURLER = { hukuki: 'İhtar ve dava', tebligat: 'Resmi tebligat', borc: 'Borç ve son ödeme', vergi: 'Vergi tahakkuku', kesilen: 'Size kesilen fatura', kestigim: 'Sizin kestiğiniz fatura', banka: 'Banka', diger: 'Diğer' };
const KOD = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
export const kodCoz = s => String(s ?? '').replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|(amp|quot|apos|lt|gt|nbsp));/gi, (_, on, alti, ad) => (ad ? KOD[ad.toLowerCase()] : String.fromCodePoint(Math.min(on ? Number(on) : parseInt(alti, 16), 0x10ffff))));
const sade = s => kodCoz(s).toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[c]);

const TUTAR = String.raw`(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s*(?:TL|₺)(?![a-zçğıöşü])`;
/* İlk tutar, kuruş; "Tutar:" etiketi varsa ondan sonraki */
export function tutarOku(metin) {
  const s = String(metin ?? ''), m = new RegExp(String.raw`tutar[ıi]?\s*:\s*${TUTAR}`, 'i').exec(s) || new RegExp(String.raw`(?<![\d.,])${TUTAR}`, 'i').exec(s);
  return m ? Number(m[1].replace(/\./g, '')) * 100 + Number((m[2] || '').padEnd(2, '0')) : null;
}
const gunYaz = (g, a, y) => { const s = `${y}-${a}-${g}`, d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s ? s : null; };
export const sonOdemeOku = metin => { const m = /son odeme tarihi\s*:?\s*(\d{2})[./](\d{2})[./](\d{4})/.exec(sade(metin)); return m ? gunYaz(m[1], m[2], m[3]) : null; };
export const tebligOku = metin => { const m = /(\d{2})[./](\d{2})[./](\d{4}) tarihinde teblig/.exec(sade(metin)); return m ? gunYaz(m[1], m[2], m[3]) : null; };

export function postaTuru(p, f) {
  if (f) return f.yon === 'giden' ? 'kestigim' : 'kesilen';
  const t = sade([p.gonderen_ad, p.konu, p.onizleme, ...(p.ekler || []).map(e => e.ad)].filter(Boolean).join(' ')), alan = String(p.gonderen_adres || '').toLowerCase().split('@')[1] || '';
  if (/\bihtar|\bdava(ci|li|si|lar|name|nin|ya)?\b|\bicra (takib|dair)|\bodeme emri/.test(t)) return 'hukuki';
  if (/\.gov\.tr$/.test(alan) && /\bteblig/.test(t)) return 'tebligat';
  if (/\btahakkuk/.test(t)) return 'vergi';
  if (/\bborcunuz|\bborc bilgilendirme|\bihlalli gecis/.test(t) || (sonOdemeOku(p.onizleme) && tutarOku(p.onizleme) != null)) return 'borc';
  if (/e-faturaniz var|faturaniz duzenlen/.test(t)) return 'kesilen';
  return (p.kategori || kategoriBul(p)) === 'banka' ? 'banka' : 'diger';
}

const trGunu = iso => { const d = new Date(iso); return iso && !isNaN(d) ? new Date(d.getTime() + 108e5).toISOString().slice(0, 10) : null; };   // Türkiye UTC+3
const disarida = p => p.gonderildi || p.taslak || p.cop || /(^|\.)(sent|trash)$/i.test(p.klasor || '');

/* Dönen satırlar tarihe göre yeniden eskiye. tekrar: aynı hatırlatmanın kaç kez geldiği; eski: aynı sözleşme için daha yeni ve farklı bir borç bildirimi gelmiş */
export function postaOzeti(postalar, faturalar, { bugun, gun = 60 } = {}) {
  const fatura = new Map((faturalar || []).filter(f => f.posta_id).map(f => [f.posta_id, f]));
  const ilk = new Date(Date.parse(bugun + 'T00:00:00Z') - gun * 864e5).toISOString().slice(0, 10), gruplar = new Map(), sozlesmeler = new Set(), liste = [];
  const sirali = (postalar || []).filter(p => !disarida(p)).map(p => ({ p, tarih: trGunu(p.tarih) })).filter(x => x.tarih && x.tarih >= ilk).sort((a, b) => Date.parse(b.p.tarih) - Date.parse(a.p.tarih));
  for (const { p, tarih } of sirali) {
    const f = fatura.get(p.id), tur = postaTuru(p, f), metin = kodCoz(p.onizleme), konu = kodCoz(p.konu);
    const tutar = f?.odenecek != null ? Math.round(Number(f.odenecek) * 100) : ['borc', 'vergi', 'kesilen'].includes(tur) ? tutarOku(metin) : null, son = f ? null : sonOdemeOku(metin);
    const s = { id: p.id, tarih, tur, kimden: kodCoz(f?.karsi_unvan || (tur === 'kesilen' && /e-Faturanız var - \S+ - (.+)/i.exec(konu)?.[1]) || p.gonderen_ad || p.gonderen_adres || '—'), konu, tutar, son_odeme: son, gecikti: !!son && son < bugun,
      teblig: tur === 'tebligat' ? tebligOku(metin) : null, karantina: /karantina/i.test(p.klasor || ''), fatura_no: f?.fatura_no || null, belgeler: (p.ekler || []).filter(e => e.belge_id && !e.satir_ici).map(e => ({ id: e.belge_id, ad: e.ad })), tekrar: 1, eski: false };
    const no = tur === 'borc' ? /(?<!\d)\d{6,}(?!\d)/.exec(metin)?.[0] : tur === 'tebligat' ? /BELGE NO\s*\[([^\]]+)\]/i.exec(konu)?.[1] : null;
    if (no) {
      const kim = `${tur}|${String(p.gonderen_adres).toLowerCase()}|${no}`, anahtar = `${kim}|${tur === 'borc' ? `${tutar}|${son}` : ''}`, once = gruplar.get(anahtar);
      if (once && (tur === 'tebligat' || tutar != null)) { once.tekrar++; continue; }
      if (tur === 'borc') { s.eski = sozlesmeler.has(kim); sozlesmeler.add(kim); }
      gruplar.set(anahtar, s);
    }
    liste.push(s);
  }
  return liste;
}

/* Türe göre adet ve bilinen tutar (kuruş); yerine yenisi gelmiş borç bildirimi tutara girmez */
export function ozetSayilari(liste) {
  const r = {};
  for (const s of liste) { const x = (r[s.tur] ||= { adet: 0, tutar: 0, tutarsiz: 0 }); x.adet++; if (s.eski) continue; if (s.tutar == null) x.tutarsiz++; else x.tutar += s.tutar; }
  return r;
}
