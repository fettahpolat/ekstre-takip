import { ozet, aliciOzeti, grupla, GRUPLAR, DURUM } from './rapor.js';
const TL = '#,##0.00', TARIH = 'dd.mm.yyyy';
const T = s => (s ? new Date(s + 'T00:00:00Z') : null);

export async function indir(ad, buffer, tip) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buffer], { type: tip }));
  a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// sutunlar: [başlık, alan(fn), biçim, toplanır mı]
function sayfa(wb, ad, sutunlar, satirlar) {
  const ws = wb.addWorksheet(ad, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.addRow(sutunlar.map(s => s[0]));
  for (const x of satirlar) ws.addRow(sutunlar.map(s => s[1](x)));
  sutunlar.forEach((s, i) => { const c = ws.getColumn(i + 1); c.width = Math.max(14, s[0].length + 3); if (s[2]) c.numFmt = s[2]; });
  const bas = ws.getRow(1); bas.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  bas.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E5F' } }; c.alignment = { wrapText: true, vertical: 'middle' }; });
  if (satirlar.length) {
    const n = satirlar.length + 1;
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: n, column: sutunlar.length } };
    if (sutunlar.some(s => s[3])) {
      const t = ws.addRow(sutunlar.map((s, i) => {
        if (!s[3]) return i === 0 ? 'TOPLAM' : null;
        const h = ws.getColumn(i + 1).letter;
        return { formula: `SUBTOTAL(9,${h}2:${h}${n})`, result: satirlar.reduce((a, x) => a + (Number(s[1](x)) || 0), 0) };
      }));
      t.font = { bold: true };
    }
  }
}
const ortak = [['Banka', x => x.banka], ['Kart / hesap', x => x.hesap]];
const vergi = [['Faiz', x => x.faiz, TL, 1], ['KKDF', x => x.kkdf, TL, 1], ['BSMV', x => x.bsmv, TL, 1], ['Faiz + vergi', x => x.toplam, TL, 1]];

