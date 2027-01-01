/* Cari hesap ekstresi: bir carinin bütün satırları tarih sırasıyla Borç | Alacak | Bakiye. Saf; tutarlar kuruşla toplanır.
   Muhasebedeki yönle: carinin BORÇ sütunu ona verdiğimiz, ALACAK sütunu hak ettiği (iş, mal, fatura) tutardır. Bakiye alacaklıysa (A) biz ona borçluyuz, borçluysa (B) fazla ödemişizdir.
   Asıl kayıt yine cari_hareketleri'dir; js/cari.js'teki ARTIRAN = alacak, AZALTAN = borç. */
import { ARTIRAN, AZALTAN } from './cari.js';
import { FATURA_TURLERI, GERMBA, IS_TURLERI, ODEME_TURLERI, devirMi, hucreCoz, kaynakAdi, kilit as defterKilidi, odemeSinifi } from './defter.js';

const kurus = v => Math.round(Number(v || 0) * 100), tl = k => k / 100;
export const SUTUNLAR = [
  { ad: 'tarih', etiket: 'Tarih', tip: 'tarih', zorunlu: true, dar: true },
  { ad: 'islem', etiket: 'İşlem', tip: 'metin', salt: 'İşlemin türü tutarı yazdığınız sütundan bulunur: Borç = ödeme, Alacak = yaptığı iş. Yevmiye, metraj ve asgari "Yevmiye, metraj, asgari" bölümünden girilir.' },
  { ad: 'aciklama', etiket: 'Açıklama', tip: 'metin', genis: true },
  { ad: 'borc', etiket: 'Borç (ödediğimiz)', tip: 'para' },
  { ad: 'alacak', etiket: 'Alacak (hak ettiği)', tip: 'para' },
  { ad: 'bakiye', etiket: 'Bakiye', tip: 'metin', sag: true, salt: 'Bakiye satırlardan hesaplanır.' },
  { ad: 'fatura_turu', etiket: 'Resmi / gayri', tip: 'secim', secenek: FATURA_TURLERI, bosYazi: 'Boş' },
  { ad: 'odeme_turu', etiket: 'Ödeme şekli', tip: 'secim', secenek: ODEME_TURLERI, bosYazi: 'Boş' },
  { ad: 'odeyen', etiket: 'Ödeyen', tip: 'metin' },
  { ad: 'alan', etiket: 'Parayı alan', tip: 'metin' },
];
export const SUZGECLER = { hepsi: 'Hepsi', resmi: 'Resmi giden', gayri_resmi: 'Gayri resmi giden', is: 'İş / mal', belirsiz: 'Resmi mi yazılmamış', eksik: 'Belgesi eksik' };

