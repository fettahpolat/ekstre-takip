/* Bize bağlı personelin aylık hesabı: hakediş (gün × yevmiye) − bankadan yatan asgari − avans ve ödemeler = kalan.
   Taşeron ekibi burada yoktur: götürü taşeronun işçisine asgarinin üstünü taşeron öder, bizim carimize girmez. Saf; tutarlar kuruşla toplanır. */
import { satirTutari } from './puantaj.js';

export const NET_ASGARI = { 2026: 28075.5, 2027: 36521.1 };   // aylık net, 30 gün. Her yıl eklenir; Personel ay sonu sayfasından da değiştirilebilir
export const AY_GUNLERI = { 30: '30 (dinlenme günü de yazılır)', 26: '26 (yalnız çalışılan gün yazılır)' };

const kurus = v => Math.round(Number(v || 0) * 100), tl = k => k / 100, sade = s => String(s || '').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
const ayi = t => String(t || '').slice(0, 7), bordrodan = h => String(h.kaynak || '').startsWith('bordro:');

export const gunlukUcret = (aylik, ayGunu = 30) => (Number(aylik) > 0 ? tl(Math.round(kurus(aylik) / (Number(ayGunu) || 30))) : null);
export const asgariTutar = (net, gun) => tl(Math.round(kurus(net) * Math.min(30, Math.max(0, Number(gun) || 0)) / 30));
/* Bize bağlı mı: carisi yok ya da kendi personel carisi. Başka türde bir cari, bağlı olduğu taşerondur. */
export const bizdenMi = (isci, cari) => !isci.cari_id || cari?.tur === 'personel';

/* Yazılan güne göre SGK günü önerisi. 26 gün düzeninde her 6 çalışma gününe 1 dinlenme günü eklenir; ayın tamamı 30 sayılır. */
export function sgkGunOner(gun, ay, ayGunu = 30) {
  if (!(gun > 0)) return 30;
  const [y, m] = ay.split('-').map(Number), n = Math.floor(gun + (Number(ayGunu) === 26 ? Math.floor(gun / 6) : 0));
  return n >= new Date(Date.UTC(y, m, 0)).getUTCDate() ? 30 : Math.min(30, Math.max(1, n));
}

const puantajOzeti = (puantaj, isciId, santiyeId, ay) => {
  const l = puantaj.filter(p => p.isci_id === isciId && p.santiye_id === santiyeId && ayi(p.tarih) === ay);
  return { gun: Math.round(l.reduce((t, p) => t + Number(p.yevmiye || 0), 0) * 100) / 100, k: l.reduce((t, p) => t + satirTutari(p), 0) };
};

