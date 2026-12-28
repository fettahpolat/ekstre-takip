import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
const O = E.oranListesi();
const kart = (ek = {}) => ({ id: 'k', tur: 'kart', segment: 'bireysel', kesim_gunu: 5, son_odeme_farki: 10, limit_tutari: 80000, ayarlar: {}, ...ek });
const ekstre = { hesap_id: 'k', donem: '2026-09', kesim_tarihi: '2026-09-05', son_odeme_tarihi: '2026-09-15', donem_borcu: 20000, asgari_tutar: 4000 };
const calis = (odemeler, h = kart(), e = ekstre, bugun = '2026-11-30') =>
  E.kartFaizi({ hesap: h, ekstre: e, sonrakiKesim: '2026-10-05', odemeler, oranlar: O, bugun });

test('tam ödemede faiz yok', () => {
  const r = calis([{ tarih: '2026-09-15', tutar: 20000 }]);
  assert.equal(r.durum, 'tam'); assert.equal(r.toplam, 0);
});
test('asgari ödenince kalana akdi faiz, kesimden sonraki kesime (30 gün)', () => {
  const r = calis([{ tarih: '2026-09-15', tutar: 4000 }]);
  assert.equal(r.durum, 'asgari');
  assert.equal(r.faiz, 520);           // 16000 * %3,25 * 30/30
  assert.equal(r.kkdf, 78); assert.equal(r.bsmv, 78); assert.equal(r.toplam, 676);
});
test('hiç ödenmezse asgariye son ödemeden itibaren gecikme faizi', () => {
  const r = calis([]);
  assert.equal(r.durum, 'odenmedi');
  // 16000*3.25%*30/30 + 4000*3.25%*10/30 + 4000*3.55%*20/30
  // banka gibi üç parça ayrı yuvarlanır: 216,67 (20.000, 10 gün) + 346,67 (16.000, 20 gün) + 94,67 (gecikme)
  assert.equal(r.faiz, 658.01);
});
test('banka asgariye kesim-son ödeme arası akdi uygulamıyorsa', () => {
  const r = calis([], kart({ ayarlar: { asgariye_akdi: false } }));
  assert.equal(r.faiz, E.yuvarla(520 + 4000 * .0355 * 20 / 30));
});
test('eksik ödemede gecikme faizi yalnız asgarinin ödenmeyen kısmına', () => {
  const r = calis([{ tarih: '2026-09-14', tutar: 1000 }]);
  assert.equal(r.durum, 'eksik');
  assert.equal(r.faiz, E.yuvarla(520 + 3000 * .0325 * 10 / 30 + 3000 * .0355 * 20 / 30));
});
test('geç ödeme, ödeme gününden itibaren faizi durdurur', () => {
  const r = calis([{ tarih: '2026-09-25', tutar: 20000 }]);
  assert.equal(r.faiz, E.yuvarla(16000 * .0325 * 20 / 30 + 4000 * .0325 * 10 / 30 + 4000 * .0355 * 10 / 30));
});
test('ödeme günü faizli seçeneği bir gün ekler', () => {
  const a = calis([{ tarih: '2026-09-25', tutar: 20000 }]), b = calis([{ tarih: '2026-09-25', tutar: 20000 }], kart({ ayarlar: { odeme_gunu_faizli: true } }));
  assert.ok(b.faiz > a.faiz);
});
test('bugün dahil işleyen faiz', () => {
  const r = calis([{ tarih: '2026-09-15', tutar: 4000 }], kart(), ekstre, '2026-09-14');
  assert.equal(r.bugune.faiz, E.yuvarla(520 * 10 / 30)); // 5..14 Eylül = 10 gün
});
test('ay içinde oran değişince gün gün bölünür (1 Aralık)', () => {
  const e = { ...ekstre, donem: '2026-11', kesim_tarihi: '2026-11-15', son_odeme_tarihi: '2026-11-25' };
  const r = E.kartFaizi({ hesap: kart(), ekstre: e, sonrakiKesim: '2026-12-15', odemeler: [{ tarih: '2026-11-25', tutar: 4000 }], oranlar: O, bugun: '2026-12-31' });
  assert.equal(r.faiz, 506.4);   // 1 Aralık günü yeni oranla: 15 gün %3,25 + 15 gün %3,08
});
test('dilim dönem borcuna göre; ticari kart en üst dilim', () => {
  assert.equal(E.uygulananOran(kart(), O, '2026-06-01', 'alisveris', 29999).akdi, 3.25);
  assert.equal(E.uygulananOran(kart(), O, '2026-06-01', 'alisveris', 30000).akdi, 3.75);
  assert.equal(E.uygulananOran(kart(), O, '2026-06-01', 'alisveris', 200000).akdi, 4.25);
  assert.equal(E.uygulananOran(kart({ segment: 'ticari' }), O, '2026-06-01', 'alisveris', 100).akdi, 4.25);
});
test('banka oranı yasal azamiyi aşamaz', () => {
  const h = kart({ ayarlar: { akdi: 4.0 } });
  assert.equal(E.uygulananOran(h, O, '2026-06-01', 'alisveris', 100).akdi, 3.25);
  assert.equal(E.uygulananOran(h, O, '2026-06-01', 'alisveris', 200000).akdi, 4.0);
});
test('oran tablosundan eski tarih uyarı verir', () => {
  const e = { ...ekstre, donem: '2024-05', kesim_tarihi: '2024-05-05', son_odeme_tarihi: '2024-05-15' };
  const r = E.kartFaizi({ hesap: kart(), ekstre: e, sonrakiKesim: '2024-06-05', odemeler: [], oranlar: O, bugun: '2026-01-01' });
  assert.equal(r.oranYok, true);
});
test('ticari vergi: KKDF 0, BSMV 5', () => {
  assert.deepEqual(E.vergiEkle(kart({ segment: 'ticari' }), 1000), { faiz: 1000, kkdf: 0, bsmv: 50, toplam: 1050 });
});
test('asgari kademeleri: karar günü kesilen ekstrede eski oran; asgari, ödenmemiş faiz ve ücretten az olamaz', () => {
  assert.equal(E.asgariOrani('2026-10-01', 80000), 40); assert.equal(E.asgariOrani('2026-11-01', 80000), 20);
  assert.equal(E.asgariOrani('2026-12-01', 150000), 30); assert.equal(E.asgariOrani('2026-12-01', 200000), 30); assert.equal(E.asgariOrani('2026-12-01', 200001), 40);
  assert.equal(E.asgariOneri(kart(), 1000, '2026-12-05', 80000, 450), 450); assert.equal(E.asgariOneri(kart(), 300, '2026-12-05', 80000, 450), 300);
  assert.equal(E.asgariOneri(kart(), -50, '2026-12-05'), 0);
});
test('geç ödenen asgari: içindeki eski faiz ve ücrete gecikme işlemez, iade bakiyeyi kendi gününden düşürür', () => {
  const e = { ...ekstre, donem_borcu: 20000, asgari_tutar: 4000, faizsiz_tutar: 1000 };
  const r = E.kartFaizi({ hesap: kart(), ekstre: e, sonrakiKesim: '2026-10-05', odemeler: [{ tarih: '2026-09-17', tutar: 4000 }], iadeler: [{ tarih: '2026-09-25', tutar: -1000 }], oranlar: O, bugun: '2026-11-30' });
  // 19.000 × 10 gün = 205,83; (16.000 × 10 + 15.000 × 10) gün = 335,83; gecikme 3.000 × 2 gün = 7,10
  assert.equal(r.faiz, 548.76); assert.equal(r.gecikmeFaizi, 9.24); assert.equal(r.toplamOdenen, 4000);
});
test('kesim: cumartesi kuralı ve bankanın yazdığı sonraki tarihler', () => {
  const k = kart({ kesim_gunu: 1, ayarlar: { kesim_cumartesi: true } });
  assert.equal(E.sablonDonemi(k, '2026-08').kesim_tarihi, '2026-08-02'); assert.equal(E.sablonDonemi(k, '2026-11').kesim_tarihi, '2026-11-01');   // cumartesi / pazar
  const d = E.donemBilgisi(kart(), '2026-10', [{ ...ekstre, ek: { banka: { sonraki_kesim: '2026-10-06', sonraki_son_odeme: '2026-10-19' } } }]);
  assert.equal(d.kesim_tarihi, '2026-10-06'); assert.equal(d.son_odeme_tarihi, '2026-10-19'); assert.equal(d.girildi, false);
});
test('asgari önerisi eşik tarihi', () => {
  assert.equal(E.asgariOneri(kart(), 10000, '2026-09-05'), 4000);
  assert.equal(E.asgariOneri(kart(), 10000, '2026-10-05'), 2000);
});
test('son ödeme tatile gelirse sonraki iş günü', () => {
  assert.equal(E.sablonDonemi(kart(), '2026-08').son_odeme_tarihi, '2026-08-17'); // 15 Ağu cumartesi
});
test('ay sonu kesim günü', () => assert.equal(E.sablonDonemi(kart({ kesim_gunu: 31 }), '2027-02').kesim_tarihi, '2027-02-28'));