export async function raporExcel(r, s, filtre, grup, bugun) {
  const wb = new window.ExcelJS.Workbook();
  const bilgi = wb.addWorksheet('Bilgi'); bilgi.getColumn(1).width = 24; bilgi.getColumn(2).width = 100;
  [['Rapor tarihi', bugun], ['Aralık', `${filtre.bas || 'başlangıç'}  -  ${filtre.bit || 'bugün'}`],
   ['Banka filtresi', filtre.banka || 'Tümü'], ['Tür filtresi', filtre.segment || 'Tümü'],
   ['Gerçekleşen faiz', 'Bankanın ekstrede / hesapta kestiği ve sizin girdiğiniz tutardır.'],
   ['Sistem tahmini', 'Panelin hesapladığı tutardır; ödenmiş faiz değildir. Gerçekleşenle TOPLAMAYIN.']].forEach(x => bilgi.addRow(x));
  bilgi.getColumn(1).font = { bold: true };

  sayfa(wb, 'Özet', [[GRUPLAR[grup][0], x => x.grup], ['Yapılan ödeme', x => x.odeme, TL, 1], ['Gerçekleşen faiz', x => x.faiz, TL, 1],
    ['KKDF', x => x.kkdf, TL, 1], ['BSMV', x => x.bsmv, TL, 1], ['Gerçekleşen faiz + vergi', x => x.toplam, TL, 1],
    ['Ücret / aidat', x => x.ucret, TL, 1], ['Sistem tahmini (faiz + vergi)', x => x.tahmin, TL, 1]], ozet(s, grup));
  sayfa(wb, 'Gerçekleşen Faiz', [['Tarih', x => T(x.tarih), TARIH], ...ortak, ...vergi, ['Ücret / aidat', x => x.ucret, TL, 1]], s.gercekFaiz);
  sayfa(wb, 'Sistem Tahmini', [['Tarih', x => T(x.tarih), TARIH], ...ortak, ...vergi, ['Durum', x => x.kesinlik]], s.tahmin);
  sayfa(wb, 'Ekstreler', [...ortak, ['Dönem', x => x.donem], ['Kesim', x => T(x.tarih), TARIH], ['Son ödeme', x => T(x.son_odeme), TARIH],
    ['Dönem borcu', x => x.r.borc, TL, 1], ['Asgari', x => x.r.asgari, TL, 1], ['Zamanında ödenen', x => x.r.zamaninda, TL, 1],
    ['Dönemde toplam ödenen', x => x.r.toplamOdenen, TL, 1], ['Durum', x => DURUM[x.r.durum]], ['Bu ekstreden doğan faiz+vergi (tahmin)', x => x.r.toplam, TL, 1],
    ['Bu ekstreye yansıması beklenen', x => x.beklenen, TL], ['Bu ekstreye bankanın yansıttığı', x => x.gercek, TL],
    ['Fark (banka - sistem)', x => (x.gercek !== null && x.beklenen !== null ? Math.round((x.gercek - x.beklenen) * 100) / 100 : null), TL]], s.ekstreler);
  sayfa(wb, 'Faiz Detayı', [...ortak, ['Ekstre dönemi', x => x.donem], ['Faiz türü', x => (x.tip === 'akdi' ? 'Akdi' : 'Gecikme')],
    ['İşlem', x => (x.tur === 'nakit' ? 'Nakit' : 'Alışveriş')], ['Matrah', x => x.tutar, TL], ['Aylık oran %', x => x.oran, '0.00'],
    ['İlk gün', x => T(x.ilk), TARIH], ['Son gün', x => T(x.son), TARIH], ['Gün', x => x.gun], ['Faiz (vergisiz)', x => x.faiz, TL, 1]],
    s.ekstreler.flatMap(e => e.r.parcalar.map(p => ({ ...p, banka: e.banka, hesap: e.hesap, donem: e.donem }))));
  sayfa(wb, 'Ödemeler', [['Tarih', x => T(x.tarih), TARIH], ['Kime ödendi', x => x.kime], ['Kart / hesap', x => x.hesap], ['Tutar', x => x.tutar, TL, 1], ['Kaynak', x => x.kaynak], ['Açıklama', x => x.aciklama]], s.odemeler);
  sayfa(wb, 'Banka Ödeme Özeti', [['Banka', x => x.grup], ['Adet', x => x.adet, null, 1], ['Toplam', x => x.tutar, TL, 1]], grupla(s.odemeler, x => x.kime));
  sayfa(wb, 'Harcamalar (Kime)', [['Tarih', x => T(x.tarih), TARIH], ['Kime / nereye', x => x.alici], ...ortak, ['Tutar', x => x.tutar, TL, 1], ['Kategori', x => x.kategori], ['Açıklama', x => x.aciklama]], s.harcamalar);
  sayfa(wb, 'Alıcı Özeti', [['Kime / nereye', x => x.grup], ['Adet', x => x.adet, null, 1], ['Toplam', x => x.tutar, TL, 1]], aliciOzeti(s.harcamalar));
  sayfa(wb, 'Ek Hesap Dönemleri', [...ortak, ['Dönem', x => x.donem], ['Tahakkuk günü', x => T(x.tahakkuk), TARIH], ['Borçlu gün', x => x.borcGun], ['Ortalama borç', x => x.ortalama, TL], ['En yüksek borç', x => x.enYuksek, TL], ...vergi, ['Kapandı mı', x => (x.kapali ? 'Evet' : 'Hayır')]],
    r.kmh.flatMap(k => k.sonuc.donemler.map(d => ({ ...d, banka: k.banka, hesap: k.hesap })))
      .filter(d => (!filtre.bas || d.tahakkuk >= filtre.bas) && (!filtre.bit || d.ilk <= filtre.bit) && (!filtre.banka || d.banka === filtre.banka)));
  await indir(`ekstre-raporu-${bugun}.xlsx`, await wb.xlsx.writeBuffer(), XLSX);
}

