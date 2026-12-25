import test from 'node:test';
import assert from 'node:assert/strict';
import { denetle, denetimMetni, sonKesim } from '../js/denetim.js';

test('sonKesim', () => {
  assert.equal(sonKesim(1, '2026-12-09'), '2026-12-01');
  assert.equal(sonKesim(15, '2026-12-09'), '2026-11-15');
  assert.equal(sonKesim(31, '2027-02-28'), '2027-02-28');
  assert.equal(sonKesim(20, '2027-01-05'), '2026-12-20');
});
test('denetle: bulgular ve sıralama', () => {
  const v = {
    hesaplar: [{ id: 'H', tur: 'kart', banka: 'Yapı Kredi', ad: 'Kart', son4: '0042', kesim_gunu: 1, aktif: true }, { id: 'H2', tur: 'kart', banka: 'B', ad: 'K', kesim_gunu: 1, aktif: true }],
    ekstreler: [{ hesap_id: 'H2', donem: '2026-12' }],
    gelen_kutusu: [{ durum: 'onay_bekliyor', olusturma: '2026-12-01T10:00:00Z' }, { durum: 'islendi' }],
    postalar: [{ seviye: 'supheli', tarih: '2026-12-08T09:00:00Z', gonderen_adres: 'a@b.com', konu: 'Hesap', guvenlik: { nedenler: ['IBAN / hesap değişikliği bildiriyor'] } },
      { seviye: 'tehlikeli', tarih: '2026-12-09T01:00:00Z', gonderen_adres: 'k@x.ru', konu: 'Fatura' }],
    islemler: [{ hesap_id: 'H', tarih: '2026-12-02', alici: 'Market', tutar: 100 }, { hesap_id: 'H', tarih: '2026-12-02', alici: 'market ', tutar: 100 },
      { hesap_id: 'H', tarih: '2026-12-03', alici: 'Demir', tutar: 500, sahip: 'germba' }, { hesap_id: 'H', tarih: '2026-12-03', alici: 'Beton', tutar: 300, santiye_id: 'S', cari_id: 'C', cari_tur: 'odeme', sahip: 'germba' }],
    santiyeler: [{ id: 'S', ad: 'Belen Sarımazı' }], cariler: [{ id: 'C', ad: 'Beton Ltd' }],
    cari_hareketleri: [{ santiye_id: 'S', cari_id: 'C', tur: 'borc', tutar: 100 }],
    para_hareketleri: [{ tarih: '2026-12-05', nasil: 'havale' }, { tarih: '2026-12-05', nasil: 'nakit' }],
    asistan_onerileri: [{ durum: 'bekliyor', baslik: 'Faiz farkı' }], gelistirme_istekleri: [{ durum: 'acik', baslik: 'Garanti ekstresi' }],
  };
  const b = denetle(v, '2026-12-09');
  const basliklar = b.map(x => `${x.seviye}:${x.konu}`);
  assert.deepEqual(basliklar, ['yuksek:ekstre', 'yuksek:posta', 'orta:aktarim', 'orta:posta', 'orta:mukerrer', 'orta:cari', 'bilgi:santiye', 'bilgi:belge', 'bilgi:asistan', 'bilgi:gelistirme', 'bilgi:banka']);
  assert.match(b[0].baslik, /Yapı Kredi Kart •0042: 2026-12 ekstresi girilmemiş/);
  assert.match(b.find(x => x.konu === 'cari').baslik, /Beton Ltd \(Belen Sarımazı\): işten 200,00 TL fazla/);
  assert.match(b.find(x => x.konu === 'santiye').ayrinti, /500,00 TL/);
  const m = denetimMetni(b, '2026-12-09');
  assert.match(m, /^🧾 Günlük denetim \(09\.12\.2026\): 11 bulgu/);
  assert.match(denetimMetni([], '2026-12-09'), /sorun bulunmadı/);
});

test('fatura: geçen ayın dosyası yüklenmemişse ayın 1-5i yüksek, sonra orta; eski aylar bilgi', () => {
  const v = { faturalar: [
    { durum: 'bildirim', yon: 'gelen', bildirim_tarihi: '2026-11-03' }, { durum: 'bildirim', yon: 'giden', bildirim_tarihi: '2026-11-28' },
    { durum: 'bildirim', yon: 'gelen', bildirim_tarihi: '2026-12-01' }, { durum: 'islendi', yon: 'gelen', bildirim_tarihi: '2026-11-04' },
    { durum: 'bildirim', yon: 'gelen', bildirim_tarihi: '2026-09-09' }, { durum: 'dosya', yon: 'gelen', bildirim_tarihi: '2026-10-09' } ] };
  const b = denetle(v, '2026-12-02').filter(x => x.konu === 'fatura');
  assert.equal(b[0].seviye, 'yuksek'); assert.equal(b[0].baslik, 'Kasım 2026 faturalarını yükleyin (2 fatura)'); assert.equal(b[0].sayfa, 'faturalar');
  assert.ok(b.some(x => x.seviye === 'bilgi' && /1 eski faturanın/.test(x.baslik) && /Eylül 2026: 1/.test(x.ayrinti)));
  assert.ok(b.some(x => /1 faturanın dosyası yüklendi/.test(x.baslik)));
  assert.equal(denetle(v, '2026-12-09').find(x => x.konu === 'fatura').seviye, 'orta');
  assert.equal(denetle({ faturalar: [] }, '2026-12-02').filter(x => x.konu === 'fatura').length, 0);
});

