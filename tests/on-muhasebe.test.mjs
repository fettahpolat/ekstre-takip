import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/on-muhasebe.js';
import * as P from '../js/cari-paket.js';
import { toplam } from '../js/cari.js';

// Bütün adlar ve tutarlar uydurmadır
const santiyeler = [{ id: 's1', ad: 'Örnek Site' }, { id: 's2', ad: 'Deneme Konutları' }];
const cariler = [{ id: 'bet', ad: 'Örnek Beton', tur: 'tedarikci', brans: 'Hazır beton' }, { id: 'vin', ad: 'Örnek Vinç', tur: 'tedarikci', brans: 'Vinç' }, { id: 'usta', ad: 'Usta A', tur: 'taseron', brans: 'Kalıp' },
  { id: 'duv', ad: 'Usta B', tur: 'taseron', brans: 'Duvar' }, { id: 'og', ad: 'Ortak Gider', tur: 'diger' }];
let n = 0;
const h = (cari_id, tur, tutar, x = {}) => ({ id: 'h' + ++n, santiye_id: 's1', cari_id, tur, tutar, tarih: '2031-03-01', odeyen: 'Germba', ...x });
const hareketler = [
  h('bet', 'borc', 100000.1, { fatura_turu: 'resmi', belge_no: 'ORN001' }), h('bet', 'borc', 50000.2, { fatura_turu: 'resmi', belge_no: 'ORN002', tarih: '2031-04-01' }), h('bet', 'odeme', 90000, { fatura_turu: 'resmi', odeme_turu: 'eft' }),
  h('vin', 'borc', 20000, { fatura_turu: 'resmi' }), h('vin', 'odeme', 35000, { fatura_turu: 'resmi', odeme_turu: 'eft', tarih: '2031-05-02' }),
  h('usta', 'borc', 30000, { kategori: 'Yevmiye' }), h('usta', 'odeme', 30014.29, { fatura_turu: 'gayri_resmi', odeme_turu: 'eft', tarih: '2031-06-01' }),
  h('duv', 'odeme', 8000, { tarih: '2031-06-30', odeyen: 'Ortak' }), h('duv', 'odeme', 8000, { tarih: '2031-06-30', santiye_id: 's2' }),
  h('og', 'pesin', 1250.5, { fatura_turu: 'slip', odeme_turu: 'kart', kategori: 'Yakıt' }),
];
const veri = { hareketler, cariler, santiyeler };

