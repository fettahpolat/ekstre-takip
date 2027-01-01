import test from 'node:test';
import assert from 'node:assert/strict';
import { kuryeKur, sirayla } from '../js/kurye.js';

const ADRES = 'https://kurye.ornek.test';
const OZET = 'a'.repeat(64);
const AG_MESAJ = 'Dosya kuryesine ulaşılamadı. İnternetinizi denetleyip yeniden deneyin.';

function jsonYanit(veri, status = 200) {
  return new Response(JSON.stringify(veri), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

function akisYanit(parcalar, { status = 200, toplam, tur = 'application/octet-stream' } = {}) {
  const body = new ReadableStream({
    start(denetim) {
      for (const p of parcalar) denetim.enqueue(p);
      denetim.close();
    }
  });
  const headers = { 'content-type': tur };
  if (toplam !== undefined) headers['content-length'] = String(toplam);
  return new Response(body, { status, headers });
}

test('kuryeKur adres denetimi ve sondaki bölü işareti temizliği', async () => {
  assert.throws(() => kuryeKur({ adres: 'http://kurye.ornek.test', jeton: async () => 'j' }), /https:\/\//);
  assert.throws(() => kuryeKur({ adres: 'https://', jeton: async () => 'j' }), /geçersiz/);

  let istenenAdres = '';
  const k = kuryeKur({
    adres: ADRES + '///',
    jeton: async () => 'jeton-ornek-1',
    getir: async url => {
      istenenAdres = url;
      return jsonYanit({ bagli: true, dolu: 100, sinir: 1000 });
    }
  });

  const d = await k.durum();
  assert.equal(istenenAdres, ADRES + '/durum');
  assert.deepEqual(d, { bagli: true, dolu: 100, sinir: 1000 });
});

test('jeton her istekte yeniden çağrılır, boşsa Oturum açın. hatası verir', async () => {
  let sayac = 0;
  const yetkiler = [];
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => {
      sayac++;
      return sayac === 3 ? '' : 'jeton-' + sayac;
    },
    getir: async (url, sec) => {
      yetkiler.push(sec.headers.authorization);
      return jsonYanit({ bagli: true, dolu: 0, sinir: null });
    }
  });

  await k.durum();
  await k.durum();
  await assert.rejects(() => k.durum(), e => e.message === 'Oturum açın.');
  assert.deepEqual(yetkiler, ['Bearer jeton-1', 'Bearer jeton-2']);
});

test('adresler: 200lük parçalar, tekilleştirme, 5 saatlik bellek ve anahtar ayrımı', async () => {
  let saat = 1_000_000;
  const parcaBoyutlari = [];
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    simdi: () => saat,
    getir: async (url, sec) => {
      assert.equal(url, ADRES + '/ac');
      const g = JSON.parse(sec.body);
      parcaBoyutlari.push(g.liste.length);
      return jsonYanit({
        adresler: g.liste.map(x => ({ id: x.id, adres: `${ADRES}/d/b_${x.id}_${saat}` }))
      });
    }
  });

  const liste = Array.from({ length: 450 }, (_, i) => ({
    id: 'dosya_ornek_' + String(i).padStart(4, '0'),
    ad: `belge_${i}.pdf`,
    tur: 'application/pdf'
  }));
  /* Yinelenen kimlik bir kez istenmeli */
  liste.push({ ...liste[0] }, { ...liste[1] });

  const h1 = await k.adresler(liste);
  assert.equal(h1.size, 450);
  assert.deepEqual(parcaBoyutlari, [200, 200, 50]);

  /* 5 saatten az süre geçti: bellekten gelir */
  saat += 4 * 3600 * 1000;
  const h2 = await k.adresler([liste[0]]);
  assert.equal(h2.get(liste[0].id), h1.get(liste[0].id));
  assert.equal(parcaBoyutlari.length, 3);

  /* Aynı id farklı ad/tur: yeniden istenir */
  const h3 = await k.adresler([{ id: liste[0].id, ad: 'yeni_ad.pdf', tur: 'application/pdf' }]);
  assert.notEqual(h3.get(liste[0].id), h1.get(liste[0].id));
  assert.equal(parcaBoyutlari.length, 4);

  /* 5 saat dolunca bellek düşer, yeniden istenir */
  saat += 2 * 3600 * 1000;
  const h4 = await k.adresler([liste[0]]);
  assert.notEqual(h4.get(liste[0].id), h1.get(liste[0].id));
  assert.equal(parcaBoyutlari.length, 5);
});

