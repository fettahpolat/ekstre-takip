/* Germba İnşaat · Dosya kuryesi istemcisi (bağımlılıksız ES modülü) */

/* index.html'deki güvenlik kuralıyla aynı adres (tests/kurye-site.test.mjs denetler) */
export const KURYE_ADRES = 'https://muhasebe-dosya.fettahpolat.dev';

const AG_HATASI = 'Dosya kuryesine ulaşılamadı. İnternetinizi denetleyip yeniden deneyin.';
const BELLEK_SURE = 5 * 3600 * 1000;
const AC_PARCA = 200;
const YUKLE_BEKLE = [1000, 3000, 8000];

function hataYap(mesaj, kod) {
  const e = new Error(mesaj);
  if (kod !== undefined) e.kod = kod;
  return e;
}

function yenidenDenenmez(e) {
  return e && typeof e.kod === 'number' && e.kod >= 400 && e.kod < 500 && e.kod !== 429;
}

function bellekAnahtari({ id, ad, tur }) {
  return JSON.stringify([String(id ?? ''), String(ad ?? ''), String(tur ?? '')]);
}

async function yanitHata(r) {
  const d = await r.json().catch(() => null);
  const mesaj = d && typeof d.hata === 'string' && d.hata.trim()
    ? d.hata
    : `Kurye hatası (${r.status}).`;
  return hataYap(mesaj, r.status);
}

