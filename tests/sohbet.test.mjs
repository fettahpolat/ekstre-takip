import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { sadelestir } from '../js/belge.js';
import { tutarBul } from '../js/engine.js';
import {
  paketDenetle,
  paketleriAyir,
  yerelZaman,
  satirlar,
  metinSatirlari,
  tekTutar,
  yazilar,
  akis,
  sureYazi,
  turYazi,
  onizleme,
  telefonDuzelt,
  telefonYaz,
  listeZamani,
  listeSuz,
  waBagi,
  yanitliMetin,
  disaAktar,
} from '../js/sohbet.js';

function ornekPaket(mesajlar) {
  return {
    surum: 1,
    kaynak: 'whatsapp',
    sohbet: {
      kimlik: 'sha256-uydurma-sohbet-001',
      ad: 'Deneme Firma',
      tur: 'kisi',
    },
    mesajlar,
  };
}

describe('yerelZaman', () => {
  it('UTC zamanını Türkiye saatine çevirir ve gün/ay/yıl sınırlarını doğru işler', () => {
    assert.deepEqual(yerelZaman('2026-06-15T10:05:00Z'), {
      tarih: '2026-06-15',
      saat: '13:05',
    });
    // Gün sınırı: UTC 21:30 -> Türkiye 00:30 ertesi gün
    assert.deepEqual(yerelZaman('2026-05-10T21:30:00Z'), {
      tarih: '2026-05-11',
      saat: '00:30',
    });
    // Ay sınırı: 30 Nisan UTC 21:30 -> 1 Mayıs 00:30
    assert.deepEqual(yerelZaman('2026-04-30T21:30:00Z'), {
      tarih: '2026-05-01',
      saat: '00:30',
    });
    // Yıl sınırı: 31 Aralık UTC 21:00 -> 1 Ocak 00:00 (24:00 olmamalı)
    assert.deepEqual(yerelZaman('2026-12-31T21:00:00Z'), {
      tarih: '2027-01-01',
      saat: '00:00',
    });
  });

  it('geçersiz zaman için hata atar', () => {
    assert.throws(() => yerelZaman('bozuk'), /Geçersiz zaman/);
    assert.throws(() => yerelZaman('2026-02-30T10:00:00Z'), /Geçersiz zaman/);
  });

  it('24.000 çağrıda hızlı ve tutarlı çalışır', () => {
    const bas = performance.now();
    let son;
    for (let i = 0; i < 24000; i++) {
      son = yerelZaman('2026-04-30T21:30:00Z');
    }
    const sure = performance.now() - bas;
    assert.deepEqual(son, { tarih: '2026-05-01', saat: '00:30' });
    assert.ok(sure < 2000, `24.000 yerelZaman çağrısı çok yavaş: ${sure} ms`);
  });
});

