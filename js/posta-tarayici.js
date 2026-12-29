/* E-posta tarayıcı çekirdeği: IMAP'ten yeni postaları alır, güvenliğini inceler, tehlikeliyi karantinaya taşır,
   muhasebe eklerini (PDF/resim) belge arşivine ve gelen kutusuna (onay için) yazar. Dosyanın kendisi posta sunucusunda kalır.
   Supabase fonksiyonunda çalışır; testte sahte IMAP sunucusu ve bellek içi veritabanı ile denenir.
   Bağımlılıklar dışarıdan verilir: { imap (ImapFlow örneği), ayristir (PostalMime.parse), db, hesap, kullanici } */
import { postaAnaliz, karantinaMi, htmldenMetin, uzanti, ekRiski } from './posta-analiz.js';
import { parcaListesi, taslakEkYolu } from './posta-parca.js';
import { htmlTemizle, htmldenDuzMetin, gonderimDenetle, filtreUygula, adresCoz, adresYaz, kacir } from './posta-kutu.js';

export const KARANTINA = 'Karantina';
const TURLER = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };   // gelen kutusunda okunabilen türler
const ENCOK_EK = 15 * 1024 * 1024;   // içi taranan ve Aktarım'a sunulan en büyük ek
const ENCOK_TAM = 10 * 1024 * 1024;  // daha büyük posta tek seferde belleğe alınmaz, parça parça okunur
const PARCA_BOYU = 1024 * 1024;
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
async function topla(akis) {
  const parcalar = []; let n = 0; for await (const c of akis) { parcalar.push(c); n += c.length; }
  const b = new Uint8Array(n); let o = 0; for (const c of parcalar) { b.set(c, o); o += c.length; }
  return b;
}
/* Tek parçayı çözülmüş olarak indirir; enCok verilirse yalnız başını (klasör kilidi alınmış olmalı) */
async function parcaIndir(imap, uid, part, enCok) {
  const d = await imap.download(String(uid), part, { uid: true, chunkSize: enCok ? Math.max(1024, Math.min(enCok * 2, PARCA_BOYU)) : PARCA_BOYU, ...(enCok ? { maxBytes: enCok } : {}) });
  return d?.content ? topla(d.content) : new Uint8Array(0);
}
/* Büyük posta: tamamı indirilmez. Başlıklar, yazı ve ek listesi alınır; sonuç PostalMime çıktısıyla aynı biçimdedir (ekte `content` yerine `part`, `boyut`, `ilk`).
   icerik(ek) true dönerse o ekin tamamı da indirilir. */
async function buyukAc({ imap, ayristir, uid, icerik = () => false, ilkBayt = false }) {
  const m = await imap.fetchOne(String(uid), { headers: true, bodyStructure: true }, { uid: true });
  if (!m?.bodyStructure) throw new Error('Büyük postanın yapısı sunucudan okunamadı.');
  const p = await ayristir(m.headers || new Uint8Array(0)), l = parcaListesi(m.bodyStructure), oku = async x => (x ? new TextDecoder().decode(await parcaIndir(imap, uid, x, 2 * ENCOK_HTML)) : '');
  p.text = await oku(l.metin); p.html = await oku(l.html); p.attachments = [];
  for (const e of l.ekler) {
    const a = { filename: e.ad, mimeType: e.tur, contentId: e.cid, disposition: e.satir_ici ? 'inline' : 'attachment', part: e.part, boyut: e.boyut };
    if (icerik(e)) { a.content = await parcaIndir(imap, uid, e.part); a.boyut = a.content.length; } else if (ilkBayt) a.ilk = await parcaIndir(imap, uid, e.part, 64);
    p.attachments.push(a);
  }
  return p;
}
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

// Büyük postanın kimliği tamamı indirilmeden bulunur; gönderilen büyük posta da aynı kimlikle yazılır ki taramada ikinci kez eklenmesin
const buyukOzet = (mesajKimligi, yer) => sha256(`buyuk:${mesajKimligi || yer}`);

/* Tek postayı inceler ve kaydeder. Döner: { satir, belgeler: n, karantina: bool }
   gonderilen: true ise posta bizim gönderdiğimizdir (Gönderilmiş klasörü): güvenlik puanı, karantina ve muhasebe arşivi uygulanmaz. */
