/* Şantiye muhasebesi 3. aşama (013): 10 günlük KDV masraf listesi, malzeme tesellüm, banka hareketlerinin carilere dağıtımı,
   kart ve ek hesap faizinin şantiyelere bölünmesi, yapı denetim, ortaklık, sözleşme ve sabit aylık ödemeler.
   Saf fonksiyonlar (ağ yok, DOM yok). Para hesapları kuruşla yapılır; dönen tutarlar TL'dir. */

export const KDV_ORANLARI = [0, 1, 10, 20];
export const ABONELIK_TURLERI = { elektrik: 'Elektrik', su: 'Su', dogalgaz: 'Doğalgaz', internet: 'İnternet', telefon: 'Telefon', kira: 'Kira', aidat: 'Aidat', diger: 'Diğer' };
export const SOZLESME_DURUM = { aktif: 'Sürüyor', bitti: 'Bitti', iptal: 'İptal' };
export const TESELLUM_BIRIM = { m2: 'm²', mtul: 'mtül', m3: 'm³', adet: 'adet', kg: 'kg', ton: 'ton', goturu: 'götürü', lt: 'litre', torba: 'torba', paket: 'paket' };
export const YAKIT = 'Yakıt';

const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => k / 100;
const sade = s => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/[^0-9a-zçğıöşü]+/g, ' ').trim();
const gun = t => Math.floor(Date.parse(String(t).slice(0, 10) + 'T00:00:00Z') / 864e5);
const gunYaz = g => new Date(g * 864e5).toISOString().slice(0, 10);
const ayinSonGunu = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const GIDER_TURLERI = new Set(['pesin', 'borc', 'odeme']);
const topla = (l, f = x => x.tutar) => l.reduce((t, x) => t + kurus(f(x)), 0);

/* 10 günlük dönem: 01-10, 11-20, 21-ay sonu. kod "2026-12-2" gibi. */
export function onGunDonemi(tarih) {
  const [y, m, g] = String(tarih).slice(0, 10).split('-').map(Number);
  const no = g <= 10 ? 1 : g <= 20 ? 2 : 3;
  const basG = [1, 11, 21][no - 1], bitG = no === 3 ? ayinSonGunu(y, m) : basG + 9;
  const ay = `${y}-${String(m).padStart(2, '0')}`;
  const p = n => String(n).padStart(2, '0');
  return { kod: `${ay}-${no}`, no, ay, bas: `${ay}-${p(basG)}`, bit: `${ay}-${p(bitG)}`, ad: `${p(basG)}-${p(bitG)}.${p(m)}.${y}` };
}

/* Önceki 10 günlük dönem (bugün içinde bulunulan dönemden bir önceki) */
export const oncekiDonem = bugun => onGunDonemi(gunYaz(gun(onGunDonemi(bugun).bas) - 1));

/* KDV dahil tutardan matrah ve KDV: kdv = toplam × oran / (100 + oran), kuruşa yuvarlanır */
export function kdvAyir(toplam, oran) {
  const k = kurus(toplam), o = Number(oran) || 0;
  const kdv = Math.round(k * o / (100 + o));
  return { matrah: tl(k - kdv), kdv: tl(kdv), toplam: tl(k) };
}

/* Masraf listesine girebilecek satır: elle girilmiş ortak gider, gayri resmi değil */
const masrafAdayi = h => h.kategori && GIDER_TURLERI.has(h.tur) && !h.kaynak && h.fatura_turu !== 'gayri_resmi';

/* Ayın KDV'si indirilecek fişleri (fatura değil, oranı girilmiş): [{...h, matrah, kdv, toplam, oran}] */
export const ayFisleri = (hareketler, ay) => hareketler.filter(h => masrafAdayi(h) && !h.fatura_id && h.kdv_orani != null && String(h.tarih).startsWith(ay)).map(h => ({ ...h, ...kdvAyir(h.tutar, h.kdv_orani), oran: Number(h.kdv_orani) }));

