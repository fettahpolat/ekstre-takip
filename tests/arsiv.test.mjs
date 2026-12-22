import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/arsiv-aktar.js';

/* Tüm veriler uydurmadır; gerçek arşivden hiçbir satır testte yer almaz. */

test('tarih ve tutar okuma', () => {
  assert.equal(A.tarihOku('14.03.2025'), '2025-03-14');
  assert.equal(A.tarihOku('5/1/25'), '2025-01-05');
  assert.equal(A.tarihOku('2025-03-14T00:00:00'), '2025-03-14');
  assert.equal(A.tarihOku(new Date(Date.UTC(2025, 2, 14))), '2025-03-14');
  assert.equal(A.tarihOku(45730), '2025-03-14');
  assert.equal(A.tarihOku('?'), null);
  assert.equal(A.tarihOku('31.02.2025'), null);
  assert.equal(A.tutarOku('12.500,00 TL'), 12500);
  assert.equal(A.tutarOku('12,500.50'), 12500.5);
  assert.equal(A.tutarOku('₺ 3.000'), 3000);
  assert.equal(A.tutarOku('1250,5'), 1250.5);
  assert.equal(A.tutarOku(99.999), 100);
  assert.equal(A.tutarOku('yok'), null);
  assert.equal(A.tutarOku({ formula: 'A1*2', result: 40 }), 40);
});

test('ay okuma ve aralıklar', () => {
  assert.equal(A.ayOku('Ekim 2025'), '2025-10');
  assert.equal(A.ayOku('2026 Şubat'), '2026-02');
  assert.equal(A.ayOku('Haziran-Temmuz', 2024), '2024-07');
  assert.equal(A.ayOku('Ağostus', 2025), '2025-08');
  assert.equal(A.ayOku('Mart'), null);
  assert.equal(A.ayOku('2025-11'), '2025-11');
  assert.equal(A.aySonu('2024-02'), '2024-02-29');
});

test('gizli numaralar temizlenir, gizli sütun okunmaz', () => {
  assert.equal(A.temizle('IBAN TR12 0006 1000 0000 1234 5678 90 gönderildi'), 'IBAN [gizli] gönderildi');
  assert.equal(A.temizle('TC 12345678901 ile'), 'TC [gizli] ile');
  assert.equal(A.temizle('kart 4111 1111 1111 1111'), 'kart [gizli]');
  assert.equal(A.temizle('fatura 2025 nolu'), 'fatura 2025 nolu');
  const [b] = A.dosyaAyristir('Deneme Asgari.xlsx', [{ ad: 'Ekim 2025 asgari', satirlar: [
    ['Sıra Nu.', 'BRANŞ', 'Ödeme Alan', 'Ödeme Yapan', 'Asgari Tutar', 'Ödeme Tarihi', 'Sigorta Gün Sayısı', 'Sigorta Tutarı', 'IBAN', 'Ödeme Durumu'],
    [1, 'Sıvacı', 'Ali Deneme', 'Germba Vakıf', 22104.67, '10.11.2025', 30, 9000, 'TR000000000000000000000001', 'Ödendi'],
  ] }]);
  assert.equal(b.tur, 'bordro');
  const r = A.blokKayitlari(b, { santiyeId: 's1' });
  assert.equal(r.kayitlar.length, 1);
  assert.doesNotMatch(JSON.stringify(r.kayitlar), /TR0000/);
  const s = r.kayitlar[0].satir;
  assert.deepEqual([s.ay, s.ad, s.asgari_tutar, s.sgk_gun, s.durum, s.odeme_tarihi, s.cari_id, s.odeyen], ['2025-10', 'Ali Deneme', 22104.67, 30, 'odendi', '2025-11-10', null, 'Germba']);
});

