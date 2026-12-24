/* Puantaj ve yemek hesapları. Saf fonksiyonlardır (ağ ve ekran yok); testler tests/puantaj.test.mjs.
   Para kuruş tamsayısıyla toplanır, yuvarlama hatası birikmez. */

const kurus = v => Math.round(Number(v || 0) * 100);
const sayi = v => (v === null || v === undefined || v === '' ? 0 : Number(v));

export const OGUNLER = { kahvalti: 'Kahvaltı', ogle: 'Öğle', aksam: 'Akşam' };

/* "08:00" → dakika. Geçersizse null. */
export function dakika(s) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '').trim());
  if (!m) return null;
  const h = Number(m[1]), d = Number(m[2]);
  return h > 23 || d > 59 ? null : h * 60 + d;
}

/* Giriş ve çıkış saatinden çalışılan saat. Gece yarısını geçerse ertesi güne sayılır. Mola düşülmez. */
export function saatFarki(giris, cikis) {
  const g = dakika(giris), c = dakika(cikis);
  if (g === null || c === null) return null;
  const fark = (c - g + 1440) % 1440;
  return Math.round(fark / 60 * 100) / 100;
}

/* Bir puantaj satırının tutarı (kuruş): yevmiye × günlük ücret + fazla mesai × saat ücreti */
export function satirTutari(p) {
  return Math.round(sayi(p.yevmiye) * kurus(p.gunluk_ucret)) + Math.round(sayi(p.fazla_mesai) * kurus(p.mesai_ucret));
}

export function dogrulaPuantaj(p) {
  const h = [];
  if (!p.santiye_id) h.push('Şantiye seçin.');
  if (!p.isci_id) h.push('İşçi seçin.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.tarih || ''))) h.push('Tarih geçersiz.');
  const y = sayi(p.yevmiye);
  if (!(y >= 0 && y <= 3)) h.push('Yevmiye 0 ile 3 arasında olmalı (1 tam gün, 0,5 yarım gün).');
  if (p.saat != null && !(sayi(p.saat) >= 0 && sayi(p.saat) <= 24)) h.push('Çalışılan saat 0 ile 24 arasında olmalı.');
  if (!(sayi(p.fazla_mesai) >= 0 && sayi(p.fazla_mesai) <= 24)) h.push('Fazla mesai 0 ile 24 saat arasında olmalı.');
  if ((p.giris && dakika(p.giris) === null) || (p.cikis && dakika(p.cikis) === null)) h.push('Saatleri 08:00 biçiminde yazın.');
  return h;
}

export function dogrulaYemek(y) {
  const h = [];
  if (!y.santiye_id) h.push('Şantiye seçin.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(y.tarih || ''))) h.push('Tarih geçersiz.');
  if (!(Number.isInteger(Number(y.adet)) && Number(y.adet) >= 0 && Number(y.adet) <= 10000)) h.push('Yemek sayısı 0 veya daha büyük tam sayı olmalı.');
  if (y.ogun && !OGUNLER[y.ogun]) h.push('Öğün geçersiz.');
  if (y.birim_fiyat != null && !(sayi(y.birim_fiyat) >= 0)) h.push('Birim fiyat eksi olamaz.');
  return h;
}

/* "2026-12" → ['2026-12-01', ..., '2026-12-31'] */
export function ayGunleri(ay) {
  const [y, m] = ay.split('-').map(Number), son = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: son }, (_, i) => `${ay}-${String(i + 1).padStart(2, '0')}`);
}

const suz = (liste, ay, santiyeId) => (liste || []).filter(x => String(x.tarih || '').startsWith(ay) && (!santiyeId || x.santiye_id === santiyeId));

/* Bir günün özeti (kâğıt formun alt satırı): kaç işçi, toplam saat, mesai ve yevmiye */
export function gunOzeti(puantaj, tarih, santiyeId) {
  const s = (puantaj || []).filter(p => p.tarih === tarih && (!santiyeId || p.santiye_id === santiyeId) && sayi(p.yevmiye) > 0);
  return {
    isci: new Set(s.map(p => p.isci_id)).size,
    saat: s.reduce((t, p) => t + sayi(p.saat), 0),
    mesai: s.reduce((t, p) => t + sayi(p.fazla_mesai), 0),
    yevmiye: s.reduce((t, p) => t + sayi(p.yevmiye), 0),
    tutar: s.reduce((t, p) => t + satirTutari(p), 0),
  };
}