test('denetle: puantaj ve yemek hatırlatmaları', () => {
  const v = {
    puantaj: [{ santiye_id: 'S', isci_id: 'A', tarih: '2026-12-01', yevmiye: 1 }, { santiye_id: 'S', isci_id: 'A', tarih: '2026-12-02', yevmiye: 1 },
      { santiye_id: 'S', isci_id: 'A', tarih: '2026-11-28', yevmiye: 0.5 }, { santiye_id: 'S', isci_id: 'B', tarih: '2026-12-03', yevmiye: 0 }],
    yemek_kayitlari: [{ santiye_id: 'S', tarih: '2026-12-01', adet: 12 }, { santiye_id: 'S', tarih: '2026-11-28', adet: 8 }],
  };
  const b = denetle(v, '2026-12-04');
  const y = b.find(x => x.konu === 'yemek');
  assert.match(y.baslik, /^1 iş gününde yemek sayısı girilmemiş/); assert.equal(y.ayrinti, '02.12.2026'); assert.equal(y.sayfa, 'puantaj');
  assert.match(b.find(x => x.konu === 'puantaj').ayrinti, /^0,5 yevmiye, 8 öğün yemek/);
  assert.equal(denetle(v, '2026-12-12').filter(x => x.konu === 'puantaj' || x.konu === 'yemek').length, 0);
  assert.equal(denetle({ puantaj: v.puantaj }, '2026-12-04').some(x => x.konu === 'yemek'), false);   // yemek takibi kullanılmıyorsa uyarmaz
});

test('denetim: asgari bordro, virman, taşeron yevmiyesi, fatura türü', () => {
  const v = {
    bordro: [{ ay: '2026-10', durum: 'bekliyor' }, { ay: '2026-11', durum: 'bekliyor' }, { ay: '2026-09', durum: 'odendi' }],
    cari_hareketleri: [
      { tur: 'odeme', tutar: 500, tarih: '2026-12-10', odeyen: 'Ali' },
      { tur: 'pesin', tutar: 100, tarih: '2026-12-11', odeyen: 'Germba', kategori: 'Yakıt' },
    ],
    isciler: [{ id: 'i1', cari_id: 't1' }],
    puantaj: [{ isci_id: 'i1', santiye_id: 's1', tarih: '2026-11-04', yevmiye: 1 }],
  };
  const b = denetle(v, '2026-12-16');
  const konu = k => b.find(x => x.konu === k);
  assert.match(konu('bordro').baslik, /^2 kişinin/);
  assert.equal(denetle(v, '2026-12-05').find(x => x.konu === 'bordro').baslik.startsWith('1 '), true);   // 5 Aralık'ta Kasım için henüz erken
  assert.match(konu('virman').ayrinti, /Ali/);
  assert.match(konu('yevmiye').baslik, /2026-11/);
  assert.match(konu('gider').baslik, /^1 ortak/);
  v.cari_hareketleri.push({ tur: 'borc', tutar: 1500, tarih: '2026-11-30', kaynak: 'yevmiye:s1:t1:2026-11' });
  assert.equal(denetle(v, '2026-12-16').some(x => x.konu === 'yevmiye'), false);
});

