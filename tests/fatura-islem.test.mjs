import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faturaHareketleri } from '../js/fatura.js';

const F = o => ({ id: 1, yon: 'gelen', fatura_no: 'G-1', tarih: '2026-01-15', odenecek: 100, para_birimi: 'TRY', tip: 'SATIS', ...o });
const H = o => ({ santiye_id: 10, cari_id: 5, fatura_id: 1, tarih: '2026-01-15', tur: 'borc', tutar: 100, aciklama: 'Fatura G-1', ek: {}, ...o });

test('faturaHareketleri: tek şantiye', () => assert.deepEqual(faturaHareketleri(F(), { cari_id: 5, paylar: [{ santiye_id: 10, tutar: 100 }] }), [H()]));

test('faturaHareketleri: iki şantiyeye kuruşu kuruşuna bölünür', () => {
  const s = { aciklama: 'Fatura G-1 · şantiye payı' };
  assert.deepEqual(faturaHareketleri(F({ odenecek: 0.3 }), { cari_id: 5, paylar: [{ santiye_id: 10, tutar: 0.1 }, { santiye_id: 20, tutar: 0.2 }] }), [H({ ...s, tutar: 0.1 }), H({ ...s, tutar: 0.2, santiye_id: 20 })]);
});

test('faturaHareketleri: giden iade satış yazılır', () => assert.deepEqual(faturaHareketleri(F({ yon: 'giden', tip: 'IADE' }), { cari_id: 5, paylar: [{ santiye_id: 10, tutar: 100 }] }), [H({ tur: 'satis', aciklama: 'Satış faturası G-1 (IADE)' })]));

test('faturaHareketleri: eksik veya tutmayan girdiyi yazmaz', () => {
  const p = (...l) => ({ cari_id: 5, paylar: l.map(([santiye_id, tutar]) => ({ santiye_id, tutar })) });
  for (const [f, o, m] of [[F({ para_birimi: 'USD' }), p([10, 100]), /USD/], [F({ odenecek: 0 }), p([10, 0]), /ödenecek/], [F({ tarih: null }), p([10, 100]), /tarihi/], [F(), { paylar: [{ santiye_id: 10, tutar: 100 }] }, /Cari/],
    [F(), p(), /Şantiye seçin/], [F(), p([null, 100]), /Şantiye seçin/], [F(), p([10, 50], [10, 50]), /iki kez/], [F(), p([10, -1]), /sıfırdan/], [F(), p([10, 50]), /eşit değil/]]) assert.throws(() => faturaHareketleri(f, o), m);
});
