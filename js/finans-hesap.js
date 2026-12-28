/* Şantiye muhasebesi 2. aşama (012): çek takibi, daire satışı ve taksitler, vergi-SGK ödemeleri.
   Saf fonksiyonlar (ağ yok, DOM yok). Para hesapları kuruşla yapılır; dönen tutarlar TL'dir. */

export const CEK_DURUMLARI = { portfoy: 'Portföyde', ciro: 'Ciro edildi', tahsil: 'Tahsil edildi', odendi: 'Bankadan ödendi', karsiliksiz: 'Karşılıksız', iptal: 'İptal / iade' };
export const CEK_YON = { verilen: 'Verdiğimiz çek', alinan: 'Aldığımız çek' };
export const DAIRE_TURLERI = { satis: 'Satıldı (alıcı)', malik: 'Malik / hak sahibi', germba: 'Germba\'da (satılmadı)' };
export const VERGI_TURLERI = {
  sgk_prim: 'SGK prim', kdv_tevkifat: 'KDV tevkifatı (4017)', kdv: 'KDV', muhtasar: 'Muhtasar', gecici: 'Geçici vergi',
  yapilandirma_7440: '7440 yapılandırma taksidi', tecil_6183: '6183 tecil taksidi', diger: 'Diğer',
};
export const TAKSIT_ODEME = { eft: 'EFT / havale', nakit: 'Nakit', cek: 'Çek', diger: 'Diğer' };

