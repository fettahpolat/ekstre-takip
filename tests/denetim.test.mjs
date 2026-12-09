import test from 'node:test';
import assert from 'node:assert/strict';
import { denetle, denetimMetni, sonKesim } from '../js/denetim.js';

test('sonKesim', () => {
  assert.equal(sonKesim(1, '2026-12-09'), '2026-12-01');
  assert.equal(sonKesim(15, '2026-12-09'), '2026-11-15');
  assert.equal(sonKesim(31, '2027-02-28'), '2027-02-28');
  assert.equal(sonKesim(20, '2027-01-05'), '2026-12-20');
});
test('denetle: bulgular ve sıralama', () => {
  const v = {
    hesaplar: [{ id: 'H', tur: 'kart', banka: 'Yapı Kredi', ad: 'Kart', son4: '0042', kesim_gunu: 1, aktif: true }, { id: 'H2', tur: 'kart', banka: 'B', ad: 'K', kesim_gunu: 1, aktif: true }],
    ekstreler: [{ hesap_id: 'H2', donem: '2026-12' }],
    gelen_kutusu: [{ durum: 'onay_bekliyor', olusturma: '2026-12-01T10:00:00Z' }, { durum: 'islendi' }],
    postalar: [{ seviye: 'supheli', tarih: '2026-12-08T09:00:00Z', gonderen_adres: 'a@b.com', konu: 'Hesap', guvenlik: { nedenler: ['IBAN / hesap değişikliği bildiriyor'] } },
      { seviye: 'tehlikeli', tarih: '2026-12-09T01:00:00Z', gonderen_adres: 'k@x.ru', konu: 'Fatura' }],
    islemler: [{ hesap_id: 'H', tarih: '2026-12-02', alici: 'Market', tutar: 100 }, { hesap_id: 'H', tarih: '2026-12-02', alici: 'market ', tutar: 100 },
      { hesap_id: 'H', tarih: '2026-12-03', alici: 'Demir', tutar: 500, sahip: 'germba' }, { hesap_id: 'H', tarih: '2026-12-03', alici: 'Beton', tutar: 300, santiye_id: 'S', cari_id: 'C', cari_tur: 'odeme', sahip: 'germba' }],
    santiyeler: [{ id: 'S', ad: 'Belen Sarımazı' }], cariler: [{ id: 'C', ad: 'Beton Ltd' }],
    cari_hareketleri: [{ santiye_id: 'S', cari_id: 'C', tur: 'borc', tutar: 100 }],
    para_hareketleri: [{ tarih: '2026-12-05', nasil: 'havale' }, { tarih: '2026-12-05', nasil: 'nakit' }],
    asistan_onerileri: [{ durum: 'bekliyor', baslik: 'Faiz farkı' }], gelistirme_istekleri: [{ durum: 'acik', baslik: 'Garanti ekstresi' }],
  };
  const b = denetle(v, '2026-12-09');
  const basliklar = b.map(x => `${x.seviye}:${x.konu}`);
  assert.deepEqual(basliklar, ['yuksek:ekstre', 'yuksek:posta', 'orta:aktarim', 'orta:posta', 'orta:mukerrer', 'orta:cari', 'bilgi:santiye', 'bilgi:belge', 'bilgi:asistan', 'bilgi:gelistirme']);
  assert.match(b[0].baslik, /Yapı Kredi Kart •0042: 2026-12 ekstresi girilmemiş/);
  assert.match(b.find(x => x.konu === 'cari').baslik, /Beton Ltd \(Belen Sarımazı\): işten 200,00 TL fazla/);
  assert.match(b.find(x => x.konu === 'santiye').ayrinti, /500,00 TL/);
  const m = denetimMetni(b, '2026-12-09');
  assert.match(m, /^🧾 Günlük denetim \(09\.12\.2026\): 10 bulgu/);
  assert.match(denetimMetni([], '2026-12-09'), /sorun bulunmadı/);
});
