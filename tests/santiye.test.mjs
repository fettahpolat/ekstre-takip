import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/santiye-hesap.js';

const H = [
  { id: 'a', santiye_id: 's1', cari_id: 'c1', tur: 'odeme', tutar: 1000, tarih: '2026-11-03', kategori: 'Yakıt', blok: 'A', odeyen: 'Germba', fatura_turu: 'resmi' },
  { id: 'b', santiye_id: 's1', cari_id: 'c2', tur: 'pesin', tutar: 250.5, tarih: '2026-11-10', kategori: 'Yemek', odeyen: 'Ali', fatura_turu: 'gayri_resmi' },
  { id: 'c', santiye_id: 's2', cari_id: 'c1', tur: 'odeme', tutar: 99, tarih: '2026-11-11', kategori: 'Yakıt', odeyen: 'germba' },
  { id: 'd', santiye_id: 's1', cari_id: 't1', tur: 'borc', tutar: 54000, tarih: '2026-11-30', kaynak: 'hakedis:1' },
  { id: 'e', santiye_id: 's1', cari_id: 't1', tur: 'borc', tutar: 12000, tarih: '2026-11-30', kaynak: 'yevmiye:s1:t1:2026-11' },
  { id: 'f', santiye_id: 's1', cari_id: 't1', tur: 'odeme', tutar: 22104.67, tarih: '2026-12-05', kaynak: 'bordro:9' },
  { id: 'g', santiye_id: 's1', cari_id: 't1', tur: 'odeme', tutar: 20000, tarih: '2026-12-06', odeyen: 'Veli', fatura_turu: 'gayri_resmi' },
];

test('ortak gider: kategori, ödeyen ve resmi ayrımı', () => {
  const o = S.ortakGider(H, { santiyeId: 's1' });
  assert.equal(o.toplam, 1250.5);
  assert.equal(o.resmi, 1000);
  assert.equal(o.resmiDisi, 250.5);
  assert.deepEqual(o.kategori.map(k => k.ad), ['Yakıt', 'Yemek']);
  assert.equal(o.odeyen.find(x => x.ad === 'Ali').tutar, 250.5);
  assert.equal(S.ortakGider(H, { ay: '2026-12' }).toplam, 0);
});

test('virman: Germba dışındaki ödeyenler kişi başına toplanır', () => {
  const v = S.virmanlar(H);
  assert.deepEqual(v.map(x => [x.kisi, x.tutar]), [['Veli', 20000], ['Ali', 250.5]]);
  assert.equal(S.germbaMi('GERMBA'), true);
  assert.equal(S.germbaMi(''), true);
});

test('hakediş tutarı ve doğrulama', () => {
  assert.equal(S.hakedisTutari({ metraj: 120, birim_fiyat: 450 }), 5400000);
  assert.equal(S.hakedisTutari({ metraj: 12.5, birim_fiyat: 33.33 }), 41663);
  assert.equal(S.dogrulaHakedis({ santiye_id: 's', cari_id: 'c', tarih: '2026-11-30', kalem: 'Sıva', metraj: 1, birim_fiyat: 2, birim: 'm2' }).length, 0);
  assert.equal(S.dogrulaHakedis({ birim: 'litre' }).length, 7);
});

test('taşeron özeti: hakediş + yevmiye − asgari − ödeme', () => {
  const t = S.taseronOzet(H, { cariId: 't1' });
  assert.equal(t.hakedis, 54000);
  assert.equal(t.yevmiye, 12000);
  assert.equal(t.asgari, 22104.67);
  assert.equal(t.odeme, 20000);
  assert.equal(t.kalan, 23895.33);
});

test('yevmiye: taşeron ekibinin aylık puantajı ve işlenecekler', () => {
  const isciler = [{ id: 'i1', cari_id: 't1' }, { id: 'i2', cari_id: 't1' }, { id: 'i3' }];
  const p = [
    { isci_id: 'i1', santiye_id: 's1', tarih: '2026-11-02', yevmiye: 1, gunluk_ucret: 1500 },
    { isci_id: 'i2', santiye_id: 's1', tarih: '2026-11-02', yevmiye: 1, gunluk_ucret: 1500, fazla_mesai: 2, mesai_ucret: 250 },
    { isci_id: 'i3', santiye_id: 's1', tarih: '2026-11-02', yevmiye: 1, gunluk_ucret: 1500 },
    { isci_id: 'i1', santiye_id: 's1', tarih: '2026-12-02', yevmiye: 1, gunluk_ucret: 1500 },
  ];
  const o = S.yevmiyeOzet(p, isciler, { cariId: 't1', santiyeId: 's1', ay: '2026-11' });
  assert.deepEqual(o, { gun: 2, tutar: 3500, isci: 2, satir: 2 });
  const l = S.islenecekYevmiyeler(p, isciler, [], { bugun: '2026-12-16' });
  assert.deepEqual(l.map(x => [x.ay, x.tutar, x.islenen]), [['2026-11', 3500, null]]);
  const islendi = [{ id: 'h', kaynak: S.yevmiyeKaynak('s1', 't1', '2026-11'), tutar: 3500 }];
  assert.equal(S.islenecekYevmiyeler(p, isciler, islendi, { bugun: '2026-12-16' }).length, 0);
  const degisti = [{ id: 'h', kaynak: S.yevmiyeKaynak('s1', 't1', '2026-11'), tutar: 3000 }];
  assert.equal(S.islenecekYevmiyeler(p, isciler, degisti, { bugun: '2026-12-16' })[0].islenen, 3000);
});

