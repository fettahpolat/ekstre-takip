import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ekstreFarki,
  eksikKayitlar,
  tekrarSonucu,
  taninmayanAlanlar,
  maskele,
  ekstreLoglari,
  yeniLoglar,
} from '../js/ekstre-fark.js';

const N4 = '1'.repeat(4), UZUN = Array(4).fill(N4).join(' ');   // kart gibi görünen veri depoya düz yazılmaz

describe('ekstreFarki', () => {
  it('metin gelen paralar, kuruş hassasiyeti, okunmayan null ve 0/null eşleşmesini aynı sayar', () => {
    const mevcut = {
      kesim_tarihi: '2027-03-15',
      son_odeme_tarihi: '2027-03-25',
      donem_borcu: '10400.00',
      asgari_tutar: '2080.55',
      nakit_tutar: null,
      faizsiz_tutar: '500.00',
      gercek_faiz: null,
      gercek_kkdf: '12.34',
      gercek_bsmv: '0.00',
      gercek_ucret: null,
    };
    const ekstre = {
      kesim_tarihi: '2027-03-15',
      son_odeme_tarihi: null,
      donem_borcu: 10400,
      asgari_tutar: 2080.55,
      nakit_tutar: 0,
      faizsiz_tutar: undefined,
      gercek_faiz: 0,
      gercek_kkdf: 12.34,
      gercek_bsmv: 0,
      gercek_ucret: null,
    };

    const sonuc = ekstreFarki(ekstre, mevcut);
    assert.equal(sonuc.ayni, true);
    assert.deepEqual(sonuc.farklar, []);
  });

  it('tarih ve para farklarını doğru alan, tip ve değerlerle döner', () => {
    const mevcut = {
      kesim_tarihi: '2027-03-15',
      son_odeme_tarihi: '2027-03-25',
      donem_borcu: '10400.00',
      gercek_faiz: '100.00',
      gercek_ucret: null,
    };
    const ekstre = {
      kesim_tarihi: '2027-03-16',
      son_odeme_tarihi: '2027-03-25',
      donem_borcu: 10400.01,
      gercek_faiz: 0,
      gercek_ucret: 50,
    };

    const sonuc = ekstreFarki(ekstre, mevcut);
    assert.equal(sonuc.ayni, false);
    assert.deepEqual(sonuc.farklar, [
      { alan: 'kesim_tarihi', ad: 'Hesap kesim tarihi', tip: 'tarih', eski: '2027-03-15', yeni: '2027-03-16' },
      { alan: 'donem_borcu', ad: 'Dönem borcu', tip: 'para', eski: 10400, yeni: 10400.01 },
      { alan: 'gercek_faiz', ad: 'Faiz', tip: 'para', eski: 100, yeni: 0 },
      { alan: 'gercek_ucret', ad: 'Ücret', tip: 'para', eski: null, yeni: 50 },
    ]);
  });

  it('mevcut.ek.banka yoksa tek banka farkı döner', () => {
    const ekstre = {
      ek: {
        banka: {
          satirlar: [
            { islem_tarihi: '2027-03-01', aciklama: 'DENEME MARKET', tutar: 150, alacak: false },
            { islem_tarihi: '2027-03-02', aciklama: 'ORNEK YAKIT', tutar: 500, alacak: false },
          ],
        },
      },
    };
    const sonuc = ekstreFarki(ekstre, { ek: {} });
    assert.equal(sonuc.ayni, false);
    assert.deepEqual(sonuc.farklar, [
      { alan: 'banka', ad: 'Banka özeti', tip: 'metin', eski: 'yok', yeni: '2 satır' },
    ]);
  });

  it('banka satırlarını sıra bağımsız çoklu küme olarak karşılaştırır', () => {
    const a1 = { islem_tarihi: '2027-03-01', aciklama: 'ÖRNEK FİRMA', tutar: 120.5, alacak: false, taksit: { no: 1, adet: 3 } };
    const a2 = { islem_tarihi: '2027-03-01', aciklama: 'ornek firma', tutar: '120.50', alacak: false, taksit_no: 1, taksit_adet: 3 };
    const b = { islem_tarihi: '2027-03-05', aciklama: 'TEST MARKET', tutar: 80, alacak: false };

    const ayni = ekstreFarki(
      { ek: { banka: { satirlar: [b, a1, a1] } } },
      { ek: { banka: { satirlar: [a2, b, a2] } } },
    );
    assert.equal(ayni.ayni, true);

    const c = { islem_tarihi: '2027-03-06', aciklama: 'TEST İADE', tutar: 80, alacak: true };
    const farkli = ekstreFarki(
      { ek: { banka: { satirlar: [a1, c, c] } } },
      { ek: { banka: { satirlar: [a2, a2, b] } } },
    );
    assert.equal(farkli.ayni, false);
    assert.deepEqual(farkli.farklar, [
      {
        alan: 'satirlar',
        ad: 'Ekstre satırları',
        tip: 'metin',
        eski: '3 satır',
        yeni: '3 satır (2 yeni, 2 eksik)',
      },
    ]);
  });
});

