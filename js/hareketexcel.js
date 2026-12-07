// Para hareketleri için Excel şablonu: üretme ve okuma (satır satır doğrulama)
import * as E from './engine.js';
import { sayiOku, tarihOku, indir } from './excel.js';

export const KOLONLAR = ['Kayıt no', 'Tarih', 'Saat', 'Tutar', 'Kim ödedi', 'Nasıl', 'Kime', 'Ne için', 'Kart (kart borcuna ise)', 'Satıcı / gönderen / alıcı', 'Şantiye', 'Açıklama', 'WhatsApp metni', 'Dekont dosya adı', 'Banka referans no'];
export const kartAdi = h => `${h.banka} · ${h.ad}${h.son4 ? ' •' + h.son4 : ''}`;
const kucuk = s => String(s ?? '').trim().toLocaleLowerCase('tr');
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function sablonUret(hesaplar) {
  const wb = new window.ExcelJS.Workbook();
  const ws = wb.addWorksheet('Hareketler', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.addRow(KOLONLAR);
  KOLONLAR.forEach((k, i) => { ws.getColumn(i + 1).width = Math.max(14, k.length + 4); });
  ws.getColumn(13).width = 40; ws.getColumn(12).width = 30;
  ws.getColumn(2).numFmt = 'dd.mm.yyyy'; ws.getColumn(3).numFmt = 'hh:mm'; ws.getColumn(4).numFmt = '#,##0.00';
  const bas = ws.getRow(1); bas.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  bas.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E5F' } }; c.alignment = { wrapText: true, vertical: 'middle' }; });
  const L = wb.addWorksheet('Listeler');
  const sutunlar = [['Kim ödedi', Object.values(E.KIM)], ['Nasıl', Object.values(E.NASIL)], ['Kime', Object.values(E.KIME)], ['Ne için', Object.values(E.NE_ICIN)], ['Kart', hesaplar.filter(h => h.tur === 'kart').map(kartAdi)]];
  sutunlar.forEach(([b, l], i) => { L.getRow(1).getCell(i + 1).value = b; l.forEach((v, j) => (L.getRow(j + 2).getCell(i + 1).value = v)); L.getColumn(i + 1).width = 34; });
  L.getRow(1).font = { bold: true };
  const harf = ['A', 'B', 'C', 'D', 'E'];
  [[5, 0], [6, 1], [7, 2], [8, 3], [9, 4]].forEach(([kol, i]) => {
    const n = Math.max(1, sutunlar[i][1].length) + 1;
    ws.dataValidations.add(`${ws.getColumn(kol).letter}2:${ws.getColumn(kol).letter}2000`, { type: 'list', allowBlank: true, formulae: [`Listeler!$${harf[i]}$2:$${harf[i]}$${n}`], showErrorMessage: true, errorTitle: 'Listeden seçin', error: 'Lütfen listedeki değerlerden birini seçin.' });
  });
  const A = wb.addWorksheet('Açıklama'); A.getColumn(1).width = 28; A.getColumn(2).width = 110;
  [['Nasıl kullanılır', 'Hareketler sayfasına her para hareketi için bir satır yazın. Örnek satırı silmeyin; örnek bu sayfadadır, Hareketler sayfası boştur.'],
   ['Zorunlu sütunlar', 'Tarih, Tutar, Kim ödedi, Nasıl, Kime, Ne için. "Kart borcuna" seçtiyseniz Kart sütunu da zorunludur.'],
   ['Kayıt no', 'İsteğe bağlı. Aynı kayıt no ikinci kez içe alınmaz; dosyayı tekrar yüklemek güvenlidir.'],
   ['Tarih', 'GG.AA.YYYY'], ['Saat', 'SS:DD (boş bırakılabilir)'], ['Tutar', 'Pozitif sayı. Virgül kullanabilirsiniz: 1.250,50'],
   ['Dekont dosya adı', 'Dekontu ayrıca yükleyeceksiniz; dosyanın adını aynen yazın (örn. dekont-12.pdf). Sistem adı eşleştirir.'],
   ['Banka referans no', 'Dekonttaki referans veya işlem numarası. Nakitte boş bırakın.'],
   ['Kişisel veri', 'Başkalarının ad ve IBAN bilgisini yalnızca gerekiyorsa yazın; IBAN yerine son 4 hane yeterlidir.'],
   [],
   ['ÖRNEK (kopyalayıp Hareketler sayfasına yazın)', 'W-0001 | 03.11.2026 | 14:05 | 20.000,00 | Şirket sahibi | Havale | Kart borcuna | Kart borcu | (kartınızı listeden seçin) | Ahmet Bey | Esenyurt | Kasım kart ödemesi | 20.000 TL gönderdim | dekont-12.pdf | REF123456'],
   ['ÖRNEK 2 (nakit)', 'W-0002 | 04.11.2026 | | 5.000,00 | Şirket sahibi | Nakit | Size | Harcama karşılığı (size iade) | | | | Elden verdi | 5.000 TL elden verdim | |']].forEach(x => A.addRow(x));
  A.getColumn(1).font = { bold: true };
  await indir('para-hareketleri-sablonu.xlsx', await wb.xlsx.writeBuffer(), XLSX);
}

function hucre(row, i) {
  let v = row.getCell(i).value;
  if (v && typeof v === 'object' && !(v instanceof Date)) v = v.result ?? v.text ?? v.richText?.map(t => t.text).join('') ?? null;
  return v === '' || v === undefined ? null : v;
}
function saatOku(v) {
  if (v === null) return null;
  let s;
  if (v instanceof Date) s = `${String(v.getUTCHours()).padStart(2, '0')}:${String(v.getUTCMinutes()).padStart(2, '0')}`;
  else if (typeof v === 'number' && v >= 0 && v < 1) { const dk = Math.round(v * 1440); s = `${String(Math.floor(dk / 60) % 24).padStart(2, '0')}:${String(dk % 60).padStart(2, '0')}`; }
  else { const m = /^(\d{1,2})[:.](\d{2})(?::\d{2})?$/.exec(String(v).trim()); if (!m) throw new Error(`Saat okunamadı: ${v}`); s = `${m[1].padStart(2, '0')}:${m[2]}`; }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw new Error(`Geçersiz saat: ${s}`);
  return s;
}
const ters = (obj) => new Map([...Object.entries(obj).flatMap(([k, v]) => [[kucuk(v), k], [kucuk(k), k]])]);

/* Önizleme: hiçbir şey kaydetmez. Hata varsa içe aktarma yapılmaz. */
export async function sablonOku(buffer, veri) {
  const wb = new window.ExcelJS.Workbook(); await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet('Hareketler');
  if (!ws) throw new Error('"Hareketler" sayfası bulunamadı. Bu şablonun dosyası mı?');
  const bas = {}; ws.getRow(1).eachCell((c, i) => (bas[String(c.value).trim()] = i));
  const eksik = KOLONLAR.filter(k => !bas[k]);
  if (eksik.length) throw new Error('Şablonda sütun eksik: ' + eksik.join(', '));
  const sozluk = { kim: ters(E.KIM), nasil: ters(E.NASIL), kime: ters(E.KIME), ne_icin: ters(E.NE_ICIN) };
  const kartlar = veri.hesaplar.filter(h => h.tur === 'kart');
  const tamAd = new Map(kartlar.map(h => [kucuk(kartAdi(h)), h]));
  const yalnizAd = new Map(); for (const h of kartlar) yalnizAd.set(kucuk(h.ad), yalnizAd.has(kucuk(h.ad)) ? null : h);   // aynı ad iki kartta varsa belirsiz
  const o = { hazir: [], supheli: [], atlanan: [], hatalar: [], uyarilar: [] };
  const gorulen = new Set(), mevcut = [...(veri.para_hareketleri || [])], kayitNolar = new Set(mevcut.map(x => x.kayit_no).filter(Boolean));
  ws.eachRow((row, no) => {
    if (no === 1) return;
    const g = k => hucre(row, bas[k]);
    if (KOLONLAR.every(k => g(k) === null)) return;
    try {
      const sec = (alan, k) => { const v = g(k); if (v === null) throw new Error(`"${k}" boş`); const c = sozluk[alan].get(kucuk(v)); if (!c) throw new Error(`"${k}" geçersiz: ${v}`); return c; };
      const metin = k => (g(k) === null ? null : String(g(k)).trim());
      const h = { yontem: 'excel', kayit_no: metin('Kayıt no'), tarih: tarihOku(g('Tarih')), saat: saatOku(g('Saat')), tutar: sayiOku(g('Tutar')),
        kim: sec('kim', 'Kim ödedi'), nasil: sec('nasil', 'Nasıl'), kime: sec('kime', 'Kime'), ne_icin: sec('ne_icin', 'Ne için'),
        taraf: metin('Satıcı / gönderen / alıcı'), santiye: metin('Şantiye'), aciklama: metin('Açıklama'), referans_no: metin('Banka referans no'), hesap_id: null };
      const kart = metin('Kart (kart borcuna ise)');
      if (kart) { const k = tamAd.get(kucuk(kart)) || yalnizAd.get(kucuk(kart)); if (!k) throw new Error(`Kart bulunamadı veya belirsiz: ${kart}`); h.hesap_id = k.id; }
      if (h.kime !== 'kart' && h.hesap_id) h.hesap_id = null;   // yalnız kart borcuna ödemede kart anlamlı
      const hatalar = E.hareketDogrula(h); if (hatalar.length) throw new Error(hatalar.join(' '));
      const ek = metin('Dekont dosya adı'), wp = metin('WhatsApp metni');
      if (h.kayit_no) {
        if (gorulen.has(h.kayit_no)) throw new Error(`Kayıt no (${h.kayit_no}) dosyada ikinci kez geçiyor`);
        gorulen.add(h.kayit_no);
        if (kayitNolar.has(h.kayit_no)) { o.atlanan.push({ satir: no, neden: `Kayıt no ${h.kayit_no} sistemde zaten var` }); return; }
      }
      const benzer = E.mukerrerKontrol(h, mevcut.concat(o.hazir.map(x => x.hareket)));
      const s = { satir: no, hareket: h, ekAd: ek, wp };
      if (benzer.length) o.supheli.push({ ...s, neden: benzer.map(b => b.neden).join('; ') }); else o.hazir.push(s);
    } catch (e) { o.hatalar.push(`Hareketler satır ${no}: ${e.message}`); }
  });
  return o;
}
