/* Resmi ve gerçek hesap: yapılan işin ne kadarının belgesi var, nakit sınırı aşılmış mı, tevkifat unutulmuş mu? Saf; ağ, DOM ve içe aktarma yok
   (asistan fonksiyonuna kopyalanır, bu yüzden üst düzey adlar "rsm" ile başlar). Amaç eksik belgeyi tamamlatmaktır; resmi dosyaya hiçbir şey taşımaz.
   Kurallar her yıl değişir: yalnız MEVZUAT güncellenir. Kaynaklar: docs/SANTIYE_MUHASEBE_ARASTIRMASI.md */
export const MEVZUAT = { yil: 2026, kontrol: '2026-12-24', nakitSiniri: 30000, bildirimIsGunu: 5, nakitCezaYuzde: 10, nakitCezaAlt: 35000, ucretIsciEsigi: 3, ucretCezasi: 2734,
  yapimTevkifat: { pay: 4, altSinir: 5000000 }, yapiDenetimPay: 9,
  tevkifatAltSinir: { 2025: 9900, 2026: 12000 } };   // KDV dahil; fatura düzenleme sınırına bağlıdır, her yıl eklenir

const rsmKurus = v => Math.round(Number(v || 0) * 100), rsmTl = k => k / 100;
const rsmIsMi = h => h.tur === 'borc' || h.tur === 'pesin', rsmBordroMu = h => h.tur === 'odeme' && (String(h.kaynak || '').startsWith('bordro:') || h.kategori === 'Asgari ücret');
const RSM_DISI = new Set(['kurum', 'musteri', 'ortak']);

/* Günden sonraki n'inci iş günü. Resmi tatiller sayılmaz; gerçek son gün daha geç olabilir, daha erken olamaz. */
export function rsmIsGunuEkle(tarih, n) {
  const t = new Date(tarih + 'T00:00:00Z');
  while (n > 0) { t.setUTCDate(t.getUTCDate() + 1); if (t.getUTCDay() % 6) n--; }
  return t.toISOString().slice(0, 10);
}

/* Aynı gün aynı kişiyle nakit işlemlerin toplamı sınırı aşanlar (tam sınır serbest), yeniden eskiye. Kaç tutar, kimin cebinden çıktı fark etmez. */
export function nakitAsimlari(hareketler, { bugun, sinir = MEVZUAT.nakitSiniri } = {}) {
  const m = new Map();
  for (const h of hareketler) {
    const yon = h.tur === 'tahsilat' ? 'tahsilat' : h.tur === 'odeme' || h.tur === 'pesin' ? 'odeme' : null, kim = h.cari_id || h.alan;
    if (h.odeme_turu !== 'nakit' || !yon || !kim || !h.tarih) continue;
    const a = `${h.tarih}|${yon}|${kim}`, g = m.get(a) || { tarih: h.tarih, yon, cari_id: h.cari_id || null, alan: h.alan || '', k: 0, adet: 0 };
    g.k += rsmKurus(h.tutar); g.adet++; m.set(a, g);
  }
  return [...m.values()].filter(g => g.k > rsmKurus(sinir)).sort((a, b) => b.tarih.localeCompare(a.tarih)).map(({ k, ...g }) => {
    const bildirimSon = rsmIsGunuEkle(g.tarih, MEVZUAT.bildirimIsGunu);
    return { ...g, toplam: rsmTl(k), ceza: rsmTl(Math.max(Math.round(k * MEVZUAT.nakitCezaYuzde / 100), rsmKurus(MEVZUAT.nakitCezaAlt))), bildirimSon, bildirilebilir: g.yon === 'odeme' && bugun <= bildirimSon };
  });
}

/* Personele elden verilen ücretler, ay ay: [{ ay, kisi, toplam }] */
export function eldenUcret(hareketler, cariler) {
  const personel = new Set(cariler.filter(c => c.tur === 'personel').map(c => c.id)), m = new Map();
  for (const h of hareketler) if (h.tur === 'odeme' && h.odeme_turu === 'nakit' && h.kategori !== 'Harcama' && personel.has(h.cari_id)) {
    const ay = String(h.tarih).slice(0, 7), g = m.get(ay) || { ay, kisiler: new Set(), k: 0 }; g.kisiler.add(h.cari_id); g.k += rsmKurus(h.tutar); m.set(ay, g);
  }
  return [...m.values()].map(g => ({ ay: g.ay, kisi: g.kisiler.size, toplam: rsmTl(g.k) })).sort((a, b) => b.ay.localeCompare(a.ay));
}

