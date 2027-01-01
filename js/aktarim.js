// Gelen kutusu: dosya, metin, sohbet dışa aktarması ve Excel satırlarını tek bir kapıdan alır.
// Her gelen şey bir satır olur ve tam bir durumda görünür (onay_bekliyor, islendi, islenemedi, mukerrer, ilgisiz).
// c = { S: depo (store.js), veri: yüklü veri, bugun: 'YYYY-AA-GG' }; testlerde depo yerine sahte depo verilir.
import { tekTutar } from './sohbet.js';
import * as E from './engine.js';
import * as B from './belge.js';
import { sadelestir } from './belge.js';
import { SINIFLAR, BELGE_TURU } from './belge-sinif.js';

const kucuk = s => String(s ?? '').trim().toLocaleLowerCase('tr');

/* Dosyayı arşive yazar; aynı özetli dosya varsa ikinci kopya saklanmaz */
export async function belgeKaydet(c, d, { belge_turu = 'dekont', tarih, donem = null, hesap_id = null } = {}) {
  const tur = B.turBul(d.ad, d.mime);
  if (!tur) throw new Error('Desteklenmeyen dosya türü');
  if (d.buffer.byteLength > B.ENCOK) throw new Error('Dosya 15 MB sınırından büyük');
  const ozet = await B.ozet(d.buffer);
  const var_ = c.veri.belgeler.find(b => b.ozet === ozet);
  if (var_) return { belge: var_, yeni: false };
  const yol = B.arsivYolu(await c.S.dosyaKoku(), tarih || c.bugun, ozet, d.ad);
  const blob = new Blob([d.buffer], { type: tur });
  let kurye = null;   // kurye açıksa dosya doğrudan Drive'a gider; kurye o an çalışmazsa belge kaybolmasın diye Supabase'de bekler
  if (c.S.kuryeAcik?.()) try { kurye = await c.S.kuryeKoy({ blob, ad: d.ad, tur, ozet, klasor: ['Belgeler', ...yol.split('/').slice(-3, -1)] }); } catch { /* aşağıda depoya yazılır */ }
  if (!kurye) await c.S.dosyaYaz(yol, blob);
  const simdi = new Date().toISOString(), yer = kurye ? { kurye: true, drive_id: kurye, drive_tarihi: simdi, depodan_silindi: simdi } : {};
  try {
    const [belge] = await c.S.ekle('belgeler', { yol, ad: d.ad, tur, boyut: d.buffer.byteLength, ozet, belge_turu, donem, hesap_id, ...yer });
    c.veri.belgeler.push(belge);
    return { belge, yeni: true };
  } catch (e) { try { if (!kurye) await c.S.dosyaSil(yol); } catch { /* yetim dosya kalırsa arşiv ekranından silinir */ } throw e; }
}

async function kutuyaYaz(c, satir) {
  const [k] = await c.S.ekle('gelen_kutusu', satir);
  c.veri.gelen_kutusu.push(k);
  return k;
}