/* 10 günlük masraf listesi (muhasebeciye): Özet, her KDV oranı için bir sayfa, akaryakıt ayrı. Gayri resmi satırlar zaten listede yoktur. */
export async function masrafExcel(m, { baslik, dosya, cariAdi, santiyeAdi }) {
  const wb = new window.ExcelJS.Workbook();
  const bilgi = wb.addWorksheet('Bilgi'); bilgi.getColumn(1).width = 18; bilgi.getColumn(2).width = 80;
  [['Masraf listesi', baslik], ['Not', 'Tutarlar KDV dahil girilen tutardan ayrılmıştır: KDV = toplam × oran / (100 + oran).']].forEach(x => bilgi.addRow(x));
  bilgi.getColumn(1).font = { bold: true };
  const ozetSatir = [...m.oranlar.map(o => ({ ad: `%${o.oran}`, ...o })), ...(m.akaryakit.adet ? [{ ad: 'Akaryakıt', ...m.akaryakit }] : [])];
  sayfa(wb, 'Özet', [['KDV oranı', x => x.ad], ['Fiş sayısı', x => x.adet, null, 1], ['Matrah', x => x.matrah, TL, 1], ['KDV', x => x.kdv, TL, 1], ['Toplam', x => x.toplam, TL, 1]], ozetSatir);
  const ortakSutun = [['Tarih', x => T(String(x.tarih).slice(0, 10)), TARIH], ['Belge no', x => x.belge_no || ''], ['Firma', x => cariAdi(x.cari_id)], ['Şantiye', x => santiyeAdi(x.santiye_id)]];
  for (const o of m.oranlar)
    sayfa(wb, `KDV %${o.oran}`, [...ortakSutun, ['Gider kalemi', x => x.kategori], ['Matrah', x => x.matrah, TL, 1], ['KDV', x => x.kdv, TL, 1], ['Toplam', x => x.toplam, TL, 1], ['Açıklama', x => x.aciklama || '']], o.satirlar);
  if (m.akaryakit.adet)
    sayfa(wb, 'Akaryakıt', [...ortakSutun, ['Plaka', x => x.plaka || ''], ['Litre', x => x.litre ?? null, '#,##0.00', 1], ['KDV %', x => x.kdv_orani], ['Matrah', x => x.matrah, TL, 1], ['KDV', x => x.kdv, TL, 1], ['Toplam', x => x.toplam, TL, 1]], m.akaryakit.satirlar);
  await indir(dosya, await wb.xlsx.writeBuffer(), XLSX);
}