test('ön muhasebe: cari satırı cari kartıyla kuruşu kuruşuna aynı, durumlar doğru', () => {
  const l = M.cariTablosu(veri), r = ad => l.find(x => x.ad === ad && x.santiyeId === 's1');
  for (const x of l) { const t = toplam(hareketler.filter(a => a.cari_id === x.cariId && a.santiye_id === x.santiyeId)); assert.deepEqual([x.isTutar, x.odenen, x.kalan], [t.borc, t.odeme, t.kalan].map(k => Math.round(k * 100))); }
  assert.equal(r('Örnek Beton').kalan, 6000030); assert.equal(r('Örnek Beton').durum, 'borclu');
  assert.equal(r('Örnek Vinç').durum, 'fazla'); assert.equal(r('Usta A').durum, 'kapali'); assert.equal(r('Usta A').kalan, -1429);   // fark gizlenmez
  assert.equal(r('Usta B').durum, 'isYok'); assert.equal(r('Ortak Gider').durum, 'gider'); assert.equal(r('Ortak Gider').kalan, 0);
  assert.equal(M.cariTablosu(veri, { birlestir: true }).find(x => x.ad === 'Usta B').odenen, 1600000);
  assert.equal(M.cariTablosu(veri, { santiyeId: 's2' }).length, 1);
});
test('ön muhasebe: süzme, sıralama; borç ile fazla ödeme birbirini götürmez', () => {
  const l = M.cariTablosu(veri);
  assert.deepEqual(M.suzSirala(l, { ara: 'vinç' }).map(r => r.ad), ['Örnek Vinç']);
  assert.equal(M.suzSirala(l, { sira: ['kalan', -1] })[0].ad, 'Örnek Beton'); assert.equal(M.suzSirala(l, { sira: ['ad', 1] })[0].ad, 'Ortak Gider');
  assert.equal(M.suzSirala(l, { durum: 'isYok' }).length, 2);
  const t = M.toplamlar(l); assert.equal(t.borcumuz, 6000030); assert.equal(t.fazla, 1500000 + 1429 + 1600000); assert.equal(t.borcumuz - t.fazla, t.kalan);
});
test('ön muhasebe kontrol: eksik fatura, yazılmamış iş, iki şantiyede aynı ödeme, çift ödeme, tekrar eden fatura no', () => {
  const k = M.kontroller(veri), tur = t => k.filter(x => x.tur === t);
  assert.deepEqual(tur('fatura').map(x => [x.ad, x.tutar]), [['Örnek Vinç', 1500000]]); assert.equal(tur('fazla').length, 0);   // fazla ödeme yalnız eksik faturadan: tek satır
  assert.equal(tur('isYok').length, 2); assert.equal(tur('ikiSantiye').length, 1); assert.match(tur('ikiSantiye')[0].metin, /Örnek Site.*Deneme Konutları/); assert.equal(tur('cift').length, 0); assert.equal(tur('faturaNo').length, 0);
  assert.equal(tur('bilgi').reduce((a, x) => a + x.tutar, 0), 1600000);
  const k2 = M.kontroller({ ...veri, hareketler: [...hareketler, h('bet', 'odeme', 90000, { fatura_turu: 'resmi', odeme_turu: 'eft' }), h('bet', 'borc', 1000, { aciklama: 'Fatura ORN001', fatura_turu: 'resmi' })] });
  assert.equal(k2.find(x => x.tur === 'cift').tutar, 9000000); assert.match(k2.find(x => x.tur === 'faturaNo').metin, /^ORN001/);
  const k3 = M.kontroller({ ...veri, hareketler: [h('usta', 'borc', 50000, { santiye_id: 's2' }), h('usta', 'odeme', 50000)] });
  assert.match(k3.find(x => x.tur === 'isYok').metin, /Öbür şantiyedeki kaydıyla birlikte/);
  const iki = (a, b) => M.kontroller({ ...veri, hareketler: [h('og', 'pesin', 5000, a), h('duv', 'odeme', 5000, { santiye_id: 's2', ...b })] }).filter(x => x.tur === 'ikiSantiye').length;
  assert.equal(iki({ alan: 'Başka Biri' }, {}), 0); assert.equal(iki({ alan: 'usta b' }, {}), 1);   // yuvarlak tutar tek başına şüphe değildir
  const ayni = (a, b) => M.kontroller({ ...veri, hareketler: [h('bet', 'odeme', 5000, { aciklama: a }), h('bet', 'odeme', 5000, { aciklama: b })] }).filter(x => x.tur === 'cift').length;
  assert.equal(ayni('1. parsel', '2. parsel'), 0); assert.equal(ayni('avans', 'Avans'), 1); assert.equal(ayni('avans', null), 1);
  const mt = M.kontroller({ ...veri, hareketler: [h('usta', 'borc', 3000, { kategori: 'Hakediş', aciklama: 'Hakediş: Sıva 100 m2 × 30.00 TL' }), h('usta', 'borc', 2000, { kategori: 'Hakediş', aciklama: 'Hakediş: Sıva 100 m2 × 20.00 TL' }), h('usta', 'borc', 2200, { kategori: 'Hakediş', aciklama: 'Hakediş: Sıva 110 m2 × 20.00 TL' })] }).filter(x => x.tur === 'metraj');
  assert.deepEqual(mt.map(x => x.tutar), [200000]); assert.match(mt[0].metin, /sıva 100 m2/);
  const [asg] = M.cariTablosu({ ...veri, hareketler: [h('usta', 'odeme', 700, { kaynak: 'bordro:1' })] }); assert.equal(asg.durum, 'gider'); assert.equal(M.toplamlar([asg]).fazla, 0);
  assert.deepEqual(M.kontroller({ ...veri, hareketler: [h('bet', 'borc', 10, { fatura_turu: 'resmi' }), h('bet', 'odeme', 10, { fatura_turu: 'resmi', odeme_turu: 'eft' })] }), []);
});
test('ön muhasebe: şantiye özeti kalem ve ödeyen toplamları ödenene eşit, vergi ayrı', () => {
  const [s] = M.santiyeOzeti({ ...veri, vergi: [{ santiye_id: 's1', odendi: true, ana_tutar: 100, gecikme: 5, komisyon: 1.5 }, { santiye_id: 's1', odendi: false, ana_tutar: 999 }] });
  assert.equal(s.ad, 'Örnek Site'); assert.equal(s.vergi, 10650);
  assert.equal(s.kalemler.reduce((a, k) => a + k.odenen, 0), s.odenen); assert.equal(s.odeyenler.reduce((a, k) => a + k.tutar, 0), s.odenen); assert.equal(s.odeyenler.find(x => x.ad === 'Ortak').tutar, 800000);
});
test('ön muhasebe: cevaplanmış soru paket yeniden yüklenince açılmaz', () => {
  const q = { santiye: 'Örnek Site', cari: 'Usta B', metin: 'Metraj nedir?' }, a = M.soruBirlestir([], [q]); a[0].cevap = '120 m2';
  const b = M.soruBirlestir(a, [q, { metin: 'Başka' }]); assert.equal(b.length, 2); assert.equal(b[0].cevap, '120 m2'); assert.equal(M.soruBirlestir({ bozuk: 1 }, [q]).length, 1);
});

