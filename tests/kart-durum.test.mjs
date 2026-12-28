import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bankaTani,
  hesapTuruTani,
  paraCoz,
  tarihCozEsnek,
  durumListesiMi,
  durumPdfOku,
  durumTabloCoz,
  durumAktarPlani,
  kartDurumTablosu,
  durumNakitKalemleri,
} from '../js/kart-durum.js';

// Tüm rakamlar, kart adları ve son 4 haneler uydurmadır (gerçek kayıt yoktur).
const ornekParca = (s, x, top, w = 40, h = 4, yuk = 420) => ({ s, x, y: yuk - top, w, h });

test('banka ve hesap türü tanıma ile sayı/tarih çözme', () => {
  assert.deepEqual(bankaTani('Vakıf'), { banka: 'VakıfBank', banka_turu: 'kamu' });
  assert.deepEqual(bankaTani('Halk'), { banka: 'Halkbank', banka_turu: 'kamu' });
  assert.deepEqual(bankaTani('TOM'), { banka: 'TOM Bank', banka_turu: 'katilim' });
  assert.deepEqual(bankaTani('Kuveyt Türk'), { banka: 'Kuveyt Türk', banka_turu: 'katilim' });
  assert.deepEqual(bankaTani('Garanti'), { banka: 'Garanti BBVA', banka_turu: 'ozel' });
  assert.deepEqual(hesapTuruTani('Ek Hesap'), { tur: 'kmh', ad: 'Ek Hesap', son4: null });
  assert.deepEqual(hesapTuruTani('9876'), { tur: 'kart', ad: 'Kart 9876', son4: '9876' }); // uydurma
  assert.deepEqual(hesapTuruTani('Bonus 4321'), { tur: 'kart', ad: 'Bonus', son4: '4321' }); // uydurma
  assert.equal(paraCoz('12.345,67 TRY'), 12345.67);
  assert.equal(paraCoz('=10000-2500,25'), 7499.75);
  assert.equal(tarihCozEsnek('1.1.2027'), '2027-01-01');
  assert.equal(tarihCozEsnek('31.02.2027'), null);
  assert.equal(durumListesiMi('Kredi Kartları Durum Listesi Toplam Limit Kalan Limit'), true);
  assert.equal(durumListesiMi('Banka Dekontu'), false);
});