const ortakGider = [
  ['GERMBA İNŞ. DENEME ORTAK GİDER'],
  [],
  ['Sıra Nu.', 'Ödeme yapan', 'Ödeme Alan', 'Ödeme Kategorisi', 'Blok?', 'Tutar', 'Tarih', 'Fatura Türü', 'Ödeme Türü', 'Açıklama', null, 'Sıra No', 'Ay', 'Yömye Sayısı', 'Tutar', 'Toplam Alacak'],
  [1, 'Alim GEÇMEN', 'Opet', 'Yakıt', 'A', '1.500,00', '03.01.2025', 'Gayri RESMİ', 'Kredi Kartı', 'jeneratör', null, 1, 'Aralık 2024', 20, 1500, 30000],
  [2, 'Germba Ziraat', 'Koçtaş', 'Nalbur', null, 2400, '04.01.2025', 'Resmi', 'EFT', 'vida, TR12 0006 1000 0000 1234 5678 90', null, 2, 'Ocak', 10, 1500, 15000],
  [3, 'Germba', 'Opet', 'Yakıt', 'A', 1500, '03.01.2025', 'Gayri RESMİ', 'Kredi Kartı', 'jeneratör'],
  [4, 'Germba', 'Lokanta', 'Yemek', null, 800, '?', 'slip', 'nakit'],
  [5, 'Germba', 'Germba İnşaat', null, null, 5000, '05.01.2025'],
  [null, null, 'Toplam', null, null, 11200],
];

test('yan yana iki blok ayrılır ve türleri bulunur', () => {
  const bl = A.dosyaAyristir('Deneme Ortak Gider.xlsx', [{ ad: 'Deneme (2025)', satirlar: ortakGider }]);
  assert.equal(bl.length, 2);
  assert.deepEqual(bl.map(b => b.tur), ['gider', 'yevmiye']);
  assert.equal(bl[0].cariModu, 'satir');
  assert.equal(bl[1].cariModu, 'sabit');
});

test('ortak gider satırları: eşleme, uyarılar, toplam satırı ve tahsilat atlanır', () => {
  const [g] = A.dosyaAyristir('Deneme Ortak Gider.xlsx', [{ ad: 'Deneme (2025)', satirlar: ortakGider }]);
  const r = A.blokKayitlari(g, { santiyeId: 's1' });
  assert.equal(r.kayitlar.length, 3);
  const [a, b] = r.kayitlar.map(k => k.satir);
  assert.deepEqual([a.tarih, a.tur, a.tutar, a.kategori, a.odeyen, a.odeme_turu, a.fatura_turu, a.blok], ['2025-01-03', 'pesin', 1500, 'Yakıt', 'Alim GEÇMEN', 'kart', 'gayri_resmi', 'A']);
  assert.equal(r.kayitlar[0].cariAd, 'Opet');
  assert.equal(b.odeyen, 'Germba');
  assert.equal(b.odeme_turu, 'eft');
  assert.match(b.aciklama, /\[gizli\]/);
  assert.ok(r.uyarilar.some(u => /okunamadı/.test(u.mesaj)));
  assert.ok(r.uyarilar.some(u => /tahsilat/.test(u.mesaj)));
  // aynı içerik iki kez: anahtarlar farklı (#1, #2) değil; tarih/tutar/cari/açıklama aynı olan satır sayılır
  assert.notEqual(r.kayitlar[0].arsiv, r.kayitlar[2].arsiv);
  // tekrar aktarımda aynı anahtar üretilir
  const r2 = A.blokKayitlari(g, { santiyeId: 's1' });
  assert.deepEqual(r2.kayitlar.map(k => k.arsiv), r.kayitlar.map(k => k.arsiv));
});

test('yevmiye: ay ve yıl çıkarımı, Aralık → Ocak yıl artar', () => {
  const [, y] = A.dosyaAyristir('Deneme Ortak Gider.xlsx', [{ ad: 'Deneme (2025)', satirlar: ortakGider }]);
  const r = A.blokKayitlari(y, { santiyeId: 's1', cariAd: 'Kalıpçı Deneme' });
  assert.equal(r.kayitlar.length, 2);
  assert.deepEqual(r.kayitlar.map(k => [k.satir.tarih, k.satir.tur, k.satir.tutar, k.satir.kategori, k.cariAd]),
    [['2024-12-31', 'borc', 30000, 'Yevmiye', 'Kalıpçı Deneme'], ['2025-01-31', 'borc', 15000, 'Yevmiye', 'Kalıpçı Deneme']]);
});

