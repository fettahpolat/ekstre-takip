import test from 'node:test';
import assert from 'node:assert/strict';
import { belgeSinifla, kutuSinifi, sinifSayilari, SINIFLAR, BELGE_TURU } from '../js/belge-sinif.js';
import { dosyalariAl } from '../js/aktarim.js';
import { ekstreAyikla } from '../js/ekstre.js';
import { bulguAnahtari, karsilastir, guvenliDugme, modelCevabiOku, ajanPlist } from '../tools/site-denetci.mjs';
const s = o => belgeSinifla(o).sinif;

test('ekstre: başlıkları farklı olsa da, kullanıcı seçtiyse de ekstredir', () => {
  assert.equal(s({ metin: 'Hesap Kesim Tarihi 01.12.2026 Son Ödeme Tarihi 11.12.2026 Dönem Borcu 1.000,00' }), 'ekstre');
  assert.equal(s({ metin: 'EKSTRE TARİHİ 01.12.2026 Son Ödeme Tarihi 11.12.2026 Asgari Ödeme 200,00' }), 'ekstre');
  assert.equal(s({ metin: '', ad: 'tarama.pdf', beklenen: 'ekstre' }), 'ekstre');
  assert.equal(s({ ad: 'Kredi_Karti_Hesap_Ozeti_2026.PDF' }), 'ekstre');
  assert.notEqual(s({ ad: 'Cari hesap ekstresi.pdf' }), 'ekstre');
});
test('ekstre: başlığı farklı kesim tarihi de okunur, bilinmeyen alan uydurulmaz', () => {
  const a = ekstreAyikla('Ekstre Tarihi 05.12.2026\nSon Ödeme Tarihi 15.12.2026\nDönem Borcu 12.500,00 TL');
  assert.deepEqual([a.kesim_tarihi, a.son_odeme_tarihi, a.donem_borcu], ['2026-12-05', '2026-12-15', 12500]);
  assert.ok(a.eksik.length);
});
test('düzenli çalışma kaydı: yollar kaçırılır, saat sınırlıdır', () => {
  const p = ajanPlist({ node: '/n&n', betik: '/b', saat: 6, gunluk: '/g' });
  assert.match(p, /<integer>21600<\/integer>/); assert.match(p, /\/n&amp;n/);
  assert.throws(() => ajanPlist({ node: 'n', betik: 'b', saat: 0, gunluk: 'g' }));
});
test('dekont: açıklamasında fatura, sgk, tahakkuk veya kart borcu geçse de dekont kalır', () => {
  for (const x of ['fatura ödemesi', 'SGK ödemesi', 'KDV1 tahakkuk ödemesi', 'son ödeme tarihi asgari dönem borcu']) assert.equal(s({ metin: `DEKONT Gönderen: Deneme İşlem Tutarı 1.250,00 TL açıklama ${x}` }), 'dekont', x);
  assert.equal(s({ ad: 'Islem_dekontunuz.pdf' }), 'dekont');
});
test('fatura, vergi ve diğer belgeler dekonta düşmez', () => {
  assert.equal(s({ metin: 'e-Fatura Fatura No: DNM2026000000001 ETTN: x Gönderen: Deneme 1.200,00' }), 'fatura');
  assert.equal(s({ ad: 'a1b2.pdf', konu: 'Fatura Bilgilendirme' }), 'fatura');
  assert.equal(s({ ad: 'response_einvoice_X1.pdf..pdf' }), 'fatura');
  assert.equal(s({ ad: '11_KASIM_KDV1_TAHAKKUK_03.pdf' }), 'resmi');
  assert.equal(s({ metin: 'Ürün kataloğu, breakfast', ad: 'Katalog.pdf' }), 'diger');
});
test('kutu: elle seçim her şeyi ezer; eski e-posta ekleri ad ve konudan ayrılır', () => {
  const k = (o, t) => ({ tur: 'dosya', durum: 'onay_bekliyor', dosya_adi: 'x.pdf', taslak: t, ...o });
  assert.equal(kutuSinifi(k({}, { ekstre: {}, sinif_elle: 'fatura' })), 'fatura');
  assert.equal(kutuSinifi(k({}, { sinif_elle: 'uydurma', ekstre: {} })), 'ekstre');
  assert.equal(kutuSinifi(k({ neden: 'E-posta: Asansör teklifi' }, { oneri: { tutar: 5 } })), 'diger');
  assert.equal(kutuSinifi(k({}, { oneri: { tutar: 5 } })), 'dekont');
  assert.equal(kutuSinifi({ tur: 'metin' }), 'dekont'); assert.equal(kutuSinifi(null), 'diger');
  const l = [k({}, null), k({ durum: 'ilgisiz' }, null), k({ dosya_adi: 'fatura.pdf' }, null)], n = sinifSayilari(l);
  assert.equal(Object.values(n).reduce((a, b) => a + b, 0), 2); assert.equal(n.fatura, 1);
  assert.deepEqual(Object.keys(BELGE_TURU), Object.keys(SINIFLAR));
});
test('yükleme: seçilen tür dosyaya ve kayda yazılır', async () => {
  const t = { belgeler: [], gelen_kutusu: [] }; let n = 0;
  const c = { bugun: '2026-12-29', veri: { belgeler: [], gelen_kutusu: [] }, S: { dosyaKoku: async () => 'U', dosyaYaz: async () => {}, ekle: async (a, x) => { const y = { id: ++n, ...x }; t[a].push(y); return [y]; } } };
  const d = (ad, ek) => ({ ad, mime: 'application/pdf', buffer: new TextEncoder().encode(ad).buffer, ...ek });
  await dosyalariAl(c, [d('a.pdf', { sinif: 'fatura' }), d('b.pdf', { beklenen: 'ekstre' }), d('c.pdf', {})], 'bilgisayar');
  assert.deepEqual(t.belgeler.map(b => b.belge_turu), ['fatura', 'ekstre', 'dekont']);
  assert.deepEqual(t.gelen_kutusu.map(kutuSinifi).slice(0, 2), ['fatura', 'ekstre']);
});
test('denetçi: tehlikeli düğmeye basmaz, yeni ve giden bulguyu ayırır, bozuk model cevabını reddeder', () => {
  for (const x of ['Sil', 'Geri al', 'Çıkış', 'Gönder', 'Excel indir']) assert.equal(guvenliDugme(x), false, x);
  assert.equal(guvenliDugme('Faturalar (2)'), true);
  const a = { sayfa: 'A', tur: 'istisna', metin: 'x' }, b = { ...a, metin: 'y' }, f = karsilastir([a], [b]);
  assert.deepEqual([f.yeni.length, f.suren.length, f.giden.length], [1, 0, 1]); assert.notEqual(bulguAnahtari(a), bulguAnahtari(b));
  assert.equal(modelCevabiOku('olmadı'), null);
  assert.equal(modelCevabiOku('[{"sayfa":"A","baslik":"b","aciklama":"c","oncelik":"yüksek"}]')[0].oncelik, 'yuksek');
});