export async function postaIsle({ imap, ayristir, db, hesap, kullanici, kurallar, klasor, uid, uidvalidity, kaynak, buyuk, karantinaYolu, virusSorgu, gonderilen = false }) {
  const ozet = buyuk ? await buyukOzet(buyuk.p.messageId, `${klasor}:${uidvalidity}:${uid}`) : await sha256(kaynak);
  if (await db.postaVar(hesap, ozet)) return { atlandi: true };
  const p = buyuk ? buyuk.p : await ayristir(kaynak);
  const ekler = (p.attachments || []).map(a => { const b = a.content ? baytlar(a.content) : null; return { ad: temizAd(a.filename), tur: a.mimeType || '', boyut: b ? b.byteLength : a.boyut || 0, ilkBaytlar: b ? b.slice(0, 64) : a.ilk, icerik: b || undefined, satir_ici: satirIci(a) }; });
  const metin = p.text || htmldenMetin(p.html || '');
  // İsteğe bağlı virüs veritabanı sorgusu: yalnız dosyanın SHA-256 özeti gönderilir, dosyanın kendisi gönderilmez
  for (const e of ekler) {
    if (!e.icerik) continue;   // büyük postanın indirilmeyen eki
    e.sha256 = await sha256(e.icerik);
    if (virusSorgu && e.boyut > 0) { try { e.virus = await virusSorgu(e.sha256); } catch { e.virus = null; } }
  }
  const a = postaAnaliz({ gonderen: { ad: p.from?.name, adres: p.from?.address }, yanitla: p.replyTo?.[0]?.address, konu: p.subject, metin, html: p.html || '', basliklar: basliklar(p),
    ekler: ekler.map(e => ({ ...e, icerik: e.boyut <= ENCOK_EK ? e.icerik : undefined })) }, gonderilen ? { ...kurallar, guvenilir: [hesap] } : kurallar);
  if (gonderilen) { a.seviye = 'temiz'; a.puan = 0; a.nedenler = []; }

  // Muhasebe ekleri: yalnız posta tehlikeli/engelli değilse ve ek güvenliyse arşive girer. Dosya kopyalanmaz; yol, ekin posta sunucusunda olduğunu söyler (postaYolu).
  const ekKayit = [];
  let belgeSayisi = 0;
  for (let i = 0; i < ekler.length; i++) {
    const e = ekler[i], r = a.ekler[i], kayit = { ad: r.ad, tur: r.tur, boyut: r.boyut, risk: r.risk, neden: r.neden, belge_id: null, virus: e.virus ? { zararli: e.virus.zararli || 0, toplam: e.virus.toplam || 0 } : undefined };
    if (e.satir_ici) kayit.satir_ici = true;
    const uz = uzanti(r.ad);
    if (r.muhasebe && !gonderilen && !e.satir_ici && !karantinaMi(a) && e.sha256 && e.boyut > 0 && e.boyut <= ENCOK_EK) {
      const dOzet = e.sha256;
      let belge = await db.belgeBul(dOzet);
      if (!belge) {
        const tarih = (p.date ? new Date(p.date) : new Date()).toISOString();
        const yol = `${kullanici}/posta/${tarih.slice(0, 4)}/${tarih.slice(5, 7)}/${dOzet.slice(0, 16)}-${anahtarAdi(r.ad)}`;
        const tur = TURLER[uz] || (uz === 'xml' ? 'application/xml' : r.tur || 'application/octet-stream');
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
    konu: String(p.subject || '').slice(0, 500), onizleme: metin.replace(/\s+/g, ' ').trim().slice(0, 300), boyut: buyuk ? buyuk.boyut : kaynak.byteLength ?? kaynak.length,
    ekler: ekKayit, seviye: a.seviye, kategori: a.kategori,
    guvenlik: { puan: a.puan, nedenler: a.nedenler, spf: a.spf, dkim: a.dkim, dmarc: a.dmarc, spam: a.spam, guvenilir: !!a.guvenilir, karantina: karantina || klasor === karantinaYolu },
    ...basliklar017(p),
  };
  if (gonderilen) Object.assign(satir, { gonderildi: true, okundu: true });
  else if (!karantina && kurallar?.filtreler?.length) Object.assign(satir, filtreUygula({ ...satir, etiketler: [] }, kurallar.filtreler));   // kullanıcı filtreleri
  await db.postaEkle(satir);
  return { satir, belgeler: belgeSayisi, karantina };
}

/* Postayı işlenecek biçimde alır: küçükse tamamı (kaynak), büyükse parçaları. Büyükte toplam 15 MB'a kadar ek indirilir; hafif: hiçbiri indirilmez. */
async function postaAl({ imap, ayristir, uid, boyut, hafif = false }) {
  if (!(boyut > ENCOK_TAM)) { const d = await imap.download(String(uid), undefined, { uid: true }); return { kaynak: await topla(d.content) }; }
  let kalan = hafif ? 0 : ENCOK_EK;
  const p = await buyukAc({ imap, ayristir, uid, ilkBayt: true, icerik: e => { if (e.satir_ici || !e.boyut || e.boyut > kalan) return false; kalan -= e.boyut; return true; } });
  return { buyuk: { p, boyut } };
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
    let son = ilk ? 0 : durum.son_uid || 0, islenen = 0, tekBuyuk = false;
    for (const uid of uidler.slice(0, enCok)) {
      try {
        const m = await imap.fetchOne(String(uid), { size: true }, { uid: true });
        const buyukMu = m?.size > ENCOK_TAM;
        if (buyukMu && islenen) break;   // büyük posta tek başına işlenir; sıradaki taramada ilk o alınır
        // Fonksiyon büyük postada yarıda kesilirse hata yakalanamaz: deneme önceden yazılır, ikincide ekler indirilmeden yalnız listelenir
        const hafif = buyukMu && durum.hata_uid === uid;
        if (buyukMu) await db.ayarYaz(durumAnahtari, { uidvalidity, son_uid: son, son_tarama: new Date().toISOString(), hata_uid: uid, hata_sayisi: (hafif ? durum.hata_sayisi || 0 : 0) + 1 });
        const r = await postaIsle({ imap, ayristir, db, hesap, kullanici, kurallar, klasor, uid, uidvalidity, ...await postaAl({ imap, ayristir, uid, boyut: m?.size, hafif: hafif || gonderilen }), karantinaYolu, virusSorgu, gonderilen });
        tekBuyuk = buyukMu;
        if (r.atlandi) ozet.atlanan++; else { ozet.yeni++; ozet.belge += r.belgeler; if (r.karantina) ozet.karantina++; }
      } catch (e) {
        // Hatalı posta bir sonraki taramada yeniden denenir; 3 kez olmazsa atlanır (kuyruğu tıkamasın diye)
        const deneme = durum.hata_uid === uid ? (durum.hata_sayisi || 0) + 1 : 1;
        ozet.hata.push(`UID ${uid}: ${e.message}${deneme >= 3 ? ' (3. deneme, atlandı)' : ''}`);
        if (deneme < 3) { await db.ayarYaz(durumAnahtari, { uidvalidity, son_uid: son, son_tarama: new Date().toISOString(), hata_uid: uid, hata_sayisi: deneme }); break; }
      }
      son = Math.max(son, uid); islenen++;
      await db.ayarYaz(durumAnahtari, { uidvalidity, son_uid: son, son_tarama: new Date().toISOString() });
      if (tekBuyuk) break;
    }
    if (!uidler.length) await db.ayarYaz(durumAnahtari, { uidvalidity, son_uid: son, son_tarama: new Date().toISOString() });
    ozet.kalan = Math.max(0, uidler.length - islenen);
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
        const r = await postaIsle({ imap, ayristir, db, hesap, kullanici, kurallar, klasor, uid, uidvalidity, ...await postaAl({ imap, ayristir, uid, boyut: m?.size, hafif: true }), karantinaYolu });
        if (r.atlandi) ozet.atlanan++; else { ozet.yeni++; ozet.belge += r.belgeler; if (r.karantina) ozet.karantina++; }
      } catch (e) { ozet.hata.push(`UID ${uid}: ${e.message}`); hatali.push(uid); }
      alt = uid;
      await db.ayarYaz('posta_gecmis', { anahtar, uidvalidity, alt, hatali: hatali.slice(-200), son: new Date().toISOString() });
    }
    ozet.toplam = tum.length; ozet.kalan = Math.max(0, sira.length - enCok); ozet.bitti = ozet.kalan === 0;
  } finally { kilit.release(); }
  return ozet;
}

