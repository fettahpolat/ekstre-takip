import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../js/ekstre.js';
import * as F from '../js/ekstre-fark.js';
import { oranListesi } from '../js/engine.js';

// UYDURMA ekstre (kişi, adres ve tutarlar gerçek değildir). Düzen, Yapı Kredi PDF'inden okunan satırlara benzer.
const METIN = `HESAP BİLGİLERİ
Hesap Kesim Tarihi : 1 Mart 2027
Son Ödeme Tarihi : 11 Mart 2027
Dönem Borcu : 10.400,00 TL
Ödenmesi Gereken Asgari Tutar/Oran : 2.080,00 TL / 20%  Sn. ÖRNEK KİŞİ
Otomatik Ödeme Talimatı Oranı : Yok  Örnek Mah. Deneme Sok. No:1
Önceki Dönem Hesap Özeti Borcu : 12.000,00 TL  İstanbul
Dönem İçi Harcamalar : 1.500,00 TL
Dönem İçi Ödemeler : +3.200,00 TL
Bir Sonraki Ay Hesap Kesim Tarihi : 1 Nisan 2027
Bir Sonraki Ay Son Ödeme Tarihi : 11 Nisan 2027
Müşteri Limiti : 50.000,00 TL
Kart Limiti : 50.000,00 TL
Nakit Çekim Limiti : 12.500,00 TL
Kart Numarası : 5555 12** **** 0042
Akdi Faiz Oranı %3,00 / %36,00 %4,00 / %48,00
Gecikme Faiz Oranı %3,30 / %39,60 %4,30 / %51,60
İşlem Tarihi İşlemler Tutar(TL) Kalan Tutar/Taksit Puan
ÖNCEKİ DÖNEM HESAP ÖZETİ BORCU 12.000,00
10 Şubat 2027 OTOMATIK TAHSILAT HESAPTAN ODEME +3.200,00
15 Şubat 2027 KART ÜYELIK ÜCRET İPTALI +100,00
01 Mart 2027 DÖNEM FAİZİ 90,00
01 Mart 2027 GECİKME FAİZİ 10,00
20 Ocak 2027 ÖRNEK MAĞAZA ISTANBUL TR 500,00
3.000,00 TL'lik işlemin 2 / 6 taksidi
05 Şubat 2027 DENEME MARKET ANKARA TR 1.100,00
TOPLAM 10.400,00 0
YAPI ve KREDİ BANKASI A.Ş.`;

test('ekstreMi: ekstreyi tanır, dekontu tanımaz', () => {
  assert.equal(K.ekstreMi(METIN), true);
  assert.equal(K.ekstreMi('Dekont\nGönderen: A B\nTutar: 1.000,00 TL\nTarih: 01.03.2027'), false);
});
test('ekstreAyikla: alanlar, satırlar ve toplam kontrolü', () => {
  const a = K.ekstreAyikla(METIN);
  assert.equal(a.banka, 'Yapı Kredi'); assert.equal(a.kart_son4, '0042'); assert.equal(a.donem, '2027-03');
  assert.equal(a.kesim_tarihi, '2027-03-01'); assert.equal(a.son_odeme_tarihi, '2027-03-11');
  assert.equal(a.sonraki_kesim, '2027-04-01');
  assert.equal(a.donem_borcu, 10400); assert.equal(a.asgari_tutar, 2080); assert.equal(a.asgari_oran, 20); assert.equal(a.onceki_borc, 12000);
  assert.equal(a.limit, 50000); assert.equal(a.nakit_limiti, 12500);
  assert.deepEqual(a.oranlar, { akdi: 3, nakit_akdi: 4, gecikme: 3.3, nakit_gecikme: 4.3 });
  assert.deepEqual(a.satirlar.map(s => s.tur), ['odeme', 'iade', 'faiz', 'faiz', 'harcama', 'harcama']);
  assert.deepEqual(a.satirlar[4].taksit, { toplam: 3000, no: 2, adet: 6 });
  assert.equal(a.satirlar[4].aciklama, 'ÖRNEK MAĞAZA ISTANBUL'); assert.equal(a.satirlar[5].aciklama, 'DENEME MARKET ANKARA');
  assert.equal(a.ozet.faiz, 100); assert.equal(a.ozet.odeme, 3200);
  assert.equal(a.tutuyor, true); assert.deepEqual(a.uyarilar, []); assert.deepEqual(a.eksik, []);
  assert.doesNotMatch(JSON.stringify(a), /ÖRNEK KİŞİ|Deneme Sok|5555/);   // ad, adres ve kart numarası sonuçta yok
});
test('ekstreAyikla: satırlar toplamı tutmazsa uyarır', () => {
  const a = K.ekstreAyikla(METIN.replace('05 Şubat 2027 DENEME MARKET ANKARA TR 1.100,00', '05 Şubat 2027 DENEME MARKET ANKARA TR 1.000,00'));
  assert.equal(a.tutuyor, false); assert.match(a.uyarilar.join(' '), /tutturmuyor/);
});
test('ekstreAyikla: boşluklu/ayrı satır düzeni ve eksik alanlar', () => {
  const a = K.ekstreAyikla('Hesap Kesim Tarihi : 01.03.2027\nSon Ödeme Tarihi : 11.03.2027\nDönem Borcu : 500,00 TL');
  assert.equal(a.kesim_tarihi, '2027-03-01'); assert.equal(a.donem_borcu, 500);
  assert.ok(a.eksik.includes('kart son 4 hane')); assert.ok(a.eksik.includes('işlem satırları'));
});
test('tarihOku / paraOku', () => {
  assert.equal(K.tarihOku('1 Aralık 2026'), '2026-12-01'); assert.equal(K.tarihOku('31.02.2027'), null); assert.equal(K.tarihOku('abc'), null);
  assert.equal(K.paraOku('+5.717,26'), 5717.26); assert.equal(K.paraOku('-10,00'), -10); assert.equal(K.paraOku('yok'), null);
});

