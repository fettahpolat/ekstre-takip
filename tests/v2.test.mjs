import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';

const hrk = (o) => ({ id: Math.random().toString(36).slice(2), tarih: '2026-11-10', tutar: 1000, kim: 'siz', nasil: 'havale', kime: 'satici', ne_icin: 'germba_alim', ...o });

test('nakit örneği: kartla 100.000 Germba alımı, sahip 20.000 nakit verir, siz karta yatırırsınız → cari 80.000, kart 80.000', () => {
  const kart = { id: 'k1', tur: 'kart', segment: 'bireysel', kesim_gunu: 5, son_odeme_farki: 10, limit_tutari: 80000, ayarlar: {} };
  const veri = {
    hesaplar: [kart], ekstreler: [], odemeler: [], tatiller: [],
    islemler: [{ id: 'i1', hesap_id: 'k1', tarih: '2026-11-02', alici: 'Yapı Market', tutar: 100000, sahip: 'germba' }],
    para_hareketleri: [
      hrk({ kim: 'sahip', nasil: 'nakit', kime: 'siz', ne_icin: 'harcama_karsiligi', tutar: 20000 }),
      hrk({ kim: 'siz', nasil: 'nakit', kime: 'kart', ne_icin: 'kart_borcu', tutar: 20000, hesap_id: 'k1' }),
    ] };
  const c = E.cariOzeti(veri);
  assert.equal(c.bakiye, 80000);                                   // 100.000 - 20.000; kendi paranızı yatırmak cariyi değiştirmez
  const odm = E.hareketOdemeleri(veri.para_hareketleri);
  assert.equal(odm.length, 1); assert.equal(odm[0].tutar, 20000); assert.equal(odm[0].hesap_id, 'k1');   // kart borcundan düşer (100.000 - 20.000)
});

test('hareketEtkisi: tüm kombinasyonlar', () => {
  const e = (o) => E.hareketEtkisi(hrk(o)).cari;
  assert.equal(e({ kim: 'siz', kime: 'satici', ne_icin: 'germba_alim', tutar: 500 }), 500);        // siz ödediniz → Germba size borçlu
  assert.equal(e({ kim: 'siz', nasil: 'nakit', kime: 'satici', tutar: 500 }), 500);
  assert.equal(e({ kim: 'siz', kime: 'kart', ne_icin: 'germba_alim', tutar: 500, hesap_id: 'x' }), 0);   // kart yatırma: ekstre satırı zaten yazıldı
  assert.equal(e({ kim: 'sahip', kime: 'satici', ne_icin: 'germba_alim', tutar: 500 }), 0);       // sahip satıcıya doğrudan ödedi
  assert.equal(e({ kim: 'germba', kime: 'satici', ne_icin: 'germba_alim', tutar: 500 }), 0);
  assert.equal(e({ kim: 'sahip', kime: 'siz', ne_icin: 'harcama_karsiligi', tutar: 700 }), -700);
  assert.equal(e({ kim: 'sahip', kime: 'kart', ne_icin: 'kart_borcu', tutar: 700, hesap_id: 'x' }), -700);
  assert.equal(e({ kim: 'germba', kime: 'siz', ne_icin: 'germba_alim', tutar: 300 }), -300);       // avans: cari eksiye gidebilir
  assert.equal(e({ kim: 'sahip', kime: 'siz', ne_icin: 'maas', tutar: 900 }), 0);
  assert.equal(e({ kim: 'sahip', kime: 'siz', ne_icin: 'kisisel_borc', tutar: 900 }), 0);
  assert.equal(e({ kim: 'siz', kime: 'kart', ne_icin: 'kisisel', tutar: 900, hesap_id: 'x' }), 0);
  assert.equal(e({ kim: 'diger', kime: 'siz', ne_icin: 'germba_alim', tutar: 900 }), 0);
});

test('cari: ekstre iadesi (eksi tutar) ve sıralı bakiye', () => {
  const c = E.cariOzeti({ islemler: [
    { tarih: '2026-11-03', alici: 'A', tutar: 1000, sahip: 'germba' }, { tarih: '2026-11-05', alici: 'A iade', tutar: -250, sahip: 'germba' },
    { tarih: '2026-11-04', alici: 'Market', tutar: 80, sahip: 'kisisel' }, { tarih: '2026-11-04', alici: 'X', tutar: 5 }],
    para_hareketleri: [hrk({ tarih: '2026-11-06', kim: 'sahip', kime: 'siz', ne_icin: 'harcama_karsiligi', tutar: 300 })] });
  assert.deepEqual(c.kalemler.map(k => k.bakiye), [1000, 750, 450]);
  assert.equal(c.bakiye, 450); assert.equal(c.kisisel, 80); assert.equal(c.germba, 750); assert.equal(c.atanmamis, 5); assert.equal(c.atanmamisAdet, 1);
});

