import test from 'node:test';
import assert from 'node:assert/strict';
import { butceDurumu, hakedisIcmali, maliyetKalemi } from '../js/butce.js';
import { nakitAkisi, nakitKalemleri } from '../js/nakit.js';
import { ayKontrol, ayOzeti, kapaliMi, kapanmamisAylar, mutabakat } from '../js/ay-kapanis.js';
import { santiyeIsleri } from '../js/santiye-isler.js';
import { denetle } from '../js/denetim.js';

const cariler = [{ id: 'k', ad: 'Usta', tur: 'taseron', brans: 'Kalıpçı' }, { id: 'b', ad: 'Beton', tur: 'tedarikci' }, { id: 'm', ad: 'Alıcı', tur: 'musteri' }];
const H = o => ({ santiye_id: 's1', cari_id: 'k', tarih: '2026-11-10', tutar: 100, ...o });

test('bütçe: iş ve mal maliyettir, ödeme değildir; kalemler harf farkına bakmadan eşleşir', () => {
  const r = butceDurumu({ cariler,
    butce: [{ id: 'x1', santiye_id: 's1', tur: 'gider', kalem: 'KALIPÇI', tutar: '100.05' }, { id: 'x2', santiye_id: 's1', tur: 'gider', kalem: 'Demir', tutar: 50 }, { id: 'x3', santiye_id: 's1', tur: 'gelir', kalem: 'Daire satışı', tutar: 1000 }, { id: 'x4', santiye_id: 's2', tur: 'gider', kalem: 'Demir', tutar: 9 }],
    hareketler: [H({ tur: 'borc', kategori: 'Hakediş', tutar: '100.10' }), H({ tur: 'odeme', tutar: 500 }), H({ tur: 'pesin', cari_id: 'b', tutar: '0.20' }), H({ tur: 'borc', santiye_id: 's2', tutar: 999 }), H({ tur: 'satis', cari_id: 'm', kaynak: 'daire:d1', tutar: 300 }), H({ tur: 'tahsilat', cari_id: 'm', tutar: 80 })],
    vergi: [{ santiye_id: 's1', tur: 'sgk_prim', ana_tutar: 10, gecikme: '0.10' }, { santiye_id: 's1', tur: 'kdv', ana_tutar: 70 }],
    daireler: [{ id: 'd1', santiye_id: 's1', tur: 'satis', bedel: 300 }, { id: 'd2', santiye_id: 's1', tur: 'satis', bedel: 200 }, { id: 'd3', santiye_id: 's2', tur: 'satis', bedel: 777 }, { id: 'd4', santiye_id: 's1', tur: 'germba', bedel: 5 }] }, 's1');
  assert.deepEqual(r.gider.map(x => [x.kalem, x.butce, x.gerceklesen, x.kalan, x.durum]), [['KALIPÇI', 100.05, 100.1, -0.05, 'asildi'], ['SGK ve vergi', null, 10.1, null, 'butcesiz'], ['Malzeme', null, 0.2, null, 'butcesiz'], ['Demir', 50, 0, 50, 'normal']]);
  assert.deepEqual(r.giderToplam, { butce: 150.05, gerceklesen: 110.4, tahmini: 160.4 });
  assert.deepEqual(r.gelir, { butce: 1000, satis: 500, tahsil: 80, tahmini: 1000 });   // yazılmış daire iki kez sayılmaz
  assert.deepEqual(r.sonuc, { bugune: 389.6, tahmini: 839.6 });
  assert.deepEqual(r.isiGirilmemis, [{ cariId: 'k', ad: 'Usta', fazla: 399.9 }]);
  assert.equal(maliyetKalemi({ kategori: 'Yakıt' }, cariler[1]), 'Yakıt');
  assert.equal(maliyetKalemi({ cari_id: 'faiz' }), 'Banka ve faiz gideri');
  assert.deepEqual(butceDurumu({}, 's1').sonuc, { bugune: 0, tahmini: 0 });
});

test('hakediş icmali: teminat borçtan düşmez, ödenebilecekten düşer; iade edilince serbest kalır', () => {
  const hk = [{ id: 1, santiye_id: 's1', cari_id: 'k', tarih: '2026-11-02', metraj: '10.5', birim_fiyat: '100', teminat_orani: 10 }, { id: 2, santiye_id: 's1', cari_id: 'k', tarih: '2026-10-02', metraj: 1, birim_fiyat: 100, teminat_orani: 5, teminat_iade: '2026-12-01' }, { id: 3, santiye_id: 's2', cari_id: 'k', tarih: '2026-10-02', metraj: 1, birim_fiyat: 100 }];
  const r = hakedisIcmali({ hakedisler: hk, hareketler: [H({ tur: 'borc', kaynak: 'hakedis:1', tutar: 1050 }), H({ tur: 'borc', kategori: 'Yevmiye', tutar: 50 }), H({ tur: 'odeme', tutar: 400 })] }, { cariId: 'k', santiyeId: 's1' });
  assert.deepEqual(r.satirlar.map(x => [x.id, x.tutar, x.teminat, x.iade]), [[2, 100, 5, true], [1, 1050, 105, false]]);
  assert.deepEqual([r.isToplam, r.digerIs, r.brut, r.odenen, r.teminat, r.serbest, r.odenecek], [1150, 50, 1200, 400, 105, 5, 695]);
});

