import test from 'node:test';
import assert from 'node:assert/strict';
import { dosyaTuru, belgePenceresi } from '../js/belge-goster.js';

test('dosya türü: PDF ve resim sayfada açılır, başkası açılmaz', () => {
  assert.equal(dosyaTuru('dekont.PDF', null), 'pdf');
  assert.equal(dosyaTuru('x', 'application/pdf'), 'pdf');
  assert.equal(dosyaTuru('fis.jpeg', ''), 'resim');
  assert.equal(dosyaTuru('x', 'image/png'), 'resim');
  assert.equal(dosyaTuru('liste.xlsx', 'application/vnd.ms-excel'), null);
});

test('dosya türü: video, ses, uzantısız ve parametreli MIME tanınır', () => {
  for (const ad of ['klip.mp4', 'video.3GP', 'cekim.mov', 'ekran.webm']) assert.equal(dosyaTuru(ad, null), 'video');
  assert.equal(dosyaTuru('kayit', 'video/mp4'), 'video');
  assert.equal(dosyaTuru('kayit', 'video/quicktime; codecs="avc1"'), 'video');
  for (const ad of ['not.opus', 'kayit.ogg', 'ses.m4a', 'parca.mp3', 'ses.aac', 'efekt.wav', 'mesaj.amr']) assert.equal(dosyaTuru(ad, ''), 'ses');
  assert.equal(dosyaTuru('kayit', 'audio/ogg; codecs=opus'), 'ses');
  assert.equal(dosyaTuru('', 'audio/mpeg'), 'ses');
  assert.equal(dosyaTuru('kayit.webm', 'audio/webm; codecs=opus'), 'ses');
  assert.equal(dosyaTuru('arsiv.zip', 'application/zip'), null);
  assert.equal(dosyaTuru('uzantisiz', ''), null);
});

// Sahte DOM: pencere açılır, PDF/medya gösterilir, olay ve düğmeler sınanır
class N {
  constructor(t) {
    this.tagName = t; this.children = []; this.a = {}; this.className = ''; this.ev = {}; this.disabled = false;
    if (t === 'video' || t === 'audio') this.pause = () => { this.durdu = true; };
  }
  append(...c) { for (const x of c) { if (x && typeof x === 'object') x.parent = this; this.children.push(x); } }
  insertBefore(n, ref) {
    if (n && typeof n === 'object') n.parent = this;
    const i = this.children.indexOf(ref);
    if (i < 0) this.children.push(n); else this.children.splice(i, 0, n);
  }
  replaceChildren(...c) { this.children = []; this.append(...c); }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter(x => x !== this); this.parent = null; } }
  addEventListener(t, f) { (this.ev[t] ||= []).push(f); }
  setAttribute(k, v) { this.a[k] = v; }
  olay(t, e = { target: this }) { for (const f of this.ev[t] || []) f(e); if (typeof this['on' + t] === 'function') this['on' + t](e); }
  get metin() { return this.children.map(x => (typeof x === 'string' ? x : x.metin)).join(' '); }
}
const bul = (n, f) => (f(n) ? n : (n.children || []).reduce((s, c) => s || (c && typeof c === 'object' ? bul(c, f) : null), null));
globalThis.document = { createElement: t => new N(t), addEventListener() {}, removeEventListener() {} };
const bekle = () => new Promise(r => setTimeout(r, 0));

test('belge penceresi PDF\'i çizer; alınamazsa Drive bağlantısı gösterir', async () => {
  const kap = new N('body'), cizilen = [];
  belgePenceresi({ id: 'b1', ad: 'dekont.pdf' }, { kap, oku: async () => new Uint8Array([1, 2]).buffer, ciz: async (buf, k) => { cizilen.push(buf.byteLength); k.append(new N('canvas')); return { sayfa: 1, toplam: 1 }; } });
  await bekle(); await bekle();
  assert.deepEqual(cizilen, [2]); assert.ok(bul(kap, n => n.tagName === 'canvas')); assert.ok(!kap.metin.includes('açılıyor'));
  const kap2 = new N('body');
  belgePenceresi({ id: 'b2', ad: 'ekstre.pdf' }, { kap: kap2, drive: 'https://drive.google.com/file/d/ORNEK_KIMLIK_1/view', oku: async () => { throw new Error('betik cevap vermedi'); }, ciz: async () => {} });
  await bekle(); await bekle();
  assert.match(kap2.metin, /betik cevap vermedi/);
  assert.equal(bul(kap2, n => n.tagName === 'a')?.a.href, 'https://drive.google.com/file/d/ORNEK_KIMLIK_1/view');
});

