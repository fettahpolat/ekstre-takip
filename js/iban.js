/* IBAN, TC kimlik ve telefon: denetim, okunur yazım ve gizli gösterim. Saf fonksiyonlar; hiçbiri bir yere yazmaz. */
export const ibanDuz = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/* TR + 24 rakam ve denetim hanesi (mod 97) */
export function ibanGecerli(s) {
  const i = ibanDuz(s); if (!/^TR\d{24}$/.test(i)) return false;
  let k = 0; for (const h of i.slice(4) + '2927' + i.slice(2, 4)) k = (k * 10 + +h) % 97;   // T=29, R=27
  return k === 1;
}
export const ibanYaz = s => ibanDuz(s).replace(/(.{4})(?=.)/g, '$1 ');
export const ibanGizli = s => { const i = ibanDuz(s); return i ? `TR•• •••• •••• ${i.slice(-4)}` : ''; };
/* IBAN'ın 5-9. haneleri banka kodudur */
const BANKA = { '00010': 'Ziraat', '00012': 'Halkbank', '00015': 'VakıfBank', '00032': 'TEB', '00046': 'Akbank', '00059': 'Şekerbank', '00062': 'Garanti BBVA', '00064': 'İş Bankası', '00067': 'Yapı Kredi', '00099': 'ING', '00103': 'Fibabanka', '00111': 'QNB', '00123': 'HSBC', '00124': 'Alternatif Bank', '00125': 'Burgan Bank', '00134': 'DenizBank', '00135': 'Anadolubank', '00143': 'Aktif Bank', '00146': 'Odeabank', '00157': 'Enpara', '00203': 'Albaraka Türk', '00205': 'Kuveyt Türk', '00206': 'Türkiye Finans', '00209': 'Ziraat Katılım', '00210': 'Vakıf Katılım', '00211': 'Emlak Katılım' };
export const ibanBankasi = s => BANKA[ibanDuz(s).slice(4, 9)] || '';
/* Metindeki geçerli IBAN'lar: [{ iban, yer, son }] (boşluklu ya da bitişik yazım; eksik rakamlı alınmaz) */
export function ibanBul(metin) {
  const out = [];
  for (const m of String(metin ?? '').matchAll(/(?<![A-Za-z])TR(?:[ .-]?\d){24}(?!\d)/gi)) { const iban = ibanDuz(m[0]); if (ibanGecerli(iban)) out.push({ iban, yer: m.index, son: m.index + m[0].length }); }
  return out;
}

export function tcGecerli(s) {
  const t = String(s ?? '').replace(/\D/g, ''); if (!/^[1-9]\d{10}$/.test(t)) return false;
  const n = [...t].map(Number), tek = n[0] + n[2] + n[4] + n[6] + n[8], cift = n[1] + n[3] + n[5] + n[7];
  return (((tek * 7 - cift) % 10) + 10) % 10 === n[9] && n.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === n[10];
}
/* Ekranda varsayılan olarak yalnız son iki hane görünür */
export const gizli = (s, acik = 2) => { const t = String(s ?? ''); return t ? '•'.repeat(Math.max(3, t.length - acik)) + t.slice(-acik) : ''; };
export function telefonYaz(s) {
  const t = String(s ?? '').replace(/\D/g, '').replace(/^(?:0090|90)(?=5\d{9}$)/, '').replace(/^0(?=\d{10}$)/, '');
  return t.length === 10 ? `0${t.slice(0, 3)} ${t.slice(3, 6)} ${t.slice(6, 8)} ${t.slice(8)}` : String(s ?? '').trim();
}
