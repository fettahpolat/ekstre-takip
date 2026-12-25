/* Ay kapanışı (kontrol listesi, özet, kilit) ve cari mutabakat dökümü. Saf fonksiyonlar; kuruşla toplanır. */
import { ARTIRAN, AZALTAN, kumulatif } from './cari.js';

const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => k / 100;
const ayi = t => String(t || '').slice(0, 7);
const topla = (l, tur) => tl(l.filter(h => tur.has(h.tur)).reduce((t, h) => t + kurus(h.tutar), 0));
const kalan = l => tl(l.reduce((t, h) => t + (ARTIRAN.has(h.tur) ? kurus(h.tutar) : 0) - (AZALTAN.has(h.tur) ? kurus(h.tutar) : 0), 0));

/* yevmiye: santiye-hesap.js islenecekYevmiyeler() çıktısı. Döner: [{ anahtar, ad, sayi, tamam, onemli, sekme }] */
export function ayKontrol(v, { santiyeId, ay, yevmiye = [] }) {
  const l = t => (v[t] || []).filter(x => x.santiye_id === santiyeId), bordro = l('bordro').filter(b => b.ay === ay);
  const abone = new Set(l('abonelikler').map(a => a.id));
  const madde = (anahtar, ad, sayi, onemli, sekme) => ({ anahtar, ad, sayi, tamam: sayi === 0, onemli, sekme });
  const yev = yevmiye.filter(y => y.santiyeId === santiyeId && y.ay === ay);
  return [
    madde('bordro', 'Asgari ücretler ödendi', bordro.filter(b => b.durum !== 'odendi').length, true, 'bordro'),
    madde('yevmiye', 'Yevmiyeler cariye işlendi', yev.length, true, yev.some(y => y.personel) ? 'personel' : 'taseron'),
    madde('prim', 'SGK prim kaydı açıldı', bordro.length && !l('vergi_odemeleri').some(x => x.tur === 'sgk_prim' && x.donem === ay) ? 1 : 0, true, 'sgk'),
    madde('cek', 'Vadesi gelen çekler sonuçlandı', l('cekler').filter(c => c.durum === 'portfoy' && ayi(c.vade) === ay).length, true, 'cekler'),
    madde('fatura', 'Şantiyenin faturaları cariye işlendi', l('faturalar').filter(f => ['bildirim', 'dosya'].includes(f.durum) && ayi(f.tarih || f.bildirim_tarihi) === ay).length, true, 'santiyeFatura'),
    madde('sabit', 'Sabit ödemeler ödendi', (v.abonelik_odemeleri || []).filter(o => o.donem === ay && !o.odendi && abone.has(o.abonelik_id)).length, false, 'aylik'),
    madde('tesellum', 'Teslim alınan malzemenin faturası veya borcu var', l('tesellum').filter(t => ayi(t.tarih) === ay && !t.fatura_id && !t.cariye_yaz).length, false, 'tesellum'),
    madde('belgesiz', 'Ödemelerin fatura türü seçildi', l('cari_hareketleri').filter(h => ['odeme', 'pesin'].includes(h.tur) && ayi(h.tarih) === ay && !h.fatura_turu && !h.kaynak).length, false, 'cariler'),
  ];
}

export function ayOzeti(v, { santiyeId, ay }) {
  const l = (v.cari_hareketleri || []).filter(h => h.santiye_id === santiyeId && ayi(h.tarih) <= ay), bu = l.filter(h => ayi(h.tarih) === ay);
  return { is: topla(bu, new Set(['borc', 'pesin'])), odeme: topla(bu, new Set(['odeme', 'pesin'])), satis: topla(bu, new Set(['satis'])), tahsilat: topla(bu, new Set(['tahsilat'])), kalan: kalan(l), adet: bu.length };
}

export const kapaliMi = (kapanislar, santiyeId, tarih) => (kapanislar || []).some(k => k.santiye_id === santiyeId && k.ay === ayi(tarih));
/* Kapalı ayda yalnız hesabı değiştiren alanlar korunur; açıklama, fatura türü gibi alanlar düzeltilebilir (019 tetikleyicisiyle aynı kural) */
export const KORUNAN = ['santiye_id', 'cari_id', 'tarih', 'tur', 'tutar'];

/* Kaydı olan, bitmiş ama kapatılmamış aylar (eskiden yeniye) */
export function kapanmamisAylar(v, { santiyeId, bugun }) {
  const burada = x => x.santiye_id === santiyeId, kapali = new Set((v.ay_kapanislari || []).filter(burada).map(k => k.ay));
  const aylar = [...(v.cari_hareketleri || []).filter(burada).map(h => ayi(h.tarih)), ...(v.bordro || []).filter(burada).map(b => b.ay)];
  return [...new Set(aylar)].filter(a => /^\d{4}-\d{2}$/.test(a) && a < ayi(bugun) && !kapali.has(a)).sort();
}

/* Cariye gönderilecek döküm: başlangıçtan önceki devir, aradaki hareketler, son bakiye (artı: biz borçluyuz).
   Gerçek hesap esastır: gayri resmi ödeme de düşülür (yoksa imzalanan kâğıtta borç fazla görünür); adedi yalnız ekranda uyarı için döner. */
export function mutabakat(hareketler, { cariId, santiyeId = '', bas, bit }) {
  const l = hareketler.filter(h => h.cari_id === cariId && (!santiyeId || h.santiye_id === santiyeId) && h.tarih <= bit);
  const ara = kumulatif(l).filter(h => h.tarih >= bas);
  return { devir: kalan(l.filter(h => h.tarih < bas)), satirlar: ara, borc: topla(ara, ARTIRAN), odeme: topla(ara, AZALTAN), bakiye: kalan(l), gayriResmi: l.filter(h => h.fatura_turu === 'gayri_resmi').length };
}