test('kaydet: oku tek sefer paylaşılır, Drive bağlantısı çıkar, düğme durumu güncellenir', async () => {
  const kap = new N('body');
  let okuSay = 0, okuCoz, kaydetCoz;
  const kaydedilen = [];
  belgePenceresi({ id: 'b3', ad: 'fatura.pdf' }, {
    kap,
    drive: 'https://drive.google.com/file/d/ORNEK_KIMLIK_2/view',
    indir: () => { throw new Error('kaydet varken indir çağrılmamalı'); },
    oku: () => { okuSay++; return new Promise(r => { okuCoz = r; }); },
    ciz: async (buf, k) => { k.append(new N('canvas')); return { sayfa: 1, toplam: 1 }; },
    kaydet: (b, buf) => { kaydedilen.push([b.id, buf.byteLength]); return new Promise(r => { kaydetCoz = r; }); },
  });
  assert.equal(okuSay, 1);
  const ust = bul(kap, n => n.className === 'belge-ust');
  const driveLink = bul(ust, n => n.tagName === 'a');
  assert.equal(driveLink?.a.href, 'https://drive.google.com/file/d/ORNEK_KIMLIK_2/view');
  assert.equal(driveLink?.a.target, '_blank');
  assert.equal(driveLink?.a.rel, 'noopener noreferrer');
  assert.equal(driveLink?.metin, "Drive'da aç");

  const indirDugme = bul(ust, n => n.tagName === 'button' && n.metin === 'İndir');
  assert.ok(indirDugme);
  indirDugme.olay('click');
  assert.equal(okuSay, 1);
  assert.equal(indirDugme.disabled, true);
  assert.equal(indirDugme.metin, 'İndiriliyor…');

  okuCoz(new Uint8Array([10, 20, 30]).buffer);
  await bekle(); await bekle();
  assert.deepEqual(kaydedilen, [['b3', 3]]);
  assert.equal(indirDugme.disabled, true);

  kaydetCoz();
  await bekle();
  assert.equal(indirDugme.disabled, false);
  assert.equal(indirDugme.metin, 'İndir');
  assert.equal(okuSay, 1);
});

test('oku başarısız olursa yeniden okunur; kaydet hatası durum satırında gösterilir', async () => {
  const kap = new N('body');
  let okuSay = 0, kaydetSay = 0;
  belgePenceresi({ id: 'b4', ad: 'ekstre.pdf' }, {
    kap,
    oku: async () => {
      okuSay++;
      if (okuSay === 1) throw new Error('ağ hatası');
      return new Uint8Array([1, 2, 3, 4]).buffer;
    },
    ciz: async () => ({ sayfa: 1, toplam: 1 }),
    kaydet: async () => {
      kaydetSay++;
      if (kaydetSay === 1) throw new Error('disk dolu');
    },
  });
  await bekle(); await bekle();
  assert.equal(okuSay, 1);
  assert.match(kap.metin, /ağ hatası/);

  const indirDugme = bul(kap, n => n.tagName === 'button' && n.metin === 'İndir');
  indirDugme.olay('click');
  await bekle(); await bekle();
  assert.equal(okuSay, 2);
  assert.equal(kaydetSay, 1);
  assert.equal(indirDugme.disabled, false);
  assert.equal(indirDugme.metin, 'İndir');
  assert.equal(bul(kap, n => n.className === 'belge-durum')?.metin, 'İndirilemedi (disk dolu).');

  indirDugme.olay('click');
  await bekle(); await bekle();
  assert.equal(okuSay, 2);
  assert.equal(kaydetSay, 2);
  assert.equal(bul(kap, n => n.className === 'belge-durum'), null);
});