describe('paketDenetle', () => {
  it('geçerli pakette adet, ilk/son (TR saati), belge ve eksikDosya döner', () => {
    const p = ornekPaket([
      {
        kimlik: 'm2',
        zaman: '2026-04-30T21:30:00Z', // TR: 2026-05-01
        yon: 'gelen',
        gonderen: 'Ortak A',
        metin: 'Dekont ekte',
        tur: 'belge',
        ek: { ad: 'dekont_1.pdf', tur: 'application/pdf', boyut: 1200, var: true },
        yanit: null,
        tepkiler: [],
        iletildi: false,
        duzenlendi: false,
      },
      {
        kimlik: 'm1',
        zaman: '2026-04-10T08:00:00Z', // TR: 2026-04-10
        yon: 'giden',
        gonderen: null,
        metin: 'Merhaba',
        tur: 'metin',
        ek: null,
        yanit: null,
        tepkiler: [],
        iletildi: false,
        duzenlendi: false,
      },
      {
        kimlik: 'm3',
        zaman: '2026-04-20T12:00:00Z',
        yon: 'gelen',
        gonderen: 'Ortak A',
        metin: '',
        tur: 'resim',
        ek: { ad: 'foto_1.jpg', tur: 'image/jpeg', boyut: 500, var: false },
        yanit: null,
        tepkiler: [],
        iletildi: false,
        duzenlendi: false,
      },
    ]);

    assert.deepEqual(paketDenetle(p), {
      adet: 3,
      ilk: '2026-04-10',
      son: '2026-05-01',
      belge: 2,
      eksikDosya: 1,
    });
  });

  it('boş mesaj listesinde ilk ve son null döner', () => {
    assert.deepEqual(paketDenetle(ornekPaket([])), {
      adet: 0,
      ilk: null,
      son: null,
      belge: 0,
      eksikDosya: 0,
    });
  });

  it('üst seviye yapı hatalarında Türkçe hata atar', () => {
    assert.throws(() => paketDenetle(null), /nesne/);
    assert.throws(() => paketDenetle({ ...ornekPaket([]), surum: 2 }), /sürüm/i);
    assert.throws(
      () => paketDenetle({ ...ornekPaket([]), sohbet: { kimlik: '', ad: 'Deneme' } }),
      /kimliği/i
    );
    assert.throws(
      () => paketDenetle({ ...ornekPaket([]), sohbet: { kimlik: 'k1', ad: '  ' } }),
      /adı/i
    );
    assert.throws(() => paketDenetle({ ...ornekPaket([]), mesajlar: {} }), /dizi/i);
  });

  it('mesaj hatalarında sıra numarasını bildirir', () => {
    const gecerli = {
      kimlik: 'm1',
      zaman: '2026-05-01T10:00:00Z',
      yon: 'gelen',
      gonderen: 'Ortak A',
      metin: 'tamam',
      tur: 'metin',
      ek: null,
      yanit: null,
      tepkiler: [],
    };

    assert.throws(
      () => paketDenetle(ornekPaket([gecerli, { ...gecerli, kimlik: '' }])),
      /2\.\s*mesaj.*kimlik/i
    );
    assert.throws(
      () => paketDenetle(ornekPaket([gecerli, { ...gecerli, kimlik: 'm2', yon: 'baska' }])),
      /2\.\s*mesaj.*yön/i
    );
    assert.throws(
      () => paketDenetle(ornekPaket([gecerli, { ...gecerli, kimlik: 'm2', tur: 'bilinmez' }])),
      /2\.\s*mesaj.*tür/i
    );
    assert.throws(
      () => paketDenetle(ornekPaket([gecerli, { ...gecerli, kimlik: 'm2', zaman: '2026-99-99' }])),
      /2\.\s*mesaj.*zaman/i
    );
  });
});

