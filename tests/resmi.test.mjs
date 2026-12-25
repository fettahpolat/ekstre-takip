import test from 'node:test';
import assert from 'node:assert/strict';
import { rsmIsGunuEkle, nakitAsimlari, eldenUcret, belgeFarki, tevkifatKontrol, tevkifatSiniri, belgesizIs, isKarsiligi, ciftBorcSuphesi } from '../js/resmi.js';
import { cariyeYaz } from '../js/fatura-islem.js';
import { maliyetKdv } from '../js/butce.js';
import { denetle } from '../js/denetim.js';

const n = (tarih, tutar, ek = {}) => ({ tarih, tutar, tur: 'odeme', odeme_turu: 'nakit', cari_id: 'c1', santiye_id: 's1', ...ek });
test('nakit sınırı: tam sınır serbest, aynı gün toplanır, gün ve kişi karışmaz', () => {
  assert.equal(nakitAsimlari([n('2026-12-01', 30000)], { bugun: '2026-12-02' }).length, 0);
  assert.equal(nakitAsimlari([n('2026-12-01', 20000), n('2026-12-02', 20000), n('2026-12-01', 20000, { cari_id: 'c2' }), n('2026-12-01', 50000, { odeme_turu: 'eft' })], { bugun: '2026-12-02' }).length, 0);
  const [x, ...diger] = nakitAsimlari([n('2026-12-04', 10000), n('2026-12-04', 10000, { tur: 'pesin' }), n('2026-12-04', 10000.01, { santiye_id: 's2' })], { bugun: '2026-12-11' });
  assert.equal(diger.length, 0);
  assert.deepEqual([x.toplam, x.adet, x.ceza, x.bildirimSon, x.bildirilebilir], [30000.01, 3, 35000, '2026-12-11', true]);   // cuma + 5 iş günü = sonraki cuma
  assert.equal(nakitAsimlari([n('2026-12-04', 500000)], { bugun: '2026-12-12' })[0].bildirilebilir, false);
  assert.equal(nakitAsimlari([n('2026-12-04', 500000)], { bugun: '2026-12-12' })[0].ceza, 50000);
  assert.equal(nakitAsimlari([n('2026-12-04', 40000, { tur: 'tahsilat' })], { bugun: '2026-12-05' })[0].bildirilebilir, false);   // bildirim koruması yalnız ödeyene
  assert.equal(rsmIsGunuEkle('2026-12-05', 1), '2026-12-07');
});
test('elden ücret yalnız personelin nakit ödemesidir', () => {
  const c = [{ id: 'c1', tur: 'personel' }, { id: 'c2', tur: 'taseron' }];
  assert.deepEqual(eldenUcret([n('2026-11-05', 1000), n('2026-11-20', 500), n('2026-11-20', 9, { cari_id: 'c2' }), n('2026-11-21', 9, { odeme_turu: 'eft' })], c), [{ ay: '2026-11', kisi: 1, toplam: 1500 }]);
});

const cariler = [{ id: 'c1', ad: 'Kalıpçı', tur: 'taseron' }, { id: 'c9', ad: 'Vergi', tur: 'kurum' }];
const hak = { id: 'h1', cari_id: 'c1', santiye_id: 's1', tarih: '2026-11-01', tur: 'borc', kategori: 'Hakediş', tutar: 100000, kaynak: 'hakedis:1' };
const fat = (ek = {}) => ({ id: 'f1', yon: 'gelen', durum: 'dosya', cari_id: 'c1', santiye_id: 's1', fatura_no: 'DEN1', tarih: '2026-11-20', para_birimi: 'TRY', kdv: 20000, tevkifat: 8000, toplam: 120000, odenecek: 112000, ...ek });
test('belge farkı: 100.000 iş, 40.000 faturalı, 28.000 bordrolu, 32.000 eksik', () => {
  const b = belgeFarki({ cariler, faturalar: [fat({ durum: 'islendi', is_karsiligi: 40000 })], hareketler: [hak, { ...hak, id: 'b', tur: 'odeme', kategori: 'Asgari ücret', kaynak: 'bordro:1', tutar: 28000 }, { ...hak, cari_id: 'c9' }] });
  assert.equal(b.satirlar.length, 1);
  const x = b.satirlar[0]; assert.deepEqual([x.is, x.faturali, x.bordro, x.eksik, x.oran], [100000, 40000, 28000, 32000, 68]);
  // Bordro kalan işten fazla olamaz; gayri resmi iş belgesizdir
  const y = belgeFarki({ cariler, hareketler: [{ ...hak, tutar: 10000 }, { ...hak, tur: 'odeme', kaynak: 'bordro:2', tutar: 28000 }, { ...hak, tur: 'pesin', kategori: 'Nalbur', fatura_turu: 'slip', tutar: 500 }] }).toplam;
  assert.deepEqual([y.is, y.bordro, y.fis, y.eksik], [10500, 10000, 500, 0]);
});
test('tevkifat: yapı denetim 9/10; taşeronda iş toplamı 5 milyona varınca 4/10', () => {
  const l = tevkifatKontrol([fat({ tevkifat: 0, toplam: 3000000 }), fat({ id: 'f2', tevkifat: 0, toplam: 2000000 }), fat({ id: 'f3', cari_id: 'x', tevkifat: 0, karsi_unvan: 'ÖRNEK YAPI DENETİM LTD' }), fat({ id: 'f4', cari_id: 'x', tevkifat: 0 })], cariler);
  assert.deepEqual(l.map(x => [x.fatura.id, x.pay]).sort(), [['f1', 4], ['f2', 4], ['f3', 9]]);
  assert.equal(tevkifatKontrol([fat({ tevkifat: 0, toplam: 4999999 })], cariler).length, 0);
});
test('tevkifat alt sınırı: yapı denetimde toplam sınırı aşmıyorsa uyarı yok; bölmek ve okunmamış tutar susturmaz', () => {
  const yd = (toplam, ek = {}) => fat({ cari_id: null, karsi_unvan: 'ÖRNEK YAPI DENETİM LTD', tevkifat: 0, toplam, ...ek }), say = (...l) => tevkifatKontrol(l, cariler).length;
  assert.deepEqual([say(yd(9000)), say(yd(12000)), say(yd(12000.01))], [0, 0, 1]);
  assert.equal(say(yd(7500), yd(7500, { id: 'f2' })), 2);                                  // bölünmüş iş
  assert.equal(say(yd(7500, { tarih: '2025-12-30' }), yd(7500, { id: 'f2', tarih: '2026-01-05' })), 2);   // yıl değişse de aynı iş
  assert.equal(say(yd(7500), yd(7500, { id: 'f2', santiye_id: 's2' })), 0);
  assert.equal(say(yd(7500), yd(7500, { id: 'f2', karsi_unvan: 'BAŞKA YAPI DENETİM AŞ' })), 0);
  assert.deepEqual([say(yd(null)), say(yd(7500), yd(null, { id: 'f2', tevkifat: null, kdv: null }))], [1, 1]);
  assert.deepEqual(['2024-05-01', '2025-05-01', '2026-05-01', '2027-05-01'].map(tevkifatSiniri), [9900, 9900, 12000, 12000]);
});

