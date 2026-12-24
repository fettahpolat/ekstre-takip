/* e-Fatura (UBL-TR) okuma ve EDM toplu indirme paketini eşleştirme. Saf fonksiyonlar; dosyalar tarayıcıda açılır, dışarı gönderilmez.
   Akış: arsivAc (ZIP/RAR, iç içe bir kat) → paketCoz (XML'leri oku, PDF'leri eşleştir) → eslestir (mevcut fatura satırı, cari ve şantiye önerisi)
   → Fettah şantiye/cariyi seçip onaylar → faturaHareketleri (cariye yazılacak satır). */
import { zipOku } from './zip.js';

const SINIR = { dosya: 3000, tek: 50 * 1024 * 1024, toplam: 300 * 1024 * 1024 };
const kurus = v => Math.round(Number(v || 0) * 100);
const tl2 = k => Math.round(k) / 100;

export function arsivTuru(bayt) {
  const b = bayt instanceof Uint8Array ? bayt : new Uint8Array(bayt);
  if (b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5)) return 'zip';
  if (b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72 && b[3] === 0x21 && b[4] === 0x1a && b[5] === 0x07) return 'rar';
  return null;
}

const guvenliYol = ad => !/(^|[\\/])\.\.([\\/]|$)/.test(ad) && !/^([a-z]:)?[\\/]/i.test(ad);

/* buffer: ArrayBuffer. rarAc(Uint8Array) → [{ad, veri}] tarayıcıda ayrı işçide (worker) çalışır; testte doğrudan verilir.
   Dönüş: [{ad, veri: Uint8Array}] — klasörler, tehlikeli yollar ve sınırı aşanlar alınmaz. İç içe ZIP/RAR bir kat açılır. */
export async function arsivAc(buffer, { rarAc } = {}, derinlik = 0) {
  const b = new Uint8Array(buffer), tur = arsivTuru(b);
  if (!tur) throw new Error('Dosya ZIP veya RAR değil.');
  if (tur === 'rar' && !rarAc) throw new Error('RAR açıcı yüklenemedi.');
  const ham = tur === 'zip' ? await zipOku(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) : await rarAc(b);
  const out = []; let toplam = 0;
  for (const d of ham) {
    if (!guvenliYol(d.ad)) continue;
    const veri = d.veri instanceof Uint8Array ? d.veri : new Uint8Array(d.veri);
    if (veri.byteLength > SINIR.tek) throw new Error(`Arşivdeki "${d.ad}" çok büyük.`);
    toplam += veri.byteLength; if (toplam > SINIR.toplam) throw new Error('Arşivin içeriği çok büyük.');
    if (derinlik === 0 && arsivTuru(veri)) {
      for (const ic of await arsivAc(veri.buffer.slice(veri.byteOffset, veri.byteOffset + veri.byteLength), { rarAc }, 1)) out.push({ ad: `${d.ad}/${ic.ad}`, veri: ic.veri });
    } else out.push({ ad: d.ad, veri });
    if (out.length > SINIR.dosya) throw new Error('Arşivde çok fazla dosya var.');
  }
  return out;
}

/* ---------- UBL-TR okuma (ad alanı öneklerinden bağımsız, düzenli ifadeyle; DOM gerekmez) ---------- */
const VARLIK = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const coz = s => String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, k) => k[0] === '#' ? String.fromCodePoint(k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : Number(k.slice(1))) : VARLIK[k] ?? m).trim();
const etiket = ad => `<(?:[\\w.-]+:)?${ad}(?:\\s[^>]*)?>`;
const kapanis = ad => `</(?:[\\w.-]+:)?${ad}\\s*>`;
function blok(xml, ad) { const m = new RegExp(`${etiket(ad)}([\\s\\S]*?)${kapanis(ad)}`).exec(xml || ''); return m ? m[1] : null; }
function bloklar(xml, ad) { return [...String(xml || '').matchAll(new RegExp(`${etiket(ad)}([\\s\\S]*?)${kapanis(ad)}`, 'g'))].map(m => m[1]); }
function deger(xml, ad) { const m = new RegExp(`<(?:[\\w.-]+:)?${ad}((?:\\s[^>]*)?)>([^<]*)${kapanis(ad)}`).exec(xml || ''); return m ? coz(m[2]) : null; }
function ozellik(xml, ad, oz) { const m = new RegExp(`<(?:[\\w.-]+:)?${ad}\\s[^>]*\\b${oz}\\s*=\\s*"([^"]*)"`).exec(xml || ''); return m ? coz(m[1]) : null; }

