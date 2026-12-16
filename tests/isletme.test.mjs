import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../js/isletme-hesap.js';
import { ortakGider } from '../js/santiye-hesap.js';

test('10 günlük dönem: 01-10, 11-20, 21-ay sonu', () => {
  assert.deepEqual(I.onGunDonemi('2026-12-05'), { kod: '2026-12-1', no: 1, ay: '2026-12', bas: '2026-12-01', bit: '2026-12-10', ad: '01-10.12.2026' });
  assert.equal(I.onGunDonemi('2026-12-20').kod, '2026-12-2');
  assert.equal(I.onGunDonemi('2026-02-21').bit, '2026-02-28');
  assert.equal(I.onGunDonemi('2028-02-25').bit, '2028-02-29');
  assert.equal(I.oncekiDonem('2026-12-16').kod, '2026-12-1');
  assert.equal(I.oncekiDonem('2027-01-03').kod, '2026-12-3');
});

test('KDV dahil tutardan matrah ve KDV', () => {
  assert.deepEqual(I.kdvAyir(1200, 20), { matrah: 1000, kdv: 200, toplam: 1200 });
  assert.deepEqual(I.kdvAyir(110, 10), { matrah: 100, kdv: 10, toplam: 110 });
  assert.deepEqual(I.kdvAyir(101, 1), { matrah: 100, kdv: 1, toplam: 101 });
  assert.deepEqual(I.kdvAyir(500, 0), { matrah: 500, kdv: 0, toplam: 500 });
  const k = I.kdvAyir(99.99, 20);
  assert.equal(Math.round((k.matrah + k.kdv) * 100), 9999);
});

test('masraf listesi: oranlara göre, akaryakıt ayrı, gayri resmi ve otomatik satır yok, eksik oran uyarısı', () => {
  const h = [
    { santiye_id: 's1', tarih: '2026-12-02', tur: 'pesin', tutar: 1200, kategori: 'Nalbur', fatura_turu: 'slip', kdv_orani: 20 },
    { santiye_id: 's1', tarih: '2026-12-03', tur: 'pesin', tutar: 110, kategori: 'Yemek', fatura_turu: 'slip', kdv_orani: 10 },
    { santiye_id: 's1', tarih: '2026-12-04', tur: 'pesin', tutar: 2400, kategori: 'Yakıt', fatura_turu: 'slip', kdv_orani: 20, litre: 50 },
    { santiye_id: 's1', tarih: '2026-12-04', tur: 'pesin', tutar: 1200, kategori: 'Yakıt', fatura_turu: 'resmi', kdv_orani: 20, litre: 25.5 },
    { santiye_id: 's1', tarih: '2026-12-05', tur: 'pesin', tutar: 999, kategori: 'Diğer', fatura_turu: 'gayri_resmi', kdv_orani: 20 },
    { santiye_id: 's1', tarih: '2026-12-06', tur: 'pesin', tutar: 300, kategori: 'Kırtasiye', fatura_turu: 'slip' },
    { santiye_id: 's1', tarih: '2026-12-07', tur: 'pesin', tutar: 4210, kategori: 'Elektrik ve su', fatura_turu: 'resmi', kdv_orani: 20, kaynak: 'abonelik:x' },
    { santiye_id: 's1', tarih: '2026-12-12', tur: 'pesin', tutar: 500, kategori: 'Nalbur', fatura_turu: 'slip', kdv_orani: 20 },
    { santiye_id: 's2', tarih: '2026-12-02', tur: 'pesin', tutar: 600, kategori: 'Nalbur', fatura_turu: 'slip', kdv_orani: 20 },
  ];
  const m = I.masrafListesi(h, { donemKod: '2026-12-1', santiyeId: 's1' });
  assert.deepEqual(m.oranlar.map(o => [o.oran, o.adet, o.matrah, o.kdv]), [[10, 1, 100, 10], [20, 1, 1000, 200]]);
  assert.equal(m.akaryakit.adet, 2);
  assert.equal(m.akaryakit.litre, 75.5);
  assert.equal(m.akaryakit.kdv, 600);
  assert.equal(m.eksik.length, 1);
  assert.equal(m.toplam, 1200 + 110 + 2400 + 1200);
  assert.equal(I.masrafListesi(h, { donemKod: '2026-12-1' }).adet, 5);
});

