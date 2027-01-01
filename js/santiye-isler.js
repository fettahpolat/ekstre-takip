/* Şantiye çalışma alanının saf hesapları: sekme düzeni, özet ve o şantiyede bekleyen işler. Ağ ve DOM yok. */
import { cekOzet, vergiOzet, gecikenTaksitler } from './finans-hesap.js';
import { turet } from './cari.js';
import { butceDurumu } from './butce.js';
import { kapanmamisAylar } from './ay-kapanis.js';
import { aylikSgk, belgeDurumu, iscilikHesabi } from './santiye-sgk.js';

// [grup, [[sayfa anahtarı, ad], ...]]: anahtarlar js/ui.js SAYFA ile aynıdır; şantiye içinde o şantiyeye kilitli açılır
export const SEKMELER = [
  ['Özet', [['ozet', 'Özet']]],
  ['Bütçe ve takip', [['butce', 'Bütçe ve kâr / zarar'], ['nakit', 'Nakit akışı'], ['ayKapanis', 'Ay kapanışı'], ['santiyeGunlugu', 'Şantiye günlüğü']]],
  ['Cariler', [['cariler', 'Cariler ve kayıtlar'], ['mutabakat', 'Mutabakat'], ['ortakGider', 'Ortak gider ve virman'], ['kumulatif', 'Proje kümülatifi'], ['resmi', 'Resmi ve gerçek hesap'], ['ortaklik', 'Ortaklık hesabı']]],
  ['SGK dosyası', [['sgk', 'SGK dosyası'], ['bordro', 'Asgari ücret bordrosu'], ['vergi', 'Prim ve vergi ödemeleri']]],
  ['Taşeron ve işçi', [['personel', 'Personel ve puantaj'], ['taseron', 'Hakediş ve yevmiye'], ['icmal', 'Hakediş icmali'], ['yevmiye', 'Aylık yevmiye'], ['puantaj', 'Saatli puantaj ve yemek']]],
  ['Çek ve daire', [['cekler', 'Çekler'], ['daireler', 'Daireler ve taksitler'], ['aylik', 'Sabit ödemeler']]],
  ['Belge ve malzeme', [['sozlesmeler', 'Sözleşmeler'], ['santiyeFatura', 'Faturalar'], ['tesellum', 'Malzeme tesellüm'], ['malzeme', 'Malzeme fiyatları'], ['yapiDenetim', 'Yapı denetim'], ['masraf', 'Masraf listesi'], ['arsivAktar', "Excel'den aktar"]]],
];
export const SEKME_ANAHTARLARI = new Set(SEKMELER.flatMap(([, l]) => l.map(([k]) => k)));
export const sekmeGrubu = sekme => SEKMELER.find(([, l]) => l.some(([k]) => k === (sekme === 'cari' ? 'cariler' : sekme))) || SEKMELER[0];

const gunFarki = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
const SIRA = { yuksek: 0, orta: 1, bilgi: 2 };

/* O şantiyede bekleyen işler, önemliden önemsize: [{ seviye, metin, sekme }]. Şirket geneli (şantiyesiz) kayıtlar girmez. */
export function santiyeIsleri(v, santiyeId, bugun) {
  const l = [], ekle = (seviye, metin, sekme) => l.push({ seviye, metin, sekme });
  const burada = x => x.santiye_id === santiyeId;
  const cek = cekOzet(v.cekler || [], { santiyeId, bugun });
  if (cek.gecmis.length) ekle('yuksek', `${cek.gecmis.length} çekin vadesi geçti`, 'cekler');
  if (cek.yaklasan.length) ekle('orta', `${cek.yaklasan.length} çekin vadesi 7 gün içinde`, 'cekler');
  const vergi = vergiOzet((v.vergi_odemeleri || []).filter(burada), { santiyeId, bugun });
  if (vergi.gecmis.length) ekle('yuksek', `${vergi.gecmis.length} prim / vergi ödemesinin son günü geçti`, 'vergi');
  if (vergi.yaklasan.length) ekle('orta', `${vergi.yaklasan.length} prim / vergi ödemesinin son günü 7 gün içinde`, 'vergi');
  const taksit = gecikenTaksitler((v.daireler || []).filter(burada), v.taksitler || [], bugun);
  if (taksit.length) ekle('orta', `${taksit.length} daire taksiti gecikti`, 'daireler');
  // Bordrosu olup prim kaydı açılmamış, ödeme günü geçmiş aylar (kaydı açılmış olanlar yukarıda sayıldı)
  const primsiz = aylikSgk(v.bordro || [], v.vergi_odemeleri || [], { santiyeId, bugun, tatiller: v.tatiller || [] }).filter(a => a.gecikti && a.primDurum === 'kayit_yok');
  if (primsiz.length) ekle('orta', `${primsiz.length} ayın SGK prim ödemesi kayıtlı değil`, 'sgk');

  if (!v.v19Yok && v.ay_kapanislari) {
    const hareketler = [...(v.cari_hareketleri || []), ...(v.v5Yok ? [] : turet(v))];
    const asilan = (v.butce_kalemleri || []).some(burada) ? butceDurumu({ butce: v.butce_kalemleri, hareketler, cariler: v.cariler, vergi: v.vergi_odemeleri, daireler: v.daireler }, santiyeId).gider.filter(x => x.durum === 'asildi') : [];
    if (asilan.length) ekle('yuksek', `Bütçesi aşılan kalem: ${asilan.map(x => x.kalem).join(', ')}`, 'butce');
    const ay = kapanmamisAylar({ ...v, cari_hareketleri: hareketler }, { santiyeId, bugun });
    if (ay.length) ekle('bilgi', `${ay.length} biten ay kapatılmadı`, 'ayKapanis');
  }
  if (!v.v18Yok) {
    const dosyalar = (v.sgk_dosyalari || []).filter(burada), belgeler = (v.santiye_belgeleri || []).filter(burada);
    if (!dosyalar.length) ekle('bilgi', 'SGK dosyası henüz açılmadı', 'sgk');
    for (const d of dosyalar.filter(x => x.durum !== 'iliskisiz')) {
      const eksik = belgeDurumu(belgeler.filter(b => !b.sgk_dosya_id || b.sgk_dosya_id === d.id)).filter(b => b.zorunlu && !b.adet);
      if (eksik.length) ekle('bilgi', `${d.ad}: ${eksik.length} temel belge eksik (${eksik.map(b => b.ad).join(', ')})`, 'sgk');
      if (d.durum === 'bitti') {
        ekle('orta', `${d.ad}: inşaat bitti, ilişiksizlik belgesi alınmadı`, 'sgk');
        if (iscilikHesabi(d).durum === 'eksik') ekle('yuksek', `${d.ad}: bildirilen işçilik tahmini asgari tutarın altında`, 'sgk');
      }
    }
    const gecerlilik = belgeler.filter(b => b.gecerlilik && gunFarki(b.gecerlilik, bugun) <= 15);
    const bitmis = gecerlilik.filter(b => b.gecerlilik < bugun).length;
    if (bitmis) ekle('orta', `${bitmis} belgenin geçerliliği doldu`, 'sgk');
    if (gecerlilik.length > bitmis) ekle('bilgi', `${gecerlilik.length - bitmis} belgenin geçerliliği 15 gün içinde doluyor`, 'sgk');
  }
  return l.sort((a, b) => SIRA[a.seviye] - SIRA[b.seviye]);
}
