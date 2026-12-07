// Küçük ZIP okuyucu (yalnız okuma): iPhone'un WhatsApp dışa aktarması .zip verir.
// Desteklenen: saklı (0) ve deflate (8) yöntemleri. Şifreli ve ZIP64 dosyalar reddedilir.
const SINIR = { dosya: 2000, toplam: 300 * 1024 * 1024, tek: 50 * 1024 * 1024 };   // zip bombasına karşı sınırlar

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

/* buffer: ArrayBuffer. filtre(ad) true dönerse o dosya açılır (hepsini belleğe açmamak için). Dönüş: [{ad, veri}] */
export async function zipOku(buffer, filtre = () => true) {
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