test('kartın ödemesi para hareketinden gelir ve faiz/takvim hesabına girer; çift sayılmaz', () => {
  const kart = { id: 'k', tur: 'kart', segment: 'bireysel', kesim_gunu: 5, son_odeme_farki: 10, limit_tutari: 80000, ayarlar: {}, baslangic_donem: '2026-09' };
  const ekstre = { id: 'e', hesap_id: 'k', donem: '2026-09', kesim_tarihi: '2026-09-05', son_odeme_tarihi: '2026-09-15', donem_borcu: 20000, asgari_tutar: 4000 };
  const hareketler = [hrk({ kim: 'sahip', kime: 'kart', ne_icin: 'kart_borcu', tutar: 20000, tarih: '2026-09-14', hesap_id: 'k' })];
  const veri = { hesaplar: [kart], ekstreler: [ekstre], odemeler: [], tatiller: [], para_hareketleri: hareketler };
  const r0 = E.ekstreHesabi(veri, kart, ekstre, E.oranListesi(), '2026-11-30');
  assert.equal(r0.durum, 'odenmedi');                       // türetilmiş ödeme olmadan
  veri.tumOdemeler = [...veri.odemeler, ...E.hareketOdemeleri(hareketler)];
  const r1 = E.ekstreHesabi(veri, kart, ekstre, E.oranListesi(), '2026-11-30');
  assert.equal(r1.durum, 'tam'); assert.equal(r1.toplam, 0);
  assert.ok(!E.takvim(veri, '2026-09-20', 5, 1).some(x => x.gecikmis));   // gecikme uyarısı da gelmez
});

test('kart dışı hareket ödeme sayılmaz', () => {
  assert.equal(E.hareketOdemeleri([hrk({ kime: 'satici' }), hrk({ kime: 'siz' }), hrk({ kime: 'kart' } /* kart seçilmemiş */)]).length, 0);
});

test('hareketDogrula', () => {
  assert.deepEqual(E.hareketDogrula(hrk({})), []);
  assert.ok(E.hareketDogrula(hrk({ tutar: 0 })).length);
  assert.ok(E.hareketDogrula(hrk({ kime: 'kart' })).some(x => /hangi kart/.test(x)));
  assert.ok(E.hareketDogrula(hrk({ kim: 'siz', kime: 'siz' })).length);
  assert.ok(E.hareketDogrula(hrk({ nasil: 'nakit', referans_no: 'ABC' })).length);
  assert.ok(E.hareketDogrula(hrk({ saat: '25:10' })).length);
});

test('mükerrer kontrolü: kayıt no sert, referans ve aynı gün/tutar uyarı', () => {
  const var1 = [hrk({ id: 'a', kayit_no: 'W-1', referans_no: 'REF123', tarih: '2026-11-10', tutar: 1000, hesap_id: null })];
  assert.equal(E.mukerrerKontrol({ kayit_no: 'W-1' }, var1)[0].sert, true);
  assert.match(E.mukerrerKontrol({ referans_no: ' ref123 ' }, var1)[0].neden, /referans/);
  assert.equal(E.mukerrerKontrol(hrk({ tarih: '2026-11-10', tutar: 1000 }), var1).length, 1);
  assert.equal(E.mukerrerKontrol(hrk({ tarih: '2026-11-11', tutar: 1000 }), var1).length, 0);
  assert.equal(E.mukerrerKontrol({ ...var1[0] }, var1).length, 0);            // kendisiyle karşılaştırılmaz (düzenleme)
});

test('ortak limit: tarihli geçmiş ve asgari önerisi', () => {
  const g = [{ grup_id: 'G', baslangic: '2026-01-01', limit_tutari: 90000 }, { grup_id: 'G', baslangic: '2026-10-15', limit_tutari: 150000 }, { grup_id: 'H', baslangic: '2026-01-01', limit_tutari: 1 }];
  const h = { grup_id: 'G', limit_tutari: 30000 };
  assert.equal(E.etkinLimit(h, g, '2026-10-14'), 90000);
  assert.equal(E.etkinLimit(h, g, '2026-10-15'), 150000);
  assert.equal(E.etkinLimit(h, g, '2025-12-31'), 30000);                      // grup geçmişi başlamamış: kartın kendi limiti
  assert.equal(E.etkinLimit({ limit_tutari: 40000 }, g, '2026-11-01'), 40000);  // grupsuz kart
  assert.equal(E.asgariOneri(h, 10000, '2026-11-01', 150000), 4000);           // 100.000 üstü: %40 (mevcut kural)
  assert.equal(E.asgariOneri(h, 10000, '2026-11-01'), 2000);                   // limit verilmezse kartın kendi limiti
  assert.equal(E.etkinLimit({ grup_id: 'G', limit_tutari: null }, g, '2025-12-31'), 90000);   // kartın kendi limiti boş: grubun ilk limiti
  assert.equal(E.etkinLimit({ grup_id: 'Y', limit_tutari: 0 }, g, '2026-11-01'), 0);          // grubun limit satırı yok
});