test('bordro: ara başlıktaki ay kullanılır, ödenmeyen bekliyor kalır', () => {
  const [b] = A.dosyaAyristir('Deneme Asgari Ödeme.xlsx', [{ ad: '2025 asgariler', satirlar: [
    ['Giriş Tarihi', 'Çıkış Tarihi', 'Sıra Nu.', 'BRANŞ', 'Ödeme Alan', 'Ödeme Yapan', 'Asgari Tutar', 'Ödeme Tarihi', 'Sigota Gün Sayısı', 'Sigorta Tutarı', 'IBAN', 'Ödeme Durumu'],
    [null, null, 'GERMBA İNŞ. DENEME ŞUBAT 2025'],
    ['01.02.2025', null, 1, 'Kalıp', 'Veli Deneme', 'Alim bey', 20000, null, 28, 8000, null, 'Ödenmedi'],
    ['01.02.2025', '15.02.2025', 2, 'Kalıp', 'Can Deneme', 'Germba', 10000, '10.03.2025', 14, 4000, null, 'Ödendi'],
  ] }]);
  const r = A.blokKayitlari(b, { santiyeId: 's1' });
  assert.deepEqual(r.kayitlar.map(k => [k.satir.ay, k.satir.durum, k.satir.odeyen, k.satir.cikis]),
    [['2025-02', 'bekliyor', 'Alim GEÇMEN', null], ['2025-02', 'odendi', 'Germba', '2025-02-15']]);
});

test('vergi/SGK: ana tutar, gecikme, komisyon ve tür', () => {
  const [b] = A.dosyaAyristir('Deneme Sgk Vergi Ödemeleri.xlsx', [{ ad: 'sgk ödeme', satirlar: [
    ['Sıra Nu.', 'Ödeyen', 'yöntem', 'Ana tutar tutar', 'Geçikme Zammı', 'Komisyon', 'Toplam Tutar', 'tarih', 'Açıklama'],
    [1, 'Germba', 'EFT', 10000, 150, 10, 10160, '25.03.2025', '2025/02 prim'],
  ] }]);
  assert.equal(b.tur, 'vergi');
  const [k] = A.blokKayitlari(b, { santiyeId: 's1' }).kayitlar;
  assert.deepEqual([k.tablo, k.satir.tur, k.satir.ana_tutar, k.satir.gecikme, k.satir.komisyon, k.satir.vade, k.satir.odendi, k.satir.odeme_turu],
    ['vergi_odemeleri', 'sgk_prim', 10000, 150, 10, '2025-03-25', true, 'eft']);
});

test('aktarılmayan biçimler nedeniyle atlanır', () => {
  const tur = baslik => A.dosyaAyristir('x.xlsx', [{ ad: 's', satirlar: [baslik, [1, 2, 3, 4, 5, 6]] }])[0];
  assert.match(tur(['Sıra No', 'Tarih', 'Satıcının Adı', 'Kdv %20', 'Matrah %20', 'Toplam']).neden, /Masraf/);
  assert.match(tur(['HESAP KODU', 'HESAP ADI', 'BORÇ', 'ALACAK', 'BORÇ BAKİYESİ']).neden, /Mizan/);
  assert.match(tur(['Tarih', 'Valör Tarihi', 'Açıklama', 'İşlem Tutarı', 'Güncel Bakiye']).neden, /Banka/);
  assert.match(tur(['Sıra Nu.', 'İşlem Adı', 'Tutar', 'Tarih', 'Açıklama']).neden, /ödediği/);
});

test('cari dosyasında sabit cari, sayfa adı Sayfa1 ise dosya adı', () => {
  const [b] = A.dosyaAyristir('Usta Deneme cari.xlsx', [{ ad: 'Sayfa1', satirlar: [
    ['Sıra No', 'Gönderen', 'Alıcı', 'Tutar', 'Tarih', 'Açıklama'],
    [1, 'Alim GEÇMEN', 'Usta Deneme', 5000, '01.04.2025', 'avans'],
  ] }]);
  assert.equal(b.tur, 'odeme');
  assert.equal(b.cariModu, 'sabit');
  assert.equal(b.cariAd, 'Usta Deneme cari');
  const [k] = A.blokKayitlari(b, { santiyeId: 's1', cariAd: 'Usta Deneme' }).kayitlar;
  assert.deepEqual([k.cariAd, k.satir.tur, k.satir.odeyen], ['Usta Deneme', 'odeme', 'Alim GEÇMEN']);
});

