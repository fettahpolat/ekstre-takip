import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/dekont.js';

const DUZ = `İŞLEM DEKONTU
İşlem Tarihi  03.11.2026
İşlem Saati  14:32:10
Gönderen Ad Soyad  Alim Yılmaz
Alıcı Ad Soyad  Demir Çelik Ltd. Şti.
Alıcı IBAN  TR12 0001 5001 5800 7312 3456 78
İşlem Tutarı  20.000,00 TL
Açıklama  Kart borcu ödemesi
Sorgu Numarası  2026110312345678`;

test('alan çıkarma: etiket ve değer aynı satırda', () => {
  const o = D.dekontAyikla(DUZ);
  assert.deepEqual([o.tutar, o.tarih, o.saat, o.gonderen, o.alici, o.referans_no, o.aciklama], [20000, '2026-11-03', '14:32', 'Alim Yılmaz', 'Demir Çelik Ltd. Şti.', '2026110312345678', 'Kart borcu ödemesi']);
  assert.deepEqual(o.ibanlar, [{ son4: '5678', tam: true, taraf: 'alici' }]);
  assert.equal(o.kartBorcuIpucu, true); assert.deepEqual(o.uyarilar, []);
});

test('alan çıkarma: etiket bir satırda, değer sonraki satırda', () => {
  const o = D.dekontAyikla(`FAST Dekontu\nİşlem Tutarı\n1.250,50 TL\nİşlem Tarihi\n2026-11-04 09:05\nGönderen Ünvan\nGermba İnşaat A.Ş.\nAlıcı Ünvan\nABC Yapı Market\nSorgu No\nF2026110400099`);
  assert.deepEqual([o.tutar, o.tarih, o.saat, o.gonderen, o.alici, o.referans_no, o.nasil], [1250.5, '2026-11-04', '09:05', 'Germba İnşaat A.Ş.', 'ABC Yapı Market', 'F2026110400099', 'fast']);
});

test('alan çıkarma: GÖNDEREN / ALICI başlıkları altında bölümlü dekont', () => {
  const o = D.dekontAyikla(`HAVALE DEKONTU\nGÖNDEREN\nAd Soyad: Alim Yılmaz\nIBAN: TR33 0006 4000 0011 2345 6789 01\nALICI\nAd Soyad: Fettah Test\nIBAN: TR44 0001 0009 9999 8888 7777 66\nTutar: 5.000,00 TL\nTarih: 03/11/2026\nİşlem No: 778899001`);
  assert.deepEqual([o.gonderen, o.alici, o.tutar, o.tarih, o.nasil], ['Alim Yılmaz', 'Fettah Test', 5000, '2026-11-03', 'havale']);
  assert.deepEqual(o.ibanlar.map(i => [i.taraf, i.son4]), [['gonderen', '8901'], ['alici', '7766']]);
});

test('komisyon ve masraf satırı tutar sayılmaz; "Gönderen IBAN" ad sanılmaz', () => {
  const o = D.dekontAyikla(`Gönderen IBAN  TR33 0006 4000 0011 2345 6789 01\nGönderen  Alim Yılmaz\nKomisyon  15,00 TL\nİşlem Tutarı  900,00 TL\nTarih  03.11.2026`);
  assert.equal(o.tutar, 900); assert.equal(o.gonderen, 'Alim Yılmaz');
});

test('tarih: Türkçe ay adı; geçersiz tarih (31.02) okunmaz', () => {
  assert.equal(D.dekontAyikla('İşlem Tarihi: 3 Kasım 2026\nTutar 10,00 TL').tarih, '2026-11-03');
  assert.equal(D.dekontAyikla('İşlem Tarihi: 31.02.2026\nTutar 10,00 TL').tarih, null);
});

test('etiketsiz tek tutar uyarıyla alınır; birden çok tutar tahmin edilmez', () => {
  const a = D.dekontAyikla('Ödeme 750,00 TL yapıldı 03.11.2026');
  assert.equal(a.tutar, 750); assert.ok(a.uyarilar.some(u => /etiketsiz/.test(u)));
  const b = D.dekontAyikla('1.000,00 TL ve 2.000,00 TL');
  assert.equal(b.tutar, null); assert.ok(b.uyarilar.some(u => /Birden çok tutar/.test(u)));
});

test('OCR: eksik rakamlı IBAN güvenilmez (son 4 verilmez), OCR uyarısı eklenir, harfler aksansız da okunur', () => {
  const o = D.dekontAyikla(`ISLEM DEKONTU\nIslem Tarihi 03.11.2026\nGonderen Ad Soyad Alim Yilmaz\nAlici IBAN TR12 0001 5001 5800 7312 3456 7\nIslem Tutari 20.000,00 TL`, 'ocr');
  assert.equal(o.gonderen, 'Alim Yilmaz'); assert.equal(o.tutar, 20000);
  assert.deepEqual(o.ibanlar, [{ son4: null, tam: false, taraf: 'alici' }]);
  assert.ok(o.uyarilar.some(u => /OCR/.test(u)));
});

test('maskeli kart numarasının son 4 hanesi okunur', () => {
  assert.deepEqual(D.dekontAyikla('Kart No: 5412 **** **** 1234\nTutar 10,00 TL').kartSon4, ['1234']);
});