/* Dönemin masraf listesi: KDV oranına göre sayfalar + akaryakıt ayrı. Oranı girilmemiş slip/fiş satırları "eksik" döner. */
export function masrafListesi(hareketler, { donemKod, santiyeId = '' } = {}) {
  const l = hareketler.filter(h => masrafAdayi(h) && (!santiyeId || h.santiye_id === santiyeId) && onGunDonemi(h.tarih).kod === donemKod);
  const tamam = l.filter(h => h.kdv_orani != null).map(h => ({ ...h, ...kdvAyir(h.tutar, h.kdv_orani) }))
    .sort((a, b) => String(a.tarih).localeCompare(String(b.tarih)));
  const eksik = l.filter(h => h.kdv_orani == null && h.fatura_turu === 'slip');
  const ozet = satirlar => ({ satirlar, adet: satirlar.length, matrah: tl(topla(satirlar, x => x.matrah)), kdv: tl(topla(satirlar, x => x.kdv)), toplam: tl(topla(satirlar, x => x.toplam)) });
  const yakit = tamam.filter(h => h.kategori === YAKIT), diger = tamam.filter(h => h.kategori !== YAKIT);
  const oranlar = KDV_ORANLARI.map(o => ({ oran: o, ...ozet(diger.filter(h => Number(h.kdv_orani) === o)) })).filter(x => x.adet);
  const akaryakit = { ...ozet(yakit), litre: Math.round(yakit.reduce((t, h) => t + Number(h.litre || 0) * 100, 0)) / 100 };
  return { donem: donemKod, oranlar, akaryakit, eksik, ...ozet(tamam) };
}

/* Tesellüm özeti: faturası bağlanmamış girişler ve malzeme bazında toplam miktar */
export function tesellumOzet(liste, { santiyeId = '', cariId = '', bugun, gunSiniri = 30 } = {}) {
  const l = liste.filter(t => (!santiyeId || t.santiye_id === santiyeId) && (!cariId || t.cari_id === cariId));
  const faturasiz = l.filter(t => !t.fatura_id);
  const m = new Map();
  for (const t of l) {
    const k = sade(t.malzeme) + '|' + t.birim, x = m.get(k) || { malzeme: t.malzeme.trim(), birim: t.birim, miktar: 0, kurus: 0, adet: 0 };
    x.miktar += Number(t.miktar || 0); x.kurus += kurus(t.tutar); x.adet++; m.set(k, x);
  }
  return {
    toplam: tl(topla(l)), faturasizToplam: tl(topla(faturasiz)), faturasiz,
    eskiFaturasiz: bugun ? faturasiz.filter(t => gun(bugun) - gun(t.tarih) >= gunSiniri) : [],
    malzeme: [...m.values()].map(x => ({ malzeme: x.malzeme, birim: x.birim, miktar: Math.round(x.miktar * 1000) / 1000, tutar: tl(x.kurus), adet: x.adet }))
      .sort((a, b) => b.tutar - a.tutar),
  };
}

export function dogrulaTesellum(t) {
  const h = [];
  if (!t.santiye_id) h.push('Şantiye seçin.');
  if (!t.cari_id) h.push('Tedarikçi seçin.');
  if (!t.tarih) h.push('Tarih girin.');
  if (!String(t.malzeme || '').trim()) h.push('Malzeme adını yazın.');
  if (!(Number(t.miktar) > 0)) h.push('Miktar sıfırdan büyük olmalı.');
  if (t.cariye_yaz && !(Number(t.tutar) > 0)) h.push('Cariye yazmak için tutar girin.');
  return h;
}

/* Tutar boşsa miktar × birim fiyat */
export const tesellumTutari = t => t.tutar != null && t.tutar !== '' ? Number(t.tutar) : t.birim_fiyat != null && t.birim_fiyat !== '' ? Math.round(Number(t.miktar || 0) * Number(t.birim_fiyat) * 100) / 100 : null;

/* --- Banka hareketleri → cari --- */
const CARI_DISI = new Set(['kart_borcu', 'kisisel', 'maas', 'kisisel_borc']);