function taraf(xml) {
  if (!xml) return { vkn: null, unvan: null };
  let vkn = null;
  for (const k of bloklar(xml, 'PartyIdentification')) {
    const sema = (ozellik(k, 'ID', 'schemeID') || '').toUpperCase();
    if (sema === 'VKN' || sema === 'TCKN') { vkn = deger(k, 'ID'); break; }
  }
  const kisi = blok(xml, 'Person');
  const unvan = deger(blok(xml, 'PartyName') || '', 'Name') || (kisi ? [deger(kisi, 'FirstName'), deger(kisi, 'MiddleName'), deger(kisi, 'FamilyName')].filter(Boolean).join(' ') : null);
  return { vkn, unvan };
}
const tutar = (xml, ad) => { const v = deger(xml || '', ad); return v == null || v === '' ? null : tl2(kurus(v)); };

/* Vergi ayrımı. KDV yalnız 0015 kodlu vergidir; elektrik ve telefon faturasındaki öteki vergiler (4071, 4080 ...) indirilemez, ayrı tutulur.
   Kod yazılmamış eski XML'de vergi toplamı KDV sayılır. Tevkifat WithholdingTaxTotal'dadır. */
function vergiAyir(govde) {
  const alt = bloklar(govde, 'TaxTotal').flatMap(t => bloklar(t, 'TaxSubtotal')).map(x => ({ kod: deger(x, 'TaxTypeCode'), oran: deger(x, 'Percent'), matrah: tutar(x, 'TaxableAmount'), vergi: tutar(x, 'TaxAmount') || 0 }));
  const tevkifat = tl2(bloklar(govde, 'WithholdingTaxTotal').reduce((t, x) => t + kurus(deger(x, 'TaxAmount')), 0));
  const ilk = blok(govde, 'TaxTotal');
  if (!alt.some(x => x.kod)) return { kdv: ilk ? tutar(ilk, 'TaxAmount') : null, diger_vergi: 0, tevkifat, kdv_dagilim: null };
  const m = new Map(); let kdv = 0, diger = 0;
  for (const x of alt) {
    if (x.kod !== '0015') { diger += kurus(x.vergi); continue; }
    kdv += kurus(x.vergi);
    const oran = x.oran != null && x.oran !== '' ? Number(x.oran) : x.matrah ? Math.round(x.vergi / x.matrah * 100) : 0, g = m.get(oran) || { oran, matrah: 0, kdv: 0 };
    g.matrah += kurus(x.matrah); g.kdv += kurus(x.vergi); m.set(oran, g);
  }
  return { kdv: tl2(kdv), diger_vergi: tl2(diger), tevkifat, kdv_dagilim: [...m.values()].map(g => ({ oran: g.oran, matrah: tl2(g.matrah), kdv: tl2(g.kdv) })) };
}
const BIRIM = { C62: 'adet', NIU: 'adet', EA: 'adet', KGM: 'kg', TNE: 'ton', MTQ: 'm³', MTK: 'm²', MTR: 'm', LM: 'mtül', LTR: 'lt', KWH: 'kWh', BG: 'torba', PA: 'paket', PK: 'paket', SET: 'takım', DAY: 'gün', HUR: 'saat', MON: 'ay' };
const satirlariOku = xml => bloklar(xml, 'InvoiceLine').slice(0, 300).map(x => {
  const kod = ozellik(x, 'InvoicedQuantity', 'unitCode') || '';
  return { ad: (deger(blok(x, 'Item') || '', 'Name') || '').slice(0, 200), miktar: Number(deger(x, 'InvoicedQuantity') || 0), birim: BIRIM[kod] || kod, birim_fiyat: Number(deger(blok(x, 'Price') || '', 'PriceAmount') || 0), tutar: tutar(x, 'LineExtensionAmount') || 0 };
}).filter(s => s.ad);