test('tekrar işaretleme ve özet', () => {
  const [g] = A.dosyaAyristir('Deneme Ortak Gider.xlsx', [{ ad: 'Deneme (2025)', satirlar: ortakGider }]);
  const k = A.blokKayitlari(g, { santiyeId: 's1' }).kayitlar;
  const cariler = [{ id: 'c1', ad: 'Opet' }];
  A.tekrarIsaretle(k, { cari_hareketleri: [{ santiye_id: 's1', cari_id: 'c1', tarih: '2025-01-03', tutar: 1500, tur: 'pesin' }], cariler });
  assert.deepEqual(k.map(x => x.durum), ['tekrar', 'yeni', 'tekrar']);
  const o = A.ozet(k, cariler);
  assert.equal(o.cari_hareketleri.adet, 1);
  assert.equal(o.tekrar, 2);
  assert.deepEqual(o.yeniCariler, ['Koçtaş']);
  const k2 = A.blokKayitlari(g, { santiyeId: 's1' }).kayitlar;
  A.tekrarIsaretle(k2, { cari_hareketleri: [{ arsiv_anahtar: k2[1].arsiv }], cariler });
  assert.equal(k2[1].durum, 'aktarilmis');
});

test('şantiye tahmini dosya adından', () => {
  const s = [{ id: 'a', ad: 'Hatay Belen' }, { id: 'b', ad: 'Mustafa Kemal Paşa' }];
  assert.equal(A.santiyeTahmin('Belen Ortak Gider.xlsx', s), 'a');
  assert.equal(A.santiyeTahmin('gider.xlsx', s), null);
});

const maasSayfa = [
  ['Sıra Nu.', 'Yıl', 'Ay', 'Maaş', 'Açıklama'],
  [1, 2025, 'Kasım', '40.000,00', null],
  [2, 2025, 'Aralık', 40000, 'prim dahil'],
  [3, null, 'Ocak', 45000.55, null],
  [4, null, 'Şubat', null, null],
  [5, null, '?', 45000, null],
  [null, null, 'Toplam', 125000.55, null],
];

