/* Ortak DOM yardımcıları. Veri hiçbir yerde innerHTML ile basılmaz; her metin textContent olarak eklenir. */
export function el(tag, ozellik = {}, ...cocuk) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(ozellik)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...cocuk.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false));
  return n;
}
const PARA = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const tl = x => (x === null || x === undefined ? '—' : PARA.format(Number(x)));
export const tr = s => (s ? s.split('-').reverse().join('.') : '—');