/* Döner: { fatura_no, ettn, tarih, tip, profil, para_birimi, satici{vkn,unvan}, alici{vkn,unvan}, matrah, kdv, toplam, odenecek, gomulu_pdf: Uint8Array|null } veya null */
export function ublOku(metin) {
  let xml = String(metin || '').replace(/^﻿/, '');
  if (!new RegExp(etiket('Invoice')).test(xml)) return null;
  xml = xml.replace(new RegExp(`${etiket('UBLExtensions')}[\\s\\S]*?${kapanis('UBLExtensions')}`), '');   // imza bloğundaki kimlikler karışmasın
  const govde = xml.split(new RegExp(etiket('InvoiceLine')))[0];   // satırlardaki ID/TaxTotal karışmasın
  const lmt = blok(govde, 'LegalMonetaryTotal');
  let gomulu = null;
  for (const r of bloklar(govde, 'AdditionalDocumentReference')) {
    const nesne = /<(?:[\w.-]+:)?EmbeddedDocumentBinaryObject([^>]*)>([\s\S]*?)<\/(?:[\w.-]+:)?EmbeddedDocumentBinaryObject>/.exec(r);
    if (!nesne) continue;
    const oz = nesne[1], mime = (/mimeCode\s*=\s*"([^"]*)"/.exec(oz) || [])[1] || '', ad = (/filename\s*=\s*"([^"]*)"/.exec(oz) || [])[1] || '';
    if (/pdf/i.test(mime) || /\.pdf$/i.test(ad)) {
      try { const ikili = atob(nesne[2].replace(/\s+/g, '')); gomulu = Uint8Array.from(ikili, c => c.charCodeAt(0)); } catch { /* bozuk ek: yok say */ }
      if (gomulu && !(gomulu[0] === 0x25 && gomulu[1] === 0x50)) gomulu = null;   // %PDF değilse alma
      if (gomulu) break;
    }
  }
  return {
    fatura_no: deger(govde, 'ID'), ettn: (deger(govde, 'UUID') || '').toLowerCase() || null, tarih: deger(govde, 'IssueDate'),
    tip: deger(govde, 'InvoiceTypeCode'), profil: deger(govde, 'ProfileID'), para_birimi: deger(govde, 'DocumentCurrencyCode') || 'TRY',
    satici: taraf(blok(govde, 'AccountingSupplierParty')), alici: taraf(blok(govde, 'AccountingCustomerParty')),
    matrah: tutar(lmt, 'TaxExclusiveAmount') ?? tutar(lmt, 'LineExtensionAmount'), ...vergiAyir(govde), satirlar: satirlariOku(xml),
    toplam: tutar(lmt, 'TaxInclusiveAmount'), odenecek: tutar(lmt, 'PayableAmount') ?? tutar(lmt, 'TaxInclusiveAmount'),
    irsaliyeler: [...new Set(bloklar(xml, 'DespatchDocumentReference').map(x => (deger(x, 'ID') || '').trim().slice(0, 40)).filter(Boolean))].slice(0, 200),
    gomulu_pdf: gomulu,
  };
}

const metneCevir = v => { const t = new TextDecoder('utf-8').decode(v); return t.includes('�') && /encoding="(iso-8859-9|windows-1254)"/i.test(t.slice(0, 200)) ? new TextDecoder('windows-1254').decode(v) : t; };
const dosyaAdi = ad => ad.split('/').pop();
const sadeNo = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/* dosyalar: arsivAc çıktısı. Döner: { faturalar: [{...ubl, xml:{ad,veri}, pdf:{ad,veri}|null}], yetim_pdf: [ad], okunamayan: [ad] } */
export function paketCoz(dosyalar) {
  const faturalar = [], okunamayan = [];
  for (const d of dosyalar.filter(x => /\.xml$/i.test(x.ad))) {
    let u = null; try { u = ublOku(metneCevir(d.veri)); } catch { u = null; }
    if (!u || !u.fatura_no) { okunamayan.push(d.ad); continue; }
    if (faturalar.some(f => (u.ettn && f.ettn === u.ettn) || f.fatura_no === u.fatura_no)) continue;   // aynı fatura iki kez
    faturalar.push({ ...u, xml: { ad: dosyaAdi(d.ad), veri: d.veri }, pdf: null });
  }
  const pdfler = dosyalar.filter(x => /\.pdf$/i.test(x.ad) && x.veri[0] === 0x25 && x.veri[1] === 0x50);
  const kullanilan = new Set();
  for (const f of faturalar) {
    const no = sadeNo(f.fatura_no), ettn = sadeNo(f.ettn);
    const p = pdfler.find(x => !kullanilan.has(x) && (sadeNo(dosyaAdi(x.ad)).includes(no) || (ettn && sadeNo(dosyaAdi(x.ad)).includes(ettn))))
      // aynı klasörde ya da aynı adda (uzantı hariç) tek PDF
      || pdfler.find(x => !kullanilan.has(x) && x.ad.replace(/\.pdf$/i, '') === f.xml.ad.replace(/\.xml$/i, ''));
    if (p) { kullanilan.add(p); f.pdf = { ad: dosyaAdi(p.ad), veri: p.veri }; }
    else if (f.gomulu_pdf) f.pdf = { ad: `${f.fatura_no}.pdf`, veri: f.gomulu_pdf };
    delete f.gomulu_pdf;
  }
  for (const f of faturalar) delete f.gomulu_pdf;
  return { faturalar, yetim_pdf: pdfler.filter(p => !kullanilan.has(p)).map(p => p.ad), okunamayan };
}

