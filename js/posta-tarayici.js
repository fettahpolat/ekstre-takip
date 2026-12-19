/* E-posta tarayıcı çekirdeği: IMAP'ten yeni postaları alır, güvenliğini inceler, tehlikeliyi karantinaya taşır,
   muhasebe eklerini (PDF/resim) belge arşivine ve gelen kutusuna (onay için) koyar.
   Supabase fonksiyonunda çalışır; testte sahte IMAP sunucusu ve bellek içi veritabanı ile denenir.
   Bağımlılıklar dışarıdan verilir: { imap (ImapFlow örneği), ayristir (PostalMime.parse), db, hesap, kullanici } */
import { postaAnaliz, karantinaMi, htmldenMetin, uzanti, ekRiski } from './posta-analiz.js';
import { htmlTemizle, htmldenDuzMetin, gonderimDenetle, filtreUygula, adresCoz, adresYaz, kacir } from './posta-kutu.js';

export const KARANTINA = 'Karantina';
const TURLER = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };   // gelen kutusunda okunabilen türler
const ENCOK_EK = 15 * 1024 * 1024, ENCOK_POSTA = 25 * 1024 * 1024;
// Depolama anahtarı Türkçe harf, boşluk ve özel karakter kabul etmez; özgün ad tabloda ayrıca durur.
const CEVIR = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U' };
export const anahtarAdi = ad => String(ad || '').normalize('NFC').replace(/[çğıöşüÇĞİÖŞÜ]/g, c => CEVIR[c])
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+(\.[A-Za-z0-9]+)$/, '$1')
  .replace(/^[._]+/, '').slice(-80) || 'dosya';

async function sha256(veri) {
  const b = await crypto.subtle.digest('SHA-256', typeof veri === 'string' ? new TextEncoder().encode(veri) : veri);
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const baytlar = c => c instanceof Uint8Array ? c : new Uint8Array(c instanceof ArrayBuffer ? c : (c?.buffer ? c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength) : new ArrayBuffer(0)));
const basliklar = parsed => Object.fromEntries((parsed.headers || []).map(h => [h.key, h.value]));
const temizAd = ad => String(ad || 'ek').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120);

/* Karantina klasörünün tam adı (cPanel/Dovecot'ta genelde "INBOX.Karantina"); yoksa oluşturur */
export async function karantinaKlasoru(imap) {
  const liste = await imap.list();
  const var_ = liste.find(k => k.name === KARANTINA || k.path.endsWith('.' + KARANTINA) || k.path.endsWith('/' + KARANTINA));
  if (var_) return var_.path;
  const gelen = liste.find(k => k.path.toUpperCase() === 'INBOX');
  const ayrac = gelen?.delimiter || '.';
  const yol = liste.some(k => k.path.toUpperCase().startsWith('INBOX' + ayrac)) || ayrac === '.' ? `INBOX${ayrac}${KARANTINA}` : KARANTINA;
  try { await imap.mailboxCreate(yol); } catch (e) { if (!/exist/i.test(e.message || '')) throw e; }
  return yol;
}

