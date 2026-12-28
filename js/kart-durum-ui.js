/* Toplu kart ve ek hesap durum tablosu (kesim, son ödeme, ortak/kalan limit, ödenmeyen asgari, açıklama, vizyon)
   ve tarayıcı içi PDF / Excel / yapıştırma aktarımı. Hesaplar js/kart-durum.js'tedir; veri hiçbir yerde innerHTML ile basılmaz. */
import { el, tl, tr } from './dom.js';
import { bankaAnahtar, num } from './engine.js';
import { indir } from './excel.js';
import * as O from './okuma.js';
import {
  durumPdfOku,
  durumTabloCoz,
  durumAktarPlani,
  kartDurumTablosu,
  paraCoz,
  tarihCozEsnek,
} from './kart-durum.js';

const durum = {
  gorunum: 'durum',   // 'durum' | 'liste'
  pasifDahil: false,
  segment: '',
  aktarAcik: false,
  duzen: null,        // { tur, id, alan, deger }
  onizleme: null,     // { dosyaAdi, okunan, plan, varsayilanSegment }
  aktarHata: null,
  aktarBilgi: null,
  yukleniyor: false,
};

const tlBos = v => (v === null || v === undefined ? '—' : tl(v));
const isoGirdi = d => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '');
const iptalMi = v => /iptal|kullanma/i.test(String(v || ''));

const paraMetin = v => (v === null || v === undefined ? '' : Number(v).toFixed(2).replace('.', ','));

async function excel2D(buffer) {
  const wb = new window.ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('Excel dosyasında sayfa bulunamadı.');
  const satirlar = [];
  ws.eachRow({ includeEmpty: false }, row => {
    const dizi = [];
    for (let i = 1; i <= row.cellCount; i++) {
      const v = row.getCell(i).value;
      if (v === null || v === undefined) dizi.push('');
      else if (v instanceof Date) dizi.push(v);
      else if (typeof v === 'object') dizi.push(v.result ?? v.text ?? (Array.isArray(v.richText) ? v.richText.map(x => x.text).join('') : ''));
      else dizi.push(v);
    }
    satirlar.push(dizi);
  });
  return satirlar;
}

async function durumExcelIndir(tablo, bugun) {
  const wb = new window.ExcelJS.Workbook();
  const ws = wb.addWorksheet('Kart ve Ek Hesap Durumu', { views: [{ state: 'frozen', ySplit: 1 }] });
  const basliklar = ['Sıra No', 'Banka', 'Kart / Hesap', 'Tür', 'Kullanım', 'Toplam Limit', 'Kalan Limit', 'Ekstre Kesim', 'Son Ödeme', 'Ödenmeyen Asgari', 'Açıklama', 'Vizyon', 'Güncelleme Tarihi'];
  ws.addRow(basliklar);
  const bas = ws.getRow(1);
  bas.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  bas.eachCell(c => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E5F' } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  const TL = '#,##0.00', TARIH = 'dd.mm.yyyy';
  const tarihHucre = s => (s ? new Date(s + 'T00:00:00Z') : null);
  let rNo = 2;
  for (const b of tablo.bankalar) {
    const bankaBas = rNo;
    for (const bl of b.bloklar) {
      const blokBas = rNo;
      for (const s of bl.satirlar) {
        const h = s.hesap;
        const ad = h.tur === 'kmh' ? h.ad : (h.ad + (h.son4 ? ' •' + h.son4 : ''));
        ws.addRow([
          rNo === bankaBas ? b.sira : null,
          rNo === bankaBas ? b.banka : null,
          ad,
          h.tur === 'kmh' ? 'Ek hesap' : 'Kredi kartı',
          h.segment === 'ticari' ? 'Ticari' : 'Bireysel',
          rNo === blokBas ? bl.toplamLimit : null,
          rNo === blokBas ? bl.kalanLimit : null,
          tarihHucre(s.kesim_tarihi),
          tarihHucre(s.son_odeme_tarihi),
          s.odenmeyen_asgari,
          s.aciklama || '',
          s.vizyon || '',
          tarihHucre(s.guncelleme_tarihi),
        ]);
        rNo++;
      }
      if (bl.satirlar.length > 1) {
        ws.mergeCells(blokBas, 6, rNo - 1, 6);
        ws.mergeCells(blokBas, 7, rNo - 1, 7);
      }
    }
    if (b.satirSayisi > 1) {
      ws.mergeCells(bankaBas, 1, rNo - 1, 1);
      ws.mergeCells(bankaBas, 2, rNo - 1, 2);
    }
  }
  const toplam = ws.addRow([null, 'TOPLAM', null, null, null, tablo.ozet.toplamLimit, tablo.ozet.kalanTanimliMi ? tablo.ozet.kalanLimit : null, null, 'Toplam Asgari:', tablo.ozet.toplamAsgari, null, null, null]);
  toplam.font = { bold: true };
  [6, 7, 10].forEach(i => { ws.getColumn(i).numFmt = TL; });
  [8, 9, 13].forEach(i => { ws.getColumn(i).numFmt = TARIH; });
  [9, 14, 18, 12, 10, 16, 16, 14, 14, 18, 24, 28, 15].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  await indir(`kart-ve-ek-hesap-durumu-${bugun}.xlsx`, await wb.xlsx.writeBuffer(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

function duzenlenebilirHucre(ctx, { anahtar, tur, deger, goster, kaydet, sinif = '', baslik = 'Düzenlemek için tıklayın', rowSpan }) {
  const { calistir } = ctx;
  const acik = durum.duzen && durum.duzen.anahtar === anahtar;
  const tdOz = { class: `${sinif}${acik ? ' duzende' : ' duzenle-hucre'}`, title: acik ? '' : baslik };
  if (rowSpan && rowSpan > 1) tdOz.rowSpan = rowSpan;

  if (!acik) {
    tdOz.tabIndex = 0;
    const ac = () => { durum.duzen = { anahtar, tur, deger }; ctx.ciz(); };
    tdOz.onclick = ac;
    tdOz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ac(); } };
    return el('td', tdOz, goster);
  }

  const girdi = el('input', {
    type: tur === 'tarih' ? 'date' : 'text',
    inputMode: tur === 'para' ? 'decimal' : undefined,
    class: 'izgara-kutu',
    value: tur === 'para' ? paraMetin(deger) : tur === 'tarih' ? isoGirdi(deger) : (deger ?? ''),
  });
  let bitti = false;
  const kapat = () => { if (bitti) return; bitti = true; durum.duzen = null; ctx.ciz(); };
  const onayla = () => {
    if (bitti) return;
    bitti = true;
    const ham = girdi.value.trim();
    durum.duzen = null;
    calistir(async () => {
      await kaydet(ham);
      await ctx.yenile();
    }).catch(() => ctx.ciz());
  };
  girdi.onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); onayla(); }
    else if (e.key === 'Escape') { e.preventDefault(); kapat(); }
  };
  girdi.onblur = () => { setTimeout(onayla, 0); };
  queueMicrotask(() => { girdi.focus(); if (tur !== 'tarih') girdi.select(); });
  return el('td', tdOz, girdi);
}

