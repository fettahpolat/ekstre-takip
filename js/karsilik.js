/* Resmi ödemenin karşılığı: bu para hangi belgeye dayanıyor? Personel ve taşeron işçisinde bordro (SGK günü) ve puantaj, firmada e-fatura / e-arşiv ya da resmi fatura.
   Saf; ağ, DOM, saat okuması yok. Hiçbir satırı resmi ya da gayri resmi saymaz, yalnız kullanıcının yazdığını okur. Gayri resmi ödeme burada listelenir ama hiçbir resmi belgeye ya da rapora taşınmaz. */
import { adPuani, ad_ } from './dekont-esle.js';

const kurus = v => Math.round(Number(v || 0) * 100), ayi = t => String(t || '').slice(0, 7);
const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'], ayAd = a => (/^\d{4}-\d{2}$/.test(a || '') ? `${AY[+a.slice(5) - 1]} ${a.slice(0, 4)}` : a || '');
const sayi = n => String(Math.round(n * 100) / 100).replace('.', ',');
const oncekiAy = a => { const [y, m] = a.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
export const GIB = { e_fatura: 'e-Fatura', efatura: 'e-Fatura', e_arsiv: 'e-Arşiv', earsiv: 'e-Arşiv' };
export const KARSILIK = { tam: ['Belgesi var', 'y'], kismi: ['Eksik belge', 's_'], yok: ['Belgesi yok', 'k'], belirsiz: ['Resmi mi seçilmedi', 's_'], gerekmez: ['', ''] };
const odemeMi = h => h.tur === 'odeme' || h.tur === 'pesin';

/* Bordro satırının kişisi: bağlıysa o, değilse aynı addaki kart */
export const bordroKisisi = (b, isciler) => (b.isci_id && isciler.find(i => i.id === b.isci_id)) || isciler.find(i => ad_(i.ad) === ad_(b.ad) && (!b.cari_id || !i.cari_id || i.cari_id === b.cari_id)) || isciler.find(i => ad_(i.ad) === ad_(b.ad)) || null;
export function bordroKarsiligi(b, { isciler = [], puantaj = [] }) {
  const i = bordroKisisi(b, isciler), gun = i ? puantaj.filter(p => p.isci_id === i.id && ayi(p.tarih) === b.ay && p.santiye_id === b.santiye_id).reduce((t, p) => t + Number(p.yevmiye || 0), 0) : 0;
  const sgk = Number(b.sgk_gun) > 0, eksik = [!sgk && 'SGK günü yazılmamış', !gun && 'puantajı yok'].filter(Boolean);
  return { durum: !eksik.length ? 'tam' : sgk || gun ? 'kismi' : 'yok', sgkGun: sgk ? Number(b.sgk_gun) : null, puantajGun: gun || null, isci: i,
    metin: [`${ayAd(b.ay)} bordrosu`, sgk ? `SGK ${b.sgk_gun} gün` : null, gun ? `puantaj ${sayi(gun)} gün` : null, eksik.length ? eksik.join(', ') : null].filter(Boolean).join(' · ') };
}

/* Carinin belgeleri: faturadan gelen satırlar, resmi işaretli iş/mal satırları ve yazılı işe bağlanmış faturalar */
function belgeler(hareketler, faturalar) {
  const f = new Map(faturalar.map(x => [x.id, x])), ad = x => `${GIB[String(x.gib_turu || '').toLowerCase()] || 'Fatura'} ${x.fatura_no || ''}`.trim(), l = [];
  for (const h of hareketler) if (h.tur === 'borc' || h.tur === 'pesin') {
    const x = h.fatura_id && f.get(h.fatura_id);
    if (x) l.push({ tarih: h.tarih, k: kurus(h.tutar), ad: ad(x), pesin: h.tur === 'pesin' ? h.id : null });
    else if (h.fatura_turu === 'resmi') l.push({ tarih: h.tarih, k: kurus(h.tutar), ad: h.belge_no ? `Fatura ${h.belge_no}` : 'Resmi yazılan iş / mal (fatura no yok)', pesin: h.tur === 'pesin' ? h.id : null });
  }
  const cari = hareketler[0]?.cari_id;
  for (const x of faturalar) if (cari && x.cari_id === cari && x.durum === 'islendi' && x.yon === 'gelen' && Number(x.is_karsiligi) > 0) l.push({ tarih: x.tarih, k: kurus(x.is_karsiligi), ad: ad(x) });
  return l.sort((a, b) => String(a.tarih).localeCompare(String(b.tarih)));
}

/* Bir carinin bütün satırlarının karşılığı: Map(satır kimliği → { durum, metin, eksik: karşılığı olmayan kuruş }).
   Firmada resmi ödemeler tarih sırasıyla belgelere dağıtılır (en eski belge önce): toplam fatura ödenenden azsa son ödemeler karşılıksız kalır. */
export function karsiliklar(veri, cari) {
  const { hareketler = [], faturalar = [], bordro = [] } = veri, out = new Map(), l = hareketler.filter(h => h.cari_id === cari.id && h.kaynak !== 'devir');
  const B = new Map(bordro.map(b => ['bordro:' + b.id, b])), koy = (h, durum, metin, eksik = durum === 'yok' || durum === 'kismi' ? kurus(h.tutar) : 0) => out.set(h.id, { durum, metin, eksik }), dagit = [];
  for (const h of l) {
    if (!odemeMi(h)) { const f = h.fatura_id && faturalar.find(x => x.id === h.fatura_id); if (f || h.belge_no) koy(h, 'gerekmez', f ? `${GIB[String(f.gib_turu || '').toLowerCase()] || 'Fatura'} ${f.fatura_no || ''}`.trim() : `Belge ${h.belge_no}`); continue; }
    if (B.has(h.kaynak)) { const k = bordroKarsiligi(B.get(h.kaynak), veri); koy(h, k.durum, k.metin); continue; }
    if (String(h.id).includes(':')) { koy(h, 'gerekmez', 'Kart ekstresi'); continue; }
    if (h.fatura_turu === 'gayri_resmi') koy(h, 'gerekmez', 'Gayri resmi, belgesi aranmaz');
    else if (h.fatura_turu === 'slip') koy(h, 'gerekmez', h.belge_no ? `Fiş ${h.belge_no}` : 'Fiş');
    else if (h.fatura_turu !== 'resmi') koy(h, 'belirsiz', 'Resmi mi, gayri resmi mi yazılmamış');
    else if (cari.tur === 'kurum') koy(h, 'gerekmez', 'Kurum ödemesi: dekont yeterli');
    else if (cari.tur === 'ortak') koy(h, 'gerekmez', 'Ortak hesabı');
    else if (h.tur === 'pesin') koy(h, 'tam', h.belge_no ? `Fatura ${h.belge_no}` : h.fatura_id ? 'Faturalı peşin alım' : 'Resmi peşin alım');
    else if (cari.tur === 'personel') {
      const ay = h.donem || ayi(h.tarih), b = bordro.filter(x => x.cari_id === cari.id && (x.ay === ay || (!h.donem && x.ay === oncekiAy(ay)))).sort((x, y) => y.ay.localeCompare(x.ay))[0];
      if (!b) koy(h, 'yok', `${ayAd(ay)} bordrosu yok`); else { const k = bordroKarsiligi(b, veri); koy(h, k.durum, k.metin); }
    } else dagit.push(h);
  }
  const havuz = belgeler(l, faturalar).filter(b => !b.pesin); let i = 0, kalan = havuz[0]?.k || 0;
  for (const h of dagit.sort((a, b) => String(a.tarih).localeCompare(String(b.tarih)) || String(a.olusturma || '').localeCompare(String(b.olusturma || '')))) {
    let k = kurus(h.tutar); const adlar = [];
    while (k > 0 && i < havuz.length) { const al = Math.min(k, kalan); if (al > 0) { adlar.push(havuz[i].ad); k -= al; kalan -= al; } if (!kalan) kalan = havuz[++i]?.k || 0; }
    const u = [...new Set(adlar)], yaz = u.slice(0, 2).join(', ') + (u.length > 2 ? ` ve ${u.length - 2} belge` : '');
    const eksikYazi = `${(k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
    koy(h, !k ? 'tam' : adlar.length ? 'kismi' : 'yok', !k ? yaz : adlar.length ? `${yaz}; ${eksikYazi} için fatura yok` : 'Faturası yok', k);
  }
  return out;
}

/* Posta kutusundan bilinen ama cariye işlenmemiş faturaları bu firmanın olabilir mi: vergi numarası ya da ad */
export const bekleyenFatura = (cari, faturalar = []) => faturalar.filter(f => f.durum !== 'islendi' && f.durum !== 'yok' && f.yon === 'gelen' && (f.cari_id === cari.id || (cari.vkn && f.karsi_vkn === cari.vkn) || (!f.cari_id && adPuani(f.karsi_unvan, cari.ad) > 0)));

/* Bütün cariler: resmi ödeyip belgesi eksik kalanlar. Tutarlar kuruş. */
export function belgeKontrolu(veri) {
  const grup = new Map(); for (const h of veri.hareketler) { if (!grup.has(h.cari_id)) grup.set(h.cari_id, []); grup.get(h.cari_id).push(h); }
  const l = [];
  for (const c of veri.cariler) {
    const g = grup.get(c.id); if (!g) continue;
    const k = karsiliklar({ ...veri, hareketler: g }, c), t = { cari: c, resmi: 0, belgeli: 0, eksik: 0, belirsiz: 0, adet: 0, belirsizAdet: 0, nedenler: new Map(), fatura: 0 };
    for (const h of g) { const s = k.get(h.id); if (!s || !odemeMi(h)) continue; const x = kurus(h.tutar);
      if (s.durum === 'belirsiz') { t.belirsiz += x; t.belirsizAdet++; continue; } if (s.durum === 'gerekmez') continue;
      t.resmi += x; t.belgeli += x - s.eksik; if (s.durum !== 'tam') { t.eksik += s.eksik; t.adet++; const n = s.durum === 'yok' ? s.metin.replace(/^.*· (?=SGK|puantaj)/, '') : s.metin.includes('puantajı yok') ? 'puantajı yok' : s.metin.includes('SGK günü') ? 'SGK günü yazılmamış' : 'faturası eksik'; t.nedenler.set(n, (t.nedenler.get(n) || 0) + 1); } }
    if (t.eksik || t.belirsiz) { t.fatura = bekleyenFatura(c, veri.faturalar).length; l.push({ ...t, nedenler: [...t.nedenler].map(([ad, n]) => `${ad} (${n})`).join(', ') }); }
  }
  return l.sort((a, b) => b.eksik - a.eksik || b.belirsiz - a.belirsiz);
}
