/* Cari paketi: birçok Excel'den hazırlanmış, denetlenmiş cari kayıtlarını tek dosyayla (json) siteye alma. Saf fonksiyonlar.
   Paket: { tur: 'cari-paketi', surum: 1, ad, cariler: [{ ad, tur, brans, calisma }], kayitlar: [{ tablo, santiye, cari, arsiv, satir, sor? }], sorular: [{ cari, santiye, metin, tutar? }] }
   Satırda yalnız aşağıdaki sütunlar kabul edilir; bilinmeyen alan paketi geçersiz kılar. Aynı paket ikinci kez yüklenirse aktarılmış satır yeniden yazılmaz. */
import { sade } from './arsiv-aktar.js';
import { ARTIRAN, AZALTAN } from './cari.js';

const kurus = v => Math.round(Number(v || 0) * 100);
export const SUTUNLAR = {
  cari_hareketleri: ['tarih', 'tur', 'tutar', 'odeyen', 'alan', 'fatura_turu', 'odeme_turu', 'kategori', 'aciklama', 'belge_no', 'donem', 'kalem', 'miktar', 'birim', 'birim_fiyat', 'blok'],
  bordro: ['ay', 'ad', 'brans', 'giris', 'cikis', 'asgari_tutar', 'sgk_gun', 'sgk_tutar', 'odeyen', 'odeme_tarihi', 'durum', 'aciklama'],
  vergi_odemeleri: ['tur', 'donem', 'vade', 'ana_tutar', 'gecikme', 'komisyon', 'odendi', 'odeme_tarihi', 'odeyen', 'odeme_turu', 'aciklama'],
  yapi_denetim: ['kayit_turu', 'zemin_iyilestirme', 'yibf_no', 'tutar', 'tarih', 'odeyen', 'fatura_turu', 'odeme_turu', 'aciklama'],
};
const SIRA = Object.keys(SUTUNLAR), GUN = /^\d{4}-\d{2}-\d{2}$/, ANAHTAR = /^arsiv:[0-9a-f]{16}#\d{1,5}$/, CARISIZ = new Set(['vergi_odemeleri', 'bordro']);
const TUTAR = { cari_hareketleri: 'tutar', bordro: 'asgari_tutar', vergi_odemeleri: 'ana_tutar', yapi_denetim: 'tutar' }, TARIH = { cari_hareketleri: 'tarih', vergi_odemeleri: 'vade', yapi_denetim: 'tarih' };
/* IBAN, kimlik ve kart numarası pakette de olamaz */
const GIZLI = /\bTR\s?\d{2}(?:\s?\d{4}){5}\s?\d{2}\b|\b\d{11}\b|\b(?:\d{4}[\s-]?){3}\d{4}\b/;

/* Döner { paket } veya { hata } */
export function paketOku(metin) {
  let p; try { p = JSON.parse(metin); } catch { return { hata: 'Bu dosya okunamadı. Hazırlanan paket dosyasını (.json) seçin.' }; }
  if (p?.tur !== 'cari-paketi' || p.surum !== 1 || !Array.isArray(p.kayitlar)) return { hata: 'Bu bir cari paketi değil.' };
  const gorulen = new Set();
  for (const [i, k] of p.kayitlar.entries()) {
    const yer = `${i + 1}. kayıt`, s = k?.satir, sut = SUTUNLAR[k?.tablo];
    if (!sut || !s) return { hata: `${yer}: tablo tanınmadı.` };
    const fazla = Object.keys(s).find(a => !sut.includes(a)); if (fazla) return { hata: `${yer}: "${fazla}" alanı bu pakette olamaz.` };
    if (!ANAHTAR.test(k.arsiv || '') || gorulen.has(k.arsiv)) return { hata: `${yer}: kayıt anahtarı eksik veya tekrar ediyor.` };
    gorulen.add(k.arsiv);
    if (!k.santiye || (!k.cari && !CARISIZ.has(k.tablo))) return { hata: `${yer}: şantiye veya cari yazmıyor.` };
    if (!(Number(s[TUTAR[k.tablo]]) > 0)) return { hata: `${yer}: tutar sıfırdan büyük olmalı.` };
    if (k.tablo === 'bordro' ? !/^\d{4}-\d{2}$/.test(s.ay || '') : !GUN.test(s[TARIH[k.tablo]] || '')) return { hata: `${yer}: tarih yok veya bozuk.` };
    if (GIZLI.test(JSON.stringify(s))) return { hata: `${yer}: açıklamada IBAN, kimlik veya kart numarası var; paket alınmadı.` };
  }
  return { paket: { ...p, cariler: p.cariler || [], sorular: p.sorular || [] } };
}

