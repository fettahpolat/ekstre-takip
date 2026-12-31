// Dekont okuma: PDF metni (pdf.js) ve resim/taranmış PDF için OCR (Tesseract). Her şey bu tarayıcıda çalışır; dosya dışarı gönderilmez.
// Kütüphaneler yalnız ilk kullanımda yüklenir (sayfa açılışı yavaşlamasın).
import { uzanti } from './belge.js';

const yol = p => new URL('../vendor/' + p, import.meta.url).href;
let pdfModul = null, ocrIsci = null;
const kapat = pdf => pdf.loadingTask.destroy().catch(() => {});   // okunan PDF bellekte birikmesin

async function pdfjs() {
  if (!pdfModul) {
    pdfModul = await import('../vendor/pdf/pdf.min.mjs');
    pdfModul.GlobalWorkerOptions.workerSrc = yol('pdf/pdf.worker.min.mjs');
  }
  return pdfModul;
}

/* Posta eki önizlemesi: PDF sayfaları tuvale çizilir (tarayıcının PDF görüntüleyicisi güvenlik ayarı yüzünden kullanılmaz).
   kap: sayfaların ekleneceği öğe; en çok enCok sayfa çizilir. Dönüş: { sayfa, toplam } */
export async function pdfCiz(buffer, kap, { enCok = 30, genislik = 900 } = {}) {
  const lib = await pdfjs();
  const pdf = await lib.getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false, verbosity: 0 }).promise;
  const n = Math.min(pdf.numPages, enCok), oran = Math.min(2, window.devicePixelRatio || 1);
  for (let i = 1; i <= n; i++) {
    if (!kap.isConnected && i > 1) break;
    const p = await pdf.getPage(i), vp0 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: (genislik / vp0.width) * oran });
    const tuval = document.createElement('canvas'); tuval.width = Math.round(vp.width); tuval.height = Math.round(vp.height);
    tuval.style.width = genislik + 'px'; tuval.style.maxWidth = '100%'; tuval.style.height = 'auto';
    kap.append(tuval);
    await p.render({ canvasContext: tuval.getContext('2d'), canvas: tuval, viewport: vp }).promise;
  }
  const toplam = pdf.numPages; await kapat(pdf);
  return { sayfa: n, toplam };
}

/* Tablo yapısını koruyarak PDF metin parçalarını (x, y, genişlik, yükseklik) döndürür. */
export async function pdfParcalari(buffer, { enCok = 10 } = {}) {
  const lib = await pdfjs();
  const pdf = await lib.getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0 }).promise;
  const n = Math.min(pdf.numPages, enCok), sayfalar = [];
  for (let i = 1; i <= n; i++) {
    const p = await pdf.getPage(i), vp = p.getViewport({ scale: 1 }), tc = await p.getTextContent();
    sayfalar.push({
      sayfa: i,
      genislik: vp.width,
      yukseklik: vp.height,
      parcalar: tc.items.filter(x => x.str !== undefined).map(x => ({
        s: x.str,
        x: x.transform[4],
        y: x.transform[5],
        w: x.width || 0,
        h: Math.abs(x.height || x.transform[3] || 8),
      })),
    });
  }
  await kapat(pdf);
  return sayfalar;
}

/* pdf.js metin parçalarını satırlara toplar: aynı yükseklikteki parçalar bir satır, büyük boşluk = tablo sütunu (iki boşluk) */
export function satirlaBirlestir(parcalar) {
  const l = parcalar.filter(p => p.str !== undefined).map(p => ({ s: p.str, x: p.transform[4], y: p.transform[5], w: p.width || 0, h: Math.abs(p.height || p.transform[3] || 8) }));
  l.sort((a, b) => b.y - a.y || a.x - b.x);
  const satirlar = [];
  for (const p of l) {
    const son = satirlar.at(-1);
    if (son && Math.abs(son.y - p.y) <= Math.max(2, son.h * 0.45)) son.p.push(p); else satirlar.push({ y: p.y, h: p.h, p: [p] });
  }
  return satirlar.map(s => {
    s.p.sort((a, b) => a.x - b.x);
    let m = '', bitis = null;
    for (const p of s.p) {
      if (!p.s) continue;
      if (bitis !== null) {
        const bosluk = p.x - bitis, kar = Math.max(3, s.h * 0.5);
        m += bosluk > kar * 2.2 ? '  ' : bosluk > kar * 0.25 && !/\s$/.test(m) && !/^\s/.test(p.s) ? ' ' : '';
      }
      m += p.s; bitis = p.x + p.w;
    }
    return m.replace(/\s+$/, '');
  }).filter(Boolean);
}