/* dosyalar: [{ad, mime, buffer, ek?, beklenen?}]; ek: mesajdan gelen ipuçları {metin, gonderen, mesaj_zamani, tarih_ipucu, tutar_ipucu, neden, mesaj_ozeti} */
export async function dosyalariAl(c, dosyalar, yontem) {
  const sonuc = [];
  for (const d of dosyalar) {
    const taban = { yontem, tur: 'dosya', dosya_adi: d.ad, ...(d.ek ? { metin: d.ek.metin, gonderen: d.ek.gonderen, mesaj_zamani: d.ek.mesaj_zamani, tarih_ipucu: d.ek.tarih_ipucu, tutar_ipucu: d.ek.tutar_ipucu } : {}) };
    let satir;
    try {
      const tur = B.turBul(d.ad, d.mime);
      if (!tur) satir = { ...taban, durum: 'islenemedi', neden: B.uzanti(d.ad) ? `Desteklenmeyen dosya türü (.${B.uzanti(d.ad)})` : 'Dosya türü anlaşılamadı' };
      else if (!d.buffer.byteLength) satir = { ...taban, durum: 'islenemedi', neden: 'Dosya boş' };
      else if (d.buffer.byteLength > B.ENCOK) satir = { ...taban, durum: 'islenemedi', neden: 'Dosya 15 MB sınırından büyük' };
      else {
        const ozet = await B.ozet(d.buffer);
        const var_ = c.veri.belgeler.find(b => b.ozet === ozet);
        const taslak = { ...(d.ek?.mesaj_ozeti ? { mesaj_ozeti: d.ek.mesaj_ozeti } : {}), ...(d.beklenen ? { beklenen: d.beklenen } : {}), ...(SINIFLAR[d.sinif] ? { sinif_elle: d.sinif } : {}) };
        if (var_) {
          const bekliyor = c.veri.gelen_kutusu.some(g => g.belge_id === var_.id && g.durum === 'onay_bekliyor' && g.taslak?.ekstre);
          if (!bekliyor) taslak.tekrar = true;
          const ek = Object.keys(taslak).length ? { taslak } : {};
          const neden = `Aynı dosya daha önce geldi (${var_.ad}, ${(var_.olusturma || '').slice(0, 10)})${bekliyor ? '; onayı aşağıda bekliyor' : ''}`;
          satir = { ...taban, ...ek, durum: 'mukerrer', neden, belge_id: var_.id, ozet };
        } else {
          const { belge } = await belgeKaydet(c, d, { tarih: d.ek?.tarih_ipucu, belge_turu: BELGE_TURU[d.sinif || d.beklenen] || 'dekont' });
          const ek = Object.keys(taslak).length ? { taslak } : {};
          satir = { ...taban, ...ek, durum: 'onay_bekliyor', neden: d.ek?.neden || null, belge_id: belge.id, ozet };
        }
      }
    } catch (e) { satir = { ...taban, durum: 'islenemedi', neden: 'Kaydedilemedi: ' + e.message }; }
    const k = await kutuyaYaz(c, satir);
    sonuc.push({ ad: d.ad, durum: k.durum, neden: k.neden, belge_id: k.belge_id || null, tekrar: !!k.taslak?.tekrar });
  }
  return sonuc;
}

/* Sohbet dosyasından mesaj listesi: önizleme için; hiçbir şey kaydetmez.
   Varsayılan seçim: tutarı veya eki olan mesajlar. */
export function sohbetOnizle(metin) {
  return E.sohbetAyikla(metin).map((m, i) => {
    const ekler = E.ekAdlari(m.metin), tutarlar = E.tutarBul(m.metin);
    return { ...m, no: i, ekler, tutarlar, secili: tutarlar.length > 0 || ekler.length > 0 };
  });
}
export async function mesajOzeti(m) { return B.ozet(`${m.tarih}|${m.saat}|${m.gonderen}|${m.metin}`); }

/* mesajlar: sohbetOnizle çıktısı (secili alanı kullanıcıca düzenlenmiş). ekDeposu(adlar) -> Map(ad -> {ad, mime, buffer}).
   sohbetAdi verilirse sohbetin TAMAMI "sohbet_mesajlari"na yazılır (arama ve gezinme için); seçilenler ayrıca gelen kutusuna da düşer.
   sohbetAdi yoksa eski davranış: seçilmeyen mesajın içeriği saklanmaz, yalnız "ilgisiz" işareti tutulur. */