test('denetim: çek vadesi, vergi vadesi, geciken taksit', async () => {
  const { denetle } = await import('../js/denetim.js');
  const b = denetle({
    cekler: [{ yon: 'verilen', durum: 'portfoy', vade: '2026-12-20', tutar: 100000 }, { yon: 'alinan', durum: 'portfoy', vade: '2026-12-15', tutar: 300000 }, { yon: 'verilen', durum: 'odendi', vade: '2026-12-10', tutar: 5 }],
    vergi_odemeleri: [{ tur: 'yapilandirma_7440', vade: '2026-12-25', ana_tutar: 12500, odendi: false }, { tur: 'sgk_prim', vade: '2026-12-01', ana_tutar: 1, odendi: true, odeme_tarihi: '2026-12-01' }],
    daireler: [{ id: 'd1' }], taksitler: [{ daire_id: 'd1', vade: '2026-12-01', tutar: 400000, odendi: false }],
  }, '2026-12-16');
  const k = b.map(x => x.konu);
  assert.equal(k.filter(x => x === 'cek').length, 2);
  assert.ok(b.find(x => x.konu === 'cek' && x.seviye === 'orta' && /verilen/.test(x.baslik)));
  assert.equal(denetle({ vergi_odemeleri: [{ tur: 'yapilandirma_7440', vade: '2026-12-25', ana_tutar: 1, odendi: false }] }, '2026-12-16').length, 0);
  assert.ok(denetle({ vergi_odemeleri: [{ tur: 'yapilandirma_7440', vade: '2026-12-25', ana_tutar: 1, odendi: false }] }, '2026-12-21').some(x => x.konu === 'vergi'));
  assert.ok(b.some(x => x.konu === 'daire'));
});

test('denetim: sabit ödeme, masraf listesi, cariye atanmamış banka hareketi, faturasız tesellüm', async () => {
  const { denetle } = await import('../js/denetim.js');
  const v = {
    abonelikler: [{ id: 'a1', ad: 'Belen elektrik', aktif: true }, { id: 'a2', ad: 'Kapalı', aktif: false }],
    abonelik_odemeleri: [{ abonelik_id: 'a1', son_odeme: '2026-12-11', tutar: 4210, odendi: false }, { abonelik_id: 'a2', son_odeme: '2026-12-01', odendi: false }],
    cari_hareketleri: [
      { tur: 'pesin', kategori: 'Nalbur', fatura_turu: 'slip', kdv_orani: 20, tutar: 1200, tarih: '2026-12-05' },
      { tur: 'pesin', kategori: 'Nalbur', fatura_turu: 'slip', tutar: 300, tarih: '2026-12-06' },
      { tur: 'pesin', kategori: 'Nalbur', fatura_turu: 'gayri_resmi', kdv_orani: 20, tutar: 9, tarih: '2026-12-06' },
    ],
    para_hareketleri: [{ tarih: '2026-12-10', tutar: 45000, ne_icin: 'germba_alim' }, { tarih: '2026-12-10', tutar: 1, ne_icin: 'kart_borcu' }, { tarih: '2026-12-10', tutar: 1, ne_icin: 'diger', cari_id: 'c' }],
    tesellum: [{ tarih: '2026-11-01', malzeme: 'C30 beton' }, { tarih: '2026-12-10', malzeme: 'Demir' }, { tarih: '2026-10-01', malzeme: 'x', fatura_id: 'f' }],
  };
  const b = denetle(v, '2026-12-12');
  const bul = k => b.filter(x => x.konu === k);
  assert.equal(bul('aylik').length, 1);
  assert.equal(bul('aylik')[0].seviye, 'orta');
  assert.match(bul('masraf').map(x => x.baslik).join(' | '), /01\.12\.2026-10\.12\.2026 masraf listesi hazır: 1 fiş/);
  assert.ok(bul('masraf').some(x => /1 slip/.test(x.baslik)));
  assert.match(bul('banka')[0].baslik, /^1 banka hareketi/);
  assert.match(bul('tesellum')[0].baslik, /^1 malzeme/);
  assert.equal(denetle(v, '2026-12-16').some(x => /masraf listesi hazır/.test(x.baslik)), false);
  assert.ok(denetle(v, '2027-01-02').some(x => /21\.12\.2026-31\.12\.2026/.test(x.baslik)) === false);
});

test('denetim: şantiye SGK dosyası (biten inşaat, geçerliliği dolan belge)', () => {
  const v = { santiyeler: [{ id: 's', ad: 'Deneme' }], sgk_dosyalari: [{ santiye_id: 's', ad: 'A blok', durum: 'bitti' }, { santiye_id: 's', ad: 'B blok', durum: 'acik' }],
    santiye_belgeleri: [{ santiye_id: 's', gecerlilik: '2026-12-01' }, { santiye_id: 's', gecerlilik: '2027-06-01' }] };
  const b = denetle(v, '2026-12-22').filter(x => x.konu === 'sgk');
  assert.equal(b.length, 2);
  assert.match(b[0].ayrinti, /Deneme: A blok/);
  assert.match(b[1].baslik, /^1 şantiye belgesinin/);
});

