/* Germba İnşaat · Muhasebe dosya kuryesi (Cloudflare Worker, bağımlılıksız ES modülü)
   Statik site Google Drive'a doğrudan bağlanmaz; tüm dosya işlemleri bu kurye üzerinden geçer.
   Tek kullanıcı (sahip) vardır: /kurulum ve /d/ dışındaki her istekte önce köken, sonra Supabase sahip_mi denetlenir.
   Drive izni yalnız drive.file: kurye yalnız kendi yüklediği dosya ve klasörleri görür. */

const PARCA = 8 * 1024 * 1024;                  // 8 MiB (Drive 256 KiB katı ister)
const AZAMI_BOYUT = 5 * 1024 * 1024 * 1024;     // 5 GiB
const ACMA_SURE = 6 * 3600;                     // 6 saat
const YUKLEME_SURE = 24 * 3600;                 // 24 saat
const KURULUM_SURE = 600;                       // 10 dakika
const KLASOR = 'Muhasebe Dosyaları';
const ID_BICIM = /^[\w-]{10,100}$/;
const OZET_BICIM = /^[0-9a-f]{64}$/;
const TUR_BICIM = /^[\w.+-]+\/[\w.+-]+$/;
/* WhatsApp sesi 'audio/ogg; codecs=opus' gelir; noktalı virgülden sonrası atılır. */
const turSade = t => (String(t || '').split(';')[0].toLowerCase().trim() || 'application/octet-stream').slice(0, 120);
/* Tarayıcıda açılabilen türler; kalanı hep indirilir (HTML ve SVG bilerek yok) */
const ICERDE = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm)|audio\/(mpeg|mp4|webm|ogg|wav)|application\/pdf)$/;
const DRIVE = 'https://www.googleapis.com/drive/v3/';
const YUKLE = 'https://www.googleapis.com/upload/drive/v3/files';

class Hata extends Error {
  constructor(kod, m) { super(m); this.kod = kod; }
}

/* ------------------------------------------------------------------ şifre, bilet, bellek */
const yaz = new TextEncoder(), oku = new TextDecoder();
const onalti = u => [...new Uint8Array(u)].map(x => x.toString(16).padStart(2, '0')).join('');

function b64(u) {
  let s = '';
  for (const x of new Uint8Array(u)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64Coz(s) {
  const t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  const ek = t.length % 4 ? '='.repeat(4 - (t.length % 4)) : '';
  return Uint8Array.from(atob(t + ek), c => c.charCodeAt(0));
}

/* Modül belleği: tek kopya; klasör haritası eşzamanlı açmayı önlemek için Promise saklar */
const B = { anahtar: null, izin: null, izinSon: 0, klasor: Object.create(null) };

export function bellegiSil() {
  B.anahtar = null;
  B.izin = null;
  B.izinSon = 0;
  B.klasor = Object.create(null);
}

async function biletAnahtari(env) {
  if (B.anahtar) return B.anahtar;
  const g = await env.DEPO.get('gizli');
  if (!g) throw new Hata(503, 'Dosya deposu henüz bağlanmadı.');
  return anahtarKur(g);
}
async function anahtarKur(g) {
  const ozet = await crypto.subtle.digest('SHA-256', yaz.encode('bilet|' + g));
  return B.anahtar = await crypto.subtle.importKey('raw', ozet, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function biletYap(env, tur, veri, sure) {
  const k = await biletAnahtari(env), iv = crypto.getRandomValues(new Uint8Array(12));
  const s = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: yaz.encode(tur) },
    k,
    yaz.encode(JSON.stringify({ ...veri, son: Math.floor(Date.now() / 1000) + sure }))
  );
  const t = new Uint8Array(12 + s.byteLength);
  t.set(iv);
  t.set(new Uint8Array(s), 12);
  return b64(t);
}

async function biletCoz(env, tur, metin) {
  const k = await biletAnahtari(env);
  let v;
  try {
    const t = b64Coz(metin);
    if (t.length < 28) throw 0;
    v = JSON.parse(oku.decode(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: t.slice(0, 12), additionalData: yaz.encode(tur) },
      k,
      t.slice(12)
    )));
  } catch (e) {
    throw new Hata(403, 'Bağlantı geçersiz.');
  }
  if (!v || typeof v.son !== 'number' || v.son < Date.now() / 1000) {
    throw new Hata(410, 'Bağlantının süresi doldu. Sayfayı yenile.');
  }
  return v;
}

