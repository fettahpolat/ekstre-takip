import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/defter.js';

// Yalnız uydurma veri: gerçek kişi, IBAN veya tutar yoktur
const B = { santiyeId: 's1', cariId: 'c1', cariAd: 'Ali Usta', bugun: '2026-12-19' };

test('sayı okuma: Türkçe, İngilizce ve formül', () => {
  assert.equal(D.sayiCoz('27.139,65'), 27139.65);
  assert.equal(D.sayiCoz('27139.65'), 27139.65);
  assert.equal(D.sayiCoz('1.500'), 1500);
  assert.equal(D.sayiCoz('3,5'), 3.5);
  assert.equal(D.sayiCoz('₺ 2.000,00'), 2000);
  assert.equal(D.sayiCoz('=5000-2250'), 2750);
  assert.equal(D.sayiCoz('31,5*3500'), 110250);
  assert.equal(D.sayiCoz('=(2+3)*2'), 10);
  assert.equal(D.sayiCoz('-50000'), -50000);
  assert.equal(D.sayiCoz('abc'), null);
  assert.equal(D.sayiCoz('=2+alert(1)'), null);
  assert.equal(D.sayiCoz(''), null);
});

test('tarih okuma', () => {
  assert.equal(D.tarihCoz('14.09.2026'), '2026-09-14');
  assert.equal(D.tarihCoz('1/8/26'), '2026-08-01');
  assert.equal(D.tarihCoz('2026-11-23'), '2026-11-23');
  assert.equal(D.tarihCoz('46279'), '2026-09-14');
  assert.equal(D.tarihCoz('?'), null);
  assert.equal(D.tarihCoz('31.02.2026'), undefined);
  assert.equal(D.tarihCoz('yarın'), undefined);
});

test('ay okuma: Excel yazılışları', () => {
  assert.equal(D.ayCoz('2026 ağustos'), '2026-08');
  assert.equal(D.ayCoz('Kasım 2025'), '2025-11');
  assert.equal(D.ayCoz('2026 NİSAN'), '2026-04');
  assert.equal(D.ayCoz('bekçi mayıs', '2026'), '2026-05');
  assert.equal(D.ayCoz('Eylul', '2026'), '2026-09');
  assert.equal(D.ayCoz('Eylül'), undefined);
  assert.equal(D.ayCoz('2026-08'), '2026-08');
  assert.equal(D.ayCoz('08.2026'), '2026-08');
  assert.equal(D.ayYazi('2026-08'), 'Ağustos 2026');
  assert.equal(D.oncekiAy('2026-01'), '2025-12');
});

test('seçim eş anlamlıları', () => {
  const s = D.BOLUMLER.odeme.sutunlar.find(x => x.ad === 'odeme_turu');
  assert.equal(D.hucreCoz(s, 'EFT- Ağustos asgari').deger, 'eft');
  assert.equal(D.hucreCoz(s, 'Mobil şube').deger, 'eft');
  assert.equal(D.hucreCoz(s, 'slip kredi kartı').deger, 'kart');
  assert.equal(D.hucreCoz(s, 'kk').deger, 'kart');
  assert.equal(D.hucreCoz(s, 'nakit').deger, 'nakit');
  assert.equal(D.hucreCoz(s, 'bilet alımı').deger, 'diger');
  const f = D.BOLUMLER.odeme.sutunlar.find(x => x.ad === 'fatura_turu');
  assert.equal(D.hucreCoz(f, 'Gayri RESMİ').deger, 'gayri_resmi');
  assert.ok(D.hucreCoz(f, 'xyz').hata);
});

test('hücre hataları: eksi tutar Harcamalar sekmesine yönlendirir', () => {
  const t = D.BOLUMLER.odeme.sutunlar.find(x => x.ad === 'tutar');
  assert.match(D.hucreCoz(t, '-50000').hata, /Harcamalar/);
  assert.match(D.hucreCoz(t, '').hata, /boş/);
  assert.equal(D.hucreCoz(t, '1.000,5').deger, 1000.5);
});