async function grupDurumKaydet(ctx, grupId, yeniAlan) {
  const mevcut = ctx.veri.ayarlar.find(a => a.anahtar === 'kart_durum_gruplari')?.deger || {};
  const guncel = { ...mevcut, [grupId]: { ...(mevcut[grupId] || {}), ...yeniAlan } };
  await ctx.ayarYaz('kart_durum_gruplari', guncel);
}

async function blokToplamLimitKaydet(ctx, blok, ham) {
  const v = paraCoz(ham);
  if (v === null || v <= 0) throw new Error('Limit sıfırdan büyük bir tutar olmalı (ör. 150000).');
  if (blok.grupId && !ctx.veri.v2Yok) {
    const var_ = (ctx.veri.limit_gecmisi || []).find(x => x.grup_id === blok.grupId && x.baslangic === ctx.bugun);
    if (var_) await ctx.S.guncelle('limit_gecmisi', var_.id, { limit_tutari: v });
    else await ctx.S.ekle('limit_gecmisi', { grup_id: blok.grupId, baslangic: ctx.bugun, limit_tutari: v });
  } else if (blok.hesapId) {
    await ctx.S.guncelle('hesaplar', blok.hesapId, { limit_tutari: v });
  }
}

async function blokKalanLimitKaydet(ctx, blok, ham) {
  const v = ham === '' ? null : paraCoz(ham);
  if (ham !== '' && (v === null || v < 0)) throw new Error('Kalan limit sıfır veya üzeri bir tutar olmalı (ör. 12500,50). Formül de yazılabilir (=150000-40000).');
  if (blok.grupId && !ctx.veri.v2Yok) {
    await grupDurumKaydet(ctx, blok.grupId, { kalan_limit: v, guncelleme: ctx.bugun });
  } else if (blok.hesapId) {
    const h = ctx.veri.hesaplar.find(x => x.id === blok.hesapId);
    const ayarlar = { ...(h?.ayarlar || {}), kalan_limit: v, guncelleme_tarihi: ctx.bugun };
    await ctx.S.guncelle('hesaplar', blok.hesapId, { ayarlar });
  }
}

async function satirAyarKaydet(ctx, h, alan, ham, tur) {
  const yeni = { ...(h.ayarlar || {}) };
  let ust = {};
  if (tur === 'para') {
    const v = ham === '' ? null : paraCoz(ham);
    if (ham !== '' && (v === null || v < 0)) throw new Error('Tutar sıfır veya üzeri olmalı (ör. 10500,25).');
    yeni[alan] = v;
    yeni.guncelleme_tarihi = ctx.bugun;
  } else if (tur === 'tarih') {
    const t = ham === '' ? null : tarihCozEsnek(ham);
    if (ham !== '' && !t) throw new Error('Geçerli bir tarih seçin.');
    yeni[alan] = t;
    if (alan !== 'guncelleme_tarihi') yeni.guncelleme_tarihi = ctx.bugun;
    if (h.tur === 'kart' && alan === 'durum_kesim' && t && !h.kesim_gunu) ust.kesim_gunu = Number(t.slice(8, 10));
    if (h.tur === 'kart' && alan === 'durum_son_odeme' && t && !h.son_odeme_farki && yeni.durum_kesim) {
      const f = Math.round((Date.parse(t + 'T00:00:00Z') - Date.parse(yeni.durum_kesim + 'T00:00:00Z')) / 86400000);
      if (f >= 1 && f <= 40) ust.son_odeme_farki = f;
    }
  } else {
    yeni[alan] = ham || null;
    yeni.guncelleme_tarihi = ctx.bugun;
  }
  await ctx.S.guncelle('hesaplar', h.id, { ...ust, ayarlar: yeni });
}