/* Gönderilmiş postalar klasörü: sunucunun işaretlediği \Sent klasörü, yoksa adından tanınır, o da yoksa "INBOX.Sent" oluşturulur */
export async function gonderilenKlasoru(imap, { olustur = true } = {}) {
  const liste = await imap.list();
  const var_ = liste.find(k => k.specialUse === '\\Sent') || liste.find(k => /(^|[./])(sent|sent items|sent messages|gönderilmiş öğeler|gönderilmiş|gonderilmis|gönderilen)$/i.test(k.path));
  if (var_) return var_.path;
  if (!olustur) return null;
  const ayrac = liste.find(k => k.path.toUpperCase() === 'INBOX')?.delimiter || '.';
  const yol = ayrac === '.' || liste.some(k => k.path.toUpperCase().startsWith('INBOX' + ayrac)) ? `INBOX${ayrac}Sent` : 'Sent';
  try { await imap.mailboxCreate(yol); } catch (e) { if (!/exist/i.test(e.message || '')) throw e; }
  return yol;
}
const icerikBas = a => String(a || '').replace(/^<|>$/g, '');
const satirIci = a => !!(a.contentId && (a.disposition === 'inline' || a.related) && /^image\//i.test(a.mimeType || ''));
// Konuşma başlıkları (017): eski veritabanında sütun yoksa fonksiyon bunları atıp yeniden dener (vtBagdastir)
const basliklar017 = p => ({ cc: (p.cc || []).map(x => x.address).filter(Boolean).join(', ').slice(0, 500) || null,
  yanit_kimligi: p.inReplyTo ? String(p.inReplyTo).slice(0, 500) : null, referanslar: p.references ? String(p.references).slice(-2000) : null });

/* Tek postayı inceler ve kaydeder. Döner: { satir, belgeler: n, karantina: bool }
   gonderilen: true ise posta bizim gönderdiğimizdir (Gönderilmiş klasörü): güvenlik puanı, karantina ve muhasebe arşivi uygulanmaz. */
export async function postaIsle({ imap, ayristir, db, hesap, kullanici, kurallar, klasor, uid, uidvalidity, kaynak, karantinaYolu, virusSorgu, gonderilen = false }) {
  const ozet = await sha256(kaynak);
  if (await db.postaVar(hesap, ozet)) return { atlandi: true };
  const p = await ayristir(kaynak);
  const ekler = (p.attachments || []).map(a => ({ ad: temizAd(a.filename), tur: a.mimeType || '', boyut: baytlar(a.content).byteLength, ilkBaytlar: baytlar(a.content).slice(0, 64), icerik: baytlar(a.content), satir_ici: satirIci(a) }));
  const metin = p.text || htmldenMetin(p.html || '');
  // İsteğe bağlı virüs veritabanı sorgusu: yalnız dosyanın SHA-256 özeti gönderilir, dosyanın kendisi gönderilmez
  for (const e of ekler) {
    e.sha256 = await sha256(e.icerik);
    if (virusSorgu && e.boyut > 0) { try { e.virus = await virusSorgu(e.sha256); } catch { e.virus = null; } }
  }
  const a = postaAnaliz({ gonderen: { ad: p.from?.name, adres: p.from?.address }, yanitla: p.replyTo?.[0]?.address, konu: p.subject, metin, html: p.html || '', basliklar: basliklar(p),
    ekler: ekler.map(e => ({ ...e, icerik: e.boyut <= ENCOK_EK ? e.icerik : undefined })) }, gonderilen ? { ...kurallar, guvenilir: [hesap] } : kurallar);
  if (gonderilen) { a.seviye = 'temiz'; a.puan = 0; a.nedenler = []; }

  // Muhasebe ekleri: yalnız posta tehlikeli/engelli değilse ve ek güvenliyse arşive girer
  const ekKayit = [];
  let belgeSayisi = 0;
  for (let i = 0; i < ekler.length; i++) {
    const e = ekler[i], r = a.ekler[i], kayit = { ad: r.ad, tur: r.tur, boyut: r.boyut, risk: r.risk, neden: r.neden, belge_id: null, virus: e.virus ? { zararli: e.virus.zararli || 0, toplam: e.virus.toplam || 0 } : undefined };
    if (e.satir_ici) kayit.satir_ici = true;
    const uz = uzanti(r.ad);
    if (r.muhasebe && !gonderilen && !e.satir_ici && !karantinaMi(a) && e.boyut > 0 && e.boyut <= ENCOK_EK) {
      const dOzet = e.sha256;
      let belge = await db.belgeBul(dOzet);
      if (!belge) {
        const tarih = (p.date ? new Date(p.date) : new Date()).toISOString();
        const yol = `${kullanici}/${tarih.slice(0, 4)}/${tarih.slice(5, 7)}/${dOzet.slice(0, 16)}-${anahtarAdi(r.ad)}`;
        const tur = TURLER[uz] || (uz === 'xml' ? 'application/xml' : r.tur || 'application/octet-stream');
        await db.dosyaYaz(yol, e.icerik, tur);
        belge = await db.belgeEkle({ user_id: kullanici, yol, ad: r.ad, tur, boyut: e.boyut, ozet: dOzet, belge_turu: TURLER[uz] ? 'dekont' : 'diger' });
        belgeSayisi++;
        if (TURLER[uz]) await db.kutuEkle({ user_id: kullanici, yontem: 'eposta', tur: 'dosya', durum: 'onay_bekliyor', dosya_adi: r.ad, belge_id: belge.id, ozet: dOzet,
          gonderen: p.from?.address || null, mesaj_zamani: p.date || null, neden: `E-posta: ${String(p.subject || '').slice(0, 120)}` });
      }
      kayit.belge_id = belge.id;
    }
    ekKayit.push(kayit);
  }

  let hedefKlasor = klasor, hedefUid = uid;
  const karantina = !gonderilen && karantinaMi(a) && klasor !== karantinaYolu;
  if (karantina) {
    const r = await imap.messageMove(String(uid), karantinaYolu, { uid: true });
    hedefKlasor = karantinaYolu; hedefUid = r?.uidMap?.get?.(uid) ?? null;
  }
  const satir = {
    user_id: kullanici, hesap, klasor: hedefKlasor, uidvalidity: hedefKlasor === klasor ? uidvalidity : null, uid: hedefUid, ozet,
    mesaj_kimligi: p.messageId || null, tarih: p.date ? new Date(p.date).toISOString() : null,
    gonderen_ad: p.from?.name || null, gonderen_adres: p.from?.address || null, alici: (p.to || []).map(x => x.address).filter(Boolean).join(', ').slice(0, 500) || null,
    konu: String(p.subject || '').slice(0, 500), onizleme: metin.replace(/\s+/g, ' ').trim().slice(0, 300), boyut: kaynak.byteLength ?? kaynak.length,
    ekler: ekKayit, seviye: a.seviye, kategori: a.kategori,
    guvenlik: { puan: a.puan, nedenler: a.nedenler, spf: a.spf, dkim: a.dkim, dmarc: a.dmarc, spam: a.spam, guvenilir: !!a.guvenilir, karantina: karantina || klasor === karantinaYolu },
    ...basliklar017(p),
  };
  if (gonderilen) Object.assign(satir, { gonderildi: true, okundu: true });
  else if (!karantina && kurallar?.filtreler?.length) Object.assign(satir, filtreUygula({ ...satir, etiketler: [] }, kurallar.filtreler));   // kullanıcı filtreleri
  await db.postaEkle(satir);
  return { satir, belgeler: belgeSayisi, karantina };
}

/* Yeni postaları tarar. durum: { uidvalidity, son_uid } (ayarlar tablosunda saklanır). enCok: bir çalışmada işlenecek posta sayısı.
   Gönderilmiş klasörü de aynı yolla taranır (telefondan gönderilenler de görünsün): klasor, durumAnahtari ve gonderilen: true verilir. */
export async function tara({ imap, ayristir, db, hesap, kullanici, kurallar = {}, enCok = 30, ilkGun = 30, virusSorgu, klasor = 'INBOX', durumAnahtari = 'posta_durum', gonderilen = false }) {
  const ozet = { yeni: 0, karantina: 0, belge: 0, atlanan: 0, hata: [] };
  const karantinaYolu = gonderilen ? null : await karantinaKlasoru(imap);
  const kilit = await imap.getMailboxLock(klasor);
  try {
    const kutu = imap.mailbox, uidvalidity = Number(kutu.uidValidity);
    const durum = (await db.ayarOku(durumAnahtari)) || {};
    const ilk = durum.uidvalidity !== uidvalidity;
    let uidler = ilk
      ? await imap.search({ since: new Date(Date.now() - ilkGun * 864e5) }, { uid: true })
      : await imap.search({ uid: `${(durum.son_uid || 0) + 1}:*` }, { uid: true });
    uidler = (uidler || []).map(Number).filter(u => ilk || u > (durum.son_uid || 0)).sort((x, y) => x - y);
    let son = ilk ? 0 : durum.son_uid || 0;
    for (const uid of uidler.slice(0, enCok)) {
      try {
        const m = await imap.fetchOne(String(uid), { size: true }, { uid: true });
        if (m?.size > ENCOK_POSTA) { ozet.hata.push(`UID ${uid}: posta çok büyük (${Math.round(m.size / 1048576)} MB), atlandı`); son = uid; continue; }
        const d = await imap.download(String(uid), undefined, { uid: true });
        const parcalar = []; for await (const c of d.content) parcalar.push(c);
        const kaynak = new Uint8Array(parcalar.reduce((t, c) => t + c.length, 0)); let o = 0; for (const c of parcalar) { kaynak.set(c, o); o += c.length; }
        const r = await postaIsle({ imap, ayristir, db, hesap, kullanici, kurallar, klasor, uid, uidvalidity, kaynak, karantinaYolu, virusSorgu, gonderilen });
        if (r.atlandi) ozet.atlanan++; else { ozet.yeni++; ozet.belge += r.belgeler; if (r.karantina) ozet.karantina++; }
      } catch (e) {
        // Hatalı posta bir sonraki taramada yeniden denenir; 3 kez olmazsa atlanır (kuyruğu tıkamasın diye)
        const deneme = durum.hata_uid === uid ? (durum.hata_sayisi || 0) + 1 : 1;
        ozet.hata.push(`UID ${uid}: ${e.message}${deneme >= 3 ? ' (3. deneme, atlandı)' : ''}`);
        if (deneme < 3) { await db.ayarYaz(durumAnahtari, { uidvalidity, son_uid: son, son_tarama: new Date().toISOString(), hata_uid: uid, hata_sayisi: deneme }); break; }
      }
      son = Math.max(son, uid);
      await db.ayarYaz(durumAnahtari, { uidvalidity, son_uid: son, son_tarama: new Date().toISOString() });
    }
    if (!uidler.length) await db.ayarYaz(durumAnahtari, { uidvalidity, son_uid: son, son_tarama: new Date().toISOString() });
    ozet.kalan = Math.max(0, uidler.length - enCok);
  } finally { kilit.release(); }
  return ozet;
}

/* Geçmiş taraması için arama ölçütü: gönderen adresinde/adında veya konuda geçen sözcükler (IMAP SEARCH alt dize eşleşmesi).
   Örnek: { gonderen: ['edm'], konu: ['e-Fatura', 'e-Arşiv'] }  →  FROM edm OR SUBJECT e-Fatura OR SUBJECT e-Arşiv */
export function aramaOlcutu({ gonderen = [], konu = [] } = {}) {
  const parcalar = [...gonderen.filter(Boolean).map(x => ({ from: String(x) })), ...konu.filter(Boolean).map(x => ({ subject: String(x) }))];
  if (!parcalar.length) throw new Error('Arama için en az bir gönderen veya konu sözcüğü gerekli.');
  return parcalar.length === 1 ? parcalar[0] : { or: parcalar };
}

/* Yalnız okur: ölçüte uyan postaların sayısı, tarih aralığı ve son örnekleri (hiçbir şey kaydetmez, taşımaz). */
export async function ara({ imap, olcut, klasor = 'INBOX', ornek = 15 }) {
  const kilit = await imap.getMailboxLock(klasor);
  try {
    const uidler = ((await imap.search(aramaOlcutu(olcut), { uid: true })) || []).map(Number).sort((x, y) => x - y);
    const secilen = uidler.slice(-ornek);
    const ornekler = [];
    if (secilen.length) for await (const m of imap.fetch(secilen.join(','), { envelope: true, size: true }, { uid: true }))
      ornekler.push({ uid: Number(m.uid), tarih: m.envelope?.date ? new Date(m.envelope.date).toISOString().slice(0, 10) : null,
        gonderen: m.envelope?.from?.[0]?.address || '', konu: String(m.envelope?.subject || '').slice(0, 120), boyut: m.size });
    return { klasor, sayi: uidler.length, en_eski_uid: uidler[0] ?? null, en_yeni_uid: uidler.at(-1) ?? null, ornekler: ornekler.sort((x, y) => y.uid - x.uid) };
  } finally { kilit.release(); }
}

/* Geçmişe doğru tarama: ölçüte uyan postaları yeniden eskiye, her çağrıda en çok `enCok` tane işler.
   Konum ayarlar 'posta_gecmis' içinde tutulur; aynı ölçütle yeniden çağrılınca kaldığı yerden devam eder.
   Daha önce işlenmiş posta özetinden tanınır ve atlanır; hatalı posta kaydedilip geçilir (sırayı tıkamaz). */
export async function gecmisTara({ imap, ayristir, db, hesap, kullanici, kurallar = {}, olcut, klasor = 'INBOX', enCok = 25, bastan = false }) {
  const ozet = { yeni: 0, karantina: 0, belge: 0, atlanan: 0, hata: [] };
  const karantinaYolu = await karantinaKlasoru(imap);
  const kilit = await imap.getMailboxLock(klasor);
  try {
    const uidvalidity = Number(imap.mailbox.uidValidity), anahtar = JSON.stringify({ klasor, olcut });
    const d = (await db.ayarOku('posta_gecmis')) || {};
    const durum = !bastan && d.anahtar === anahtar && d.uidvalidity === uidvalidity ? d : { anahtar, uidvalidity, alt: null, hatali: [] };
    const tum = ((await imap.search(aramaOlcutu(olcut), { uid: true })) || []).map(Number).sort((x, y) => y - x);
    const sira = tum.filter(u => durum.alt == null || u < durum.alt);
    let alt = durum.alt; const hatali = [...(durum.hatali || [])];
    for (const uid of sira.slice(0, enCok)) {
      try {
        const m = await imap.fetchOne(String(uid), { size: true }, { uid: true });
        if (m?.size > ENCOK_POSTA) { ozet.hata.push(`UID ${uid}: posta çok büyük, atlandı`); hatali.push(uid); }
        else {
          const dl = await imap.download(String(uid), undefined, { uid: true });
          const parcalar = []; for await (const c of dl.content) parcalar.push(c);
          const kaynak = new Uint8Array(parcalar.reduce((t, c) => t + c.length, 0)); let o = 0; for (const c of parcalar) { kaynak.set(c, o); o += c.length; }
          const r = await postaIsle({ imap, ayristir, db, hesap, kullanici, kurallar, klasor, uid, uidvalidity, kaynak, karantinaYolu });
          if (r.atlandi) ozet.atlanan++; else { ozet.yeni++; ozet.belge += r.belgeler; if (r.karantina) ozet.karantina++; }
        }
      } catch (e) { ozet.hata.push(`UID ${uid}: ${e.message}`); hatali.push(uid); }
      alt = uid;
      await db.ayarYaz('posta_gecmis', { anahtar, uidvalidity, alt, hatali: hatali.slice(-200), son: new Date().toISOString() });
    }
    ozet.toplam = tum.length; ozet.kalan = Math.max(0, sira.length - enCok); ozet.bitti = ozet.kalan === 0;
  } finally { kilit.release(); }
  return ozet;
}

/* Postanın tamamını indirir (getir, ek, kaynak ve iletme ortak kullanır) */
async function indir(imap, klasor, uid) {
  const kilit = await imap.getMailboxLock(klasor);
  try {
    const d = await imap.download(String(uid), undefined, { uid: true });
    if (!d) throw new Error('Posta sunucuda bulunamadı (silinmiş veya taşınmış olabilir). "Şimdi tara" ile yenileyin.');
    const parcalar = []; for await (const c of d.content) parcalar.push(c);
    const kaynak = new Uint8Array(parcalar.reduce((t, c) => t + c.length, 0)); let o = 0; for (const c of parcalar) { kaynak.set(c, o); o += c.length; }
    return kaynak;
  } finally { kilit.release(); }
}
export const base64 = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export const base64Coz = s => { const t = atob(String(s || '')); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
const ENCOK_GOMULU = 2 * 1024 * 1024, ENCOK_GOMULU_TOPLAM = 8 * 1024 * 1024, ENCOK_HTML = 3 * 1024 * 1024;

/* Postayı gösterilecek biçimde getirir: temizlenmiş HTML (satır içi resimler gömülü), düz metin, başlıklar, ek listesi.
   HTML panelde betik çalıştırmayan bir çerçevede gösterilir; uzak resimler kullanıcı izin verene kadar yüklenmez. */
export async function getir({ imap, ayristir, klasor, uid }) {
  const kaynak = await indir(imap, klasor, uid);
  const p = await ayristir(kaynak);
  const cid = {}; let gomulu = 0;
  for (const a of p.attachments || []) {
    const b = baytlar(a.content);
    if (a.contentId && /^image\//i.test(a.mimeType || '') && b.length <= ENCOK_GOMULU && gomulu + b.length <= ENCOK_GOMULU_TOPLAM) {
      cid[icerikBas(a.contentId)] = `data:${a.mimeType};base64,${base64(b)}`; gomulu += b.length;
    }
  }
  const t = p.html ? htmlTemizle(p.html, { cid }) : null;
  const metin = (p.text && p.text.trim()) ? p.text : htmldenMetin(p.html || '');
  const kisi = x => x?.address ? { ad: x.name || '', adres: String(x.address).toLowerCase() } : null;
  return {
    html: t ? t.html.slice(0, ENCOK_HTML) : null, kesildi: !!t && t.html.length > ENCOK_HTML, uzakResim: !!t?.uzakResim,
    metin: metin.slice(0, 100000), metinKesildi: metin.length > 100000,
    kimden: kisi(p.from), kime: (p.to || []).map(kisi).filter(Boolean), cc: (p.cc || []).map(kisi).filter(Boolean), yanitla: kisi(p.replyTo?.[0]),
    tarih: p.date || null, mesaj_kimligi: p.messageId || null, yanit_kimligi: p.inReplyTo || null, referanslar: p.references || null,
    ekler: (p.attachments || []).map((a, no) => ({ no, ad: temizAd(a.filename), tur: a.mimeType || '', boyut: baytlar(a.content).byteLength, satir_ici: satirIci(a) && !!cid[icerikBas(a.contentId)] })),
  };
}
/* Tek eki getirir (base64). Riskli ek, dosyanın içine yeniden bakılarak engellenir; tehlikeli ek yalnız açıkça istenirse verilir. */
export async function ekGetir({ imap, ayristir, klasor, uid, no, zorla = false }) {
  const p = await ayristir(await indir(imap, klasor, uid));
  const a = (p.attachments || [])[Number(no)];
  if (!a) throw new Error('Ek bulunamadı.');
  const b = baytlar(a.content), ad = temizAd(a.filename);
  const r = ekRiski({ ad, tur: a.mimeType, boyut: b.length, ilkBaytlar: b.slice(0, 64), icerik: b.length <= ENCOK_EK ? b : undefined });
  if (r.risk === 'tehlikeli' && !zorla) return { engellendi: true, ad, risk: r.risk, neden: r.neden };
  return { ad, tur: a.mimeType || 'application/octet-stream', boyut: b.length, risk: r.risk, neden: r.neden, veri: base64(b) };
}
/* Orijinal posta (başlıklar dahil ham metin), "Orijinali göster" için. En çok 3 MB. */
export async function kaynakGetir({ imap, klasor, uid }) {
  const k = await indir(imap, klasor, uid);
  return { kaynak: new TextDecoder('utf-8', { fatal: false }).decode(k.subarray(0, ENCOK_HTML)), kesildi: k.length > ENCOK_HTML, boyut: k.length };
}
/* Okundu ve yıldız bilgisini sunucudaki postaya da yazar (telefondaki posta uygulaması da aynısını görsün) */
export async function bayrakYaz({ imap, klasor, uidler, ekle = [], cikar = [] }) {
  const l = (uidler || []).filter(Boolean).map(String);
  if (!l.length) return 0;
  const kilit = await imap.getMailboxLock(klasor);
  try {
    if (ekle.length) await imap.messageFlagsAdd(l.join(','), ekle, { uid: true });
    if (cikar.length) await imap.messageFlagsRemove(l.join(','), cikar, { uid: true });
    return l.length;
  } finally { kilit.release(); }
}

/* Posta gönderir ve Gönderilmiş klasörüne kopyasını koyar.
   posta: { kime, cc, bcc, konu, html, ekler: [{ ad, tur, icerik: Uint8Array }], yanit_kimligi, referanslar }
   derle(secenek) → ham posta (Uint8Array); gonderici(ham, { from, to[] }) → SMTP ile yollar. İkisi de dışarıdan verilir (testte sahte sunucu). */
export async function gonder({ imap, db, hesap, kullanici, posta, adim = '', derle, gonderici }) {
  const ekler = (posta.ekler || []).map(e => ({ ad: temizAd(e.ad), tur: e.tur || 'application/octet-stream', icerik: baytlar(e.icerik) }));
  const d = gonderimDenetle(posta, ekler.reduce((t, e) => t + e.icerik.length, 0));
  if (d.hatalar.length) throw new Error(d.hatalar.join(' '));
  for (const e of ekler) { const r = ekRiski({ ad: e.ad, tur: e.tur, boyut: e.icerik.length, ilkBaytlar: e.icerik.slice(0, 64) }); if (r.risk === 'tehlikeli') throw new Error(`"${e.ad}" eki gönderilmez: ${r.neden}.`); }
  const alan = hesap.split('@')[1] || 'localhost';
  const mesaj_kimligi = `<${crypto.randomUUID()}@${alan}>`, tarih = new Date();
  const liste = k => adresCoz(posta[k]).filter(a => !a.gecersiz);
  const html = String(posta.html || '');
  const ham = baytlar(await derle({
    from: { name: adim || '', address: hesap }, to: liste('kime').map(a => ({ name: a.ad, address: a.adres })), cc: liste('cc').map(a => ({ name: a.ad, address: a.adres })),
    bcc: liste('bcc').map(a => ({ name: a.ad, address: a.adres })), subject: String(posta.konu || ''), html, text: htmldenDuzMetin(html),
    messageId: mesaj_kimligi, inReplyTo: posta.yanit_kimligi || undefined, references: posta.referanslar || undefined, date: tarih,
    attachments: ekler.map(e => ({ filename: e.ad, contentType: e.tur, content: e.icerik })),
  }));
  await gonderici(ham, { from: hesap, to: d.alicilar.map(a => a.adres) });
  // Gönderilmiş klasörüne kopya (bu adım başarısız olsa da posta gitmiştir)
  let klasor = 'Gönderilmiş', uid = null, uidvalidity = null, uyari = null;
  try {
    klasor = await gonderilenKlasoru(imap);
    const r = await imap.append(klasor, ham, ['\\Seen'], tarih);
    uid = r?.uid ?? null; uidvalidity = r?.uidValidity != null ? Number(r.uidValidity) : null;
  } catch (e) { uyari = `Posta gönderildi ama Gönderilmiş klasörüne kopyalanamadı: ${e.message}`; }
  const satir = {
    user_id: kullanici, hesap, klasor, uid, uidvalidity, ozet: await sha256(ham), mesaj_kimligi, tarih: tarih.toISOString(),
    gonderen_ad: adim || null, gonderen_adres: hesap, alici: liste('kime').map(adresYaz).join(', ').slice(0, 500) || null,
    konu: String(posta.konu || '').slice(0, 500), onizleme: htmldenDuzMetin(html.split('<div class="alinti">')[0]).replace(/\s+/g, ' ').trim().slice(0, 300), boyut: ham.length,
    ekler: ekler.map(e => ({ ad: e.ad, tur: e.tur, boyut: e.icerik.length, risk: 'guvenli', neden: null, belge_id: null })), seviye: 'temiz', kategori: 'birincil',
    guvenlik: liste('bcc').length ? { bcc: liste('bcc').map(adresYaz).join(', ') } : {}, okundu: true, gonderildi: true,
    cc: liste('cc').map(adresYaz).join(', ').slice(0, 500) || null, yanit_kimligi: posta.yanit_kimligi || null, referanslar: posta.referanslar || null,
  };
  const kayit = await db.postaEkle(satir);
  return { tamam: true, id: kayit?.id || null, mesaj_kimligi, klasor, uyari };
}
/* İletilen postanın eklerini getirir (tehlikeli olanlar alınmaz) */
export async function iletilenEkler({ imap, ayristir, klasor, uid }) {
  const p = await ayristir(await indir(imap, klasor, uid));
  return (p.attachments || []).filter(a => !satirIci(a)).map(a => ({ ad: temizAd(a.filename), tur: a.mimeType || '', icerik: baytlar(a.content) }))
    .filter(e => ekRiski({ ad: e.ad, tur: e.tur, boyut: e.icerik.length, ilkBaytlar: e.icerik.slice(0, 64), icerik: e.icerik.length <= ENCOK_EK ? e.icerik : undefined }).risk !== 'tehlikeli');
}
/* Zamanı gelen planlı postaları gönderir (zamanlanmış tarama her 10 dakikada çağırır).
   Taslağın ekleri depolamadadır (taslak.ekler[].yol). Başarısız olan taslak Taslaklar'a hata notuyla döner, tekrar denenmez. */
export async function planliGonder({ imap, ayristir, db, hesap, kullanici, adim = '', derle, gonderici, simdi = new Date().toISOString() }) {
  const ozet = { gonderilen: 0, hata: [] };
  for (const s of (await db.planlilar(simdi)) || []) {
    const t = s.taslak || {};
    try {
      const ekler = [];
      for (const e of t.ekler || []) ekler.push({ ad: e.ad, tur: e.tur, icerik: await db.dosyaOku(e.yol) });
      if (t.iletilen_id && t.ekleri_ilet !== false) { const o = await db.postaBul(t.iletilen_id); if (o?.uid) ekler.push(...await iletilenEkler({ imap, ayristir, klasor: o.klasor, uid: o.uid })); }
      await gonder({ imap, db, hesap, kullanici, adim, derle, gonderici, posta: { ...t, ekler } });
      await db.postaSil(s.id);
      if ((t.ekler || []).length) await db.dosyaSil(t.ekler.map(e => e.yol)).catch(() => {});
      ozet.gonderilen++;
    } catch (e) {
      ozet.hata.push(`${t.konu || '(konusuz)'}: ${e.message}`);
      await db.postaGuncelle(s.id, { planli: null, taslak: { ...t, hata: `Planlı gönderim başarısız (${new Date(simdi).toLocaleString('tr-TR')}): ${e.message}` } });
    }
  }
  return ozet;
}

/* Postayı klasörler arasında taşır (karantina ⇄ gelen kutusu). Döner: yeni uid. */
export async function tasi({ imap, klasor, uid, hedef }) {
  const kilit = await imap.getMailboxLock(klasor);
  try {
    const r = await imap.messageMove(String(uid), hedef, { uid: true });
    if (!r) throw new Error('Posta taşınamadı (sunucuda bulunamadı).');
    return r.uidMap?.get?.(Number(uid)) ?? null;
  } finally { kilit.release(); }
}

/* Çöp kutusu klasörü: sunucunun işaretlediği \Trash klasörü, yoksa "INBOX.Trash" (gerekirse oluşturulur) */
export async function copKlasoru(imap) {
  const liste = await imap.list();
  const var_ = liste.find(k => k.specialUse === '\\Trash') || liste.find(k => /(^|[./])(trash|çöp|cop|deleted items|deleted messages)$/i.test(k.path));
  if (var_) return var_.path;
  const ayrac = liste.find(k => k.path.toUpperCase() === 'INBOX')?.delimiter || '.';
  const yol = ayrac === '.' || liste.some(k => k.path.toUpperCase().startsWith('INBOX' + ayrac)) ? `INBOX${ayrac}Trash` : 'Trash';
  try { await imap.mailboxCreate(yol); } catch (e) { if (!/exist/i.test(e.message || '')) throw e; }
  return yol;
}
/* Postayı sunucudan kalıcı siler (yalnız çöp kutusundaki posta için çağrılır) */
export async function kaliciSil({ imap, klasor, uid }) {
  const kilit = await imap.getMailboxLock(klasor);
  try { await imap.messageDelete(String(uid), { uid: true }); } finally { kilit.release(); }
}