test('koordinatlı PDF okuma: ölçekli sayfa, eksik asgari başlığı, birleşik hücre ve ek hesap ayrımı', () => {
  const s = 0.37; // Google E-Tablolar PDF ölçeğini taklit eder
  const h1Top = 30, b1r1 = 38, b1r2 = 46;
  const h2Top = 70, b2r1 = 78, b2r2 = 86, b2r3 = 94;
  const footTop = 112;
  const baslik1 = [
    ['Sıra No', 55], ['Banka', 130], ['Kart', 219], ['Toplam Limit', 292], ['Kalan Limit', 415],
    ['Ekstre Kesim', 527], ['Son Ödeme', 662], ['Ödenmeyen Asgari', 776], ['Vizyon', 1209], ['Güncelleme Tarihi', 1363],
  ].map(([t, x]) => ornekParca(t, x * s, h1Top, t.length * 4 * s, 4));
  // İkinci başlıkta "Ödenmeyen Asgari" bilerek yok; "Açıklama" var
  const baslik2 = [
    ['Sıra No', 55], ['Banka', 130], ['Kart', 219], ['Toplam Limit', 292], ['Kalan Limit', 415],
    ['Ekstre Kesim', 527], ['Son Ödeme', 662], ['Açıklama', 983], ['Vizyon', 1209], ['Güncelleme Tarihi', 1363],
  ].map(([t, x]) => ornekParca(t, x * s, h2Top, t.length * 4 * s, 4));

  const parcalar = [
    ornekParca('28.12.2026', 20 * s, 110, 40 * s, 4), // sol kenar yazdırma tarihi gürültüsü
    ...baslik1,
    ornekParca('1', 78 * s, (b1r1 + b1r2) / 2, 6 * s, 4),
    ornekParca('Deneme', 124 * s, (b1r1 + b1r2) / 2, 35 * s, 4),
    ornekParca('100.000,00 TRY', 296 * s, (b1r1 + b1r2) / 2, 55 * s, 4),
    ornekParca('40.000,00 TRY', 414 * s, (b1r1 + b1r2) / 2, 55 * s, 4),
    ornekParca('KartA', 197 * s, b1r1, 25 * s, 4),
    ornekParca('1.1.2027', 551 * s, b1r1, 35 * s, 4),
    ornekParca('11.1.2027', 677 * s, b1r1, 35 * s, 4),
    ornekParca('Kullanma. iptal edilecek', 1114 * s, b1r1, 90 * s, 4),
    ornekParca('28.12.2026', 1397 * s, b1r1, 40 * s, 4),
    ornekParca('9876', 197 * s, b1r2, 20 * s, 4), // uydurma
    ornekParca('20.12.2026', 544 * s, b1r2, 40 * s, 4),
    ornekParca('30.12.2026', 672 * s, b1r2, 40 * s, 4),
    ornekParca('12.345,67 TRY', 804 * s, b1r2, 50 * s, 4),
    ornekParca('asgari ödenmeli', 928 * s, b1r2, 60 * s, 4),
    ornekParca('Kullanma. iptal edilecek', 1114 * s, b1r2, 90 * s, 4),
    ornekParca('28.12.2026', 1397 * s, b1r2, 40 * s, 4),

    ...baslik2,
    ornekParca('2', 78 * s, b2r2, 6 * s, 4),
    ornekParca('Vakıf', 139 * s, b2r2, 25 * s, 4),
    // Ek Hesap satırı (kendi limiti ve tahmini faizi)
    ornekParca('Ek Hesap', 197 * s, b2r1, 36 * s, 4),
    ornekParca('200.000,00 TRY', 292 * s, b2r1, 55 * s, 4),
    ornekParca('0,00 TRY', 430 * s, b2r1, 35 * s, 4),
    ornekParca('31.12.2026', 544 * s, b2r1, 40 * s, 4),
    ornekParca('31.12.2026', 672 * s, b2r1, 40 * s, 4),
    ornekParca('10.000,33 TRY', 804 * s, b2r1, 50 * s, 4),
    ornekParca('Tahmini tutar', 928 * s, b2r1, 60 * s, 4),
    ornekParca('28.12.2026', 1397 * s, b2r1, 40 * s, 4),
    // Ortak limitli iki kart
    ornekParca('Klasik', 197 * s, b2r2, 25 * s, 4),
    ornekParca('80.000,00 TRY', 292 * s, (b2r2 + b2r3) / 2, 55 * s, 4),
    ornekParca('20.000,00 TRY', 414 * s, (b2r2 + b2r3) / 2, 55 * s, 4),
    ornekParca('15.12.2026', 544 * s, b2r2, 40 * s, 4),
    ornekParca('25.12.2026', 672 * s, b2r2, 40 * s, 4),
    ornekParca('Limit artır', 1114 * s, b2r2, 45 * s, 4),
    ornekParca('28.12.2026', 1397 * s, b2r2, 40 * s, 4),
    ornekParca('Platin', 197 * s, b2r3, 25 * s, 4),
    ornekParca('15.12.2026', 544 * s, b2r3, 40 * s, 4),
    ornekParca('25.12.2026', 672 * s, b2r3, 40 * s, 4),
    ornekParca('5.000,00 TRY', 804 * s, b2r3, 50 * s, 4),
    ornekParca('28.12.2026', 1397 * s, b2r3, 40 * s, 4),

    ornekParca('Toplam Asgari:', 654 * s, footTop, 60 * s, 4),
    ornekParca('27.346,00 TRY', 790 * s, footTop, 55 * s, 4),
  ];

  const ok = durumPdfOku([{ sayfa: 1, genislik: 595, yukseklik: 420, parcalar }]);
  assert.equal(ok.satirlar.length, 5);
  assert.equal(ok.tutuyor, true);
  assert.equal(ok.belgeToplamAsgari, 27346);
  assert.equal(ok.hesaplananToplamAsgari, 27346);

  const [a1, a2, kmh, v1, v2] = ok.satirlar;
  assert.equal(a1.ortak, true);
  assert.equal(a1.toplam_limit, 100000);
  assert.equal(a2.son4, '9876');
  assert.equal(a2.asgari, 12345.67);
  assert.equal(a2.aciklama, 'asgari ödenmeli');
  assert.equal(a2.vizyon, 'Kullanma. iptal edilecek');
  assert.equal(kmh.banka, 'VakıfBank');
  assert.equal(kmh.tur, 'kmh');
  assert.equal(kmh.ortak, false);
  assert.equal(kmh.toplam_limit, 200000);
  assert.equal(kmh.kalan_limit, 0);
  assert.equal(kmh.asgari, 10000.33);
  assert.equal(v1.ortak, true);
  assert.equal(v1.toplam_limit, 80000);
  assert.equal(v2.kalan_limit, 20000);
  assert.equal(v2.asgari, 5000);
});