test('adresler: kendi kökeni + /d/ ile başlamayan adresi reddeder', async () => {
  const k1 = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    getir: async () => jsonYanit({
      adresler: [{ id: 'dosya_ornek_0001', adres: 'https://baska.ornek.test/d/bilet1' }]
    })
  });
  await assert.rejects(
    () => k1.adresler([{ id: 'dosya_ornek_0001', ad: 'a.pdf', tur: 'application/pdf' }]),
    /geçersiz dosya adresi/
  );

  const k2 = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    getir: async () => jsonYanit({
      adresler: [{ id: 'dosya_ornek_0001', adres: ADRES + '/baska/bilet1' }]
    })
  });
  await assert.rejects(
    () => k2.adresler([{ id: 'dosya_ornek_0001', ad: 'a.pdf', tur: 'application/pdf' }]),
    /geçersiz dosya adresi/
  );
});

test('oku: credentials omit, authorization yok, akış ilerlemesi ve Blob türü', async () => {
  const istekler = [];
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    getir: async (url, sec) => {
      istekler.push({ url, sec });
      if (url === ADRES + '/ac') {
        return jsonYanit({
          adresler: [{ id: 'dosya_ornek_0001', adres: ADRES + '/d/bilet_akis' }]
        });
      }
      return akisYanit(
        [new Uint8Array([65, 66, 67]), new Uint8Array([68, 69])],
        { toplam: 5, tur: 'application/octet-stream' }
      );
    }
  });

  const adimlar = [];
  const b = await k.oku(
    { id: 'dosya_ornek_0001', ad: 'ornek.pdf', tur: 'application/pdf' },
    (inen, toplam) => adimlar.push([inen, toplam])
  );

  assert.equal(b.type, 'application/pdf');
  assert.equal(await b.text(), 'ABCDE');
  assert.deepEqual(adimlar, [[3, 5], [5, 5]]);

  const indirme = istekler[1];
  assert.equal(indirme.url, ADRES + '/d/bilet_akis');
  assert.equal(indirme.sec.credentials, 'omit');
  assert.equal(indirme.sec.headers?.authorization, undefined);
});

test('oku: gövde akış değilse blob() kullanır', async () => {
  let blobCagrildi = false;
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    getir: async url => {
      if (url === ADRES + '/ac') {
        return jsonYanit({
          adresler: [{ id: 'dosya_ornek_0002', adres: ADRES + '/d/bilet_blob' }]
        });
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        body: null,
        async blob() {
          blobCagrildi = true;
          return new Blob(['deneme'], { type: 'application/octet-stream' });
        }
      };
    }
  });

  const b = await k.oku({ id: 'dosya_ornek_0002', ad: 'resim.png', tur: 'image/png' });
  assert.equal(blobCagrildi, true);
  assert.equal(b.type, 'image/png');
  assert.equal(await b.text(), 'deneme');
});

test('oku: 403/410 gelince belleği silip bir kez yeni adresle dener', async () => {
  let acSayi = 0;
  let indirSayi = 0;
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    getir: async url => {
      if (url === ADRES + '/ac') {
        acSayi++;
        return jsonYanit({
          adresler: [{ id: 'dosya_ornek_0003', adres: `${ADRES}/d/bilet_${acSayi}` }]
        });
      }
      indirSayi++;
      if (url.endsWith('/bilet_1')) return jsonYanit({ hata: 'Süresi doldu.' }, 410);
      return akisYanit([new Uint8Array([79, 75])], { toplam: 2 });
    }
  });

  const oge = { id: 'dosya_ornek_0003', ad: 'ek.pdf', tur: 'application/pdf' };
  await k.adresler([oge]); // belleğe alır
  const b = await k.oku(oge);
  assert.equal(await b.text(), 'OK');
  assert.equal(acSayi, 2);
  assert.equal(indirSayi, 2);

  /* İkinci deneme de 403 verirse döngüye girmeden hata atar */
  let ac2 = 0;
  const k2 = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    getir: async url => {
      if (url === ADRES + '/ac') {
        ac2++;
        return jsonYanit({
          adresler: [{ id: 'dosya_ornek_0004', adres: `${ADRES}/d/yasak_${ac2}` }]
        });
      }
      return jsonYanit({ hata: 'Bağlantı geçersiz.' }, 403);
    }
  });
  await assert.rejects(
    () => k2.oku({ id: 'dosya_ornek_0004', ad: 'x.pdf', tur: 'application/pdf' }),
    e => e.message === 'Bağlantı geçersiz.' && e.kod === 403
  );
  assert.equal(ac2, 2);
});

test('yukle: var:true ise hemen id döner, PUT yapmaz', async () => {
  const cagrilan = [];
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    getir: async (url, sec) => {
      cagrilan.push(sec.method + ' ' + new URL(url).pathname);
      return jsonYanit({ var: true, id: 'dosya_mevcut_001' });
    }
  });

  const id = await k.yukle({
    ad: 'fatura.pdf',
    tur: 'application/pdf',
    blob: new Blob(['12345']),
    ozet: OZET,
    klasor: ['2026', 'Gider']
  });
  assert.equal(id, 'dosya_mevcut_001');
  assert.deepEqual(cagrilan, ['POST /yukle']);
});