test('ortak limit grubu bankadan bulunur', () => {
  assert.equal(E.bankaAnahtar('Yapı Kredi'), E.bankaAnahtar('YAPI KREDİ'));
  assert.equal(E.bankaAnahtar('Yapı ve Kredi Bankası A.Ş.'), E.bankaAnahtar('yapikredi'));
  assert.equal(E.bankaAnahtar('Garanti BBVA'), E.bankaAnahtar('Garanti'));
  assert.notEqual(E.bankaAnahtar('VakıfBank'), E.bankaAnahtar('Vakıf Katılım'));
  const gr = [{ id: 'YK', banka: 'Yapı Kredi', ad: 'Ortak' }, { id: 'GA1', banka: 'Garanti BBVA', ad: 'A' }, { id: 'GA2', banka: 'Garanti', ad: 'B' }];
  assert.equal(E.grupBul('YAPI KREDİ', gr), 'YK');
  assert.equal(E.grupBul('Garanti BBVA', gr), null);   // aynı bankada iki grup: kullanıcı seçer
  assert.equal(E.grupBul('Akbank', gr), null);
  assert.equal(E.grupBul('', gr), null);
});

test('tutar ve tarih ipuçları: yalnız para birimi işaretliyse tutardır', () => {
  assert.deepEqual(E.tutarBul('Dekont 5.000 TL elden verildi, IBAN TR33 0006 1005 1978 6457 8413 26, ref 12345678'), [5000]);
  assert.deepEqual(E.tutarBul('1.250,50 ₺ gönderdim'), [1250.5]);
  assert.ok(E.tutarBul('₺300 ve 20 TL').includes(300) && E.tutarBul('₺300 ve 20 TL').includes(20));
  assert.deepEqual(E.tutarBul('1250.50 TL'), [1250.5]);
  assert.deepEqual(E.tutarBul('5 gün sonra'), []);
  assert.equal(E.tarihBul('ödeme 03.11.2026 14:20'), '2026-11-03');
  assert.equal(E.tarihBul('3/11/2026'), '2026-11-03');
  assert.equal(E.tarihBul('31.02.2026'), null); assert.equal(E.tarihBul('yarın'), null);
});

test('WhatsApp Android dışa aktarma: çok satırlı mesaj, sistem satırı atlanır', () => {
  const t = ['30.11.2026 09:12 - Mesajlar ve aramalar uçtan uca şifrelidir.',
    '30.11.2026 09:15 - Ahmet Usta: 5.000 TL elden verdim',
    'yarın yazarım',
    '30.11.2026 10:02 - Sahip: IMG-20261130-WA0004.jpg (dosya ekli)',
    '01.12.2026 08:00 - Sahip: Dekont: 20.000 TL gönderildi'].join('\n');
  const m = E.sohbetAyikla(t);
  assert.equal(m.length, 3);
  assert.deepEqual([m[0].tarih, m[0].saat, m[0].gonderen], ['2026-11-30', '09:15', 'Ahmet Usta']);
  assert.equal(m[0].metin, '5.000 TL elden verdim\nyarın yazarım');
  assert.deepEqual(E.ekAdlari(m[1].metin), ['IMG-20261130-WA0004.jpg']);
  assert.equal(m[2].tarih, '2026-12-01');
});

test('WhatsApp iPhone dışa aktarma: köşeli parantez, saniye, görünmez işaret, ekli dosya', () => {
  const t = '‎[30.11.2026 14:05:33] Sahip: ‎<ekli: 00000012-DEKONT.pdf>\n[30.11.2026, 15:10:00] Sahip: 1.000,00 TL gönderildi';
  const m = E.sohbetAyikla(t);
  assert.equal(m.length, 2);
  assert.equal(m[0].saat, '14:05'); assert.deepEqual(E.ekAdlari(m[0].metin), ['00000012-DEKONT.pdf']);
  assert.equal(m[1].saat, '15:10');
});

test('WhatsApp ABD biçimi (12 saatlik, aa/gg/yy)', () => {
  const m = E.sohbetAyikla('11/30/26, 2:05 PM - Sahip: 500 TL\n12/01/26, 12:10 AM - Sahip: 7 TL');
  assert.deepEqual([m[0].tarih, m[0].saat, m[1].tarih, m[1].saat], ['2026-11-30', '14:05', '2026-12-01', '00:10']);
});

test('aylık Germba/kişisel ayrımı', () => {
  const a = E.aylikAyrim([{ tarih: '2026-10-03', tutar: 10, sahip: 'germba' }, { tarih: '2026-10-09', tutar: 5, sahip: 'kisisel' }, { tarih: '2026-11-01', tutar: 2 }]);
  assert.deepEqual(a, [{ ay: '2026-10', kisisel: 5, germba: 10, atanmamis: 0 }, { ay: '2026-11', kisisel: 0, germba: 0, atanmamis: 2 }]);
});