describe('satirlar', () => {
  it('zamana göre ve aynı milisaniyede paketteki sırayla dizer, alanları doğru kurar', () => {
    const tekTutarMetin = 'Ödeme 12.500,50 TL yapıldı';
    const beklenenTekTutar = tutarBul(tekTutarMetin);

    const p = ornekPaket([
      {
        kimlik: 'k-gec',
        zaman: '2026-05-01T10:00:00.000Z',
        yon: 'sistem',
        gonderen: 'Yoksay',
        metin: 'Grup adı değişti',
        tur: 'sistem',
        ek: null,
        yanit: null,
        tepkiler: [],
        iletildi: 0,
        duzenlendi: 0,
      },
      {
        kimlik: 'k-ayni-1',
        zaman: '2026-04-30T21:30:00.500Z', // TR: 2026-05-01 00:30
        yon: 'gelen',
        gonderen: '',
        metin: tekTutarMetin,
        tur: 'belge',
        ek: { ad: 'dekont_ornek.pdf', tur: 'application/pdf', boyut: 1024, var: true },
        yanit: { kimlik: 'k-eski', gonderen: 'Ben', metin: 'Gönderir misiniz?', tur: 'metin' },
        tepkiler: [{ kim: 'ben', emoji: '👍' }],
        iletildi: true,
        duzenlendi: false,
      },
      {
        kimlik: 'k-ayni-2',
        zaman: '2026-04-30T21:30:00.500Z', // aynı milisaniye
        yon: 'giden',
        gonderen: 'Dikkate Alinmaz',
        metin: 'İlk 1.000 TL sonra 2.500 TL ödenir',
        tur: 'metin',
        ek: null,
        yanit: null,
        tepkiler: [],
        iletildi: false,
        duzenlendi: true,
      },
    ]);

    const sonuc = satirlar(p, 42);
    assert.equal(sonuc.length, 3);

    // Aynı milisaniyedeki iki mesaj paketteki sırayla gelmeli
    assert.equal(sonuc[0].ozet, 'wa:k-ayni-1');
    assert.equal(sonuc[1].ozet, 'wa:k-ayni-2');
    assert.equal(sonuc[2].ozet, 'wa:k-gec');

    const ayniMs = Date.parse('2026-04-30T21:30:00.500Z');
    assert.equal(sonuc[0].sira, ayniMs * 1000 + 0);
    assert.equal(sonuc[1].sira, ayniMs * 1000 + 1);
    assert.equal(sonuc[2].sira, Date.parse('2026-05-01T10:00:00.000Z') * 1000 + 0);

    // 1. satır (gelen, gönderen boş -> sohbet adı, tek tutar, ek ve tepkiler var)
    assert.equal(sonuc[0].sohbet_id, 42);
    assert.equal(sonuc[0].sohbet, 'Deneme Firma');
    assert.equal(sonuc[0].tarih, '2026-05-01');
    assert.equal(sonuc[0].saat, '00:30');
    assert.equal(sonuc[0].gonderen, 'Deneme Firma');
    assert.equal(sonuc[0].ek_adi, 'dekont_ornek.pdf');
    assert.equal(
      sonuc[0].tutar,
      beklenenTekTutar.length === 1 ? beklenenTekTutar[0] : null
    );
    assert.equal(
      sonuc[0].ara,
      sadelestir(`Deneme Firma ${tekTutarMetin} dekont_ornek.pdf`)
    );
    assert.deepEqual(sonuc[0].tepkiler, [{ kim: 'ben', emoji: '👍' }]);
    assert.equal(sonuc[0].iletildi, true);
    assert.equal(sonuc[0].duzenlendi, false);

    // 2. satır (giden -> 'Ben', iki tutar -> null, boş tepkiler -> null)
    assert.equal(sonuc[1].gonderen, 'Ben');
    assert.equal(sonuc[1].tutar, null);
    assert.equal(sonuc[1].ek_adi, null);
    assert.equal(sonuc[1].tepkiler, null);
    assert.equal(sonuc[1].iletildi, false);
    assert.equal(sonuc[1].duzenlendi, true);

    // 3. satır (sistem -> '—')
    assert.equal(sonuc[2].gonderen, '—');
    assert.equal(sonuc[2].tutar, null);
  });
});