function adTemizle(ad) {
  return String(ad || '').replace(/[\u0000-\u001f\u007f\\/]+/g, ' ').trim().slice(0, 200).trim() || 'dosya';
}

/* ------------------------------------------------------------------ yetki (her istekte Supabase'e sorulur) */
async function sahipDenetle(env, istek) {
  const yetki = (istek.headers.get('authorization') || '').trim();
  if (!yetki) throw new Hata(401, 'Oturum gerekli.');
  let r;
  try {
    r = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/sahip_mi', {
      method: 'POST',
      headers: { apikey: env.SUPABASE_ANAHTAR, authorization: yetki, 'content-type': 'application/json' },
      body: '{}'
    });
  } catch (e) {
    throw new Hata(502, 'Veritabanına ulaşılamadı. Biraz sonra yeniden dene.');
  }
  if (r.status >= 500) {
    if (r.body) await r.body.cancel().catch(() => {});
    console.error('Supabase', r.status);
    throw new Hata(502, 'Veritabanına ulaşılamadı. Biraz sonra yeniden dene.');
  }
  if (!r.ok) {
    if (r.body) await r.body.cancel().catch(() => {});
    throw r.status === 401 ? new Hata(401, 'Oturumun süresi dolmuş. Sayfayı yenile.') : new Hata(403, 'Bu işlem için yetkin yok.');
  }
  const d = await r.json().catch(() => null);
  if (d !== true) throw new Hata(403, 'Bu işlem için yetkin yok.');
}

/* ------------------------------------------------------------------ Google Drive */
async function izin(env) {
  if (B.izin && Date.now() < B.izinSon) return B.izin;
  const y = await env.DEPO.get('yenileme');
  if (!y) throw new Hata(503, 'Dosya deposu henüz bağlanmadı.');
  let r;
  try {
    r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: env.GOOGLE_KIMLIK,
        client_secret: env.GOOGLE_GIZLI,
        refresh_token: y,
        grant_type: 'refresh_token'
      })
    });
  } catch (e) {
    throw new Hata(502, 'Google Drive şu an yanıt vermiyor.');
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) {
    console.error('Google izni', r.status);
    throw new Hata(503, d.error === 'invalid_grant'
      ? 'Google Drive bağlantısı kopmuş. Yeniden bağlaman gerekiyor.'
      : 'Google Drive şu an yanıt vermiyor.');
  }
  B.izin = d.access_token;
  B.izinSon = Date.now() + ((d.expires_in || 3600) - 120) * 1000;
  return B.izin;
}

async function drive(env, adres, o = {}) {
  let r;
  for (let i = 0; i < 2; i++) {
    const jeton = await izin(env);
    try {
      r = await fetch(/^https:/.test(adres) ? adres : DRIVE + adres, {
        ...o,
        headers: { ...(o.headers || {}), authorization: 'Bearer ' + jeton }
      });
    } catch (e) {
      throw new Hata(502, 'Google Drive şu an yanıt vermiyor.');
    }
    if (r.status !== 401) break;
    if (i === 0 && r.body) await r.body.cancel().catch(() => {});
    B.izin = null;
    B.izinSon = 0;
  }
  return r;
}

async function driveJson(env, adres, o) {
  const r = await drive(env, adres, o);
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  const neden = (((d.error || {}).errors || [])[0] || {}).reason || '';
  console.error('Drive', r.status);
  if (neden === 'storageQuotaExceeded') {
    throw new Hata(507, 'Google Drive dolu. Yer açılmadan yeni dosya yüklenemez.');
  }
  throw new Hata(502, 'Google Drive işlemi tamamlanamadı.');
}

async function klasorIsareti(yol) {
  return onalti(await crypto.subtle.digest('SHA-256', yaz.encode(yol))).slice(0, 32);
}

/* Klasörü gizli mk işaretiyle (32 hex) bulur, yoksa açar. Sorguda kullanıcı metni yer almaz. */
function klasorBulAc(env, isaret, ad, ust) {
  if (!B.klasor[isaret]) {
    const soz = (async () => {
      try {
        const q = `appProperties has { key='mk' and value='${isaret}' } and mimeType='application/vnd.google-apps.folder' and trashed=false`;
        const l = await driveJson(env, 'files?' + new URLSearchParams({ q, orderBy: 'createdTime', fields: 'files(id)', pageSize: '1' }));
        if (l.files && l.files[0]) return l.files[0].id;
        const yeni = await driveJson(env, 'files?fields=id', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            name: ad,
            mimeType: 'application/vnd.google-apps.folder',
            appProperties: { mk: isaret },
            ...(ust ? { parents: [ust] } : {})
          })
        });
        return yeni.id;
      } catch (e) {
        if (B.klasor[isaret] === soz) delete B.klasor[isaret];
        throw e;
      }
    })();
    B.klasor[isaret] = soz;
  }
  return B.klasor[isaret];
}