export async function mesajlariAl(c, mesajlar, yontem, ekDeposu = async () => new Map(), sohbetAdi = null) {
  let atlanan = 0, eklenen = 0, ilgisiz = 0;
  const kutuBilinen = new Set(c.veri.gelen_kutusu.flatMap(x => [x.ozet, x.taslak?.mesaj_ozeti]).filter(Boolean));   // gelen kutusuna daha önce alınanlar
  const sohbetBilinen = sohbetAdi ? await c.S.sohbetOzetleri(sohbetAdi) : new Set();                               // bu sohbette daha önce saklananlar
  const secilenEkler = [...new Set(mesajlar.filter(m => m.secili).flatMap(m => m.ekler || []))];
  const depo = secilenEkler.length ? await ekDeposu(secilenEkler) : new Map();
  const sayac = new Map(), sohbetSatirlari = [];
  for (const m of mesajlar) {
    const taban = await mesajOzeti(m), n = sayac.get(taban) || 0; sayac.set(taban, n + 1);
    const oz = n ? `${taban}#${n}` : taban;   // aynı dakikada gönderilen aynı metinler ayrı mesajdır
    if (sohbetAdi ? sohbetBilinen.has(oz) : kutuBilinen.has(oz)) { atlanan++; continue; }
    const kutudaVar = kutuBilinen.has(oz);   // sohbet modunda: eski (sohbet saklaması öncesi) içe aktarmadan gelen kutusunda zaten olabilir
    kutuBilinen.add(oz); sohbetBilinen.add(oz);
    const tutarlar = E.tutarBul(m.metin), ekler = m.ekler || [];
    let satir = null;
    if (sohbetAdi) {
      satir = { sohbet: sohbetAdi, tarih: m.tarih, saat: m.saat || null, gonderen: m.gonderen || '—', metin: m.metin, ek_adi: ekler[0] || null, tutar: tekTutar(tutarlar), ara: sadelestir(`${m.gonderen} ${m.metin}`), ozet: oz, belge_id: null };
      sohbetSatirlari.push(satir);
    }
    if (!m.secili) { if (!sohbetAdi) await kutuyaYaz(c, { yontem, tur: 'metin', durum: 'ilgisiz', ozet: oz }); ilgisiz++; continue; }   // içerik gelen kutusuna alınmaz
    if (kutudaVar) continue;   // gelen kutusunda zaten var: ikinci kez onaya düşmesin
    const ipucu = { metin: m.metin, gonderen: m.gonderen, mesaj_zamani: `${m.tarih} ${m.saat}`, tarih_ipucu: E.tarihBul(m.metin) || m.tarih,
      tutar_ipucu: tutarlar.length === 1 ? tutarlar[0] : null, neden: tutarlar.length > 1 ? 'Birden çok tutar var: ' + tutarlar.join(', ') : null };
    const bulunan = ekler.map(a => depo.get(a)).filter(Boolean), yok = ekler.filter(a => !depo.get(a));
    if (bulunan.length) {
      const r = await dosyalariAl(c, bulunan.map(d => ({ ...d, ek: { ...ipucu, mesaj_ozeti: oz } })), yontem);
      if (satir) satir.belge_id = r.find(x => x.belge_id)?.belge_id || null;
      eklenen += bulunan.length;
      for (const a of yok) { await kutuyaYaz(c, { yontem, tur: 'metin', durum: 'islenemedi', neden: `Ek dosya sohbet dosyasında yok: ${a}`, metin: m.metin, gonderen: m.gonderen, mesaj_zamani: ipucu.mesaj_zamani, ozet: oz + ':' + a }); eklenen++; }
    } else {
      await kutuyaYaz(c, { yontem, tur: 'metin', durum: ekler.length ? 'islenemedi' : 'onay_bekliyor', ozet: oz, ...ipucu,
        neden: ekler.length ? `Ek dosya sohbet dosyasında yok: ${ekler.join(', ')}` : ipucu.neden });
      eklenen++;
    }
  }
  if (sohbetSatirlari.length) await c.S.sohbetEkle(sohbetSatirlari);
  const tarihler = sohbetSatirlari.map(x => x.tarih).sort();
  return { eklenen, ilgisiz, atlanan, sohbetEklenen: sohbetSatirlari.length, ilk: tarihler[0] || null, son: tarihler.at(-1) || null, gonderenler: [...new Set(sohbetSatirlari.map(x => x.gonderen))] };
}

/* Yapıştırılan metin: WhatsApp biçimindeyse mesajlara ayrılır, değilse tek satır olur */
export function yapistirmaOnizle(metin) {
  const m = sohbetOnizle(metin);
  if (m.length) return m;
  const t = String(metin).trim();
  if (!t) return [];
  const tutarlar = E.tutarBul(t);
  return [{ no: 0, tarih: E.tarihBul(t), saat: null, gonderen: null, metin: t, ekler: [], tutarlar, secili: true }];
}
export async function yapistirmaAl(c, mesajlar) {
  // Yapıştırmada gönderen ve zaman bilgisi yoksa uydurulmaz
  let eklenen = 0, atlanan = 0;
  const bilinen = new Set(c.veri.gelen_kutusu.map(x => x.ozet).filter(Boolean));
  for (const m of mesajlar) {
    const oz = await mesajOzeti({ tarih: m.tarih || '', saat: m.saat || '', gonderen: m.gonderen || '', metin: m.metin });
    if (bilinen.has(oz)) { atlanan++; continue; }
    bilinen.add(oz);
    if (!m.secili) { await kutuyaYaz(c, { yontem: 'yapistir', tur: 'metin', durum: 'ilgisiz', ozet: oz }); continue; }
    const tutarlar = E.tutarBul(m.metin);
    await kutuyaYaz(c, { yontem: 'yapistir', tur: 'metin', durum: 'onay_bekliyor', ozet: oz, metin: m.metin, gonderen: m.gonderen || null,
      mesaj_zamani: m.tarih && m.saat ? `${m.tarih} ${m.saat}` : null, tarih_ipucu: E.tarihBul(m.metin) || m.tarih || null,
      tutar_ipucu: tutarlar.length === 1 ? tutarlar[0] : null, neden: tutarlar.length > 1 ? 'Birden çok tutar var: ' + tutarlar.join(', ') : null });
    eklenen++;
  }
  return { eklenen, atlanan };
}