describe('yazilar', () => {
  it('kalın, eğik ve çizili biçimleri yalnız kelime sınırında ayırır', () => {
    assert.deepEqual(yazilar('Bu *çok önemli*, _eğik_ ve ~eski~ metin.'), [
      { tip: 'yazi', metin: 'Bu ' },
      { tip: 'kalin', metin: 'çok önemli' },
      { tip: 'yazi', metin: ', ' },
      { tip: 'egik', metin: 'eğik' },
      { tip: 'yazi', metin: ' ve ' },
      { tip: 'cizili', metin: 'eski' },
      { tip: 'yazi', metin: ' metin.' },
    ]);

    // Kelime içindeki işaretler biçim sayılmaz
    assert.deepEqual(yazilar('dosya_adi_son ve 2*3*4 ve a~b~c'), [
      { tip: 'yazi', metin: 'dosya_adi_son ve 2*3*4 ve a~b~c' },
    ]);

    // Türkçe harflerle kelime sınırı ve parantez yanında biçim
    assert.deepEqual(yazilar('(*şirket*) _ğüşıöç_ ö*ç*ü'), [
      { tip: 'yazi', metin: '(' },
      { tip: 'kalin', metin: 'şirket' },
      { tip: 'yazi', metin: ') ' },
      { tip: 'egik', metin: 'ğüşıöç' },
      { tip: 'yazi', metin: ' ö*ç*ü' },
    ]);
  });

  it('bağ ve biçim karışımında adres içindeki _ işaretini biçim saymaz, sondaki noktalamayı ayırır', () => {
    const metin =
      'Bak *önemli* (https://ornek.test/dosya_adi_v2.pdf), _hemen_ bak: http://ornek.test/Ankara_(il).';
    assert.deepEqual(yazilar(metin), [
      { tip: 'yazi', metin: 'Bak ' },
      { tip: 'kalin', metin: 'önemli' },
      { tip: 'yazi', metin: ' (' },
      {
        tip: 'bag',
        metin: 'https://ornek.test/dosya_adi_v2.pdf',
        adres: 'https://ornek.test/dosya_adi_v2.pdf',
      },
      { tip: 'yazi', metin: '), ' },
      { tip: 'egik', metin: 'hemen' },
      { tip: 'yazi', metin: ' bak: ' },
      {
        tip: 'bag',
        metin: 'http://ornek.test/Ankara_(il)',
        adres: 'http://ornek.test/Ankara_(il)',
      },
      { tip: 'yazi', metin: '.' },
    ]);
  });

  it('yalnız http/https bağlarını kabul eder, boş metinde boş dizi döner', () => {
    assert.deepEqual(yazilar(''), []);
    assert.deepEqual(yazilar('ftp://ornek.test/a ve javascript:alert(1)'), [
      { tip: 'yazi', metin: 'ftp://ornek.test/a ve javascript:alert(1)' },
    ]);
  });
});

describe('akis', () => {
  it('gün başlıklarını (Bugün, Dün, Türkçe tarih) ve ilk bayrağını doğru üretir', () => {
    const ornekSatirlar = [
      { tarih: '2025-11-25', yon: 'gelen', gonderen: 'Ortak A', metin: '1' },
      { tarih: '2025-11-25', yon: 'gelen', gonderen: 'Ortak A', metin: '2' },
      { tarih: '2025-11-25', yon: 'gelen', gonderen: 'Ortak B', metin: '3' },
      { tarih: '2025-11-25', yon: 'giden', gonderen: 'Ben', metin: '4' },
      { tarih: '2025-12-31', yon: 'giden', gonderen: 'Ben', metin: '5' },
      { tarih: '2026-01-01', yon: 'giden', gonderen: 'Ben', metin: '6' },
    ];

    const sonuc = akis(ornekSatirlar, '2026-01-01');
    assert.deepEqual(
      sonuc.map((o) =>
        o.tip === 'gun'
          ? { tip: 'gun', tarih: o.tarih, yazi: o.yazi }
          : { tip: 'mesaj', metin: o.m.metin, ilk: o.ilk }
      ),
      [
        { tip: 'gun', tarih: '2025-11-25', yazi: '25 Kasım 2025' },
        { tip: 'mesaj', metin: '1', ilk: true },
        { tip: 'mesaj', metin: '2', ilk: false },
        { tip: 'mesaj', metin: '3', ilk: true },
        { tip: 'mesaj', metin: '4', ilk: true },
        { tip: 'gun', tarih: '2025-12-31', yazi: 'Dün' },
        { tip: 'mesaj', metin: '5', ilk: true },
        { tip: 'gun', tarih: '2026-01-01', yazi: 'Bugün' },
        { tip: 'mesaj', metin: '6', ilk: true },
      ]
    );
  });

  it('boş listede boş dizi döner', () => {
    assert.deepEqual(akis([], '2026-01-01'), []);
  });
});