function klasorTemizle(klasor) {
  if (!Array.isArray(klasor) || klasor.length < 1 || klasor.length > 4) {
    throw new Hata(400, 'Klasör yolu geçersiz.');
  }
  const parcalar = [];
  for (const p of klasor) {
    if (typeof p !== 'string' || p.length < 1 || p.length > 80) throw new Hata(400, 'Klasör adı geçersiz.');
    if (/[\\/\u0000-\u001f\u007f]/.test(p)) throw new Hata(400, 'Klasör adı geçersiz.');
    const s = p.trim();
    if (!s || s === '.' || s === '..') throw new Hata(400, 'Klasör adı geçersiz.');
    parcalar.push(s);
  }
  return parcalar;
}

async function klasorYolu(env, parcalar) {
  let yol = KLASOR;
  let ust = await klasorBulAc(env, await klasorIsareti(yol), KLASOR, null);
  for (const p of parcalar) {
    yol += '/' + p;
    ust = await klasorBulAc(env, await klasorIsareti(yol), p, ust);
  }
  return ust;
}

/* ------------------------------------------------------------------ açma ve indirme */
async function ac(env, istek, u) {
  const g = await istek.json().catch(() => null);
  if (!g || !Array.isArray(g.liste) || g.liste.length < 1 || g.liste.length > 200) {
    throw new Hata(400, 'Dosya listesi geçersiz.');
  }
  const ogeler = g.liste.map(x => {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !ID_BICIM.test(x.id)) {
      throw new Hata(400, 'Dosya kimliği geçersiz.');
    }
    const turHam = turSade(x.tur);
    return { id: x.id, a: adTemizle(x.ad), t: TUR_BICIM.test(turHam) ? turHam : 'application/octet-stream' };
  });
  const adresler = await Promise.all(ogeler.map(async x => ({
    id: x.id,
    adres: u.origin + '/d/' + await biletYap(env, 'ac', { d: x.id, a: x.a, t: x.t }, ACMA_SURE)
  })));
  return { adresler };
}

async function dosyaVer(env, istek, u, d) {
  const aralik = istek.headers.get('range');
  const r = await drive(env, 'files/' + encodeURIComponent(d.d) + '?alt=media', {
    headers: aralik ? { range: aralik } : {}
  });
  if (r.status === 416) {
    if (r.body) await r.body.cancel().catch(() => {});
    const cr = r.headers.get('content-range');
    return new Response(null, { status: 416, headers: cr ? { 'content-range': cr } : {} });
  }
  if (r.status !== 200 && r.status !== 206) {
    if (r.body) await r.body.cancel().catch(() => {});
    console.error('Dosya', r.status);
    throw r.status === 404
      ? new Hata(404, "Dosya Drive'da yok; silinmiş olabilir.")
      : new Hata(502, 'Dosya şu an açılamıyor. Biraz sonra yeniden dene.');
  }
  const b = new Headers();
  for (const k of ['content-length', 'content-range']) {
    if (r.headers.get(k)) b.set(k, r.headers.get(k));
  }
  const icerde = ICERDE.test(d.t);
  const indir = u.searchParams.get('indir') === '1';
  const goster = icerde && !indir;
  b.set('content-type', icerde ? d.t : 'application/octet-stream');
  b.set('content-disposition', (goster ? 'inline' : 'attachment') + "; filename*=UTF-8''" +
    encodeURIComponent(d.a).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16)));
  b.set('accept-ranges', 'bytes');
  b.set('cache-control', 'private, max-age=21600');
  if (!goster) b.set('content-security-policy', "default-src 'none'; sandbox");
  let govde = r.body;
  if (istek.method === 'HEAD') {
    if (r.body) await r.body.cancel().catch(() => {});
    govde = null;
  }
  return new Response(govde, { status: r.status, headers: b });
}