/* Şirketin (Germba) VKN'si: ayarlarda varsa o; yoksa paketteki faturalarda en çok geçen VKN (her faturada bir tarafta Germba vardır). */
export function bizimVkn(paket, kayitli) {
  if (kayitli) return String(kayitli);
  const say = new Map();
  for (const f of paket.faturalar) for (const v of new Set([f.satici.vkn, f.alici.vkn].filter(Boolean))) say.set(v, (say.get(v) || 0) + 1);
  const [ilk, ikinci] = [...say].sort((a, b) => b[1] - a[1]);
  // Her faturada geçen ve tek başına en çok geçen VKN; tek faturalık pakette karar verilemez (sorulur)
  return ilk && paket.faturalar.length > 1 && ilk[1] === paket.faturalar.length && (!ikinci || ikinci[1] < ilk[1]) ? ilk[0] : null;
}

const sadeAd = s => String(s || '').toLocaleLowerCase('tr').replace(/[.,]/g, ' ').replace(/\b(a\s?ş|ltd|şti|limited|şirketi|anonim|san|tic|ve)\b/g, ' ').replace(/\s+/g, ' ').trim();

/* Her fatura için: yön, karşı taraf, var olan fatura satırı, cari ve şantiye önerisi.
   Öneri yalnız ön doldurmadır; şantiye ve cariyi Fettah seçer. */
export function eslestir({ paket, vkn, faturalar = [], cariler = [], cari_hareketleri = [] }) {
  return paket.faturalar.map(f => {
    const yon = f.yon ? f.yon : f.satici.vkn && f.satici.vkn === vkn ? 'giden' : f.alici.vkn && f.alici.vkn === vkn ? 'gelen' : null;
    const karsi = yon === 'giden' ? f.alici : f.satici;
    const kayit = faturalar.find(x => (f.ettn && x.ettn && String(x.ettn).toLowerCase() === f.ettn) || (x.fatura_no === f.fatura_no && (!yon || x.yon === yon))) || null;
    const cari = (kayit?.cari_id && cariler.find(c => c.id === kayit.cari_id)) || (karsi.vkn && cariler.find(c => c.vkn === karsi.vkn)) || cariler.find(c => sadeAd(c.ad) && sadeAd(c.ad) === sadeAd(karsi.unvan)) || null;
    // Şantiye önerisi: bu carinin/vergi numarasının son işlenen faturası
    const onceki = faturalar.filter(x => x.durum === 'islendi' && x.santiye_id && ((cari && x.cari_id === cari.id) || (karsi.vkn && x.karsi_vkn === karsi.vkn)))
      .sort((a, b) => String(b.tarih || '').localeCompare(String(a.tarih || '')))[0];
    const sonHareket = !onceki && cari ? cari_hareketleri.filter(h => h.cari_id === cari.id).sort((a, b) => String(b.tarih).localeCompare(String(a.tarih)))[0] : null;
    const uyarilar = [];
    if (!yon) uyarilar.push('Faturanın iki tarafında da şirketin vergi numarası yok; bu paket başka bir firmaya ait olabilir.');
    if (f.para_birimi && f.para_birimi !== 'TRY') uyarilar.push(`Para birimi ${f.para_birimi}: tutar TL'ye çevrilmeden yazılmaz.`);
    if (f.pdften && !f.tutarli) uyarilar.push("PDF'teki matrah, KDV ve ödenecek birbirini tutmuyor; bu faturanın XML'ini yükleyin.");
    if (f.pdften && !f.tarih) uyarilar.push('Fatura tarihi okunamadı.');
    if (!(f.odenecek > 0)) uyarilar.push('Ödenecek tutar okunamadı.');
    if (kayit?.durum === 'islendi') uyarilar.push('Bu fatura daha önce cariye işlenmiş.');
    return {
      fatura: f, yon, karsi, kayit, cari_oneri: cari ? { id: cari.id, ad: cari.ad } : { id: null, ad: karsi.unvan || '' },
      santiye_oneri: kayit?.santiye_id || cari?.varsayilan_santiye_id || onceki?.santiye_id || sonHareket?.santiye_id || null, uyarilar,
      hazir: !!yon && f.para_birimi === 'TRY' && f.odenecek > 0 && (!f.pdften || (f.tutarli && !!f.tarih)) && kayit?.durum !== 'islendi',
    };
  });
}

