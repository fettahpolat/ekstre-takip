import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import kurye, { bellegiSil } from '../kurye/kurye.js';

const KURYE = 'https://kurye.ornek';
const SITE = 'https://panel.ornek';
const SAHIP = 'Bearer sahip-jeton-001';
const MISAFIR = 'Bearer misafir-jeton-002';

/* Node 22'de Cloudflare FixedLengthStream yoktur; TransformStream ile sahtesi kurulur */
class SahteFixedLengthStream extends TransformStream {
  constructor(beklenen) {
    let toplam = 0;
    super({
      transform(parca, denetleyici) {
        const u = parca instanceof Uint8Array ? parca : new Uint8Array(parca);
        toplam += u.byteLength;
        if (toplam > beklenen) {
          denetleyici.error(new TypeError('Akış beklenenden uzun'));
          return;
        }
        denetleyici.enqueue(u);
      },
      flush(denetleyici) {
        if (toplam !== beklenen) denetleyici.error(new TypeError('Akış beklenenden kısa'));
      }
    });
  }
}

async function sha256Hex(veri) {
  const u = typeof veri === 'string' ? new TextEncoder().encode(veri) : veri;
  const oz = await crypto.subtle.digest('SHA-256', u);
  return [...new Uint8Array(oz)].map(x => x.toString(16).padStart(2, '0')).join('');
}

function depoYap(baslangic = {}) {
  const m = new Map(Object.entries(baslangic));
  return {
    m,
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async put(k, v) { m.set(k, String(v)); },
    async delete(k) { m.delete(k); }
  };
}