/* Cari başına: yapılan iş / alınan mal = faturalı + fişli + bordrolu + belgesi eksik.
   Faturası carideki işe bağlanmış iş (is_karsiligi) faturalı, ödenen asgari ücret bordrolu sayılır; ikisi de kalan işten fazla olamaz. */
export function belgeFarki({ hareketler = [], faturalar = [], cariler = [] }, santiyeId = '') {
  const cari = new Map(cariler.map(c => [c.id, c])), m = new Map(), burada = x => !santiyeId || x.santiye_id === santiyeId;
  const al = id => { if (!m.has(id)) m.set(id, { is: 0, fatura: 0, fis: 0, acik: 0, bordro: 0, gayri: 0, bag: 0 }); return m.get(id); };
  for (const h of hareketler) {
    if (!burada(h) || !cari.has(h.cari_id) || RSM_DISI.has(cari.get(h.cari_id).tur)) continue;
    const g = al(h.cari_id), k = rsmKurus(h.tutar);
    if (rsmIsMi(h)) { g.is += k; if (h.fatura_id || h.fatura_turu === 'resmi') g.fatura += k; else if (h.fatura_turu === 'slip') g.fis += k; else g.acik += k; }
    if (rsmBordroMu(h)) g.bordro += k;
    if ((h.tur === 'odeme' || h.tur === 'pesin') && h.fatura_turu === 'gayri_resmi') g.gayri += k;
  }
  for (const f of faturalar) if (f.durum === 'islendi' && f.yon === 'gelen' && burada(f) && m.has(f.cari_id)) m.get(f.cari_id).bag += rsmKurus(f.is_karsiligi);
  const satirlar = [...m].filter(([, g]) => g.is > 0).map(([id, g]) => {
    const bag = Math.min(g.bag, g.acik), bordro = Math.min(g.bordro, g.acik - bag), eksik = g.acik - bag - bordro;
    return { cariId: id, ad: cari.get(id).ad, tur: cari.get(id).tur, is: g.is, faturali: g.fatura + bag, fis: g.fis, bordro, eksik, gayriOdenen: g.gayri };
  }).sort((a, b) => b.eksik - a.eksik || b.is - a.is);
  const top = a => satirlar.reduce((t, x) => t + x[a], 0), cevir = x => ({ ...x, ...Object.fromEntries(['is', 'faturali', 'fis', 'bordro', 'eksik', 'gayriOdenen'].map(a => [a, rsmTl(x[a])])), oran: x.is ? Math.round((x.is - x.eksik) / x.is * 1000) / 10 : null });
  return { satirlar: satirlar.map(cevir), toplam: cevir(Object.fromEntries(['is', 'faturali', 'fis', 'bordro', 'eksik', 'gayriOdenen'].map(a => [a, top(a)]))) };
}

/* KDV dahil bedel o yılın sınırını aşmıyorsa tevkifat yoktur. Yıl tabloda yoksa bilinen son yıl (düşük sınır: fazladan sorar, susmaz). */
export function tevkifatSiniri(tarih) {
  const y = Number(String(tarih || '').slice(0, 4)), t = MEVZUAT.tevkifatAltSinir, yillar = Object.keys(t).map(Number).sort((a, b) => a - b);
  return t[yillar.filter(x => x <= y).pop() ?? yillar[0]];
}

