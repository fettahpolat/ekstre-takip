// Küçük ZIP okuyucu ve yazıcı. Okuma: iPhone'un WhatsApp dışa aktarması .zip verir.
// Desteklenen: saklı (0) ve deflate (8) yöntemleri. Şifreli ve ZIP64 dosyalar reddedilir.
const SINIRLAR = { dosya: 2000, toplam: 300 * 1024 * 1024, tek: 50 * 1024 * 1024 };   // zip bombasına karşı sınırlar

async function ac(yontem, veri, sinir) {
  if (yontem === 0) return veri.slice();   // kendi arabelleği olan kopya (zip'in tamamını işaret etmesin)
  if (yontem !== 8) throw new Error('Desteklenmeyen sıkıştırma yöntemi: ' + yontem);
  const okur = new Blob([veri]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parca = []; let n = 0;
  for (;;) {
    const { done, value } = await okur.read();
    if (done) break;
    n += value.length;
    if (n > sinir) { await okur.cancel(); throw new Error('ZIP içindeki bir dosya çok büyük.'); }
    parca.push(value);
  }
  const out = new Uint8Array(n); let o = 0;
  for (const p of parca) { out.set(p, o); o += p.length; }
  return out;
}

/* buffer: ArrayBuffer. filtre(ad) true dönerse o dosya açılır (hepsini belleğe açmamak için). Dönüş: [{ad, veri}].
   SINIR: kendi yedeğimiz gibi güvenilen dosyada sınır yükseltilebilir. */
export async function zipOku(buffer, filtre = () => true, SINIR = SINIRLAR) {
  const b = new Uint8Array(buffer), dv = new DataView(buffer);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Bu bir ZIP dosyası değil.');
  const sayi = dv.getUint16(e + 10, true), baslangic = dv.getUint32(e + 16, true);
  if (sayi === 0xffff || baslangic === 0xffffffff) throw new Error('ZIP64 desteklenmiyor.');
  if (sayi > SINIR.dosya) throw new Error('ZIP içinde çok fazla dosya var.');
  const ad_ = new TextDecoder('utf-8');
  const out = []; let toplam = 0, p = baslangic;
  for (let i = 0; i < sayi; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP dizini bozuk.');
    const bayrak = dv.getUint16(p + 8, true), yontem = dv.getUint16(p + 10, true), sik = dv.getUint32(p + 20, true), ham = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), yerel = dv.getUint32(p + 42, true);
    const ad = ad_.decode(b.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    if (ad.endsWith('/') || !filtre(ad)) continue;
    if (bayrak & 1) throw new Error('Şifreli ZIP desteklenmiyor.');
    if (ham > SINIR.tek) throw new Error(`ZIP içindeki "${ad}" çok büyük.`);
    toplam += ham; if (toplam > SINIR.toplam) throw new Error('ZIP içeriği çok büyük.');
    if (dv.getUint32(yerel, true) !== 0x04034b50) throw new Error('ZIP dosya başlığı bozuk.');
    const ba = yerel + 30 + dv.getUint16(yerel + 26, true) + dv.getUint16(yerel + 28, true);
    const veri = await ac(yontem, b.subarray(ba, ba + sik), SINIR.tek);
    out.push({ ad, veri });
  }
  return out;
}

const CRC = Uint32Array.from({ length: 256 }, (_, i) => { let c = i; for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); return c >>> 0; });
export function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/* Sıkıştırmasız ZIP yazar (yedek dosyaları çoğunlukla PDF ve resimdir, sıkışmaz). dosyalar: [{ad, veri: Uint8Array}].
   Dönüş: parça dizisi; new Blob(parcalar) ile indirilir, büyük dosyalar kopyalanmaz. */
export function zipYaz(dosyalar, zaman = new Date()) {
  if (dosyalar.length >= 65535) throw new Error('ZIP dosyasına en çok 65.534 dosya konabilir.');
  if (new Set(dosyalar.map(d => d.ad)).size !== dosyalar.length) throw new Error('ZIP içinde aynı adlı iki dosya olamaz.');
  const saat = zaman.getHours() << 11 | zaman.getMinutes() << 5 | zaman.getSeconds() >> 1;
  const gun = (zaman.getFullYear() - 1980) << 9 | (zaman.getMonth() + 1) << 5 | zaman.getDate();
  // [boy, değer] listesinden küçük uçlu (little-endian) başlık
  const baslik = (alanlar, ad = new Uint8Array(0)) => {
    const u = new Uint8Array(alanlar.reduce((t, [n]) => t + n, 0) + ad.length), dv = new DataView(u.buffer); let p = 0;
    for (const [n, d] of alanlar) { if (n === 2) dv.setUint16(p, d, true); else dv.setUint32(p, d, true); p += n; }
    u.set(ad, p); return u;
  };
  const parcalar = [], dizin = []; let yer = 0;
  for (const { ad, veri } of dosyalar) {
    const a = new TextEncoder().encode(ad);
    const ortak = [[2, 20], [2, 0x0800], [2, 0], [2, saat], [2, gun], [4, crc32(veri)], [4, veri.length], [4, veri.length], [2, a.length], [2, 0]];   // sürüm, UTF-8 ad, sıkıştırmasız
    const y = baslik([[4, 0x04034b50], ...ortak], a);
    dizin.push(baslik([[4, 0x02014b50], [2, 20], ...ortak, [2, 0], [2, 0], [2, 0], [4, 0], [4, yer]], a));
    parcalar.push(y, veri); yer += y.length + veri.length;
    if (yer >= 0xffffffff) throw new Error('Yedek 4 GB sınırını aşıyor.');
  }
  const boy = dizin.reduce((t, x) => t + x.length, 0);
  return [...parcalar, ...dizin, baslik([[4, 0x06054b50], [2, 0], [2, 0], [2, dosyalar.length], [2, dosyalar.length], [4, boy], [4, yer], [2, 0]])];
}
