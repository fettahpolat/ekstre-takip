/* Nakit akışı: bilinen vadelerden önümüzdeki haftaların para girişi ve çıkışı. Saf fonksiyonlar; kuruşla toplanır. */
import { ayGunu, addDays } from './engine.js';
import { VERGI_TURLERI } from './finans-hesap.js';

const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => k / 100;

/* Bekleyen giriş ve çıkışlar, tarihe göre: [{ tarih, yon, tutar, tur, ad, santiyeId, sayfa }]. v.kartlar: [{ tarih, tutar, ad }] (kart son ödemeleri).
   Şantiye seçilirse şantiyesi belli olmayan (şirket geneli) kalemler girmez. */
export function nakitKalemleri(v, { santiyeId = '' } = {}) {
  const l = [], bul = (d, id) => (d || []).find(x => x.id === id), cari = id => bul(v.cariler, id)?.ad || '—';
  const ekle = (tarih, yon, k, tur, ad, sid, sayfa) => { if (k > 0) l.push({ tarih, yon, tutar: tl(k), tur, ad, santiyeId: sid || null, sayfa }); };
  for (const c of v.cekler || []) if (c.durum === 'portfoy') ekle(c.vade, c.yon === 'alinan' ? 'giris' : 'cikis', kurus(c.tutar), 'Çek', cari(c.cari_id), c.santiye_id, 'cekler');
  for (const t of v.taksitler || []) {
    const d = bul(v.daireler, t.daire_id);
    if (d && !t.odendi && !t.cek_id) ekle(t.vade, 'giris', kurus(t.tutar), 'Daire taksiti', `${cari(d.cari_id)} · daire ${d.daire_no}`, d.santiye_id, 'daireler');   // çekle ödenecek taksit çekten sayılır
  }
  for (const x of v.vergi_odemeleri || []) if (!x.odendi) ekle(x.vade, 'cikis', kurus(x.ana_tutar) + kurus(x.gecikme) + kurus(x.komisyon), 'Vergi / SGK', x.aciklama || VERGI_TURLERI[x.tur] || x.tur, x.santiye_id, 'vergi');
  for (const x of v.abonelik_odemeleri || []) { const a = bul(v.abonelikler, x.abonelik_id); if (a && !x.odendi) ekle(x.son_odeme, 'cikis', kurus(x.tutar || a.tahmini_tutar), 'Sabit ödeme', a.ad, a.santiye_id, 'aylik'); }
  const m = new Map();   // bordro: şantiye ve ay başına tek kalem, ayın son günü
  for (const b of v.bordro || []) if (b.durum !== 'odendi') { const k = `${b.santiye_id}|${b.ay}`, g = m.get(k) || { b, t: 0, n: 0 }; g.t += kurus(b.asgari_tutar); g.n++; m.set(k, g); }
  for (const { b, t, n } of m.values()) ekle(ayGunu(b.ay, 31), 'cikis', t, 'Asgari ücret', `${b.ay} bordrosu (${n} kişi)`, b.santiye_id, 'bordro');
  for (const k of v.kartlar || []) ekle(k.tarih, 'cikis', kurus(k.tutar), 'Kart ekstresi', k.ad, null, 'hesaplar');
  return l.filter(x => !santiyeId || x.santiyeId === santiyeId).sort((a, b) => a.tarih.localeCompare(b.tarih));
}

/* Haftalık akış. mevcut: bugünkü kasa + banka (TL) ya da null. Geciken çıkışlar ilk haftanın bakiyesinden düşer; geciken girişler gelmesi kesin olmadığı için katılmaz. */
export function nakitAkisi(kalemler, { bugun, hafta = 12, mevcut = null }) {
  const top = (l, yon) => l.filter(x => x.yon === yon).reduce((t, x) => t + kurus(x.tutar), 0);
  const gec = kalemler.filter(x => x.tarih < bugun), son = addDays(bugun, hafta * 7), sonra = kalemler.filter(x => x.tarih >= son);
  let bakiye = mevcut === null ? null : kurus(mevcut) - top(gec, 'cikis'), enDusuk = null, acik = null;
  const haftalar = Array.from({ length: hafta }, (_, i) => {
    const bas = addDays(bugun, i * 7), bit = addDays(bas, 6), l = kalemler.filter(x => x.tarih >= bas && x.tarih <= bit), giris = top(l, 'giris'), cikis = top(l, 'cikis');
    if (bakiye !== null) {
      bakiye += giris - cikis;
      if (!enDusuk || bakiye < enDusuk.k) enDusuk = { bas, k: bakiye };
      if (bakiye < 0) acik ||= bas;
    }
    return { bas, bit, giris: tl(giris), cikis: tl(cikis), net: tl(giris - cikis), bakiye: bakiye === null ? null : tl(bakiye), kalemler: l };
  });
  return { gecikmis: { giris: tl(top(gec, 'giris')), cikis: tl(top(gec, 'cikis')), adet: gec.length }, haftalar,
    enDusuk: enDusuk && { bas: enDusuk.bas, bakiye: tl(enDusuk.k) }, acik, sonrasi: { giris: tl(top(sonra, 'giris')), cikis: tl(top(sonra, 'cikis')) } };
}