test('tesellüm: faturasız girişler ve malzeme toplamı', () => {
  const t = [
    { santiye_id: 's1', cari_id: 'c1', tarih: '2026-11-01', malzeme: 'C30 beton', miktar: 40, birim: 'm3', tutar: 100000 },
    { santiye_id: 's1', cari_id: 'c1', tarih: '2026-12-10', malzeme: 'c30 Beton ', miktar: 20.5, birim: 'm3', tutar: 51250, fatura_id: 'f1' },
    { santiye_id: 's1', cari_id: 'c2', tarih: '2026-12-11', malzeme: 'Çimento', miktar: 100, birim: 'torba', tutar: null },
  ];
  const o = I.tesellumOzet(t, { santiyeId: 's1', bugun: '2026-12-16' });
  assert.equal(o.toplam, 151250);
  assert.equal(o.faturasiz.length, 2);
  assert.equal(o.eskiFaturasiz.length, 1);
  assert.deepEqual(o.malzeme[0], { malzeme: 'C30 beton', birim: 'm3', miktar: 60.5, tutar: 151250, adet: 2 });
  assert.equal(I.tesellumTutari({ miktar: 40, birim_fiyat: 2500 }), 100000);
  assert.equal(I.tesellumTutari({ miktar: 3, birim_fiyat: 0.333 }), 1);
  assert.deepEqual(I.dogrulaTesellum({ santiye_id: 's', cari_id: 'c', tarih: 'x', malzeme: 'a', miktar: 1, cariye_yaz: true }), ['Cariye yazmak için tutar girin.']);
});

test('banka dağıtımı: bekleyenler, öneri ve mükerrer uyarısı', () => {
  const para = [
    { id: 1, tarih: '2026-12-10', tutar: 45000, kim: 'germba', kime: 'satici', ne_icin: 'germba_alim', taraf: 'VITAL BETON A.Ş.' },
    { id: 2, tarih: '2026-11-01', tutar: 30000, kim: 'germba', kime: 'satici', ne_icin: 'germba_alim', taraf: 'Vital Beton A.Ş.', cari_id: 'c1', santiye_id: 's1', cari_yon: 'odeme' },
    { id: 3, tarih: '2026-12-11', tutar: 5000, kim: 'siz', kime: 'kart', ne_icin: 'kart_borcu' },
    { id: 4, tarih: '2026-12-12', tutar: 800, kim: 'germba', kime: 'satici', ne_icin: 'germba_alim', taraf: 'Yıldız Nalbur', cari_yok: true },
    { id: 5, tarih: '2026-10-01', tutar: 900, kim: 'germba', kime: 'satici', ne_icin: 'germba_alim', taraf: 'Eski' },
    { id: 6, tarih: '2026-12-13', tutar: 250000, kim: 'diger', kime: 'siz', ne_icin: 'diger', taraf: 'Ahmet Alıcı' },
  ];
  assert.deepEqual(I.dagitilacaklar(para, { bugun: '2026-12-16' }).map(p => p.id), [6, 1]);
  assert.deepEqual(I.bankaOneri(para[0], para, []), { cari_id: 'c1', santiye_id: 's1', cari_yon: 'odeme', neden: 'Aynı karşı tarafa daha önce bu cari seçilmiş.' });
  const cariler = [{ id: 'k1', ad: 'Ahmet Alıcı (A blok 5)' }, { id: 'k2', ad: 'Mehmet' }];
  const o = I.bankaOneri(para[5], para, cariler);
  assert.equal(o.cari_id, 'k1');
  assert.equal(o.cari_yon, 'tahsilat');
  const h = [{ cari_id: 'c1', tur: 'odeme', tutar: 45000, tarih: '2026-12-08' }, { cari_id: 'c1', tur: 'odeme', tutar: 45000, tarih: '2026-12-01' }, { cari_id: 'c1', tur: 'odeme', tutar: 45000, tarih: '2026-12-10', kaynak: 'banka:1' }];
  assert.equal(I.muhtemelMukerrer(para[0], h, 'c1').length, 1);
});