/* Mali müşavir paketi: ayın KDV özeti, faturaları, fişleri, bordrosu ve vergi / SGK ödemeleri. Gayri resmi kayıt girmez. */
export async function musavirExcel({ r, yillik, fisler, bordro, vergi, cariAdi, santiyeAdi, ayAdi }) {
  const wb = new window.ExcelJS.Workbook(), gun = t => (t ? T(String(t).slice(0, 10)) : null);
  const bilgi = wb.addWorksheet('Bilgi'); bilgi.getColumn(1).width = 34; bilgi.getColumn(2).width = 70; bilgi.getColumn(2).alignment = { horizontal: 'left' };
  [['Dönem', ayAdi], ['Hesaplanan KDV', r.hesaplanan], ['İndirilecek KDV (fişler dahil)', r.indirilecek], ['Önceki aydan devreden', r.devreden], ['Ödenecek KDV', r.odenecek], ['Sonraki aya devreden', r.sonrakiDevreden], ['KDV 2 (sorumlu sıfatıyla)', r.kdv2],
    ['Tutarı eksik fatura', r.tutarsiz.length], ['Not', 'Ön hazırlıktır, beyanname yerine geçmez. Tutarı eksik ve dövizli faturalar toplama girmemiştir.']].forEach(x => { const s = bilgi.addRow(x); if (typeof x[1] === 'number' && x[0] !== 'Tutarı eksik fatura') s.getCell(2).numFmt = TL; });
  bilgi.getColumn(1).font = { bold: true };
  const fatura = [['Tarih', x => gun(x.tarih || x.bildirim_tarihi), TARIH], ['Fatura no', x => x.fatura_no], ['Firma', x => x.karsi_unvan || ''], ['Vergi no', x => x.karsi_vkn || ''], ['Tür', x => x.tip || ''], ['Şantiye', x => santiyeAdi(x.santiye_id)],
    ['Matrah', x => x.matrah, TL, 1], ['KDV', x => x.kdv, TL, 1], ['Tevkifat', x => x.tevkifat || 0, TL, 1], ['Diğer vergi', x => x.diger_vergi || 0, TL, 1], ['Toplam', x => x.toplam, TL, 1], ['Ödenecek', x => x.odenecek, TL, 1]];
  sayfa(wb, 'Gelen faturalar', fatura, r.gelen); sayfa(wb, 'Giden faturalar', fatura, r.giden);
  sayfa(wb, 'Orana göre', [['Yön', x => x.yon], ['KDV %', x => x.oran], ['Matrah', x => x.matrah, TL, 1], ['KDV', x => x.kdv, TL, 1]], [...r.oranlar.giden.map(o => ({ yon: 'Giden', ...o })), ...r.oranlar.gelen.map(o => ({ yon: 'Gelen ve fiş', ...o }))]);
  sayfa(wb, 'Fişler', [['Tarih', x => gun(x.tarih), TARIH], ['Belge no', x => x.belge_no || ''], ['Firma', x => cariAdi(x.cari_id)], ['Şantiye', x => santiyeAdi(x.santiye_id)], ['Gider kalemi', x => x.kategori], ['KDV %', x => x.oran], ['Matrah', x => x.matrah, TL, 1], ['KDV', x => x.kdv, TL, 1], ['Toplam', x => x.toplam, TL, 1]], fisler);
  sayfa(wb, 'Bordro', [['Ad', x => x.ad], ['Şantiye', x => santiyeAdi(x.santiye_id)], ['Taşeron', x => (x.cari_id ? cariAdi(x.cari_id) : '')], ['SGK günü', x => x.sgk_gun, null, 1], ['Asgari ücret', x => x.asgari_tutar, TL, 1], ['SGK primi', x => x.sgk_tutar, TL, 1], ['Durum', x => (x.durum === 'odendi' ? 'Ödendi' : 'Bekliyor')]], bordro);
  sayfa(wb, 'Vergi ve SGK', [['Tür', x => x.tur], ['Dönem', x => x.donem || ''], ['Son gün', x => gun(x.vade), TARIH], ['Ana tutar', x => x.ana_tutar, TL, 1], ['Gecikme', x => x.gecikme, TL, 1], ['Ödendi', x => (x.odendi ? 'Evet' : 'Hayır')]], vergi);
  sayfa(wb, 'Tutarı eksik', [['Tarih', x => gun(x.tarih || x.bildirim_tarihi), TARIH], ['Yön', x => (x.yon === 'giden' ? 'Giden' : 'Gelen')], ['Fatura no', x => x.fatura_no], ['Firma', x => x.karsi_unvan || '']], [...r.tutarsiz, ...r.dovizli]);
  sayfa(wb, 'Yıl', [['Ay', x => x.ay], ['Hesaplanan', x => x.hesaplanan, TL, 1], ['İndirilecek', x => x.indirilecek, TL, 1], ['Devreden', x => x.devreden, TL], ['Ödenecek', x => x.odenecek, TL, 1], ['Sonraki aya', x => x.sonrakiDevreden, TL]], yillik);
  await indir(`musavir-paketi-${r.ay}.xlsx`, await wb.xlsx.writeBuffer(), XLSX);
}