test('Excel / TSV tablo okuma ve uyuşmayan Toplam Asgari uyarısı', () => {
  const ok = durumTabloCoz([
    ['Sıra No', 'Banka', 'Kart', 'Toplam Limit', 'Kalan Limit', 'Ekstre Kesim', 'Son Ödeme', 'Ödenmeyen Asgari', 'Açıklama', 'Vizyon', 'Güncelleme Tarihi'],
    ['1', 'Halk', 'Dijital', '150.000,00 TRY', '90.000,00 TRY', '18.12.2026', '28.12.2026', '10.000,00 TRY', 'asgari', 'Limit artır', '28.12.2026'],
    ['2', 'TOM', 'Siyah', '120.000,00 TRY', '60.000,00 TRY', '25.12.2026', '4.1.2027', '15.000,00 TRY', '', 'İptal', '28.12.2026'],
    ['', '', 'Hadi', '', '', '25.12.2026', '4.1.2027', '5.000,00 TRY', '', 'İptal', '28.12.2026'],
    ['', '', '', '', '', '', 'Toplam Asgari:', '31.000,00 TRY'],
  ]);
  assert.equal(ok.satirlar.length, 3);
  assert.equal(ok.satirlar[0].banka, 'Halkbank');
  assert.equal(ok.satirlar[1].banka, 'TOM Bank');
  assert.equal(ok.satirlar[1].ortak, true);
  assert.equal(ok.satirlar[2].toplam_limit, 120000);
  assert.equal(ok.satirlar[2].kalan_limit, 60000);
  assert.equal(ok.tutuyor, false);
  assert.equal(ok.hesaplananToplamAsgari, 30000);
  assert.ok(ok.uyarilar.length > 0);
});

test('idempotent aktarım planı: tekrar yüklemede mükerrer oluşturmaz, ek hesabı ayrı tutar', () => {
  const ok = durumTabloCoz([
    ['Sıra No', 'Banka', 'Kart', 'Toplam Limit', 'Kalan Limit', 'Ekstre Kesim', 'Son Ödeme', 'Ödenmeyen Asgari', 'Güncelleme Tarihi'],
    ['1', 'Vakıf', 'Ek Hesap', '200.000,00 TRY', '50.000,00 TRY', '31.12.2026', '31.12.2026', '10.000,00 TRY', '28.12.2026'],
    ['', '', 'Premium', '100.000,00 TRY', '25.000,00 TRY', '15.12.2026', '25.12.2026', '0,00 TRY', '28.12.2026'],
    ['', '', 'Tercih', '', '', '15.12.2026', '25.12.2026', '4.000,00 TRY', '28.12.2026'],
  ]);
  const ilk = durumAktarPlani(ok, { hesaplar: [], limit_gruplari: [] }, { varsayilanSegment: 'bireysel', bugun: '2026-12-28' });
  assert.equal(ilk.yeniSayisi, 3);
  assert.equal(ilk.grupSayisi, 1);
  assert.equal(ilk.kalemler[0].grupOlustur, false);
  assert.equal(ilk.kalemler[0].kmhAcilisTutar, 150000);
  assert.equal(ilk.kalemler[0].kmhAcilisSecili, false);
  assert.ok(ilk.kalemler.every(k => k.segment === 'bireysel'));

  const mevcut = {
    limit_gruplari: [{ id: 'g1', banka: 'VakıfBank', ad: 'VakıfBank ortak limit' }],
    hesaplar: [
      { id: 'h0', banka: 'VakıfBank', tur: 'kmh', segment: 'ticari', ad: 'Ek Hesap', grup_id: null },
      { id: 'h1', banka: 'VakıfBank', tur: 'kart', segment: 'bireysel', ad: 'Premium', grup_id: 'g1' },
      { id: 'h2', banka: 'VakıfBank', tur: 'kart', segment: 'bireysel', ad: 'Tercih', grup_id: 'g1' },
    ],
    kmh_hareketleri: [{ id: 'k1', hesap_id: 'h0' }],
  };
  const ikinci = durumAktarPlani(ok, mevcut, { varsayilanSegment: 'bireysel', bugun: '2026-12-28' });
  assert.equal(ikinci.yeniSayisi, 0);
  assert.equal(ikinci.guncellenenSayisi, 3);
  assert.equal(ikinci.grupSayisi, 0);
  assert.equal(ikinci.kalemler[0].segment, 'ticari'); // mevcut tercih korunur
  assert.equal(ikinci.kalemler[0].kmhAcilisTutar, 0);  // hareket varken yeniden açılmaz
});