export function personelAyi({ isciler = [], cariler = [], puantaj = [], bordro = [], hareketler = [] }, { santiyeId, ay }) {
  const cari = new Map(cariler.map(c => [c.id, c])), al = [];
  for (const i of isciler) {
    const c = cari.get(i.cari_id); if (!bizdenMi(i, c)) continue;
    const h = c ? hareketler.filter(x => x.cari_id === c.id && x.santiye_id === santiyeId && !bordrodan(x)) : [], b = c ? bordro.filter(x => x.cari_id === c.id && x.santiye_id === santiyeId) : [];
    const ayH = x => x.donem || ayi(x.tarih), p = puantajOzeti(puantaj, i.id, santiyeId, ay), buH = h.filter(x => ayH(x) === ay), buB = b.filter(x => x.ay === ay);
    if (!(i.aktif !== false && i.santiye_id === santiyeId) && !p.gun && !buH.length && !buB.length) continue;
    const top = (l, f) => l.filter(f).reduce((t, x) => t + kurus(x.tutar), 0), harcama = x => x.kategori === 'Harcama', borc = x => x.tur === 'borc', odeme = x => x.tur === 'odeme';
    const isler = buH.filter(x => borc(x) && !harcama(x)), puantajli = isler.find(x => String(x.kaynak || '').startsWith('yevmiye:'));
    const yazili = top(isler, () => true), hakedis = isler.length ? yazili : p.k;
    const gun = p.gun || Math.round(isler.reduce((t, x) => t + Number(x.miktar || 0), 0) * 100) / 100;
    const asgari = buB.reduce((t, x) => t + kurus(x.asgari_tutar), 0), harc = top(buH, x => borc(x) && harcama(x)), odenen = top(buH, odeme);
    const devir = top(h, x => ayH(x) < ay && borc(x)) - top(h, x => ayH(x) < ay && odeme(x)) - b.filter(x => x.ay < ay).reduce((t, x) => t + kurus(x.asgari_tutar), 0);
    al.push({ isci: i, cari: c || null, gun, hakedis: tl(hakedis), islendi: isler.length > 0, fark: !!puantajli && p.k > 0 && kurus(puantajli.tutar) !== p.k, kayit: puantajli || null, puantajTutar: tl(p.k), puantajGun: p.gun,
      asgari: tl(asgari), asgariBekleyen: tl(buB.filter(x => x.durum !== 'odendi').reduce((t, x) => t + kurus(x.asgari_tutar), 0)), bordroVar: buB.length > 0, harcama: tl(harc), odenen: tl(odenen), devir: tl(devir), kalan: tl(devir + hakedis + harc - asgari - odenen) });
  }
  al.sort((a, b) => a.isci.ad.localeCompare(b.isci.ad, 'tr'));
  const alanlar = ['hakedis', 'asgari', 'harcama', 'odenen', 'devir', 'kalan'];
  return { satirlar: al, toplam: Object.fromEntries(alanlar.map(a => [a, tl(al.reduce((t, x) => t + kurus(x[a]), 0))])) };
}

/* SGK'lı olup o ay bordrosu açılmamış kişiler için "ödenecek" bordro satırları. Taşeron işçisinde cari taşerondur: ödenince onun hakedişinden düşer. */
export function bordroHazirla({ isciler = [], cariler = [], puantaj = [], bordro = [] }, { santiyeId, ay, net }) {
  const cari = new Map(cariler.map(c => [c.id, c])), var_ = new Set(bordro.filter(b => b.ay === ay && b.santiye_id === santiyeId).map(b => sade(b.ad)));
  return isciler.filter(i => i.sgkli === true && i.cari_id && !var_.has(sade(i.ad))).map(i => {
    const gun = puantajOzeti(puantaj, i.id, santiyeId, ay).gun, baska = puantaj.some(p => p.isci_id === i.id && p.santiye_id !== santiyeId && ayi(p.tarih) === ay);
    if (!gun && (i.aktif === false || i.santiye_id !== santiyeId || baska)) return null;
    const sgk = sgkGunOner(gun, ay, i.ay_gunu || (i.aylik_ucret ? 30 : 26));
    return { santiye_id: santiyeId, cari_id: i.cari_id, ay, ad: i.ad, brans: i.kategori || cari.get(i.cari_id)?.brans || null, asgari_tutar: asgariTutar(net, sgk), sgk_gun: sgk, odeyen: 'Germba', durum: 'bekliyor' };
  }).filter(Boolean);
}

/* Götürü taşeronun ekibi ay ay: kaç kişiye asgari ödendi, ne kadarı hakedişten düştü */
export function ekipAsgari(bordro, { cariId, santiyeId = '' }) {
  const m = new Map();
  for (const b of bordro) if (b.cari_id === cariId && (!santiyeId || b.santiye_id === santiyeId)) {
    const g = m.get(b.ay) || { ay: b.ay, kisi: 0, odenen: 0, bekleyen: 0 }; g.kisi++; g[b.durum === 'odendi' ? 'odenen' : 'bekleyen'] += kurus(b.asgari_tutar); m.set(b.ay, g);
  }
  return [...m.values()].map(g => ({ ...g, odenen: tl(g.odenen), bekleyen: tl(g.bekleyen) })).sort((a, b) => b.ay.localeCompare(a.ay));
}