/* ---------- Geçmiş kayıtları toplu yükleme ---------- */
export const SABLON = {
  Ekstreler: ['hesap', 'donem', 'kesim_tarihi', 'son_odeme_tarihi', 'donem_borcu', 'asgari_tutar', 'nakit_tutar', 'faizsiz_tutar', 'gercek_faiz', 'gercek_kkdf', 'gercek_bsmv', 'gercek_ucret', 'aciklama'],
  Odemeler: ['hesap', 'tarih', 'tutar', 'kaynak', 'aciklama'],
  Harcamalar: ['hesap', 'tarih', 'alici', 'tutar', 'kategori', 'aciklama'],
  EkHesap: ['hesap', 'tarih', 'tip', 'tutar', 'kkdf', 'bsmv', 'alici', 'aciklama'],
};
export async function sablonExcel(hesaplar) {
  const wb = new window.ExcelJS.Workbook();
  for (const [ad, k] of Object.entries(SABLON)) {
    const ws = wb.addWorksheet(ad, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.addRow(k); ws.getRow(1).font = { bold: true }; k.forEach((_, i) => (ws.getColumn(i + 1).width = 18));
  }
  const y = wb.addWorksheet('Yardım'); y.getColumn(1).width = 40; y.getColumn(2).width = 90;
  [['hesap', 'Aşağıdaki listedeki adı aynen yazın'], ['tarih alanları', 'GG.AA.YYYY'], ['donem', 'Kesim ayı: YYYY-AA (ör. 2026-03)'],
   ['EkHesap tip', 'kullanim (para çıkışı) / yatan (para girişi) / faiz (bankanın kestiği; tutar = vergisiz faiz)'],
   ['gercek_faiz', 'Bu ekstrede bankanın yazdığı faiz. Yoksa boş bırakın.'], [], ['Tanımlı hesaplar', '']].forEach(x => y.addRow(x));
  hesaplar.forEach(h => y.addRow([h.ad]));
  await indir('toplu-yukleme-sablonu.xlsx', await wb.xlsx.writeBuffer(), XLSX);
}
export function sayiOku(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return v;
  let s = String(v).replace(/TL|₺|\s/g, '');
  if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(s)) s = s.replace(/,/g, '');   // İngilizce biçim: 1,250.50
  else if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error(`Sayı okunamadı: ${v}`);
  return n;
}
const AYLAR = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
/* Ay: 2026-11, 11/2026, 11.2026, Kasım 2026 → "2026-11" */
export function ayOku(v) {
  const s = String(v ?? '').trim().toLocaleLowerCase('tr'); if (!s) return null;
  let x, y, m;
  if ((x = s.match(/^(\d{4})[-./ ](\d{1,2})$/))) [, y, m] = x;
  else if ((x = s.match(/^(\d{1,2})[-./ ](\d{4})$/))) [, m, y] = x;
  else if ((x = s.match(/^(\p{L}+)[ -.]*(\d{4})$/u))) { y = x[2]; m = AYLAR.indexOf(x[1]) + 1; }
  if (!(m >= 1 && m <= 12)) throw new Error(`Ay okunamadı: ${v}. Örnek: 11.2026 veya Kasım 2026.`);
  return `${y}-${String(m).padStart(2, '0')}`;
}
/* Saat: 8:5, 08.30, 0830 → "08:30" */
export function saatOku(v) {
  const s = String(v ?? '').trim(); if (!s) return null;
  const x = s.match(/^(\d{1,2})[:.](\d{1,2})$/) || s.match(/^(\d{1,2})(\d{2})$/);
  if (!x || x[1] > 23 || x[2] > 59) throw new Error(`Saat okunamadı: ${v}. Örnek: 08:30.`);
  return `${x[1].padStart(2, '0')}:${x[2].padStart(2, '0')}`;
}
export function tarihOku(v) {
  let y, m, d;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v ?? '').trim(); let x;
  if ((x = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/))) [, d, m, y] = x;
  else if ((x = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) [, y, m, d] = x;
  else throw new Error(`Tarih okunamadı: ${s || '(boş)'}`);
  const t = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const k = new Date(t + 'T00:00:00Z');
  if (Number.isNaN(+k) || k.toISOString().slice(0, 10) !== t) throw new Error(`Geçersiz tarih: ${s}`);
  return t;
}
// Önce tüm dosyayı doğrular; tek hata varsa hiçbir şey yüklenmez.
export async function topluOku(buffer, veri) {
  const wb = new window.ExcelJS.Workbook(); await wb.xlsx.load(buffer);
  const ad2h = new Map(veri.hesaplar.map(h => [h.ad.trim().toLocaleLowerCase('tr'), h]));
  const out = { ekstreler: [], odemeler: [], islemler: [], kmh_hareketleri: [] }, hatalar = []; let atlanan = 0;
  const imza = (...a) => a.map(x => String(x ?? '')).join('|');
  const varOlan = {
    ekstreler: new Set(veri.ekstreler.map(x => imza(x.hesap_id, x.donem))),
    odemeler: new Set(veri.odemeler.map(x => imza(x.hesap_id, x.tarih, +x.tutar, x.aciklama || ''))),
    islemler: new Set(veri.islemler.map(x => imza(x.hesap_id, x.tarih, x.alici, +x.tutar, x.aciklama || ''))),
    kmh_hareketleri: new Set(veri.kmh_hareketleri.map(x => imza(x.hesap_id, x.tarih, x.tip, +x.tutar, x.alici || '', x.aciklama || ''))),
  };
  for (const [sayfaAdi, kolonlar] of Object.entries(SABLON)) {
    const ws = wb.getWorksheet(sayfaAdi); if (!ws) continue;
    const basliklar = []; ws.getRow(1).eachCell((c, i) => (basliklar[i] = String(c.value).trim()));
    ws.eachRow((row, no) => {
      if (no === 1) return;
      const o = {}; kolonlar.forEach(k => { const i = basliklar.indexOf(k); let v = i > 0 ? row.getCell(i).value : null;
        if (v && typeof v === 'object' && !(v instanceof Date)) v = v.result ?? v.text ?? v.richText?.map(t => t.text).join('') ?? null;
        o[k] = v === '' ? null : v; });
      if (Object.values(o).every(v => v === null || v === undefined)) return;
      try {
        const h = ad2h.get(String(o.hesap ?? '').trim().toLocaleLowerCase('tr'));
        if (!h) throw new Error(`Hesap bulunamadı: ${o.hesap}`);
        const metin = v => (v === null || v === undefined ? null : String(v).trim());
        const gerekli = (v, a) => { if (v === null) throw new Error(`${a} boş`); return v; };
        const beklenen = sayfaAdi === 'EkHesap' ? 'kmh' : sayfaAdi === 'Harcamalar' ? null : 'kart';
        if (beklenen && h.tur !== beklenen) throw new Error(`${h.ad}: bu sayfa ${beklenen === 'kart' ? 'kredi kartı' : 'ek hesap'} içindir`);
        let tablo, s, k;
        if (sayfaAdi === 'Ekstreler') {
          const donem = o.donem instanceof Date ? o.donem.toISOString().slice(0, 7) : metin(o.donem);
          if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(donem || '')) throw new Error('donem YYYY-AA olmalı');
          tablo = 'ekstreler';
          s = { hesap_id: h.id, donem, kesim_tarihi: tarihOku(o.kesim_tarihi), son_odeme_tarihi: tarihOku(o.son_odeme_tarihi),
            donem_borcu: gerekli(sayiOku(o.donem_borcu), 'donem_borcu'), asgari_tutar: gerekli(sayiOku(o.asgari_tutar), 'asgari_tutar'),
            nakit_tutar: sayiOku(o.nakit_tutar) ?? 0, faizsiz_tutar: sayiOku(o.faizsiz_tutar) ?? 0,
            gercek_faiz: sayiOku(o.gercek_faiz), gercek_kkdf: sayiOku(o.gercek_kkdf), gercek_bsmv: sayiOku(o.gercek_bsmv), gercek_ucret: sayiOku(o.gercek_ucret),
            aciklama: metin(o.aciklama), ek: {} };
          k = imza(h.id, donem);
        } else if (sayfaAdi === 'Odemeler') {
          tablo = 'odemeler'; s = { hesap_id: h.id, tarih: tarihOku(o.tarih), tutar: gerekli(sayiOku(o.tutar), 'tutar'), kaynak: metin(o.kaynak), aciklama: metin(o.aciklama) };
          if (!(s.tutar > 0)) throw new Error('tutar sıfırdan büyük olmalı');
          k = imza(h.id, s.tarih, s.tutar, s.aciklama || '');
        } else if (sayfaAdi === 'Harcamalar') {
          tablo = 'islemler'; s = { hesap_id: h.id, tarih: tarihOku(o.tarih), alici: gerekli(metin(o.alici), 'alici'), tutar: gerekli(sayiOku(o.tutar), 'tutar'), kategori: metin(o.kategori), aciklama: metin(o.aciklama) };
          k = imza(h.id, s.tarih, s.alici, s.tutar, s.aciklama || '');
        } else {
          const tip = (metin(o.tip) || '').toLocaleLowerCase('tr').replace('ı', 'i').replace('ı', 'i');
          if (!['kullanim', 'yatan', 'faiz'].includes(tip)) throw new Error('tip: kullanim / yatan / faiz');
          tablo = 'kmh_hareketleri'; s = { hesap_id: h.id, tarih: tarihOku(o.tarih), tip, tutar: gerekli(sayiOku(o.tutar), 'tutar'), kkdf: sayiOku(o.kkdf), bsmv: sayiOku(o.bsmv), alici: metin(o.alici), aciklama: metin(o.aciklama) };
          if (s.tutar < 0) throw new Error('tutar eksi olamaz; yönü tip belirler');
          k = imza(h.id, s.tarih, tip, s.tutar, s.alici || '', s.aciklama || '');
        }
        // Yalnızca sistemde zaten olan satır atlanır; dosyadaki aynı iki hareket ikisi de yüklenir
        if (varOlan[tablo].has(k)) atlanan++;
        else { out[tablo].push(s); if (tablo === 'ekstreler') varOlan[tablo].add(k); }
      } catch (e) { hatalar.push(`${sayfaAdi} satır ${no}: ${e.message}`); }
    });
  }
  return { out, hatalar, atlanan };
}

/* ---------- Telefon takvimi (.ics) ---------- */
export function icsMetni(olaylar, gunOnce = [3, 1]) {
  const kacis = s => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const damga = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ad = { kesim: 'Hesap kesimi', son_odeme: 'SON ÖDEME', tahakkuk: 'Ek hesap faiz günü' };
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EkstreTakip//TR', 'CALSCALE:GREGORIAN'];
  for (const o of olaylar) {
    const g = o.tarih.replace(/-/g, '');
    const s = new Date(Date.parse(o.tarih) + 86400000).toISOString().slice(0, 10).replace(/-/g, '');
    const baslik = kacis(`${ad[o.tur]}: ${o.hesap.banka} ${o.hesap.ad}`);
    L.push('BEGIN:VEVENT', `UID:${o.hesap.id}-${o.tur}-${o.donem}@ekstretakip`, `DTSTAMP:${damga}`, `DTSTART;VALUE=DATE:${g}`, `DTEND;VALUE=DATE:${s}`, `SUMMARY:${baslik}`);
    for (const n of gunOnce) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${baslik}`, `TRIGGER:-P${n - 1}DT15H`, 'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}
