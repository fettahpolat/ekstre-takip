import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/aktarim.js';

// Sahte depo: bellekte tablolar ve dosyalar
function sahte() {
  const t = { belgeler: [], gelen_kutusu: [], para_hareketleri: [], sohbet: [] }, dosyalar = new Map(); let n = 0;
  const S = {
    dosyaKoku: async () => 'U1',
    dosyaYaz: async (yol, blob) => { if (dosyalar.has(yol)) throw new Error('Dosya zaten var'); dosyalar.set(yol, blob); },
    dosyaSil: async yol => { dosyalar.delete(yol); },
    sohbetEkle: async l => { t.sohbet.push(...l.map((x, i) => ({ id: 'm' + (t.sohbet.length + i), ...x }))); return l.length; },
    sohbetOzetleri: async ad => new Set(t.sohbet.filter(x => x.sohbet === ad).map(x => x.ozet)),
    ekle: async (tablo, satirlar) => [].concat(satirlar).map(s => { const y = { id: `${tablo}-${++n}`, olusturma: '2026-12-07T10:00:00Z', ...s }; t[tablo].push(y); return y; }),
  };
  return { S, dosyalar, t, c: { S, veri: { belgeler: [], gelen_kutusu: [], para_hareketleri: [] }, bugun: '2026-12-07' } };
}
// c.veri ekrandaki yüklü kopya, x.t ise "veritabanı"; kod ikisini de günceller (arayüzdeki gibi ayrı diziler)
const bagla = x => x;
const dosya = (ad, icerik, mime = '') => ({ ad, mime, buffer: new TextEncoder().encode(icerik).buffer });
const sayilar = x => A.durumSayilari(x.t.gelen_kutusu);

test('dosya: kaydedilir, aynı dosya mükerrer olur ve ikinci kopya saklanmaz', async () => {
  const x = bagla(sahte());
  const r = await A.dosyalariAl(x.c, [dosya('dekont.pdf', 'PDF1', 'application/pdf'), dosya('kopya.pdf', 'PDF1', 'application/pdf')], 'bilgisayar');
  assert.deepEqual(r.map(a => a.durum), ['onay_bekliyor', 'mukerrer']);
  assert.equal(x.dosyalar.size, 1); assert.equal(x.t.belgeler.length, 1);
  assert.match(r[1].neden, /Aynı dosya daha önce geldi/);
  assert.match([...x.dosyalar.keys()][0], /^U1\/2026\/12\/[0-9a-f]{10}-dekont\.pdf$/);
});
test('dosya: desteklenmeyen, boş ve büyük dosya "işlenemedi" olur ve kutuda görünür', async () => {
  const x = bagla(sahte());
  const buyuk = { ad: 'b.pdf', mime: 'application/pdf', buffer: new ArrayBuffer(16 * 1024 * 1024) };
  const r = await A.dosyalariAl(x.c, [dosya('virus.exe', 'x'), dosya('bos.pdf', ''), buyuk, dosya('a.pdf', 'x', 'image/png')], 'android');
  assert.deepEqual(r.map(a => a.durum), ['islenemedi', 'islenemedi', 'islenemedi', 'islenemedi']);
  assert.match(r[0].neden, /\.exe/); assert.match(r[1].neden, /boş/); assert.match(r[2].neden, /15 MB/);
  assert.equal(x.dosyalar.size, 0);
  assert.equal(sayilar(x).toplam, 4);
});
test('dosya: depolama hatasında satır kaybolmaz', async () => {
  const x = bagla(sahte()); x.S.dosyaYaz = async () => { throw new Error('ağ yok'); };
  const r = await A.dosyalariAl(x.c, [dosya('a.pdf', 'x', 'application/pdf')], 'bilgisayar');
  assert.equal(r[0].durum, 'islenemedi'); assert.match(r[0].neden, /ağ yok/); assert.equal(x.t.belgeler.length, 0);
});
test('belge kaydı yazılamazsa dosya geri silinir (yetim dosya kalmaz)', async () => {
  const x = bagla(sahte()); const ekle = x.S.ekle;
  x.S.ekle = async (t, s) => { if (t === 'belgeler') throw new Error('veritabanı hatası'); return ekle(t, s); };
  await A.dosyalariAl(x.c, [dosya('a.pdf', 'x', 'application/pdf')], 'bilgisayar');
  assert.equal(x.dosyalar.size, 0);
});