test('yevmiye satırı: tutar = gün × ücret, kuruşu kuruşuna', () => {
  const { kayit, eksik } = D.kayitHazirla('is', {}, { donem: '2026-08', miktar: 31.5, birim_fiyat: 3500 }, B);
  assert.deepEqual(eksik, []);
  assert.equal(kayit.tutar, 110250);
  assert.equal(kayit.tur, 'borc');
  assert.equal(kayit.kategori, 'Yevmiye');
  assert.equal(kayit.birim, 'gün');
  assert.equal(kayit.tarih, '2026-08-31');
  // ücret yoksa tutar 0 olur ve uyarı çıkar
  const r = D.kayitHazirla('is', {}, { donem: '2026-11', miktar: 9 }, B);
  assert.equal(r.kayit.tutar, 0);
  // içinde bulunulan ay: tarih bugün
  assert.equal(D.kayitHazirla('is', {}, { donem: '2026-12', miktar: 1, birim_fiyat: 10 }, B).kayit.tarih, '2026-12-19');
});

test('yevmiye düzenleme: yalnız değişen alanlar gider; ücret değişince toplam yeniden hesaplanır', () => {
  const eski = { id: 'h1', santiye_id: 's1', cari_id: 'c1', tur: 'borc', donem: '2026-09', kategori: 'Yevmiye', miktar: 21, birim: 'gün', birim_fiyat: 2000, tutar: 42000, tarih: '2026-09-30' };
  assert.deepEqual(D.kayitHazirla('is', eski, { birim_fiyat: 2500 }, B).kayit, { birim_fiyat: 2500, tutar: 52500 });
  // toplam elle yazılırsa birim fiyat tutmadığı için boşaltılır
  assert.deepEqual(D.kayitHazirla('is', eski, { tutar: 40000 }, B).kayit, { tutar: 40000, birim_fiyat: null });
  assert.deepEqual(D.kayitHazirla('is', eski, { aciklama: 'not' }, B).kayit, { aciklama: 'not' });
});

test('ödeme ve harcama satırı', () => {
  const o = D.kayitHazirla('odeme', {}, { tarih: '2026-09-15', tutar: 70000 }, B);
  assert.deepEqual(o.eksik, []);
  assert.equal(o.kayit.tur, 'odeme');
  assert.equal(o.kayit.odeyen, 'Germba');
  assert.deepEqual(D.kayitHazirla('odeme', {}, { tutar: 5 }, B).eksik, ['Tarih']);
  const h = D.kayitHazirla('harcama', {}, { tarih: '2026-08-01', tutar: 558.25, alan: 'Market' }, B);
  assert.equal(h.kayit.tur, 'borc');
  assert.equal(h.kayit.kategori, 'Harcama');
  assert.equal(h.kayit.odeyen, 'Ali Usta');
  assert.equal(h.kayit.fatura_turu, 'slip');
});

test('asgari satırı: ödendi olunca tarih, geri alınınca tarih silinir', () => {
  const y = D.kayitHazirla('asgari', {}, { ay: '2026-08', asgari_tutar: 20000, durum: 'odendi' }, B);
  assert.equal(y.kayit.ad, 'Ali Usta');
  assert.equal(y.kayit.odeme_tarihi, '2026-12-19');
  const eski = { id: 'b1', ay: '2026-08', ad: 'Ali Usta', asgari_tutar: 20000, durum: 'odendi', odeme_tarihi: '2026-09-14', odeyen: 'Germba' };
  assert.deepEqual(D.kayitHazirla('asgari', eski, { durum: 'bekliyor' }, B).kayit, { durum: 'bekliyor', odeme_tarihi: null });
});

