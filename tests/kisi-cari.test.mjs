/* Kişi kartı, puantaj çizelgesi, IBAN'dan cari bulma, belge karşılığı ve cari ekstresi. Bütün adlar ve tutarlar uydurmadır; IBAN ve TC numaraları çalışırken üretilir, hiçbiri gerçek bir hesaba ait değildir. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as I from '../js/iban.js';
import * as E from '../js/dekont-esle.js';
import * as K from '../js/karsilik.js';
import * as C from '../js/cari-ekstre.js';
import * as P from '../js/kisi.js';
import { OKUNUR, YAZILIR } from '../js/asistan.js';

const ib = n => { const b = '99999' + '0' + String(n).padStart(16, '0'); let k = 0; for (const h of b + '292700') k = (k * 10 + +h) % 97; return 'TR' + String(98 - k).padStart(2, '0') + b; };
const tcUret = ilk => { const n = [...ilk].map(Number), a = n.filter((_, i) => i % 2 === 0).reduce((x, y) => x + y), b = n.filter((_, i) => i % 2).reduce((x, y) => x + y); n.push((((a * 7 - b) % 10) + 10) % 10); n.push(n.reduce((x, y) => x + y) % 10); return n.join(''); };
const bosluklu = s => I.ibanYaz(s);

const cariler = [{ id: 'per', ad: 'Örnek Personel', tur: 'personel' }, { id: 'tas', ad: 'Kalıp Ustası', tur: 'taseron' }, { id: 'alt', ad: 'Demir Ekibi', tur: 'taseron', ust_cari_id: 'tas' }, { id: 'ted', ad: 'Örnek Beton San. ve Tic. Ltd. Şti.', tur: 'tedarikci' }, { id: 'kur', ad: 'Örnek Kurum', tur: 'kurum' }];
const isciler = [{ id: 'i1', ad: 'Örnek Personel', cari_id: 'per', gunluk_ucret: 1500, aktif: true }, { id: 'i2', ad: 'Ekip Üyesi', cari_id: 'tas', aktif: true }];
const H = (id, o) => ({ id, santiye_id: 's1', cari_id: 'ted', tarih: '2026-09-10', tur: 'odeme', tutar: 1000, olusturma: '2026-09-10T00:00:00Z', ...o });

test('iban: denetim hanesi, metinden bulma, gizli gösterim; TC ve telefon', () => {
  const a = ib(1); assert.ok(I.ibanGecerli(a)); assert.ok(I.ibanGecerli(bosluklu(a).toLowerCase()));
  assert.ok(!I.ibanGecerli(a.slice(0, -1) + '9')); assert.ok(!I.ibanGecerli(a.slice(0, -1))); assert.ok(!I.ibanGecerli(''));
  assert.deepEqual(I.ibanBul(`x ${bosluklu(a)} y ${ib(2)} z ${a.slice(0, 20)}`).map(x => x.iban), [a, ib(2)]);
  assert.equal(I.ibanGizli(a), 'TR•• •••• •••• 0001'); assert.ok(!I.ibanGizli(a).includes(a.slice(4, 12)));
  const t = tcUret('100000001'); assert.ok(I.tcGecerli(t)); assert.ok(!I.tcGecerli(t.slice(0, -1) + ((+t.at(-1) + 1) % 10))); assert.ok(!I.tcGecerli('0' + t.slice(1)));
  const tel = '5' + '0'.repeat(9); assert.equal(I.telefonYaz('+90' + tel), ['0500', '000', '00', '00'].join(' ')); assert.equal(I.gizli('12345678', 2), '••••••78'); assert.equal(I.gizli(''), '');
});

test('dekontCoz: satırlı ve tek satırlık yazı; bizim hesap ile alıcının hesabı karışmaz', () => {
  const A = ib(11), G = ib(22);
  const l = [
    `e-Dekont\nGönderen : DENEME SAHİP\nGönderen IBAN : ${G}\nİşlem Tarihi : 05.03.2026 10:11\nAlıcı : ÖRNEK USTA\nAlıcı IBAN : ${bosluklu(A)}\nİşlem Tutarı : 12.345,67 TL`,
    `HESAPTAN FAST IBAN : ${bosluklu(G)} İŞLEM TARİHİ : 05/03/2026-10:11:12 Gönderen : DENEME SAHİP Alan Banka : 1 - QNB Alıcı Hesap : ${bosluklu(A)} Alıcı : örnek usta İşlem Tutarı : 12.345,67 TRY Komisyon : 1,00 TRY`,
    `e-Dekont DENEME SAHİP Müşteri No : 1 İşlem Zam./Valör : 05.03.2026 10:11:12 / 05.03.2026 Giden Fast İşlemi IBAN : ${bosluklu(G)} İşlem Tutarı : 12.345,67 TRY Alıcı Banka : 1 - Örnek Alıcı IBAN : ${bosluklu(A)} Alıcı : ÖRNEK USTA`];
  for (const m of l) { const d = E.dekontCoz(m); assert.equal(d.tutar, 12345.67); assert.equal(d.tarih, '2026-03-05'); assert.equal(d.aliciIban, A); assert.equal(d.gonderenIban, G); assert.equal(E.adPuani(d.alici, 'Örnek Usta'), 2); assert.ok(!d.gelen); }
});

test('ad karşılaştırma: şirket ekleri sayılmaz, iki aday varsa seçilmez', () => {
  assert.equal(E.adPuani('ÖRNEK BETON LTD ŞTİ', 'Örnek Beton San. ve Tic. Ltd. Şti.'), 2);
  assert.equal(E.adPuani('Ahmet Örnek', 'Mehmet Örnek'), 0);
  assert.equal(E.adaGore('ÖRNEK PERSONEL', { cariler, isciler }).isci.id, 'i1');
  assert.equal(E.adaGore('EKİP ÜYESİ', { cariler, isciler }).cari_id, 'tas');
  assert.equal(E.adaGore('Aynı Ad', { cariler: [{ id: '1', ad: 'Aynı Ad' }, { id: '2', ad: 'Aynı Ad' }] }), null);
});

const veri = { cariler, isciler, ibanlar: [{ iban: ib(1), isci_id: 'i2' }, { iban: ib(2), cari_id: 'ted', fatura_turu: 'resmi' }, { iban: ib(3), odeyen: 'Ortak' }, { iban: ib(4), cari_id: 'alt' }], santiyeler: [{ id: 's1' }, { id: 's2' }], bordro: [{ id: 'b1', ay: '2026-08', ad: 'Ekip Üyesi', cari_id: 'tas', santiye_id: 's2', asgari_tutar: 22000, durum: 'bekliyor', isci_id: 'i2' }], hareketler: [H('h1', { tutar: 5000, tarih: '2026-09-12' })], odeyenler: ['Germba', 'Ortak Adı'] };
const d = o => ({ tarih: '2026-09-10', tutar: 100, alici: null, aliciIban: null, gonderen: null, gonderenIban: null, ...o });
test('dekont önerisi: IBAN kimin, kayıtlı ödeme, bekleyen asgari, alt taşeron', () => {
  const a = E.oner(d({ aliciIban: ib(1), alici: 'BAŞKA YAZIM', tutar: 22000 }), veri);
  assert.equal(a.nasil, 'iban'); assert.equal(a.cari_id, 'tas'); assert.equal(a.isci.id, 'i2'); assert.equal(a.bordro.id, 'b1'); assert.equal(a.santiye_id, 's2');
  const b = E.oner(d({ aliciIban: ib(2), tutar: 5000 }), veri); assert.equal(b.kayitli.id, 'h1'); assert.equal(b.fatura_turu, 'resmi'); assert.equal(b.bordro, null);
  assert.equal(E.oner(d({ aliciIban: ib(2), tutar: 5000, tarih: '2026-09-20' }), veri).kayitli, null);   // 3 günden uzak: aynı kayıt sayılmaz
  assert.equal(E.oner(d({ aliciIban: ib(3) }), veri).durum, 'bizim');
  const e = E.oner(d({ alici: 'ÖRNEK PERSONEL', aliciIban: ib(9), gonderenIban: ib(3) }), veri); assert.equal(e.nasil, 'ad'); assert.equal(e.odeyen, 'Ortak'); assert.equal(e.fatura_turu, null);   // resmi mi tahmin edilmez
  assert.equal(E.oner(d({ alici: 'HİÇ BİLİNMEYEN', aliciIban: ib(9) }), veri).durum, 'bilinmiyor');
  assert.equal(E.oner(d({ aliciIban: ib(4), tutar: 750 }), { ...veri, hareketler: [H('z', { cari_id: 'tas', alt_cari_id: 'alt', tutar: 750 })] }).kayitli.id, 'z');
});
test('arşivden IBAN toplama ve ödemeye dekont bağlama', () => {
  const l = [1, 2, 3, 4, 5].map(n => ({ ozet: 'o' + n, ...d({ aliciIban: ib(20), alici: 'KALIP USTASI', gonderen: 'ORTAK ADI', gonderenIban: ib(30), tutar: 100 * n, tarih: `2026-09-0${n}` }) }));
  const t = E.ibanTopla([...l, { ozet: 'o9', ...d({ aliciIban: ib(2), alici: 'ÖRNEK BETON' }) }], { ...veri, bizimAdlar: [] });
  assert.deepEqual(t.kisiler.map(x => [x.iban, x.adet, x.oneri?.cari_id]), [[ib(20), 5, 'tas']]);   // kayıtlı IBAN yeniden önerilmez
  assert.deepEqual(t.bizim.map(x => [x.iban, x.kesin]), [[ib(30), false]]);   // sık gönderen hesap aday olur, kesin sayılmaz
  const h = [H('a', { cari_id: 'tas', tutar: 100, tarih: '2026-09-01' }), H('b', { cari_id: 'tas', tutar: 200, tarih: '2026-09-04' }), H('c', { cari_id: 'tas', tutar: 300, tarih: '2026-09-03', dekont_ozet: 'o3' }), H('e1', { cari_id: 'tas', tutar: 400, tarih: '2026-09-04' }), H('e2', { cari_id: 'tas', tutar: 400, tarih: '2026-09-04' })];
  assert.deepEqual(E.dekontBagla(l, { ...veri, hareketler: h }).map(x => [x.hareket.id, x.dekont.ozet]), [['a', 'o1'], ['b', 'o2']]);   // iki aynı ödeme varsa hangisi olduğu seçilmez
});

test('belge karşılığı: firmada fatura tarih sırasıyla dağıtılır, eksik kalan kadar sayılır', () => {
  const ted = cariler[3], h = [H('f', { tur: 'borc', tutar: 50000, fatura_id: 'ft' }), H('o1', { tutar: 30000, fatura_turu: 'resmi', tarih: '2026-09-11' }), H('o2', { tutar: 40000, fatura_turu: 'resmi', tarih: '2026-09-12' }), H('o3', { tutar: 10000, fatura_turu: 'resmi', tarih: '2026-09-13' }), H('g', { tutar: 9, fatura_turu: 'gayri_resmi' }), H('x', { tutar: 7 })];
  const v = { hareketler: h, faturalar: [{ id: 'ft', fatura_no: 'ABC1', gib_turu: 'e_fatura', yon: 'gelen', durum: 'islendi', cari_id: 'ted' }], cariler, bordro: [], isciler, puantaj: [] }, k = K.karsiliklar(v, ted);
  assert.deepEqual(['o1', 'o2', 'o3', 'g', 'x'].map(i => [k.get(i).durum, k.get(i).eksik]), [['tam', 0], ['kismi', 2000000], ['yok', 1000000], ['gerekmez', 0], ['belirsiz', 0]]);
  assert.match(k.get('o1').metin, /e-Fatura ABC1/);
  const [b] = K.belgeKontrolu(v); assert.equal(b.resmi, 8000000); assert.equal(b.belgeli, 5000000); assert.equal(b.eksik, 3000000); assert.equal(b.belirsiz, 700); assert.equal(b.belgeli + b.eksik, b.resmi);
});
test('belge karşılığı: kişide bordro, SGK günü ve puantaj', () => {
  const bordro = [{ id: 'b', ay: '2026-09', ad: 'örnek personel', cari_id: 'per', santiye_id: 's1', sgk_gun: 30, asgari_tutar: 1 }], h = [H('m', { cari_id: 'per', fatura_turu: 'resmi', tarih: '2026-10-05' }), H('n', { cari_id: 'per', fatura_turu: 'resmi', tarih: '2026-06-05' }), H('b', { cari_id: 'per', kaynak: 'bordro:b', fatura_turu: 'resmi' })];
  const v = { hareketler: h, bordro, isciler, cariler, faturalar: [], puantaj: [] };
  assert.equal(K.karsiliklar(v, cariler[0]).get('m').durum, 'kismi'); assert.match(K.karsiliklar(v, cariler[0]).get('b').metin, /SGK 30 gün · puantajı yok/); assert.equal(K.karsiliklar(v, cariler[0]).get('n').durum, 'yok');
  v.puantaj = [{ isci_id: 'i1', santiye_id: 's1', tarih: '2026-09-02', yevmiye: 1 }]; assert.equal(K.karsiliklar(v, cariler[0]).get('m').durum, 'tam');
});

test('cari ekstresi: borç, alacak, yürüyen bakiye ve hücre değişikliği', () => {
  const l = [H('1', { tur: 'borc', tutar: 1000.1 }), H('2', { tutar: 400.05, tarih: '2026-09-11', fatura_turu: 'gayri_resmi' }), H('3', { tur: 'pesin', tutar: 50, tarih: '2026-09-12', fatura_turu: 'resmi' }), H('4', { tutar: 700, tarih: '2026-09-13' }), H('5', { cari_id: 'tas' })], e = C.ekstre(l, { cariId: 'ted' });
  assert.deepEqual(e.satirlar.map(x => x.bakiye), [100010, 60005, 60005, -9995]); assert.equal(C.bakiyeYazi(60005), '600,05 A'); assert.equal(C.bakiyeYazi(-9995), '99,95 B');
  assert.equal(Object.values(e.toplam.sinif).reduce((a, b) => a + b, 0), e.toplam.borc); assert.deepEqual(C.suz(e.satirlar, 'gayri_resmi').map(x => x.h.id), ['2']);
  assert.deepEqual(C.degisiklik(l[1], 'borc', 500), { tutar: 500 }); assert.equal(C.degisiklik(l[1], 'alacak', 500).tur, 'borc'); assert.throws(() => C.degisiklik(l[1], 'borc', null), /Tutar boş/);
  assert.ok(C.kilit(H('k', { kaynak: 'bordro:1' }))); assert.ok(C.kilit(H('k', { fatura_id: 'f' }), 'borc')); assert.equal(C.kilit(H('k', { fatura_id: 'f' }), 'aciklama'), null);
  const y = C.yeniSatir({ tarih: '2026-09-01', borc: 10 }, { cari: cariler[3], santiyeId: 's1' }); assert.equal(y.kayit.tur, 'odeme'); assert.equal(y.kayit.fatura_turu, null); assert.deepEqual(y.eksik, []); assert.ok(C.yeniSatir({ alacak: 5 }, { cari: cariler[1], santiyeId: '' }).eksik.length === 2);
});
test('ekstreye yapıştırma: başlıklı, başlıksız ve İşlem sütunlu kopya', () => {
  const b = [{ tarih: '02.01.2026', aciklama: 'mal', alacak: '12.345,67' }];
  assert.deepEqual(C.yapistir('02.01.2026\tmal\t\t12.345,67', 'tarih'), b); assert.deepEqual(C.yapistir('02.01.2026\tİş / mal\tmal\t\t12.345,67\n', 'tarih'), b);
  assert.deepEqual(C.yapistir('Açıklama\tTarih\tAlacak\nmal\t02.01.2026\t12.345,67', 'borc').map(x => ({ ...x })), [{ aciklama: 'mal', tarih: '02.01.2026', alacak: '12.345,67' }]);
});

test('kişi kartı: bordrodaki kişi bir kez, personel carisi varsa ona bağlanır', () => {
  const bordro = [{ id: 'b1', ay: '2026-07', ad: 'Yeni Kişi', cari_id: 'tas', santiye_id: 's1', sgk_gun: 30, giris: '2026-07-01' }, { id: 'b2', ay: '2026-08', ad: 'YENİ KİŞİ ', cari_id: 'ted', santiye_id: 's2', sgk_gun: 30, giris: '2026-07-01', cikis: '2026-08-20' }, { id: 'b3', ay: '2026-08', ad: 'Örnek Personel', cari_id: 'per' }, { id: 'b4', ay: '2026-08', ad: 'Yeni Personel', cari_id: 'tas' }];
  const l = P.kartsizlar({ isciler, bordro, cariler: [...cariler, { id: 'yp', ad: 'Yeni Personel', tur: 'personel' }] });
  assert.deepEqual(l.map(g => [g.ad, g.cari_id, g.bordroIdler.length]), [['Yeni Kişi', 'ted', 2], ['Yeni Personel', 'yp', 1]]); assert.deepEqual(l[0].donemler, [{ giris: '2026-07-01', cikis: '2026-08-20' }]); assert.ok(l[0].cokCari);
  assert.equal(P.calisiyor(isciler[0], [{ isci_id: 'i1', giris: '2026-01-01', cikis: '2026-02-01' }], '2026-03-01'), false); assert.equal(P.calisiyor(isciler[0], [{ isci_id: 'i1', giris: '2026-01-01', cikis: '2026-02-01' }, { isci_id: 'i1', giris: '2026-02-15', cikis: null }], '2026-03-01'), true);
});
test('puantaj çizelgesi: gün, tutar, SGK farkı, hücre çözme', () => {
  const puantaj = [1, 2, 3].map(g => ({ id: 'p' + g, isci_id: 'i1', santiye_id: 's1', tarih: `2026-02-0${g}`, yevmiye: g === 3 ? 0.5 : 1, gunluk_ucret: 1500 })), v = { isciler, cariler, puantaj, bordro: [{ ay: '2026-02', ad: 'Örnek Personel', isci_id: 'i1', santiye_id: 's1', sgk_gun: 28 }], is_donemleri: [] }, c = P.cizelge(v, { santiyeId: 's1', ay: '2026-02', bugun: '2026-03-05' }), s = c.satirlar.find(x => x.isci.id === 'i1');
  assert.equal(c.gunSayisi, 28); assert.equal(s.gun, 2.5); assert.equal(s.tutar, 375000); assert.equal(s.sgkGun, 28); assert.equal(c.gunToplam[2], 0.5); assert.ok(P.pazarMi('2026-02', 1));
  assert.deepEqual(['1', '0,5', 'x', '-', '', '5', 'abc'].map(m => { const r = P.yevmiyeCoz(m); return r.sil ? 'sil' : r.hata ? 'hata' : r.deger; }), [1, 0.5, 1, 0, 'sil', 'hata', 'hata']);
  const b = { santiyeId: 's1', ay: '2026-02', gun: 4 }; assert.equal(P.gunYaz(null, isciler[0], { ...b, c: { deger: 1 } }).ekle.tarih, '2026-02-04'); assert.equal(P.gunYaz(puantaj[0], isciler[0], { ...b, c: { deger: 1 } }), null); assert.deepEqual(P.gunYaz(puantaj[0], isciler[0], { ...b, c: { sil: true } }), { sil: 'p1' });
  const a = P.kisiAylari(isciler[0], { ...v, cari_hareketleri: [H('o', { cari_id: 'per', tutar: 500, fatura_turu: 'gayri_resmi', tarih: '2026-02-10' })] }, { bugun: '2026-03-05' }); assert.equal(a.aylar[0].gun, 2.5); assert.equal(a.aylar[0].hakedis, 3750); assert.equal(a.aylar[0].gayri, 500); assert.equal(a.aylar[0].sgkGun, 28);
});

test('gizli tablolar yedeğe, asistana, denetime ve işlem günlüğüne girmez', () => {
  const depo = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8'), liste = ad => JSON.parse(new RegExp(`export const ${ad} = (\\[[^\\]]*\\])`).exec(depo)[1].replace(/'/g, '"').replace(/\/\/.*$/gm, '').replace(/,\s*\]/, ']')), TABLOLAR = liste('TABLOLAR'), GIZLI_TABLOLAR = liste('GIZLI_TABLOLAR');
  assert.ok(TABLOLAR.length > 30); assert.equal(GIZLI_TABLOLAR.length, 3);
  const goc = readFileSync(new URL('../supabase/migrations/038_kisi_karti.sql', import.meta.url), 'utf8');
  for (const t of GIZLI_TABLOLAR) { assert.ok(!TABLOLAR.includes(t), t); assert.ok(goc.includes(`public.${t}`)); }
  const as = JSON.stringify([OKUNUR, YAZILIR]), yedek = readFileSync(new URL('../supabase/functions/yedek/index.ts', import.meta.url), 'utf8'), denetim = readFileSync(new URL('../js/denetim.js', import.meta.url), 'utf8'), model = readFileSync(new URL('../js/asistan.js', import.meta.url), 'utf8');
  for (const t of GIZLI_TABLOLAR) { assert.ok(!as.includes(t)); assert.ok(!yedek.includes(t), 'yedek: ' + t); assert.ok(!denetim.includes(t)); assert.ok(!model.includes(t)); }
});