describe('sureYazi, turYazi ve onizleme', () => {
  it('sureYazi saniyeyi biçimlendirir', () => {
    assert.equal(sureYazi(0), '0:00');
    assert.equal(sureYazi(5), '0:05');
    assert.equal(sureYazi(65), '1:05');
    assert.equal(sureYazi(600), '10:00');
    assert.equal(sureYazi(3665), '1:01:05');
    assert.equal(sureYazi(-1), '');
    assert.equal(sureYazi(null), '');
  });

  it('turYazi tüm mesaj türlerini eşler', () => {
    assert.equal(turYazi('belge'), 'Belge');
    assert.equal(turYazi('resim'), 'Fotoğraf');
    assert.equal(turYazi('video'), 'Video');
    assert.equal(turYazi('ses'), 'Sesli mesaj');
    assert.equal(turYazi('cikartma'), 'Çıkartma');
    assert.equal(turYazi('konum'), 'Konum');
    assert.equal(turYazi('kisi'), 'Kişi');
    assert.equal(turYazi('arama'), 'Arama');
    assert.equal(turYazi('silindi'), 'Bu mesaj silindi');
    assert.equal(turYazi('sistem'), '');
    assert.equal(turYazi('metin'), '');
    assert.equal(turYazi('yok'), '');
  });

  it('onizleme metnin ilk 80 harfini, yoksa ek adını, yoksa turYazi döner', () => {
    const uzun = 'a'.repeat(95);
    assert.equal(onizleme({ metin: uzun, tur: 'metin' }), 'a'.repeat(80));
    assert.equal(onizleme({ metin: 'Satır 1\nSatır 2', tur: 'metin' }), 'Satır 1 Satır 2');
    assert.equal(onizleme({ metin: '', ek_adi: 'dekont_ornek.pdf', tur: 'belge' }), 'dekont_ornek.pdf');
    assert.equal(
      onizleme({ metin: '', ek: { ad: 'fatura_ornek.pdf' }, tur: 'belge' }),
      'fatura_ornek.pdf'
    );
    assert.equal(onizleme({ metin: '', ek_adi: null, tur: 'resim' }), 'Fotoğraf');
    assert.equal(onizleme({ metin: '', tur: 'silindi' }), 'Bu mesaj silindi');
  });
});

describe('metinSatirlari', () => {
  it('aynı dakikadaki mesajlar dosyadaki sırayla dizilir', () => {
    const l = metinSatirlari([{ tarih: '2026-05-01', saat: '10:00', metin: 'a' }, { tarih: '2026-05-01', saat: '10:00', metin: 'b' }]);
    const taban = Date.parse('2026-05-01T07:00:00Z') * 1000;
    assert.deepEqual(l.map((x) => x.sira), [taban, taban + 1]);
  });
});

it('tek tutar: uzun numara tutar sayılmaz, birden çok tutar boş kalır', () => {
  assert.equal(tekTutar([1500.5]), 1500.5);
  for (const l of [[], [1, 2], [123456789012345]]) assert.equal(tekTutar(l), null);
});

