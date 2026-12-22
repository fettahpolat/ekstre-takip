/* Şantiye SGK dosyası hesapları (saf; ağ ve DOM yok): belge kontrol listesi, asgari işçilik tahmini, bildirge ve prim günleri, bordrodan çalışan listesi.
   Tahminler SGK'nın veya mali müşavirin hesabının yerine geçmez. Kurallar ve kaynakları: docs/SGK_ARASTIRMASI.md */
import { ayEkle, ayGunu, sonrakiIsGunu } from './engine.js';

const kurus = x => Math.round(Number(x || 0) * 100);
const topla = (l, alan) => l.reduce((t, x) => t + kurus(x[alan]), 0) / 100;
const temizAd = ad => String(ad || '').trim().replace(/\s+/g, ' ');
const kisiAnahtari = b => `${temizAd(b.ad).toLocaleLowerCase('tr')}|${b.cari_id || ''}`;

export const BELGE_TURLERI = { isyeri_bildirgesi: 'SGK işyeri bildirgesi', yapi_ruhsati: 'Yapı ruhsatı', insaat_sozlesmesi: 'Arsa sahibi / müteahhit sözleşmesi', sirket_evraki: 'Ticaret sicil gazetesi ve imza sirküleri',
  vekaletname: 'Vekaletname', alt_isveren: 'Taşeron (alt işveren) sözleşmesi', giris_cikis: 'İşe giriş / çıkış bildirgesi', tahakkuk: 'SGK tahakkuk fişi', hizmet_listesi: 'Hizmet listesi',
  odeme_dekontu: 'Prim ödeme dekontu', iliskisizlik: 'İlişiksizlik belgesi', diger: 'Diğer' };
const ZORUNLU = new Set(['isyeri_bildirgesi', 'yapi_ruhsati', 'insaat_sozlesmesi', 'sirket_evraki']);

export const belgeDurumu = belgeler => Object.entries(BELGE_TURLERI).filter(([k]) => k !== 'diger')
  .map(([kategori, ad]) => ({ kategori, ad, zorunlu: ZORUNLU.has(kategori), adet: belgeler.filter(b => b.kategori === kategori).length }));

/* Asgari işçilik tahmini: alan × birim maliyet × (oranın %25 eksiği). Bilgi eksikse rakam verilmez. */
export function iscilikHesabi({ alan_m2, birim_maliyet, iscilik_orani, bildirilen_kazanc }) {
  const alan = Number(alan_m2 || 0), birim = Number(birim_maliyet || 0), oran = Number(iscilik_orani || 0), bildirilen = kurus(bildirilen_kazanc);
  const uygulananOran = oran > 0 ? Math.round(oran * 7500) / 10000 : null;
  if (!(alan > 0 && birim > 0 && oran > 0)) return { uygulananOran, gereken: null, bildirilen: bildirilen / 100, fark: null, yuzde: null, durum: 'bilgi_eksik' };
  const gereken = Math.round(alan * birim * uygulananOran);   // TL × yüzde = kuruş
  return { uygulananOran, gereken: gereken / 100, bildirilen: bildirilen / 100, fark: Math.max(0, gereken - bildirilen) / 100,
    yuzde: Math.round(bildirilen / gereken * 1000) / 10, durum: bildirilen >= gereken ? 'yeterli' : 'eksik' };
}

/* Ayın bildirge (izleyen ayın 26'sı) ve prim ödeme (izleyen ayın sonu) günleri; iş günü değilse sonraki iş günü */
export function sgkTakvimi(ay, tatiller = []) {
  const s = ayEkle(ay, 1);
  return { beyan: sonrakiIsGunu(ayGunu(s, 26), tatiller), odeme: sonrakiIsGunu(ayGunu(s, 31), tatiller) };
}

/* Bordroda bildirilen kişiler, kişi (ad + taşeron) başına tek satır. Çıkıştan sonra yeniden girmiş veya bordroda görünen kişi çalışıyor sayılır. */
export function personelListesi(bordro, santiyeId) {
  const m = new Map();
  for (const b of bordro.filter(x => x.santiye_id === santiyeId).sort((a, c) => a.ay.localeCompare(c.ay))) {
    const a = kisiAnahtari(b);
    if (!m.has(a)) m.set(a, { ad: temizAd(b.ad), cariId: b.cari_id || null, brans: null, giris: null, cikis: null, ilkAy: b.ay, sonAy: b.ay, gun: 0, calisiyor: true });
    const k = m.get(a);
    if (b.brans) k.brans = b.brans;
    if (b.giris && (!k.giris || b.giris > k.giris)) k.giris = b.giris;
    if (b.cikis && (!k.cikis || b.cikis > k.cikis)) k.cikis = b.cikis;
    k.sonAy = b.ay; k.gun += Number(b.sgk_gun || 0);
  }
  for (const k of m.values()) {
    if (k.cikis && ((k.giris && k.giris > k.cikis) || k.sonAy > k.cikis.slice(0, 7))) k.cikis = null;
    k.calisiyor = k.cikis === null;
  }
  return [...m.values()].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
}

/* Şantiyenin ay ay SGK durumu (yeniden eskiye): bordro toplamları ve "Vergi ve SGK ödemeleri"ndeki prim kaydı */
export function aylikSgk(bordro, vergi, { santiyeId, bugun, tatiller = [] }) {
  const l = bordro.filter(b => b.santiye_id === santiyeId);
  return [...new Set(l.map(b => b.ay))].sort().reverse().map(ay => {
    const s = l.filter(b => b.ay === ay), p = vergi.filter(v => v.santiye_id === santiyeId && v.tur === 'sgk_prim' && v.donem === ay);
    const primDurum = !p.length ? 'kayit_yok' : p.every(v => v.odendi) ? 'odendi' : 'bekliyor', t = sgkTakvimi(ay, tatiller);
    return { ay, kisi: new Set(s.map(kisiAnahtari)).size, gun: s.reduce((g, b) => g + Number(b.sgk_gun || 0), 0), asgari: topla(s, 'asgari_tutar'),
      asgariBekleyen: topla(s.filter(b => b.durum !== 'odendi'), 'asgari_tutar'), prim: topla(s, 'sgk_tutar'), primDurum, beyan: t.beyan, odeme: t.odeme, gecikti: primDurum !== 'odendi' && t.odeme < bugun };
  });
}