/* Cariye atanmayı bekleyen banka hareketleri (son N gün) */
export function dagitilacaklar(para, { bugun, gunSiniri = 30 } = {}) {
  return para.filter(p => !p.cari_id && !p.cari_yok && !CARI_DISI.has(p.ne_icin) && (!bugun || gun(bugun) - gun(p.tarih) <= gunSiniri))
    .sort((a, b) => String(b.tarih).localeCompare(String(a.tarih)));
}

/* Öneri: aynı karşı tarafa daha önce atanmış hareket varsa onun carisi ve şantiyesi; yoksa cari adında eşleşme */
export function bankaOneri(p, para, cariler) {
  const yon = p.kim === 'diger' && p.kime === 'siz' ? 'tahsilat' : 'odeme';
  const taraf = sade(p.taraf);
  if (taraf) {
    const once = para.filter(x => x.id !== p.id && x.cari_id && sade(x.taraf) === taraf).sort((a, b) => String(b.tarih).localeCompare(String(a.tarih)))[0];
    if (once) return { cari_id: once.cari_id, santiye_id: once.santiye_id, cari_yon: once.cari_yon || yon, neden: 'Aynı karşı tarafa daha önce bu cari seçilmiş.' };
    const kelime = taraf.split(' ').filter(k => k.length >= 3);
    let enIyi = null, puan = 0;
    for (const c of cariler) {
      const ad = sade(c.ad), p2 = kelime.filter(k => ad.includes(k)).length;
      if (p2 > puan) { puan = p2; enIyi = c; }
    }
    if (enIyi) return { cari_id: enIyi.id, santiye_id: null, cari_yon: yon, neden: 'Cari adı karşı taraf adıyla eşleşiyor.' };
  }
  return { cari_id: null, santiye_id: null, cari_yon: yon, neden: '' };
}

/* Aynı ödeme elle de girilmiş olabilir mi: aynı cari, aynı tutar, ±3 gün, elle girilmiş (kaynaksız) ödeme */
export function muhtemelMukerrer(p, hareketler, cariId = p.cari_id, gunFarki = 3) {
  if (!cariId) return [];
  return hareketler.filter(h => !h.kaynak && h.cari_id === cariId && (h.tur === 'odeme' || h.tur === 'pesin' || h.tur === 'tahsilat')
    && kurus(h.tutar) === kurus(p.tutar) && Math.abs(gun(h.tarih) - gun(p.tarih)) <= gunFarki);
}

/* --- Kart ve ek hesap faizi → şantiyelere harcama payına göre --- */
const ekstreFaizi = e => topla([e], x => x.gercek_faiz) + topla([e], x => x.gercek_kkdf) + topla([e], x => x.gercek_bsmv) + topla([e], x => x.gercek_ucret);
const kmhFaizi = k => kurus(k.tutar) + kurus(k.kkdf) + kurus(k.bsmv);

/* Kuruşu paylara göre böl; yuvarlama farkı en büyük paya eklenir */
function bol(toplamK, paylar) {
  const t = [...paylar.values()].reduce((a, b) => a + b, 0), m = new Map();
  if (!t) return m;
  let dagitilan = 0, enBuyuk = null;
  for (const [k, p] of paylar) { const v = Math.floor(toplamK * p / t); m.set(k, v); dagitilan += v; if (!enBuyuk || p > paylar.get(enBuyuk)) enBuyuk = k; }
  m.set(enBuyuk, m.get(enBuyuk) + toplamK - dagitilan);
  return m;
}