test('kartDurumTablosu ve durumNakitKalemleri: ortak limit tek sayılır, ödeme düşülür, çift sayılmaz', () => {
  const veri = {
    limit_gruplari: [{ id: 'g1', banka: 'VakıfBank', ad: 'Ortak' }],
    limit_gecmisi: [{ id: 'lg1', grup_id: 'g1', baslangic: '2026-12-01', limit_tutari: 100000 }],
    hesaplar: [
      { id: 'kmh1', banka: 'VakıfBank', tur: 'kmh', segment: 'bireysel', ad: 'Ek Hesap', limit_tutari: 200000, ayarlar: { kalan_limit: 50000, durum_kesim: '2026-12-31', durum_son_odeme: '2026-12-31', durum_asgari: 12000, guncelleme_tarihi: '2026-12-28' } },
      { id: 'k1', banka: 'VakıfBank', tur: 'kart', segment: 'bireysel', ad: 'Kart 1', grup_id: 'g1', kesim_gunu: 20, son_odeme_farki: 10, ayarlar: { durum_kesim: '2026-12-20', durum_son_odeme: '2026-12-30', durum_asgari: 10000, guncelleme_tarihi: '2026-12-28' } },
      { id: 'k2', banka: 'VakıfBank', tur: 'kart', segment: 'bireysel', ad: 'Kart 2', grup_id: 'g1', kesim_gunu: 15, son_odeme_farki: 10, ayarlar: {} },
    ],
    ekstreler: [
      { id: 'e2', hesap_id: 'k2', donem: '2026-12', kesim_tarihi: '2026-12-15', son_odeme_tarihi: '2026-12-25', donem_borcu: 25000, asgari_tutar: 10000 },
    ],
    odemeler: [
      { id: 'o1', hesap_id: 'k1', tarih: '2026-12-29', tutar: 3000 }, // güncellemeden sonraki ödeme asgariden düşer
      { id: 'o2', hesap_id: 'k2', tarih: '2026-12-20', tutar: 4000 },
    ],
    para_hareketleri: [],
    ayarlar: [{ anahtar: 'kart_durum_gruplari', deger: { g1: { kalan_limit: 30000, guncelleme: '2026-12-28' } } }],
    tatiller: [],
  };
  const rapor = { kmh: [{ hesap_id: 'kmh1', sonuc: { anapara: 150000, faizBorcu: 0, acik: { toplam: 0 } } }] };
  const tablo = kartDurumTablosu(veri, rapor, '2026-12-28');

  // Ortak limit 100.000 tek kez + ek hesap 200.000 = 300.000
  assert.equal(tablo.ozet.toplamKartLimit, 100000);
  assert.equal(tablo.ozet.toplamKmhLimit, 200000);
  assert.equal(tablo.ozet.toplamLimit, 300000);
  // Kalan: 30.000 + 50.000 = 80.000; Kullanılan: 220.000
  assert.equal(tablo.ozet.kalanLimit, 80000);
  assert.equal(tablo.ozet.kullanilanLimit, 220000);
  // Asgari: ek hesap 12.000 + k1 (10.000 - 3.000 = 7.000) + k2 (10.000 - 4.000 = 6.000) = 25.000
  assert.equal(tablo.ozet.toplamAsgari, 25000);

  // Nakit akışında ekstresi olan k2 gelmez (E.takvim zaten sayar), yalnız k1 (7.000) ve ek hesap (12.000) gelir
  const nakit = durumNakitKalemleri(veri, rapor, '2026-12-28', 30);
  assert.equal(nakit.length, 2);
  assert.deepEqual(nakit.map(x => x.tutar).sort((a, b) => a - b), [7000, 12000]);
});
