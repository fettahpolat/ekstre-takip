/* Silinen kayıtların listesi (025). Saf: işlem günlüğündeki silme satırlarını, birlikte silinenleri tek satırda toplayarak verir. */
const ONCELIK = ['hesaplar', 'santiyeler', 'cariler', 'daireler', 'abonelikler', 'sgk_dosyalari', 'faturalar', 'cekler', 'isciler'];
const sira = t => (ONCELIK.indexOf(t) + 1) || 99;
export const TABLO_ADI = { hesaplar: 'Kart / hesap', santiyeler: 'Şantiye', cariler: 'Cari', cari_hareketleri: 'Cari hareketi', ekstreler: 'Kart ekstresi', odemeler: 'Kart ödemesi', islemler: 'Kart harcaması', kmh_hareketleri: 'Ek hesap hareketi',
  para_hareketleri: 'Para hareketi', faturalar: 'Fatura', isciler: 'İşçi', puantaj: 'Puantaj', yemek_kayitlari: 'Yemek', hakedisler: 'Hakediş', bordro: 'Asgari ücret', cekler: 'Çek', daireler: 'Daire', taksitler: 'Taksit',
  vergi_odemeleri: 'Vergi / SGK', tesellum: 'Malzeme tesellüm', yapi_denetim: 'Yapı denetim', ortaklik: 'Ortaklık payı', sozlesmeler: 'Sözleşme', abonelikler: 'Sabit ödeme', abonelik_odemeleri: 'Sabit ödeme taksiti',
  sgk_dosyalari: 'SGK dosyası', santiye_belgeleri: 'Şantiye belgesi', butce_kalemleri: 'Bütçe satırı', ay_kapanislari: 'Ay kapanışı', santiye_gunlugu: 'Şantiye günlüğü' };
/* Asıl kaydı silinince veritabanının kendi sildiği cari satırı (çek, hakediş...); asıl kayıt gelince kendiliğinden yeniden yazılır */
const otomatik = g => g.tablo === 'cari_hareketleri' && g.eski?.kaynak && !g.eski.kaynak.startsWith('yevmiye:');

/* gunluk: en yeni önce. mevcut(tablo, id): kayıt şu an var mı. Döner [{ id: günlük no, zaman, tablo, eski, ek: birlikte silinen sayısı }] */
export function silinenler(gunluk, mevcut) {
  const gruplar = new Map();
  for (const g of gunluk) if (g.islem === 'sil' && g.eski && TABLO_ADI[g.tablo] && !otomatik(g)) gruplar.set(g.zaman, [...(gruplar.get(g.zaman) || []), g]);
  return [...gruplar.values()].map(l => ({ l, ana: l.reduce((a, b) => (sira(b.tablo) < sira(a.tablo) ? b : a)) })).filter(({ ana }) => !mevcut(ana.tablo, ana.kayit_id))
    .map(({ l, ana }) => ({ id: ana.id, zaman: ana.zaman, tablo: ana.tablo, eski: ana.eski, ek: l.length - 1 }));
}

/* Satırın okunur özeti; ad fonksiyonları arayüzden gelir */
export function silinenOzet({ eski: r }, { cariAdi, santiyeAdi, tl, tr }) {
  const tarih = r.tarih || r.vade || r.kesim_tarihi || r.son_odeme, tutar = r.tutar ?? r.odenecek ?? r.bedel ?? r.asgari_tutar ?? r.ana_tutar ?? r.donem_borcu;
  return [tarih && tr(String(tarih).slice(0, 10)), !tarih && (r.donem || r.ay), r.fatura_no, r.ad || r.baslik || r.kalem || r.malzeme || r.alici || r.karsi_unvan || r.taraf, r.blok && `${r.blok} blok`, r.daire_no && `daire ${r.daire_no}`,
    r.cari_id && cariAdi(r.cari_id), r.santiye_id && santiyeAdi(r.santiye_id), tutar != null && `${tl(tutar)} TL`, r.aciklama].filter(Boolean).join(' · ');
}