const sirala = (a, b) => (devirMi(b) ? 1 : 0) - (devirMi(a) ? 1 : 0) || String(a.tarih || '').localeCompare(String(b.tarih || '')) || String(a.olusturma || '').localeCompare(String(b.olusturma || '')) || String(a.id).localeCompare(String(b.id));
export const islemAdi = h => (devirMi(h) ? 'Devir' : String(h.kaynak || '').startsWith('bordro:') ? 'Asgari ücret' : String(h.kaynak || '').startsWith('hakedis:') ? 'Hakediş' : String(h.kaynak || '').startsWith('yevmiye:') ? 'Yevmiye (puantaj)'
  : h.tur === 'odeme' ? 'Ödeme' : h.tur === 'pesin' ? 'Peşin alım' : h.tur === 'satis' ? 'Satış faturası' : h.tur === 'tahsilat' ? 'Tahsilat' : h.fatura_id ? 'Fatura' : IS_TURLERI[h.kategori]?.replace(/ \(.*/, '') || h.kategori || 'İş / mal');
const miktarYazi = h => (h.miktar != null && h.birim_fiyat != null ? `${String(Number(h.miktar)).replace('.', ',')} ${h.birim || ''} × ${Number(h.birim_fiyat).toLocaleString('tr-TR')}` : '');

/* Döner: { satirlar: [{ h, borc, alacak, bakiye }] (kuruş), toplam } */
export function ekstre(hareketler, { cariId, santiyeId = '' }) {
  const l = hareketler.filter(h => h.cari_id === cariId && (!santiyeId || h.santiye_id === santiyeId)).sort(sirala); let b = 0;
  const t = { borc: 0, alacak: 0, sinif: { resmi: 0, gayri_resmi: 0, slip: 0, asgari: 0, belirsiz: 0, devir: 0 } };
  const satirlar = l.map(h => { const k = kurus(h.tutar), borc = AZALTAN.has(h.tur) ? k : 0, alacak = ARTIRAN.has(h.tur) ? k : 0; b += alacak - borc; t.borc += borc; t.alacak += alacak; if (borc) t.sinif[devirMi(h) ? 'devir' : odemeSinifi(h)] += borc; return { h, borc, alacak, bakiye: b }; });
  return { satirlar, toplam: { ...t, bakiye: b } };
}
export const bakiyeYazi = k => `${(Math.abs(k) / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${k > 0 ? ' A' : k < 0 ? ' B' : ''}`;
export const bakiyeDurumu = (k, ad = 'cari') => (k > 0 ? `Biz ${ad} tarafına borçluyuz` : k < 0 ? 'Yaptığı işten fazla ödenmiş' : 'Hesap kapalı');

export function hucre(s, ad) {
  const { h } = s;
  if (ad === 'borc' || ad === 'alacak') return s[ad] ? tl(s[ad]) : null;
  if (ad === 'bakiye') return bakiyeYazi(s.bakiye);
  if (ad === 'islem') return islemAdi(h);
  if (ad === 'aciklama') return [h.kalem && h.kalem !== 'Devir' ? h.kalem : null, miktarYazi(h), h.aciklama].filter(Boolean).join(' · ') || null;
  if (ad === 'odeyen') return AZALTAN.has(h.tur) && !devirMi(h) && h.tur !== 'satis' ? h.odeyen || GERMBA : null;
  if (ad === 'fatura_turu' && String(h.kaynak || '').startsWith('bordro:')) return 'resmi';
  return h[ad] ?? null;
}
export function suz(satirlar, suzgec, karsilik = new Map()) {
  const sinif = s => (s.borc && !devirMi(s.h) ? odemeSinifi(s.h) : null);
  return satirlar.filter(s => suzgec === 'hepsi' || !suzgec ? true : suzgec === 'resmi' ? ['resmi', 'asgari'].includes(sinif(s)) : suzgec === 'is' ? s.alacak > 0 : suzgec === 'eksik' ? ['yok', 'kismi'].includes(karsilik.get(s.h.id)?.durum) : sinif(s) === suzgec);
}
/* Satırın ya da hücrenin kilit nedeni. Faturadan gelen satırda yalnız açıklama ve ödeme bilgisi değişir. */
export function kilit(h, ad) {
  const k = defterKilidi(h); if (k) return k.replace('"Asgari ücret" sekmesinden', '"Yevmiye, metraj, asgari" bölümünden');
  if (h.fatura_id && ['tarih', 'borc', 'alacak'].includes(ad)) return 'Faturadan gelir; Faturalar sayfasından düzenleyin.';
  return null;
}
export const kaynak = h => kaynakAdi(h) || (h.fatura_id ? 'Faturadan' : null);

export function coz(ad, metin) { return hucreCoz(SUTUNLAR.find(s => s.ad === ad), metin); }
/* Duran satırda bir hücre değişince yazılacak alanlar. Tutar öbür sütuna yazılırsa satır ödeme ↔ iş olarak döner. */
export function degisiklik(h, ad, deger) {
  if (ad !== 'borc' && ad !== 'alacak') return { [ad]: ad === 'odeyen' ? deger || GERMBA : deger };
  const tersi = ad === 'borc' ? !AZALTAN.has(h.tur) : !ARTIRAN.has(h.tur);
  if (!(Number(deger) > 0)) { if (tersi) return {}; throw new Error('Tutar boş kalamaz. Satırı silmek için sağdaki Sil düğmesini kullanın.'); }
  if (tersi && h.fatura_id) throw new Error('Faturadan gelen satır ödemeye çevrilemez.');
  const carpim = h.miktar != null && h.birim_fiyat != null && Math.round(Number(h.miktar) * kurus(h.birim_fiyat)) !== kurus(deger);
  return { tutar: Number(deger), ...(tersi ? { tur: ad === 'borc' ? 'odeme' : 'borc', kategori: null } : {}), ...(carpim ? { birim_fiyat: null } : {}) };
}
/* Yeni satır. d: { tarih, aciklama, borc, alacak, fatura_turu, odeme_turu, odeyen, alan }. Döner { kayit, eksik } */
export function yeniSatir(d, { cari, santiyeId }) {
  const borc = Number(d.borc) > 0, alacak = Number(d.alacak) > 0;
  const eksik = [!santiyeId && 'Şantiye', !d.tarih && 'Tarih', !borc && !alacak && 'Borç veya Alacak tutarı'].filter(Boolean);
  const k = { santiye_id: santiyeId, cari_id: cari.id, tarih: d.tarih, tur: borc && alacak ? 'pesin' : borc ? 'odeme' : 'borc', tutar: Number(borc ? d.borc : d.alacak) || 0, aciklama: d.aciklama || null, fatura_turu: d.fatura_turu || null, odeme_turu: d.odeme_turu || null, odeyen: d.odeyen || GERMBA, alan: d.alan || null };
  if (borc && alacak && kurus(d.borc) !== kurus(d.alacak)) throw new Error('Aynı satırda borç ve alacak farklı olamaz. Aynı anda alınıp ödenen işte iki tutar eşittir; değilse iki satır yazın.');
  if (k.tur === 'borc' && ['taseron', 'personel'].includes(cari.tur)) k.kategori = 'Diğer iş';
  return { kayit: k, eksik };
}
/* Excel'den kopyalanan satırlar: başlık varsa adına, yoksa seçili sütundan başlayarak yerleşir. Döner [{ alan: metin }] */
const BASLIK = [[/tarih/i, 'tarih'], [/a[cç][ıi]klama/i, 'aciklama'], [/^bor[cç]|[oö]denen|[oö]deme tutar|^tutar/i, 'borc'], [/alacak|hakedi[sş]|i[sş] tutar/i, 'alacak'], [/resmi|fatura/i, 'fatura_turu'], [/[sş]ekl|bi[cç]im|[oö]deme t/i, 'odeme_turu'], [/[oö]deme yapan|[oö]deyen|g[oö]nderen/i, 'odeyen'], [/[oö]deme alan|paray[ıi] alan|al[ıi]c[ıi]/i, 'alan']];
export function yapistir(metin, ad) {
  const l = String(metin ?? '').replace(/\r/g, '').split('\n').map(x => x.split('\t')); while (l.length && l.at(-1).every(c => !c.trim())) l.pop();
  if (!l.length) return [];
  const bas = l[0].map(h => BASLIK.find(([r]) => r.test(h.trim()))?.[1]), basli = bas.filter(Boolean).length >= 2 && l[0].every(c => !/^\s*-?[\d.,]+\s*$/.test(c)), yaz = SUTUNLAR.filter(s => !s.salt).map(s => s.ad), salt = new Set(SUTUNLAR.filter(s => s.salt).map(s => s.ad));
  const yerlestir = (r, sut) => r.map(x => Object.fromEntries(x.map((m, j) => [sut[j], m.trim()]).filter(([k, m]) => k && m && !salt.has(k))));
  if (basli) return yerlestir(l.slice(1), bas);
  // Kopyalanan satırda İşlem ve Bakiye sütunu olabilir de olmayabilir de: hangisinde daha az hücre okunamıyorsa o dizilim alınır
  const dizi = [yaz, SUTUNLAR.map(s => s.ad)].map(sut => yerlestir(l, sut.slice(Math.max(0, sut.indexOf(ad))))), hata = d => d.reduce((t, x) => t + Object.entries(x).filter(([k, m]) => coz(k, m).hata).length, 0);
  return hata(dizi[1]) < hata(dizi[0]) ? dizi[1] : dizi[0];
}
