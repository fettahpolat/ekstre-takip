import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/finans-hesap.js';

test('çek özeti: açık çekler, yaklaşan ve geçmiş vadeler', () => {
  const c = [
    { id: 1, yon: 'verilen', santiye_id: 's1', tutar: 100000, vade: '2026-12-20', durum: 'portfoy' },
    { id: 2, yon: 'verilen', santiye_id: 's1', tutar: 50000, vade: '2026-12-10', durum: 'portfoy' },
    { id: 3, yon: 'alinan', santiye_id: 's1', tutar: 300000, vade: '2027-01-15', durum: 'portfoy' },
    { id: 4, yon: 'alinan', santiye_id: 's1', tutar: 20000, vade: '2026-12-01', durum: 'ciro', ciro_santiye_id: 's2' },
    { id: 5, yon: 'verilen', santiye_id: 's1', tutar: 7000, vade: '2026-11-01', durum: 'odendi' },
  ];
  const o = F.cekOzet(c, { bugun: '2026-12-16' });
  assert.equal(o.verilenAcik, 150000);
  assert.equal(o.alinanPortfoy, 300000);
  assert.equal(o.ciro, 20000);
  assert.deepEqual(o.yaklasan.map(x => x.id), [1]);
  assert.deepEqual(o.gecmis.map(x => x.id), [2]);
  assert.equal(F.cekOzet(c, { bugun: '2026-12-16', santiyeId: 's2' }).ciro, 20000);
  assert.deepEqual(F.cekVadeTakvimi(c), [{ ay: '2026-12', verilen: 150000, alinan: 0 }, { ay: '2027-01', verilen: 0, alinan: 300000 }]);
});

test('çek doğrulama', () => {
  assert.deepEqual(F.dogrulaCek({ yon: 'verilen', santiye_id: 's', cari_id: 'c', tutar: 10, tarih: '2026-12-01', vade: '2027-01-01', durum: 'portfoy' }), []);
  assert.ok(F.dogrulaCek({ yon: 'verilen', santiye_id: 's', cari_id: 'c', tutar: 10, tarih: '2026-12-01', vade: '2026-11-01', durum: 'ciro' }).length >= 2);
});

test('taksit planı: kuruş farkı son taksite, ay sonu kayması', () => {
  const p = F.taksitPlani({ toplam: 1000, adet: 3, ilkVade: '2027-01-31' });
  assert.deepEqual(p.map(x => x.vade), ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.deepEqual(p.map(x => x.tutar), [333.33, 333.33, 333.34]);
  assert.throws(() => F.taksitPlani({ toplam: 1000, adet: 0, ilkVade: '2027-01-01' }));
});

test('vergi planı: 7440 ayın 25i, 6183 ay sonu', () => {
  const a = F.vergiPlani({ tur: 'yapilandirma_7440', ilkAy: '2026-11', adet: 3, tutar: 12500 });
  assert.deepEqual(a.map(x => x.vade), ['2026-11-25', '2026-12-25', '2027-01-25']);
  assert.equal(a[2].taksit_no, 3); assert.equal(a[2].taksit_sayisi, 3);
  const b = F.vergiPlani({ tur: 'tecil_6183', ilkAy: '2027-01', adet: 2, tutar: 900 });
  assert.deepEqual(b.map(x => x.vade), ['2027-01-31', '2027-02-28']);
});

test('vergi özeti: gecikme ve komisyon toplama dahil', () => {
  const l = [
    { vade: '2026-12-10', ana_tutar: 1000, gecikme: 25.5, komisyon: 4.5, odendi: false },
    { vade: '2026-12-20', ana_tutar: 2000, odendi: false },
    { vade: '2026-11-25', ana_tutar: 500, odendi: true, odeme_tarihi: '2026-11-25' },
  ];
  const o = F.vergiOzet(l, { bugun: '2026-12-16' });
  assert.equal(o.bekleyen, 3030);
  assert.equal(o.gecmis.length, 1); assert.equal(o.yaklasan.length, 1);
  assert.equal(o.odenenBuYil, 500);
  assert.deepEqual(o.aylik, [{ ay: '2026-11', tutar: 500, odenen: 500 }, { ay: '2026-12', tutar: 3030, odenen: 0 }]);
});

test('daire durumu: karşılıksız çekle ödenen taksit ödenmemiş sayılır', () => {
  const d = { id: 'd1', santiye_id: 's1', tur: 'satis', bedel: 2500000 };
  const t = [
    { id: 't1', daire_id: 'd1', vade: '2026-11-01', tutar: 500000, odendi: true, hesaba_gecti: true },
    { id: 't2', daire_id: 'd1', vade: '2026-12-01', tutar: 300000, odendi: true, cek_id: 'c1' },
    { id: 't3', daire_id: 'd1', vade: '2026-12-10', tutar: 400000, odendi: false },
  ];
  const s = F.daireDurumu(d, t, [{ id: 'c1', durum: 'portfoy' }]);
  assert.equal(s.odenen, 800000); assert.equal(s.kalan, 1700000); assert.equal(s.plansiz, 1300000); assert.equal(s.hesabaGecmedi, 1);
  assert.equal(F.daireDurumu(d, t, [{ id: 'c1', durum: 'karsiliksiz' }]).odenen, 500000);
  assert.deepEqual(F.gecikenTaksitler([d], t, '2026-12-16').map(x => [x.id, x.gecikme]), [['t3', 6]]);
  const oz = F.daireOzet([d, { id: 'd2', santiye_id: 's1', tur: 'germba' }], t, [], 's1');
  assert.deepEqual([oz.toplam, oz.satis, oz.germba, oz.kalan], [2, 1, 1, 1700000]);
  assert.ok(F.dogrulaDaire({ santiye_id: 's1', daire_no: '5', tur: 'satis' }).length === 1);
});