describe('eksikKayitlar', () => {
  it('mükerrer olmayan işlem, ödeme ve iadeleri sayar', () => {
    const sonuc = eksikKayitlar({
      islemler: [{ mukerrer: false }, { mukerrer: true }, {}],
      odemeler: [{ mukerrer: true }],
      iadeler: [{ mukerrer: false }],
    });
    assert.deepEqual(sonuc, { islem: 2, odeme: 0, iade: 1, toplam: 3 });
  });

  it('eksik alanlarda sıfır döner', () => {
    assert.deepEqual(eksikKayitlar({}), { islem: 0, odeme: 0, iade: 0, toplam: 0 });
  });
});

describe('tekrarSonucu', () => {
  it('mevcutEkstre yoksa null döner', () => {
    assert.equal(tekrarSonucu({ ekstre: { kesim_tarihi: '2027-03-15' } }), null);
  });

  it('fark ve eksik yoksa tamam mesajı üretir', () => {
    const sonuc = tekrarSonucu({
      ekstre: { kesim_tarihi: '2027-03-15', donem_borcu: 1000 },
      mevcutEkstre: { kesim_tarihi: '2027-03-15', donem_borcu: '1000.00' },
      islemler: [{ mukerrer: true }],
      odemeler: [],
      iadeler: [],
      limitFarki: null,
    });
    assert.equal(sonuc.tamam, true);
    assert.equal(sonuc.metin, 'Ekstre zaten kayıtlı (2027-03): karşılaştırıldı, fark yok');
  });

  it('sıfır parçaları atlar ve limit farkını ekler', () => {
    const sonuc = tekrarSonucu({
      ekstre: { kesim_tarihi: '2027-03-15', donem_borcu: 1200, asgari_tutar: 300 },
      mevcutEkstre: { kesim_tarihi: '2027-03-15', donem_borcu: '1000.00', asgari_tutar: '200.00' },
      islemler: [{ mukerrer: false }, { mukerrer: false }],
      odemeler: [{ mukerrer: false }],
      iadeler: [],
      limitFarki: { eski: 50000, yeni: 60000 },
    });
    assert.equal(sonuc.tamam, false);
    assert.equal(
      sonuc.metin,
      'Ekstre zaten kayıtlı (2027-03): 2 alan farklı, 3 kayıt eksik, limit farklı',
    );

    const yalnizLimit = tekrarSonucu({
      ekstre: { kesim_tarihi: '2027-04-10', donem_borcu: 500 },
      mevcutEkstre: { kesim_tarihi: '2027-04-10', donem_borcu: '500.00' },
      islemler: [],
      odemeler: [],
      iadeler: [],
      limitFarki: { eski: 50000, yeni: 55000 },
    });
    assert.equal(yalnizLimit.tamam, false);
    assert.equal(yalnizLimit.metin, 'Ekstre zaten kayıtlı (2027-04): limit farklı');
  });
});

describe('taninmayanAlanlar', () => {
  it('işlem tablosu öncesindeki bilinmeyen başlık adlarını tekrarsız ve değersiz döner', () => {
    const metin = [
      'Hesap Kesim Tarihi: 15.03.2027',
      'Ödenmesi Gereken Asgari Tutar: 1.000,00 TL',
      'Akdi Faiz Oranı: %4,25',
      'Worldpuan Bakiyesi: 120,00',
      'Ad Soyad: DENEME KISI',
      'Adres: ORNEK MAH. TEST SOK. NO: 1',
      'E-Posta: test@ornek.invalid',
      'VKN: 0000000000',
      `IBAN: TR11 ${UZUN}`,
      'Müşteri No: 123456',
      'AB: kısa etiket',
      '2027 Kampanya: rakam içerir',
      'Mil Puan: 450',
      'MİL PUAN: 450',
      'Katkı Payı: 12,00 TL',
      'Kart Adedi: 2',
      'İşlem Tarihi  Açıklama  Tutar',
      'Tablo Sonrası Başlık: göz ardı edilmeli',
    ].join('\n');

    assert.deepEqual(taninmayanAlanlar(metin), ['Mil Puan', 'Katkı Payı', 'Kart Adedi']);
  });

  it('başlık olmadan tarih satırıyla başlayan işlem tablosunda durur', () => {
    const metin = [
      'Dönem İçi Puan: 25',
      '05.03.2027 ORNEK MARKET 150,00',
      'Alt Bilgi Başlığı: alınmamalı',
    ].join('\n');

    assert.deepEqual(taninmayanAlanlar(metin), ['Dönem İçi Puan']);
  });
});

