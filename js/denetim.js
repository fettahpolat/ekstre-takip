/* Günlük denetim: verideki hataları ve bekleyen işleri kurallarla bulur. Saf fonksiyondur (ağ yok);
   panelde, Supabase "asistan" fonksiyonunda (her sabah Telegram raporu) ve yapay zekâ asistanının aracı olarak çalışır.
   Bulgu: { seviye: 'yuksek'|'orta'|'bilgi', konu, baslik, ayrinti, sayfa } */

import { miktarFarki } from './irsaliye.js';
import { MEVZUAT, nakitAsimlari, tevkifatKontrol, ciftBorcSuphesi } from './resmi.js';

const gun = t => Math.floor(Date.parse(String(t).slice(0, 10) + 'T00:00:00Z') / 864e5);
const isoGun = g => new Date(g * 864e5).toISOString().slice(0, 10);
const kurus = v => Math.round(Number(v || 0) * 100);
const tl = k => (k / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL';
const sade = s => String(s || '').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();

/* Kartın bugüne göre en son kesim tarihi (kesim günü ay sonunu aşarsa ayın son günü) */
export function sonKesim(kesimGunu, bugun) {
  const [y, m, d] = bugun.split('-').map(Number);
  const ay = (yy, mm) => { const son = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); return `${yy}-${String(mm).padStart(2, '0')}-${String(Math.min(kesimGunu, son)).padStart(2, '0')}`; };
  const bu = ay(y, m);
  if (d >= Math.min(kesimGunu, new Date(Date.UTC(y, m, 0)).getUTCDate())) return bu;
  return m === 1 ? ay(y - 1, 12) : ay(y, m - 1);
}

/* Hakedişte üç şüphe: sözleşme bedelini aşan toplam, iki kez yazılmış olabilecek metraj, aynı işte değişen birim fiyat. Tutarlar kuruştur.
   Aşım yalnız süren sözleşmede ve carinin bütün bedelleri biliniyorsa bakılır; şantiyesi yazılmamış sözleşme carinin bütün şantiyelerini kapsar.
   Götürü işte metraj hep 1 olduğu için tekrar ve fiyat karşılaştırılmaz. */
export function hakedisSuphesi(hakedisler, sozlesmeler) {
  const grupla = (l, anahtar) => { const m = new Map(); for (const x of l) { const a = JSON.stringify(anahtar(x)); if (!m.has(a)) m.set(a, []); m.get(a).push(x); } return [...m.values()]; };
  const sirali = [...hakedisler].sort((a, b) => String(a.tarih).localeCompare(String(b.tarih))), olculen = sirali.filter(h => h.birim !== 'goturu');
  const soz = sozlesmeler.filter(s => s.durum !== 'iptal' && s.cari_id), genel = new Set(soz.filter(s => !s.santiye_id).map(s => s.cari_id));
  const yer = x => [x.cari_id, genel.has(x.cari_id) ? '' : x.santiye_id];
  const asim = grupla(sirali, yer).map(l => {
    const s = soz.filter(x => JSON.stringify(yer(x)) === JSON.stringify(yer(l[0]))), bedel = s.reduce((t, x) => t + kurus(x.bedel), 0);
    return { kayitlar: l, bedel, yapilan: l.reduce((t, h) => t + Math.round(Number(h.metraj || 0) * kurus(h.birim_fiyat)), 0), gecerli: s.some(x => (x.durum || 'aktif') === 'aktif') && s.every(x => kurus(x.bedel) > 0) };
  }).filter(x => x.gecerli && x.yapilan > x.bedel).map(({ gecerli, ...x }) => x);
  const is = h => [h.santiye_id, h.cari_id, sade(h.kalem), h.birim];
  return { asim, tekrar: grupla(olculen, h => [...is(h), sade(h.blok), Number(h.metraj)]).filter(l => l.length > 1),
    fiyat: grupla(olculen, is).filter(l => new Set(l.map(h => kurus(h.birim_fiyat))).size > 1) };
}

