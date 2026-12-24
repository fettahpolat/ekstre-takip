/* XML'i olmayan e-Fatura / e-Arşiv PDF'inden tutar okuma. Saf: PDF'in metnini alır (js/okuma.js çıkarır).
   PDF bir görüntüdür, XML kadar kesin değildir; bu yüzden matrah + vergi = toplam ve toplam − tevkifat = ödenecek kuruşu kuruşuna tutmazsa "tutarli" false döner ve fatura cariye işlenmez. */
const kurus = s => { const t = String(s).trim(), a = t.slice(0, -3).replace(/\D/g, ''); return Number(a) * 100 + Number(t.slice(-2)); };   // son ayraç kuruştur: 1.234,56 ve 1,234.56
const tl = k => (k == null ? null : k / 100);
const HARF = { ş: 's', ı: 'i', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };
const duz = s => [...String(s)].map(c => { const k = c.toLocaleLowerCase('tr'); const x = HARF[k] || k; return x.length === 1 && c.length === 1 ? x : c; }).join('');   // harf sayısı değişmez; konumlar asıl metinle aynı kalır
const PARA = /(?<![\d.,])(\d{1,3}(?:([.,])\d{3})(?:\2\d{3})*[.,]\d{2}|\d+[.,]\d{2})(?![\d%])/;

/* Etiketten sonraki ilk tutar; aynı satırda yoksa bir alt satır yalnız tutarsa o */
function tutarBul(satirlar, i, bas) {
  const kalan = satirlar[i].slice(bas).replace(/\([^)]*%[^)]*\)|%\s*\d+(?:[.,]\d+)?/g, ' '), m = PARA.exec(kalan);
  if (m) return { k: kurus(m[1]), son: kalan.slice(m.index + m[1].length, m.index + m[1].length + 6) };
  const alt = (satirlar[i + 1] || '').trim(), n = PARA.exec(alt);
  return n && /^[\d.,\s]+(tl|try|₺)?$/i.test(alt) && !/[a-zçğıöşü]{3}/i.test(kalan) ? { k: kurus(n[1]), son: alt.slice(n[1].length, n[1].length + 6) } : null;
}