/* ------------------------------------------------------------------ yükleme */
async function yuklemeBasla(env, istek) {
  const g = await istek.json().catch(() => null);
  if (!g || typeof g !== 'object') throw new Hata(400, 'İstek gövdesi geçersiz.');
  const boyut = g.boyut;
  if (typeof boyut !== 'number' || !Number.isSafeInteger(boyut) || boyut < 1 || boyut > AZAMI_BOYUT) {
    throw new Hata(400, 'Dosya boyutu geçersiz.');
  }
  const ozet = typeof g.ozet === 'string' ? g.ozet : '';
  if (!OZET_BICIM.test(ozet)) throw new Hata(400, 'Dosya özeti geçersiz.');
  const tur = turSade(g.tur);
  if (!TUR_BICIM.test(tur)) throw new Hata(400, 'Dosya türü okunamadı.');
  const parcalar = klasorTemizle(g.klasor);
  const ad = adTemizle(g.ad);

  /* Aynı içerik zaten Drive'daysa yeniden yüklenmez */
  const q = `appProperties has { key='ozet' and value='${ozet}' } and trashed=false`;
  const ara = await driveJson(env, 'files?' + new URLSearchParams({
    q,
    fields: 'files(id,size,sha256Checksum)',
    pageSize: '10'
  }));
  const es = (ara.files || []).find(f =>
    f.id && f.size != null && Number(f.size) === boyut && String(f.sha256Checksum || '').toLowerCase() === ozet
  );
  if (es) return { var: true, id: es.id };

  const ust = await klasorYolu(env, parcalar);
  const r = await drive(env, YUKLE + '?uploadType=resumable&fields=id,size,sha256Checksum', {
    method: 'POST',
    headers: {
      'content-type': 'application/json; charset=UTF-8',
      'x-upload-content-type': tur,
      'x-upload-content-length': String(boyut)
    },
    body: JSON.stringify({ name: ad, mimeType: tur, parents: [ust], appProperties: { ozet } })
  });
  const oturum = r.headers.get('location');
  if (!r.ok || !oturum) {
    B.klasor = Object.create(null);
    const d = await r.text().catch(() => '');
    console.error('Yükleme', r.status);
    throw /storageQuotaExceeded/.test(d)
      ? new Hata(507, 'Google Drive dolu. Yer açılmadan yeni dosya yüklenemez.')
      : new Hata(502, 'Yükleme başlatılamadı. Yeniden dene.');
  }
  if (r.body) await r.body.cancel().catch(() => {});
  return { bilet: await biletYap(env, 'yukle', { oturum, boyut, ozet }, YUKLEME_SURE), parca: PARCA };
}

async function driveYaniti(env, v, r) {
  if (r.status === 308) {
    if (r.body) await r.body.cancel().catch(() => {});
    const m = /bytes=0-(\d+)/.exec(r.headers.get('range') || '');
    return { sonraki: m ? +m[1] + 1 : 0 };
  }
  if (r.status !== 200 && r.status !== 201) {
    if (r.body) await r.body.cancel().catch(() => {});
    console.error('Parça', r.status);
    throw new Hata(
      r.status >= 500 || r.status === 429 ? 502 : 409,
      r.status >= 500 || r.status === 429 ? 'Google Drive yanıt vermedi.' : 'Yükleme yarıda kaldı. Baştan dene.'
    );
  }
  const d = await r.json().catch(() => null);
  if (!d || !d.id) throw new Hata(502, 'Google Drive yanıtı okunamadı.');
  let boyut = d.size != null ? Number(d.size) : null;
  let ozet = d.sha256Checksum ? String(d.sha256Checksum).toLowerCase() : '';
  if (boyut === null || !ozet) {
    const bilgi = await driveJson(env, 'files/' + encodeURIComponent(d.id) + '?fields=id,size,sha256Checksum');
    if (boyut === null && bilgi.size != null) boyut = Number(bilgi.size);
    if (!ozet && bilgi.sha256Checksum) ozet = String(bilgi.sha256Checksum).toLowerCase();
  }
  /* Özet hiç gelmediyse dosya silinmez; Drive henüz hesaplamamış olabilir */
  if (!ozet || boyut === null) {
    throw new Hata(502, 'Dosya özeti doğrulanamadı.');
  }
  if (boyut !== v.boyut || ozet !== v.ozet) {
    await drive(env, 'files/' + encodeURIComponent(d.id), { method: 'DELETE' })
      .then(x => x.body && x.body.cancel().catch(() => {}))
      .catch(() => {});
    throw new Hata(409, 'Dosya bozuk ulaştı. Yeniden dene.');
  }
  return { bitti: true, id: d.id };
}