const H = [
  { id: 'o1', santiye_id: 's1', cari_id: 'c1', tur: 'odeme', tarih: '2026-09-14', tutar: 20000, kaynak: 'bordro:b1', fatura_turu: 'resmi' },
  { id: 'o2', santiye_id: 's1', cari_id: 'c1', tur: 'odeme', tarih: '2026-09-15', tutar: 70000, odeyen: 'Veli Bey', alan: 'Ali Usta' },
  { id: 'o3', santiye_id: 's1', cari_id: 'c1', tur: 'odeme', tarih: '2026-10-01', tutar: 3000, alan: 'Telefon şirketi', fatura_turu: 'gayri_resmi', aciklama: 'fatura, bize mi ait?' },
  { id: 'y1', santiye_id: 's1', cari_id: 'c1', tur: 'borc', donem: '2026-08', kategori: 'Yevmiye', miktar: 31.5, birim_fiyat: 3500, tutar: 110250, tarih: '2026-08-31' },
  { id: 'y2', santiye_id: 's1', cari_id: 'c1', tur: 'borc', donem: '2026-09', kategori: 'Yevmiye', miktar: 30, birim_fiyat: null, tutar: 0, tarih: '2026-09-30' },
  { id: 'h1', santiye_id: 's1', cari_id: 'c1', tur: 'borc', kategori: 'Harcama', tarih: '2026-08-02', tutar: 4250.88, alan: 'Muayene' },
  { id: 'x1', santiye_id: 's2', cari_id: 'c1', tur: 'odeme', tarih: '2026-09-01', tutar: 999 },
  { id: 'k1', santiye_id: 's1', cari_id: 'c1', tur: 'borc', tarih: '2026-10-31', tutar: 5000, kaynak: 'hakedis:9' },
];
const BOR = [{ id: 'b1', santiye_id: 's1', cari_id: 'c1', ay: '2026-08', ad: 'Ali Usta', asgari_tutar: 20000, durum: 'odendi', odeme_tarihi: '2026-09-14' },
  { id: 'b2', santiye_id: 's1', cari_id: 'c1', ay: '2026-10', ad: 'Ali Usta', asgari_tutar: 18000.5, durum: 'bekliyor' }];

test('defter bölümleri ve özet: alacak − ödenen = kalan, yönüyle', () => {
  const d = D.defter({ hareketler: H, bordro: BOR }, { cariId: 'c1', santiyeId: 's1' });
  assert.deepEqual(d.odeme.map(x => x.id), ['o1', 'o2', 'o3']);
  assert.deepEqual(d.is.map(x => x.id), ['y1', 'y2', 'k1']);
  assert.deepEqual(d.harcama.map(x => x.id), ['h1']);
  assert.equal(d.asgari.length, 2);
  const o = D.ozet(d);
  assert.equal(o.yevmiye, 110250);
  assert.equal(o.metraj, 5000);
  assert.equal(o.harcama, 4250.88);
  assert.equal(o.alacak, 119500.88);
  assert.equal(o.odenen, 93000);
  assert.equal(o.sinif.asgari, 20000);
  assert.equal(o.sinif.gayri_resmi, 3000);
  assert.equal(o.kalan, 26500.88);
  assert.equal(o.durum, 'borclu');
  assert.equal(o.gun, 61.5);
  assert.equal(o.asgariBekleyen, 18000.5);
  assert.deepEqual(o.odeyen.map(x => x.kisi), ['Veli Bey', 'Germba']);
  assert.match(o.durumYazi, /26\.500,88 TL ödenecek/);
});

test('kilitli satırlar: otomatik kaynaklılar elle değişmez', () => {
  assert.match(D.kilit({ id: 'a', kaynak: 'bordro:1' }), /Asgari/);
  assert.match(D.kilit({ id: 'a', kaynak: 'hakedis:1' }), /Hakedişten/);
  assert.match(D.kilit({ id: 'k:1', kaynak: 'kart' }), /Kredi kartından/);
  assert.equal(D.kilit({ id: 'a' }), null);
});

test('uyarılar: ücretsiz yevmiye, şüpheli tarih, soru, ödenmemiş asgari, başkasına ödeme', () => {
  const d = D.defter({ hareketler: [...H, { id: 'o4', santiye_id: 's1', cari_id: 'c1', tur: 'odeme', tarih: '1900-01-21', tutar: 29070 }], bordro: BOR }, { cariId: 'c1', santiyeId: 's1' });
  const u = D.uyarilar(d, { bugun: '2026-12-19', cariAd: 'Ali Usta' });
  const m = u.map(x => x.mesaj).join(' | ');
  assert.match(m, /Eylül 2026 yevmiye: ücret/);
  assert.match(m, /Tarih şüpheli \(21\.01\.1900\)/);
  assert.match(m, /soru var/);
  assert.match(m, /Ekim 2026 asgarisi/);
  assert.match(m, /cariden başka birine/);
});