test('paylas düğmesi içerik gelince görünür, tıklamada hemen çağrılır, AbortError sessiz geçer', async () => {
  const kap = new N('body');
  let okuCoz, senkronCagrildi = false, hataTuru = 'abort';
  const paylasilan = [];
  const { kapat } = belgePenceresi({ id: 'b5', ad: 'fis.png' }, {
    kap,
    oku: () => new Promise(r => { okuCoz = r; }),
    kaydet: async () => {},
    paylas: (b, buf) => {
      senkronCagrildi = true;
      paylasilan.push([b.id, buf.byteLength]);
      const err = new Error(hataTuru === 'abort' ? 'iptal' : 'paylaşım kapalı');
      if (hataTuru === 'abort') err.name = 'AbortError';
      return Promise.reject(err);
    },
  });
  assert.equal(bul(kap, n => n.tagName === 'button' && n.metin === 'Paylaş'), null);

  okuCoz(new Uint8Array([9, 8]).buffer);
  await bekle(); await bekle();
  const paylasDugme = bul(kap, n => n.tagName === 'button' && n.metin === 'Paylaş');
  assert.ok(paylasDugme);

  paylasDugme.olay('click');
  assert.equal(senkronCagrildi, true);
  await bekle();
  assert.deepEqual(paylasilan, [['b5', 2]]);
  assert.equal(bul(kap, n => n.className === 'belge-durum'), null);

  hataTuru = 'diger';
  paylasDugme.olay('click');
  await bekle();
  assert.match(bul(kap, n => n.className === 'belge-durum')?.metin || '', /paylaşım kapalı/);
  kapat();
});

test('gösterilemeyen türde kaydet varsa uyarı çıkar ve oku yalnız İndir ile çağrılır', async () => {
  const kap = new N('body');
  let okuSay = 0;
  const kaydedilen = [];
  belgePenceresi({ id: 'b6', ad: 'tablo.xlsx', tur: 'application/vnd.ms-excel' }, {
    kap,
    oku: async () => { okuSay++; return new Uint8Array([5, 6, 7]).buffer; },
    kaydet: async (b, buf) => { kaydedilen.push([b.id, buf.byteLength]); },
  });
  await bekle();
  assert.equal(okuSay, 0);
  assert.match(kap.metin, /Bu dosya türü sayfada gösterilemiyor; İndir düğmesiyle indirip açın\./);

  const indirDugme = bul(kap, n => n.tagName === 'button' && n.metin === 'İndir');
  indirDugme.olay('click');
  await bekle(); await bekle();
  assert.equal(okuSay, 1);
  assert.deepEqual(kaydedilen, [['b6', 3]]);
});