const YOK = 'Posta sunucuda bulunamadı (silinmiş veya taşınmış olabilir). "Şimdi tara" ile yenileyin.';
async function kilitli(imap, klasor, is) { const kilit = await imap.getMailboxLock(klasor); try { return await is(); } finally { kilit.release(); } }
async function boyutu(imap, uid) { const m = await imap.fetchOne(String(uid), { size: true }, { uid: true }); if (!m) throw new Error(YOK); return m.size || 0; }
/* Postayı açar (getir ve iletme kullanır): küçükse tamamı ayrıştırılır, büyükse yalnız istenen ekler indirilir. */
const ac = ({ imap, ayristir, klasor, uid, icerik }) => kilitli(imap, klasor, async () => {
  if (await boyutu(imap, uid) > ENCOK_TAM) return buyukAc({ imap, ayristir, uid, icerik });
  const d = await imap.download(String(uid), undefined, { uid: true }); if (!d?.content) throw new Error(YOK);
  return ayristir(await topla(d.content));
});
export const base64 = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export const base64Coz = s => { const t = atob(String(s || '')); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
const ENCOK_GOMULU = 2 * 1024 * 1024, ENCOK_GOMULU_TOPLAM = 8 * 1024 * 1024, ENCOK_HTML = 3 * 1024 * 1024;

/* Postayı gösterilecek biçimde getirir: temizlenmiş HTML (satır içi resimler gömülü), düz metin, başlıklar, ek listesi.
   HTML panelde betik çalıştırmayan bir çerçevede gösterilir; uzak resimler kullanıcı izin verene kadar yüklenmez. */
export async function getir({ imap, ayristir, klasor, uid }) {
  let kalan = ENCOK_GOMULU_TOPLAM;
  const p = await ac({ imap, ayristir, klasor, uid, icerik: e => { if (!e.satir_ici || e.boyut > ENCOK_GOMULU || e.boyut > kalan) return false; kalan -= e.boyut; return true; } });
  const cid = {}; let gomulu = 0;
  for (const a of p.attachments || []) {
    if (!a.content) continue;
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
    ekler: (p.attachments || []).map((a, no) => ({ no, ad: temizAd(a.filename), tur: a.mimeType || '', boyut: a.content ? baytlar(a.content).byteLength : a.boyut || 0, satir_ici: satirIci(a) && !!cid[icerikBas(a.contentId)] })),
  };
}
/* Tek eki getirir. Riskli ek, dosyanın içine yeniden bakılarak engellenir; tehlikeli ek yalnız açıkça istenirse verilir.
   Döner: { ad, tur, boyut, risk, neden, icerik: Uint8Array } ya da 15 MB'tan büyük ekte { ..., akis } (parça parça okunur; klasör kilidi akış bitince ya da bırakılınca açılır). */
export async function ekAl({ imap, ayristir, klasor, uid, no, zorla = false }) {
  const kilit = await imap.getMailboxLock(klasor); let birak = true;
  try {
    let e, b = null;
    if (await boyutu(imap, uid) > ENCOK_TAM) {
      const m = await imap.fetchOne(String(uid), { bodyStructure: true }, { uid: true });
      e = parcaListesi(m?.bodyStructure).ekler[Number(no)]; if (!e) throw new Error('Ek bulunamadı.');
      if (e.boyut <= ENCOK_EK) b = await parcaIndir(imap, uid, e.part);
    } else {
      const d = await imap.download(String(uid), undefined, { uid: true }); if (!d?.content) throw new Error(YOK);
      const a = ((await ayristir(await topla(d.content))).attachments || [])[Number(no)]; if (!a) throw new Error('Ek bulunamadı.');
      e = { ad: a.filename, tur: a.mimeType }; b = baytlar(a.content);
    }
    const ad = temizAd(e.ad), tur = e.tur || 'application/octet-stream', ilk = b ? b.slice(0, 64) : await parcaIndir(imap, uid, e.part, 64);
    const r = ekRiski({ ad, tur: e.tur, boyut: b ? b.length : e.boyut, ilkBaytlar: ilk, icerik: b && b.length <= ENCOK_EK ? b : undefined });
    if (r.risk === 'tehlikeli' && !zorla) return { engellendi: true, ad, risk: r.risk, neden: r.neden };
    const sonuc = { ad, tur, boyut: b ? b.length : e.boyut, risk: r.risk, neden: r.neden };
    if (b) return { ...sonuc, icerik: b };
    const d = await imap.download(String(uid), e.part, { uid: true, chunkSize: PARCA_BOYU }); if (!d?.content) throw new Error(YOK);
    birak = false; let acik = true;
    const kapat = () => { if (acik) { acik = false; d.content.destroy?.(); kilit.release(); } };
    return { ...sonuc, akis: (async function* () { try { for await (const c of d.content) yield c; } finally { kapat(); } })(), kapat };
  } finally { if (birak) kilit.release(); }
}
/* Eski biçim (base64): sayfayı yenilememiş tarayıcı için */
export async function ekGetir(s) {
  const r = await ekAl(s); if (r.engellendi) return r;
  const { icerik, akis, kapat, ...x } = r;
  return { ...x, veri: base64(icerik || await topla(akis)) };
}
/* Orijinal posta (başlıklar dahil ham metin), "Orijinali göster" için. En çok 3 MB. */
export const kaynakGetir = ({ imap, klasor, uid }) => kilitli(imap, klasor, async () => {
  const boyut = await boyutu(imap, uid), d = await imap.download(String(uid), undefined, { uid: true, maxBytes: ENCOK_HTML }); if (!d?.content) throw new Error(YOK);
  return { kaynak: new TextDecoder('utf-8', { fatal: false }).decode(await topla(d.content)), kesildi: boyut > ENCOK_HTML, boyut };
});

/* Taslak ve planlı postaların ekleri posta sunucusunda ayrı klasörde durur (her ek bir ileti). Yol: imap:<uidvalidity>:<uid> */
export const TASLAK_EKLERI = 'Taslak Ekleri';
async function taslakEkKlasoru(imap) {
  const liste = await imap.list(), var_ = liste.find(k => k.name === TASLAK_EKLERI || k.path.endsWith('.' + TASLAK_EKLERI) || k.path.endsWith('/' + TASLAK_EKLERI));
  if (var_) return var_.path;
  const ayrac = liste.find(k => k.path.toUpperCase() === 'INBOX')?.delimiter || '.', yol = ayrac === '.' || liste.some(k => k.path.toUpperCase().startsWith('INBOX' + ayrac)) ? `INBOX${ayrac}${TASLAK_EKLERI}` : TASLAK_EKLERI;
  try { await imap.mailboxCreate(yol); } catch (e) { if (!/exist/i.test(e.message || '')) throw e; }
  return yol;
}
export async function taslakEkYaz({ imap, derle, hesap, ad, tur, icerik }) {
  const klasor = await taslakEkKlasoru(imap);
  const ham = baytlar(await derle({ from: hesap, to: hesap, subject: `Taslak eki: ${temizAd(ad)}`, text: 'Bu ileti yazılmakta olan bir postanın ekini saklar. Posta gönderilince ya da taslak silinince kendiliğinden kalkar.',
    attachments: [{ filename: temizAd(ad), contentType: tur || 'application/octet-stream', content: icerik }] }));
  const r = await imap.append(klasor, ham, ['\\Seen']);
  if (!r?.uid || r.uidValidity == null) throw new Error('Posta sunucusu ekin yerini bildirmedi; ek kaydedilemedi.');
  return { yol: `imap:${Number(r.uidValidity)}:${r.uid}` };
}
const taslakEkIsi = async (imap, yol, is) => {
  const y = taslakEkYolu(yol); if (!y) throw new Error('Taslak ekinin yeri geçersiz.');
  const klasor = await taslakEkKlasoru(imap);
  return kilitli(imap, klasor, async () => { if (Number(imap.mailbox.uidValidity) !== y.uidvalidity) throw new Error('Taslak eki posta sunucusunda bulunamadı; dosyayı yeniden ekleyin.'); return is(y.uid); });
};
export const taslakEkOku = ({ imap, yol }) => taslakEkIsi(imap, yol, async uid => {
  const m = await imap.fetchOne(String(uid), { bodyStructure: true }, { uid: true }), e = parcaListesi(m?.bodyStructure).ekler[0];
  if (!e) throw new Error('Taslak eki posta sunucusunda bulunamadı; dosyayı yeniden ekleyin.');
  return parcaIndir(imap, uid, e.part);
});
export const taslakEkSil = ({ imap, yol }) => taslakEkIsi(imap, yol, uid => imap.messageDelete(String(uid), { uid: true }));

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
    user_id: kullanici, hesap, klasor, uid, uidvalidity, ozet: ham.length > ENCOK_TAM ? await buyukOzet(mesaj_kimligi) : await sha256(ham), mesaj_kimligi, tarih: tarih.toISOString(),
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
  const p = await ac({ imap, ayristir, klasor, uid, icerik: e => !e.satir_ici });
  return (p.attachments || []).filter(a => a.content && !satirIci(a)).map(a => ({ ad: temizAd(a.filename), tur: a.mimeType || '', icerik: baytlar(a.content) }))
    .filter(e => ekRiski({ ad: e.ad, tur: e.tur, boyut: e.icerik.length, ilkBaytlar: e.icerik.slice(0, 64), icerik: e.icerik.length <= ENCOK_EK ? e.icerik : undefined }).risk !== 'tehlikeli');
}
/* Zamanı gelen planlı postaları gönderir (zamanlanmış tarama her 10 dakikada çağırır).
   Taslağın ekleri posta sunucusundadır (taslak.ekler[].yol). Başarısız olan taslak Taslaklar'a hata notuyla döner, tekrar denenmez. */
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