describe('paketleriAyir', () => {
  const dosya = (yol, ad) => ({
    name: ad ?? yol.split(/[\\/]/).pop(),
    webkitRelativePath: yol,
  });

  it('tek pakette yalnız kok/kucuk altındaki geçerli resimleri alır', () => {
    const pJson = dosya('sohbet-a/paket.json');
    const r1 = dosya('sohbet-a/kucuk/ozet1.jpg');
    const r2 = dosya('sohbet-a/kucuk/ozet2.PNG');
    const alt = dosya('sohbet-a/kucuk/alt/ozet3.jpg');
    const metin = dosya('sohbet-a/kucuk/not.txt');
    const disari = dosya('sohbet-a/foto.jpg');

    const sonuc = paketleriAyir([pJson, r1, r2, alt, metin, disari]);
    assert.equal(sonuc.length, 1);
    assert.equal(sonuc[0].kok, 'sohbet-a');
    assert.equal(sonuc[0].dosya, pJson);
    assert.deepEqual(Array.from(sonuc[0].kucukler.keys()).sort(), ['ozet1', 'ozet2']);
    assert.equal(sonuc[0].kucukler.get('ozet1'), r1);
    assert.equal(sonuc[0].kucukler.get('ozet2'), r2);
  });

  it('üst klasörde iki paketi ayırır ve küçük resimleri karıştırmaz', () => {
    const pB = dosya('yedek/firma-b/paket.json');
    const rB = dosya('yedek/firma-b/kucuk/ortak.jpg');
    const pA = dosya('yedek/firma-a/paket.json');
    const rA = dosya('yedek/firma-a/kucuk/ortak.webp');
    const sahipsiz = dosya('yedek/diger/kucuk/baska.png');

    const sonuc = paketleriAyir([pB, rB, pA, rA, sahipsiz]);
    assert.deepEqual(sonuc.map((x) => x.kok), ['yedek/firma-a', 'yedek/firma-b']);
    assert.equal(sonuc[0].dosya, pA);
    assert.equal(sonuc[0].kucukler.size, 1);
    assert.equal(sonuc[0].kucukler.get('ortak'), rA);
    assert.equal(sonuc[1].dosya, pB);
    assert.equal(sonuc[1].kucukler.size, 1);
    assert.equal(sonuc[1].kucukler.get('ortak'), rB);
  });

  it('kökteki paket.json için kok boş olur ve büyük/küçük harf ayırmaz', () => {
    const pKok = { name: 'PAKET.JSON', webkitRelativePath: '' };
    const r1 = dosya('kucuk/a1.jpeg');
    const alt = dosya('kucuk/alt/a2.jpg');
    const kokResim = dosya('a3.jpg');

    const sonuc = paketleriAyir([pKok, r1, alt, kokResim]);
    assert.equal(sonuc.length, 1);
    assert.equal(sonuc[0].kok, '');
    assert.equal(sonuc[0].dosya, pKok);
    assert.deepEqual(Array.from(sonuc[0].kucukler.keys()), ['a1']);
    assert.equal(sonuc[0].kucukler.get('a1'), r1);
  });

  it('ters eğik çizgi içeren yolları / biçimine çevirir', () => {
    const p1 = dosya('yedek\\firma-1\\paket.json');
    const r1 = dosya('yedek\\firma-1\\kucuk\\resim1.jpg');
    const p2 = dosya('yedek\\firma-2\\Paket.Json');
    const r2 = dosya('yedek\\firma-2\\kucuk\\resim2.png');

    const sonuc = paketleriAyir([p2, r2, p1, r1]);
    assert.deepEqual(sonuc.map((x) => x.kok), ['yedek/firma-1', 'yedek/firma-2']);
    assert.equal(sonuc[0].kucukler.get('resim1'), r1);
    assert.equal(sonuc[1].kucukler.get('resim2'), r2);
  });

  it('paketsiz seçimde boş dizi döner', () => {
    assert.deepEqual(paketleriAyir([]), []);
    assert.deepEqual(
      paketleriAyir([dosya('yedek/not.txt'), dosya('yedek/kucuk/foto.jpg')]),
      []
    );
  });

  it('paketleri kok yoluna göre sayısal sıralar (2 önce 10)', () => {
    const sonuc = paketleriAyir([
      dosya('yedek/sohbet-10/paket.json'),
      dosya('yedek/sohbet-2/paket.json'),
      dosya('yedek/sohbet-1/paket.json'),
    ]);
    assert.deepEqual(
      sonuc.map((x) => x.kok),
      ['yedek/sohbet-1', 'yedek/sohbet-2', 'yedek/sohbet-10']
    );
  });
});

describe('telefon numarası', () => {
  it('her yazılışı tek biçime çevirir', () => {
    for (const x of ['0200 000 00 01', '200 000 00 01', '+90 200 000 00 01', '90 200 000 00 01', '0090 200 000 00 01', '0(200) 000-00-01']) assert.equal(telefonDuzelt(x), '+902000000001', x);
    assert.equal(telefonDuzelt('+49 30 0000001'), '+49300000001');
    assert.equal(telefonYaz('+902000000001'), '+90 200 000 00 01');
    assert.equal(telefonYaz('+49300000001'), '+49300000001');
    assert.equal(telefonYaz(null), '');
  });
  it('numara olmayanı almaz', () => {
    for (const x of ['', null, 'yok', '12345', '12.500', '+12', '0200 000 00 01 dahili 3', '+1234567890123456']) assert.equal(telefonDuzelt(x), null, String(x));
  });
  it('kişi kartındaki numara tutar sayılmaz', () => {
    const [s] = satirlar(ornekPaket([{ kimlik: 'k', zaman: '2026-01-01T10:00:00Z', yon: 'gelen', tur: 'kisi', metin: 'Kişi: Deneme · +90 200 000 00 01' }]), 'x');
    assert.equal(s.tutar, null);
  });
});

