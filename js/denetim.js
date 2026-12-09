/* Günlük denetim: verideki hataları ve bekleyen işleri kurallarla bulur. Saf fonksiyondur (ağ yok);
   panelde, Supabase "asistan" fonksiyonunda (her sabah Telegram raporu) ve yapay zekâ asistanının aracı olarak çalışır.
   Bulgu: { seviye: 'yuksek'|'orta'|'bilgi', konu, baslik, ayrinti, sayfa } */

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
    ekle('orta', 'cari', `${ca} (${sa}): işten ${tl(-k)} fazla ödenmiş görünüyor`, 'İş/mal kaydı eksik girilmiş olabilir veya fazla ödeme yapılmış.', 'santiyeler');
  }
  // 7) Belgesiz para hareketleri (son 30 gün)
  const belgesiz = (v.para_hareketleri || []).filter(h => !h.belge_id && h.nasil !== 'nakit' && bg - gun(h.tarih) <= 30);
  if (belgesiz.length) ekle('bilgi', 'belge', `${belgesiz.length} banka hareketinin dekontu yok`, 'Son 30 gün. Dekont eklenirse mutabakat ve itirazda kanıt olur.', 'hareketler');
  // 8) Asistanın bekleyen önerileri ve açık geliştirme istekleri
  const oneri = (v.asistan_onerileri || []).filter(o => o.durum === 'bekliyor');
  if (oneri.length) ekle('bilgi', 'asistan', `${oneri.length} asistan önerisi onay bekliyor`, oneri.slice(0, 3).map(o => o.baslik).join(' | '), 'asistan');
  const istek = (v.gelistirme_istekleri || []).filter(o => o.durum === 'acik');
  if (istek.length) ekle('bilgi', 'gelistirme', `${istek.length} açık geliştirme isteği`, istek.slice(0, 3).map(o => o.baslik).join(' | '), 'asistan');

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