const an = i => `arsiv:${'0123456789abcdef'}#${i}`;
const kayit = (i, cari, satir, x = {}) => ({ tablo: 'cari_hareketleri', santiye: 'Örnek Site', cari, arsiv: an(i), satir, ...x });
const paket = () => ({ tur: 'cari-paketi', surum: 1, ad: 'Deneme', cariler: [{ ad: 'Yeni Usta', tur: 'taseron', brans: 'Sıva' }], sorular: [], kayitlar: [
  kayit(1, 'Yeni Usta', { tarih: '2031-07-01', tur: 'borc', tutar: 500.25 }), kayit(2, 'YENİ USTA', { tarih: '2031-07-02', tur: 'odeme', tutar: 200 }),
  kayit(3, 'Örnek Beton', { tarih: '2031-03-01', tur: 'odeme', tutar: 90000 }), kayit(4, 'Yeni Usta', { tarih: '2031-07-03', tur: 'odeme', tutar: 10 }, { sor: 'Kime ait?' }),
  { tablo: 'bordro', santiye: 'Üçüncü Şantiye', cari: 'Yeni Usta', arsiv: an(5), satir: { ay: '2031-07', ad: 'Usta C', asgari_tutar: 100, durum: 'odendi', odeme_tarihi: '2031-08-05' } },
  { tablo: 'yapi_denetim', santiye: 'Örnek Site', cari: 'Denetim', arsiv: an(6), satir: { kayit_turu: 'odeme', tutar: 70, tarih: '2031-07-04' } },
  { tablo: 'vergi_odemeleri', santiye: 'Örnek Site', arsiv: an(7), satir: { tur: 'kdv', vade: '2031-07-26', ana_tutar: 40, gecikme: 0, komisyon: 0, odendi: true, odeme_tarihi: '2031-07-26' } }] });
const site = { santiyeler, cariler, cari_hareketleri: hareketler };