test('video ve ses Blob URL ile açılır, kapanınca durur ve URL bırakılır, oynatma hatası gösterilir', async () => {
  const eskiOlustur = URL.createObjectURL, eskiBirak = URL.revokeObjectURL;
  const olusturulan = [], birakilan = [];
  URL.createObjectURL = blob => { const u = `blob:ornek-${olusturulan.length + 1}`; olusturulan.push({ u, tip: blob.type }); return u; };
  URL.revokeObjectURL = u => { birakilan.push(u); };
  try {
    const kapV = new N('body');
    const pv = belgePenceresi({ id: 'v1', ad: 'saha.mp4' }, {
      kap: kapV,
      oku: async () => new Uint8Array([1, 2, 3]).buffer,
    });
    await bekle(); await bekle();
    const vid = bul(kapV, n => n.tagName === 'video');
    assert.ok(vid);
    assert.equal(vid.className, 'belge-video');
    assert.ok('controls' in vid.a);
    assert.ok('playsinline' in vid.a);
    assert.equal(vid.a.src, 'blob:ornek-1');
    assert.equal(olusturulan[0].tip, 'video/mp4');
    pv.kapat();
    assert.equal(vid.durdu, true);
    assert.deepEqual(birakilan, ['blob:ornek-1']);

    const kapS = new N('body');
    const ps = belgePenceresi({ id: 's1', ad: 'kayit', tur: 'audio/ogg; codecs=opus' }, {
      kap: kapS,
      oku: async () => new Uint8Array([4, 5]).buffer,
    });
    await bekle(); await bekle();
    const ses = bul(kapS, n => n.tagName === 'audio');
    assert.ok(ses);
    assert.equal(ses.className, 'belge-ses');
    assert.ok('controls' in ses.a);
    assert.equal(ses.a.src, 'blob:ornek-2');
    assert.equal(olusturulan[1].tip, 'audio/ogg; codecs=opus');

    ses.olay('error');
    assert.match(kapS.metin, /Tarayıcı bu biçimi oynatamıyor; indirip açın\./);
    ps.kapat();
    assert.equal(ses.durdu, true);
    assert.deepEqual(birakilan, ['blob:ornek-1', 'blob:ornek-2']);
  } finally {
    URL.createObjectURL = eskiOlustur;
    URL.revokeObjectURL = eskiBirak;
  }
});

test('pencere kapandıktan sonra gelen içerik DOM\'a eklenmez', async () => {
  const kap = new N('body');
  let okuCoz;
  const p = belgePenceresi({ id: 'b7', ad: 'foto.jpg' }, {
    kap,
    oku: () => new Promise(r => { okuCoz = r; }),
    kaydet: async () => {},
    paylas: async () => {},
  });
  const icerik = bul(p.perde, n => n.className === 'belge-icerik');
  const ust = bul(p.perde, n => n.className === 'belge-ust');
  p.kapat();
  okuCoz(new Uint8Array([1, 2]).buffer);
  await bekle(); await bekle();
  assert.equal(icerik.children.length, 0);
  assert.equal(bul(ust, n => n.tagName === 'button' && n.metin === 'Paylaş'), null);

  const kap2 = new N('body');
  let cizCoz;
  const p2 = belgePenceresi({ id: 'b8', ad: 'rapor.pdf' }, {
    kap: kap2,
    oku: async () => new Uint8Array([1, 2]).buffer,
    ciz: () => new Promise(r => { cizCoz = r; }),
  });
  await bekle();
  const icerik2 = bul(p2.perde, n => n.className === 'belge-icerik');
  p2.kapat();
  cizCoz({ sayfa: 1, toplam: 5 });
  await bekle();
  assert.equal(icerik2.children.length, 0);
});

test('geçerli PDF çizilemezse hata yolu sürer, İndir düğmesi yine çalışır', async () => {
  const kap = new N('body');
  let okuSay = 0;
  const kaydedilen = [];
  belgePenceresi({ id: 'b9', ad: 'bozuk.pdf' }, {
    kap,
    drive: 'https://drive.google.com/file/d/ORNEK_KIMLIK_3/view',
    oku: async () => { okuSay++; return new Uint8Array([37, 80, 68, 70]).buffer; },
    ciz: async () => { throw new Error('şifreli belge'); },
    kaydet: async (b, buf) => { kaydedilen.push([b.id, buf.byteLength]); },
  });
  await bekle(); await bekle();
  assert.equal(okuSay, 1);
  assert.match(kap.metin, /Belge gösterilemedi \(şifreli belge\)\./);
  const icerik = bul(kap, n => n.className === 'belge-icerik');
  assert.equal(bul(icerik, n => n.tagName === 'a')?.a.href, 'https://drive.google.com/file/d/ORNEK_KIMLIK_3/view');

  const indirDugme = bul(kap, n => n.tagName === 'button' && n.metin === 'İndir');
  indirDugme.olay('click');
  await bekle(); await bekle();
  assert.equal(okuSay, 1);
  assert.deepEqual(kaydedilen, [['b9', 4]]);
});