/* Aylık puantaj çizelgesi: işçi başına gün gün yevmiye ve ay toplamları.
   Dönen tutarlar kuruştur. Sıra: işçi adı. */
export function aylikPuantaj(puantaj, isciler, ay, santiyeId) {
  const satirlar = new Map();
  for (const p of suz(puantaj, ay, santiyeId)) {
    let s = satirlar.get(p.isci_id);
    if (!s) {
      const i = (isciler || []).find(x => x.id === p.isci_id) || {};
      s = { isci_id: p.isci_id, ad: i.ad || '?', kategori: i.kategori || '', gunler: {}, yevmiye: 0, saat: 0, mesai: 0, tutar: 0, ucretsiz: 0 };
      satirlar.set(p.isci_id, s);
    }
    const g = Number(p.tarih.slice(8, 10));
    s.gunler[g] = (s.gunler[g] || 0) + sayi(p.yevmiye);
    s.yevmiye += sayi(p.yevmiye); s.saat += sayi(p.saat); s.mesai += sayi(p.fazla_mesai); s.tutar += satirTutari(p);
    if (sayi(p.yevmiye) > 0 && p.gunluk_ucret == null) s.ucretsiz++;
  }
  const liste = [...satirlar.values()].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  const toplam = liste.reduce((t, s) => ({ yevmiye: t.yevmiye + s.yevmiye, saat: t.saat + s.saat, mesai: t.mesai + s.mesai, tutar: t.tutar + s.tutar, isci: t.isci + 1 }),
    { yevmiye: 0, saat: 0, mesai: 0, tutar: 0, isci: 0 });
  return { satirlar: liste, toplam };
}

/* Aylık yemek dökümü: gün başına öğün sayısı, aynı günün puantajdaki işçi sayısıyla yan yana.
   Fark bilgi içindir: taşeron işçileri puantajda olmayabilir. */
export function aylikYemek(yemek, puantaj, ay, santiyeId) {
  const gunler = new Map();
  const al = t => { if (!gunler.has(t)) gunler.set(t, { tarih: t, kahvalti: 0, ogle: 0, aksam: 0, adet: 0, tutar: 0, isci: 0, kayit: [] }); return gunler.get(t); };
  for (const y of suz(yemek, ay, santiyeId)) {
    const g = al(y.tarih), n = Number(y.adet || 0);
    g[y.ogun || 'ogle'] += n; g.adet += n; g.tutar += Math.round(n * kurus(y.birim_fiyat)); g.kayit.push(y);
  }
  for (const p of suz(puantaj, ay, santiyeId)) if (sayi(p.yevmiye) > 0) al(p.tarih);
  for (const g of gunler.values()) g.isci = gunOzeti(puantaj, g.tarih, santiyeId).isci;
  const liste = [...gunler.values()].sort((a, b) => a.tarih.localeCompare(b.tarih));
  const toplam = liste.reduce((t, g) => ({ kahvalti: t.kahvalti + g.kahvalti, ogle: t.ogle + g.ogle, aksam: t.aksam + g.aksam, adet: t.adet + g.adet, tutar: t.tutar + g.tutar }),
    { kahvalti: 0, ogle: 0, aksam: 0, adet: 0, tutar: 0 });
  toplam.eksikGun = liste.filter(g => g.isci > 0 && !g.kayit.length).length;   // işçi çalışmış ama yemek sayısı girilmemiş gün
  return { gunler: liste, toplam };
}

/* Bir günün puantaj satırlarını kaydetmek için ekle / güncelle / sil listesi çıkarır.
   girdiler: [{ isci_id, geldi, giris, cikis, saat, fazla_mesai, yevmiye, yapilan_is, gunluk_ucret, mesai_ucret }] */