test('yukle: çok parçalı gönderim ve ilerleme bildirimi', async () => {
  const parcalar = [];
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    getir: async (url, sec) => {
      const u = new URL(url);
      if (sec.method === 'POST' && u.pathname === '/yukle') {
        const g = JSON.parse(sec.body);
        assert.equal(g.boyut, 10);
        assert.equal(g.ozet, OZET);
        assert.deepEqual(g.klasor, ['2026', 'Deneme']);
        return jsonYanit({ bilet: 'bilet_yukle_1', parca: 4 });
      }
      if (sec.method === 'PUT' && u.pathname === '/yukle') {
        assert.equal(u.searchParams.get('b'), 'bilet_yukle_1');
        const bas = Number(u.searchParams.get('bas'));
        const n = Number(u.searchParams.get('n'));
        parcalar.push({ bas, n, metin: await sec.body.text() });
        return bas + n < 10
          ? jsonYanit({ sonraki: bas + n })
          : jsonYanit({ bitti: true, id: 'dosya_yeni_0001' });
      }
      throw new Error('Beklenmeyen istek: ' + sec.method + ' ' + url);
    }
  });

  const ilerlemeler = [];
  const id = await k.yukle(
    {
      ad: 'deneme.txt',
      tur: 'text/plain',
      blob: new Blob(['abcdefghij']),
      ozet: OZET,
      klasor: ['2026', 'Deneme']
    },
    (giden, toplam) => ilerlemeler.push([giden, toplam])
  );

  assert.equal(id, 'dosya_yeni_0001');
  assert.deepEqual(parcalar, [
    { bas: 0, n: 4, metin: 'abcd' },
    { bas: 4, n: 4, metin: 'efgh' },
    { bas: 8, n: 2, metin: 'ij' }
  ]);
  assert.deepEqual(ilerlemeler, [[4, 10], [8, 10], [10, 10]]);
});

test('yukle: ağ/5xx/429 hatalarında 1s-3s-8s bekler, GET /yukle?b= ile sürdürür ve sınırda durur', async () => {
  /* Önce kurtarılabilir senaryo: 502 + ağ + 429, sonra kaldığı yerden bitirir */
  const beklemeler = [];
  let putSayi = 0;
  let getSayi = 0;
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    bekle: async ms => { beklemeler.push(ms); },
    getir: async (url, sec) => {
      const u = new URL(url);
      if (sec.method === 'POST' && u.pathname === '/yukle') {
        return jsonYanit({ bilet: 'b_kurtar', parca: 5 });
      }
      if (sec.method === 'GET' && u.pathname === '/yukle') {
        assert.equal(u.searchParams.get('b'), 'b_kurtar');
        getSayi++;
        return jsonYanit({ sonraki: getSayi === 1 ? 0 : 5 });
      }
      if (sec.method === 'PUT' && u.pathname === '/yukle') {
        putSayi++;
        const bas = Number(u.searchParams.get('bas'));
        if (putSayi === 1) return jsonYanit({ hata: 'Geçici 502' }, 502);
        if (putSayi === 2) throw new TypeError('network down');
        if (putSayi === 3) return jsonYanit({ hata: 'Yavaşla' }, 429);
        assert.equal(bas, 5);
        return jsonYanit({ bitti: true, id: 'dosya_kurtarilan' });
      }
      throw new Error('Beklenmeyen istek');
    }
  });

  const id = await k.yukle({
    ad: 'a.bin',
    tur: 'application/octet-stream',
    blob: new Blob(['abcdefghij']),
    ozet: OZET,
    klasor: ['2026']
  });
  assert.equal(id, 'dosya_kurtarilan');
  assert.deepEqual(beklemeler, [1000, 3000, 1000]);
  assert.equal(getSayi, 3);

  /* Art arda tüm denemeler başarısız olursa hata verir */
  const beklemeler2 = [];
  const k2 = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    bekle: async ms => { beklemeler2.push(ms); },
    getir: async (url, sec) => {
      if (sec.method === 'POST') return jsonYanit({ bilet: 'b_bozuk', parca: 5 });
      if (sec.method === 'GET') return jsonYanit({ sonraki: 0 });
      return jsonYanit({ hata: 'Drive yanıt vermedi.' }, 502);
    }
  });

  await assert.rejects(
    () => k2.yukle({
      ad: 'b.bin',
      tur: 'application/octet-stream',
      blob: new Blob(['abcdefghij']),
      ozet: OZET,
      klasor: ['2026']
    }),
    e => e.message === 'Drive yanıt vermedi.' && e.kod === 502
  );
  assert.deepEqual(beklemeler2, [1000, 3000, 8000]);
});