function ortam() {
  const veri = { cariler, cari_hareketleri: [{ ...hak }], faturalar: [fat()], tesellum: [] };
  const S = { ekle: async (t, l) => l.map((x, i) => ({ id: `y${i}`, ...x })), guncelle: async () => {} };
  return { veri, S };
}
const pay = [{ santiye_id: 's1', tutar: 112000 }];
test('taşeron faturası: yazılı işin borcu ikinci kez yazılmaz', async () => {
  let c = ortam(); await assert.rejects(cariyeYaz(c, c.veri.faturalar[0], cariler[0], pay), /caride zaten yazılı/); assert.equal(c.veri.cari_hareketleri.length, 1);
  const f = c.veri.faturalar[0], k = isKarsiligi(f, belgesizIs(c.veri.cari_hareketleri, c.veri.faturalar, { cariId: 'c1', santiyeId: 's1', haricFatura: 'f1' }), true);
  assert.equal(k, 100000);
  await cariyeYaz(c, f, cariler[0], pay, k);
  assert.deepEqual([c.veri.cari_hareketleri[1].tutar, f.durum, f.is_karsiligi], [12000, 'islendi', 100000]);   // toplam borç 112.000
  assert.equal(belgesizIs(c.veri.cari_hareketleri, c.veri.faturalar, { cariId: 'c1', santiyeId: 's1' }), 0);
  assert.deepEqual(maliyetKdv({ hareketler: c.veri.cari_hareketleri, faturalar: c.veri.faturalar }, 's1'), { kdv: 12000, haric: 100000 });
  const konu = denetle({ ...c.veri }, '2026-12-24').map(x => x.baslik).join('|'); assert.doesNotMatch(konu, /tutmuyor|ikinci kez/);
  // Yarıda kalmış kayıt aynı seçimle yeniden denenirse ikinci satır açılmaz
  Object.assign(f, { durum: 'dosya', is_karsiligi: null }); await cariyeYaz(c, f, cariler[0], pay, k); assert.deepEqual([c.veri.cari_hareketleri.length, f.is_karsiligi], [2, 100000]);
});
test('taşeron faturası: KDV dahil anlaşma, yeni iş ve yazılandan büyük fatura', async () => {
  let c = ortam(); c.veri.cari_hareketleri[0].tutar = 112000; await cariyeYaz(c, c.veri.faturalar[0], cariler[0], pay, isKarsiligi(fat(), 112000, false)); assert.equal(c.veri.cari_hareketleri.length, 1); assert.equal(c.veri.faturalar[0].durum, 'islendi');
  c = ortam(); await cariyeYaz(c, c.veri.faturalar[0], cariler[0], pay, 0); assert.equal(c.veri.cari_hareketleri[1].tutar, 112000); assert.equal(ciftBorcSuphesi(c.veri.cari_hareketleri, c.veri.faturalar).length, 0);
  assert.equal(isKarsiligi(fat(), 60000, true), 60000);   // 60.000 yazılı: 52.000 borç eklenir
  c = ortam(); assert.equal(ciftBorcSuphesi([hak, { ...hak, id: 'z', fatura_id: 'f1', tutar: 112000 }], [fat({ durum: 'islendi' })]).length, 1);
});
test('denetim: nakit aşımı süresi içindeyse yüksek, yeni yılda eski rakam uyarısı', () => {
  const v = { cariler, cari_hareketleri: [n('2026-12-23', 40000)] };
  assert.equal(denetle(v, '2026-12-24').find(x => x.konu === 'nakit').seviye, 'yuksek');
  assert.ok(denetle(v, '2027-01-04').some(x => x.konu === 'mevzuat')); assert.ok(!denetle(v, '2026-12-24').some(x => x.konu === 'mevzuat'));
});
