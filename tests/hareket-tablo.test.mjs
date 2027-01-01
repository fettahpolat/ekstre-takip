/* Hareketler tablosunun saf hesabı. Bütün adlar ve tutarlar uydurmadır. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../js/hareket-tablo.js';
import { toplam as cariToplam } from '../js/cari.js';

const santiyeler = [{ id: 's1', ad: 'Çınar Sitesi' }, { id: 's2', ad: 'Yamaç Evleri' }];
const cariler = [{ id: 'c1', ad: 'Örnek Beton' }, { id: 'c2', ad: 'Kalıp ekibi' }, { id: 'c3', ad: 'Demir ekibi', ust_cari_id: 'c2' }];
const A = H.adlar({ santiyeler, cariler });
const h = (id, o) => ({ id, santiye_id: 's1', cari_id: 'c1', tarih: '2026-09-14', tur: 'odeme', tutar: 1000, olusturma: `2026-09-15T00:00:0${id.length}Z`, ...o });
const hareketler = [
  h('a', { tur: 'borc', tutar: 5000.5, aciklama: 'Temel betonu', miktar: 2, birim_fiyat: 2500.25 }),
  h('b', { tutar: 1200.25, fatura_turu: 'resmi', odeme_turu: 'eft', odeyen: 'Ortak' }),
  h('c', { tarih: '2025-03-02', santiye_id: 's2', cari_id: 'c2', alt_cari_id: 'c3', tutar: 750, fatura_turu: 'gayri_resmi' }),
  h('d', { kaynak: 'bordro:x1', cari_id: 'c2', tutar: 20000, odeme_turu: 'eft' }),
  h('e', { tur: 'pesin', tutar: 90 }),
  h('f', { tur: 'pesin', tutar: 300, fatura_id: 'ft1', fatura_turu: 'resmi', odeme_turu: 'kart' }),
];
const K = H.satirlar(hareketler, [{ id: 'k:1', santiye_id: 's1', cari_id: 'c1', tarih: '2026-09-20', tur: 'odeme', tutar: 10, kaynak: 'kart' }]);
const r = id => K.get(id), suz = f => H.sirala([...K.values()].filter(x => H.uyar(x, { ...H.bosSuzgec(), ...f }, { A })), f.sira || ['tarih', 1], A).map(x => x.id);

test('toplamlar cari sayfasıyla kuruşu kuruşuna aynı, sınıfların toplamı ödenene eşit', () => {
  const t = H.toplam([...K.values()]), c = cariToplam([...K.values()].map(x => x.h));
  assert.equal(t.is, Math.round(c.borc * 100)); assert.equal(t.odenen, Math.round(c.odeme * 100)); assert.equal(t.kalan, Math.round(c.kalan * 100));
  assert.equal(Object.values(t.sinif).reduce((a, b) => a + b, 0), t.odenen);
  assert.equal(t.sinif.asgari, 2000000); assert.equal(t.belirsizAdet, 2);
});
test('kalan borç yalnız şantiye ve cari süzülünce gösterilir', () => {
  const f = o => H.kalanGosterilir({ ...H.bosSuzgec(), ...o });
  assert.ok(f({})); assert.ok(f({ sut: { cari: { v: ['c1'] }, santiye: { v: ['s1'] } } }));
  for (const o of [{ yil: '2026' }, { ara: 'x' }, { eksik: true }, { sut: { fatura: { v: ['resmi'] } } }]) assert.ok(!f(o));
});
test('süzme: cari, boş, asgari, tutar, tarih, yıl, arama; ana taşeron süzülünce alt taşeronun satırı da gelir', () => {
  assert.deepEqual(suz({ sut: { cari: { v: ['c2'] } } }), ['c', 'd']);
  assert.deepEqual(suz({ sut: { fatura: { v: ['asgari'] } } }), ['d']);
  assert.ok(!suz({ sut: { fatura: { v: [''] } } }).includes('d'));
  assert.deepEqual(suz({ sut: { tutar: { bas: 75000, bit: 120025 } } }), ['c', 'b']);
  assert.deepEqual(suz({ sut: { tarih: { bas: '2026-09-15', bit: '' } } }), ['k:1']);
  assert.deepEqual(suz({ yil: '2025' }), ['c']);
  assert.deepEqual(suz({ ara: 'demir gayri' }), ['c']); assert.deepEqual(suz({ ara: 'ÇINAR temel' }), ['a']);
});
test('sıralama: boşlar iki yönde de sonda', () => {
  const s = yon => suz({ sira: ['sekil', yon] }); assert.ok(['b', 'd', 'f'].every(x => s(1).indexOf(x) < 3 && s(-1).indexOf(x) < 3));
  assert.equal(suz({ sira: ['tutar', -1] })[0], 'd');
});
test('eksik: yalnız elle girilen ödemede; resmi / gayri hiçbir yerde tahmin edilmez', () => {
  assert.deepEqual([...K.values()].filter(H.eksikMi).map(x => x.id), ['c', 'e']);
  assert.equal(H.yeniKayit({ santiye: 's1', cari: 'c1', tarih: '2026-01-01', tur: 'odeme', tutar: 100 }).kayit.fatura_turu, null);
});
test('kilit: kaynaklı satır, fatura satırı, kapalı ay, cari defterinin türü', () => {
  const o = { A, kapanislar: [{ santiye_id: 's2', ay: '2025-03' }] };
  assert.match(H.kilit(r('d'), 'aciklama', o), /bordrosundan/); assert.match(H.kilit(r('k:1'), 'blok', o), /gelir/);
  assert.match(H.kilit(r('f'), 'tutar', o), /Faturalar/); assert.equal(H.kilit(r('f'), 'sekil', o), null); assert.equal(H.kilit(r('f'), null, o), null);
  assert.match(H.kilit(r('c'), 'tutar', o), /Mart 2025 kapatılmış/); assert.equal(H.kilit(r('c'), 'fatura', o), null); assert.equal(H.kilit(r('b'), 'tutar', o), null);
  assert.match(H.kilit(H.satirYap(h('g', { tur: 'borc', kategori: 'Yevmiye' })), 'kategori', o), /cari defterinden/);
});
test('hücre okuma: Türkçe sayı, hesap, kısa tarih, seçenek, şantiye ve cari', () => {
  const c = (a, m, d = []) => H.coz(a, m, { A, yil: 2025, degerler: d });
  assert.equal(c('tutar', '27.139,65').deger, 2713965); assert.equal(c('tutar', '=5000-2250').deger, 275000); assert.ok(c('tutar', '-5').hata); assert.ok(c('tutar', '').hata);
  assert.equal(c('tarih', '14.09').deger, '2025-09-14'); assert.equal(c('tarih', '1/2/26').deger, '2026-02-01'); assert.ok(c('tarih', '31.02.2026').hata);
  assert.equal(c('fatura', 'Gayri RESMİ').deger, 'gayri_resmi'); assert.equal(c('sekil', 'elden').deger, 'nakit'); assert.equal(c('fatura', '').deger, null);
  assert.equal(c('santiye', 'çınar sitesi').deger, 's1'); assert.ok(c('santiye', 'Yok Sitesi').hata);
  assert.deepEqual(c('cari', 'demir ekibi'), { deger: 'c2', alt: 'c3' }); assert.deepEqual(c('cari', 'Yeni Usta'), { yeniCari: 'Yeni Usta' });
  assert.equal(c('odeyen', 'ortak', ['Ortak']).deger, 'Ortak'); assert.ok(c('kategori', 'Yevmiye').hata); assert.ok(c('kategori', 'Harcama').hata);
});
test('yazılacak alanlar: elle yazılan toplam tutmayan birim fiyatı boşaltır, başka alana dokunmaz', () => {
  assert.deepEqual(H.alanlar(r('a'), 'tutar', 500000), { tutar: 5000, birim_fiyat: null }); assert.deepEqual(H.alanlar(r('a'), 'tutar', 500050), { tutar: 5000.5 });
  assert.deepEqual(H.alanlar(r('b'), 'fatura', null), { fatura_turu: null }); assert.deepEqual(H.alanlar(r('b'), 'cari', 'c2', 'c3'), { cari_id: 'c2', alt_cari_id: 'c3' });
});
test('yeni kayıt: eksik alanlar, ödeyen, aynı kayıt uyarısı', () => {
  assert.deepEqual(H.yeniKayit({ tur: 'odeme' }).eksik, ['tarih', 'santiye', 'cari', 'tutar']);
  const d = { santiye: 's1', cari: 'c1', tarih: '2026-09-14', tur: 'odeme', tutar: 120025 }, k = H.yeniKayit(d).kayit;
  assert.equal(k.odeyen, 'Germba'); assert.equal(k.tutar, 1200.25); assert.equal(H.benzer(K, k).id, 'b'); assert.equal(H.benzer(K, { ...k, tutar: 1200.26 }), null);
  assert.equal(H.yeniKayit({ ...d, tur: 'borc', odeyen: null }).kayit.odeyen, 'Germba');   // sütun veritabanında NOT NULL: boş giderse iş satırı kaydedilemezdi
  assert.deepEqual(H.alanlar({ h: {} }, 'odeyen', null), { odeyen: 'Germba' });
});
test('geri alma: toplu değişiklik gruplanır, silinen satır aynı kimlikle döner, başka yerde değişene dokunulmaz', () => {
  const y = id => ({ ...r(id).h, fatura_turu: 'slip' }), deg = ['c', 'e', 'b'].map(id => ({ id, eski: r(id).h, yeni: y(id) })), simdi = id => y(id);
  const t = H.tersi(deg, simdi); assert.equal(t.catisma, 0); assert.deepEqual(t.guncelle, [{ idler: ['c'], alanlar: { fatura_turu: 'gayri_resmi' } }, { idler: ['e'], alanlar: { fatura_turu: null } }, { idler: ['b'], alanlar: { fatura_turu: 'resmi' } }]);
  assert.equal(H.tersi(deg, id => ({ ...y(id), fatura_turu: 'resmi' })).catisma, 3); assert.equal(H.tersi(deg, id => ({ ...y(id), aciklama: 'sonradan' })).catisma, 0);
  const s = H.tersi([{ id: 'b', eski: { ...r('b').h, user_id: 'u' }, yeni: null }], () => undefined); assert.equal(s.ekle[0].id, 'b'); assert.ok(!('user_id' in s.ekle[0]) && !('olusturma' in s.ekle[0]));
  assert.deepEqual(H.tersi([{ id: 'b', eski: null, yeni: r('b').h }], () => r('b').h).sil, ['b']); assert.equal(H.tersi([{ id: 'b', eski: null, yeni: r('b').h }], () => ({ ...r('b').h, tutar: 5 })).catisma, 1);
});
test('yapıştırma: başlıklı Excel ve başlıksız blok', () => {
  const a = H.yapistirCoz('Sıra Nu.\tÖdeme yapan\tÖdeme alan\tCari\tTutar\tTarih\tFatura türü\tÖdeme türü\n1\tOrtak\tUsta\tÖrnek Beton\t1.250,00\t14.09.2026\tresmi\tEFT\n', 'tarih');
  assert.ok(a.basli); assert.deepEqual(a.satirlar, [{ odeyen: 'Ortak', alan: 'Usta', cari: 'Örnek Beton', tutar: '1.250,00', tarih: '14.09.2026', fatura: 'resmi', sekil: 'EFT' }]);
  assert.deepEqual(H.yapistirCoz('resmi\tEFT\r\nslip\tnakit\r\n', 'fatura').satirlar, [{ fatura: 'resmi', sekil: 'EFT' }, { fatura: 'slip', sekil: 'nakit' }]);
});
test('görünüm: bozuk veya eski kayıt sayfayı düşürmez', () => {
  assert.deepEqual(H.gorunumOku(null), []); assert.deepEqual(H.gorunumOku([['x', null], 'y', 5]), []);
  const [[ad, f]] = H.gorunumOku([['Benim', { sut: { yok: { v: ['1'] }, cari: { v: ['c1'] }, tur: { v: 'odeme' } }, sira: ['yok', 1] }]]);
  assert.equal(ad, 'Benim'); assert.deepEqual(f.sut, { cari: { v: ['c1'] } }); assert.deepEqual(f.sira, ['tarih', 1]); assert.notEqual(H.imza(f), H.imza({})); assert.equal(H.imza(H.bosSuzgec()), H.imza({}));
});