async function aktarimiUygula(ctx) {
  const on = durum.onizleme;
  if (!on || durum.yukleniyor) return;
  const secilenler = on.plan.kalemler.filter(k => k.secili);
  if (!secilenler.length) throw new Error('Kaydedilecek satır seçilmedi.');
  durum.yukleniyor = true;
  ctx.ciz();
  try {
    const { S, veri, bugun } = ctx;
    const grupHarita = new Map();
    for (const g of veri.limit_gruplari || []) grupHarita.set(bankaAnahtar(g.banka), g.id);

    const yeniGrup = [];
    const yeniLimitGecmisi = [];
    const grupDurum = { ...(veri.ayarlar.find(a => a.anahtar === 'kart_durum_gruplari')?.deger || {}) };
    const bankaSira = [...new Set(secilenler.map(k => k.banka))];

    // 1) Ortak limit gruplarını oluştur (gerekliyse ve v2 tablosu varsa)
    if (!veri.v2Yok) {
      const ortakBankalar = new Map();
      for (const k of secilenler) {
        if (!k.ortak || k.tur !== 'kart') continue;
        const bk = bankaAnahtar(k.banka);
        if (!ortakBankalar.has(bk)) ortakBankalar.set(bk, k);
      }
      for (const [bk, ornek] of ortakBankalar) {
        let gid = ornek.grupId || grupHarita.get(bk) || null;
        if (!gid) {
          const [g] = await S.ekle('limit_gruplari', { banka: ornek.banka, ad: `${ornek.banka} ortak limit` });
          gid = g.id;
          yeniGrup.push(g);
        }
        grupHarita.set(bk, gid);
        if (ornek.toplam_limit && ornek.toplam_limit > 0) {
          const tarih = ornek.guncelleme_tarihi || bugun;
          const var_ = (veri.limit_gecmisi || []).find(x => x.grup_id === gid && x.baslangic === tarih);
          if (var_) await S.guncelle('limit_gecmisi', var_.id, { limit_tutari: ornek.toplam_limit });
          else {
            const [lg] = await S.ekle('limit_gecmisi', { grup_id: gid, baslangic: tarih, limit_tutari: ornek.toplam_limit });
            yeniLimitGecmisi.push(lg);
          }
        }
        if (ornek.kalan_limit !== null && ornek.kalan_limit !== undefined) {
          grupDurum[gid] = { kalan_limit: ornek.kalan_limit, guncelleme: ornek.guncelleme_tarihi || bugun };
        }
      }
    }

    // 2) Hesapları ekle / güncelle
    let eklenen = 0, guncellenen = 0, kmhHareket = 0;
    for (const k of secilenler) {
      const bk = bankaAnahtar(k.banka);
      const gid = (!veri.v2Yok && k.ortak && k.tur === 'kart') ? (grupHarita.get(bk) || null) : null;
      const mevcut = k.mevcutId ? veri.hesaplar.find(h => h.id === k.mevcutId) : null;
      const eskiAyar = mevcut?.ayarlar || {};
      const ayarlar = {
        ...eskiAyar,
        durum_kesim: k.kesim_tarihi ?? eskiAyar.durum_kesim ?? null,
        durum_son_odeme: k.son_odeme_tarihi ?? eskiAyar.durum_son_odeme ?? null,
        durum_asgari: k.asgari !== null && k.asgari !== undefined ? k.asgari : (eskiAyar.durum_asgari ?? null),
        durum_notu: k.aciklama ?? eskiAyar.durum_notu ?? null,
        vizyon: k.vizyon ?? eskiAyar.vizyon ?? null,
        guncelleme_tarihi: k.guncelleme_tarihi || bugun,
        ...(!gid ? { kalan_limit: k.kalan_limit !== null && k.kalan_limit !== undefined ? k.kalan_limit : (eskiAyar.kalan_limit ?? null) } : {}),
      };
      const baslangic = mevcut?.baslangic_donem || (k.kesim_tarihi ? k.kesim_tarihi.slice(0, 7) : bugun.slice(0, 7));
      const payload = {
        banka: k.banka,
        banka_turu: k.banka_turu || 'ozel',
        tur: k.tur,
        segment: k.segment || 'bireysel',
        ad: k.ad,
        son4: k.son4 || null,
        grup_id: veri.v2Yok ? undefined : gid,
        limit_tutari: gid ? null : (k.toplam_limit ?? mevcut?.limit_tutari ?? null),
        kesim_gunu: k.tur === 'kart' ? (k.kesim_gunu ?? mevcut?.kesim_gunu ?? null) : null,
        son_odeme_farki: k.son_odeme_farki ?? mevcut?.son_odeme_farki ?? 10,
        baslangic_donem: baslangic,
        aktif: mevcut ? mevcut.aktif !== false : true,
        ayarlar,
      };
      let hesapId;
      if (mevcut) {
        await S.guncelle('hesaplar', mevcut.id, payload);
        hesapId = mevcut.id;
        guncellenen++;
      } else {
        const [y] = await S.ekle('hesaplar', payload);
        hesapId = y.id;
        eklenen++;
      }
      if (k.tur === 'kmh' && k.kmhAcilisSecili && k.kmhAcilisTutar > 0) {
        await S.ekle('kmh_hareketleri', {
          hesap_id: hesapId,
          tarih: k.kmhAcilisTarih || bugun,
          tip: 'kullanim',
          tutar: k.kmhAcilisTutar,
          alici: 'Açılış borcu',
          aciklama: 'Toplu durum tablosundan aktarıldı',
        });
        kmhHareket++;
      }
    }

    // 3) Ortak kalan limit ve banka sırasını kaydet
    if (!veri.v2Yok && Object.keys(grupDurum).length) await ctx.ayarYaz('kart_durum_gruplari', grupDurum);
    if (bankaSira.length) {
      const mevcutSira = veri.ayarlar.find(a => a.anahtar === 'kart_durum_sirasi')?.deger || [];
      const birlesik = [...mevcutSira];
      for (const b of bankaSira) if (!birlesik.some(x => bankaAnahtar(x) === bankaAnahtar(b))) birlesik.push(b);
      await ctx.ayarYaz('kart_durum_sirasi', birlesik);
    }

    durum.onizleme = null;
    durum.aktarAcik = false;
    durum.aktarBilgi = `Aktarım tamamlandı: ${eklenen} yeni kayıt, ${guncellenen} güncellenen kayıt${yeniGrup.length ? `, ${yeniGrup.length} yeni ortak limit grubu` : ''}${kmhHareket ? `, ${kmhHareket} ek hesap açılış hareketi` : ''}.`;
    await ctx.yenile();
  } finally {
    durum.yukleniyor = false;
  }
}

