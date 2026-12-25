/* Patron görünümü: borç ve alacak yaşları, aylık şantiye özeti, kurulum adımları. Saf fonksiyonlar; kuruşla toplanır, dönen tutarlar TL'dir. */
import { ARTIRAN, AZALTAN, FAIZ_CARI } from './cari.js';
import { maliyetKalemi } from './butce.js';

const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => k / 100;
const gun = t => Date.parse(`${t}T00:00:00Z`) / 864e5;
const DILIMLER = ['gun30', 'gun60', 'gun90', 'ustu'];
const dilim = g => (g <= 30 ? 'gun30' : g <= 60 ? 'gun60' : g <= 90 ? 'gun90' : 'ustu');

/* Bir carinin açık kalanı ne kadar eski? Ödeme en eski borçtan düşer (sırayla kapatma). yon: borc (biz borçluyuz) / alacak / kapali */
export function yaslandir(hareketler, bugun) {
  const l = hareketler.filter(h => ARTIRAN.has(h.tur) !== AZALTAN.has(h.tur)).map((h, i) => ({ tarih: String(h.tarih || bugun), k: kurus(h.tutar), arti: ARTIRAN.has(h.tur), i }))
    .sort((a, b) => a.tarih.localeCompare(b.tarih) || a.i - b.i);
  const top = arti => l.filter(x => x.arti === arti).reduce((t, x) => t + x.k, 0), net = top(true) - top(false);
  const r = { yon: net > 0 ? 'borc' : net < 0 ? 'alacak' : 'kapali', kalan: Math.abs(net), gun30: 0, gun60: 0, gun90: 0, ustu: 0, enEski: null };
  if (net) {
    let kapanan = top(net < 0);
    for (const x of l.filter(x => x.arti === net > 0)) {
      const acik = x.k - Math.min(x.k, Math.max(0, kapanan)); kapanan -= x.k - acik;
      if (acik > 0) { r[dilim(gun(bugun) - gun(x.tarih))] += acik; r.enEski ||= x.tarih; }
    }
  }
  for (const a of ['kalan', ...DILIMLER]) r[a] = tl(r[a]);
  return r;
}

/* Bütün cariler; aynı firmanın farklı şantiyelerdeki hesabı birlikte netleşir. Şantiye verilirse yalnız oradaki hesap. */
export function borcYaslari(hareketler, cariler, bugun, { santiyeId = '' } = {}) {
  const m = new Map();
  for (const h of hareketler) if (h.cari_id !== FAIZ_CARI && (!santiyeId || h.santiye_id === santiyeId)) { if (!m.has(h.cari_id)) m.set(h.cari_id, []); m.get(h.cari_id).push(h); }
  const ad = new Map(cariler.map(c => [c.id, c.ad]));
  const l = [...m].map(([id, x]) => ({ cariId: id, ad: ad.get(id) || '—', ...yaslandir(x, bugun) })).filter(x => x.yon !== 'kapali').sort((a, b) => b.kalan - a.kalan || a.ad.localeCompare(b.ad, 'tr'));
  const topla = s => Object.fromEntries(['kalan', ...DILIMLER].map(a => [a, tl(s.reduce((t, x) => t + kurus(x[a]), 0))]));
  const borc = l.filter(x => x.yon === 'borc'), alacak = l.filter(x => x.yon === 'alacak');
  return { borc, alacak, borcToplam: topla(borc), alacakToplam: topla(alacak) };
}

/* Ayın şantiye özeti: o ay yapılan iş ve alınan mal (maliyet), ödenen, satılan, tahsil edilen; en büyük gider kalemleri */
export function aylikOzet({ hareketler = [], cariler = [], santiyeler = [], vergi = [] }, ay) {
  const cari = new Map(cariler.map(c => [c.id, c])), ayda = hareketler.filter(h => String(h.tarih).startsWith(ay)), kalem = new Map();
  const prim = vergi.filter(x => x.tur === 'sgk_prim' && x.santiye_id && (/^\d{4}-\d{2}$/.test(x.donem || '') ? x.donem : String(x.vade).slice(0, 7)) === ay);
  const primK = x => kurus(x.ana_tutar) + kurus(x.gecikme) + kurus(x.komisyon);
  const say = (ad, k) => kalem.set(ad, (kalem.get(ad) || 0) + k);
  const satir = s => {
    const l = ayda.filter(h => h.santiye_id === s.id), t = (...tur) => l.filter(h => tur.includes(h.tur)).reduce((a, h) => a + kurus(h.tutar), 0), p = prim.filter(x => x.santiye_id === s.id).reduce((a, x) => a + primK(x), 0);
    for (const h of l) if (h.tur === 'borc' || h.tur === 'pesin') say(maliyetKalemi(h, cari.get(h.cari_id)), kurus(h.tutar));
    if (p) say('SGK ve vergi', p);
    return { id: s.id, ad: s.ad, maliyet: t('borc', 'pesin') + p, odenen: t('odeme', 'pesin'), satis: t('satis'), tahsilat: t('tahsilat') };
  };
  const l = santiyeler.map(satir), ALAN = ['maliyet', 'odenen', 'satis', 'tahsilat'], toplam = Object.fromEntries(ALAN.map(a => [a, tl(l.reduce((t, x) => t + x[a], 0))]));
  for (const x of l) for (const a of ALAN) x[a] = tl(x[a]);
  return { ay, santiyeler: l, toplam, kalemler: [...kalem].map(([ad, k]) => ({ ad, tutar: tl(k) })).sort((a, b) => b.tutar - a.tutar || a.ad.localeCompare(b.ad, 'tr')) };
}

/* Siteyi kullanıma almak için sıradaki adımlar. Her adım veriden kendiliğinden tamamlanır. firmaSayisi: tanıtılmamış fatura firması */
export function kurulumAdimlari(v, { firmaSayisi = 0 } = {}) {
  const tutarsiz = (v.faturalar || []).filter(f => f.durum === 'bildirim').length, var_ = a => (v[a] || []).length > 0;
  return [
    { ad: 'Şantiyeleri ekleyin', neden: 'Bütün kayıtlar bir şantiyeye bağlanır.', tamam: var_('santiyeler'), sayfa: 'santiyeler' },
    { ad: firmaSayisi ? `Fatura kesen ${firmaSayisi} firmayı tanıtın` : 'Fatura kesen firmaları tanıtın', neden: 'Beton, demir, elektrik… Bir kez seçilir, sonraki faturaları kendiliğinden yerini bulur.', tamam: firmaSayisi === 0 && var_('cariler'), sayfa: 'firmalar' },
    { ad: tutarsiz ? `${tutarsiz} faturanın tutarını yükleyin` : 'Faturaları yükleyin', neden: "EDM'den ayın faturalarını toplu indirin (ZIP veya RAR), Faturalar sayfasına bırakın. Tutar, KDV ve malzeme fiyatları okunur.", tamam: tutarsiz === 0 && var_('faturalar'), sayfa: 'faturalar' },
    { ad: 'Taşeron ve ödeme kayıtlarını girin', neden: 'Elinizdeki Excel varsa tek seferde aktarılır.', tamam: var_('cari_hareketleri'), sayfa: 'arsivAktar' },
    { ad: 'Daireleri ve satışları girin', neden: 'Kâr / zarar ve taksit takibi için gelir tarafı gerekir.', tamam: var_('daireler'), sayfa: 'daireler' },
    { ad: 'Şantiyeye bütçe verin', neden: 'Hangi kalemin aşıldığını önceden görürsünüz.', tamam: var_('butce_kalemleri'), sayfa: 'butce' },
  ];
}