const SOHBET = ['30.11.2026 09:12 - Mesajlar şifrelidir.', '30.11.2026 09:15 - Sahip: 5.000 TL elden verdim', '30.11.2026 09:20 - Sahip: günaydın',
  '30.11.2026 10:02 - Sahip: dekont-1.pdf (dosya ekli)', '30.11.2026 10:03 - Sahip: dekont-2.pdf (dosya ekli) 1.000 TL ve 2.000 TL'].join('\n');
test('sohbet: varsayılan seçim, ilgisiz içerik saklanmaz, ek dosya eşleşir, yeniden içe aktarma atlanır', async () => {
  const x = bagla(sahte());
  const m = A.sohbetOnizle(SOHBET);
  assert.deepEqual(m.map(a => a.secili), [true, false, true, true]);
  const depo = async adlar => new Map(adlar.filter(a => a === 'dekont-1.pdf').map(a => [a, { ad: a, mime: 'application/pdf', buffer: new TextEncoder().encode('D1').buffer }]));
  const r = await A.mesajlariAl(x.c, m, 'sohbet', depo);
  assert.deepEqual([r.ilgisiz, r.atlanan], [1, 0]);
  const s = sayilar(x);
  assert.equal(s.ilgisiz, 1); assert.equal(s.onay_bekliyor, 2); assert.equal(s.islenemedi, 1);   // dekont-2.pdf sohbet zip'inde yok
  const gunaydin = x.t.gelen_kutusu.find(k => k.durum === 'ilgisiz');
  assert.equal(gunaydin.metin, undefined); assert.equal(gunaydin.gonderen, undefined);      // içerik tutulmaz
  const metinSatiri = x.t.gelen_kutusu.find(k => k.tur === 'metin' && k.durum === 'onay_bekliyor');
  assert.equal(metinSatiri.tutar_ipucu, 5000); assert.equal(metinSatiri.gonderen, 'Sahip'); assert.equal(metinSatiri.mesaj_zamani, '2026-11-30 09:15');
  const dosyaSatiri = x.t.gelen_kutusu.find(k => k.dosya_adi === 'dekont-1.pdf');
  assert.equal(dosyaSatiri.durum, 'onay_bekliyor'); assert.ok(dosyaSatiri.belge_id);
  const yok = x.t.gelen_kutusu.find(k => k.durum === 'islenemedi');
  assert.match(yok.neden, /Ek dosya sohbet dosyasında yok: dekont-2.pdf/); assert.equal(yok.tutar_ipucu, null);   // iki tutar var: ipucu verilmez
  // aynı sohbeti tekrar yüklemek yeni satır üretmez
  const once = x.t.gelen_kutusu.length;
  const r2 = await A.mesajlariAl(x.c, A.sohbetOnizle(SOHBET), 'sohbet', depo);
  assert.equal(r2.atlanan, 4); assert.equal(x.t.gelen_kutusu.length, once);
});
test('sohbet: birden çok tutar varsa ipucu verilmez, uyarı yazılır', async () => {
  const x = bagla(sahte());
  await A.mesajlariAl(x.c, A.sohbetOnizle('30.11.2026 10:03 - Sahip: 1.000 TL ve 2.000 TL gönderdim'), 'sohbet');
  const k = x.t.gelen_kutusu[0];
  assert.equal(k.tutar_ipucu, null); assert.match(k.neden, /1000, 2000/);
});
test('yapıştırma: biçimsiz metin tek taslak olur; gönderen ve zaman uydurulmaz; tekrar atlanır', async () => {
  const x = bagla(sahte());
  const m = A.yapistirmaOnizle('Ahmet Bey 5.000 TL gönderdi 03.11.2026');
  assert.equal(m.length, 1); assert.equal(m[0].gonderen, null);
  const r = await A.yapistirmaAl(x.c, m);
  const k = x.t.gelen_kutusu[0];
  assert.equal(r.eklenen, 1); assert.deepEqual([k.gonderen, k.mesaj_zamani, k.tutar_ipucu, k.tarih_ipucu], [null, null, 5000, '2026-11-03']);
  assert.equal((await A.yapistirmaAl(x.c, m)).atlanan, 1); assert.equal(x.t.gelen_kutusu.length, 1);
  assert.deepEqual(A.yapistirmaOnizle('   '), []);
});
test('durum sayıları: toplam gelen sayısına eşittir', async () => {
  const x = bagla(sahte());
  await A.dosyalariAl(x.c, [dosya('a.pdf', '1', 'application/pdf'), dosya('b.pdf', '1', 'application/pdf'), dosya('c.exe', '1')], 'android');
  await A.mesajlariAl(x.c, A.sohbetOnizle(SOHBET), 'sohbet');
  const s = A.durumSayilari(x.t.gelen_kutusu);
  assert.equal(s.onay_bekliyor + s.islendi + s.islenemedi + s.mukerrer + s.ilgisiz, s.toplam);
});