/* Sonuç: { satirlar: [{ kaynak, hesap_id, tarih, faiz, dagilim: [{santiye_id, tutar}] }], santiye: [{santiye_id, tutar}], dagitilamayan } */
export function faizDagilimi({ ekstreler = [], islemler = [], kmh = [] } = {}) {
  const sonuc = [], top = new Map();
  let dagitilamayan = 0;
  const ekle = (kaynak, hesap_id, tarih, faizK, paylar) => {
    const d = bol(faizK, paylar);
    if (!d.size) dagitilamayan += faizK;
    for (const [s, v] of d) top.set(s, (top.get(s) || 0) + v);
    sonuc.push({ kaynak, hesap_id, tarih, faiz: tl(faizK), dagilim: [...d].map(([santiye_id, v]) => ({ santiye_id, tutar: tl(v) })) });
  };
  const hesapEkstre = new Map();
  for (const e of ekstreler) { const l = hesapEkstre.get(e.hesap_id) || []; l.push(e); hesapEkstre.set(e.hesap_id, l); }
  for (const [hesap, l] of hesapEkstre) {
    l.sort((a, b) => String(a.kesim_tarihi).localeCompare(String(b.kesim_tarihi)));
    l.forEach((e, i) => {
      const f = ekstreFaizi(e);
      if (f <= 0) return;
      const bas = i ? gun(l[i - 1].kesim_tarihi) + 1 : gun(e.kesim_tarihi) - 30, bit = gun(e.kesim_tarihi);
      const paylar = new Map();
      for (const x of islemler) {
        if (x.hesap_id !== hesap || !x.santiye_id || Number(x.tutar) <= 0) continue;
        const g = gun(x.tarih);
        if (g >= bas && g <= bit) paylar.set(x.santiye_id, (paylar.get(x.santiye_id) || 0) + kurus(x.tutar));
      }
      ekle('kart', hesap, e.kesim_tarihi, f, paylar);
    });
  }
  for (const k of kmh.filter(x => x.tip === 'faiz')) {
    const f = kmhFaizi(k);
    if (f <= 0) continue;
    const bit = gun(k.tarih), bas = bit - 31, paylar = new Map();
    for (const x of kmh) {
      if (x.tip !== 'kullanim' || x.hesap_id !== k.hesap_id || !x.santiye_id) continue;
      const g = gun(x.tarih);
      if (g >= bas && g <= bit) paylar.set(x.santiye_id, (paylar.get(x.santiye_id) || 0) + kurus(x.tutar));
    }
    ekle('ek_hesap', k.hesap_id, k.tarih, f, paylar);
  }
  return {
    satirlar: sonuc.sort((a, b) => String(b.tarih).localeCompare(String(a.tarih))),
    santiye: [...top].map(([santiye_id, v]) => ({ santiye_id, tutar: tl(v) })).sort((a, b) => b.tutar - a.tutar),
    toplam: tl([...top.values()].reduce((a, b) => a + b, 0) + dagitilamayan), dagitilamayan: tl(dagitilamayan),
  };
}

/* --- Yapı denetim: firma ve şantiye başına sözleşme, ödenen, kalan --- */
export function ydOzet(liste, { santiyeId = '' } = {}) {
  const m = new Map();
  for (const y of liste.filter(x => !santiyeId || x.santiye_id === santiyeId)) {
    const k = y.santiye_id + '|' + y.cari_id + '|' + (y.zemin_iyilestirme ? 1 : 0);
    const x = m.get(k) || { santiye_id: y.santiye_id, cari_id: y.cari_id, zemin: !!y.zemin_iyilestirme, yibf: '', sozlesme: 0, odenen: 0, resmi: 0, gayriResmi: 0 };
    if (y.yibf_no) x.yibf = y.yibf_no;
    if (y.kayit_turu === 'sozlesme') x.sozlesme += kurus(y.tutar);
    else { x.odenen += kurus(y.tutar); if (y.fatura_turu === 'gayri_resmi') x.gayriResmi += kurus(y.tutar); else x.resmi += kurus(y.tutar); }
    m.set(k, x);
  }
  return [...m.values()].map(x => ({ ...x, sozlesme: tl(x.sozlesme), odenen: tl(x.odenen), resmi: tl(x.resmi), gayriResmi: tl(x.gayriResmi), kalan: tl(x.sozlesme - x.odenen) }));
}