test('26. kural: işlenmiş faturanın tutarı caridekiyle tutmalı', () => {
  const v = { faturalar: [{ id: 'a', durum: 'islendi', fatura_no: 'A1', odenecek: 0.3 }, { id: 'b', durum: 'islendi', fatura_no: 'B1', odenecek: 100 }, { id: 'c', durum: 'dosya', fatura_no: 'C1', odenecek: 5 }],
    cari_hareketleri: [{ fatura_id: 'a', tutar: 0.1, tarih: '2026-12-01' }, { fatura_id: 'a', tutar: 0.2, tarih: '2026-12-01' }, { fatura_id: 'b', tutar: 60, tarih: '2026-12-01' }] };
  const b = denetle(v, '2026-12-23').filter(x => /tutmuyor/.test(x.baslik));
  assert.equal(b.length, 1); assert.match(b[0].ayrinti, /^B1: fatura 100,00 TL, caride 60,00 TL$/);
});

test('27. kural: 30 günden eski veya hiç alınmamış yedek hatırlatılır', () => {
  const v = t => ({ belgeler: [{ id: 'b' }], ayarlar: t ? [{ anahtar: 'son_yedek', deger: { tarih: t, tam: true } }] : [] });
  const b = x => denetle(x, '2026-12-23').filter(y => y.konu === 'yedek').map(y => y.baslik);
  assert.deepEqual(b(v()), ['Henüz yedek alınmadı']);
  assert.deepEqual(b(v('2026-11-20')), ['Son yedek 33 gün önce alındı']);
  assert.deepEqual(b(v('2026-12-01')), []);
  assert.deepEqual(b({ ayarlar: [] }), []);
});

test('35-37. kurallar: sözleşme aşımı, tekrar eden metraj, değişen birim fiyat', () => {
  const h = (tarih, ek = {}) => ({ santiye_id: 's', cari_id: 'c', tarih, kalem: 'İç sıva', blok: 'A', birim: 'm2', metraj: 100, birim_fiyat: 300, ...ek });
  const bak = (hakedisler, sozlesmeler = []) => denetle({ cariler: [{ id: 'c', ad: 'Deneme' }], hakedisler, sozlesmeler }, '2026-12-25').filter(x => x.konu === 'hakedis');
  const soz = (bedel, ek = {}) => ({ santiye_id: 's', cari_id: 'c', durum: 'aktif', bedel, ...ek });
  // Aşım: tam bedel serbest, bir kuruş fazlası uyarır
  assert.deepEqual(bak([h('2026-12-01')], [soz(30000)]), []);
  const [a] = bak([h('2026-12-01', { birim_fiyat: 300.01 })], [soz(30000)]);
  assert.match(a.ayrinti, /^Deneme: sözleşme 30\.000,00 TL, hakediş 30\.001,00 TL, fazlası 1,00 TL/); assert.equal(a.sayfa, 'sozlesmeler');
  assert.equal(bak([h('2026-12-01')], [soz(20000), soz(10000)]).length, 0);                       // ek sözleşme bedele eklenir
  assert.equal(bak([h('2026-12-01')], [soz(20000), soz(10000, { durum: 'iptal' })]).length, 1);
  assert.equal(bak([h('2026-12-01')], [soz(20000), soz(null)]).length, 0);                        // bir bedel bilinmiyor
  assert.equal(bak([h('2026-12-01')], [soz(20000, { durum: 'bitti' })]).length, 0);
  assert.equal(bak([h('2026-12-01')], [soz(20000, { santiye_id: 's2' })]).length, 0);
  assert.equal(bak([h('2026-12-01'), h('2026-12-02', { santiye_id: 's2', blok: 'B' })], [soz(50000, { santiye_id: null })]).length, 1);   // genel sözleşme iki şantiyeyi toplar
  // Tekrar: büyük harf ve boşluk fark etmez; blok, metraj veya şantiye farklıysa tekrar değildir
  const [t, ...d] = bak([h('2026-12-01'), h('2026-12-10', { kalem: ' İÇ  SIVA', blok: 'a', metraj: '100.000' })]);
  assert.equal(d.length, 0); assert.match(t.ayrinti, /İç sıva A: 100 m2, 01\.12\.2026 ve 10\.12\.2026/);
  assert.deepEqual(bak([h('2026-12-01'), h('2026-12-10', { blok: 'A 2. kat' }), h('2026-12-10', { metraj: 101 }), h('2026-12-10', { santiye_id: 's2' })]), []);
  assert.deepEqual(bak([h('2026-09-01'), h('2026-10-01')]), []);                                  // eski kayıt her gün hatırlatılmaz
  // Fiyat: en son değişiklik yazılır; götürü iş karşılaştırılmaz
  const [f] = bak([h('2026-12-10', { birim_fiyat: 350, metraj: 50 }), h('2026-12-01')]);
  assert.equal(f.seviye, 'bilgi'); assert.match(f.ayrinti, /300,00 TL iken 350,00 TL/);
  assert.deepEqual(bak([h('2026-12-01', { birim: 'goturu', metraj: 1 }), h('2026-12-10', { birim: 'goturu', metraj: 1, birim_fiyat: 500 })]), []);
});