const onizleme = (o = {}) => ({ hatalar: [], atlanan: [], supheli: [], hazir: [], ...o });
const hr = (o = {}) => ({ yontem: 'excel', kayit_no: 'W-1', tarih: '2026-11-03', tutar: 20000, kim: 'sahip', nasil: 'havale', kime: 'kart', ne_icin: 'kart_borcu', hesap_id: 'k1', ...o });
test('excel aktarımı: hareketler yazılır, dekont eşleşir, kutuda "işlendi"; şüpheli satır kaydedilmez', async () => {
  const x = bagla(sahte());
  const o = onizleme({ hazir: [{ satir: 2, hareket: hr(), ekAd: 'Dekont-12.PDF', wp: '20.000 TL' }, { satir: 3, hareket: hr({ kayit_no: 'W-2' }), ekAd: 'yok.pdf' }],
    supheli: [{ satir: 4, hareket: hr({ kayit_no: null }), neden: 'Aynı gün ve tutar', ekAd: null }] });
  const r = await A.excelAktar(x.c, o, [dosya('dekont-12.pdf', 'D12', 'application/pdf')]);
  assert.deepEqual([r.eklenen, r.supheli], [2, 1]); assert.equal(r.uyarilar.length, 1); assert.match(r.uyarilar[0], /yok\.pdf/);
  assert.equal(x.t.para_hareketleri.length, 2); assert.ok(x.t.para_hareketleri[0].belge_id); assert.equal(x.t.para_hareketleri[1].belge_id, null);
  const s = A.durumSayilari(x.t.gelen_kutusu);
  assert.deepEqual([s.islendi, s.mukerrer, s.toplam], [2, 1, 3]);
  const supheli = x.t.gelen_kutusu.find(k => k.durum === 'mukerrer');
  assert.equal(supheli.taslak.tutar, 20000);
  const on = A.hareketOnDegeri(supheli, '2026-12-07');
  assert.deepEqual([on.tarih, on.tutar, on.kim, on.nasil], ['2026-11-03', 20000, 'sahip', 'havale']);
});
test('excel aktarımı: hata varken hiçbir şey yazılmaz', async () => {
  const x = bagla(sahte());
  await assert.rejects(A.excelAktar(x.c, onizleme({ hatalar: ['satır 2: tutar'], hazir: [{ satir: 3, hareket: hr() }] })), /hata varken/);
  assert.equal(x.t.para_hareketleri.length, 0);
});
test('gelen kutusu satırından hareket formu değerleri: sohbet mesajı gönderen/kim uydurulmaz', () => {
  const on = A.hareketOnDegeri({ tarih_ipucu: '2026-11-30', tutar_ipucu: 5000, metin: '5.000 TL elden verdim', gonderen: 'Sahip', belge_id: 'b1', yontem: 'sohbet', taslak: { mesaj_ozeti: 'abc' } }, '2026-12-07');
  assert.deepEqual([on.tarih, on.tutar, on.belge_id, on.kim], ['2026-11-30', 5000, 'b1', undefined]);
});

test('okunan öneri forma taşınır; boş (okunamayan) alanlar varsayılanı ezmez', () => {
  const on = A.hareketOnDegeri({ tarih_ipucu: '2026-11-03', tutar_ipucu: 20000, belge_id: 'b1', yontem: 'bilgisayar', taslak: { mesaj_ozeti: 'x', oneri: { tarih: null, tutar: 20000, kim: 'sahip', kime: 'kart', hesap_id: 'k1', nasil: null, taraf: null } } }, '2026-12-07');
  assert.deepEqual([on.tarih, on.tutar, on.kim, on.kime, on.hesap_id, on.nasil, on.belge_id], ['2026-11-03', 20000, 'sahip', 'kart', 'k1', undefined, 'b1']);
});