test('Excel yapıştırma: başlıklı ödeme tablosu ve toplam satırı atlanır', () => {
  const metin = 'Sıra No\tÖdeme yapan\tÖdeme Alan\tTutar\tTarih\tÖdeme Tipi\tAçıklama\n1\tVeli Bey\tAli Usta\t2100\t01.08.2026\tvodafone pay\tAvans\n2\tGermba\tAli Usta\t27.139,65\t14.09.2026\tEFT\tmaaş\n\n\t\tToplam Borç:\t29239,65\t\t\t\n';
  const r = D.yapistirCoz('odeme', metin, 'tarih');
  assert.equal(r.baslikli, true);
  assert.equal(r.satirlar.length, 2);
  assert.deepEqual(r.satirlar[1], { odeyen: 'Germba', alan: 'Ali Usta', tutar: '27.139,65', tarih: '14.09.2026', odeme_turu: 'EFT', aciklama: 'maaş' });
});

test('Excel yapıştırma: yevmiye tablosunda Yıl + Ay birleşir, "Tutar" günlük ücrettir', () => {
  const metin = 'Sıra No\tYIL\tAy\tYömye Sayısı\tTutar\tToplam Alacak\tAçıklama\n1\t2026\tŞubat\t2\t2000\t4000\t\n2\t2026\tMart\t10,5\t2000\t21000\t\n';
  const r = D.yapistirCoz('is', metin, 'donem');
  assert.deepEqual(r.satirlar[0], { donem: 'Şubat 2026', miktar: '2', birim_fiyat: '2000', tutar: '4000' });
  assert.equal(D.ayCoz(r.satirlar[1].donem), '2026-03');
});

test('Excel yapıştırma: başlıksız, seçili sütundan başlar', () => {
  const r = D.yapistirCoz('odeme', '15.09.2026\tGermba\tAli\t5000\n16.09.2026\tVeli\tAli\t1000', 'tarih');
  assert.equal(r.baslikli, false);
  assert.deepEqual(r.satirlar[0], { tarih: '15.09.2026', odeyen: 'Germba', alan: 'Ali', tutar: '5000' });
});

test('aylık yevmiye çizelgesi: önceki ay çalışanlar taslak gelir', () => {
  const cariler = [{ id: 'c1', ad: 'Ali Usta', brans: 'Kalıpçı' }, { id: 'c2', ad: 'Can Usta', brans: 'Kalıpçı' }];
  const h = [
    { id: 'a', santiye_id: 's1', cari_id: 'c1', tur: 'borc', donem: '2026-10', kategori: 'Yevmiye', kalem: 'Kalıp', miktar: 30, birim_fiyat: 2000, tutar: 60000 },
    { id: 'b', santiye_id: 's1', cari_id: 'c2', tur: 'borc', donem: '2026-10', kategori: 'Yevmiye', miktar: 20, birim_fiyat: 2500, tutar: 50000 },
    { id: 'c', santiye_id: 's1', cari_id: 'c1', tur: 'borc', donem: '2026-11', kategori: 'Yevmiye', kalem: 'Kalıp', miktar: 18.5, birim_fiyat: 2000, tutar: 37000 },
  ];
  const r = D.aylikYevmiye(h, cariler, { santiyeId: 's1', ay: '2026-11' });
  assert.deepEqual(r.satirlar.map(x => x.id), ['c']);
  assert.deepEqual(r.taslaklar, [{ cari_id: 'c2', kalem: null, birim_fiyat: 2500, birim: 'gün' }]);
  assert.deepEqual(r.toplam, { gun: 18.5, tutar: 37000 });
});

test('işlem günlüğünden geri alma', () => {
  assert.deepEqual(D.geriAl({ tablo: 'cari_hareketleri', kayit_id: 'h1', islem: 'guncelle', alanlar: ['tutar', 'olusturma'], eski: { tutar: 5000 }, yeni: { tutar: 5500 } }),
    { tur: 'guncelle', tablo: 'cari_hareketleri', id: 'h1', alanlar: { tutar: 5000 } });
  assert.deepEqual(D.geriAl({ tablo: 'cari_hareketleri', kayit_id: 'h1', islem: 'sil', eski: { id: 'h1', user_id: 'u', tutar: 5, tarih: '2026-01-01' } }),
    { tur: 'ekle', tablo: 'cari_hareketleri', kayit: { id: 'h1', tutar: 5, tarih: '2026-01-01' } });
  assert.deepEqual(D.geriAl({ tablo: 'bordro', kayit_id: 'b', islem: 'ekle' }), { tur: 'sil', tablo: 'bordro', id: 'b' });
  assert.equal(D.gunlukOzet({ islem: 'guncelle', alanlar: ['tutar'], eski: { tutar: 5000 }, yeni: { tutar: 5500 } }), 'Tutar: 5.000 → 5.500');
});

