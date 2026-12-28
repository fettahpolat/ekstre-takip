import test from 'node:test';
import assert from 'node:assert/strict';
import * as U from '../js/ekstre-uret.js';
import * as K from '../js/ekstre.js';

// Bütün kişi, kart ve tutarlar uydurmadır; beklenen değerler elle hesaplandı.
const kart = { id: 'H', tur: 'kart', banka: 'Yapı Kredi', banka_turu: 'ozel', ad: 'Deneme', son4: '0042', segment: 'bireysel', limit_tutari: 60000, kesim_gunu: 1, son_odeme_farki: 10, ayarlar: { kesim_cumartesi: true } };
const satir = (ek = {}) => ({ islem_tarihi: '2026-10-20', aciklama: 'ÖRNEK MAĞAZA', tutar: 333.34, alacak: false, tur: 'harcama', taksit: { toplam: 1000, no: 1, adet: 3 }, kalan: { tutar: 666.66, adet: 2 }, puan: null, ...ek });
const ekim = (ek = {}) => ({ id: 'E1', hesap_id: 'H', donem: '2026-11', kesim_tarihi: '2026-11-01', son_odeme_tarihi: '2026-11-11', donem_borcu: 10000, asgari_tutar: 2000, nakit_tutar: 0, faizsiz_tutar: 0,
  ek: { banka: { onceki_borc: 0, harcamalar: 10000, odemeler: 0, limit: 60000, nakit_limiti: 15000, puan: { devreden: 0, kazanilan: 10, kullanilan: 0, kalan: 10, tl: .05 }, satirlar: [satir(), satir({ tutar: 9666.66, taksit: null, kalan: null })] } }, ...ek });
const veri = (ek = {}) => ({ hesaplar: [kart], ekstreler: [ekim()], islemler: [], odemeler: [{ id: 'o', hesap_id: 'H', tarih: '2026-11-11', tutar: 2000, aciklama: 'ÖDEME' }], para_hareketleri: [], oranlar: [], tatiller: [], limit_gecmisi: [], ...ek });
const s = { bugun: '2026-12-15' };