function aktarPaneli(ctx) {
  const { veri, bugun, btn, kutu, uyari, rozet, calistir } = ctx;
  const yukleOkunan = (dosyaAdi, okunan) => {
    const varsayilanSegment = durum.onizleme?.varsayilanSegment || 'bireysel';
    const plan = durumAktarPlani(okunan, veri, { varsayilanSegment, bugun });
    durum.onizleme = { dosyaAdi, okunan, plan, varsayilanSegment };
    durum.aktarHata = null;
    durum.aktarBilgi = null;
    ctx.ciz();
  };

  const dosyaGir = el('input', {
    type: 'file',
    accept: '.pdf,.xlsx',
    onchange: e => {
      const f = e.target.files?.[0];
      if (!f) return;
      calistir(async () => {
        durum.yukleniyor = true; durum.aktarHata = null; ctx.ciz();
        try {
          const buf = await f.arrayBuffer();
          let okunan;
          if (/\.xlsx$/i.test(f.name)) okunan = durumTabloCoz(await excel2D(buf));
          else {
            const sayfalar = await O.pdfParcalari(buf);
            okunan = durumPdfOku(sayfalar);
            if (!okunan.satirlar.length) {
              const r = await O.dosyadanMetin(buf, f.name);
              const satir2D = r.metin.split(/\r?\n/).map(s => s.split(/\t| {2,}/));
              okunan = durumTabloCoz(satir2D);
            }
          }
          if (!okunan.satirlar.length) throw new Error('Tablodan kart veya ek hesap satırı okunamadı. Dosyanın "Toplam Limit / Kalan Limit / Ekstre Kesim" başlıklarını içerdiğinden emin olun.');
          yukleOkunan(f.name, okunan);
        } catch (err) {
          durum.aktarHata = err.message;
        } finally {
          durum.yukleniyor = false;
          e.target.value = '';
          ctx.ciz();
        }
      });
    },
  });

  const yapistirAlan = el('textarea', { rows: 5, placeholder: 'Excel veya Google E-Tablolar\'dan başlık satırıyla birlikte kopyalayıp buraya yapıştırın (sekmeyle ayrılmış).' });
  const yapistirBtn = btn('Metinden oku', () => {
    const metin = yapistirAlan.value.trim();
    if (!metin) throw new Error('Önce tablo satırlarını yapıştırın.');
    const okunan = durumTabloCoz(metin.split(/\r?\n/).map(s => s.split(/\t/)));
    if (!okunan.satirlar.length) throw new Error('Yapıştırılan metinde başlık veya kart satırı bulunamadı.');
    yukleOkunan('Yapıştırılan tablo', okunan);
  });

  const on = durum.onizleme;
  let onizlemeBolum = null;
  if (on) {
    const p = on.plan, ok = on.okunan;
    const tumSegment = el('select', {
      onchange: e => {
        on.varsayilanSegment = e.target.value;
        for (const k of p.kalemler) if (k.islem === 'ekle') k.segment = on.varsayilanSegment;
        ctx.ciz();
      },
    }, [['bireysel', 'Bireysel'], ['ticari', 'Ticari']].map(([v, y]) => el('option', { value: v, selected: v === on.varsayilanSegment }, y)));

    const tumSec = el('input', {
      type: 'checkbox',
      checked: p.kalemler.every(k => k.secili),
      onchange: e => { for (const k of p.kalemler) k.secili = e.target.checked; ctx.ciz(); },
    });

    const kmhAcilisSatir = p.kalemler.filter(k => k.tur === 'kmh' && k.kmhAcilisTutar > 0);
    onizlemeBolum = el('div', {},
      el('div', { class: 'satir' },
        el('b', {}, `Önizleme: ${on.dosyaAdi}`),
        rozet(`${p.bankaSayisi} banka`),
        rozet(`${p.kartSayisi} kredi kartı`),
        p.kmhSayisi ? rozet(`${p.kmhSayisi} ek hesap`, 's_') : null,
        rozet(`${p.yeniSayisi} yeni`, 'y'),
        p.guncellenenSayisi ? rozet(`${p.guncellenenSayisi} güncelleme`) : null,
        p.grupSayisi ? rozet(`${p.grupSayisi} ortak limit grubu`) : null),
      ok.belgeToplamAsgari != null
        ? uyari(ok.tutuyor ? 'y' : 's_', ok.tutuyor
          ? `Toplam Asgari doğrulandı: ${tl(ok.hesaplananToplamAsgari)} ₺ (belgedeki toplamla kuruşu kuruşuna eşleşiyor).`
          : `Toplam Asgari uyuşmuyor: okunan satırlar toplamı ${tl(ok.hesaplananToplamAsgari)} ₺, belgede ${tl(ok.belgeToplamAsgari)} ₺. Satırları kontrol edin.`)
        : uyari('', `Okunan satırların asgari toplamı: ${tl(ok.hesaplananToplamAsgari)} ₺.`),
      ...p.uyarilar.map(u => uyari('s_', u)),
      el('div', { class: 'satir' }, el('label', {}, 'Yeni satırlar için varsayılan kullanım', tumSegment)),
      el('div', { class: 'tablo' }, el('table', { class: 'durum-tablo' },
        el('thead', {}, el('tr', {}, [
          el('th', {}, tumSec),
          el('th', {}, 'İşlem'),
          el('th', {}, 'Banka'),
          el('th', {}, 'Kart / Hesap'),
          el('th', {}, 'Tür'),
          el('th', {}, 'Kullanım'),
          el('th', { class: 's' }, 'Toplam Limit'),
          el('th', { class: 's' }, 'Kalan Limit'),
          el('th', {}, 'Kesim'),
          el('th', {}, 'Son Ödeme'),
          el('th', { class: 's' }, 'Ödenmeyen Asgari'),
          el('th', {}, 'Açıklama'),
          el('th', {}, 'Vizyon'),
          el('th', {}, 'Güncelleme'),
        ])),
        el('tbody', {}, p.kalemler.map(k => el('tr', {},
          el('td', {}, el('input', { type: 'checkbox', checked: k.secili, onchange: e => { k.secili = e.target.checked; } })),
          el('td', {}, rozet(k.islem === 'ekle' ? 'Yeni' : 'Güncelle', k.islem === 'ekle' ? 'y' : '')),
          el('td', {}, k.banka),
          el('td', {}, el('input', { type: 'text', class: 'durum-kisa', value: k.ad, onchange: e => { k.ad = e.target.value.trim() || k.ad; } }), k.son4 ? el('span', { class: 'soluk' }, ` •${k.son4}`) : null),
          el('td', {}, k.tur === 'kmh' ? rozet('Ek hesap', 's_') : (k.ortak ? rozet('Kart (ortak)') : rozet('Kart'))),
          el('td', {}, el('select', { class: 'durum-kisa', onchange: e => { k.segment = e.target.value; } },
            [['bireysel', 'Bireysel'], ['ticari', 'Ticari']].map(([v, y]) => el('option', { value: v, selected: v === k.segment }, y)))),
          el('td', { class: 's' }, tlBos(k.toplam_limit)),
          el('td', { class: 's' }, tlBos(k.kalan_limit)),
          el('td', {}, tr(k.kesim_tarihi) || '—'),
          el('td', {}, tr(k.son_odeme_tarihi) || '—'),
          el('td', { class: 's' }, tlBos(k.asgari)),
          el('td', { class: 'durum-metin' }, k.aciklama || ''),
          el('td', { class: 'durum-metin' + (iptalMi(k.vizyon) ? ' vizyon-iptal' : '') }, k.vizyon || ''),
          el('td', {}, tr(k.guncelleme_tarihi) || '—')))),
        el('tfoot', {}, el('tr', {},
          el('td', { colSpan: 10, class: 's' }, 'Toplam Asgari:'),
          el('td', { class: 's' }, tl(ok.hesaplananToplamAsgari) + ' ₺'),
          el('td', { colSpan: 3 }, ''))))),
      kmhAcilisSatir.map(k => el('div', { class: 'uyari s_' },
        el('label', { class: 'onay' },
          el('input', { type: 'checkbox', checked: k.kmhAcilisSecili, onchange: e => { k.kmhAcilisSecili = e.target.checked; ctx.ciz(); } }),
          `${k.banka} · ${k.ad}: kullanılan ${tl(k.kmhAcilisTutar)} ₺ için açılış kullanım hareketi de oluştur (faiz tahmini için)`),
        k.kmhAcilisSecili ? el('div', { class: 'satir' }, el('label', {}, 'Açılış tarihi', el('input', { type: 'date', value: k.kmhAcilisTarih, onchange: e => { k.kmhAcilisTarih = e.target.value; } }))) : null)),
      el('div', { class: 'satir' },
        btn(durum.yukleniyor ? 'Kaydediliyor…' : 'Onayla ve kaydet', () => aktarimiUygula(ctx), 'ana'),
        btn('Önizlemeyi temizle', () => { durum.onizleme = null; ctx.ciz(); })));
  }

  return kutu(
    el('div', { class: 'satir' }, el('b', {}, 'PDF, Excel veya kopyala-yapıştır ile toplu aktar'), btn('Kapat', () => { durum.aktarAcik = false; durum.onizleme = null; durum.aktarHata = null; ctx.ciz(); }, 'kucuk')),
    el('p', { class: 'soluk' }, 'Okuma bu tarayıcıda yapılır; dosya dışarı gönderilmez. Aynı bankanın birden çok kartı tek limiti paylaşıyorsa ortak limit grubu kurulur, ek hesap ayrı satır olarak tutulur. Tekrar yüklemede aynı kartlar yeniden oluşturulmaz, güncellenir.'),
    el('label', {}, 'Durum listesi dosyası (.pdf veya .xlsx)', dosyaGir),
    el('details', {}, el('summary', {}, "Excel / Google E-Tablolar'dan kopyala-yapıştır (Ctrl+V)"), yapistirAlan, el('div', { class: 'satir' }, yapistirBtn)),
    durum.yukleniyor && !on ? uyari('', 'Dosya okunuyor…') : null,
    durum.aktarHata ? uyari('k', durum.aktarHata) : null,
    onizlemeBolum);
}