test('yukle: sonraki ilerlemiyorsa başarısızlık sayılır, sonsuz döngü olmaz', async () => {
  const beklemeler = [];
  let putSayi = 0;
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    bekle: async ms => { beklemeler.push(ms); },
    getir: async (url, sec) => {
      if (sec.method === 'POST') return jsonYanit({ bilet: 'b_takili', parca: 4 });
      if (sec.method === 'GET') return jsonYanit({ sonraki: 0 });
      putSayi++;
      return jsonYanit({ sonraki: 0 });
    }
  });

  await assert.rejects(
    () => k.yukle({
      ad: 'takili.bin',
      tur: 'application/octet-stream',
      blob: new Blob(['01234567']),
      ozet: OZET,
      klasor: ['2026']
    }),
    /ilerlemiyor/
  );
  assert.deepEqual(beklemeler, [1000, 3000, 8000]);
  assert.equal(putSayi, 4);
});

test('yukle: 4xx (429 hariç) yeniden denenmez', async () => {
  const beklemeler = [];
  let putSayi = 0;
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    bekle: async ms => { beklemeler.push(ms); },
    getir: async (url, sec) => {
      if (sec.method === 'POST') return jsonYanit({ bilet: 'b_409', parca: 4 });
      putSayi++;
      return jsonYanit({ hata: 'Yükleme yarıda kaldı. Baştan dene.' }, 409);
    }
  });

  await assert.rejects(
    () => k.yukle({
      ad: 'bozuk.bin',
      tur: 'application/octet-stream',
      blob: new Blob(['01234567']),
      ozet: OZET,
      klasor: ['2026']
    }),
    e => e.message === 'Yükleme yarıda kaldı. Baştan dene.' && e.kod === 409
  );
  assert.equal(putSayi, 1);
  assert.deepEqual(beklemeler, []);
});

test('sil, durum ve hata biçimi (ağ hatası ve sunucu hatası)', async () => {
  let acSayi = 0;
  let silGovde = null;
  const k = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    getir: async (url, sec) => {
      const yol = new URL(url).pathname;
      if (yol === '/ac') {
        acSayi++;
        return jsonYanit({
          adresler: [{ id: 'dosya_sil_0001', adres: `${ADRES}/d/s_${acSayi}` }]
        });
      }
      if (yol === '/sil') {
        silGovde = JSON.parse(sec.body);
        return jsonYanit({ ok: true });
      }
      if (yol === '/durum') {
        return jsonYanit({ hata: 'Depo bağlı değil.' }, 503);
      }
      throw new Error('Beklenmeyen yol');
    }
  });

  const oge = { id: 'dosya_sil_0001', ad: 'sil.pdf', tur: 'application/pdf' };
  await k.adresler([oge]);
  const s = await k.sil(oge.id);
  assert.deepEqual(s, { ok: true });
  assert.deepEqual(silGovde, { id: oge.id });

  /* sil sonrası önbellek temizlenmiş olmalı */
  await k.adresler([oge]);
  assert.equal(acSayi, 2);

  /* kurye {hata} ve kod */
  await assert.rejects(() => k.durum(), e => e.message === 'Depo bağlı değil.' && e.kod === 503);

  /* ağ hatası */
  const kopuk = kuryeKur({
    adres: ADRES,
    jeton: async () => 'jeton-ornek',
    getir: async () => { throw new TypeError('Failed to fetch'); }
  });
  await assert.rejects(() => kopuk.durum(), e => e.message === AG_MESAJ && e.kod === undefined);
});

test('sirayla: eşzamanlılık sınırı, sıralı sonuç ve hata yalıtımı', async () => {
  let etkin = 0;
  let enCok = 0;
  const sureler = [30, 5, 20, 10, 1];

  const sonuclar = await sirayla(sureler, 2, async (ms, i) => {
    etkin++;
    if (etkin > enCok) enCok = etkin;
    await new Promise(r => setTimeout(r, ms));
    etkin--;
    if (i === 2) throw new Error('patladi');
    return `sonuc-${i}`;
  });

  assert.equal(enCok, 2);
  assert.equal(sonuclar.length, 5);
  assert.deepEqual(sonuclar[0], { deger: 'sonuc-0' });
  assert.deepEqual(sonuclar[1], { deger: 'sonuc-1' });
  assert.equal(sonuclar[2].hata.message, 'patladi');
  assert.equal('deger' in sonuclar[2], false);
  assert.deepEqual(sonuclar[3], { deger: 'sonuc-3' });
  assert.deepEqual(sonuclar[4], { deger: 'sonuc-4' });
});
