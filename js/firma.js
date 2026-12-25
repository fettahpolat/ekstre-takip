/* Faturası gelen firmaları cariye, şantiyeye ve gider kalemine bağlama; genel arama. Saf fonksiyonlar. */
import { sadeAd as sade } from './malzeme.js';
export const KALEMLER = ['Beton', 'Demir', 'Malzeme', 'Nalbur', 'Elektrik ve su', 'İletişim', 'Yakıt', 'Yapı denetim', 'Nakliye', 'İş makinesi', 'Asansör', 'Sigorta', 'İş güvenliği', 'Yemek', 'Ofis gideri', 'Danışmanlık', 'Diğer'];
// Sıra önemli: ilk uyan alınır. Yalnız öneridir, kullanıcı onaylar.
const KURAL = [[/beton/, 'Beton'], [/yapı denetim|laboratuva/, 'Yapı denetim'], [/petrol|akaryakıt/, 'Yakıt'], [/telekom|iletişim|turkcell|vodafone|internet/, 'İletişim'], [/perakende satış|elektrik dağıtım|\biski\b|doğalgaz|doğal gaz|enerji/, 'Elektrik ve su'],
  [/demir|çelik/, 'Demir'], [/asansör/, 'Asansör'], [/sigorta/, 'Sigorta'], [/iş güvenliği|osgb/, 'İş güvenliği'], [/yemek|catering|lokanta/, 'Yemek'], [/lojistik|nakliy|kargo/, 'Nakliye'], [/hafriyat|vinç|iş makin/, 'İş makinesi'], [/hırdavat|nalbur/, 'Nalbur'], [/yapı market|yapı malzeme|seramik|tuğla|boya|izolasyon/, 'Malzeme']];
export const kalemOner = unvan => { const u = sade(unvan); return KURAL.find(([r]) => r.test(u))?.[1] || ''; };

/* Fatura satırlarını firmaya göre toplar: [{ anahtar, unvan, vkn, faturalar, adet, ilk, son, toplam, tutarsiz, bagsiz, cari }] çok faturalıdan aza */
export function firmalar(faturalar, cariler, { yon = 'gelen' } = {}) {
  // Aynı vergi numarası tek firmadır; adı kısaltılmış ya da iki türlü yazılmış olabilir
  const m = new Map(), adVkn = new Map(faturalar.filter(f => f.karsi_vkn && f.karsi_unvan).map(f => [sade(f.karsi_unvan), f.karsi_vkn]));
  for (const f of faturalar) {
    if (f.yon !== yon || f.durum === 'yok' || !f.karsi_unvan) continue;
    const a = f.karsi_vkn || adVkn.get(sade(f.karsi_unvan)) || sade(f.karsi_unvan); if (!m.has(a)) m.set(a, []); m.get(a).push(f);
  }
  return [...m].map(([anahtar, l]) => {
    const t = l.map(f => String(f.tarih || f.bildirim_tarihi || '')).filter(Boolean).sort(), cid = l.find(f => f.cari_id)?.cari_id, vkn = l.find(f => f.karsi_vkn)?.karsi_vkn || null;
    const cari = cariler.find(c => c.id === cid) || (vkn && cariler.find(c => c.vkn === vkn)) || cariler.find(c => l.some(f => sade(c.ad) === sade(f.karsi_unvan))) || null;
    return { anahtar, unvan: [...l].sort((a, b) => /\.\.$/.test(a.karsi_unvan) - /\.\.$/.test(b.karsi_unvan) || b.karsi_unvan.length - a.karsi_unvan.length)[0].karsi_unvan, vkn, faturalar: l, adet: l.length, ilk: t[0] || '', son: t.at(-1) || '', cari,
      toplam: l.reduce((x, f) => x + Math.round(Number(f.odenecek || 0) * 100), 0) / 100, tutarsiz: l.filter(f => f.odenecek == null).length, bagsiz: l.filter(f => !f.santiye_id).length };
  }).sort((a, b) => b.adet - a.adet || a.unvan.localeCompare(b.unvan, 'tr'));
}

/* Bütün kayıtlarda arama. Döner: [{ tur, ad, bilgi, git: [...] }]; her kelime geçmeli. Sayı yazılırsa tutar da aranır. */
export function ara(v, metin, { cariAdi = () => '', santiyeAdi = () => '' } = {}) {
  const k = sade(metin).split(' ').filter(Boolean); if (sade(metin).length < 2) return [];
  const rakam = String(metin).trim().replace(/\s|tl$/gi, ''), sayi = /^\d[\d.]*(,\d{1,2})?$/.test(rakam) ? Math.round(Number(rakam.replace(/\./g, '').replace(',', '.')) * 100) : null;
  const out = [], sinir = 25, say = {};
  const bak = (tur, ad, bilgi, git, tutar, ...ek) => {
    const hepsi = sade([ad, bilgi, ...ek].filter(Boolean).join(' '));
    if (!(k.every(x => hepsi.includes(x)) || (sayi && tutar != null && Math.round(tutar * 100) === sayi))) return;
    say[tur] = (say[tur] || 0) + 1; if (say[tur] <= sinir) out.push({ tur, ad, bilgi, git, tutar: tutar ?? null });
  };
  const l = t => v[t] || [];
  for (const s of l('santiyeler')) bak('Şantiye', s.ad, '', ['santiye', s.id]);
  for (const c of l('cariler')) bak('Cari', c.ad, [c.brans, c.gider_kalemi].filter(Boolean).join(' · '), ['cari', c.id], null, c.vkn);
  for (const i of l('isciler')) bak('İşçi', i.ad, i.kategori, ['puantaj']);
  for (const f of l('faturalar')) bak('Fatura', f.fatura_no, f.karsi_unvan, ['faturalar', f.fatura_no], f.odenecek, f.karsi_vkn, f.mal_cinsi);
  for (const c of l('cekler')) bak('Çek', c.cek_no || 'Numarasız çek', `${cariAdi(c.cari_id)} · ${c.banka || ''}`, ['cekler'], c.tutar, c.duzenleyen);
  for (const d of l('daireler')) bak('Daire', `${d.blok ? d.blok + ' · ' : ''}${d.daire_no}`, `${santiyeAdi(d.santiye_id)} · ${d.cari_id ? cariAdi(d.cari_id) : ''}`, ['daireler'], d.bedel);
  for (const s of l('sozlesmeler')) bak('Sözleşme', s.baslik || 'Sözleşme', cariAdi(s.cari_id), ['sozlesmeler'], s.bedel);
  for (const h of l('cari_hareketleri')) bak('Cari kaydı', h.aciklama || h.kategori || 'Kayıt', `${cariAdi(h.cari_id)} · ${santiyeAdi(h.santiye_id)}`, ['cari', h.cari_id], h.tutar, h.belge_no, h.tarih);
  for (const h of l('para_hareketleri')) bak('Para hareketi', h.taraf || h.aciklama || 'Hareket', h.aciklama, ['hareketler'], h.tutar, h.referans_no, h.tarih);
  for (const h of l('islemler')) bak('Kart harcaması', h.alici || 'Harcama', h.aciklama, ['hesaplar'], h.tutar, h.tarih);
  return out;
}