export function sayfa(ctx, sekme = null) {
  const { veri, rapor, bugun, btn, kutu, uyari, rozet, tablo, git, calistir } = ctx;
  if (sekme === 'aktar') { durum.gorunum = 'durum'; durum.aktarAcik = true; }
  const bilgi = durum.aktarBilgi; durum.aktarBilgi = null;

  const sekmeCubugu = el('div', { class: 'satir yazdirma-yok' },
    btn('Toplu durum (kesim ve kalan)', () => { durum.gorunum = 'durum'; durum.duzen = null; ctx.ciz(); }, durum.gorunum === 'durum' ? 'secili' : null),
    btn('Şablon listesi', () => { durum.gorunum = 'liste'; durum.duzen = null; ctx.ciz(); }, durum.gorunum === 'liste' ? 'secili' : null),
    btn('+ Yeni kart / ek hesap', () => git('hesapForm'), 'ana'),
    veri.v2Yok ? null : btn('Ortak limit grupları', () => git('limitler')),
    btn("PDF / Excel'den toplu aktar", () => { durum.gorunum = 'durum'; durum.aktarAcik = !durum.aktarAcik; ctx.ciz(); }));

  if (durum.gorunum === 'liste') {
    const l = [...veri.hesaplar].sort((a, b) => ctx.hesapAdi(a).localeCompare(ctx.hesapAdi(b), 'tr'));
    return [
      el('h1', {}, 'Kartlar ve ek hesaplar'),
      bilgi ? uyari('y', bilgi) : null,
      sekmeCubugu,
      durum.aktarAcik ? aktarPaneli(ctx) : null,
      tablo(['Banka', 'Ad', 'Tür', 'Kullanım', 'Limit', 'Kesim günü', 'Durum'],
        l.map(h => [h.banka, h.ad + (h.son4 ? ' •' + h.son4 : ''), h.tur === 'kart' ? 'Kredi kartı' : 'Ek hesap', h.segment === 'ticari' ? 'Ticari' : 'Bireysel', ctx.limitYaz(h), h.tur === 'kart' ? h.kesim_gunu : '—', h.aktif === false ? 'Pasif' : 'Aktif']),
        { sayisal: [4], tikla: j => git('hesap', l[j].id), bos: 'Henüz kayıt yok.' }),
    ];
  }

  const dt = kartDurumTablosu(veri, rapor, bugun, { pasifDahil: durum.pasifDahil, segment: durum.segment });
  const o = dt.ozet;
  const olcu = (baslik, deger, alt) => kutu(el('div', { class: 'soluk' }, baslik), el('div', { class: 'sayi' }, deger), alt ? el('div', { class: 'soluk' }, alt) : null);

  const satirlar = [];
  for (const b of dt.bankalar) {
    let bankaIlk = true;
    for (const bl of b.bloklar) {
      let blokIlk = true;
      for (const s of bl.satirlar) {
        const h = s.hesap;
        const hTip = h.tur === 'kmh' ? rozet('Ek hesap', 's_') : null;
        const segDugme = el('button', {
          type: 'button',
          class: 'kucuk yazdirma-yok durum-seg',
          title: 'Bireysel / ticari değiştir',
          onclick: ev => {
            ev.stopPropagation();
            calistir(async () => {
              await ctx.S.guncelle('hesaplar', h.id, { segment: h.segment === 'ticari' ? 'bireysel' : 'ticari' });
              await ctx.yenile();
            });
          },
        }, h.segment === 'ticari' ? 'Ticari' : 'Bireysel');
        const trSinif = [bankaIlk ? 'banka-bas' : '', h.tur === 'kmh' ? 'kmh-satir' : ''].filter(Boolean).join(' ');
        const blokAnahtar = bl.grupId ? `g:${bl.grupId}` : `h:${bl.hesapId}`;

        satirlar.push(el('tr', { class: trSinif || undefined },
          bankaIlk ? el('td', { rowSpan: b.satirSayisi, class: 's banka-hucre' }, String(b.sira)) : null,
          bankaIlk ? el('td', { rowSpan: b.satirSayisi, class: 'banka-hucre' }, el('b', {}, b.banka)) : null,
          el('td', { class: 'kart-hucre' },
            el('div', { class: 'kart-ad-satir' },
              el('button', { type: 'button', class: 'durum-bag', onclick: () => git('hesap', h.id) }, h.ad + (h.son4 ? ' •' + h.son4 : '')),
              hTip,
              h.aktif === false ? rozet('Pasif') : null,
              segDugme)),
          blokIlk ? duzenlenebilirHucre(ctx, {
            anahtar: `${blokAnahtar}:top`,
            tur: 'para',
            deger: bl.toplamLimit,
            goster: el('span', {}, tlBos(bl.toplamLimit), bl.ortak ? el('div', { class: 'soluk kucuk-yazi' }, 'ortak') : null),
            sinif: 's limit-hucre',
            rowSpan: bl.satirlar.length,
            baslik: bl.ortak ? 'Ortak limiti değiştir (bugün tarihli satır ekler)' : 'Limiti değiştir',
            kaydet: ham => blokToplamLimitKaydet(ctx, bl, ham),
          }) : null,
          blokIlk ? duzenlenebilirHucre(ctx, {
            anahtar: `${blokAnahtar}:kal`,
            tur: 'para',
            deger: bl.kalanLimit,
            goster: el('span', {}, tlBos(bl.kalanLimit), bl.kalanHesaplanan ? el('div', { class: 'soluk kucuk-yazi' }, 'hesaplanan') : null),
            sinif: 's limit-hucre',
            rowSpan: bl.satirlar.length,
            baslik: 'Kalan limiti güncelle (=formül yazılabilir)',
            kaydet: ham => blokKalanLimitKaydet(ctx, bl, ham),
          }) : null,
          duzenlenebilirHucre(ctx, {
            anahtar: `s:${h.id}:kesim`,
            tur: 'tarih',
            deger: s.kesim_tarihi,
            goster: s.kesim_tarihi ? tr(s.kesim_tarihi) : '—',
            kaydet: ham => satirAyarKaydet(ctx, h, 'durum_kesim', ham, 'tarih'),
          }),
          duzenlenebilirHucre(ctx, {
            anahtar: `s:${h.id}:son`,
            tur: 'tarih',
            deger: s.son_odeme_tarihi,
            goster: s.son_odeme_tarihi ? tr(s.son_odeme_tarihi) : '—',
            kaydet: ham => satirAyarKaydet(ctx, h, 'durum_son_odeme', ham, 'tarih'),
          }),
          duzenlenebilirHucre(ctx, {
            anahtar: `s:${h.id}:asg`,
            tur: 'para',
            deger: s.odenmeyen_asgari,
            goster: s.odenmeyen_asgari > 0 ? el('b', {}, tl(s.odenmeyen_asgari) + ' ₺') : el('span', { class: 'soluk' }, '—'),
            sinif: 's',
            baslik: s.kaynak === 'ekstre' ? 'Ekstreden hesaplanan asgariyi elle geçersiz kılmak için tıklayın' : 'Ödenmeyen asgari / tahmini tutarı düzenle',
            kaydet: ham => satirAyarKaydet(ctx, h, 'durum_asgari', ham, 'para'),
          }),
          duzenlenebilirHucre(ctx, {
            anahtar: `s:${h.id}:ac`,
            tur: 'metin',
            deger: s.aciklama || '',
            goster: s.aciklama || el('span', { class: 'soluk' }, ''),
            sinif: 'durum-metin',
            kaydet: ham => satirAyarKaydet(ctx, h, 'durum_notu', ham, 'metin'),
          }),
          duzenlenebilirHucre(ctx, {
            anahtar: `s:${h.id}:viz`,
            tur: 'metin',
            deger: s.vizyon || '',
            goster: s.vizyon ? el('span', { class: iptalMi(s.vizyon) ? 'vizyon-iptal' : '' }, s.vizyon) : el('span', { class: 'soluk' }, ''),
            sinif: 'durum-metin',
            kaydet: ham => satirAyarKaydet(ctx, h, 'vizyon', ham, 'metin'),
          }),
          duzenlenebilirHucre(ctx, {
            anahtar: `s:${h.id}:gun`,
            tur: 'tarih',
            deger: s.guncelleme_tarihi,
            goster: s.guncelleme_tarihi ? tr(s.guncelleme_tarihi) : '—',
            kaydet: ham => satirAyarKaydet(ctx, h, 'guncelleme_tarihi', ham, 'tarih'),
          }),
          el('td', { class: 'yazdirma-yok durum-islem' },
            btn(h.tur === 'kart' ? 'Dönem' : 'Hareket', () => h.tur === 'kart' ? git('donem', h.id, s.donem) : git('hesap', h.id), 'kucuk'),
            btn('Şablon', () => git('hesapForm', h.id), 'kucuk'))));
        bankaIlk = false;
        blokIlk = false;
      }
    }
  }

  return [
    el('h1', {}, 'Kartlar ve ek hesaplar'),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, `Kredi Kartları ve Ek Hesap Durum Listesi · ${tr(bugun)}`)),
    bilgi ? uyari('y', bilgi) : null,
    sekmeCubugu,
    durum.aktarAcik ? aktarPaneli(ctx) : null,
    el('div', { class: 'satir filtre yazdirma-yok' },
      el('select', { onchange: e => { durum.segment = e.target.value; ctx.ciz(); } },
        [['', 'Tümü (bireysel + ticari)'], ['bireysel', 'Yalnız bireysel'], ['ticari', 'Yalnız ticari']].map(([v, y]) => el('option', { value: v, selected: v === durum.segment }, y))),
      el('label', { class: 'onay' },
        el('input', { type: 'checkbox', checked: durum.pasifDahil, onchange: e => { durum.pasifDahil = e.target.checked; ctx.ciz(); } }),
        'Pasifleri göster'),
      dt.bankalar.length ? btn('Excel indir', () => durumExcelIndir(dt, bugun)) : null,
      dt.bankalar.length ? btn('Yazdır / PDF', () => window.print()) : null),
    el('div', { class: 'izgara durum-ozet' },
      olcu('Toplam limit', `${tl(o.toplamLimit)} ₺`, `Kart: ${tl(o.toplamKartLimit)} ₺ · Ek hesap: ${tl(o.toplamKmhLimit)} ₺`),
      olcu('Kalan limit', o.kalanTanimliMi ? `${tl(o.kalanLimit)} ₺` : '—', `${o.bankaSayisi} banka · ${o.kartSayisi} kart · ${o.kmhSayisi} ek hesap`),
      olcu('Kullanılan limit', o.kalanTanimliMi ? `${tl(o.kullanilanLimit)} ₺` : '—', 'Kalan limiti girilen bloklardan'),
      olcu('Toplam ödenmeyen asgari', `${tl(o.toplamAsgari)} ₺`, 'Kart asgarisi + ek hesap tahmini')),
    dt.bankalar.length
      ? el('div', { class: 'tablo durum-sarma' },
        el('table', { class: 'durum-tablo' },
          el('thead', {}, el('tr', {},
            ['Sıra No', 'Banka', 'Kart / Hesap', ['Toplam Limit', 's'], ['Kalan Limit', 's'], 'Ekstre Kesim', 'Son Ödeme', ['Ödenmeyen Asgari', 's'], 'Açıklama', 'Vizyon', 'Güncelleme Tarihi', ['', 'yazdirma-yok']].map(x => Array.isArray(x) ? el('th', { class: x[1] }, x[0]) : el('th', {}, x)))),
          el('tbody', {}, satirlar),
          el('tfoot', {}, el('tr', {},
            el('td', { colSpan: 3, class: 's' }, 'TOPLAM'),
            el('td', { class: 's' }, tl(o.toplamLimit) + ' ₺'),
            el('td', { class: 's' }, o.kalanTanimliMi ? tl(o.kalanLimit) + ' ₺' : '—'),
            el('td', { colSpan: 2, class: 's' }, 'Toplam Asgari:'),
            el('td', { class: 's durum-toplam-asgari' }, tl(o.toplamAsgari) + ' ₺'),
            el('td', { colSpan: 4 }, '')))))
      : kutu(el('p', { class: 'soluk' }, 'Henüz kart veya ek hesap yok. "+ Yeni kart / ek hesap" ile ekleyin ya da "PDF / Excel\'den toplu aktar" ile durum listenizi yükleyin.')),
    el('p', { class: 'soluk yazdirma-yok' }, 'İpucu: Tablodaki limit, tarih, asgari, açıklama ve vizyon hücrelerine tıklayıp doğrudan düzenleyebilirsiniz. Ortak limitli kartlarda limit tek kez toplanır; ek hesap ayrı satırda izlenir.'),
  ].flat().filter(Boolean);
}
