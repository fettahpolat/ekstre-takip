/* Haftalık ödeme listesi: elde olan para borçlara nasıl dağıtılır, listedeki ödemelerin ne kadarı yapıldı. Saf; kuruşla hesaplanır, tutarlar TL'dir.
   Liste ödeme kaydı oluşturmaz: "ödendi" bilgisi cariye girilen gerçek ödemeden okunur, aynı ödeme iki kez yazılmaz. */
const kurus = v => Math.round(Number(v || 0) * 100);

/* Para önce en eski borçlara gider: bütün carilerin 90 günden eskisi, sonra 61-90, 31-60, 0-30 gün. borclar: js/patron.js borcYaslari().borc */
export function dagit(borclar, butce) {
  let kalan = Math.max(0, kurus(butce));
  const pay = new Map(), sirali = [...borclar].sort((a, b) => String(a.enEski).localeCompare(String(b.enEski)) || b.kalan - a.kalan);
  for (const dilim of ['ustu', 'gun90', 'gun60', 'gun30']) for (const b of sirali) {
    const k = Math.min(kalan, kurus(b[dilim]));
    if (k > 0) { pay.set(b.cariId, (pay.get(b.cariId) || 0) + k); kalan -= k; }
  }
  return sirali.filter(b => pay.has(b.cariId)).map(b => ({ cariId: b.cariId, tutar: pay.get(b.cariId) / 100 }));
}

/* Listenin durumu. Liste gününden (dahil) sonraki listenin gününe (bitis, hariç) kadar cariye girilen ödemeler sayılır. */
export function listeDurumu(liste, hareketler, bitis = null) {
  const odenen = new Map();
  for (const h of hareketler) if (h.tur === 'odeme' && h.tarih >= liste.tarih && (!bitis || h.tarih < bitis)) odenen.set(h.cari_id, (odenen.get(h.cari_id) || 0) + kurus(h.tutar));
  const t = { tutar: 0, odenen: 0, kalan: 0 };
  const satirlar = liste.satirlar.map(s => {
    const k = kurus(s.tutar), o = odenen.get(s.cariId) || 0, kalan = Math.max(0, k - o);
    t.tutar += k; t.odenen += k - kalan; t.kalan += kalan;
    return { ...s, odenen: o / 100, kalan: kalan / 100, durum: kalan === 0 ? 'odendi' : o > 0 ? 'kismi' : 'bekliyor' };
  });
  return { satirlar, toplam: { tutar: t.tutar / 100, odenen: t.odenen / 100, kalan: t.kalan / 100 } };
}