test('günlük denetim: ücretsiz yevmiye ve 1900 tarihi', async () => {
  const { denetle } = await import('../js/denetim.js');
  const v = { cariler: [{ id: 'c1', ad: 'Ali Usta' }], cari_hareketleri: [
    { id: 'a', santiye_id: 's1', cari_id: 'c1', tur: 'borc', kategori: 'Yevmiye', donem: '2026-11', miktar: 9, tutar: 0, tarih: '2026-11-30' },
    { id: 'b', santiye_id: 's1', cari_id: 'c1', tur: 'odeme', tutar: 100, tarih: '1900-01-21' }] };
  const b = denetle(v, '2026-12-19').filter(x => x.konu === 'defter');
  assert.equal(b.length, 2);
  assert.match(b.find(x => x.seviye === 'yuksek').baslik, /tarihi yanlış/);
  assert.match(b.find(x => x.seviye === 'orta').ayrinti, /Ali Usta 2026-11/);
});

test('elle sıralama: anahtar, sıra uygulama ve satır taşıma', () => {
  assert.equal(D.siraAnahtari({ cariId: 'c1', santiyeId: 's1', bolum: 'odeme' }), 'defter_sira:c1:s1:odeme');
  const l = ['a', 'b', 'c', 'd'].map(id => ({ id }));
  const ids = x => x.map(y => y.id).join('');
  // liste yoksa veya boşsa tarih sırası korunur, girdi değişmez
  assert.equal(ids(D.elleSirala(l, null)), 'abcd');
  assert.equal(ids(D.elleSirala(l, [])), 'abcd');
  // listede olmayan yeni satırlar kendi aralarındaki sırayla sona gelir; silinmiş ve tekrar eden kimlikler yok sayılır
  assert.equal(ids(D.elleSirala(l, ['c', 'silinmis', 'a', 'c'])), 'cabd');
  assert.equal(ids(l), 'abcd');
  assert.deepEqual(D.siraTasi(['a', 'b', 'c', 'd'], 'a', 'c', true), ['b', 'c', 'a', 'd']);
  assert.deepEqual(D.siraTasi(['a', 'b', 'c', 'd'], 'a', 'c', false), ['b', 'a', 'c', 'd']);
  assert.deepEqual(D.siraTasi(['a', 'b', 'c', 'd'], 'd', 'a', false), ['d', 'a', 'b', 'c']);
  assert.deepEqual(D.siraTasi(['a', 'b', 'c'], 'a', 'b', true), ['b', 'a', 'c']);   // bir alta
  assert.deepEqual(D.siraTasi(['a', 'b', 'c'], 'c', 'b', false), ['a', 'c', 'b']);   // bir üste
  // değişiklik yoksa veya kimlik bulunamazsa null
  assert.equal(D.siraTasi(['a', 'b', 'c'], 'a', 'a', true), null);
  assert.equal(D.siraTasi(['a', 'b', 'c'], 'a', 'b', false), null);
  assert.equal(D.siraTasi(['a', 'b', 'c'], 'x', 'b', false), null);
  assert.equal(D.siraTasi(['a', 'b', 'c'], 'a', 'x', false), null);
});