export function denetle(v, bugun = new Date().toISOString().slice(0, 10)) {
  const b = [], ekle = (seviye, konu, baslik, ayrinti, sayfa) => b.push({ seviye, konu, baslik, ayrinti, sayfa });
  const bg = gun(bugun), hesapAdi = id => { const h = (v.hesaplar || []).find(x => x.id === id); return h ? `${h.banka} ${h.ad}${h.son4 ? ' •' + h.son4 : ''}` : 'Kart'; };

  // 1) Kesimi geçmiş ama ekstresi girilmemiş kartlar (kesimden 3 gün sonra uyarır; ekstre e-postası gecikebilir)
  for (const h of (v.hesaplar || []).filter(x => x.tur === 'kart' && x.aktif !== false && x.kesim_gunu)) {
    const k = sonKesim(h.kesim_gunu, bugun), donem = k.slice(0, 7);
    if (h.baslangic_donem && donem < h.baslangic_donem) continue;
    if (bg - gun(k) >= 3 && !(v.ekstreler || []).some(e => e.hesap_id === h.id && e.donem === donem))
      ekle('yuksek', 'ekstre', `${hesapAdi(h.id)}: ${donem} ekstresi girilmemiş`, `Kesim ${k.split('-').reverse().join('.')}. Ekstre girilmeden faiz ve son ödeme takibi eksik kalır.`, 'hesaplar');
  }
  // 2) Gelen kutusunda bekleyenler
  const bekleyen = (v.gelen_kutusu || []).filter(k => k.durum === 'onay_bekliyor');
  if (bekleyen.length) {
    const enEski = Math.min(...bekleyen.map(k => gun(k.olusturma || bugun)));
    ekle(bg - enEski > 3 ? 'orta' : 'bilgi', 'aktarim', `${bekleyen.length} kayıt onay bekliyor`, bg - enEski > 3 ? `En eskisi ${bg - enEski} gündür bekliyor.` : 'Aktarım sayfasından onaylayın.', 'aktarim');
  }
  // 3) Posta güvenliği
  const postalar = v.postalar || [];
  const yeniTehlike = postalar.filter(p => (p.seviye === 'tehlikeli' || p.seviye === 'engelli') && bg - gun(p.tarih || p.olusturma || bugun) <= 1);
  if (yeniTehlike.length) ekle('orta', 'posta', `Son 24 saatte ${yeniTehlike.length} tehlikeli posta karantinaya alındı`, yeniTehlike.slice(0, 3).map(p => `${p.gonderen_adres}: ${p.konu}`).join(' | '), 'posta');
  for (const p of postalar.filter(p => bg - gun(p.tarih || p.olusturma || bugun) <= 7 && (p.guvenlik?.nedenler || []).some(n => /IBAN/i.test(n))))
    ekle('yuksek', 'posta', `IBAN değişikliği bildiren posta: ${p.gonderen_adres}`, `"${p.konu}". Ödeme yapmadan önce kişiyi bildiğiniz numaradan arayıp teyit edin.`, 'posta');
  // 4) Mükerrer kart harcaması şüphesi (aynı kart, gün, tutar ve satıcı)
  const gor = new Map();
  for (const i of v.islemler || []) {
    const a = `${i.hesap_id}|${i.tarih}|${kurus(i.tutar)}|${sade(i.alici)}`;
    if (gor.has(a)) ekle('orta', 'mukerrer', `Mükerrer olabilir: ${i.alici} ${tl(kurus(i.tutar))}`, `${hesapAdi(i.hesap_id)}, ${String(i.tarih).split('-').reverse().join('.')} tarihinde aynı tutarda iki harcama var.`, 'hesaplar');
    else gor.set(a, i);
  }
  // 5) Germba harcaması ama şantiyeye bağlanmamış (son 60 gün)
  const bagsiz = (v.islemler || []).filter(i => i.sahip === 'germba' && !i.santiye_id && Number(i.tutar) > 0 && bg - gun(i.tarih) <= 60);
  if (bagsiz.length && (v.santiyeler || []).length)
    ekle('bilgi', 'santiye', `${bagsiz.length} Germba kart harcaması şantiyeye bağlı değil`, `Toplam ${tl(bagsiz.reduce((t, i) => t + kurus(i.tutar), 0))}. Bağlanmazsa şantiye maliyeti ve faiz payı eksik görünür.`, 'hesaplar');
  // 6) Cariye işten fazla ödenmiş (eksi kalan)
  const cari = new Map();
  for (const h of v.cari_hareketleri || []) {
    const a = `${h.santiye_id}|${h.cari_id}`, k = kurus(h.tutar);
    cari.set(a, (cari.get(a) || 0) + (h.tur === 'borc' ? k : h.tur === 'odeme' ? -k : 0));
  }
  for (const i of (v.islemler || []).filter(i => i.santiye_id && i.cari_id && i.cari_tur === 'odeme')) {
    const a = `${i.santiye_id}|${i.cari_id}`; cari.set(a, (cari.get(a) || 0) - kurus(i.tutar));
  }
  for (const [a, k] of cari) if (k < -100) {
    const [s, c] = a.split('|');
    const sa = (v.santiyeler || []).find(x => x.id === s)?.ad || '?', ca = (v.cariler || []).find(x => x.id === c)?.ad || '?';
    ekle('orta', 'cari', `${ca} (${sa}): işten ${tl(-k)} fazla ödenmiş görünüyor`, 'İş/mal kaydı eksik girilmiş olabilir veya fazla ödeme yapılmış.', 'cariler');
  }
  // 7) Belgesiz para hareketleri (son 30 gün)
  const belgesiz = (v.para_hareketleri || []).filter(h => !h.belge_id && h.nasil !== 'nakit' && bg - gun(h.tarih) <= 30);
  if (belgesiz.length) ekle('bilgi', 'belge', `${belgesiz.length} banka hareketinin dekontu yok`, 'Son 30 gün. Dekont eklenirse mutabakat ve itirazda kanıt olur.', 'hareketler');
  // 8) EDM fatura bildirimi gelmiş ama toplu indirme dosyası yüklenmemiş aylar. Ayın 1-5'i arasında geçen ay için yüksek öncelik.
  const ayBekleyen = new Map(), buAy = bugun.slice(0, 7);
  for (const f of (v.faturalar || []).filter(f => f.durum === 'bildirim')) {
    const ay = String(f.bildirim_tarihi || f.tarih || '').slice(0, 7);
    if (ay && ay < buAy) ayBekleyen.set(ay, (ayBekleyen.get(ay) || 0) + 1);
  }
  const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const ayAdi = a => `${AYLAR[Number(a.slice(5, 7)) - 1]} ${a.slice(0, 4)}`;
  const gecenAy = (([y, m]) => m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`)(bugun.split('-').map(Number));
  if (ayBekleyen.has(gecenAy))
    ekle(Number(bugun.slice(8, 10)) <= 5 ? 'yuksek' : 'orta', 'fatura', `${ayAdi(gecenAy)} faturalarını yükleyin (${ayBekleyen.get(gecenAy)} fatura)`,
      `EDM'den ${ayAdi(gecenAy)} ayının faturalarını toplu indirip (ZIP veya RAR) Faturalar sayfasından yükleyin; tutarlar okunup carilere işlensin.`, 'faturalar');
  const eski = [...ayBekleyen].filter(([a]) => a < gecenAy).sort((x, y) => y[0].localeCompare(x[0]));
  if (eski.length) ekle('bilgi', 'fatura', `${eski.reduce((t, [, n]) => t + n, 0)} eski faturanın dosyası yüklenmedi (${eski.length} ay)`,
    eski.slice(0, 6).map(([a, n]) => `${ayAdi(a)}: ${n}`).join(', ') + (eski.length > 6 ? ' …' : ''), 'faturalar');
  const islenmedi = (v.faturalar || []).filter(f => f.durum === 'dosya');
  if (islenmedi.length) ekle('bilgi', 'fatura', `${islenmedi.length} faturanın dosyası yüklendi, cariye işlenmedi`, 'Faturalar sayfasında şantiye ve cariyi seçip onaylayın.', 'faturalar');
  // 9) Asistanın bekleyen önerileri ve açık geliştirme istekleri
  const oneri = (v.asistan_onerileri || []).filter(o => o.durum === 'bekliyor');
  if (oneri.length) ekle('bilgi', 'asistan', `${oneri.length} asistan önerisi onay bekliyor`, oneri.slice(0, 3).map(o => o.baslik).join(' | '), 'asistan');
  const istek = (v.gelistirme_istekleri || []).filter(o => o.durum === 'acik');
  if (istek.length) ekle('bilgi', 'gelistirme', `${istek.length} açık geliştirme isteği`, istek.slice(0, 3).map(o => o.baslik).join(' | '), 'asistan');

  // 10) Puantaj ve yemek: son 7 günde işçi çalışmış ama yemek sayısı girilmemiş günler (yemek takibi kullanılıyorsa).
  //     Ayın ilk 5 gününde geçen ayın döküm hatırlatması.
  const puantaj = (v.puantaj || []).filter(p => Number(p.yevmiye || 0) > 0), yemek = v.yemek_kayitlari || [];
  if (yemek.length) {
    const eksik = [...new Set(puantaj.filter(p => bg - gun(p.tarih) >= 1 && bg - gun(p.tarih) <= 7 && !yemek.some(y => y.santiye_id === p.santiye_id && y.tarih === p.tarih)).map(p => p.tarih))].sort();
    if (eksik.length) ekle('bilgi', 'yemek', `${eksik.length} iş gününde yemek sayısı girilmemiş`, eksik.map(t => t.split('-').reverse().join('.')).join(', '), 'puantaj');
  }
  if (Number(bugun.slice(8, 10)) <= 5) {
    const pGun = puantaj.filter(p => String(p.tarih).startsWith(gecenAy)).reduce((t, p) => t + Number(p.yevmiye), 0);
    const yAdet = yemek.filter(y => String(y.tarih).startsWith(gecenAy)).reduce((t, y) => t + Number(y.adet || 0), 0);
    if (pGun || yAdet) ekle('bilgi', 'puantaj', `${ayAdi(gecenAy)} puantaj ve yemek dökümü hazır`,
      [pGun ? `${String(pGun).replace('.', ',')} yevmiye` : null, yAdet ? `${yAdet} öğün yemek` : null].filter(Boolean).join(', ') + '. Puantaj ve yemek sayfasından yazdırabilirsiniz.', 'puantaj');
  }

  // 11) Asgari ücret bordrosu: ay bitiminden 10 gün geçmiş, hâlâ "bekliyor" (SGK ve maaş ödemesi ayın 10'u civarına kadar beklenir)
  const ayBitis = a => { const [y, m] = a.split('-').map(Number); return gun(new Date(Date.UTC(y, m, 0)).toISOString()); };
  const bordroBekleyen = (v.bordro || []).filter(x => x.durum !== 'odendi' && /^\d{4}-\d{2}$/.test(x.ay || '') && bg - ayBitis(x.ay) > 10);
  if (bordroBekleyen.length) ekle('orta', 'bordro', `${bordroBekleyen.length} kişinin asgari ücreti ödenmedi görünüyor`,
    [...new Set(bordroBekleyen.map(x => x.ay))].sort().join(', ') + ' bordrosunda ödeme işaretlenmemiş. Ödendiyse Asgari bordro sayfasında "Ödendi" deyin; taşeron carisinden kendiliğinden düşer.', 'bordro');

  // 12) Virman: son 30 günde Germba yerine bir ortak veya çalışan ödemiş; Germba o kişiye borçlu
  const virman = new Map();
  for (const h of (v.cari_hareketleri || []).filter(x => (x.tur === 'odeme' || x.tur === 'pesin') && x.odeyen && sade(x.odeyen) !== 'germba' && bg - gun(x.tarih) >= 0 && bg - gun(x.tarih) <= 30))
    virman.set(h.odeyen.trim(), (virman.get(h.odeyen.trim()) || 0) + kurus(h.tutar));
  if (virman.size) ekle('bilgi', 'virman', `Son 30 günde ${virman.size} kişi Germba adına ödeme yaptı`,
    [...virman].map(([k, t]) => `${k}: ${tl(t)}`).join(' | ') + '. Bu tutarlar kişiye iade edilecek (virman). Ortak gider sayfasında toplamı görünür.', 'ortakGider');

  // 13) Personelin veya yevmiyeli taşeron ekibinin geçen ayki yevmiyesi puantajda var ama cariye işlenmemiş (götürü taşeronun ekibi hakedişin içindedir)
  const ekip = new Map((v.isciler || []).filter(i => { const c = (v.cariler || []).find(x => x.id === i.cari_id); return i.cari_id && !(c?.tur === 'taseron' && c.calisma !== 'yevmiye'); }).map(i => [i.id, i.cari_id]));
  if (ekip.size) {
    const gecen = (() => { const [y, m] = bugun.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; })();
    const grup = new Set(puantaj.filter(p => ekip.has(p.isci_id) && String(p.tarih).startsWith(gecen)).map(p => `yevmiye:${p.santiye_id}:${ekip.get(p.isci_id)}:${gecen}`));
    const yok = [...grup].filter(k => !(v.cari_hareketleri || []).some(h => h.kaynak === k));
    if (yok.length) ekle('orta', 'yevmiye', `${yok.length} carinin ${gecen} yevmiyesi işlenmedi`, 'Bize bağlı personeli Personel ay sonu, yevmiyeli taşeronu Taşeron hakediş ve yevmiye sayfasından işleyin.', 'personel');
  }

  // 14) Son 30 günün ortak giderlerinde fatura türü (resmi / gayri resmi / slip) boş; KDV listesi ve resmi raporlar için gerekli
  const turusuz = (v.cari_hareketleri || []).filter(h => h.kategori && !h.kaynak && !h.fatura_turu && bg - gun(h.tarih) >= 0 && bg - gun(h.tarih) <= 30);
  if (turusuz.length) ekle('bilgi', 'gider', `${turusuz.length} ortak gider kaydında fatura türü seçilmemiş`, 'Resmi, gayri resmi veya slip olarak işaretlenmezse masraf listesine doğru girmez.', 'ortakGider');

  // 15) Verdiğimiz çekler: vadesi 7 gün içinde veya geçmiş, hâlâ "portföyde" (bankadan ödendi işaretlenmemiş). Hesapta karşılığı bulunmalı.
  const tarihYaz = t => String(t).slice(0, 10).split('-').reverse().join('.');
  const cekler = (v.cekler || []).filter(c => c.durum === 'portfoy');
  const verilen = cekler.filter(c => c.yon === 'verilen' && gun(c.vade) - bg <= 7);
  if (verilen.length) {
    const gecmis = verilen.filter(c => gun(c.vade) < bg);
    ekle(gecmis.length ? 'yuksek' : 'orta', 'cek', `${verilen.length} verilen çekin vadesi ${gecmis.length ? 'geldi veya geçti' : 'bu hafta'}: toplam ${tl(verilen.reduce((t, c) => t + kurus(c.tutar), 0))}`,
      verilen.slice(0, 5).map(c => `${tarihYaz(c.vade)} ${tl(kurus(c.tutar))}`).join(' | ') + '. Bankada karşılığı olsun; ödenince Çek takibi sayfasında "Bankadan ödendi" deyin.', 'cekler');
  }
  // 16) Aldığımız çekler: vadesi gelmiş, hâlâ portföyde (bankaya tahsile verilmedi veya ciro edilmedi)
  const alinan = cekler.filter(c => c.yon === 'alinan' && gun(c.vade) <= bg);
  if (alinan.length) ekle('orta', 'cek', `${alinan.length} alınan çekin vadesi geldi, tahsil edilmedi görünüyor`,
    `Toplam ${tl(alinan.reduce((t, c) => t + kurus(c.tutar), 0))}. Tahsil edildiyse veya ciro edildiyse Çek takibi sayfasında işaretleyin.`, 'cekler');
  // 17) Vergi ve SGK: vadesi 5 gün içinde veya geçmiş, ödenmemiş (7440 yapılandırma ayın 25'i, 6183 tecil ay sonu)
  const vergi = (v.vergi_odemeleri || []).filter(x => !x.odendi && gun(x.vade) - bg <= 5);
  if (vergi.length) {
    const gecen = vergi.filter(x => gun(x.vade) < bg);
    const ad = { sgk_prim: 'SGK prim', kdv_tevkifat: 'KDV tevkifatı', kdv: 'KDV', muhtasar: 'Muhtasar', gecici: 'Geçici vergi', yapilandirma_7440: '7440 yapılandırma', tecil_6183: '6183 tecil', diger: 'Vergi' };
    ekle(gecen.length ? 'yuksek' : 'orta', 'vergi', gecen.length ? `${gecen.length} vergi / SGK ödemesinin vadesi geçti` : `${vergi.length} vergi / SGK ödemesinin vadesi yaklaşıyor`,
      vergi.slice(0, 5).map(x => `${ad[x.tur] || 'Vergi'} ${tarihYaz(x.vade)} ${tl(kurus(x.ana_tutar) + kurus(x.gecikme) + kurus(x.komisyon))}`).join(' | ') + (gecen.length ? '. Yapılandırma taksidi gecikirse yapılandırma bozulabilir.' : ''), 'vergi');
  }
  // 18) Daire satışı ve malik taksitleri: vadesi geçmiş, ödenmemiş
  const daireVar = new Set((v.daireler || []).map(d => d.id));
  const geciken = (v.taksitler || []).filter(t => !t.odendi && daireVar.has(t.daire_id) && gun(t.vade) < bg);
  if (geciken.length) ekle('orta', 'daire', `${geciken.length} daire taksiti vadesinde ödenmedi`,
    `Toplam ${tl(geciken.reduce((t, x) => t + kurus(x.tutar), 0))}. En eskisi ${tarihYaz(geciken.map(x => x.vade).sort()[0])}. Ödendiyse Daire satışı sayfasında işaretleyin.`, 'daireler');

  // 19) Sabit aylık ödemeler (elektrik, su, kira...): son ödeme 3 gün içinde veya geçmiş, ödenmemiş
  const aktifAbone = new Map((v.abonelikler || []).filter(a => a.aktif !== false).map(a => [a.id, a]));
  const abone = (v.abonelik_odemeleri || []).filter(o => !o.odendi && aktifAbone.has(o.abonelik_id) && gun(o.son_odeme) - bg <= 3);
  if (abone.length) {
    const gecen = abone.filter(o => gun(o.son_odeme) < bg);
    ekle(gecen.length ? 'orta' : 'bilgi', 'aylik', gecen.length ? `${gecen.length} sabit ödemenin son günü geçti` : `${abone.length} sabit ödemenin son günü yaklaşıyor`,
      abone.slice(0, 5).map(o => `${aktifAbone.get(o.abonelik_id).ad} ${tarihYaz(o.son_odeme)}${o.tutar ? ' ' + tl(kurus(o.tutar)) : ''}`).join(' | ') + '. Ödenince Sabit aylık ödemeler sayfasında işaretleyin.', 'aylik');
  }
  // 20) 10 günlük masraf listesi: dönem bittiyse muhasebeciye gönderilecek liste hazır; slip satırlarında KDV oranı eksikse uyar
  const masrafSatiri = h => h.kategori && ['pesin', 'borc', 'odeme'].includes(h.tur) && !h.kaynak && h.fatura_turu !== 'gayri_resmi';
  const [yy, mm, dd] = bugun.split('-').map(Number);
  const donemBit = dd <= 3 ? isoGun(gun(`${yy}-${String(mm).padStart(2, '0')}-01`) - 1) : dd >= 11 && dd <= 13 ? `${bugun.slice(0, 8)}10` : dd >= 21 && dd <= 23 ? `${bugun.slice(0, 8)}20` : '';
  if (donemBit) {
    const sg = Number(donemBit.slice(8)), basG = sg <= 10 ? 1 : sg <= 20 ? 11 : 21, bas = `${donemBit.slice(0, 8)}${String(basG).padStart(2, '0')}`;
    const l = (v.cari_hareketleri || []).filter(h => masrafSatiri(h) && h.kdv_orani != null && h.tarih >= bas && h.tarih <= donemBit);
    if (l.length) ekle('bilgi', 'masraf', `${tarihYaz(bas)}-${tarihYaz(donemBit)} masraf listesi hazır: ${l.length} fiş, ${tl(l.reduce((t, h) => t + kurus(h.tutar), 0))}`,
      'Masraf listesi sayfasından Excel olarak indirip muhasebeciye gönderebilirsiniz.', 'masraf');
  }
  const kdvsiz = (v.cari_hareketleri || []).filter(h => masrafSatiri(h) && h.fatura_turu === 'slip' && h.kdv_orani == null && bg - gun(h.tarih) >= 0 && bg - gun(h.tarih) <= 30);
  if (kdvsiz.length) ekle('bilgi', 'masraf', `${kdvsiz.length} slip / fiş kaydında KDV oranı girilmemiş`, 'KDV oranı (%1, %10, %20) girilmezse masraf listesine girmez.', 'masraf');
  // 21) Son 30 günün banka hareketlerinden cariye atanmamış olanlar (kart borcu, maaş, kişisel hariç)
  const cariDisi = new Set(['kart_borcu', 'kisisel', 'maas', 'kisisel_borc']);
  const atanmamis = (v.para_hareketleri || []).filter(p => !p.cari_id && !p.cari_yok && !cariDisi.has(p.ne_icin) && bg - gun(p.tarih) >= 0 && bg - gun(p.tarih) <= 30);
  if (atanmamis.length) ekle('bilgi', 'banka', `${atanmamis.length} banka hareketi henüz bir cariye atanmadı`,
    `Toplam ${tl(atanmamis.reduce((t, p) => t + kurus(p.tutar), 0))}. Banka hareketlerini cariye at sayfasında cari ve şantiye seçin; cariye ait değilse "cariye ait değil" deyin.`, 'bankaDagitim');
  // 22) Malzeme tesellüm: 30 günü geçti, faturası bağlanmadı
  const tesFaturasiz = (v.tesellum || []).filter(t => !t.fatura_id && bg - gun(t.tarih) >= 30);
  if (tesFaturasiz.length) ekle('bilgi', 'tesellum', `${tesFaturasiz.length} malzeme tesellümünün faturası 30 günü geçti, gelmedi`,
    tesFaturasiz.slice(0, 5).map(t => `${tarihYaz(t.tarih)} ${t.malzeme}`).join(' | ') + '. Tedarikçiden faturayı isteyin.', 'tesellum');

  // 23) Cari defteri (016): ücreti girilmemiş yevmiye / maaş satırları ve yanlış yazılmış tarih (1900 gibi)
  const cariAd = id => (v.cariler || []).find(c => c.id === id)?.ad || '?';
  const ucretsiz = (v.cari_hareketleri || []).filter(h => h.tur === 'borc' && (h.kategori === 'Yevmiye' || h.kategori === 'Maaş') && !(Number(h.tutar) > 0));
  if (ucretsiz.length) ekle('orta', 'defter', `${ucretsiz.length} yevmiye / maaş satırında ücret girilmemiş`,
    ucretsiz.slice(0, 5).map(h => `${cariAd(h.cari_id)} ${h.donem || tarihYaz(h.tarih)}`).join(' | ') + '. Ücret girilmezse carinin alacağı eksik görünür.', 'yevmiye');
  const eskiTarih = (v.cari_hareketleri || []).filter(h => h.tarih && h.tarih < '2000-01-01');
  if (eskiTarih.length) ekle('yuksek', 'defter', `${eskiTarih.length} cari satırının tarihi yanlış (2000 öncesi)`,
    eskiTarih.slice(0, 5).map(h => `${cariAd(h.cari_id)} ${tarihYaz(h.tarih)} ${tl(kurus(h.tutar))}`).join(' | ') + '. Excel\'de tarih yazılmadan sayı girilince 1900 yılı çıkar; cari defterinden düzeltin.', 'cariler');

  // 24) Şantiye SGK dosyası (018): biten inşaatın ilişiksizlik belgesi, geçerliliği biten belge
  const santAd = id => (v.santiyeler || []).find(s => s.id === id)?.ad || '?';
  const iliskisiz = (v.sgk_dosyalari || []).filter(d => d.durum === 'bitti');
  if (iliskisiz.length) ekle('orta', 'sgk', `${iliskisiz.length} biten inşaatın SGK ilişiksizlik belgesi alınmadı`,
    iliskisiz.slice(0, 5).map(d => `${santAd(d.santiye_id)}: ${d.ad}`).join(' | ') + '. Şantiyenin SGK dosyası sekmesinden takip edin.', 'santiyeler');
  const gecerlilik = (v.santiye_belgeleri || []).filter(b => b.gecerlilik && gun(b.gecerlilik) - bg <= 15);
  if (gecerlilik.length) ekle(gecerlilik.some(b => gun(b.gecerlilik) < bg) ? 'orta' : 'bilgi', 'sgk', `${gecerlilik.length} şantiye belgesinin geçerliliği doldu veya dolmak üzere`,
    gecerlilik.slice(0, 5).map(b => `${santAd(b.santiye_id)} ${tarihYaz(b.gecerlilik)}`).join(' | ') + '. Belgeyi yenileyip şantiyenin SGK dosyasına yükleyin.', 'santiyeler');

  // 25) Ay kapanışı (019): en az bir ay kapatmış şantiyede, biteli 10 günü geçmiş önceki ay açık kaldıysa
  const oncekiAy = isoGun(gun(bugun.slice(0, 7) + '-01') - 1).slice(0, 7), kapanis = v.ay_kapanislari || [];
  const acikAy = Number(bugun.slice(8, 10)) <= 10 ? [] : [...new Set(kapanis.map(k => k.santiye_id))].filter(id => !kapanis.some(k => k.santiye_id === id && k.ay === oncekiAy)
    && (v.cari_hareketleri || []).some(h => h.santiye_id === id && String(h.tarih).startsWith(oncekiAy)));
  if (acikAy.length) ekle('bilgi', 'kapanis', `${acikAy.length} şantiyede ${oncekiAy} ayı kapatılmadı`, acikAy.map(santAd).join(', ') + '. Şantiyenin Ay kapanışı sekmesinden eksikleri tamamlayıp kapatın.', 'santiyeler');

  // 26) Cariye işlenmiş faturanın tutarı ile caride yazan tutar tutmuyor (payın biri silinmiş veya tutar elle değişmiş olabilir)
  const yazilan = new Map();
  for (const h of v.cari_hareketleri || []) if (h.fatura_id) yazilan.set(h.fatura_id, (yazilan.get(h.fatura_id) || 0) + kurus(h.tutar));
  const tutmayan = (v.faturalar || []).filter(f => f.durum === 'islendi' && f.odenecek != null && (yazilan.get(f.id) || 0) + kurus(f.is_karsiligi) !== kurus(f.odenecek));
  if (tutmayan.length) ekle('orta', 'fatura', `${tutmayan.length} faturanın tutarı caridekiyle tutmuyor`,
    tutmayan.slice(0, 5).map(f => `${f.fatura_no}: fatura ${tl(kurus(f.odenecek))}, caride ${tl(yazilan.get(f.id) || 0)}`).join(' | '), 'faturalar');

  // 28) Aynı mal hem tesellümle hem faturayla borç yazılmış olabilir: cariye yazılan tesellüm, 45 gün içinde aynı firmanın işlenmiş faturası, aralarında bağ yok
  const cift = (v.tesellum || []).filter(t => t.cariye_yaz && !t.fatura_id && Number(t.tutar) > 0 && (v.faturalar || []).some(f => f.yon === 'gelen' && f.durum === 'islendi' && f.cari_id === t.cari_id && f.tarih && gun(f.tarih) >= gun(t.tarih) && gun(f.tarih) - gun(t.tarih) <= 45));
  if (cift.length) ekle('orta', 'tesellum', `${cift.length} teslimat hem irsaliyeyle hem faturayla borç yazılmış olabilir`,
    cift.slice(0, 5).map(t => `${cariAd(t.cari_id)} ${tarihYaz(t.tarih)} ${t.malzeme} ${tl(kurus(t.tutar))}`).join(' | ') + '. Faturası geldiyse Malzeme tesellüm sayfasından faturasını seçin; borç bire iner.', 'tesellum');
  // 29) Faturadaki miktar sahada teslim alınandan %1'den fazla
  const eksikMal = (v.faturalar || []).filter(f => f.yon === 'gelen' && f.satirlar?.length).flatMap(f => { const bagli = (v.tesellum || []).filter(t => t.fatura_id === f.id); return bagli.length ? miktarFarki(f, bagli).filter(x => x.yuzde > 1).map(x => ({ f, x })) : []; });
  if (eksikMal.length) ekle('orta', 'tesellum', `${eksikMal.length} faturada sahada alınandan fazla miktar yazıyor`,
    eksikMal.slice(0, 5).map(({ f, x }) => `${f.karsi_unvan || cariAd(f.cari_id)} ${f.fatura_no}: faturada ${x.faturada}, sahada ${x.sahada} ${x.birim}`).join(' | ') + '. Eksik irsaliye girilmemişse firmadan fark faturası veya iade isteyin.', 'faturalar');

  // 30) Nakit sınırı: son 30 günde aynı gün aynı kişiyle sınırı aşan nakit; bildirim süresi açıkken acildir
  const nakit = nakitAsimlari((v.cari_hareketleri || []).filter(h => bg - gun(h.tarih) <= 30), { bugun });
  if (nakit.length) ekle(nakit.some(x => x.bildirilebilir) ? 'yuksek' : 'orta', 'nakit', `${nakit.length} nakit işlem ${tl(kurus(MEVZUAT.nakitSiniri))} sınırını aşıyor`,
    nakit.slice(0, 5).map(x => `${x.cari_id ? cariAd(x.cari_id) : x.alan} ${tarihYaz(x.tarih)}: ${tl(kurus(x.toplam))}${x.bildirilebilir ? ` (cezasız bildirim ${tarihYaz(x.bildirimSon)} gününe kadar)` : ''}`).join(' | ') + '. Mali müşavire haber verin; böyle ödemeleri bankadan yapın.', 'resmi');
  // 31) Taşeronun hakedişi caride yazılıyken faturası da tam borç yazılmış
  const ciftIs = ciftBorcSuphesi(v.cari_hareketleri || [], v.faturalar || []);
  if (ciftIs.length) ekle('orta', 'fatura', `${ciftIs.length} taşeron faturası aynı işi ikinci kez borç yazmış olabilir`,
    ciftIs.slice(0, 5).map(f => `${cariAd(f.cari_id)} ${f.fatura_no}: ${tl(kurus(f.odenecek))}`).join(' | ') + '. Fatura caride yazılı işinse carideki fatura satırını silip Faturalar > Ayrıntı\'dan yeniden işleyin.', 'faturalar');
  // 32) Tevkifatı unutulmuş olabilecek faturalar (son 60 gün)
  const tevk = tevkifatKontrol(v.faturalar || [], v.cariler || []).filter(x => x.fatura.tarih && bg - gun(x.fatura.tarih) <= 60);
  if (tevk.length) ekle('orta', 'fatura', `${tevk.length} faturada KDV tevkifatı görünmüyor`, tevk.slice(0, 5).map(x => `${x.fatura.karsi_unvan || cariAd(x.fatura.cari_id)} ${x.fatura.fatura_no}: ${x.tur} ${x.pay}/10`).join(' | ') + '. Ödemeden önce mali müşavire sorun.', 'resmi');
  // 33) Yeni yılda eski yılın sınır ve cezaları
  if (Number(bugun.slice(0, 4)) > MEVZUAT.yil && v.cari_hareketleri?.length) ekle('bilgi', 'mevzuat', `Nakit sınırı ve ceza tutarları ${MEVZUAT.yil} yılına ait`, 'Yeni yılın rakamlarını mali müşavirden alıp güncelletin.', 'resmi');

  // 34) SGK'sız görünen, bize bağlı aktif personel
  const sgksiz = (v.isciler || []).filter(i => i.aktif !== false && i.sgkli === false);
  if (sgksiz.length) ekle('bilgi', 'sgk', `${sgksiz.length} çalışan SGK'sız görünüyor`, 'Tespitte kişi başı ceza ve iş kazasında masraf riski var. İşe girişlerini mali müşavirle bildirin.', 'personel');

  // 35-37) Hakediş: sözleşme bedeli aşılmış; aynı metraj iki kez, birim fiyat değişmiş (son kaydı 60 günden yeni olanlar)
  const hs = hakedisSuphesi(v.hakedisler || [], v.sozlesmeler || []), yeniMi = l => bg - gun(l.at(-1).tarih) <= 60, isAdi = h => `${cariAd(h.cari_id)} ${h.kalem}${h.blok ? ' ' + h.blok : ''}`;
  if (hs.asim.length) ekle('orta', 'hakedis', `${hs.asim.length} taşeronun hakedişi sözleşme bedelini aştı`,
    hs.asim.slice(0, 5).map(x => `${cariAd(x.kayitlar[0].cari_id)}: sözleşme ${tl(x.bedel)}, hakediş ${tl(x.yapilan)}, fazlası ${tl(x.yapilan - x.bedel)}`).join(' | ') + '. Ek iş yapıldıysa ek sözleşme girin; yapılmadıysa ödemeden önce hakedişleri kontrol edin.', 'sozlesmeler');
  const tekrarHk = hs.tekrar.filter(yeniMi);
  if (tekrarHk.length) ekle('orta', 'hakedis', `${tekrarHk.length} hakediş iki kez yazılmış olabilir`,
    tekrarHk.slice(0, 5).map(l => `${isAdi(l[0])}: ${Number(l[0].metraj).toLocaleString('tr-TR')} ${l[0].birim}, ${l.slice(-3).map(h => tarihYaz(h.tarih)).join(' ve ')}`).join(' | ') + '. İkisi ayrı yerse blok alanına katı da yazın (örneğin A 2. kat), uyarı kalkar.', 'taseron');
  const fiyatHk = hs.fiyat.filter(yeniMi);
  if (fiyatHk.length) ekle('bilgi', 'hakedis', `${fiyatHk.length} işte hakediş birim fiyatı değişmiş`,
    fiyatHk.slice(0, 5).map(l => { const f = l.map(h => kurus(h.birim_fiyat)), son = f.at(-1), once = f.findLast(x => x !== son); return `${cariAd(l[0].cari_id)} ${l[0].kalem}: ${tl(once)} iken ${tl(son)}`; }).join(' | ') + '. Zam kararlaştırıldıysa sorun yok; değilse sözleşmedeki fiyata bakın.', 'taseron');

  // 27) Yedek: 30 günden uzun süredir (veya hiç) alınmamış. Ayarlar okunmadıysa susar.
  if (v.ayarlar && (v.cari_hareketleri?.length || v.belgeler?.length || v.faturalar?.length)) {
    const son = v.ayarlar.find(a => a.anahtar === 'son_yedek')?.deger?.tarih, gecen = son ? bg - gun(son) : null;
    if (!son || gecen > 30) ekle('orta', 'yedek', son ? `Son yedek ${gecen} gün önce alındı` : 'Henüz yedek alınmadı', 'Ayarlar sayfasında "Tam yedek indir" ile kayıtları ve dosyaları bilgisayarınıza indirin.', 'ayarlar');
  }

  const sira = { yuksek: 0, orta: 1, bilgi: 2 };
  return b.sort((x, y) => sira[x.seviye] - sira[y.seviye]);
}

/* Telegram / e-posta için düz metin rapor */
export function denetimMetni(bulgular, bugun) {
  if (!bulgular.length) return `✅ Günlük denetim (${bugun.split('-').reverse().join('.')}): sorun bulunmadı.`;
  const isaret = { yuksek: '🔴', orta: '🟠', bilgi: 'ℹ️' };
  return [`🧾 Günlük denetim (${bugun.split('-').reverse().join('.')}): ${bulgular.length} bulgu`, ...bulgular.slice(0, 25).map(x => `${isaret[x.seviye]} ${x.baslik}${x.ayrinti ? '\n   ' + x.ayrinti : ''}`),
    bulgular.length > 25 ? `… ve ${bulgular.length - 25} bulgu daha (panelde Asistan sayfası)` : ''].filter(Boolean).join('\n');
}