const kart = { id: 'H1', tur: 'kart', banka: 'Yapı Kredi', ad: 'Kredi kartı', son4: '0042', segment: 'bireysel', limit_tutari: 40000, ayarlar: {}, kesim_gunu: 1 };
const ctx = (ek = {}) => ({ hesaplar: [kart], ekstreler: [], islemler: [], odemeler: [], para_hareketleri: [], oranlar: oranListesi([]), ...ek });
test('ekstreOneri: kart son haneyle eşleşir, kayıt alanları çıkar', () => {
  const o = K.ekstreOneri(K.ekstreAyikla(METIN), ctx());
  assert.equal(o.hesap.id, 'H1'); assert.equal(o.hazir, true);
  assert.equal(o.ekstre.donem, '2027-03'); assert.equal(o.ekstre.faizsiz_tutar, 100); assert.equal(o.ekstre.gercek_faiz, 100); assert.equal(o.ekstre.nakit_tutar, 0);
  assert.deepEqual(o.limitFarki, { kayitli: 40000, ekstrede: 50000 });
  assert.equal(o.islemler.length, 2);
  assert.equal(o.islemler[0].tarih, '2027-03-01'); assert.match(o.islemler[0].aciklama, /2\/6\. taksit \(toplam 3000,00 TL, işlem 20\.01\.2027\)/);
  assert.equal(o.islemler[1].tarih, '2027-02-05');
  assert.deepEqual(o.odemeler.map(x => [x.tarih, x.tutar, x.mukerrer]), [['2027-02-10', 3200, false]]);
  assert.equal(o.iadeler[0].tutar, -100);
});
test('ekstreOneri: mükerrerleri işaretler (ödeme para hareketinde de aranır), mevcut ekstre varsa hazır olmaz', () => {
  const o = K.ekstreOneri(K.ekstreAyikla(METIN), ctx({
    ekstreler: [{ hesap_id: 'H1', donem: '2027-03' }],
    islemler: [{ hesap_id: 'H1', tarih: '2027-02-05', alici: 'Deneme Market Ankara', tutar: 1100, sahip: 'germba' }],
    para_hareketleri: [{ id: 'P1', kime: 'kart', hesap_id: 'H1', tarih: '2027-02-10', tutar: 3200, kim: 'siz', nasil: 'havale' }] }));
  assert.equal(o.mevcutEkstre.donem, '2027-03'); assert.equal(o.hazir, false);
  assert.equal(o.islemler[1].mukerrer, true); assert.equal(o.islemler[0].mukerrer, false);
  assert.equal(o.odemeler[0].mukerrer, true);
  assert.equal(K.ekstreOneri(K.ekstreAyikla(METIN), ctx({ islemler: [{ hesap_id: 'H1', tarih: '2027-02-05', alici: 'X', tutar: 1, sahip: 'germba' }, { hesap_id: 'H1', tarih: '2026-01-01', alici: 'Deneme Market Ankara', tutar: 7, sahip: 'germba' }] })).islemler[1].sahip, 'germba');   // geçmişten öneri
});
test('ekstreOneri: kart yoksa ya da birden çoksa uyarır; elle seçim çalışır', () => {
  const a = K.ekstreAyikla(METIN);
  let o = K.ekstreOneri(a, ctx({ hesaplar: [] })); assert.equal(o.hesap, null); assert.equal(o.hazir, false); assert.match(o.uyarilar.join(' '), /kayıtlı kart yok/); assert.equal(o.yeniKart.son4, '0042'); assert.equal(o.yeniKart.kesim_gunu, 1); assert.equal(o.yeniKart.son_odeme_farki, 10);
  o = K.ekstreOneri(a, ctx({ hesaplar: [kart, { ...kart, id: 'H2', banka: 'Garanti' }, { ...kart, id: 'H3' }] })); assert.equal(o.hesap, null); assert.match(o.uyarilar.join(' '), /2 kart var/);
  assert.equal(K.ekstreOneri(a, ctx({ hesapId: 'H3', hesaplar: [kart, { ...kart, id: 'H3' }] })).hesap.id, 'H3');
  o = K.ekstreOneri(a, ctx({ hesaplar: [], hesapId: 'yeni' })); assert.equal(o.hazir, true); assert.deepEqual(o.uyarilar, []);
});