const V = { cariler,
  cekler: [{ durum: 'portfoy', yon: 'verilen', tutar: '1000.10', vade: '2026-12-25', cari_id: 'b', santiye_id: 's1' }, { durum: 'odendi', yon: 'verilen', tutar: 9, vade: '2026-12-25', santiye_id: 's1' }, { durum: 'portfoy', yon: 'alinan', tutar: 500, vade: '2027-01-02', santiye_id: 's2' }],
  daireler: [{ id: 'd1', daire_no: '5', cari_id: 'm', santiye_id: 's1' }], taksitler: [{ daire_id: 'd1', vade: '2026-12-20', tutar: 300 }, { daire_id: 'd1', vade: '2026-12-30', tutar: 300, cek_id: 'c' }, { daire_id: 'd1', vade: '2026-12-29', tutar: '0.20' }],
  vergi_odemeleri: [{ vade: '2026-12-31', ana_tutar: '100.10', gecikme: '0.20', tur: 'sgk_prim', santiye_id: 's1' }, { vade: '2026-12-31', ana_tutar: 50, tur: 'kdv', santiye_id: null }, { vade: '2026-12-31', ana_tutar: 50, odendi: true }],
  abonelikler: [{ id: 'a1', ad: 'Elektrik', santiye_id: 's1', tahmini_tutar: 40 }], abonelik_odemeleri: [{ abonelik_id: 'a1', son_odeme: '2026-12-23', tutar: null }],
  bordro: [{ santiye_id: 's1', ay: '2027-02', asgari_tutar: '10.10' }, { santiye_id: 's1', ay: '2027-02', asgari_tutar: '10.20' }, { santiye_id: 's1', ay: '2027-02', asgari_tutar: 99, durum: 'odendi' }],
  kartlar: [{ tarih: '2026-12-28', tutar: 200, ad: 'Kart' }] };

test('nakit akışı: vadeler haftalara dağılır, geciken çıkış bakiyeden düşer, geciken giriş katılmaz', () => {
  const l = nakitKalemleri(V);
  assert.equal(l.length, 9);
  assert.deepEqual(l.find(x => x.tur === 'Asgari ücret'), { tarih: '2027-02-28', yon: 'cikis', tutar: 20.3, tur: 'Asgari ücret', ad: '2027-02 bordrosu (2 kişi)', santiyeId: 's1', sayfa: 'bordro' });
  assert.equal(l[0].ad, 'Alıcı · daire 5');
  assert.ok(nakitKalemleri(V, { santiyeId: 's1' }).every(x => x.santiyeId === 's1'));
  const a = nakitAkisi(l, { bugun: '2026-12-23', hafta: 3, mevcut: 1000 });
  assert.deepEqual(a.gecikmis, { giris: 300, cikis: 0, adet: 1 });
  assert.deepEqual(a.haftalar.map(h => [h.bas, h.bit, h.giris, h.cikis, h.bakiye]), [['2026-12-23', '2026-12-29', 0.2, 1240.1, -239.9], ['2026-12-30', '2027-01-05', 500, 150.3, 109.8], ['2027-01-06', '2027-01-12', 0, 0, 109.8]]);
  assert.deepEqual([a.enDusuk, a.acik, a.sonrasi], [{ bas: '2026-12-23', bakiye: -239.9 }, '2026-12-23', { giris: 0, cikis: 20.3 }]);
  assert.equal(nakitAkisi([{ tarih: '2026-12-01', yon: 'cikis', tutar: 0.1 }, { tarih: '2026-12-02', yon: 'cikis', tutar: 0.2 }], { bugun: '2026-12-23', hafta: 1, mevcut: 0 }).haftalar[0].bakiye, -0.3);
  const b = nakitAkisi(l, { bugun: '2026-12-23' });
  assert.deepEqual([b.haftalar.length, b.haftalar[0].bakiye, b.enDusuk, b.acik], [12, null, null, null]);
  assert.deepEqual(nakitKalemleri({}), []);
});