test('faiz dağılımı: kart faizi dönem harcamasına, ek hesap faizi son 31 gün kullanımına göre', () => {
  const ekstreler = [
    { hesap_id: 'k', kesim_tarihi: '2026-11-15', gercek_faiz: 0 },
    { hesap_id: 'k', kesim_tarihi: '2026-12-15', gercek_faiz: 800, gercek_kkdf: 120, gercek_bsmv: 80, gercek_ucret: 0 },
  ];
  const islemler = [
    { hesap_id: 'k', tarih: '2026-11-20', tutar: 30000, santiye_id: 's1' },
    { hesap_id: 'k', tarih: '2026-12-01', tutar: 10000, santiye_id: 's2' },
    { hesap_id: 'k', tarih: '2026-11-10', tutar: 99999, santiye_id: 's2' },
    { hesap_id: 'k', tarih: '2026-12-02', tutar: 500 },
  ];
  const kmh = [
    { hesap_id: 'e', tarih: '2026-11-20', tip: 'kullanim', tutar: 80000, santiye_id: 's1' },
    { hesap_id: 'e', tarih: '2026-11-25', tip: 'kullanim', tutar: 20000 },
    { hesap_id: 'e', tarih: '2026-12-01', tip: 'faiz', tutar: 1000, kkdf: 150, bsmv: 50 },
    { hesap_id: 'e', tarih: '2026-12-02', tip: 'faiz', tutar: 10 },
  ];
  const d = I.faizDagilimi({ ekstreler, islemler, kmh });
  const kart = d.satirlar.find(s => s.kaynak === 'kart');
  assert.equal(kart.faiz, 1000);
  assert.deepEqual(kart.dagilim, [{ santiye_id: 's1', tutar: 750 }, { santiye_id: 's2', tutar: 250 }]);
  assert.deepEqual(d.santiye.find(s => s.santiye_id === 's1'), { santiye_id: 's1', tutar: 750 + 1200 + 10 });
  assert.equal(d.toplam, 2210);
  assert.equal(d.dagitilamayan, 0);
  const b = I.faizDagilimi({ ekstreler: [{ hesap_id: 'k', kesim_tarihi: '2026-12-15', gercek_faiz: 100 }] });
  assert.equal(b.dagitilamayan, 100);
  const u = I.faizDagilimi({ islemler: [{ hesap_id: 'k', tarih: '2026-12-01', tutar: 1, santiye_id: 'a' }, { hesap_id: 'k', tarih: '2026-12-01', tutar: 1, santiye_id: 'b' }, { hesap_id: 'k', tarih: '2026-12-01', tutar: 1, santiye_id: 'c' }], ekstreler: [{ hesap_id: 'k', kesim_tarihi: '2026-12-15', gercek_faiz: 100 }] });
  assert.equal(u.santiye.reduce((t, s) => t + Math.round(s.tutar * 100), 0), 10000);
});

test('yapı denetim özeti: sözleşme, ödenen, resmi / gayri resmi, kalan', () => {
  const y = [
    { santiye_id: 's1', cari_id: 'y1', kayit_turu: 'sozlesme', tutar: 300000, yibf_no: '123' },
    { santiye_id: 's1', cari_id: 'y1', kayit_turu: 'odeme', tutar: 50000, fatura_turu: 'gayri_resmi' },
    { santiye_id: 's1', cari_id: 'y1', kayit_turu: 'odeme', tutar: 100000, fatura_turu: 'resmi' },
    { santiye_id: 's1', cari_id: 'z1', kayit_turu: 'sozlesme', tutar: 80000, zemin_iyilestirme: true },
  ];
  const o = I.ydOzet(y, { santiyeId: 's1' });
  const a = o.find(x => x.cari_id === 'y1');
  assert.deepEqual([a.sozlesme, a.odenen, a.resmi, a.gayriResmi, a.kalan, a.yibf], [300000, 150000, 100000, 50000, 150000, '123']);
  assert.equal(o.find(x => x.cari_id === 'z1').zemin, true);
});