const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => k / 100;
const gun = t => Math.floor(Date.parse(String(t).slice(0, 10) + 'T00:00:00Z') / 864e5);
const ayinGunu = (y, m, g) => { const son = new Date(Date.UTC(y, m, 0)).getUTCDate(); return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(g, son)).padStart(2, '0')}`; };
const ayEkle = (ay, n) => { const [y, m] = ay.split('-').map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };

/* Bugünden vadeye kalan gün (negatifse geçmiş) */
export const kalanGun = (vade, bugun) => gun(vade) - gun(bugun);

/* Çek durumu "açık" mı: verilen çek bankadan ödenene, alınan çek tahsil / ciro edilene kadar açıktır */
export const cekAcikMi = c => c.durum === 'portfoy';

/* Çek özeti: { verilenAcik, alinanPortfoy, yaklasan: [...], gecmis: [...], ciro, karsiliksiz } */
export function cekOzet(cekler, { santiyeId = '', bugun, gunSiniri = 7 } = {}) {
  const l = cekler.filter(c => !santiyeId || c.santiye_id === santiyeId || c.ciro_santiye_id === santiyeId);
  const top = f => tl(l.filter(f).reduce((t, c) => t + kurus(c.tutar), 0));
  const acik = l.filter(cekAcikMi);
  return {
    verilenAcik: top(c => c.yon === 'verilen' && cekAcikMi(c)),
    alinanPortfoy: top(c => c.yon === 'alinan' && cekAcikMi(c)),
    ciro: top(c => c.durum === 'ciro'),
    karsiliksiz: top(c => c.durum === 'karsiliksiz'),
    yaklasan: acik.filter(c => { const k = kalanGun(c.vade, bugun); return k >= 0 && k <= gunSiniri; }).sort((a, b) => a.vade.localeCompare(b.vade)),
    gecmis: acik.filter(c => kalanGun(c.vade, bugun) < 0).sort((a, b) => a.vade.localeCompare(b.vade)),
  };
}

/* Aylara göre vade dağılımı (açık çekler): [{ ay, verilen, alinan }] */
export function cekVadeTakvimi(cekler) {
  const m = new Map();
  for (const c of cekler.filter(cekAcikMi)) {
    const a = c.vade.slice(0, 7), x = m.get(a) || { ay: a, verilen: 0, alinan: 0 };
    x[c.yon] += kurus(c.tutar); m.set(a, x);
  }
  return [...m.values()].sort((a, b) => a.ay.localeCompare(b.ay)).map(x => ({ ay: x.ay, verilen: tl(x.verilen), alinan: tl(x.alinan) }));
}

export function dogrulaCek(c) {
  const h = [];
  if (!['verilen', 'alinan'].includes(c.yon)) h.push('Çekin yönünü seçin.');
  if (!c.santiye_id) h.push('Şantiye seçin.');
  if (!c.cari_id) h.push(c.yon === 'alinan' ? 'Çeki kimden aldığınızı yazın.' : 'Çeki kime verdiğinizi yazın.');
  if (!(kurus(c.tutar) > 0)) h.push('Tutar sıfırdan büyük olmalı.');
  if (!c.tarih) h.push('Veriliş / alınış tarihini girin.');
  if (!c.vade) h.push('Vade tarihini girin.');
  if (c.tarih && c.vade && c.vade < c.tarih) h.push('Vade, veriliş tarihinden önce olamaz.');
  if (c.durum === 'ciro' && (!c.ciro_cari_id || !c.ciro_tarihi)) h.push('Ciro için kime ve ne zaman verildiğini girin.');
  if (c.yon === 'verilen' && ['ciro', 'tahsil'].includes(c.durum)) h.push('Verdiğimiz çek ciro / tahsil edilemez; bankadan ödendi olarak işaretleyin.');
  if (c.yon === 'alinan' && c.durum === 'odendi') h.push('Aldığımız çek için "tahsil edildi" veya "ciro edildi" seçin.');
  return h;
}

/* Eşit taksit planı. Kuruş farkı son taksite eklenir. ilkVade 'YYYY-AA-GG'; her ay aynı gün (ay kısa ise son gün). */
export function taksitPlani({ toplam, adet, ilkVade }) {
  const n = Math.floor(Number(adet));
  if (!(n >= 1 && n <= 240)) throw new Error('Taksit sayısı 1 ile 240 arasında olmalı.');
  if (!(kurus(toplam) > 0)) throw new Error('Toplam tutar sıfırdan büyük olmalı.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ilkVade || '')) throw new Error('İlk vade tarihini girin.');
  const t = kurus(toplam), parca = Math.floor(t / n), g = Number(ilkVade.slice(8, 10));
  return Array.from({ length: n }, (_, i) => {
    const [y, m] = ayEkle(ilkVade.slice(0, 7), i).split('-').map(Number);
    return { taksit_no: i + 1, vade: ayinGunu(y, m, g), tutar: tl(i === n - 1 ? t - parca * (n - 1) : parca) };
  });
}

/* Vergi / SGK taksit planı: 7440 yapılandırma ayın 25'i, 6183 tecil ay sonu, diğerleri verilen gün */
export function vergiPlani({ tur, ilkAy, adet, tutar, gunNo }) {
  const n = Math.floor(Number(adet));
  if (!(n >= 1 && n <= 120)) throw new Error('Taksit sayısı 1 ile 120 arasında olmalı.');
  if (!/^\d{4}-\d{2}$/.test(ilkAy || '')) throw new Error('İlk taksit ayını seçin.');
  if (!(kurus(tutar) >= 0)) throw new Error('Taksit tutarını girin.');
  const g = tur === 'yapilandirma_7440' ? 25 : tur === 'tecil_6183' ? 31 : Number(gunNo || 26);
  return Array.from({ length: n }, (_, i) => {
    const ay = ayEkle(ilkAy, i), [y, m] = ay.split('-').map(Number);
    return { tur, donem: ay, vade: ayinGunu(y, m, g), ana_tutar: Number(tutar), taksit_no: i + 1, taksit_sayisi: n };
  });
}

export const vergiToplam = v => tl(kurus(v.ana_tutar) + kurus(v.gecikme) + kurus(v.komisyon));

/* Vergi / SGK özeti: { bekleyen, gecmis: [...], yaklasan: [...], odenenBuYil, aylik: [{ ay, tutar, odenen }] } */
export function vergiOzet(liste, { bugun, yil = bugun.slice(0, 4), santiyeId = '', gunSiniri = 7 } = {}) {
  const l = liste.filter(v => !santiyeId || !v.santiye_id || v.santiye_id === santiyeId);   // genel (şirket) ödemeleri her şantiyede görünür
  const bek = l.filter(v => !v.odendi);
  const m = new Map();
  for (const v of l) { const a = v.vade.slice(0, 7), x = m.get(a) || { ay: a, tutar: 0, odenen: 0 }; x.tutar += kurus(vergiToplam(v)); if (v.odendi) x.odenen += kurus(vergiToplam(v)); m.set(a, x); }
  return {
    bekleyen: tl(bek.reduce((t, v) => t + kurus(vergiToplam(v)), 0)),
    gecmis: bek.filter(v => kalanGun(v.vade, bugun) < 0).sort((a, b) => a.vade.localeCompare(b.vade)),
    yaklasan: bek.filter(v => { const k = kalanGun(v.vade, bugun); return k >= 0 && k <= gunSiniri; }).sort((a, b) => a.vade.localeCompare(b.vade)),
    odenenBuYil: tl(l.filter(v => v.odendi && String(v.odeme_tarihi).slice(0, 4) === String(yil)).reduce((t, v) => t + kurus(vergiToplam(v)), 0)),
    aylik: [...m.values()].sort((a, b) => a.ay.localeCompare(b.ay)).map(x => ({ ay: x.ay, tutar: tl(x.tutar), odenen: tl(x.odenen) })),
  };
}

/* Daire başına tahsilat durumu. Çekle ödenen taksit, çek karşılıksız / iptal ise ödenmemiş sayılır. */
export function daireDurumu(daire, taksitler, cekler = []) {
  const tk = taksitler.filter(t => t.daire_id === daire.id).sort((a, b) => a.vade.localeCompare(b.vade));
  const gecerli = t => t.odendi && !(t.cek_id && cekler.some(c => c.id === t.cek_id && ['karsiliksiz', 'iptal'].includes(c.durum)));
  const odenen = tk.filter(gecerli).reduce((s, t) => s + kurus(t.tutar), 0);
  const planli = tk.reduce((s, t) => s + kurus(t.tutar), 0);
  const bedel = kurus(daire.bedel);
  return { taksitler: tk, bedel: tl(bedel), planli: tl(planli), odenen: tl(odenen), kalan: tl(bedel - odenen), plansiz: tl(Math.max(0, bedel - planli)), gecerli,
    hesabaGecmedi: tk.filter(t => gecerli(t) && !t.hesaba_gecti).length };
}

/* Vadesi geçmiş, ödenmemiş taksitler (satılmış / malik daireler) */
export function gecikenTaksitler(daireler, taksitler, bugun) {
  const d = new Map(daireler.map(x => [x.id, x]));
  return taksitler.filter(t => !t.odendi && d.has(t.daire_id) && kalanGun(t.vade, bugun) < 0)
    .map(t => ({ ...t, daire: d.get(t.daire_id), gecikme: -kalanGun(t.vade, bugun) })).sort((a, b) => a.vade.localeCompare(b.vade));
}

/* Şantiye bazında daire özeti */
export function daireOzet(daireler, taksitler, cekler, santiyeId = '') {
  const l = daireler.filter(d => !santiyeId || d.santiye_id === santiyeId);
  const say = t => l.filter(d => d.tur === t).length;
  let bedel = 0, odenen = 0;
  for (const d of l.filter(x => x.tur !== 'germba')) { const s = daireDurumu(d, taksitler, cekler); bedel += kurus(s.bedel); odenen += kurus(s.odenen); }
  return { toplam: l.length, satis: say('satis'), malik: say('malik'), germba: say('germba'), bedel: tl(bedel), odenen: tl(odenen), kalan: tl(bedel - odenen) };
}

export function dogrulaDaire(d) {
  const h = [];
  if (!d.santiye_id) h.push('Şantiye seçin.');
  if (!String(d.daire_no || '').trim()) h.push('Daire numarasını girin.');
  if (!DAIRE_TURLERI[d.tur]) h.push('Daire durumunu seçin.');
  if (d.tur !== 'germba' && !d.cari_id) h.push(d.tur === 'malik' ? 'Malikin adını yazın.' : 'Alıcının adını yazın.');
  if (d.bedel != null && kurus(d.bedel) < 0) h.push('Bedel eksi olamaz.');
  return h;
}