/* KDV'si olup tevkifatı 0 görünen, tevkifat gerektirebilecek gelen faturalar. Taşeronda sınır işin toplamına bakar, tek faturaya değil. Karar mali müşavirindir. */
export function tevkifatKontrol(faturalar, cariler) {
  const cari = new Map(cariler.map(c => [c.id, c])), l = faturalar.filter(f => f.yon === 'gelen' && f.durum !== 'yok' && f.tevkifat != null && Number(f.kdv) > 0 && (!f.para_birimi || f.para_birimi === 'TRY'));
  const is = new Map(), anahtar = f => `${f.cari_id}|${f.santiye_id || ''}`;
  for (const f of l) if (cari.get(f.cari_id)?.tur === 'taseron') is.set(anahtar(f), (is.get(anahtar(f)) || 0) + rsmKurus(f.toplam));
  // İş parçalara bölünerek sınırın altına inilemez: firmanın o şantiyedeki faturaları toplanır. Tutarı okunmamış fatura varsa toplam bilinmez, uyarı susmaz.
  const firma = f => `${f.cari_id || f.karsi_unvan || f.id}|${f.santiye_id || ''}`, hepsi = new Map();
  for (const f of faturalar) if (f.yon === 'gelen' && f.durum !== 'yok') hepsi.set(firma(f), (hepsi.get(firma(f)) || 0) + (f.toplam == null ? Infinity : rsmKurus(f.toplam)));
  return l.filter(f => !(Number(f.tevkifat) > 0)).map(f => {
    const denetim = /yap[ıi]\s*denet[ıi]m/.test(`${f.karsi_unvan || ''} ${cari.get(f.cari_id)?.gider_kalemi || ''}`.toLocaleLowerCase('tr')), buyuk = (is.get(anahtar(f)) || 0) >= rsmKurus(MEVZUAT.yapimTevkifat.altSinir);
    const pay = denetim ? (hepsi.get(firma(f)) > rsmKurus(tevkifatSiniri(f.tarih)) ? MEVZUAT.yapiDenetimPay : 0) : buyuk ? MEVZUAT.yapimTevkifat.pay : 0;
    return pay ? { fatura: f, tur: denetim ? 'Yapı denetim' : 'Yapım işi', pay, beklenen: rsmTl(Math.round(rsmKurus(f.kdv) * pay / 10)) } : null;
  }).filter(Boolean).sort((a, b) => String(b.fatura.tarih).localeCompare(String(a.fatura.tarih)));
}

/* Taşeron faturası gelmeden önce caride yazılı, belgesi olmayan iş (kuruş değil TL). Faturayı ikinci kez borç yazmamak için sorulur. */
const RSM_ISCILIK = new Set(['Hakediş', 'Yevmiye', 'Maaş', 'Metraj', 'Diğer iş']);
export function belgesizIs(hareketler, faturalar, { cariId, santiyeId, haricFatura = null }) {
  const yazili = hareketler.filter(h => h.tur === 'borc' && h.cari_id === cariId && h.santiye_id === santiyeId && !h.fatura_id && RSM_ISCILIK.has(h.kategori)).reduce((t, h) => t + rsmKurus(h.tutar), 0);
  const bagli = faturalar.filter(f => f.id !== haricFatura && f.durum === 'islendi' && f.cari_id === cariId && f.santiye_id === santiyeId).reduce((t, f) => t + rsmKurus(f.is_karsiligi), 0);
  return rsmTl(Math.max(0, yazili - bagli));
}

/* Faturanın caride yazılı işe düşen bölümü. kdvAyri: anlaşılan bedel KDV hariçti, KDV (tevkifat düşülmüş) ayrıca borç olur. */
export function isKarsiligi(f, yaziliIs, kdvAyri) {
  const od = rsmKurus(f.odenecek), net = kdvAyri ? Math.max(0, rsmKurus(f.kdv) - rsmKurus(f.tevkifat)) : 0;
  return rsmTl(Math.max(0, Math.min(od - net, rsmKurus(yaziliIs))));
}

/* Hakedişi / yevmiyesi yazılı taşeronun faturası da tam borç yazılmış ve "yeni iş" denmemiş: iş iki kez borç olabilir */
export const ciftBorcSuphesi = (hareketler, faturalar) => faturalar.filter(f => f.yon === 'gelen' && f.durum === 'islendi' && f.is_karsiligi == null && f.cari_id && belgesizIs(hareketler, faturalar, { cariId: f.cari_id, santiyeId: f.santiye_id }) > 0);