export function faturaPdfOku(metin, dosyaAdi = '') {
  const satirlar = String(metin || '').split('\n').map(s => s.trim()).filter(Boolean), d = satirlar.map(duz), tum = d.join('\n'), asil = satirlar.join('\n');
  const ara = re => re.exec(tum);
  const al = re => { for (const [i, s] of d.entries()) { const m = re.exec(s); if (m) { const t = tutarBul(satirlar, i, m.index + m[0].length); if (t) return t; } } return null; };
  const no = (ara(/fatura\s*(?:no|numarasi)\s*[:.]?\s*([a-z0-9]{3}20\d{11})(?!\d)/) || /(?:^|[^a-z0-9])([a-z0-9]{3}20\d{11})(?!\d)/.exec(duz(dosyaAdi)))?.[1]?.toUpperCase();
  const odenecek = al(/odenecek\s*(?:toplam\s*)?tutar[iı]?/);
  if (!no || !odenecek || !(odenecek.k > 0)) return null;
  const t = ara(/(?:fatura|duzenleme)\s*tarihi\s*[:.]?\s*(\d{2})\s*[-./]\s*(\d{2})\s*[-./]\s*(\d{4})/);
  let kdv = 0, diger = 0, tevkifat = 0; const dagilim = [];
  for (const [i, s] of d.entries()) {
    const m = /hesaplanan\s+|(?=tevkifatli\s+kdv)/.exec(s); if (!m || /tevkifata\s+tabi/.test(s)) continue;
    const ad = s.slice(m.index + m[0].length), x = tutarBul(satirlar, i, m.index + m[0].length); if (!x) continue;
    if (/tevkifat/.test(ad)) tevkifat += x.k;
    else if (/^(kdv|k\.d\.v|katma deger)/.test(ad)) { kdv += x.k; const o = /%\s*(\d+(?:[.,]\d+)?)/.exec(ad); if (o) dagilim.push({ oran: Number(o[1].replace(',', '.')), kdv: x.k }); }
    else diger += x.k;
  }
  const toplam = al(/(?:vergiler|kdv)\s*dahil\s*toplam(?:\s*tutar[iı]?)?/), iskonto = al(/toplam\s*iskonto(?:\s*tutar[iı]?)?/)?.k || 0, artirim = al(/toplam\s*artirim(?:\s*tutar[iı]?)?/)?.k || 0, malHizmet = al(/mal\s*(?:\/\s*)?hizmet\s*toplam(?:\s*tutar[iı]?)?/), matrahYazi = al(/(?:kdv\s*matrah[iı]|(?:vergi|kdv)\s*haric\s*(?:toplam\s*)?tutar[iı]?)/);
  const top = toplam?.k ?? null, matrah = top == null ? null : top - kdv - diger;
  // Matrah iki yoldan biriyle doğrulanır: mal hizmet toplamı (iskontolu ya da iskontosuz yazılmış olabilir) veya vergi hariç tutar
  const tutarli = top != null && top - tevkifat === odenecek.k && [malHizmet?.k, malHizmet && malHizmet.k - iskonto + artirim, matrahYazi?.k].some(x => x === matrah);
  const sayin = tum.search(/(^|\n)\s*sayin\b/), taraf = { satici: { vkn: null, unvan: '' }, alici: { vkn: null, unvan: '' } };
  for (const m of tum.matchAll(/(?:vkn|tckn|vergi\s*(?:kimlik\s*)?(?:no|numarasi))\s*[:.]?\s*(\d{10,11})(?!\d)/g)) { const y = sayin >= 0 && m.index > sayin ? 'alici' : 'satici'; taraf[y].vkn ||= m[1]; }
  taraf.satici.unvan = (satirlar[0] || '').split(/\s{2,}/)[0].slice(0, 200);
  if (sayin >= 0) taraf.alici.unvan = (asil.slice(sayin).trim().replace(/^\S+(?: {2,}.*)?[ :]*/, '').split('\n').map(s => s.trim()).find(Boolean) || '').split(/\s{2,}/)[0].slice(0, 200);
  const doviz = /^\s*(usd|eur|gbp|\$|€|£)/i.exec(odenecek.son)?.[1];
  return { fatura_no: no, ettn: ara(/ettn\s*[:.]?\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/)?.[1] || null, tarih: t ? `${t[3]}-${t[2]}-${t[1]}` : null,
    tip: ara(/fatura\s*tipi\s*[:.]?\s*([a-z]{4,20})/)?.[1]?.toUpperCase() || null, profil: null, para_birimi: doviz ? { $: 'USD', '€': 'EUR', '£': 'GBP' }[doviz] || doviz.toUpperCase() : 'TRY', ...taraf,
    matrah: tl(matrah), kdv: tl(kdv), diger_vergi: tl(diger), tevkifat: tl(tevkifat), toplam: tl(top), odenecek: tl(odenecek.k),
    kdv_dagilim: dagilim.length === 1 && !diger ? [{ oran: dagilim[0].oran, matrah: tl(matrah), kdv: tl(kdv) }] : null, satirlar: [],
    irsaliyeler: [...new Set([...tum.matchAll(/irsaliye\s*(?:no|numarasi)\s*[:.]?\s*([a-z0-9]{3}20\d{11})(?!\d)/g)].map(m => m[1].toUpperCase()))], pdften: true, tutarli };
}

/* Postadan bilinen faturada yön ve karşı taraf kesindir; PDF'ten tahmin edilenin yerine o yazılır */
export function bilinenleTamamla(f, faturalar) {
  const l = faturalar.filter(x => (f.ettn && x.ettn && String(x.ettn).toLowerCase() === f.ettn) || x.fatura_no === f.fatura_no), k = l.length === 1 ? l[0] : null;
  if (!k) return f;
  const karsi = { vkn: k.karsi_vkn || null, unvan: k.karsi_unvan || '' }, biz = [f.satici, f.alici].find(t => t.vkn && t.vkn !== k.karsi_vkn) || { vkn: null, unvan: '' };
  return { ...f, yon: k.yon, satici: k.yon === 'giden' ? biz : karsi, alici: k.yon === 'giden' ? karsi : biz };
}

/* EDM bildirim postasındaki "faturayı görüntüle" bağlantısı; yalnız EDM'nin kendi adresi kabul edilir */
export const edmBaglantisi = metin => /https:\/\/view\.edmbilisim\.com\.tr\/fatura\/ViewInvoice\/\d{1,20}\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/[a-z]{3,20}(?![\w/.-])/i.exec(String(metin || ''))?.[0] || null;