test('ortaklık hesabı: pay, kendi ödediği, avans, fark', () => {
  const cariler = [{ id: 'o1', ad: 'Süleyman Alçın' }, { id: 'o2', ad: 'Germba' }];
  const ortak = [{ santiye_id: 's1', cari_id: 'o1', pay: 40 }, { santiye_id: 's1', cari_id: 'o2', pay: 50 }];
  const h = [
    { santiye_id: 's1', cari_id: 'x', tur: 'pesin', tutar: 60000, kategori: 'Yakıt', odeyen: 'Germba' },
    { santiye_id: 's1', cari_id: 'x', tur: 'pesin', tutar: 40000, kategori: 'Nalbur', odeyen: 'süleyman alçın' },
    { santiye_id: 's1', cari_id: 'o1', tur: 'odeme', tutar: 10000, odeyen: 'Germba' },
    { santiye_id: 's1', cari_id: 'x', tur: 'borc', tutar: 1, kategori: 'Malzeme', kaynak: 'tesellum:1' },
  ];
  const r = I.ortaklikHesabi(ortak, h, cariler, 's1');
  assert.equal(r.gider, 100000);
  const s = r.satirlar.find(x => x.cari_id === 'o1');
  assert.deepEqual([s.payTutar, s.odedigi, s.avans, s.fark], [40000, 40000, 10000, -10000]);
  assert.equal(r.payUyari, 'Payların toplamı %90; %100 olmalı.');
});

test('sözleşme özeti: bedel aşımı ve süre', () => {
  const s = { cari_id: 'c1', santiye_id: 's1', bedel: 100000, bitis: '2026-12-01', durum: 'aktif' };
  const h = [{ cari_id: 'c1', santiye_id: 's1', tur: 'borc', tutar: 120000 }, { cari_id: 'c1', santiye_id: 's1', tur: 'odeme', tutar: 50000 }, { cari_id: 'c1', santiye_id: 's2', tur: 'borc', tutar: 9 }];
  assert.deepEqual(I.sozlesmeOzet(s, h, '2026-12-16'), { borc: 120000, odenen: 50000, kalanBedel: -20000, asim: true, sureDoldu: true });
});

test('sabit aylık ödemeler: ay kayıtları, yaklaşan ve geciken', () => {
  const a = [{ id: 'a1', son_odeme_gunu: 31, tahmini_tutar: 4000, aktif: true }, { id: 'a2', son_odeme_gunu: 18, tahmini_tutar: 15000 }, { id: 'a3', aktif: false, son_odeme_gunu: 5 }];
  const yeni = I.abonelikAyiOlustur(a, [{ abonelik_id: 'a2', donem: '2026-11' }], '2027-02');
  assert.deepEqual(yeni.map(x => [x.abonelik_id, x.son_odeme, x.tutar]), [['a1', '2027-02-28', 4000], ['a2', '2027-02-18', 15000]]);
  const o = [
    { abonelik_id: 'a1', donem: '2026-12', son_odeme: '2026-12-31', tutar: 4100 },
    { abonelik_id: 'a2', donem: '2026-12', son_odeme: '2026-12-18', tutar: 15000 },
    { abonelik_id: 'a2', donem: '2026-11', son_odeme: '2026-11-18', tutar: 15000 },
    { abonelik_id: 'a3', donem: '2026-11', son_odeme: '2026-11-05', tutar: 1 },
    { abonelik_id: 'a1', donem: '2026-11', son_odeme: '2026-11-30', tutar: 3900, odendi: true },
  ];
  const d = I.abonelikDurumu(a, o, { bugun: '2026-12-16' });
  assert.deepEqual(d.yaklasan.map(x => x.son_odeme), ['2026-12-18']);
  assert.deepEqual(d.geciken.map(x => x.son_odeme), ['2026-11-18']);
  assert.equal(d.buAyEksik, 0);
  assert.equal(d.aylikTahmini, 19000);
  assert.equal(d.acikToplam, 34100);
});

test('ortak gider: ödenen sabit ödemeler sayılır, diğer otomatik satırlar sayılmaz', () => {
  const h = [
    { santiye_id: 's1', tur: 'pesin', tutar: 100, kategori: 'Yakıt' },
    { santiye_id: 's1', tur: 'pesin', tutar: 4210, kategori: 'Elektrik ve su', kaynak: 'abonelik:1' },
    { santiye_id: 's1', tur: 'borc', tutar: 999, kategori: 'Malzeme', kaynak: 'tesellum:1' },
  ];
  assert.equal(ortakGider(h, { santiyeId: 's1' }).toplam, 4310);
});