test('taksit bölme ve açıklama: kuruş artığı ilk taksitte', () => {
  assert.deepEqual([1, 2, 3].map(n => U.taksitTutari(8999, 3, n)), [2999.66, 2999.67, 2999.67]);
  assert.deepEqual([1, 2, 3].map(n => U.taksitTutari(1000, 3, n)), [333.34, 333.33, 333.33]);
  assert.deepEqual(U.taksitCoz(U.taksitYaz(2, 3, 8999, '2026-09-12')), { no: 2, adet: 3, toplam: 8999, islem_tarihi: '2026-09-12' });
  assert.equal(U.taksitCoz('market'), null); assert.equal(U.taksitCoz(null), null);
});
test('sonraki dönem: önceki borç, ödeme, taksit ve faiz zinciri', () => {
  const e = U.ekstreUret(veri(), kart, '2026-12', s);
  assert.equal(e.kaynak, 'tahmin'); assert.equal(e.acik, false); assert.equal(e.kesim_tarihi, '2026-12-01'); assert.equal(e.son_odeme_tarihi, '2026-12-11');
  // 8000 × %3,25 × 29/30 + 8000 × %3,08 × 1/30: (10 gün 86,67) + (19 gün 164,67 + 1 gün 8,21 = 172,88) = 259,55; KKDF ve BSMV 38,93 → 337,41
  assert.equal(e.satirlar.find(x => x.tur === 'faiz').tutar, 337.41);
  assert.deepEqual(e.satirlar.find(x => x.taksit).taksit, { toplam: 1000, no: 2, adet: 3 }); assert.equal(e.satirlar.find(x => x.taksit).tutar, 333.33);
  assert.equal(e.donem_borcu, 8670.74); assert.equal(e.onceki_borc, 10000); assert.equal(e.odemeler, 2000); assert.equal(e.harcamalar, 670.74);
  assert.equal(e.asgari_tutar, 1734.15); assert.equal(e.asgari_oran, 20); assert.equal(e.kalan_taksit, 333.33); assert.equal(e.nakit_limiti, 15000); assert.equal(e.puan.kalan, 10);
});
test('birden çok dönem ileri: taksit biter, sonraki dönem önceki hesabın üstüne kurulur', () => {
  const o = U.ekstreUret(veri(), kart, '2027-01', s), sub = U.ekstreUret(veri(), kart, '2027-02', s);
  assert.equal(o.acik, true); assert.equal(o.onceki_borc, 8670.74); assert.equal(o.kalan_taksit, 0); assert.equal(o.satirlar.find(x => x.taksit).taksit.no, 3);
  assert.equal(sub.onceki_borc, o.donem_borcu); assert.equal(sub.satirlar.some(x => x.taksit), false);
  assert.ok(o.satirlar.some(x => x.aciklama === 'GECİKME FAİZİ'));   // aralıkta ödeme yok
});
test('girilmiş taksit ikinci kez eklenmez; aynı gün aynı tutarda iki ayrı alışveriş korunur', () => {
  const t = { id: 'i', hesap_id: 'H', tarih: '2026-12-01', alici: 'Örnek Mağaza', tutar: 333.33, aciklama: U.taksitYaz(2, 3, 1000, '2026-10-20') };
  assert.equal(U.ekstreUret(veri({ islemler: [t] }), kart, '2026-12', s).donem_borcu, 8670.74);
  const iki = veri(); iki.ekstreler[0].ek.banka.satirlar.push(satir());
  assert.equal(U.ekstreUret(iki, kart, '2026-12', s).satirlar.filter(x => x.taksit).length, 2);
  iki.islemler = [t];
  assert.equal(U.ekstreUret(iki, kart, '2026-12', s).satirlar.filter(x => x.taksit).length, 2);
});
test('iade borcu düşürür ama ödeme sayılmaz; yeni taksitli alışveriş sonraki aya taşınır', () => {
  const v = veri({ islemler: [{ id: 'a', hesap_id: 'H', tarih: '2026-11-11', alici: 'İADE', tutar: -500, aciklama: null },
    { id: 'b', hesap_id: 'H', tarih: '2026-11-20', alici: 'YENİ', tutar: 150, aciklama: U.taksitYaz(1, 2, 300, '2026-11-20') }] });
  const e = U.ekstreUret(v, kart, '2026-12', s);
  assert.equal(e.odemeler, 2000); assert.equal(e.satirlar.find(x => x.tur === 'iade').alacak, true); assert.equal(e.kalan_taksit, 483.33);
  assert.equal(U.ekstreUret(v, kart, '2027-01', s).satirlar.find(x => x.aciklama === 'YENİ').tutar, 150);
});
test('karşılaştırma: tutan ekstre tamam, eksik kayıt fark olarak görünür', () => {
  const b = U.ekstreUret(veri(), kart, '2026-12', s);
  const aralik = { id: 'E2', hesap_id: 'H', ...b.ekstre, gercek_faiz: 337.41, ek: { banka: { ...b, satirlar: b.satirlar } } };
  const v = veri({ ekstreler: [ekim(), aralik] });
  assert.equal(U.ekstreKarsilastir(v, kart, '2026-11', s).baslangic, true); assert.equal(U.ekstreKarsilastir(v, kart, '2026-12', s).tamam, true);
  const eksik = U.ekstreKarsilastir({ ...v, odemeler: [] }, kart, '2026-12', s);
  assert.equal(eksik.tamam, false); assert.ok(eksik.farklar.some(x => x.alan === 'odemeler'));
  const z = U.ekstreZinciri(v, kart, s);
  assert.deepEqual(z.map(x => [x.donem, x.e.kaynak]), [['2026-11', 'banka'], ['2026-12', 'banka'], ['2027-01', 'tahmin']]);
});
test('yıllık ücret: kayıtlı ekstrede bankanınki, yoksa şablondaki', () => {
  const h = { ...kart, ayarlar: { ...kart.ayarlar, yillik_ucret: 900, yillik_ucret_ayi: 12 } };
  assert.equal(U.ekstreUret(veri(), h, '2026-12', s).satirlar.find(x => x.tur === 'ucret').tutar, 900);
  assert.equal(U.ekstreUret(veri(), h, '2027-01', s).satirlar.some(x => x.tur === 'ucret'), false);
});
test('ekstre yoksa veya ilk kayıttan eskiyse ne yapılacağını söyler; tam ödenmiş ve boş dönem', () => {
  assert.match(U.ekstreUret(veri({ ekstreler: [] }), kart, '2026-12', s).hata, /PDF/); assert.match(U.ekstreUret(veri(), kart, '2026-10', s).hata, /2026-11/);
  assert.match(U.ekstreUret(veri(), { ...kart, tur: 'kmh' }, '2026-12', s).hata, /kredi kartı/); assert.deepEqual(U.ekstreZinciri(veri({ ekstreler: [] }), kart, s), []);
  const e = U.ekstreUret(veri({ odemeler: [{ hesap_id: 'H', tarih: '2026-11-05', tutar: 10500 }] }), kart, '2026-12', s);
  assert.equal(e.donem_borcu, -166.67); assert.equal(e.asgari_tutar, 0); assert.equal(e.satirlar.some(x => x.tur === 'faiz'), false);
});
test('eski kayıt (bankanın özeti saklanmamış): satırlar işlem ve ödemelerden kurulur', () => {
  const v = veri({ ekstreler: [ekim({ ek: {}, gercek_faiz: 50 })], islemler: [{ hesap_id: 'H', tarih: '2026-11-01', alici: 'ÖRNEK', tutar: 200, aciklama: U.taksitYaz(1, 2, 400, '2026-10-15') }] });
  const e = U.ekstreUret(v, kart, '2026-11', s);
  assert.deepEqual(e.satirlar.map(x => x.tur), ['harcama', 'faiz']); assert.equal(e.kalan_taksit, 200); assert.equal(e.onceki_borc, null);
  assert.equal(U.ekstreUret(v, kart, '2026-12', s).satirlar.find(x => x.taksit).tutar, 200);
});
test('PDF okuma: kalan taksit, puan ve başlık toplamları; önceki dönem tutmuyorsa uyarı', () => {
  const m = `Hesap Kesim Tarihi : 1 Aralık 2026\nSon Ödeme Tarihi : 11 Aralık 2026\nDönem Borcu : 1.100,00 TL\nÖdenmesi Gereken Asgari Tutar/Oran : 220,00 TL / 20%\nÖnceki Dönem Hesap Özeti Borcu : 500,00 TL
Dönem İçi Harcamalar : 1.100,00 TL\nDönem İçi Ödemeler : +500,00 TL\nKalan Toplam Taksit Tutarı : 666,66 TL\nBir Sonraki Ay Hesap Kesim Tarihi : 1 Ocak 2027\nKart Numarası : 5555 12** **** 0042
İşlem Tarihi İşlemler Tutar(TL) Kalan Tutar/Taksit Puan\nÖNCEKİ DÖNEM HESAP ÖZETİ BORCU 500,00\n05 Kasım 2026 ÖDEME +500,00\n20 Kasım 2026 ÖRNEK MAĞAZA ISTANBUL TR 333,34  666,66 / 2  1.100\n1.000,00 TL'lik işlemin 1 / 3 taksidi
21 Kasım 2026 MARKET ANKARA TR 766,66  4\nTOPLAM 1.100,00 1.104\nWORLDPUAN 2 1.104 6 1.100 5,50`;
  const a = K.ekstreAyikla(m);
  assert.equal(a.tutuyor, true); assert.equal(a.harcamalar, 1100); assert.equal(a.odemeler, 500); assert.equal(a.kalan_taksit, 666.66);
  assert.deepEqual(a.satirlar[1].kalan, { tutar: 666.66, adet: 2 }); assert.equal(a.satirlar[1].puan, 1100); assert.equal(a.satirlar[2].kalan, null); assert.equal(a.satirlar[2].puan, 4);
  assert.deepEqual(a.puan, { devreden: 2, kazanilan: 1104, kullanilan: 6, kalan: 1100, tl: 5.5 });
  const o = K.ekstreOneri(a, veri());
  assert.match(o.uyarilar.join(' '), /önceki dönem borcu/); assert.equal(o.ekstre.ek.banka.sonraki_kesim, '2027-01-01'); assert.equal(o.ekstre.ek.banka.satirlar.length, 3);
});