test('asgari bordro: doğrulama ve günlük SGK maliyeti', () => {
  const tam = { santiye_id: 's', ay: '2026-11', ad: 'Ahmet', asgari_tutar: 22104.67, sgk_gun: 30, cari_id: 't1' };
  assert.equal(S.dogrulaBordro(tam).length, 0);
  assert.ok(S.dogrulaBordro({ ...tam, durum: 'odendi' }).some(e => /ödeme tarihi/.test(e)));
  assert.ok(S.dogrulaBordro({ ...tam, ay: '11/2026' }).length);
  const o = S.bordroOzet([{ ...tam, sgk_tutar: 9000, durum: 'odendi', odeme_tarihi: '2026-12-05' }, { ...tam, ad: 'Mehmet', sgk_gun: 15, sgk_tutar: 4500 }]);
  assert.equal(o.kisi, 2);
  assert.equal(o.odenen, 22104.67);
  assert.equal(o.bekleyen, 22104.67);
  assert.equal(o.gunlukSgk, 300);
});

test('proje kümülatifi: cari başına kalan ve gayri resmi ödeme', () => {
  const k = S.projeKumulatif(H, [{ id: 't1', ad: 'Sıvacı Hasan', tur: 'taseron' }], 's1');
  const t = k.satir.find(s => s.cariId === 't1');
  assert.equal(t.cari, 'Sıvacı Hasan');
  assert.equal(t.kalan, 23895.33);
  assert.equal(t.gayriResmi, 20000);
  assert.equal(k.toplam.borc, 66000 + 250.5);
});

test('cari kartı: ödeme sınıfları, aylık asgari ve hakediş kalemleri', () => {
  const bordro = [
    { santiye_id: 's1', cari_id: 't1', ay: '2026-11', ad: 'B kişi', asgari_tutar: 11052.33, sgk_gun: 30, durum: 'odendi', odeme_tarihi: '2026-12-05' },
    { santiye_id: 's1', cari_id: 't1', ay: '2026-11', ad: 'A kişi', asgari_tutar: 11052.34, sgk_gun: 30, durum: 'odendi', odeme_tarihi: '2026-12-05' },
    { santiye_id: 's1', cari_id: 't1', ay: '2026-12', ad: 'A kişi', asgari_tutar: 11000, sgk_gun: 15, durum: 'bekliyor' },
    { santiye_id: 's2', cari_id: 't1', ay: '2026-12', ad: 'C kişi', asgari_tutar: 5000, durum: 'bekliyor' },
    { santiye_id: 's1', cari_id: 'x', ay: '2026-12', ad: 'D', asgari_tutar: 1, durum: 'bekliyor' },
  ];
  const hak = [
    { santiye_id: 's1', cari_id: 't1', tarih: '2026-11-30', kalem: 'İç sıva', birim: 'm2', metraj: 100, birim_fiyat: 300 },
    { santiye_id: 's1', cari_id: 't1', tarih: '2026-12-10', kalem: 'iç sıva ', birim: 'm2', metraj: 80.5, birim_fiyat: 300 },
    { santiye_id: 's1', cari_id: 't1', tarih: '2026-12-11', kalem: 'Kartonpiyer', birim: 'mtul', metraj: 10, birim_fiyat: 50 },
  ];
  const k = S.cariKarti({ hareketler: H, bordro, hakedisler: hak }, { cariId: 't1', santiyeId: 's1' });
  assert.deepEqual(k.odemeSinif, { asgari: 22104.67, resmi: 0, gayri_resmi: 20000, slip: 0, belirsiz: 0 });
  assert.equal(k.odemeler[0].id, 'g');
  assert.equal(k.ozet.kalan, 54000 + 12000 - 22104.67 - 20000);
  assert.deepEqual(k.asgariAylik.map(a => [a.ay, a.kisi, a.toplam, a.odenen, a.bekleyen]), [['2026-12', 1, 11000, 0, 11000], ['2026-11', 2, 22104.67, 22104.67, 0]]);
  assert.deepEqual(k.asgariAylik[1].tarihler, ['2026-12-05']);
  assert.equal(k.asgariAylik[1].satirlar[0].ad, 'A kişi');
  assert.deepEqual(k.hakedisKalem.map(x => [x.kalem, x.birim, x.metraj, x.tutar]), [['İç sıva', 'm2', 180.5, 54150], ['Kartonpiyer', 'mtul', 10, 500]]);
  assert.deepEqual(k.santiyeler.sort(), ['s1', 's2']);
  const t = S.cariKarti({ hareketler: H, bordro, hakedisler: hak }, { cariId: 't1' });
  assert.equal(t.asgariAylik[0].kisi, 2);
  assert.equal(S.odemeSinifi({ fatura_turu: 'slip' }), 'slip');
  assert.equal(S.odemeSinifi({}), 'belirsiz');
});