test('maaş tablosu: cari alacağı olarak ay ay aktarılır', () => {
  const [b] = A.dosyaAyristir('Bekçi Deneme cari.xlsx', [{ ad: 'maaş', satirlar: maasSayfa }]);
  assert.deepEqual([b.tur, b.cariModu, b.cariAd], ['maas', 'sabit', 'Bekçi Deneme cari']);
  const r = A.blokKayitlari(b, { santiyeId: 's1', cariAd: 'Bekçi Deneme' });
  assert.equal(r.kayitlar.length, 3);
  assert.deepEqual(r.kayitlar.map(k => [k.cariAd, k.satir.donem, k.satir.tarih, k.satir.tutar]),
    [['Bekçi Deneme', '2025-11', '2025-11-30', 40000], ['Bekçi Deneme', '2025-12', '2025-12-31', 40000], ['Bekçi Deneme', '2026-01', '2026-01-31', 45000.55]]);
  const s = r.kayitlar[1].satir;
  assert.deepEqual([r.kayitlar[1].tablo, s.santiye_id, s.tur, s.kategori, s.miktar, s.birim, s.birim_fiyat], ['cari_hareketleri', 's1', 'borc', 'Maaş', 1, 'ay', 40000]);
  assert.match(s.aciklama, /prim dahil/);
  assert.match(s.arsiv_anahtar, /^arsiv:[0-9a-f]{16}#1$/);
  assert.deepEqual(r.uyarilar.map(u => u.satirNo), [6]);
});

test('maaş: Ad Soyad sütunu varsa her satır kendi carisine; aylık ödeme tablosu maaş sayılmaz', () => {
  const [b] = A.dosyaAyristir('Deneme personel.xlsx', [{ ad: 'maaşlar 2025', satirlar: [
    ['Sıra No', 'Ad Soyad', 'Ay', 'Aylık Maaş'], [1, 'Ali Deneme', 'Mayıs', 30000], [2, 'Veli Deneme', 'Mayıs', 30000]] }]);
  assert.deepEqual([b.tur, b.cariModu], ['maas', 'satir']);
  assert.deepEqual(A.blokKayitlari(b, {}).kayitlar.map(k => [k.cariAd, k.satir.donem]), [['Ali Deneme', '2025-05'], ['Veli Deneme', '2025-05']]);
  const [o] = A.dosyaAyristir('Ali Deneme cari.xlsx', [{ ad: 'maaş', satirlar: [
    ['Sıra No', 'Ay', 'Ödeme Yapan', 'Ödeme Alan', 'Tutar', 'Tarih'], [1, 'Mayıs', 'Germba', 'Ali Deneme', 30000, '05.06.2025']] }]);
  assert.equal(o.tur, 'odeme');
});

test('harcama tablosu: kişiye iade edilecek harcama, Germba ödemesi ve eksi tutar aktarılmaz', () => {
  const [b] = A.dosyaAyristir('Usta Deneme cari.xlsx', [{ ad: 'harcama tablosu', satirlar: [
    ['Sıra Nu.', 'Ödeme yapan', 'Ödeme Alan', 'Tutar', 'Tarih', 'Ödeme tipi', 'Fatura Türü', 'Açıklama'],
    [1, 'Usta Deneme', 'Petrol Deneme', '1.250,50', '03.02.2026', 'kredi kartı', null, 'mazot'],
    [2, null, 'Market Deneme', 300, '04.02.2026', 'nakit', 'Resmi', null],
    [3, 'Germba Vakıf', 'Market Deneme', 500, '05.02.2026', 'EFT', null, null],
    [4, 'Usta Deneme', 'Market Deneme', -100, '05.02.2026', null, null, null],
    [5, 'Usta Deneme', 'Market Deneme', 100, '?', null, null, null],
    [null, null, 'Toplam', 1550.5],
  ] }]);
  assert.deepEqual([b.tur, b.cariModu, b.cariAd], ['harcama', 'sabit', 'Usta Deneme cari']);
  const r = A.blokKayitlari(b, { santiyeId: 's1', cariAd: 'Usta Deneme' });
  assert.equal(r.kayitlar.length, 2);
  const [a, c] = r.kayitlar.map(k => k.satir);
  assert.deepEqual([r.kayitlar[0].cariAd, a.tur, a.kategori, a.tutar, a.tarih, a.odeyen, a.alan, a.odeme_turu, a.fatura_turu, a.aciklama],
    ['Usta Deneme', 'borc', 'Harcama', 1250.5, '2026-02-03', 'Usta Deneme', 'Petrol Deneme', 'kart', 'slip', 'mazot']);
  assert.deepEqual([c.alan, c.fatura_turu, c.odeme_turu], ['Market Deneme', 'resmi', 'nakit']);
  assert.ok(c.aciklama);
  assert.deepEqual(r.uyarilar.map(u => u.satirNo), [4, 5, 6]);
  // "satır" seçilse bile dükkân cari yapılmaz
  assert.equal(A.blokKayitlari(b, { cariModu: 'satir', cariAd: 'Usta Deneme' }).kayitlar[0].cariAd, 'Usta Deneme');
});

test('harcama: tablonun üstündeki "Alacaklı" başlığı yalnız o bloğu etkiler; kategorili gider sayfası gider kalır', () => {
  const bl = A.dosyaAyristir('Usta Deneme cari.xlsx', [{ ad: 'EFT', satirlar: [
    ['ÖDEMELER', null, null, null, null, null, 'ALACAKLI'],
    ['Sıra No', 'Ödeme yapan', 'Ödeme Alan', 'Tutar', 'Tarih', null, 'Sıra No', 'Tutar', 'Tarih', 'Açıklama'],
    [1, 'Germba', 'Usta Deneme', 5000, '01.02.2026', null, 1, 750, '02.02.2026', 'yakıt'],
  ] }]);
  assert.deepEqual(bl.map(b => [b.tur, b.cariAd]), [['odeme', 'Usta Deneme cari'], ['harcama', 'Usta Deneme cari']]);
  assert.equal(A.blokKayitlari(bl[1], {}).kayitlar[0].satir.tutar, 750);
  const [g] = A.dosyaAyristir('Deneme.xlsx', [{ ad: 'şantiye harcama', satirlar: [
    ['Sıra No', 'Ödeme yapan', 'Ödeme Alan', 'Ödeme Kategorisi', 'Tutar', 'Tarih'], [1, 'Germba', 'Opet', 'Yakıt', 100, '01.02.2026']] }]);
  assert.equal(g.tur, 'gider');
});

test('cari adı: EFT, yömyeler gibi genel sayfa adları cari sayılmaz, kişi adı sayılır', () => {
  const ad = sayfa => A.dosyaAyristir('Usta Deneme.xlsx', [{ ad: sayfa, satirlar: [['Sıra No', 'Yıl', 'Ay', 'Yömye Sayısı', 'Tutar'], [1, 2026, 'Ocak', 10, 100]] }])[0].cariAd;
  for (const s of ['EFT', 'yömyeler', 'Yevmiye 2026', 'Asgari ödeme', 'Sayfa1']) assert.equal(ad(s), 'Usta Deneme', s);
  assert.equal(ad('Can Deneme'), 'Can Deneme');
  assert.equal(ad('Can Deneme yevmiye'), 'Can Deneme yevmiye');
});