async function parcaKoy(env, istek, u) {
  const v = await biletCoz(env, 'yukle', u.searchParams.get('b'));
  const basHam = u.searchParams.get('bas'), nHam = u.searchParams.get('n');
  const bas = basHam === null || basHam === '' ? NaN : Number(basHam);
  const n = nHam === null || nHam === '' ? NaN : Number(nHam);
  if (!istek.body || !Number.isSafeInteger(bas) || bas < 0 || !Number.isSafeInteger(n) || n <= 0 ||
      n > PARCA || bas + n > v.boyut || (n % 262144 && bas + n !== v.boyut)) {
    throw new Hata(400, 'Parça geçersiz.');
  }
  const sabit = new FixedLengthStream(n);
  const akis = istek.body.pipeTo(sabit.writable);
  akis.catch(() => {});
  let r;
  try {
    r = await fetch(v.oturum, {
      method: 'PUT',
      headers: { 'content-range': `bytes ${bas}-${bas + n - 1}/${v.boyut}` },
      body: sabit.readable,
      duplex: 'half'
    });
  } catch (e) {
    throw new Hata(502, 'Parça yarıda kaldı.');
  }
  return driveYaniti(env, v, r);
}

async function nerede(env, istek, u) {
  const v = await biletCoz(env, 'yukle', u.searchParams.get('b'));
  let r;
  try {
    r = await fetch(v.oturum, {
      method: 'PUT',
      headers: { 'content-range': 'bytes */' + v.boyut, 'content-length': '0' }
    });
  } catch (e) {
    throw new Hata(502, 'Google Drive yanıt vermedi.');
  }
  return driveYaniti(env, v, r);
}

/* ------------------------------------------------------------------ silme ve durum */
/* Kalıcı silme yok: yalnız çöp kutusuna taşınır */
async function sil(env, istek) {
  const g = await istek.json().catch(() => null);
  const id = g && typeof g.id === 'string' ? g.id : '';
  if (!ID_BICIM.test(id)) throw new Hata(400, 'Dosya kimliği geçersiz.');
  const r = await drive(env, 'files/' + encodeURIComponent(id) + '?fields=id', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: '{"trashed":true}'
  });
  if (r.body) await r.body.cancel().catch(() => {});
  if (!r.ok && r.status !== 404) {
    console.error('Sil', r.status);
    throw new Hata(502, 'Dosya silinemedi. Biraz sonra yeniden dene.');
  }
  return { ok: true };
}

async function durum(env) {
  try {
    const q = (await driveJson(env, 'about?fields=storageQuota')).storageQuota || {};
    return { bagli: true, dolu: Number(q.usage || 0), sinir: q.limit ? Number(q.limit) : null };
  } catch (e) {
    return { bagli: false, neden: e instanceof Hata ? e.message : 'Google Drive şu an yanıt vermiyor.' };
  }
}

/* ------------------------------------------------------------------ Google hesabını bağlama */
const h = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function sayfa(ic, kod = 200, ek = {}) {
  return new Response(
    '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Dosya deposu</title>' +
    '<style>body{font:17px/1.6 system-ui,sans-serif;max-width:34rem;margin:8vh auto;padding:0 1.2rem;color:#1d2733}h1{font-size:1.5rem}input,button{font:inherit;padding:.7rem 1rem;border-radius:.6rem;border:1px solid #9aa7b5;width:100%;box-sizing:border-box;margin:.4rem 0}button{background:#1f5fbf;color:#fff;border:0;cursor:pointer}</style>' +
    ic + '</html>',
    {
      status: kod,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'",
        'referrer-policy': 'same-origin',
        'x-content-type-options': 'nosniff',
        ...ek
      }
    }
  );
}

async function ayni(a, b) {
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', yaz.encode(s))));
  const p = new Uint8Array(x), q = new Uint8Array(y);
  let f = 0;
  for (let i = 0; i < p.length; i++) f |= p[i] ^ q[i];
  return f === 0;
}