function ortamKur(ayar = {}) {
  bellegiSil();
  const depo = depoYap(ayar.depo ?? {
    gizli: 'test-gizli-anahtar-0123456789abcdef',
    yenileme: 'test-yenileme-jeton',
    hesap: 'hesap-001'
  });
  const env = {
    SUPABASE_URL: 'https://sb.ornek',
    SUPABASE_ANAHTAR: 'acik-anahtar-ornek',
    SITELER: `${SITE} https://yedek.ornek`,
    GOOGLE_KIMLIK: 'google-kimlik-ornek',
    GOOGLE_GIZLI: 'google-gizli-ornek',
    KURULUM_SIFRESI: 'deneme-kurulum-sifresi-1234',
    DEPO: depo
  };

  const dosyalar = new Map();
  const oturumlar = new Map();
  let sayac = 0;
  const iz = {
    driveIstek: 0,
    klasorAcilan: [],
    silinenler: [],
    copKutusu: [],
    govdeIptal: false
  };

  for (const d of ayar.dosyalar || []) {
    dosyalar.set(d.id, {
      trashed: false,
      appProperties: {},
      ...d
    });
  }

  globalThis.fetch = async (girdi, o = {}) => {
    const adres = typeof girdi === 'string' ? girdi : girdi.url;
    const u = new URL(adres);
    const yontem = (o.method || 'GET').toUpperCase();
    const baslik = new Headers(o.headers || {});

    /* Sahte Supabase */
    if (u.origin === env.SUPABASE_URL) {
      if (ayar.supabaseAgHatasi) throw new TypeError('Ağ bağlantısı koptu');
      if (ayar.supabaseDurum) return Response.json({ message: 'hata' }, { status: ayar.supabaseDurum });
      assert.equal(u.pathname, '/rest/v1/rpc/sahip_mi');
      assert.equal(baslik.get('apikey'), env.SUPABASE_ANAHTAR);
      const yetki = baslik.get('authorization');
      if (yetki === SAHIP) return Response.json(true);
      return Response.json(false);
    }

    /* Sahte Google OAuth */
    if (u.origin === 'https://oauth2.googleapis.com' && u.pathname === '/token') {
      iz.driveIstek++;
      const p = new URLSearchParams(String(o.body || ''));
      if (p.get('grant_type') === 'refresh_token') {
        return Response.json({ access_token: 'erisim-jeton-1', expires_in: 3600 });
      }
      if (p.get('grant_type') === 'authorization_code') {
        return Response.json({
          access_token: 'erisim-jeton-kurulum',
          refresh_token: 'yeni-yenileme-jeton',
          scope: ayar.oauthScope ?? 'https://www.googleapis.com/auth/drive.file'
        });
      }
      return Response.json({ error: 'invalid_request' }, { status: 400 });
    }

    /* Sahte Google Drive */
    if (u.origin === 'https://www.googleapis.com') {
      iz.driveIstek++;

      /* Hakkında / kota / kullanıcı */
      if (u.pathname === '/drive/v3/about' && yontem === 'GET') {
        const alan = u.searchParams.get('fields') || '';
        if (alan.includes('storageQuota')) {
          return Response.json({ storageQuota: { usage: '2097152', limit: '16106127360' } });
        }
        return Response.json({
          user: {
            permissionId: ayar.hesapKimlik || 'hesap-001',
            emailAddress: 'deneme@ornek.invalid'
          }
        });
      }

      /* Sürdürülebilir yükleme oturumu başlatma */
      if (u.pathname === '/upload/drive/v3/files' && yontem === 'POST') {
        const meta = JSON.parse(String(o.body || '{}'));
        const boyut = Number(baslik.get('x-upload-content-length'));
        const oturumAdres = 'https://www.googleapis.com/upload/oturum/' + (++sayac);
        oturumlar.set(oturumAdres, { meta, boyut, tampon: new Uint8Array(boyut), alinan: 0 });
        return new Response(null, { status: 200, headers: { location: oturumAdres } });
      }

      /* Sürdürülebilir yükleme parçası / durum sorgusu */
      if (u.pathname.startsWith('/upload/oturum/') && yontem === 'PUT') {
        const ot = oturumlar.get(adres);
        if (!ot) return new Response(null, { status: 404 });
        const cr = baslik.get('content-range') || '';
        if (cr.startsWith('bytes */')) {
          if (ot.alinan === 0) return new Response(null, { status: 308 });
          if (ot.alinan < ot.boyut) {
            return new Response(null, { status: 308, headers: { range: `bytes=0-${ot.alinan - 1}` } });
          }
        }
        const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(cr);
        if (m) {
          const bas = Number(m[1]), son = Number(m[2]);
          const parca = o.body ? new Uint8Array(await new Response(o.body).arrayBuffer()) : new Uint8Array(0);
          ot.tampon.set(parca, bas);
          ot.alinan = son + 1;
          if (ot.alinan < ot.boyut) {
            return new Response(null, { status: 308, headers: { range: `bytes=0-${ot.alinan - 1}` } });
          }
        }
        const id = 'dosya_' + String(++sayac).padStart(8, '0');
        const gercekOzet = await sha256Hex(ot.tampon);
        const donenOzet = ayar.ozetBoz ? '0'.repeat(64) : (ayar.ozetEksik ? undefined : gercekOzet);
        dosyalar.set(id, {
          id,
          name: ot.meta.name,
          mimeType: ot.meta.mimeType,
          parents: ot.meta.parents || [],
          appProperties: ot.meta.appProperties || {},
          trashed: false,
          data: ot.tampon.slice(),
          sha256Checksum: donenOzet
        });
        if (ayar.ozetSonradan) return Response.json({ id });
        if (ayar.ozetEksik) return Response.json({ id, size: String(ot.boyut) });
        return Response.json({ id, size: String(ot.boyut), sha256Checksum: donenOzet });
      }

      /* Dosya/klasör arama */
      if (u.pathname === '/drive/v3/files' && yontem === 'GET') {
        const q = u.searchParams.get('q') || '';
        const mk = /key='mk' and value='([0-9a-f]{32})'/.exec(q);
        const oz = /key='ozet' and value='([0-9a-f]{64})'/.exec(q);
        if (mk && ayar.klasorGecikmeMs) {
          await new Promise(k => setTimeout(k, ayar.klasorGecikmeMs));
        }
        const bulunan = [];
        for (const f of dosyalar.values()) {
          if (f.trashed) continue;
          if (mk && f.mimeType === 'application/vnd.google-apps.folder' && f.appProperties.mk === mk[1]) {
            bulunan.push({ id: f.id });
          }
          if (oz && f.appProperties.ozet === oz[1]) {
            bulunan.push({
              id: f.id,
              size: String(f.data ? f.data.length : 0),
              ...(f.sha256Checksum ? { sha256Checksum: f.sha256Checksum } : {})
            });
          }
        }
        return Response.json({ files: bulunan });
      }

      /* Klasör oluşturma */
      if (u.pathname === '/drive/v3/files' && yontem === 'POST') {
        if (ayar.klasorGecikmeMs) {
          await new Promise(k => setTimeout(k, ayar.klasorGecikmeMs));
        }
        const meta = JSON.parse(String(o.body || '{}'));
        const id = 'klasor_' + String(++sayac).padStart(7, '0');
        dosyalar.set(id, { id, trashed: false, ...meta });
        iz.klasorAcilan.push({ id, ad: meta.name, mk: (meta.appProperties || {}).mk });
        return Response.json({ id });
      }

      /* Tekil dosya işlemleri */
      const fm = /^\/drive\/v3\/files\/([^/]+)$/.exec(u.pathname);
      if (fm) {
        const id = decodeURIComponent(fm[1]);
        const f = dosyalar.get(id);
        if (yontem === 'GET') {
          if (!f || f.trashed) return Response.json({ error: { message: 'yok' } }, { status: 404 });
          if (u.searchParams.get('alt') === 'media') {
            const veri = f.data || new Uint8Array(0);
            const aralik = baslik.get('range');
            if (aralik) {
              const rm = /^bytes=(\d+)-(\d*)$/.exec(aralik);
              if (rm) {
                const bas = Number(rm[1]);
                const son = rm[2] !== '' ? Math.min(Number(rm[2]), veri.length - 1) : veri.length - 1;
                if (bas >= veri.length || bas > son) {
                  return new Response(null, { status: 416, headers: { 'content-range': `bytes */${veri.length}` } });
                }
                const dilim = veri.subarray(bas, son + 1);
                return new Response(dilim, {
                  status: 206,
                  headers: {
                    'content-length': String(dilim.length),
                    'content-range': `bytes ${bas}-${son}/${veri.length}`
                  }
                });
              }
            }
            const akis = new ReadableStream({
              start(d) { d.enqueue(veri); d.close(); },
              cancel() { iz.govdeIptal = true; }
            });
            return new Response(akis, { status: 200, headers: { 'content-length': String(veri.length) } });
          }
          return Response.json({
            id: f.id,
            size: String((f.data || []).length),
            ...(f.sha256Checksum ? { sha256Checksum: f.sha256Checksum } : {})
          });
        }
        if (yontem === 'PATCH') {
          if (!f) return Response.json({ error: { message: 'yok' } }, { status: 404 });
          const govde = JSON.parse(String(o.body || '{}'));
          if (govde.trashed) {
            f.trashed = true;
            iz.copKutusu.push(id);
          }
          return Response.json({ id });
        }
        if (yontem === 'DELETE') {
          dosyalar.delete(id);
          iz.silinenler.push(id);
          return new Response(null, { status: 204 });
        }
      }
    }

    throw new Error('Beklenmeyen sahte fetch: ' + yontem + ' ' + adres);
  };

  return { env, depo, dosyalar, iz };
}