describe('iPhone düzeni yardımcıları', () => {
  it('liste zamanı: saat, Dün, gün adı, tarih (Türkiye saatiyle)', () => {
    assert.equal(listeZamani('2026-12-31T21:30:00+00:00', '2027-01-01'), '00:30');
    assert.equal(listeZamani('2026-12-31T20:30:00+00', '2027-01-01'), 'Dün');
    assert.equal(listeZamani('2026-12-28T09:00:00Z', '2027-01-01'), 'Pazartesi');
    assert.equal(listeZamani('2026-12-25T09:00:00Z', '2027-01-01'), '25.12.2026');
    assert.equal(listeZamani(null, '2027-01-01'), '');
  });
  it('liste süzgeci: arşiv ayrı durur, arama arşivi ve numarayı da bulur', () => {
    const l = [{ ad: 'Örnek Şantiye', tur: 'grup' }, { ad: 'Deneme', tur: 'kisi', okunmamis: 2, telefon: '+902000000001' }, { ad: 'Eski', tur: 'kisi', arsiv: true, okunmamis: -1, favori: true }, { ad: 'Yeni', tur: 'kisi', favori: true }];
    const ad = o => listeSuz(l, o).map(s => s.ad);
    assert.deepEqual(ad({}), ['Örnek Şantiye', 'Deneme', 'Yeni']);
    assert.deepEqual(ad({ sekme: 'okunmamis' }), ['Deneme']);
    assert.deepEqual(ad({ sekme: 'favori' }), ['Yeni']);
    assert.deepEqual(ad({ sekme: 'grup' }), ['Örnek Şantiye']);
    assert.deepEqual(ad({ arsiv: true }), ['Eski']);
    assert.deepEqual(ad({ kelime: 'esk' }), ['Eski']);
    assert.deepEqual(ad({ kelime: 'santiye' }), ['Örnek Şantiye']);
    assert.deepEqual(ad({ kelime: '0200 000' }), ['Deneme']);
  });
  it('WhatsApp bağı ve yanıt alıntısı', () => {
    assert.equal(waBagi('+902000000001', 'Tamam & geldi?'), 'https://wa.me/902000000001?text=Tamam%20%26%20geldi%3F');
    assert.equal(waBagi('', 'a'), 'https://wa.me/?text=a');
    assert.equal(yanitliMetin({ tur: 'metin', metin: 'Saat kaçta?' }, '10'), '> Saat kaçta?\n10');
    assert.equal(yanitliMetin(null, '10'), '10');
  });
  it('dışa aktarma WhatsApp dosyasının biçimindedir', () => {
    assert.equal(disaAktar([
      { tarih: '2026-12-31', saat: '17:40', yon: 'giden', gonderen: 'Ben', metin: 'Selam', tur: 'metin' },
      { tarih: '2026-12-31', saat: '17:41', yon: 'gelen', gonderen: 'X', metin: '', tur: 'belge', ek: { ad: 'a.pdf' } },
      { tarih: '2026-12-31', saat: '17:42', yon: 'gelen', gonderen: 'X', metin: '', tur: 'silindi' },
      { tarih: '2026-12-31', saat: null, yon: 'sistem', gonderen: '—', metin: 'Şifreli', tur: 'sistem' },
    ]), '[31.12.2026 17:40] Ben: Selam\n[31.12.2026 17:41] X: <ekli: a.pdf>\n[31.12.2026 17:42] X: Bu mesaj silindi\n[31.12.2026 00:00] Şifreli\n');
  });
});