async function kurulum(env, istek, u) {
  const eksik = ['GOOGLE_KIMLIK', 'GOOGLE_GIZLI', 'KURULUM_SIFRESI'].filter(k => !env[k]);
  if (eksik.length) {
    return sayfa('<h1>Bir ayar eksik</h1><p>Cloudflare\'de şu ayarlar girilmemiş: <b>' + h(eksik.join(', ')) + '</b></p>', 503);
  }
  if (env.KURULUM_SIFRESI.length < 12) {
    return sayfa('<h1>Kurulum şifresi kısa</h1><p>KURULUM_SIFRESI en az 12 karakter olmalı.</p>', 503);
  }
  const donus = u.origin + '/kurulum/donus';
  if (u.pathname === '/kurulum/donus') {
    const cerez = (/(?:^|;\s*)__Host-kurulum=([\w-]+)/.exec(istek.headers.get('cookie') || '') || [])[1] || '';
    const s = await biletCoz(env, 'kurulum', u.searchParams.get('state'));
    if (!cerez || !await ayni(cerez, s.c)) {
      throw new Hata(403, 'Bağlantı başka bir tarayıcıda başlatılmış. Kurulumu baştan aç.');
    }
    if (!u.searchParams.get('code')) {
      return sayfa('<h1>İzin verilmedi</h1><p><a href="/kurulum">Yeniden dene</a></p>', 400);
    }
    let r;
    try {
      r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        body: new URLSearchParams({
          code: u.searchParams.get('code'),
          client_id: env.GOOGLE_KIMLIK,
          client_secret: env.GOOGLE_GIZLI,
          redirect_uri: donus,
          grant_type: 'authorization_code'
        })
      });
    } catch (e) {
      throw new Hata(502, 'Google şu an yanıt vermiyor.');
    }
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.refresh_token) {
      console.error('Kurulum', r.status);
      return sayfa('<h1>Google bağlanamadı</h1><p>Kalıcı izin alınamadı.</p><p><a href="/kurulum">Yeniden dene</a></p>', 502);
    }
    if (!String(d.scope || '').split(' ').includes('https://www.googleapis.com/auth/drive.file')) {
      return sayfa('<h1>Drive izni işaretlenmemiş</h1><p>Google\'ın izin ekranında Drive kutusunu işaretlemen gerekiyor.</p><p><a href="/kurulum">Yeniden dene</a></p>', 400);
    }
    let kimR;
    try {
      kimR = await fetch(DRIVE + 'about?fields=user(permissionId,emailAddress)', {
        headers: { authorization: 'Bearer ' + d.access_token }
      });
    } catch (e) {
      throw new Hata(502, "Drive'a ulaşılamadı.");
    }
    const kim = kimR.ok ? await kimR.json().catch(() => ({})) : {};
    const kisi = (kim.user || {}).permissionId || '';
    const eski = await env.DEPO.get('hesap');
    if (!kisi) {
      return sayfa('<h1>Drive\'a ulaşılamadı</h1><p>Google Cloud\'da "Google Drive API" açık mı, bak.</p><p><a href="/kurulum">Yeniden dene</a></p>', 502);
    }
    if (eski && eski !== kisi) {
      return sayfa('<h1>Bu başka bir Google hesabı</h1><p>Yüklü dosyalar ilk bağlanan hesapta duruyor. Aynı hesapla yeniden dene.</p><p><a href="/kurulum">Yeniden dene</a></p>', 409);
    }
    await env.DEPO.put('hesap', kisi);
    await env.DEPO.put('yenileme', d.refresh_token);
    B.izin = null;
    B.izinSon = 0;
    B.klasor = Object.create(null);
    return sayfa(
      '<h1>Drive bağlandı ✓</h1><p>Hesap: <b>' + h((kim.user || {}).emailAddress || '') + '</b></p><p>Dosyalar Drive\'da "' + h(KLASOR) + '" klasöründe duracak. Bu sayfayı kapatabilirsin.</p>',
      200,
      { 'set-cookie': '__Host-kurulum=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax' }
    );
  }
  if (istek.method === 'POST') {
    if (istek.headers.get('origin') !== u.origin) throw new Hata(403, 'İstek bu sayfadan gelmedi.');
    const f = await istek.formData().catch(() => { throw new Hata(400, 'Form okunamadı.'); });
    const sifre = typeof f.get('sifre') === 'string' ? f.get('sifre') : '';
    if (!await ayni(sifre, env.KURULUM_SIFRESI)) {
      await new Promise(k => setTimeout(k, 1500));
      return sayfa('<h1>Şifre yanlış</h1><p><a href="/kurulum">Yeniden dene</a></p>', 403);
    }
    if (!await env.DEPO.get('gizli')) {
      const g = b64(crypto.getRandomValues(new Uint8Array(32)));
      await env.DEPO.put('gizli', g);
      await anahtarKur(g);   // KV yeni değeri hemen geri vermeyebilir
    }
    const c = b64(crypto.getRandomValues(new Uint8Array(24)));
    return new Response(null, {
      status: 303,
      headers: {
        location: 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
          client_id: env.GOOGLE_KIMLIK,
          redirect_uri: donus,
          response_type: 'code',
          scope: 'https://www.googleapis.com/auth/drive.file',
          access_type: 'offline',
          prompt: 'consent',
          state: await biletYap(env, 'kurulum', { c }, KURULUM_SURE)
        }),
        'set-cookie': `__Host-kurulum=${c}; Path=/; Max-Age=${KURULUM_SURE}; Secure; HttpOnly; SameSite=Lax`,
        'cache-control': 'no-store'
      }
    });
  }
  return sayfa(
    '<h1>Google Drive\'ı bağla</h1><p>' +
    (await env.DEPO.get('yenileme')
      ? 'Drive şu an bağlı. Bağlantı koptuysa aynı hesapla yeniden bağla.'
      : 'Kurulum şifreni yaz, sonra Google\'da izin ver.') +
    '</p><form method="post"><input type="password" name="sifre" required autocomplete="off" aria-label="Kurulum şifresi" placeholder="Kurulum şifresi">' +
    '<button>Google ile bağla</button></form><p>Kurye yalnız kendi yüklediği dosyaları görür, Drive\'daki öbür dosyalarına erişemez.</p>'
  );
}

