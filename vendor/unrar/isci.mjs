// RAR açıcı işçi (Web Worker). node-unrar-js (MIT, UnRAR kaynak kodu) WebAssembly ile yalnız tarayıcıda çalışır; dosya dışarı gönderilmez.
// Ayrı işçide çalışır: kütüphane sayfanın güvenlik kuralının (CSP) izin vermediği kod üretimi kullanır; sayfadan yalıtılmış kalır.
// Girdi: { veri: ArrayBuffer } → Çıktı: { dosyalar: [{ad, veri}] } veya { hata }
import { createExtractorFromData } from './unrar.mjs';
const SINIR = { dosya: 3000, tek: 50 * 1024 * 1024, toplam: 300 * 1024 * 1024 };
let wasm = null;
self.onmessage = async (e) => {
  try {
    wasm ||= await (await fetch(new URL('./unrar.wasm', import.meta.url))).arrayBuffer();
    const ac = () => createExtractorFromData({ wasmBinary: wasm, data: e.data.veri });
    const liste = [...(await ac()).getFileList().fileHeaders];
    if (liste.some(h => h.flags.encrypted)) throw new Error('Şifreli RAR desteklenmiyor.');
    const secilen = liste.filter(h => !h.flags.directory && h.unpSize <= SINIR.tek && !/(^|[\\/])\.\.([\\/]|$)/.test(h.name));
    if (secilen.length > SINIR.dosya) throw new Error('RAR içinde çok fazla dosya var.');
    if (secilen.reduce((t, h) => t + h.unpSize, 0) > SINIR.toplam) throw new Error('RAR içeriği çok büyük.');
    const adlar = secilen.map(h => h.name);
    const dosyalar = [];
    const al = f => { if (f.extraction) dosyalar.push({ ad: f.fileHeader.name.replace(/\\/g, '/'), veri: f.extraction }); };
    try { for (const f of (await ac()).extract({ files: adlar }).files) al(f); }
    catch {   // bağlantı (symlink) gibi açılamayan bir kayıt varsa dosyaları tek tek dene, açılamayanı atla
      dosyalar.length = 0;
      for (const ad of adlar) { try { for (const f of (await ac()).extract({ files: [ad] }).files) al(f); } catch { /* atla */ } }
    }
    self.postMessage({ dosyalar }, dosyalar.map(d => d.veri.buffer));
  } catch (h) { self.postMessage({ hata: String(h?.message || h) }); }
};
