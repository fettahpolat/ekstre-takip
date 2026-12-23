/* Aylık KDV hazırlığı. Saf fonksiyonlar; kuruşla toplanır, dönen tutarlar TL'dir. Beyanname değildir, mali müşavire ön hazırlıktır.
   Gelen faturanın KDV'si tam indirilir; alıcının kestiği tevkifat ayrıca KDV 2 olarak beyan edilir. Giden faturada kesilen tevkifat hesaplanandan düşer. */
const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => k / 100;
const ayi = f => String(f.tarih || f.bildirim_tarihi || '').slice(0, 7);

function oranlaraEkle(m, satirlar) {
  for (const s of satirlar) {
    const o = Number(s.oran), x = m.get(o) || { oran: o, matrah: 0, kdv: 0 };
    x.matrah += kurus(s.matrah); x.kdv += kurus(s.kdv); m.set(o, x);
  }
}
const oranDizi = m => [...m.values()].sort((a, b) => b.oran - a.oran).map(x => ({ oran: x.oran, matrah: tl(x.matrah), kdv: tl(x.kdv) }));

export function kdvRaporu(faturalar, { ay, devreden = 0, fisler = [] }) {
  let hesaplanan = 0, indirilecek = 0, kdv2 = 0, fisKdv = 0;
  const l = { gelen: [], giden: [] }, tutarsiz = [], dovizli = [], oran = { gelen: new Map(), giden: new Map() };
  for (const f of faturalar) {
    if (f.durum === 'yok' || ayi(f) !== ay || !l[f.yon]) continue;
    if (f.para_birimi && f.para_birimi !== 'TRY') { dovizli.push(f); continue; }
    if (f.kdv == null) { tutarsiz.push(f); continue; }
    const kdv = kurus(f.kdv), tev = kurus(f.tevkifat);
    if (f.yon === 'giden') hesaplanan += kdv - tev; else { indirilecek += kdv; kdv2 += tev; }
    l[f.yon].push(f);
    oranlaraEkle(oran[f.yon], f.kdv_dagilim?.length ? f.kdv_dagilim : Number(f.matrah) > 0 ? [{ oran: Math.round(kdv / kurus(f.matrah) * 100), matrah: f.matrah, kdv: f.kdv }] : []);
  }
  for (const s of fisler) { indirilecek += kurus(s.kdv); fisKdv += kurus(s.kdv); }
  oranlaraEkle(oran.gelen, fisler);
  const fark = hesaplanan - indirilecek - kurus(devreden);
  return { ay, hesaplanan: tl(hesaplanan), indirilecek: tl(indirilecek), fisKdv: tl(fisKdv), devreden: tl(kurus(devreden)), kdv2: tl(kdv2),
    odenecek: tl(Math.max(fark, 0)), sonrakiDevreden: tl(Math.max(-fark, 0)), gelen: l.gelen, giden: l.giden, tutarsiz, dovizli,
    oranlar: { gelen: oranDizi(oran.gelen), giden: oranDizi(oran.giden) } };
}

/* 12 ay arka arkaya; bir ayın devredeni sonrakine geçer. devreden: önceki yıldan gelen */
export function kdvYili(faturalar, { yil, devreden = 0, fisAy = () => [] }) {
  const out = [];
  for (let i = 1; i <= 12; i++) {
    const ay = `${yil}-${String(i).padStart(2, '0')}`, r = kdvRaporu(faturalar, { ay, devreden, fisler: fisAy(ay) });
    out.push(r); devreden = r.sonrakiDevreden;
  }
  return out;
}

/* Yasal son günler (genel kural; GİB sirkülerle uzatabilir). isGunu(tarih) → hafta sonu / tatilse sonraki iş günü.
   ay: ödemenin yapılacağı ay. KDV 2: 25, muhtasar ve damga: 26, KDV: 28; geçici vergi Mayıs, Ağustos, Kasım 17; kurumlar Nisan sonu. */
export function yasalTakvim(ay, isGunu = t => t) {
  const [y, m] = ay.split('-').map(Number), onceki = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  const l = [['kdv2', 'KDV 2 (tevkifat)', 25, onceki], ['muhtasar', 'Muhtasar ve prim hizmet, damga vergisi', 26, onceki], ['kdv', 'KDV beyannamesi', 28, onceki]];
  if ([5, 8, 11].includes(m)) l.push(['gecici', 'Geçici vergi', 17, `${y} ${(m - 2) / 3}. dönem`]);
  if (m === 4) l.push(['diger', 'Kurumlar vergisi', 30, String(y - 1)]);
  return l.map(([tur, ad, gun, donem]) => ({ tur, ad, donem, tarih: isGunu(`${ay}-${gun}`) })).sort((a, b) => a.tarih.localeCompare(b.tarih));
}