export function gunFarki(mevcut, girdiler, santiyeId, tarih) {
  const eski = new Map((mevcut || []).filter(p => p.santiye_id === santiyeId && p.tarih === tarih).map(p => [p.isci_id, p]));
  const ekle = [], guncelle = [], sil = [];
  for (const g of girdiler) {
    const e = eski.get(g.isci_id);
    if (!g.geldi) { if (e) sil.push(e.id); continue; }
    const saat = g.saat != null && g.saat !== '' ? Number(g.saat) : saatFarki(g.giris, g.cikis);
    const y = { santiye_id: santiyeId, isci_id: g.isci_id, tarih, giris: g.giris || null, cikis: g.cikis || null, saat,
      fazla_mesai: sayi(g.fazla_mesai), yevmiye: g.yevmiye == null || g.yevmiye === '' ? 1 : Number(g.yevmiye), yapilan_is: g.yapilan_is || null };
    if (e) {
      const saatYazi = v => String(v ?? '').slice(0, 5);   // veritabanı "08:00:00" döndürür
      const degisti = ['giris', 'cikis'].some(k => saatYazi(e[k]) !== saatYazi(y[k]))
        || ['saat', 'fazla_mesai', 'yevmiye'].some(k => (e[k] == null) !== (y[k] == null) || sayi(e[k]) !== sayi(y[k]))
        || (e.yapilan_is || '') !== (y.yapilan_is || '');
      if (degisti) guncelle.push({ id: e.id, ...y });
    } else ekle.push({ ...y, gunluk_ucret: g.gunluk_ucret ?? null, mesai_ucret: g.mesai_ucret ?? null });
  }
  return { ekle, guncelle, sil };
}

/* Bize bağlı, aylık ücreti 30'a bölünen personelin ayı. Pazarlar ücretlidir: o haftanın pazartesi–cumartesisinde en az bir gün çalışana pazar kendiliğinden eklenir.
   Pazara puantaj satırı yazılmışsa o satır geçerlidir (0 yevmiye = ödenmez). Ay 28, 30 veya 31 çeksin, eksiksiz ay 30 gün, yani tam aylık ücrettir.
   Birden çok şantiyede çalışanda pazar o hafta son çalıştığı, 30 güne tamamlama ay içinde son çalıştığı şantiyeye yazılır. Diğer personelde yalnız yazılan gün sayılır. Tutar (k) kuruştur. */
export function personelPuantaj(puantaj, isci, santiyeId, ay, bugun) {
  const l = puantaj.filter(p => p.isci_id === isci.id), burada = l.filter(p => p.santiye_id === santiyeId && String(p.tarih).startsWith(ay));
  let gun = burada.reduce((t, p) => t + sayi(p.yevmiye), 0), k = burada.reduce((t, p) => t + satirTutari(p), 0), pazar = 0;
  const calisti = l.filter(p => sayi(p.yevmiye) > 0).sort((a, b) => a.tarih.localeCompare(b.tarih)), ayda = calisti.filter(p => p.tarih.startsWith(ay));
  if (Number(isci.aylik_ucret) > 0 && Number(isci.ay_gunu || 30) === 30 && ayda.length) {
    const ucret = kurus(isci.gunluk_ucret); let taban = 0, tam = true;
    for (const g of ayGunleri(ay)) {
      const o = l.filter(p => p.tarih === g), t = new Date(g + 'T00:00:00Z');
      let n = Math.min(1, o.reduce((x, p) => x + sayi(p.yevmiye), 0));
      if (!o.length && t.getUTCDay() === 0 && !(bugun && g > bugun)) {
        const bas = new Date(t - 6 * 864e5).toISOString().slice(0, 10), son = calisti.filter(p => p.tarih >= bas && p.tarih < g).at(-1);
        if (son) { n = 1; if ((son.tarih.startsWith(ay) ? son : ayda[0]).santiye_id === santiyeId) { pazar++; gun++; k += son.gunluk_ucret == null ? ucret : kurus(son.gunluk_ucret); } }
      }
      taban += n; if (n < 1) tam = false;
    }
    if ((tam || taban >= 30) && ayda.at(-1).santiye_id === santiyeId) { gun += 30 - taban; k += Math.round((30 - taban) * ucret) + kurus(isci.aylik_ucret) - 30 * ucret; }
  }
  return { gun: Math.round(gun * 100) / 100, k, pazar };
}