const kmh = { id: 'm', tur: 'kmh', segment: 'bireysel', ayarlar: {} };
const kh = (hareketler, bugun) => E.kmhHesabi({ hesap: kmh, hareketler: hareketler.map(x => ({ hesap_id: 'm', ...x })), oranlar: O, bugun });
test('ek hesap: hafta içi aynı gün kullan-öde 1 gün faiz', () => {
  const r = kh([{ tarih: '2026-09-08', tip: 'kullanim', tutar: 30000 }, { tarih: '2026-09-08', tip: 'yatan', tutar: 30000 }], '2026-09-20');
  assert.equal(r.donemler[0].faiz, E.yuvarla(30000 * .0425 / 30));
});
test('ek hesap: cumartesi kullan, cumartesi öde = cuma-pazartesi 3 gün', () => {
  const r = kh([{ tarih: '2026-09-12', tip: 'kullanim', tutar: 30000 }, { tarih: '2026-09-12', tip: 'yatan', tutar: 30000 }], '2026-09-20');
  assert.equal(r.donemler[0].borcGun, 3);
});
test('ek hesap: bugün dahil, açık borç', () => {
  const r = kh([{ tarih: '2026-11-27', tip: 'kullanim', tutar: 10000 }], '2026-11-29');
  assert.equal(r.acik.borcGun, 3); assert.equal(r.anapara, 10000);
});
test('ek hesap: ay son iş gününde yeni tahakkuk dönemi, gün kaybı/çifti yok', () => {
  const r = kh([{ tarih: '2026-09-01', tip: 'kullanim', tutar: 3000 }], '2026-11-15');
  assert.equal(r.donemler.reduce((t, d) => t + d.gun, 0), E.diffDays('2026-09-01', '2026-11-15') + 1);
  assert.equal(r.donemler[0].tahakkuk, '2026-09-30'); assert.equal(r.donemler[1].tahakkuk, '2026-10-30');
});
test('takvim: ödenmemiş asgari gecikmiş görünür', () => {
  const v = { hesaplar: [kart()], ekstreler: [{ ...ekstre, donem: '2026-11', kesim_tarihi: '2026-11-05', son_odeme_tarihi: '2026-11-16' }], odemeler: [], tatiller: [] };
  assert.ok(E.takvim(v, '2026-11-30').some(x => x.gecikmis));
});
test('faize esas olmayan tutarı ödeme önce kapatır', () => {
  const r = calis([{ tarih: '2026-09-15', tutar: 4000 }], kart(), { ...ekstre, faizsiz_tutar: 500 });
  assert.equal(r.faiz, 520);
  const y = calis([], kart(), { ...ekstre, faizsiz_tutar: 500, asgari_tutar: 0 });
  assert.equal(y.faiz, E.yuvarla(19500 * .0325));
});
test('ek hesap: kesilen faize faiz yürümez, yatan para önce faizi kapatır', () => {
  const r = kh([{ tarih: '2026-09-01', tip: 'kullanim', tutar: 10000 }, { tarih: '2026-09-30', tip: 'faiz', tutar: 100, kkdf: 15, bsmv: 15 },
    { tarih: '2026-10-05', tip: 'yatan', tutar: 1130 }], '2026-10-20');
  assert.equal(r.faizBorcu, 0); assert.equal(r.anapara, 9000);
  assert.equal(r.donemler[1].enYuksek, 10000);
});
test('ek hesap: artı bakiyeden kesilen faiz borç yazılmaz', () => {
  const r = kh([{ tarih: '2026-09-01', tip: 'yatan', tutar: 500 }, { tarih: '2026-09-30', tip: 'faiz', tutar: 100, kkdf: 15, bsmv: 15 }], '2026-10-02');
  assert.equal(r.alacak, 370); assert.equal(r.faizBorcu, 0);
});

test('2027 kart borcu dilimleri yalnız 1 Ocak 2027’den sonra uygulanır', async () => {
  const { uygulananOran, oranListesi } = await import('../js/engine.js');
  const o = (tarih, borc) => uygulananOran({ tur: 'kart', segment: 'bireysel' }, oranListesi(), tarih, 'alisveris', borc).akdi;
  assert.deepEqual([o('2026-12-31', 35000), o('2027-01-01', 35000)], [3.58, 3.08]);
  assert.deepEqual([o('2026-12-31', 190000), o('2027-01-01', 190000)], [4.08, 3.58]);
  assert.deepEqual([o('2027-01-01', 40000), o('2027-01-01', 200000), o('2027-01-01', 200000.01)], [3.58, 3.58, 4.08]);
});