/* Excel önizlemesi onaylandıktan sonra: hareketleri yazar, her satırı gelen kutusunda "işlendi" gösterir.
   Şüpheli satırlar kaydedilmez; taslakla birlikte "mükerrer şüphesi" olarak kutuda bekler. */
export async function excelAktar(c, onizleme, dekontlar = []) {
  if (onizleme.hatalar.length) throw new Error('Dosyada hata varken içe aktarılamaz.');
  const ad2d = new Map(dekontlar.map(d => [kucuk(d.ad), d])), uyarilar = [];
  const belgeBul = async s => {
    if (!s.ekAd) return null;
    const d = ad2d.get(kucuk(s.ekAd));
    if (!d) { uyarilar.push(`Satır ${s.satir}: "${s.ekAd}" dosyası seçilmedi; hareket dekontsuz kaydedildi`); return null; }
    try { return (await belgeKaydet(c, d, { tarih: s.hareket.tarih })).belge.id; }
    catch (e) { uyarilar.push(`Satır ${s.satir}: dekont kaydedilemedi (${e.message})`); return null; }
  };
  const hazir = [];
  for (const s of onizleme.hazir) hazir.push({ s, belge_id: await belgeBul(s) });
  const eklenen = hazir.length ? await c.S.ekle('para_hareketleri', hazir.map(({ s, belge_id }) => ({ ...s.hareket, belge_id }))) : [];
  c.veri.para_hareketleri.push(...eklenen);
  for (let i = 0; i < eklenen.length; i++) {
    const { s, belge_id } = hazir[i];
    await kutuyaYaz(c, { yontem: 'excel', tur: 'satir', durum: 'islendi', hareket_id: eklenen[i].id, belge_id, tarih_ipucu: s.hareket.tarih, tutar_ipucu: s.hareket.tutar, metin: s.wp || null });
  }
  for (const s of onizleme.supheli) {
    await kutuyaYaz(c, { yontem: 'excel', tur: 'satir', durum: 'mukerrer', neden: `Satır ${s.satir}: ${s.neden}`, taslak: s.hareket, belge_id: await belgeBul(s), tarih_ipucu: s.hareket.tarih, tutar_ipucu: s.hareket.tutar, metin: s.wp || null });
  }
  return { eklenen: eklenen.length, supheli: onizleme.supheli.length, atlanan: onizleme.atlanan.length, uyarilar };
}

/* Gelen kutusu satırından para hareketi formu için başlangıç değerleri (hiçbiri kendiliğinden kaydedilmez) */
export function hareketOnDegeri(satir, bugun) {
  const t = satir.taslak || {};
  const hareketTaslagi = t.mesaj_ozeti || t.oneri || t.okuma || t.okuma_hata || t.tekrar || t.beklenen ? {} : t;   // Excel satırında taslak hareketin kendisidir
  const oneri = Object.fromEntries(Object.entries(t.oneri || {}).filter(([, v]) => v !== null && v !== undefined));   // okunamayan alan boş kalır
  return { tarih: satir.tarih_ipucu || bugun, tutar: satir.tutar_ipucu ?? null, aciklama: satir.metin ? String(satir.metin).slice(0, 300) : null, belge_id: satir.belge_id || null, yontem: satir.yontem, ...hareketTaslagi, ...oneri };
}
export const durumSayilari = (kutu = []) => {
  const s = Object.fromEntries(Object.keys(E.GELEN_DURUMLAR).map(k => [k, 0]));
  for (const k of kutu) s[k.durum] = (s[k.durum] || 0) + 1;
  return { ...s, toplam: kutu.length };
};