/* --- Ortaklık: ortak giderden payına düşen, kendi cebinden ödediği, aldığı avans --- */
export function ortaklikHesabi(ortaklar, hareketler, cariler, santiyeId) {
  const l = ortaklar.filter(o => o.santiye_id === santiyeId);
  const gider = hareketler.filter(h => h.santiye_id === santiyeId && h.kategori && GIDER_TURLERI.has(h.tur) && (!h.kaynak || String(h.kaynak).startsWith('abonelik:')));
  const giderK = topla(gider);
  const payToplam = Math.round(l.reduce((t, o) => t + Number(o.pay) * 100, 0)) / 100;
  const ad = id => (cariler.find(c => c.id === id) || {}).ad || '';
  const satirlar = l.map(o => {
    const isim = sade(ad(o.cari_id));
    const odedigi = topla(hareketler.filter(h => h.santiye_id === santiyeId && (h.tur === 'odeme' || h.tur === 'pesin') && isim && sade(h.odeyen) === isim));
    const avans = topla(hareketler.filter(h => h.santiye_id === santiyeId && h.cari_id === o.cari_id && h.tur === 'odeme'));
    const payK = Math.round(giderK * Number(o.pay) / 100);
    return { ...o, ad: ad(o.cari_id), payTutar: tl(payK), odedigi: tl(odedigi), avans: tl(avans), fark: tl(odedigi - payK - avans) };
  });
  return { satirlar, gider: tl(giderK), payToplam, payUyari: l.length && payToplam !== 100 ? `Payların toplamı %${payToplam}; %100 olmalı.` : '' };
}

/* --- Sözleşme: bedel ile cariye yazılan iş (borç) karşılaştırması --- */
export function sozlesmeOzet(s, hareketler, bugun) {
  const l = hareketler.filter(h => h.cari_id === s.cari_id && (!s.santiye_id || h.santiye_id === s.santiye_id));
  const borc = topla(l.filter(h => h.tur === 'borc')), odenen = topla(l.filter(h => h.tur === 'odeme' || h.tur === 'pesin'));
  const bedel = s.bedel == null ? null : kurus(s.bedel);
  return {
    borc: tl(borc), odenen: tl(odenen), kalanBedel: bedel == null ? null : tl(bedel - borc),
    asim: bedel != null && bedel > 0 && borc > bedel, sureDoldu: !!(bugun && s.bitis && s.durum === 'aktif' && s.bitis < bugun),
  };
}

/* --- Sabit aylık ödemeler --- */
export const sonOdemeTarihi = (ay, gunNo) => { const [y, m] = ay.split('-').map(Number); return `${ay}-${String(Math.min(gunNo, ayinSonGunu(y, m))).padStart(2, '0')}`; };

/* Ayın kayıtlarını oluştur: aktif aboneliklerden o ay için henüz satırı olmayanlar */
export function abonelikAyiOlustur(abonelikler, odemeler, ay) {
  const var_ = new Set(odemeler.filter(o => o.donem === ay).map(o => o.abonelik_id));
  return abonelikler.filter(a => a.aktif !== false && !var_.has(a.id))
    .map(a => ({ abonelik_id: a.id, donem: ay, son_odeme: sonOdemeTarihi(ay, a.son_odeme_gunu || 25), tutar: a.tahmini_tutar ?? null }));
}

export function abonelikDurumu(abonelikler, odemeler, { bugun, gunSiniri = 3 } = {}) {
  const aktifId = new Set(abonelikler.filter(a => a.aktif !== false).map(a => a.id));
  const acik = odemeler.filter(o => !o.odendi && aktifId.has(o.abonelik_id));
  const k = o => gun(o.son_odeme) - gun(bugun);
  return {
    yaklasan: acik.filter(o => k(o) >= 0 && k(o) <= gunSiniri).sort((a, b) => a.son_odeme.localeCompare(b.son_odeme)),
    geciken: acik.filter(o => k(o) < 0).sort((a, b) => a.son_odeme.localeCompare(b.son_odeme)),
    buAyEksik: abonelikAyiOlustur(abonelikler, odemeler, String(bugun).slice(0, 7)).length,
    aylikTahmini: tl(topla(abonelikler.filter(a => a.aktif !== false), a => a.tahmini_tutar)),
    acikToplam: tl(topla(acik)),
  };
}