const SOHBET2 = SOHBET + '\n30.11.2026 10:05 - Sahip: tamam\n30.11.2026 10:05 - Sahip: tamam';
test('sohbetin tamamı saklanır: seçilmeyen mesajın içeriği de aranabilir kalır, gelen kutusuna "ilgisiz" satırı eklenmez', async () => {
  const x = bagla(sahte());
  const depo = async adlar => new Map(adlar.filter(a => a === 'dekont-1.pdf').map(a => [a, { ad: a, mime: 'application/pdf', buffer: new TextEncoder().encode('D1').buffer }]));
  const r = await A.mesajlariAl(x.c, A.sohbetOnizle(SOHBET), 'sohbet', depo, 'Alim Bey');
  assert.equal(r.sohbetEklenen, 4); assert.deepEqual([r.ilk, r.son], ['2026-11-30', '2026-11-30']); assert.deepEqual(r.gonderenler, ['Sahip']);
  const gunaydin = x.t.sohbet.find(m => m.metin === 'günaydın');
  assert.ok(gunaydin); assert.equal(gunaydin.ara, 'sahip gunaydin'); assert.equal(gunaydin.sohbet, 'Alim Bey');
  assert.equal(x.t.gelen_kutusu.filter(k => k.durum === 'ilgisiz').length, 0);
  const tutarli = x.t.sohbet.find(m => m.metin.includes('elden')); assert.equal(tutarli.tutar, 5000);
  const ekli = x.t.sohbet.find(m => m.ek_adi === 'dekont-1.pdf'); assert.ok(ekli.belge_id);   // arşivlenen dosya mesaja bağlanır
  assert.equal(x.t.sohbet.find(m => m.ek_adi === 'dekont-2.pdf')?.belge_id ?? null, null);   // dosyası sohbette olmayan ek bağsız kalır (dekont-2 mesajı seçili ama dosya yok)
});
test('sohbet: aynı dosyayı yeniden yüklemek hiçbir şey eklemez; üst üste binen yeni dışa aktarma yalnız yenileri ekler', async () => {
  const x = bagla(sahte());
  await A.mesajlariAl(x.c, A.sohbetOnizle(SOHBET), 'sohbet', undefined, 'Alim Bey');
  const once = x.t.sohbet.length;
  const r2 = await A.mesajlariAl(x.c, A.sohbetOnizle(SOHBET), 'sohbet', undefined, 'Alim Bey');
  assert.deepEqual([r2.sohbetEklenen, r2.atlanan], [0, 4]); assert.equal(x.t.sohbet.length, once);
  const r3 = await A.mesajlariAl(x.c, A.sohbetOnizle(SOHBET + '\n01.12.2026 08:00 - Sahip: yeni mesaj'), 'sohbet', undefined, 'Alim Bey');
  assert.deepEqual([r3.sohbetEklenen, r3.atlanan], [1, 4]);
  // aynı mesaj başka bir sohbet adıyla ayrı sohbet sayılır
  const r4 = await A.mesajlariAl(x.c, A.sohbetOnizle(SOHBET), 'sohbet', undefined, 'Muhasebe');
  assert.equal(r4.sohbetEklenen, 4);
});
test('sohbet: aynı dakikada gönderilen aynı metin iki ayrı mesaj olarak saklanır, yeniden yüklemede çoğalmaz', async () => {
  const x = bagla(sahte());
  await A.mesajlariAl(x.c, A.sohbetOnizle(SOHBET2), 'sohbet', undefined, 'Alim Bey');
  assert.equal(x.t.sohbet.filter(m => m.metin === 'tamam').length, 2);
  const r = await A.mesajlariAl(x.c, A.sohbetOnizle(SOHBET2), 'sohbet', undefined, 'Alim Bey');
  assert.equal(r.sohbetEklenen, 0); assert.equal(x.t.sohbet.filter(m => m.metin === 'tamam').length, 2);
});
test('dosya: tekrar gelen dosyada taslak.tekrar konur, mesaj_ozeti korunur ve sonuçta tekrar döner', async () => {
  const x = bagla(sahte());
  const r1 = await A.dosyalariAl(x.c, [dosya('dekont.pdf', 'PDF-T1', 'application/pdf'), dosya('bozuk.exe', 'x')], 'bilgisayar');
  assert.deepEqual(r1.map(a => a.tekrar), [false, false]);
  assert.equal(x.t.gelen_kutusu[0].taslak, undefined);
  const r2 = await A.dosyalariAl(x.c, [{ ...dosya('kopya.pdf', 'PDF-T1', 'application/pdf'), ek: { mesaj_ozeti: 'moz-1' } }], 'sohbet');
  assert.equal(r2[0].durum, 'mukerrer');
  assert.equal(r2[0].tekrar, true);
  assert.deepEqual(x.t.gelen_kutusu[2].taslak, { mesaj_ozeti: 'moz-1', tekrar: true });
});