async function tuvalYap(kaynak, genislik) {
  const tuval = document.createElement('canvas');
  const olcek = Math.min(2, Math.max(1, genislik / kaynak.width)) * (kaynak.width > 2600 ? 2600 / kaynak.width : 1);
  tuval.width = Math.round(kaynak.width * olcek); tuval.height = Math.round(kaynak.height * olcek);
  const c = tuval.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff'; c.fillRect(0, 0, tuval.width, tuval.height);
  try { c.filter = 'grayscale(1) contrast(1.15)'; } catch { /* eski tarayıcı: filtresiz */ }
  c.drawImage(kaynak, 0, 0, tuval.width, tuval.height);
  return tuval;
}

async function ocr() {
  if (!ocrIsci) {
    ocrIsci = (async () => {
      const T = (await import('../vendor/ocr/tesseract.esm.min.js')).default;
      return T.createWorker('tur', 1, { workerPath: yol('ocr/worker.min.js'), corePath: yol('ocr').replace(/\/$/, ''), langPath: yol('ocr').replace(/\/$/, ''), gzip: true, workerBlobURL: false, cacheMethod: 'none', logger: () => {} });
    })().catch(e => { ocrIsci = null; throw new Error('OCR başlatılamadı: ' + e.message); });
  }
  return ocrIsci;
}
export async function ocrKapat() { if (ocrIsci) { const i = await ocrIsci.catch(() => null); ocrIsci = null; if (i) await i.terminate(); } }

async function tuvaldenMetin(tuval) {
  const r = await (await ocr()).recognize(tuval);
  return r.data.text || '';
}

/* buffer: ArrayBuffer; ad: dosya adı. Dönüş: { metin, kaynak: 'pdf' | 'ocr', sayfa } */
export async function dosyadanMetin(buffer, ad) {
  const u = uzanti(ad);
  if (u === 'pdf') {
    const lib = await pdfjs();
    const pdf = await lib.getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0 }).promise;
    const sayfa = Math.min(pdf.numPages, 5);   // dekont birkaç sayfayı geçmez
    let metin = '';
    for (let i = 1; i <= sayfa; i++) metin += (satirlaBirlestir((await (await pdf.getPage(i)).getTextContent()).items).join('\n')) + '\n';
    if (metin.replace(/\s/g, '').length >= 40) { await kapat(pdf); return { metin: metin.trim(), kaynak: 'pdf', sayfa }; }
    // metin yok: taranmış PDF; sayfayı resme çevirip OCR yap
    let ocrMetin = '';
    for (let i = 1; i <= Math.min(sayfa, 2); i++) {
      const p = await pdf.getPage(i), vp = p.getViewport({ scale: 2.2 });
      const tuval = document.createElement('canvas'); tuval.width = Math.round(vp.width); tuval.height = Math.round(vp.height);
      await p.render({ canvasContext: tuval.getContext('2d'), canvas: tuval, viewport: vp }).promise;
      ocrMetin += (await tuvaldenMetin(await tuvalYap(tuval, 1800))) + '\n';
    }
    await kapat(pdf);
    return { metin: ocrMetin.trim(), kaynak: 'ocr', sayfa };
  }
  if (['jpg', 'jpeg', 'png'].includes(u)) {
    const bmp = await createImageBitmap(new Blob([buffer]));
    try { return { metin: (await tuvaldenMetin(await tuvalYap(bmp, 1800))).trim(), kaynak: 'ocr', sayfa: 1 }; } finally { bmp.close?.(); }
  }
  throw new Error('Bu dosya türü okunamaz.');
}