test('ay kapanışı: yalnız o şantiye ve ayın eksikleri', () => {
  const s = { santiye_id: 's1' }, v = { bordro: [{ ...s, ay: '2026-11', durum: 'bekliyor' }, { santiye_id: 's2', ay: '2026-11', durum: 'bekliyor' }, { ...s, ay: '2026-10', durum: 'odendi' }],
    cekler: [{ ...s, durum: 'portfoy', vade: '2026-11-30' }, { ...s, durum: 'portfoy', vade: '2026-12-30' }], faturalar: [{ ...s, durum: 'dosya', tarih: '2026-11-03' }, { ...s, durum: 'islendi', tarih: '2026-11-03' }, { ...s, durum: 'bildirim', bildirim_tarihi: '2026-11-04' }],
    abonelikler: [{ id: 'a', ...s }, { id: 'b', santiye_id: 's2' }], abonelik_odemeleri: [{ abonelik_id: 'a', donem: '2026-11' }, { abonelik_id: 'b', donem: '2026-11' }], tesellum: [{ ...s, tarih: '2026-11-05' }, { ...s, tarih: '2026-11-05', cariye_yaz: true }],
    cari_hareketleri: [H({ tur: 'odeme' }), H({ tur: 'odeme', kaynak: 'cek:1' }), H({ tur: 'borc', tutar: '0.10' }), H({ tur: 'borc', tarih: '2026-09-01', tutar: '0.20' }), H({ tur: 'borc', tarih: '2026-12-01' })] };
  assert.deepEqual(ayKontrol(v, { santiyeId: 's1', ay: '2026-11', yevmiye: [{ santiyeId: 's1', ay: '2026-11' }, { santiyeId: 's2', ay: '2026-11' }] }).map(x => [x.anahtar, x.sayi]),
    [['bordro', 1], ['yevmiye', 1], ['prim', 1], ['cek', 1], ['fatura', 2], ['sabit', 1], ['tesellum', 1], ['belgesiz', 1]]);
  assert.ok(ayKontrol({}, { santiyeId: 's1', ay: '2026-11' }).every(x => x.tamam));
  assert.deepEqual(ayOzeti(v, { santiyeId: 's1', ay: '2026-11' }), { is: 0.1, odeme: 200, satis: 0, tahsilat: 0, kalan: -199.7, adet: 3 });
  assert.deepEqual(kapanmamisAylar({ ...v, ay_kapanislari: [{ ...s, ay: '2026-10' }] }, { santiyeId: 's1', bugun: '2026-12-23' }), ['2026-09', '2026-11']);
  assert.equal(kapaliMi([{ ...s, ay: '2026-11' }], 's1', '2026-11-30'), true);
  assert.equal(kapaliMi([{ ...s, ay: '2026-11' }], 's2', '2026-11-30'), false);
});

test('mutabakat: devir, ara hareketler ve bakiye; gayri resmi ödeme de düşülür', () => {
  const r = mutabakat([H({ tur: 'borc', tarih: '2026-10-01', tutar: 1000 }), H({ tur: 'odeme', tarih: '2026-11-01', tutar: 300, fatura_turu: 'resmi' }), H({ tur: 'odeme', tarih: '2026-11-02', tutar: 200, fatura_turu: 'gayri_resmi' }), H({ tur: 'odeme', tarih: '2026-12-30' })], { cariId: 'k', bas: '2026-11-01', bit: '2026-11-30' });
  assert.deepEqual([r.devir, r.satirlar.length, r.satirlar[0].bakiye, r.odeme, r.bakiye, r.gayriResmi], [1000, 2, 700, 500, 500, 1]);
});

test('bekleyen iş ve denetim: aşılan bütçe ve açık kalan ay; 019 yapılmamış veritabanında çıkmaz', () => {
  const v = { cariler, santiyeler: [{ id: 's1', ad: 'Deneme' }], cari_hareketleri: [H({ tur: 'borc', kategori: 'Hakediş', tutar: 200 })], butce_kalemleri: [{ id: 'b', santiye_id: 's1', tur: 'gider', kalem: 'Kalıpçı', tutar: 150 }], ay_kapanislari: [{ santiye_id: 's1', ay: '2026-10' }] };
  const l = w => santiyeIsleri({ ...w, v18Yok: true }, 's1', '2026-12-23').map(x => x.sekme);
  assert.deepEqual(l(v), ['butce', 'ayKapanis']);
  assert.deepEqual(l({ ...v, v19Yok: true }), []);
  const k = (w, b) => denetle(w, b).filter(x => x.konu === 'kapanis').length;
  assert.deepEqual([k(v, '2026-12-23'), k(v, '2026-12-05'), k({ ...v, ay_kapanislari: [] }, '2026-12-23')], [1, 0, 0]);
});

test('Maliyetteki KDV: faturada payı kadar, tevkifat düşülür, gayri resmi kayıtta yok', async () => {
  const { maliyetKdv } = await import('../js/butce.js');
  const b = (tutar, ek) => ({ santiye_id: 's', tur: 'borc', tutar, ...ek });
  const faturalar = [{ id: 'f', matrah: 100, kdv: 20, odenecek: 120 }, { id: 't', matrah: 100, kdv: 20, tevkifat: 8, odenecek: 112 }];
  assert.deepEqual(maliyetKdv({ faturalar, hareketler: [b(60, { fatura_id: 'f' }), b(112, { fatura_id: 't' }), b(110, { kdv_orani: 10 }), b(120, { kdv_orani: 20, fatura_turu: 'gayri_resmi' }), b(50), { ...b(99), tur: 'odeme' }, { ...b(120, { fatura_id: 'f' }), santiye_id: 'x' }] }, 's'),
    { kdv: 32, haric: 420 });
});