describe('maskele', () => {
  it('kart, IBAN ve 4+ rakam/yıldız dizilerini maskeler; tutar ve tarih yıllarına dokunmaz', () => {
    assert.equal(maskele('Kart 1111 22** **** 3333 ile ödeme'), 'Kart #### ile ödeme');
    assert.equal(maskele(`IBAN TR11 ${UZUN}`), 'IBAN TR####');
    assert.equal(maskele('Ref ****9876 ve kod 123456'), 'Ref #### ve kod ####');
    assert.equal(maskele('15.03.2027 1.234,56 TL 1234,56 ve 10400.00'), '15.03.2027 1.234,56 TL 1234,56 ve 10400.00');
    assert.equal(maskele('1 Mart 2027 ve 29 Ağustos 2027 tarihli'), '1 Mart 2027 ve 29 Ağustos 2027 tarihli');
    assert.equal(maskele('Kod 123 ve 15.03.2027 ile 123 1.234,56'), 'Kod 123 ve 15.03.2027 ile 123 1.234,56');
    assert.equal(maskele('1234 1.234,56 ve 123 1 Mart 2027'), '#### 1.234,56 ve 123 1 Mart 2027');
  });
});

describe('ekstreLoglari ve yeniLoglar', () => {
  it('dolu gruplar için doğru öncelik, sınır ve maskeleme ile log üretir', () => {
    const satirlar = Array.from({ length: 12 }, (_, i) => `15.03.2027 SATIR ${i + 1} ${UZUN} 1.234,56`);
    const loglar = ekstreLoglari({
      banka: 'ORNEK BANKA',
      eksik: ['son_odeme_tarihi', 'asgari_tutar'],
      taninmayan: satirlar,
      yersiz: ['Mil Puan'],
    });

    assert.equal(loglar.length, 3);
    assert.deepEqual(loglar[0], {
      baslik: 'Ekstre okuma (ORNEK BANKA): bulunamayan alanlar',
      aciklama: 'son_odeme_tarihi, asgari_tutar',
      oncelik: 'yuksek',
    });
    assert.equal(loglar[1].baslik, 'Ekstre okuma (ORNEK BANKA): anlaşılamayan satırlar');
    assert.equal(loglar[1].oncelik, 'yuksek');
    const parcalar = loglar[1].aciklama.split(' | ');
    assert.equal(parcalar.length, 10);
    assert.equal(parcalar[0], '15.03.2027 SATIR #### 1.234,56');
    assert.deepEqual(loglar[2], {
      baslik: 'Ekstre okuma (ORNEK BANKA): sistemde yeri olmayan bilgiler',
      aciklama: 'Mil Puan',
      oncelik: 'orta',
    });
  });

  it('banka yoksa varsayılan metni kullanır ve boş grupları atlar', () => {
    const loglar = ekstreLoglari({ yersiz: ['Ek Puan'] });
    assert.deepEqual(loglar, [
      {
        baslik: 'Ekstre okuma (banka bilinmiyor): sistemde yeri olmayan bilgiler',
        aciklama: 'Ek Puan',
        oncelik: 'orta',
      },
    ]);
    assert.deepEqual(ekstreLoglari({}), []);
  });

  it('yeniLoglar yalnızca açık veya yapılıyor durumundaki eşleşmeleri çıkarır', () => {
    const loglar = [
      { baslik: 'B1', aciklama: 'A1', oncelik: 'yuksek' },
      { baslik: 'B2', aciklama: 'A2', oncelik: 'yuksek' },
      { baslik: 'B3', aciklama: 'A3', oncelik: 'orta' },
      { baslik: 'B4', aciklama: 'A4', oncelik: 'orta' },
    ];
    const istekler = [
      { durum: 'acik', baslik: 'B1', aciklama: 'A1' },
      { durum: 'yapiliyor', baslik: 'B2', aciklama: 'A2' },
      { durum: 'kapali', baslik: 'B3', aciklama: 'A3' },
      { durum: 'acik', baslik: 'B4', aciklama: 'FARKLI' },
    ];

    assert.deepEqual(yeniLoglar(loglar, istekler), [
      { baslik: 'B3', aciklama: 'A3', oncelik: 'orta' },
      { baslik: 'B4', aciklama: 'A4', oncelik: 'orta' },
    ]);
  });
});