const hesaplar = [{ id: 'k1', tur: 'kart', banka: 'VakıfBank', ad: 'Ticari', son4: '5678' }, { id: 'k2', tur: 'kart', banka: 'Garanti', ad: 'Bonus', son4: '9999' }, { id: 'kmh', tur: 'kmh', banka: 'V', ad: 'K', son4: '5678' }];
const adlar = { siz: 'Fettah Test', sahip: 'Alim Yılmaz', germba: 'Germba İnşaat' };

test('öneri: alıcı IBAN son 4 kartla eşleşirse kart borcu; gönderen sahip', () => {
  const r = D.oneriUret(D.dekontAyikla(DUZ), { adlar, hesaplar, hareketler: [] });
  assert.deepEqual([r.oneri.kim, r.oneri.kime, r.oneri.hesap_id, r.oneri.ne_icin, r.oneri.nasil], ['sahip', 'kart', 'k1', 'kart_borcu', null]);
  assert.deepEqual(r.eksik, ['nasil']);            // dekontta havale/EFT/FAST yazmıyor: kullanıcıya bırakılır
  assert.equal(r.hazir, false);
});
test('öneri: ek hesabın (kmh) son 4 hanesi kart sayılmaz', () => {
  const r = D.oneriUret(D.dekontAyikla(DUZ.replace('Kart borcu ödemesi', 'Ödeme')), { adlar, hesaplar: [hesaplar[2]], hareketler: [] });
  assert.notEqual(r.oneri.kime, 'kart');
});
test('öneri: tamamı bulunan PDF toplu onayda hazır sayılır', () => {
  const r = D.oneriUret(D.dekontAyikla('FAST\n' + DUZ), { adlar, hesaplar, hareketler: [] });
  assert.deepEqual(r.eksik, []); assert.equal(r.hazir, true);
});
test('öneri: OCR hiçbir zaman hazır sayılmaz (kullanıcı gözle kontrol eder)', () => {
  const r = D.oneriUret(D.dekontAyikla('FAST\n' + DUZ, 'ocr'), { adlar, hesaplar, hareketler: [] });
  assert.equal(r.hazir, false); assert.ok(r.uyarilar.some(u => /OCR/.test(u)));
});
test('öneri: sahip size para gönderdi → kime siz; taraf gönderen', () => {
  const o = D.dekontAyikla('EFT\nGönderen Ad Soyad  Alim Yılmaz\nAlıcı Ad Soyad  Fettah Test\nİşlem Tutarı 300,00 TL\nİşlem Tarihi 03.11.2026\nAçıklama  harçlık');
  const r = D.oneriUret(o, { adlar, hesaplar, hareketler: [] });
  assert.deepEqual([r.oneri.kim, r.oneri.kime, r.oneri.taraf, r.oneri.nasil], ['sahip', 'siz', 'Alim Yılmaz', 'eft']);
  assert.deepEqual(r.eksik, ['ne_icin']);          // harcama karşılığı mı, borç mu: siz seçersiniz
});
test('öneri: ad benzerliği tüm parçaları ister; aksan ve sıra önemsiz', () => {
  assert.ok(D.adEslesir('ALİM YILMAZ', 'Alim Yılmaz')); assert.ok(D.adEslesir('YILMAZ ALIM', 'alim yilmaz'));
  assert.ok(!D.adEslesir('Alim Kaya', 'Alim Yılmaz')); assert.ok(!D.adEslesir('Alim', 'Alim')); // tek parça eşleşme yeterli güven vermez
  assert.ok(D.adEslesir('Ayşe Demir', 'Fettah Test, Ayşe Demir'));
});
test('öneri: geçmişte onaylanan taraf aynı şekilde önerilir (sistem öğrenir)', () => {
  const gecmis = [{ taraf: 'Demir Çelik Ltd. Şti.', kim: 'siz', nasil: 'eft', kime: 'satici', ne_icin: 'germba_alim' }, { taraf: 'Demir Çelik Ltd. Şti.', kim: 'siz', nasil: 'eft', kime: 'satici', ne_icin: 'germba_alim' }];
  const o = D.dekontAyikla('Gönderen Ad Soyad  Fettah Test\nAlıcı Ad Soyad  DEMIR CELIK LTD. STI.\nİşlem Tutarı 4.000,00 TL\nİşlem Tarihi 05.11.2026');
  const r = D.oneriUret(o, { adlar, hesaplar, hareketler: gecmis });
  assert.deepEqual([r.oneri.kim, r.oneri.kime, r.oneri.ne_icin, r.oneri.nasil], ['siz', 'satici', 'germba_alim', 'eft']);
});
test('öneri: mükerrer şüphesi uyarı verir ve hazır saymaz', () => {
  const mevcut = [{ id: 'x', tarih: '2026-11-03', tutar: 20000, kim: 'sahip', kime: 'kart', hesap_id: 'k1', referans_no: null }];
  const r = D.oneriUret(D.dekontAyikla('FAST\n' + DUZ), { adlar, hesaplar, hareketler: mevcut });
  assert.equal(r.mukerrer, true); assert.equal(r.hazir, false); assert.ok(r.uyarilar.some(u => /Mükerrer/.test(u)));
});
test('öneri: hiçbir şey bilinmiyorsa uydurmaz', () => {
  const r = D.oneriUret(D.dekontAyikla('Tutar 10,00 TL'), { adlar: {}, hesaplar: [], hareketler: [] });
  assert.deepEqual([r.oneri.kim, r.oneri.kime, r.oneri.ne_icin, r.oneri.taraf], [null, null, null, null]);
  assert.ok(r.eksik.includes('kim') && r.eksik.includes('tarih'));
});