/* Her kaydın durumu: yeni | sor (paket hazırlanırken belirsiz kalmış) | benzer (sitede aynı gün ve tutarda ödeme var) | aktarilmis.
   Yalnız "yeni" olanlar seçili gelir; ötekilere kullanıcı karar verir. */
export function paketDurumu(paket, veri) {
  const anahtar = new Set(['cari_hareketleri', 'bordro', 'vergi_odemeleri'].flatMap(t => veri[t] || []).map(x => x.arsiv_anahtar).filter(Boolean));
  const cAd = new Map((veri.cariler || []).map(c => [c.id, c.ad])), sAd = new Map((veri.santiyeler || []).map(s => [s.id, s.ad])), sId = new Map((veri.santiyeler || []).map(s => [sade(s.ad), s.id]));
  const para = new Map(), yapi = new Map();
  for (const h of veri.cari_hareketleri || []) {
    if (h.arsiv_anahtar && pakette(paket).has(h.arsiv_anahtar)) continue;
    const a = `${h.tarih}|${kurus(h.tutar)}|${h.tur === 'borc' ? 'b' : 'o'}`; if (!para.has(a)) para.set(a, []); para.get(a).push(h);
  }
  const yAn = (s, y) => `${s}|${y.tarih}|${kurus(y.tutar)}|${y.aciklama || ''}`;
  for (const y of veri.yapi_denetim || []) yapi.set(yAn(y.santiye_id, y), (yapi.get(yAn(y.santiye_id, y)) || 0) + 1);
  const brd = new Set((veri.bordro || []).filter(b => !b.arsiv_anahtar || !pakette(paket).has(b.arsiv_anahtar)).map(b => `${b.ay}|${sade(b.ad)}|${kurus(b.asgari_tutar)}`));
  return paket.kayitlar.map((k, sira) => {
    const s = k.satir, r = { ...k, sira, durum: 'yeni', neden: null };
    if (k.tablo === 'yapi_denetim') { const a = yAn(sId.get(sade(k.santiye)), s), n = yapi.get(a) || 0; if (n) { yapi.set(a, n - 1); r.durum = 'aktarilmis'; } }
    else if (anahtar.has(k.arsiv)) r.durum = 'aktarilmis';
    if (r.durum === 'yeni' && k.sor) { r.durum = 'sor'; r.neden = k.sor; }
    if (r.durum === 'yeni' && k.tablo === 'bordro' && brd.has(`${s.ay}|${sade(s.ad)}|${kurus(s.asgari_tutar)}`)) { r.durum = 'benzer'; r.neden = 'Bu kişinin bu ayki bordrosu sitede var.'; }
    if (r.durum === 'yeni' && k.tablo === 'cari_hareketleri') {
      const borc = s.tur === 'borc', b = (para.get(`${s.tarih}|${kurus(s.tutar)}|${borc ? 'b' : 'o'}`) || []).find(h => sade(cAd.get(h.cari_id)) === sade(k.cari) || (!borc && kurus(s.tutar) >= 5000_00 && !String(h.kaynak || '').startsWith('bordro:')));
      if (b) { r.durum = 'benzer'; r.neden = `Sitede aynı gün, aynı tutar var: ${sAd.get(b.santiye_id) || '—'}, ${cAd.get(b.cari_id) || '—'}${b.aciklama ? ` (${b.aciklama})` : ''}`; }
    }
    r.secili = r.durum === 'yeni'; return r;
  });
}
const bellek = new WeakMap();
function pakette(p) { if (!bellek.has(p)) bellek.set(p, new Set(p.kayitlar.map(k => k.arsiv))); return bellek.get(p); }