function istekYap(yol, { yontem = 'GET', origin = SITE, yetki = SAHIP, govde, baslik = {} } = {}) {
  const h = new Headers(baslik);
  if (origin !== null) h.set('origin', origin);
  if (yetki !== null) h.set('authorization', yetki);
  let body;
  if (govde !== undefined) {
    if (govde instanceof Uint8Array || typeof govde === 'string') {
      body = govde;
    } else {
      h.set('content-type', 'application/json');
      body = JSON.stringify(govde);
    }
  }
  return new Request(KURYE + yol, { method: yontem, headers: h, body });
}

const gercekFetch = globalThis.fetch;
const gercekFLS = globalThis.FixedLengthStream;

describe('Muhasebe dosya kuryesi', () => {
  before(() => {
    globalThis.FixedLengthStream = SahteFixedLengthStream;
  });

  afterEach(() => {
    globalThis.fetch = gercekFetch;
    bellegiSil();
  });

  after(() => {
    globalThis.fetch = gercekFetch;
    if (gercekFLS === undefined) delete globalThis.FixedLengthStream;
    else globalThis.FixedLengthStream = gercekFLS;
  });

  it('süresi dolmuş oturum 401 döner ve Drive\'a gidilmez', async () => {
    const o = ortamKur({ supabaseDurum: 401 });
    const r = await kurye.fetch(new Request(KURYE + '/durum', { headers: { origin: SITE, authorization: SAHIP } }), o.env);
    assert.equal(r.status, 401); assert.equal(o.iz.driveIstek, 0);
  });
  it('yetki başlığı yoksa 401 döner ve CORS başlığı ekler', async () => {
    const { env, iz } = ortamKur();
    const r = await kurye.fetch(istekYap('/durum', { yetki: null }), env);
    assert.equal(r.status, 401);
    assert.equal(r.headers.get('access-control-allow-origin'), SITE);
    assert.equal(iz.driveIstek, 0);
  });

  it('sahip olmayan kullanıcıya 403 döner ve Drive\'a hiç istek gitmez', async () => {
    const { env, iz } = ortamKur();
    const r = await kurye.fetch(istekYap('/durum', { yetki: MISAFIR }), env);
    assert.equal(r.status, 403);
    assert.equal(iz.driveIstek, 0);
  });

  it('yabancı kökenden gelen istek 403 döner ve ACAO eklenmez', async () => {
    const { env, iz } = ortamKur();
    const r = await kurye.fetch(istekYap('/durum', { origin: 'https://yabanci.ornek' }), env);
    assert.equal(r.status, 403);
    assert.equal(r.headers.get('access-control-allow-origin'), null);
    assert.equal(iz.driveIstek, 0);
  });

  it('OPTIONS yetkisizdir ve yalnız izinli kökene CORS verir', async () => {
    const { env } = ortamKur();
    const r1 = await kurye.fetch(istekYap('/ac', { yontem: 'OPTIONS', yetki: null }), env);
    assert.equal(r1.status, 204);
    assert.equal(r1.headers.get('access-control-allow-origin'), SITE);
    assert.equal(r1.headers.get('access-control-expose-headers'), 'content-length, content-range, content-disposition');

    const r2 = await kurye.fetch(istekYap('/ac', { yontem: 'OPTIONS', origin: 'https://yabanci.ornek', yetki: null }), env);
    assert.equal(r2.status, 204);
    assert.equal(r2.headers.get('access-control-allow-origin'), null);
  });

  it('Supabase ağ hatasında 502 döner', async () => {
    const { env, iz } = ortamKur({ supabaseAgHatasi: true });
    const r = await kurye.fetch(istekYap('/durum'), env);
    assert.equal(r.status, 502);
    const d = await r.json();
    assert.ok(d.hata);
    assert.equal(iz.driveIstek, 0);
  });

  it('/ac Drive\'a gitmeden bilet üretir ve /d/ dosyayı, HEAD ve Range 206 verir', async () => {
    const icerik = new TextEncoder().encode('0123456789ABCDEF');
    const { env, iz } = ortamKur({
      dosyalar: [{ id: 'dosya_pdf_0001', name: 'fatura.pdf', mimeType: 'application/pdf', data: icerik }]
    });

    const acR = await kurye.fetch(istekYap('/ac', {
      yontem: 'POST',
      govde: { liste: [{ id: 'dosya_pdf_0001', ad: 'fatura.pdf', tur: 'application/pdf' }] }
    }), env);
    assert.equal(acR.status, 200);
    assert.equal(iz.driveIstek, 0);
    const { adresler } = await acR.json();
    assert.equal(adresler.length, 1);
    const yol = new URL(adresler[0].adres).pathname;

    /* Tam GET */
    const dR = await kurye.fetch(new Request(KURYE + yol), env);
    assert.equal(dR.status, 200);
    assert.equal(dR.headers.get('content-type'), 'application/pdf');
    assert.equal(dR.headers.get('cache-control'), 'private, max-age=21600');
    assert.match(dR.headers.get('content-disposition'), /^inline;/);
    assert.equal(await dR.text(), '0123456789ABCDEF');

    /* Range 206 */
    const r206 = await kurye.fetch(new Request(KURYE + yol, { headers: { range: 'bytes=2-5' } }), env);
    assert.equal(r206.status, 206);
    assert.equal(r206.headers.get('content-range'), 'bytes 2-5/16');
    assert.equal(await r206.text(), '2345');

    /* ?indir=1 */
    const indirR = await kurye.fetch(new Request(KURYE + yol + '?indir=1'), env);
    assert.equal(indirR.status, 200);
    assert.match(indirR.headers.get('content-disposition'), /^attachment;/);
    assert.equal(await indirR.text(), '0123456789ABCDEF');

    /* HEAD: gövde akıtılmaz, Drive akışı iptal edilir */
    const headR = await kurye.fetch(new Request(KURYE + yol, { method: 'HEAD' }), env);
    assert.equal(headR.status, 200);
    assert.equal(headR.headers.get('content-length'), '16');
    assert.equal(await headR.text(), '');
    assert.equal(iz.govdeIptal, true);
  });

  it('codecs ekli WhatsApp sesi yüklenir ve sayfada çalınacak türle açılır', async () => {
    const veri = new TextEncoder().encode('uydurma ses'), ozet = await sha256Hex('uydurma ses');
    const { env } = ortamKur({ dosyalar: [{ id: 'dosya_ses_0001', name: 'ses.opus', mimeType: 'audio/ogg', data: veri }] });
    for (const tur of ['audio/ogg; codecs=opus', 'audio/ogg;codecs=opus', 'Audio/OGG ; codecs=opus']) {
      const r = await kurye.fetch(istekYap('/yukle', { yontem: 'POST', govde: { ad: 'ses.opus', tur, boyut: veri.length, ozet, klasor: ['Sohbet'] } }), env);
      assert.equal(r.status, 200, tur);
      const { adresler } = await (await kurye.fetch(istekYap('/ac', { yontem: 'POST', govde: { liste: [{ id: 'dosya_ses_0001', ad: 'ses.opus', tur }] } }), env)).json();
      const d = await kurye.fetch(new Request(KURYE + new URL(adresler[0].adres).pathname), env);
      assert.equal(d.headers.get('content-type'), 'audio/ogg');
      assert.match(d.headers.get('content-disposition'), /^inline;/);
    }
    const bozuk = await kurye.fetch(istekYap('/yukle', { yontem: 'POST', govde: { ad: 'x', tur: 'bozuk; a=b', boyut: 1, ozet, klasor: ['Sohbet'] } }), env);
    assert.equal(bozuk.status, 400);
  });

  it('HTML dosyası attachment, octet-stream ve sandbox CSP ile döner', async () => {
    const icerik = new TextEncoder().encode('<script>alert(1)</script>');
    const { env } = ortamKur({
      dosyalar: [{ id: 'dosya_html_001', name: 'rapor.html', mimeType: 'text/html', data: icerik }]
    });
    const acR = await kurye.fetch(istekYap('/ac', {
      yontem: 'POST',
      govde: { liste: [{ id: 'dosya_html_001', ad: 'rapor.html', tur: 'text/html' }] }
    }), env);
    const { adresler } = await acR.json();
    const r = await kurye.fetch(new Request(adresler[0].adres), env);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'application/octet-stream');
    assert.match(r.headers.get('content-disposition'), /^attachment;/);
    assert.equal(r.headers.get('content-security-policy'), "default-src 'none'; sandbox");
  });

  it('bozulmuş bilet 403, süresi dolmuş bilet 410 verir ve ac bileti yüklemede geçmez', async () => {
    const { env } = ortamKur({
      dosyalar: [{ id: 'dosya_pdf_0002', name: 'ekstre.pdf', mimeType: 'application/pdf', data: new Uint8Array([1, 2, 3]) }]
    });
    const acR = await kurye.fetch(istekYap('/ac', {
      yontem: 'POST',
      govde: { liste: [{ id: 'dosya_pdf_0002', ad: 'ekstre.pdf', tur: 'application/pdf' }] }
    }), env);
    const { adresler } = await acR.json();
    const bilet = new URL(adresler[0].adres).pathname.slice(3);

    /* Bozulmuş bilet -> 403 */
    const bozuk = bilet.slice(0, 12) + (bilet[12] === 'A' ? 'B' : 'A') + bilet.slice(13);
    const rBozuk = await kurye.fetch(new Request(KURYE + '/d/' + bozuk), env);
    assert.equal(rBozuk.status, 403);

    /* ac bileti yükleme bileti yerine geçmez -> 403 */
    const rYanlisTur = await kurye.fetch(istekYap('/yukle?b=' + encodeURIComponent(bilet)), env);
    assert.equal(rYanlisTur.status, 403);

    /* Süresi dolmuş bilet -> 410 */
    const gercekNow = Date.now;
    try {
      Date.now = () => gercekNow() + 7 * 3600 * 1000;
      const rDolmus = await kurye.fetch(new Request(KURYE + '/d/' + bilet), env);
      assert.equal(rDolmus.status, 410);
    } finally {
      Date.now = gercekNow;
    }
  });

  it('aynı özet ikinci kez yüklenmez; {var:true, id} döner', async () => {
    const veri = new TextEncoder().encode('tekrarlanan-belge-icerigi');
    const ozet = await sha256Hex(veri);
    const { env } = ortamKur({
      dosyalar: [{
        id: 'dosya_var_0001',
        name: 'eski.pdf',
        mimeType: 'application/pdf',
        appProperties: { ozet },
        data: veri,
        sha256Checksum: ozet
      }]
    });
    const r = await kurye.fetch(istekYap('/yukle', {
      yontem: 'POST',
      govde: { ad: 'yeni.pdf', tur: 'application/pdf', boyut: veri.length, ozet, klasor: ['2026', 'Faturalar'] }
    }), env);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { var: true, id: 'dosya_var_0001' });
  });

  it('iki parçalı yükleme biter ve ara durum GET /yukle ile sorulabilir', async () => {
    const p1 = new Uint8Array(262144).fill(65);
    const p2 = new Uint8Array(128).fill(66);
    const tam = new Uint8Array(p1.length + p2.length);
    tam.set(p1);
    tam.set(p2, p1.length);
    const ozet = await sha256Hex(tam);
    const { env, dosyalar } = ortamKur();

    const basR = await kurye.fetch(istekYap('/yukle', {
      yontem: 'POST',
      govde: { ad: 'ekstre.pdf', tur: 'application/pdf', boyut: tam.length, ozet, klasor: ['2026', 'Banka'] }
    }), env);
    assert.equal(basR.status, 200);
    const { bilet, parca } = await basR.json();
    assert.equal(parca, 8 * 1024 * 1024);

    /* 1. parça */
    const r1 = await kurye.fetch(istekYap(`/yukle?b=${encodeURIComponent(bilet)}&bas=0&n=${p1.length}`, {
      yontem: 'PUT',
      govde: p1
    }), env);
    assert.equal(r1.status, 200);
    assert.deepEqual(await r1.json(), { sonraki: p1.length });

    /* Nerede kaldık? */
    const nR = await kurye.fetch(istekYap(`/yukle?b=${encodeURIComponent(bilet)}`), env);
    assert.equal(nR.status, 200);
    assert.deepEqual(await nR.json(), { sonraki: p1.length });

    /* 2. parça */
    const r2 = await kurye.fetch(istekYap(`/yukle?b=${encodeURIComponent(bilet)}&bas=${p1.length}&n=${p2.length}`, {
      yontem: 'PUT',
      govde: p2
    }), env);
    assert.equal(r2.status, 200);
    const sonuc = await r2.json();
    assert.equal(sonuc.bitti, true);
    assert.ok(dosyalar.has(sonuc.id));
  });

  it('özet tutmayınca dosya Drive\'dan silinir ve 409 döner', async () => {
    const veri = new TextEncoder().encode('bozuk-gidecek-dosya');
    const ozet = await sha256Hex(veri);
    const { env, iz } = ortamKur({ ozetBoz: true });

    const { bilet } = await (await kurye.fetch(istekYap('/yukle', {
      yontem: 'POST',
      govde: { ad: 'belge.pdf', tur: 'application/pdf', boyut: veri.length, ozet, klasor: ['2026'] }
    }), env)).json();

    const r = await kurye.fetch(istekYap(`/yukle?b=${encodeURIComponent(bilet)}&bas=0&n=${veri.length}`, {
      yontem: 'PUT',
      govde: veri
    }), env);
    assert.equal(r.status, 409);
    assert.deepEqual(await r.json(), { hata: 'Dosya bozuk ulaştı. Yeniden dene.' });
    assert.equal(iz.silinenler.length, 1);
  });

  it('özet hiç gelmeyince dosya silinmez ve 502 döner', async () => {
    const veri = new TextEncoder().encode('ozetsiz-dosya');
    const ozet = await sha256Hex(veri);
    const { env, iz } = ortamKur({ ozetEksik: true });

    const { bilet } = await (await kurye.fetch(istekYap('/yukle', {
      yontem: 'POST',
      govde: { ad: 'belge.pdf', tur: 'application/pdf', boyut: veri.length, ozet, klasor: ['2026'] }
    }), env)).json();

    const r = await kurye.fetch(istekYap(`/yukle?b=${encodeURIComponent(bilet)}&bas=0&n=${veri.length}`, {
      yontem: 'PUT',
      govde: veri
    }), env);
    assert.equal(r.status, 502);
    assert.equal(iz.silinenler.length, 0);
  });

  it('klasor içinde ".." varsa 400 döner', async () => {
    const ozet = await sha256Hex('deneme');
    const { env, iz } = ortamKur();
    const r = await kurye.fetch(istekYap('/yukle', {
      yontem: 'POST',
      govde: { ad: 'deneme.pdf', tur: 'application/pdf', boyut: 6, ozet, klasor: ['2026', '..'] }
    }), env);
    assert.equal(r.status, 400);
    assert.equal(iz.driveIstek, 0);
  });

  it('aynı anda iki yükleme aynı klasörü yalnız bir kez açar', async () => {
    const ozet1 = await sha256Hex('dosya-bir');
    const ozet2 = await sha256Hex('dosya-iki');
    const { env, iz } = ortamKur({ klasorGecikmeMs: 25 });

    const [r1, r2] = await Promise.all([
      kurye.fetch(istekYap('/yukle', {
        yontem: 'POST',
        govde: { ad: 'bir.pdf', tur: 'application/pdf', boyut: 9, ozet: ozet1, klasor: ['2026', 'Faturalar'] }
      }), env),
      kurye.fetch(istekYap('/yukle', {
        yontem: 'POST',
        govde: { ad: 'iki.pdf', tur: 'application/pdf', boyut: 9, ozet: ozet2, klasor: ['2026', 'Faturalar'] }
      }), env)
    ]);

    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    /* Kök + 2026 + Faturalar = toplam 3 klasör, her biri 1 kez */
    assert.equal(iz.klasorAcilan.length, 3);
    assert.deepEqual(iz.klasorAcilan.map(x => x.ad), ['Muhasebe Dosyaları', '2026', 'Faturalar']);
  });

  it('/sil dosyayı çöp kutusuna taşır ve 404 için de ok döner', async () => {
    const { env, iz, dosyalar } = ortamKur({
      dosyalar: [{ id: 'dosya_sil_0001', name: 'eski.pdf', mimeType: 'application/pdf', data: new Uint8Array([1]) }]
    });

    const r1 = await kurye.fetch(istekYap('/sil', { yontem: 'POST', govde: { id: 'dosya_sil_0001' } }), env);
    assert.equal(r1.status, 200);
    assert.deepEqual(await r1.json(), { ok: true });
    assert.equal(dosyalar.get('dosya_sil_0001').trashed, true);
    assert.deepEqual(iz.copKutusu, ['dosya_sil_0001']);
    assert.equal(iz.silinenler.length, 0);

    const r2 = await kurye.fetch(istekYap('/sil', { yontem: 'POST', govde: { id: 'dosya_yok_0009' } }), env);
    assert.equal(r2.status, 200);
    assert.deepEqual(await r2.json(), { ok: true });
  });

  it('/durum bağlı ve bağlı değil durumlarını döner', async () => {
    const { env } = ortamKur();
    const r1 = await kurye.fetch(istekYap('/durum'), env);
    assert.equal(r1.status, 200);
    assert.deepEqual(await r1.json(), { bagli: true, dolu: 2097152, sinir: 16106127360 });

    const { env: env2 } = ortamKur({ depo: {} });
    const r2 = await kurye.fetch(istekYap('/durum'), env2);
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    assert.equal(d2.bagli, false);
    assert.ok(d2.neden);
  });

  it('kurulum yanlış şifrede 403, farklı Google hesabında 409 döner', async () => {
    const { env, depo } = ortamKur({
      depo: { gizli: 'test-gizli-anahtar-0123456789abcdef', yenileme: 'eski-yenileme', hesap: 'hesap-001' },
      hesapKimlik: 'hesap-002'
    });

    /* Kurulum sayfası script içermez ve CSP doğrudur */
    const getR = await kurye.fetch(new Request(KURYE + '/kurulum'), env);
    assert.equal(getR.status, 200);
    assert.equal(
      getR.headers.get('content-security-policy'),
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'"
    );
    const html = await getR.text();
    assert.equal(html.includes('<script'), false);
    assert.equal(html.includes('yedek'), false);

    /* Yanlış şifre -> 403 */
    const yanlisR = await kurye.fetch(new Request(KURYE + '/kurulum', {
      method: 'POST',
      headers: { origin: KURYE, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ sifre: 'yanlis-sifre-000' }).toString()
    }), env);
    assert.equal(yanlisR.status, 403);

    /* Doğru şifre -> Google yönlendirmesi + çerez */
    const dogruR = await kurye.fetch(new Request(KURYE + '/kurulum', {
      method: 'POST',
      headers: { origin: KURYE, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ sifre: env.KURULUM_SIFRESI }).toString()
    }), env);
    assert.equal(dogruR.status, 303);
    const yon = new URL(dogruR.headers.get('location'));
    const cerez = dogruR.headers.get('set-cookie').split(';')[0];

    /* Farklı Google hesabı -> 409 ve kayıt değişmez */
    const donusR = await kurye.fetch(new Request(
      KURYE + '/kurulum/donus?code=ornek-kod&state=' + encodeURIComponent(yon.searchParams.get('state')),
      { headers: { cookie: cerez } }
    ), env);
    assert.equal(donusR.status, 409);
    assert.equal(depo.m.get('hesap'), 'hesap-001');
    assert.equal(depo.m.get('yenileme'), 'eski-yenileme');
  });
});