test('cari paketi: bozuk, tanınmayan alanlı, IBAN taşıyan paket alınmaz', () => {
  const oku = d => { const p = paket(); d(p); return P.paketOku(JSON.stringify(p)); };
  assert.ok(oku(() => {}).paket); assert.ok(P.paketOku('{').hata); assert.ok(oku(p => { p.tur = 'x'; }).hata);
  assert.match(oku(p => { p.kayitlar[0].satir.user_id = 'x'; }).hata, /user_id/); assert.match(oku(p => { p.kayitlar[1].arsiv = an(1); }).hata, /anahtar/);
  assert.match(oku(p => { p.kayitlar[0].satir.tutar = 0; }).hata, /tutar/); assert.match(oku(p => { p.kayitlar[0].satir.tarih = '31.11.2031'; }).hata, /tarih/);
  assert.match(oku(p => { p.kayitlar[0].satir.aciklama = 'TR' + '0'.repeat(24); }).hata, /IBAN/); assert.match(oku(p => { delete p.kayitlar[0].cari; }).hata, /cari/);
});
test('cari paketi: yalnız yeni kayıt seçili gelir; özet, açılacaklar ve yazılacak satırlar', () => {
  const p = P.paketOku(JSON.stringify(paket())).paket, l = P.paketDurumu(p, site);
  assert.deepEqual(l.map(k => k.durum), ['yeni', 'yeni', 'benzer', 'sor', 'yeni', 'yeni', 'yeni']); assert.match(l[2].neden, /Örnek Site, Örnek Beton/);
  const a = P.acilacaklar(l, p, site); assert.deepEqual(a.santiyeler, [{ ad: 'Üçüncü Şantiye' }]); assert.deepEqual(a.cariler, [{ ad: 'Yeni Usta', tur: 'taseron', brans: 'Sıva' }, { ad: 'Denetim' }]);
  const o = P.paketOzeti(l); assert.equal(o.adet, 5); assert.equal(o.cariler.find(r => r.cari === 'Yeni Usta' && r.santiye === 'Örnek Site').is, 50025); assert.equal(o.cariler.find(r => r.santiye === 'Üçüncü Şantiye').odenen, 10000);
  assert.throws(() => P.yazilacak(l, site), /açılamadı/);
  const s2 = { ...site, santiyeler: [...santiyeler, { id: 's3', ad: 'Üçüncü Şantiye' }], cariler: [...cariler, { id: 'yu', ad: 'Yeni Usta' }, { id: 'yd', ad: 'Denetim' }] }, y = Object.fromEntries(P.yazilacak(l, s2));
  assert.deepEqual(y.cari_hareketleri.map(x => [x.cari_id, x.santiye_id, x.arsiv_anahtar]), [['yu', 's1', an(1)], ['yu', 's1', an(2)]]); assert.equal(y.bordro[0].cari_id, 'yu');
  assert.ok(!('arsiv_anahtar' in y.yapi_denetim[0])); assert.ok(!('cari_id' in y.vergi_odemeleri[0]));
});
test('cari paketi: ikinci yüklemede yazılmış kayıt yeniden yazılmaz', () => {
  const p = P.paketOku(JSON.stringify(paket())).paket, s2 = { santiyeler: [...santiyeler, { id: 's3', ad: 'Üçüncü Şantiye' }], cariler: [...cariler, { id: 'yu', ad: 'Yeni Usta' }, { id: 'yd', ad: 'Denetim' }] };
  const yaz = Object.fromEntries(P.yazilacak(P.paketDurumu(p, site), s2)), l = P.paketDurumu(p, { ...s2, ...yaz, cari_hareketleri: [...hareketler, ...yaz.cari_hareketleri] });
  assert.deepEqual(l.map(k => k.durum), ['aktarilmis', 'aktarilmis', 'benzer', 'sor', 'aktarilmis', 'aktarilmis', 'aktarilmis']); assert.deepEqual(P.yazilacak(l, s2), []);
});