/* Seçili kayıtların cari bazında özeti (kuruş). Ödenmiş bordro satırı ve yapı denetim ödemesi sitede cariye ödeme olarak düşer; burada da öyle sayılır. */
export function paketOzeti(satirlar) {
  const m = new Map(), t = { adet: 0, tablo: Object.fromEntries(SIRA.map(x => [x, 0])) };
  for (const k of satirlar) {
    if (!k.secili) continue;
    t.adet++; t.tablo[k.tablo]++;
    if (!k.cari) continue;
    const a = `${k.santiye}|${k.cari}`; if (!m.has(a)) m.set(a, { santiye: k.santiye, cari: k.cari, adet: 0, is: 0, odenen: 0 });
    const r = m.get(a), s = k.satir; r.adet++;
    if (k.tablo === 'cari_hareketleri') { if (ARTIRAN.has(s.tur)) r.is += kurus(s.tutar); if (AZALTAN.has(s.tur)) r.odenen += kurus(s.tutar); }
    else if (k.tablo === 'bordro') { if (s.durum === 'odendi') r.odenen += kurus(s.asgari_tutar); }
    else if (k.tablo === 'yapi_denetim') { if (s.kayit_turu === 'odeme') r.odenen += kurus(s.tutar); else r.is += kurus(s.tutar); }
  }
  return { ...t, cariler: [...m.values()].map(r => ({ ...r, kalan: r.is - r.odenen })).sort((a, b) => a.santiye.localeCompare(b.santiye, 'tr') || a.cari.localeCompare(b.cari, 'tr')) };
}
/* Açılması gereken şantiye ve cariler. Ad karşılaştırması büyük/küçük harf ve boşluk duyarsızdır; aynı cari ikinci kez açılmaz. */
export function acilacaklar(satirlar, paket, veri) {
  const secili = satirlar.filter(k => k.secili), eksik = (adlar, var_) => { const v = new Set(var_.map(x => sade(x.ad))), out = new Map(); for (const a of adlar) if (a && !v.has(sade(a)) && !out.has(sade(a))) out.set(sade(a), a); return [...out.values()]; };
  const bilgi = new Map(paket.cariler.map(c => [sade(c.ad), c]));
  return { santiyeler: eksik(secili.map(k => k.santiye), veri.santiyeler || []).map(ad => ({ ad })),
    cariler: eksik(secili.map(k => k.cari), veri.cariler || []).map(ad => { const c = bilgi.get(sade(ad)) || {}; return Object.fromEntries(Object.entries({ ad, tur: c.tur, brans: c.brans, calisma: c.calisma }).filter(([, v]) => v)); }) };
}
/* Veritabanına yazılacak satırlar, tablo sırasıyla. Şantiye ve cariler önce açılmış olmalıdır. */
export function yazilacak(satirlar, veri) {
  const s = new Map((veri.santiyeler || []).map(x => [sade(x.ad), x.id])), c = new Map((veri.cariler || []).map(x => [sade(x.ad), x.id])), out = SIRA.map(t => [t, []]);
  for (const k of satirlar) {
    if (!k.secili || k.durum === 'aktarilmis') continue;
    const santiye_id = s.get(sade(k.santiye)), cari_id = k.cari ? c.get(sade(k.cari)) : null;
    if (!santiye_id || (k.cari && !cari_id)) throw new Error(`${k.santiye} / ${k.cari || ''}: şantiye veya cari açılamadı.`);
    out[SIRA.indexOf(k.tablo)][1].push({ santiye_id, ...(k.tablo === 'vergi_odemeleri' ? {} : { cari_id }), ...k.satir, ...(k.tablo === 'yapi_denetim' ? {} : { arsiv_anahtar: k.arsiv }) });
  }
  return out.filter(([, l]) => l.length);
}