test('dosya: aynı belge için onay bekleyen ekstre varsa tekrar konmaz ve nedene eklenir', async () => {
  const x = bagla(sahte());
  await A.dosyalariAl(x.c, [dosya('ekstre.pdf', 'EK-1', 'application/pdf')], 'bilgisayar');
  x.c.veri.gelen_kutusu[0].taslak = { ekstre: { satirlar: [] } };
  const r1 = await A.dosyalariAl(x.c, [dosya('ekstre-tekrar.pdf', 'EK-1', 'application/pdf')], 'bilgisayar');
  assert.equal(r1[0].durum, 'mukerrer');
  assert.equal(r1[0].tekrar, false);
  assert.match(r1[0].neden, /; onayı aşağıda bekliyor$/);
  assert.equal(x.t.gelen_kutusu[1].taslak, undefined);
  // Onaylandıktan (islendi) sonra tekrar gelirse yeniden okuma için tekrar: true konur
  x.c.veri.gelen_kutusu[0].durum = 'islendi';
  const r2 = await A.dosyalariAl(x.c, [dosya('ekstre-tekrar2.pdf', 'EK-1', 'application/pdf')], 'bilgisayar');
  assert.equal(r2[0].durum, 'mukerrer');
  assert.equal(r2[0].tekrar, true);
  assert.doesNotMatch(r2[0].neden, /onayı aşağıda bekliyor/);
  assert.deepEqual(x.t.gelen_kutusu[2].taslak, { tekrar: true });
});

test('dosya: beklenen alanı yeni ve tekrar dosyanın taslağına yazılır', async () => {
  const x = bagla(sahte());
  const r = await A.dosyalariAl(x.c, [
    { ...dosya('ekstre.pdf', 'EK-2', 'application/pdf'), beklenen: 'ekstre' },
    { ...dosya('ekstre-kopya.pdf', 'EK-2', 'application/pdf'), beklenen: 'ekstre' },
  ], 'bilgisayar');
  assert.deepEqual(r.map(a => [a.durum, a.tekrar]), [['onay_bekliyor', false], ['mukerrer', true]]);
  assert.deepEqual(x.t.gelen_kutusu[0].taslak, { beklenen: 'ekstre' });
  assert.deepEqual(x.t.gelen_kutusu[1].taslak, { beklenen: 'ekstre', tekrar: true });
});

test('hareketOnDegeri: taslakta tekrar veya beklenen varsa hareket taslağı olarak yayılmaz', () => {
  const on1 = A.hareketOnDegeri({ tarih_ipucu: '2026-11-10', tutar_ipucu: 1500, belge_id: 'b2', yontem: 'bilgisayar', taslak: { tekrar: true } }, '2026-12-07');
  assert.deepEqual([on1.tarih, on1.tutar, on1.belge_id, on1.tekrar], ['2026-11-10', 1500, 'b2', undefined]);
  const on2 = A.hareketOnDegeri({ tarih_ipucu: '2026-11-10', tutar_ipucu: null, belge_id: 'b3', yontem: 'bilgisayar', taslak: { beklenen: 'ekstre' } }, '2026-12-07');
  assert.deepEqual([on2.tarih, on2.tutar, on2.belge_id, on2.beklenen], ['2026-11-10', null, 'b3', undefined]);
});