test('alt taşeron (028): sütun, kayıt ve dağılım', () => {
  const cariler = [{ id: 'T', ad: 'Ana taşeron' }, { id: 'A', ad: 'Alt usta', ust_cari_id: 'T' }, { id: 'B', ad: 'Başka', ust_cari_id: 'X' }];
  const altlar = D.altTaseronlar(cariler, 'T');
  assert.deepEqual(altlar.map(a => a.id), ['A']);
  assert.equal(D.bolumSutunlari('odeme', []).some(s => s.ad === 'alt_cari_id'), false);           // alt taşeronu yoksa sütun yok
  assert.equal(D.bolumSutunlari('harcama', altlar).some(s => s.ad === 'alt_cari_id'), false);     // harcama kişinin kendisine ait
  const sut = D.bolumSutunlari('odeme', altlar).find(s => s.ad === 'alt_cari_id');
  assert.deepEqual(D.hucreCoz(sut, 'alt usta'), { deger: 'A' });
  assert.deepEqual(D.hucreCoz(sut, 'Kendisi'), { deger: null });
  assert.deepEqual(D.hucreCoz(sut, ''), { deger: null });
  assert.match(D.hucreCoz(sut, 'Bilinmeyen').hata, /Kendisi, Alt usta/);
  const b = { santiyeId: 'S', cariId: 'T', cariAd: 'Ana taşeron', bugun: '2026-12-25' };
  assert.equal(D.kayitHazirla('odeme', {}, { tarih: '2026-03-13', tutar: 20000, alt_cari_id: 'A' }, b).kayit.alt_cari_id, 'A');
  assert.equal(D.kayitHazirla('asgari', {}, { ay: '2026-05', ad: 'Ekip işçisi', asgari_tutar: 28075.5, alt_cari_id: 'A' }, b).kayit.alt_cari_id, 'A');
  assert.equal('alt_cari_id' in D.kayitHazirla('harcama', {}, { tarih: '2026-03-13', tutar: 5, alt_cari_id: 'A' }, b).kayit, false);

  // Elle bulunan örnek (uydurma): ana taşeron 100.000 iş, 60.000 ödeme; alt taşeron 300.000 iş, 50.000 ödeme + 20.000,50 asgari, 5.000,25 ödenmeyen asgari
  const hareketler = [
    { id: 1, cari_id: 'T', santiye_id: 'S', tur: 'borc', tarih: '2026-12-02', tutar: 100000, kategori: 'Hakediş', kaynak: 'hakedis:1' },
    { id: 2, cari_id: 'T', santiye_id: 'S', tur: 'borc', tarih: '2026-12-02', tutar: 300000, kategori: 'Hakediş', kaynak: 'hakedis:2', alt_cari_id: 'A' },
    { id: 3, cari_id: 'T', santiye_id: 'S', tur: 'odeme', tarih: '2026-03-13', tutar: 60000, fatura_turu: 'gayri_resmi' },
    { id: 4, cari_id: 'T', santiye_id: 'S', tur: 'odeme', tarih: '2026-03-13', tutar: 50000, fatura_turu: 'gayri_resmi', alt_cari_id: 'A' },
    { id: 5, cari_id: 'T', santiye_id: 'S', tur: 'odeme', tarih: '2026-03-03', tutar: 20000.5, kaynak: 'bordro:9', alt_cari_id: 'A' },
  ];
  const bordro = [{ id: 9, cari_id: 'T', santiye_id: 'S', ay: '2025-12', ad: 'Alt usta', asgari_tutar: 20000.5, durum: 'odendi', alt_cari_id: 'A' },
    { id: 10, cari_id: 'T', santiye_id: 'S', ay: '2026-01', ad: 'Ekip işçisi', asgari_tutar: 5000.25, durum: 'bekliyor', alt_cari_id: 'A' }];
  const d = D.defter({ hareketler, bordro }, { cariId: 'T', santiyeId: 'S' });
  const l = D.altOzet(d, altlar, 'Ana taşeron');
  assert.deepEqual(l.map(x => [x.ad, x.alacak, x.odenen, x.kalan, x.asgariBekleyen]), [
    ['Ana taşeron', 100000, 60000, 40000, 0],
    ['Alt usta', 300000, 70000.5, 229999.5, 5000.25]]);
  const oz = D.ozet(d);
  assert.equal(oz.kalan, l.reduce((t, x) => Math.round(t * 100 + x.kalan * 100) / 100, 0));   // dağılımın toplamı defterin kalanıdır
  assert.equal(D.altOzet(D.defter({ hareketler: [], bordro: [] }, { cariId: 'T', santiyeId: 'S' }), altlar).length, 1);   // yalnız kendisi
});