/* Cariye yazılacak satırlar. Gelen fatura: cariye borç (cari alacaklı). Giden fatura: satış (cari bize borçlu). paylar: [{ santiye_id, tutar }], toplamı faturaya kuruşu kuruşuna eşit olmalı. */
export function faturaHareketleri(f, { cari_id, paylar = [] }) {
  const kurus = v => Math.round(Number(v || 0) * 100), hata = m => { throw new Error(m); };
  if (f.para_birimi && f.para_birimi !== 'TRY') hata(`Para birimi ${f.para_birimi}; TL'ye çevrilmeden cariye yazılmaz.`);
  if (!(f.odenecek > 0)) hata('Faturanın ödenecek tutarı yok.');
  if (!f.tarih) hata('Fatura tarihi yok.');
  if (!cari_id) hata('Cari seçin.');
  if (!paylar.length || paylar.some(p => !p.santiye_id)) hata('Şantiye seçin.');
  if (new Set(paylar.map(p => p.santiye_id)).size !== paylar.length) hata('Aynı şantiye iki kez yazılmış.');
  if (paylar.some(p => !(p.tutar > 0))) hata('Şantiye payı sıfırdan büyük olmalı.');
  if (paylar.reduce((t, p) => t + kurus(p.tutar), 0) !== kurus(f.odenecek)) hata('Şantiye paylarının toplamı faturanın ödenecek tutarına eşit değil.');
  return paylar.map(p => ({ santiye_id: p.santiye_id, cari_id, fatura_id: f.id, tarih: f.tarih, tur: f.yon === 'giden' ? 'satis' : 'borc', tutar: p.tutar,
    aciklama: `${f.yon === 'giden' ? 'Satış faturası' : 'Fatura'} ${f.fatura_no}${f.tip && f.tip !== 'SATIS' ? ` (${f.tip})` : ''}${paylar.length > 1 ? ' · şantiye payı' : ''}`, ek: {} }));
}

/* faturalar tablosuna yazılacak alanlar (XML'den) */
export function faturaAlanlari(s, { derin = true, irsaliye = true } = {}) {
  const f = s.fatura;
  return { yon: s.yon, fatura_no: f.fatura_no, ettn: f.ettn, tarih: f.tarih, karsi_vkn: s.karsi.vkn, karsi_unvan: s.karsi.unvan, tip: f.tip,
    para_birimi: f.para_birimi, matrah: f.matrah, kdv: f.kdv, toplam: f.toplam, odenecek: f.odenecek,
    ...(derin ? { tevkifat: f.tevkifat, diger_vergi: f.diger_vergi, kdv_dagilim: f.kdv_dagilim, satirlar: f.satirlar } : {}), ...(irsaliye ? { irsaliyeler: f.irsaliyeler || [] } : {}) };
}

/* Dosyası yüklenmemiş fatura bildirimleri, aya göre: [{ ay: '2026-11', adet, gelen, giden }] (yeniden eskiye) */
export function bekleyenAylar(faturalar, bugun) {
  const buAy = String(bugun).slice(0, 7), m = new Map();
  for (const f of faturalar) {
    if (f.durum !== 'bildirim') continue;
    const ay = String(f.bildirim_tarihi || f.tarih || '').slice(0, 7);
    if (!ay || ay >= buAy) continue;
    const x = m.get(ay) || { ay, adet: 0, gelen: 0, giden: 0 };
    x.adet++; x[f.yon]++; m.set(ay, x);
  }
  return [...m.values()].sort((a, b) => b.ay.localeCompare(a.ay));
}