test('ortak limit grubundaki kartta ekstre limiti grubun limitiyle karşılaştırılır', () => {
  const a = K.ekstreAyikla(METIN);
  const grupKart = { ...kart, grup_id: 'G', limit_tutari: null };
  let o = K.ekstreOneri(a, ctx({ hesaplar: [grupKart], limit_gecmisi: [{ grup_id: 'G', baslangic: '2020-01-01', limit_tutari: a.limit }] }));
  assert.equal(o.limitFarki, null);                                   // grup limiti ekstreyle aynı
  o = K.ekstreOneri(a, ctx({ hesaplar: [grupKart], limit_gecmisi: [{ grup_id: 'G', baslangic: '2020-01-01', limit_tutari: 10000 }] }));
  assert.deepEqual(o.limitFarki, { kayitli: 10000, ekstrede: a.limit, grup_id: 'G', tarih: a.kesim_tarihi });
  assert.equal(K.ekstreOneri(a, ctx({ hesaplar: [grupKart] })).limitFarki, null);   // grup geçmişi verilmezse kartın boş limitiyle kıyaslanmaz
});

test('aynı ekstre yeniden okununca fark ve eksik çıkmaz; tekrar yazılacak bir şey kalmaz', () => {
  const a = K.ekstreAyikla(METIN), ilk = K.ekstreOneri(a, ctx({ hesaplar: [{ ...kart, limit_tutari: a.limit }] }));
  const yaz = l => l.map(x => ({ hesap_id: 'H1', tarih: x.tarih, alici: x.alici, tutar: String(x.tutar), aciklama: x.aciklama }));
  const kayitli = { hesaplar: [{ ...kart, limit_tutari: a.limit }], ekstreler: [{ id: 'E1', hesap_id: 'H1', ...JSON.parse(JSON.stringify(ilk.ekstre)), donem_borcu: '10400.00' }], islemler: [...yaz(ilk.islemler), ...yaz(ilk.iadeler)], odemeler: yaz(ilk.odemeler) };
  assert.deepEqual(F.taninmayanAlanlar(METIN), []);
  let s = F.tekrarSonucu(K.ekstreOneri(a, ctx(kayitli)));
  assert.equal(s.tamam, true); assert.equal(s.metin, 'Ekstre zaten kayıtlı (2027-03): karşılaştırıldı, fark yok');
  s = F.tekrarSonucu(K.ekstreOneri(a, ctx({ ...kayitli, odemeler: [], ekstreler: [{ ...kayitli.ekstreler[0], asgari_tutar: '1.00' }] })));
  assert.equal(s.metin, 'Ekstre zaten kayıtlı (2027-03): 1 alan farklı, 1 kayıt eksik');
  // Adı sonradan düzeltilmiş harcama yeni sanılmaz: uyarılır
  const o = K.ekstreOneri(a, ctx({ ...kayitli, islemler: kayitli.islemler.map(x => ({ ...x, alici: x.alici.replace('DENEME MARKET ANKARA', 'Market') })) }));
  assert.equal(o.islemler[1].benzer, true); assert.match(o.islemler[1].uyari, /Aynı gün ve tutarda "Market"/);
});
test('ekstreAyikla: anlaşılamayan satır maskelenerek loga gider', () => {
  const a = K.ekstreAyikla(METIN.replace('TOPLAM 10.400,00 0', 'BİLİNMEYEN SATIR 5555 1200 0000 0042\nTOPLAM 10.400,00 0'));
  assert.deepEqual(a.taninmayan, ['BİLİNMEYEN SATIR ####']); assert.doesNotMatch(JSON.stringify(a), /5555/);
  assert.deepEqual(F.ekstreLoglari(a).map(l => l.baslik), ['Ekstre okuma (Yapı Kredi): anlaşılamayan satırlar']);
});
