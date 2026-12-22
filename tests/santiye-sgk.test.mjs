import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../js/santiye-sgk.js';

test('asgari işçilik: m² × birim maliyet × oranın %75i, kuruşla', () => {
  const r = K.iscilikHesabi({ alan_m2: 2000, birim_maliyet: 21050, iscilik_orani: 9, bildirilen_kazanc: 1000000 });
  assert.deepEqual(r, { uygulananOran: 6.75, gereken: 2841750, bildirilen: 1000000, fark: 1841750, yuzde: 35.2, durum: 'eksik' });
  assert.equal(K.iscilikHesabi({ alan_m2: 1000, birim_maliyet: 18200, iscilik_orani: 9, bildirilen_kazanc: 1228500 }).durum, 'yeterli');
  assert.deepEqual(K.iscilikHesabi({ alan_m2: 1000, birim_maliyet: 18200, iscilik_orani: 9, bildirilen_kazanc: 2000000 }).fark, 0);
  // bilgi eksikse rakam uydurulmaz
  const b = K.iscilikHesabi({ alan_m2: 1000, birim_maliyet: null, iscilik_orani: 9 });
  assert.deepEqual([b.durum, b.gereken, b.fark, b.yuzde], ['bilgi_eksik', null, null, null]);
  // veritabanından gelen metin sayılar ve küsuratlı alan
  assert.equal(K.iscilikHesabi({ alan_m2: '100.5', birim_maliyet: '19800.00', iscilik_orani: '9' }).gereken, 134318.25);
});

test('SGK takvimi: beyanname 26, prim ay sonu; hafta sonu ve tatil sonraki iş gününe kayar', () => {
  assert.deepEqual(K.sgkTakvimi('2026-11'), { beyan: '2026-12-28', odeme: '2026-12-31' });   // 26 Aralık 2026 cumartesi
  assert.deepEqual(K.sgkTakvimi('2026-12'), { beyan: '2027-01-26', odeme: '2027-02-01' });   // yıl geçişi, 31 Ocak pazar
  assert.equal(K.sgkTakvimi('2026-11', ['2026-12-28']).beyan, '2026-12-29');
});

const B = (o) => ({ santiye_id: 's1', cari_id: 'c1', brans: 'Kalıpçı', asgari_tutar: 100, sgk_gun: 30, sgk_tutar: 40, durum: 'bekliyor', giris: null, cikis: null, ...o });

test('personel listesi bordrodan çıkar: kişi başına tek satır', () => {
  const l = K.personelListesi([
    B({ ad: 'Usta Bir', ay: '2026-10', giris: '2026-10-05', sgk_gun: 26 }), B({ ad: ' usta  bir', ay: '2026-11', cikis: '2026-11-20', sgk_gun: 20 }),
    B({ ad: 'İşçi İki', ay: '2026-11' }), B({ ad: 'Başka', ay: '2026-11', santiye_id: 's2' }), B({ ad: 'Usta Bir', ay: '2026-11', cari_id: 'c2' }),
  ], 's1');
  assert.equal(l.length, 3);
  const u = l.find(x => x.cariId === 'c1' && x.ad === 'Usta Bir');
  assert.deepEqual(u, { ad: 'Usta Bir', cariId: 'c1', brans: 'Kalıpçı', giris: '2026-10-05', cikis: '2026-11-20', ilkAy: '2026-10', sonAy: '2026-11', gun: 46, calisiyor: false });
  assert.equal(l.find(x => x.ad === 'İşçi İki').calisiyor, true);
  // çıkıp yeniden giren kişi çalışıyor sayılır
  const y = K.personelListesi([B({ ad: 'A', ay: '2026-09', cikis: '2026-09-10' }), B({ ad: 'A', ay: '2026-11', giris: '2026-11-02' })], 's1')[0];
  assert.deepEqual([y.calisiyor, y.cikis, y.giris], [true, null, '2026-11-02']);
});

test('aylık SGK durumu: bordro ile prim ödemesi eşleşir, gecikme işaretlenir', () => {
  const bordro = [B({ ad: 'A', ay: '2026-10', durum: 'odendi' }), B({ ad: 'B', ay: '2026-10' }), B({ ad: 'A', ay: '2026-11' }), B({ ad: 'C', ay: '2026-11', santiye_id: 's2' })];
  const vergi = [{ santiye_id: 's1', tur: 'sgk_prim', donem: '2026-10', odendi: false, ana_tutar: 80 }, { santiye_id: 's2', tur: 'sgk_prim', donem: '2026-11', odendi: true, ana_tutar: 40 }, { santiye_id: 's1', tur: 'kdv', donem: '2026-11', odendi: true, ana_tutar: 1 }];
  const l = K.aylikSgk(bordro, vergi, { santiyeId: 's1', bugun: '2026-12-22' });
  assert.deepEqual(l.map(x => x.ay), ['2026-11', '2026-10']);
  assert.deepEqual(l[1], { ay: '2026-10', kisi: 2, gun: 60, asgari: 200, asgariBekleyen: 100, prim: 80, primDurum: 'bekliyor', beyan: '2026-11-26', odeme: '2026-11-30', gecikti: true });
  assert.deepEqual([l[0].kisi, l[0].primDurum, l[0].gecikti], [1, 'kayit_yok', false]);
  // taksitli primde hepsi ödenmeden "ödendi" denmez
  const p = K.aylikSgk(bordro, [{ santiye_id: 's1', tur: 'sgk_prim', donem: '2026-10', odendi: true }, { santiye_id: 's1', tur: 'sgk_prim', donem: '2026-10', odendi: false }], { santiyeId: 's1', bugun: '2026-12-22' });
  assert.equal(p[1].primDurum, 'bekliyor');
});

test('belge kontrol listesi: eksik zorunlu belgeler', () => {
  const r = K.belgeDurumu([{ kategori: 'yapi_ruhsati' }, { kategori: 'yapi_ruhsati' }, { kategori: 'diger' }]);
  assert.equal(r.find(x => x.kategori === 'yapi_ruhsati').adet, 2);
  assert.ok(r.filter(x => x.zorunlu).length >= 2);
  assert.ok(r.filter(x => x.zorunlu && !x.adet).some(x => x.kategori === 'isyeri_bildirgesi'));
  assert.ok(r.every(x => x.ad && K.BELGE_TURLERI[x.kategori]));
});