export function kuryeKur({
  adres,
  jeton,
  getir = (...a) => fetch(...a),
  bekle = ms => new Promise(r => setTimeout(r, ms)),
  simdi = () => Date.now()
} = {}) {
  if (typeof adres !== 'string' || !adres.startsWith('https://')) {
    throw hataYap('Kurye adresi https:// ile başlamalı.');
  }
  const taban = adres.replace(/\/+$/, '');
  let koken;
  try {
    const u = new URL(taban);
    if (u.protocol !== 'https:' || !u.hostname) throw 0;
    koken = u.origin;
  } catch {
    throw hataYap('Kurye adresi geçersiz.');
  }
  const dOnek = koken + '/d/';
  const onbellek = new Map();

  async function yetkiAl() {
    const ham = typeof jeton === 'function' ? await jeton() : '';
    const temiz = typeof ham === 'string' ? ham.trim() : '';
    const saf = temiz.replace(/^bearer\s+/i, '').trim();
    if (!saf) throw hataYap('Oturum açın.', 401);
    return 'Bearer ' + saf;
  }

  async function jsonIstek(yontem, yol, govde, ham = false) {
    const authorization = await yetkiAl();
    const headers = { authorization };
    const secenek = { method: yontem, headers };
    if (govde !== undefined) {
      if (ham) {
        secenek.body = govde;
      } else {
        headers['content-type'] = 'application/json';
        secenek.body = JSON.stringify(govde);
      }
    }
    let r;
    try {
      r = await getir(taban + yol, secenek);
    } catch {
      throw hataYap(AG_HATASI);
    }
    if (!r.ok) throw await yanitHata(r);
    const d = await r.json().catch(() => null);
    if (!d || typeof d !== 'object') throw hataYap('Kurye yanıtı okunamadı.', r.status);
    return d;
  }

  async function adresler(liste) {
    const sonuc = new Map();
    if (!Array.isArray(liste) || liste.length === 0) return sonuc;

    const istenecek = [];
    const gorulen = new Set();
    const an = simdi();

    for (const oge of liste) {
      if (!oge || !oge.id || gorulen.has(oge.id)) continue;
      gorulen.add(oge.id);
      const k = bellekAnahtari(oge);
      const kayit = onbellek.get(k);
      if (kayit && kayit.son > an) {
        sonuc.set(oge.id, kayit.adres);
      } else {
        if (kayit) onbellek.delete(k);
        istenecek.push({ oge, k });
      }
    }

    for (let i = 0; i < istenecek.length; i += AC_PARCA) {
      const parca = istenecek.slice(i, i + AC_PARCA);
      const d = await jsonIstek('POST', '/ac', {
        liste: parca.map(({ oge }) => ({ id: oge.id, ad: oge.ad, tur: oge.tur }))
      });
      if (!Array.isArray(d.adresler)) throw hataYap('Kurye adres listesi döndürmedi.');

      const gelen = new Map();
      for (const a of d.adresler) {
        let u = null;
        if (a && typeof a.adres === 'string' && a.adres.startsWith(dOnek)) {
          try { u = new URL(a.adres); } catch { u = null; }
        }
        if (!a || typeof a.id !== 'string' || !u || u.origin !== koken ||
            !u.pathname.startsWith('/d/') || u.pathname.length <= 3) {
          throw hataYap('Kurye geçersiz dosya adresi döndürdü.');
        }
        gelen.set(a.id, a.adres);
      }

      const son = simdi() + BELLEK_SURE;
      for (const { oge, k } of parca) {
        const bag = gelen.get(oge.id);
        if (!bag) throw hataYap('Kurye eksik dosya adresi döndürdü.');
        onbellek.set(k, { id: oge.id, adres: bag, son });
        sonuc.set(oge.id, bag);
      }
    }

    return sonuc;
  }

  async function oku({ id, ad, tur }, ilerleme) {
    const oge = { id, ad, tur };
    const k = bellekAnahtari(oge);
    const hedefTur = tur || '';

    for (let deneme = 0; deneme < 2; deneme++) {
      const bag = (await adresler([oge])).get(id);
      if (!bag) throw hataYap('Dosya adresi alınamadı.');

      let r;
      try {
        r = await getir(bag, { method: 'GET', credentials: 'omit' });
      } catch {
        throw hataYap(AG_HATASI);
      }

      if ((r.status === 403 || r.status === 410) && deneme === 0) {
        if (r.body && typeof r.body.cancel === 'function') await r.body.cancel().catch(() => {});
        onbellek.delete(k);
        continue;
      }
      if (!r.ok) throw await yanitHata(r);

      if (r.body && typeof r.body.getReader === 'function') {
        const hamToplam = Number(r.headers && typeof r.headers.get === 'function'
          ? r.headers.get('content-length')
          : 0);
        const toplam = Number.isFinite(hamToplam) && hamToplam > 0 ? hamToplam : 0;
        const okuyucu = r.body.getReader();
        const parcalar = [];
        let inen = 0;
        while (true) {
          let adim;
          try {
            adim = await okuyucu.read();
          } catch {
            throw hataYap(AG_HATASI);
          }
          if (adim.done) break;
          if (adim.value) {
            parcalar.push(adim.value);
            inen += adim.value.byteLength;
            if (typeof ilerleme === 'function') ilerleme(inen, toplam);
          }
        }
        return new Blob(parcalar, { type: hedefTur });
      }

      let b;
      try {
        b = await r.blob();
      } catch {
        throw hataYap(AG_HATASI);
      }
      if (b instanceof Blob && (!hedefTur || b.type === hedefTur.toLowerCase())) return b;
      return new Blob([b], { type: hedefTur });
    }
  }

  async function yukle({ ad, tur, blob, ozet, klasor }, ilerleme) {
    if (!blob || typeof blob.slice !== 'function' || typeof blob.size !== 'number') {
      throw hataYap('Dosya geçersiz.');
    }
    const boyut = blob.size;
    const baslangic = await jsonIstek('POST', '/yukle', {
      ad,
      tur: tur || blob.type || 'application/octet-stream',
      boyut,
      ozet,
      klasor
    });
    if (baslangic.var && baslangic.id) {
      if (typeof ilerleme === 'function') ilerleme(boyut, boyut);
      return baslangic.id;
    }

    const bilet = baslangic.bilet;
    const parca = baslangic.parca;
    if (typeof bilet !== 'string' || !bilet || !Number.isSafeInteger(parca) || parca < 1) {
      throw hataYap('Yükleme başlatılamadı.');
    }

    let bas = 0;
    let enIleri = 0;
    let hataSayisi = 0;
    let durumSor = false;

    while (bas < boyut) {
      if (durumSor) {
        try {
          const d = await jsonIstek('GET', '/yukle?' + new URLSearchParams({ b: bilet }));
          if (d.bitti && d.id) {
            if (typeof ilerleme === 'function') ilerleme(boyut, boyut);
            return d.id;
          }
          if (typeof d.sonraki !== 'number' || !Number.isSafeInteger(d.sonraki) ||
              d.sonraki < 0 || d.sonraki >= boyut) {
            throw hataYap('Yükleme konumu okunamadı.');
          }
          bas = d.sonraki;
          if (bas > enIleri) {
            enIleri = bas;
            hataSayisi = 0;
            if (typeof ilerleme === 'function') ilerleme(enIleri, boyut);
          }
          durumSor = false;
        } catch (e) {
          if (yenidenDenenmez(e) || hataSayisi >= YUKLE_BEKLE.length) throw e;
          await bekle(YUKLE_BEKLE[hataSayisi++]);
        }
        continue;
      }

      const n = Math.min(parca, boyut - bas);
      try {
        const d = await jsonIstek(
          'PUT',
          '/yukle?' + new URLSearchParams({ b: bilet, bas: String(bas), n: String(n) }),
          blob.slice(bas, bas + n),
          true
        );
        if (d.bitti && d.id) {
          if (typeof ilerleme === 'function') ilerleme(boyut, boyut);
          return d.id;
        }
        if (typeof d.sonraki !== 'number' || !Number.isSafeInteger(d.sonraki) ||
            d.sonraki <= bas || d.sonraki >= boyut) {
          throw hataYap('Yükleme ilerlemiyor.');
        }
        bas = d.sonraki;
        if (bas > enIleri) {
          enIleri = bas;
          hataSayisi = 0;
          if (typeof ilerleme === 'function') ilerleme(enIleri, boyut);
        }
      } catch (e) {
        if (yenidenDenenmez(e) || hataSayisi >= YUKLE_BEKLE.length) throw e;
        await bekle(YUKLE_BEKLE[hataSayisi++]);
        durumSor = true;
      }
    }

    throw hataYap('Yükleme tamamlanamadı.');
  }

  async function sil(id) {
    const d = await jsonIstek('POST', '/sil', { id });
    for (const [k, v] of onbellek) {
      if (v.id === id) onbellek.delete(k);
    }
    return d;
  }

  function durum() {
    return jsonIstek('GET', '/durum');
  }

  return { adresler, oku, yukle, sil, durum };
}

export async function sirayla(liste, es, is) {
  const ogeler = Array.from(liste || []);
  if (ogeler.length === 0) return [];
  const sinir = Math.max(1, Math.floor(Number(es) || 1));
  const sonuclar = new Array(ogeler.length);
  let sira = 0;

  async function isci() {
    while (sira < ogeler.length) {
      const i = sira++;
      try {
        sonuclar[i] = { deger: await is(ogeler[i], i) };
      } catch (hata) {
        sonuclar[i] = { hata };
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(sinir, ogeler.length) }, isci));
  return sonuclar;
}