/* ------------------------------------------------------------------ giriş */
function koken(env, istek) {
  const k = istek.headers.get('origin');
  if (!k) return '';
  return String(env.SITELER || '').trim().split(/\s+/).includes(k) ? k : '';
}

export default {
  async fetch(istek, env) {
    const u = new URL(istek.url), y = istek.method + ' ' + u.pathname, k = koken(env, istek);
    let r;
    try {
      if (istek.method === 'OPTIONS') {
        r = new Response(null, {
          status: 204,
          headers: {
            'access-control-allow-methods': 'GET, HEAD, PUT, POST',
            'access-control-allow-headers': 'authorization, content-type, range',
            'access-control-max-age': '86400'
          }
        });
      } else if (/^(GET|POST) \/kurulum$/.test(y) || y === 'GET /kurulum/donus') {
        return await kurulum(env, istek, u);
      } else if (/^(GET|HEAD) \/d\//.test(y)) {
        r = await dosyaVer(env, istek, u, await biletCoz(env, 'ac', u.pathname.slice(3)));
      } else {
        if (!k) throw new Hata(403, 'Bu siteden erişim izni yok.');
        await sahipDenetle(env, istek);
        const is = {
          'POST /ac': ac,
          'POST /yukle': yuklemeBasla,
          'PUT /yukle': parcaKoy,
          'GET /yukle': nerede,
          'POST /sil': sil,
          'GET /durum': durum
        }[y];
        if (!is) throw new Hata(404, 'Böyle bir adres yok.');
        r = await is(env, istek, u);
        if (!(r instanceof Response)) r = Response.json(r, { headers: { 'cache-control': 'no-store' } });
      }
    } catch (e) {
      if (!(e instanceof Hata)) console.error('Kurye', 500);
      const m = e instanceof Hata ? e.message : 'Beklenmeyen bir sorun oldu.';
      const kod = e instanceof Hata ? e.kod : 500;
      if (u.pathname === '/kurulum' || u.pathname === '/kurulum/donus') {
        return sayfa('<h1>Olmadı</h1><p>' + h(m) + '</p><p><a href="/kurulum">Başa dön</a></p>', kod);
      }
      r = Response.json({ hata: m }, { status: kod, headers: { 'cache-control': 'no-store' } });
    }
    if (istek.method === 'HEAD' && r.body) {
      await r.body.cancel().catch(() => {});
      r = new Response(null, r);
    } else {
      r = new Response(r.body, r);
    }
    r.headers.set('x-content-type-options', 'nosniff');
    r.headers.set('referrer-policy', 'no-referrer');
    r.headers.append('vary', 'Origin');
    if (k) {
      r.headers.set('access-control-allow-origin', k);
      r.headers.set('access-control-expose-headers', 'content-length, content-range, content-disposition');
    }
    return r;
  }
};
