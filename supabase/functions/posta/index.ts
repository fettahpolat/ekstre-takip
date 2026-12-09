// @ts-nocheck
// OTOMATİK ÜRETİLDİ (node tools/posta-uret.mjs). Supabase Edge Function adı: posta. "Verify JWT" KAPALI olmalı (yetkiyi fonksiyon kendisi denetler).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { ImapFlow } from 'npm:imapflow@2';
import PostalMime from 'npm:postal-mime@4';

/* ===== Güvenlik analizi (js/posta-analiz.js) ===== */
/* E-posta güvenlik analizi. Saf fonksiyonlardır: ağ ve veritabanı kullanmaz; hem Supabase fonksiyonunda hem panelde çalışır.
   Amaç: virüslü veya dolandırıcı postayı muhasebe akışına girmeden yakalamak. Kesin karar değil, gerekçeli uyarıdır;
   son söz kullanıcınındır (karantinadan geri alabilir, göndereni güvenilir yapabilir). */

export const SEVIYELER = { temiz: 'Temiz', supheli: 'Şüpheli', tehlikeli: 'Tehlikeli', engelli: 'Engellendi' };

// Açılınca bilgisayarda program çalıştırabilen türler: her zaman tehlikeli
const CALISTIRILABILIR = new Set(['exe', 'scr', 'com', 'bat', 'cmd', 'pif', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'hta', 'msi', 'msp', 'cpl', 'jar',
  'ps1', 'psm1', 'lnk', 'reg', 'iso', 'img', 'vhd', 'vhdx', 'apk', 'dll', 'sys', 'chm', 'appx', 'msix', 'application', 'gadget', 'scf', 'url', 'inf']);
const MAKROLU = new Set(['docm', 'dotm', 'xlsm', 'xltm', 'xlam', 'pptm', 'potm', 'ppam', 'sldm']);
const ARSIV = new Set(['zip', 'rar', '7z', 'gz', 'tgz', 'bz2', 'xz', 'cab', 'arj', 'ace', 'tar']);
const SAYFA = new Set(['html', 'htm', 'shtml', 'xhtml', 'svg', 'mht', 'mhtml']);
const ESKI_OFIS = new Set(['doc', 'xls', 'ppt', 'dot', 'xlt', 'rtf']);
export const MUHASEBE = new Set(['pdf', 'jpg', 'jpeg', 'png', 'xml']);   // Aktarım'a önerilebilecek türler (xml: e-Fatura / e-Arşiv)
const UCRETSIZ = new Set(['gmail.com', 'googlemail.com', 'hotmail.com', 'outlook.com', 'live.com', 'yahoo.com', 'yandex.com', 'yandex.com.tr', 'icloud.com', 'mail.ru', 'proton.me', 'protonmail.com', 'gmx.com', 'aol.com']);
const KURUM = /\b(banka|bankasi|bank|ziraat|garanti|yapi ?kredi|vakif|is bankasi|isbank|akbank|halkbank|qnb|denizbank|enpara|teb|ing|kuveyt|albaraka|gib|gelir idaresi|e-?devlet|sgk|vergi dairesi|ptt|hepsiburada|trendyol)\b/;

const n = s => String(s ?? '').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]);
export const uzanti = ad => (/\.([a-z0-9]{1,12})$/i.exec(String(ad || '').trim()) || [])[1]?.toLowerCase() || '';
export const alanAdi = adres => (String(adres || '').toLowerCase().split('@')[1] || '').trim();

/* İki metin arasındaki düzenleme uzaklığı (benzer alan adı yakalamak için) */
function uzaklik(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/* Kural listesinde adres veya alan adı eşleşmesi ("x@a.com" ya da "a.com" / "@a.com") */
export function kuralEslesir(liste = [], adres) {
  const a = String(adres || '').toLowerCase().trim(), d = alanAdi(a);
  return liste.some(k => { k = String(k || '').toLowerCase().trim().replace(/^@/, ''); return k && (k === a || k === d || d.endsWith('.' + k)); });
}

/* Authentication-Results ve SpamAssassin başlıklarını okur */
export function basliklariOku(h = {}) {
  const b = Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v.join(' ') : String(v ?? '')]));
  const ar = n(b['authentication-results'] || '') + ' ' + n(b['arc-authentication-results'] || '');
  const sonuc = ad => (new RegExp(`\\b${ad}=(pass|fail|softfail|neutral|none|temperror|permerror|policy)`).exec(ar) || [])[1] || null;
  let spf = sonuc('spf');
  if (!spf && b['received-spf']) spf = (/^\s*(pass|fail|softfail|neutral|none)/i.exec(b['received-spf']) || [])[1]?.toLowerCase() || null;
  const ss = b['x-spam-status'] || '';
  const puan = Number((/score=(-?[\d.]+)/i.exec(ss) || /^(-?[\d.]+)/.exec(b['x-spam-score'] || '') || [])[1]);
  const esik = Number((/required=(-?[\d.]+)/i.exec(ss) || [])[1]);
  const isaretli = /^\s*yes\b/i.test(ss) || /^\s*yes/i.test(b['x-spam-flag'] || '');
  return { spf, dkim: sonuc('dkim'), dmarc: sonuc('dmarc'), spam: { puan: Number.isFinite(puan) ? puan : null, esik: Number.isFinite(esik) ? esik : 5, isaretli } };
}

/* Ekin baştaki baytlarına bakar: adı ne derse desin içi program mı? */
function icerikTuru(b) {
  if (!b || b.length < 2) return null;
  if (b[0] === 0x4d && b[1] === 0x5a) return 'exe';                                  // MZ: Windows programı
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf';  // %PDF
  if (b[0] === 0x50 && b[1] === 0x4b) return 'zip';                                  // PK: zip, docx, xlsx
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'ole'; // eski Office (makro taşıyabilir)
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0x7f && b[1] === 0x45 && b[2] === 0x4c && b[3] === 0x46) return 'exe';  // ELF
  const bas = String.fromCharCode(...b.slice(0, 64)).trimStart().toLowerCase();
  if (bas.startsWith('<?xml') || bas.startsWith('<invoice') || bas.startsWith('<ubl')) return 'xml';
  if (bas.startsWith('<!doctype html') || bas.startsWith('<html') || bas.startsWith('<svg') || bas.includes('<script')) return 'html';
  return null;
}

/* Tek ekin riski */
export function ekRiski({ ad, tur = '', boyut = 0, ilkBaytlar } = {}) {
  const adTemiz = String(ad || 'adsız').replace(/[‎‏‪-‮⁦-⁩]/g, '');   // yönü ters çeviren gizli karakterler
  const uz = uzanti(adTemiz), ic = icerikTuru(ilkBaytlar);
  const r = (risk, neden) => ({ ad: adTemiz, tur, boyut, uzanti: uz, risk, neden, muhasebe: risk === 'guvenli' && MUHASEBE.has(uz) });
  if (adTemiz !== String(ad || 'adsız')) return r('tehlikeli', 'Dosya adında uzantıyı gizleyen yön karakteri var');
  if (ic === 'exe') return r('tehlikeli', 'Dosyanın içi bir program (adı ne olursa olsun açmayın)');
  if (CALISTIRILABILIR.has(uz)) return r('tehlikeli', `.${uz} dosyası açılınca program çalıştırır`);
  const parcalar = adTemiz.toLowerCase().split('.').slice(1);
  if (parcalar.length >= 2 && CALISTIRILABILIR.has(parcalar.at(-1))) return r('tehlikeli', 'Çift uzantı: belge gibi görünen program');
  if (MAKROLU.has(uz)) return r('tehlikeli', 'Makro içeren Office dosyası');
  if (SAYFA.has(uz) || ic === 'html') return r('supheli', 'Web sayfası eki: sahte giriş sayfası olabilir');
  if (ARSIV.has(uz)) return r('supheli', 'Sıkıştırılmış dosya: içi kontrol edilemedi, açmadan önce göndereni teyit edin');
  if (ESKI_OFIS.has(uz) || ic === 'ole') return r('supheli', 'Eski Office biçimi makro taşıyabilir');
  if (uz === 'pdf' && ic && ic !== 'pdf') return r('supheli', 'Adı PDF ama içi PDF değil');
  if ((uz === 'jpg' || uz === 'jpeg') && ic && ic !== 'jpg') return r('supheli', 'Adı resim ama içi farklı');
  if (uz === 'png' && ic && ic !== 'png') return r('supheli', 'Adı resim ama içi farklı');
  return r('guvenli', null);
}

const ENGEL = 100;
/* Postanın tamamı.
   p: { gonderen:{ad,adres}, yanitla?:adres, konu, metin, basliklar:{...}, ekler:[{ad,tur,boyut,ilkBaytlar}] }
   kurallar: { engelli:[], guvenilir:[], kendiAlanlar:['germbainsaat.com'] } */
export function postaAnaliz(p = {}, kurallar = {}) {
  const nedenler = [], ekle = (puan, neden) => { nedenler.push(neden); return puan; };
  const adres = String(p.gonderen?.adres || '').toLowerCase(), alan = alanAdi(adres), ad = n(p.gonderen?.ad || '');
  const b = basliklariOku(p.basliklar);
  const ekler = (p.ekler || []).map(ekRiski);
  const tehlikeliEk = ekler.filter(e => e.risk === 'tehlikeli'), supheliEk = ekler.filter(e => e.risk === 'supheli');
  for (const e of tehlikeliEk) nedenler.push(`Tehlikeli ek: ${e.ad} (${e.neden})`);
  for (const e of supheliEk) nedenler.push(`Şüpheli ek: ${e.ad} (${e.neden})`);

  if (kuralEslesir(kurallar.engelli, adres))
    return { seviye: 'engelli', puan: ENGEL, nedenler: ['Gönderen engelli listesinde', ...nedenler], ekler, ...b };
  const guvenilir = kuralEslesir(kurallar.guvenilir, adres);

  let puan = 0;
  if (!guvenilir) {
    if (b.dmarc === 'fail') puan += ekle(40, 'Gönderen alan adı doğrulaması başarısız (DMARC): adres taklit edilmiş olabilir');
    if (b.spf === 'fail') puan += ekle(25, 'Gönderen sunucu bu alan adı adına posta göndermeye yetkili değil (SPF)');
    else if (b.spf === 'softfail') puan += ekle(10, 'Gönderen sunucu yetkisi zayıf (SPF softfail)');
    if (b.dkim === 'fail') puan += ekle(15, 'İmza doğrulanamadı (DKIM): içerik yolda değişmiş olabilir');
    if (b.spam.isaretli || (b.spam.puan != null && b.spam.puan >= b.spam.esik)) puan += ekle(50, `Sunucunun istenmeyen posta filtresi işaretledi (puan ${b.spam.puan ?? '?'})`);
    else if (b.spam.puan != null && b.spam.puan >= 3) puan += ekle(15, `İstenmeyen posta puanı yüksekçe (${b.spam.puan})`);
    if (/^\s*\*{3}spam\*{3}/i.test(p.konu || '')) puan += ekle(30, 'Konu "***SPAM***" ile işaretli');

    // Kendi alan adımıza benzeyen sahte alan (germbainsaat.com yerine germba1nsaat.com gibi)
    for (const k of (kurallar.kendiAlanlar || []).filter(Boolean)) {
      const d = uzaklik(alan, k.toLowerCase());
      if (alan && alan !== k.toLowerCase() && d > 0 && d <= 2) puan += ekle(50, `Alan adı ${k} adresine çok benziyor ama aynı değil (${alan})`);
    }
    // Banka / kamu kurumu adıyla ücretsiz veya alakasız adresten gelen posta
    // (kurumsal alan adlarında taklidi DMARC/SPF yakalar; burada yalnız ücretsiz posta adresleri)
    if (KURUM.test(ad) && UCRETSIZ.has(alan))
      puan += ekle(35, `Gönderen adı "${p.gonderen?.ad}" bir kurum gibi görünüyor ama adres ${alan || 'belirsiz'}`);
    // Ad kısmına başka bir e-posta adresi yazılmış
    const adAdres = /[\w.+-]+@([\w-]+\.[\w.-]+)/.exec(p.gonderen?.ad || '');
    if (adAdres && adAdres[1].toLowerCase() !== alan) puan += ekle(25, `Görünen ad başka bir adres taşıyor (${adAdres[0]})`);
    const yanit = alanAdi(p.yanitla);
    if (yanit && alan && yanit !== alan) puan += ekle(10, `Yanıtlar başka bir adrese gidiyor (${p.yanitla})`);

    const govde = n(`${p.konu || ''} ${p.metin || ''}`);
    if (/(iban|hesap (numara|bilgi))[^.]{0,80}(degis|yeni|guncel)|(degis|yeni|guncel)[^.]{0,80}(iban|hesap (numara|bilgi))/.test(govde))
      puan += ekle(30, 'IBAN / hesap değişikliği bildiriyor: ödeme yapmadan önce kişiyi telefonla arayıp teyit edin');
    if (/(sifre|parola|password|hesabiniz (askiya|kapatil|bloke)|dogrulayin|verify your|confirm your account|giris yapin)/.test(govde))
      puan += ekle(15, 'Şifre veya hesap doğrulama istiyor');
    if (/https?:\/\/(\d{1,3}\.){3}\d{1,3}|https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|cutt\.ly|is\.gd|shorturl\.at)\//.test(govde))
      puan += ekle(10, 'Kısaltılmış veya IP adresli bağlantı içeriyor');
  }
  puan = Math.min(puan, 99);
  const seviye = tehlikeliEk.length || puan >= 60 ? 'tehlikeli' : supheliEk.length || puan >= 30 ? 'supheli' : 'temiz';
  return { seviye, puan, guvenilir, nedenler, ekler, ...b };
}

/* Karantinaya alınacak mı? Tehlikeli ve engelli postalar gelen kutusundan karantina klasörüne taşınır (silinmez). */
export const karantinaMi = a => a.seviye === 'tehlikeli' || a.seviye === 'engelli';

/* HTML'den güvenli düz metin: betik, stil ve etiketler atılır, bağlantıların adresi metnin yanına yazılır (tıklanmaz). */
export function htmldenMetin(html = '') {
  return String(html)
    .replace(/<(script|style|head|title)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<a\b[^>]*href\s*=\s*["']?([^"' >]+)[^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => `${t.replace(/<[^>]+>/g, '')} [${h}]`)
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
}

/* ===== Tarayıcı çekirdeği (js/posta-tarayici.js) ===== */
/* E-posta tarayıcı çekirdeği: IMAP'ten yeni postaları alır, güvenliğini inceler, tehlikeliyi karantinaya taşır,
   muhasebe eklerini (PDF/resim) belge arşivine ve gelen kutusuna (onay için) koyar.
   Supabase fonksiyonunda çalışır; testte sahte IMAP sunucusu ve bellek içi veritabanı ile denenir.
   Bağımlılıklar dışarıdan verilir: { imap (ImapFlow örneği), ayristir (PostalMime.parse), db, hesap, kullanici } */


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

/* Tek postayı inceler ve kaydeder. Döner: { satir, belgeler: n, karantina: bool } */
export async function postaIsle({ imap, ayristir, db, hesap, kullanici, kurallar, klasor, uid, uidvalidity, kaynak, karantinaYolu }) {
  const ozet = await sha256(kaynak);
  if (await db.postaVar(hesap, ozet)) return { atlandi: true };
  const p = await ayristir(kaynak);
  const ekler = (p.attachments || []).map(a => ({ ad: temizAd(a.filename), tur: a.mimeType || '', boyut: baytlar(a.content).byteLength, ilkBaytlar: baytlar(a.content).slice(0, 64), icerik: baytlar(a.content) }));
  const metin = p.text || htmldenMetin(p.html || '');
  const a = postaAnaliz({ gonderen: { ad: p.from?.name, adres: p.from?.address }, yanitla: p.replyTo?.[0]?.address, konu: p.subject, metin, basliklar: basliklar(p),
    ekler: ekler.map(({ icerik, ...e }) => e) }, kurallar);

  // Muhasebe ekleri: yalnız posta tehlikeli/engelli değilse ve ek güvenliyse arşive girer
  const ekKayit = [];
  let belgeSayisi = 0;
  for (let i = 0; i < ekler.length; i++) {
    const e = ekler[i], r = a.ekler[i], kayit = { ad: r.ad, tur: r.tur, boyut: r.boyut, risk: r.risk, neden: r.neden, belge_id: null };
    const uz = uzanti(r.ad);
    if (r.muhasebe && !karantinaMi(a) && e.boyut > 0 && e.boyut <= ENCOK_EK) {
      const dOzet = await sha256(e.icerik);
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
  const karantina = karantinaMi(a) && klasor !== karantinaYolu;
  if (karantina) {
    const r = await imap.messageMove(String(uid), karantinaYolu, { uid: true });
    hedefKlasor = karantinaYolu; hedefUid = r?.uidMap?.get?.(uid) ?? null;
  }
  const satir = {
    user_id: kullanici, hesap, klasor: hedefKlasor, uidvalidity: hedefKlasor === klasor ? uidvalidity : null, uid: hedefUid, ozet,
    mesaj_kimligi: p.messageId || null, tarih: p.date ? new Date(p.date).toISOString() : null,
    gonderen_ad: p.from?.name || null, gonderen_adres: p.from?.address || null, alici: (p.to || []).map(x => x.address).filter(Boolean).join(', ').slice(0, 500) || null,
    konu: String(p.subject || '').slice(0, 500), onizleme: metin.replace(/\s+/g, ' ').trim().slice(0, 300), boyut: kaynak.byteLength ?? kaynak.length,
    ekler: ekKayit, seviye: a.seviye,
    guvenlik: { puan: a.puan, nedenler: a.nedenler, spf: a.spf, dkim: a.dkim, dmarc: a.dmarc, spam: a.spam, guvenilir: !!a.guvenilir, karantina: karantina || klasor === karantinaYolu },
  };
  await db.postaEkle(satir);
  return { satir, belgeler: belgeSayisi, karantina };
}

/* Yeni postaları tarar. durum: { uidvalidity, son_uid } (ayarlar tablosunda saklanır). enCok: bir çalışmada işlenecek posta sayısı. */
export async function tara({ imap, ayristir, db, hesap, kullanici, kurallar = {}, enCok = 30, ilkGun = 30 }) {
  const ozet = { yeni: 0, karantina: 0, belge: 0, atlanan: 0, hata: [] };
  const karantinaYolu = await karantinaKlasoru(imap);
  const kilit = await imap.getMailboxLock('INBOX');
  try {
    const kutu = imap.mailbox, uidvalidity = Number(kutu.uidValidity);
    const durum = (await db.ayarOku('posta_durum')) || {};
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
        const r = await postaIsle({ imap, ayristir, db, hesap, kullanici, kurallar, klasor: 'INBOX', uid, uidvalidity, kaynak, karantinaYolu });
        if (r.atlandi) ozet.atlanan++; else { ozet.yeni++; ozet.belge += r.belgeler; if (r.karantina) ozet.karantina++; }
      } catch (e) {
        // Hatalı posta bir sonraki taramada yeniden denenir; 3 kez olmazsa atlanır (kuyruğu tıkamasın diye)
        const deneme = durum.hata_uid === uid ? (durum.hata_sayisi || 0) + 1 : 1;
        ozet.hata.push(`UID ${uid}: ${e.message}${deneme >= 3 ? ' (3. deneme, atlandı)' : ''}`);
        if (deneme < 3) { await db.ayarYaz('posta_durum', { uidvalidity, son_uid: son, son_tarama: new Date().toISOString(), hata_uid: uid, hata_sayisi: deneme }); break; }
      }
      son = Math.max(son, uid);
      await db.ayarYaz('posta_durum', { uidvalidity, son_uid: son, son_tarama: new Date().toISOString() });
    }
    if (!uidler.length) await db.ayarYaz('posta_durum', { uidvalidity, son_uid: son, son_tarama: new Date().toISOString() });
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

/* Bir postanın içeriğini güvenli düz metin olarak getirir (HTML çalıştırılmaz, resim/izleyici yüklenmez). */
export async function getir({ imap, ayristir, klasor, uid }) {
  const kilit = await imap.getMailboxLock(klasor);
  try {
    const d = await imap.download(String(uid), undefined, { uid: true });
    if (!d) throw new Error('Posta sunucuda bulunamadı (silinmiş veya taşınmış olabilir).');
    const parcalar = []; for await (const c of d.content) parcalar.push(c);
    const kaynak = new Uint8Array(parcalar.reduce((t, c) => t + c.length, 0)); let o = 0; for (const c of parcalar) { kaynak.set(c, o); o += c.length; }
    const p = await ayristir(kaynak);
    const metin = (p.text && p.text.trim()) ? p.text : htmldenMetin(p.html || '');
    return { metin: metin.slice(0, 100000), kesildi: metin.length > 100000, cc: (p.cc || []).map(x => x.address).join(', ') };
  } finally { kilit.release(); }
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

/* ===== Posta fonksiyonu (Supabase Edge Function: posta) =====
   Gizli anahtarlar (Supabase > Edge Functions > Secrets), değerlerini yalnız Fettah girer:
   POSTA_SUNUCU (mail.germbainsaat.com), POSTA_KULLANICI (info@germbainsaat.com), POSTA_SIFRE, isteğe bağlı POSTA_PORT (993),
   CRON_SECRET (bildirim ile aynı), isteğe bağlı TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID (karantina uyarısı), PANEL_ADRESI. */
const env = (a) => Deno.env.get(a) || '';
const gizliAnahtar = () => JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY');
const izinli = () => (env('PANEL_ADRESI') || 'https://fettahpolat.github.io').split(',').map(s => s.trim());
const al = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };

function cors(istek) {
  const o = istek.headers.get('origin') || '';
  return { 'Access-Control-Allow-Origin': izinli().includes(o) ? o : izinli()[0], 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info, x-cron-secret', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}

function vtBagdastir(db, kullanici) {
  return {
    postaVar: async (h, o) => (al(await db.from('postalar').select('id').eq('user_id', kullanici).eq('hesap', h).eq('ozet', o).limit(1)) || []).length > 0,
    postaEkle: async (s) => { al(await db.from('postalar').insert(s)); },
    belgeBul: async (o) => (al(await db.from('belgeler').select('id').eq('user_id', kullanici).eq('ozet', o).limit(1)) || [])[0] || null,
    belgeEkle: async (s) => al(await db.from('belgeler').insert(s).select('id').single()),
    dosyaYaz: async (yol, bayt, tur) => { const r = await db.storage.from('belgeler').upload(yol, bayt, { contentType: tur, upsert: false }); if (r.error && !/exists|Duplicate/i.test(r.error.message)) throw new Error(r.error.message); },
    kutuEkle: async (s) => { al(await db.from('gelen_kutusu').insert(s)); },
    ayarOku: async (k) => (al(await db.from('ayarlar').select('deger').eq('user_id', kullanici).eq('anahtar', k).limit(1)) || [])[0]?.deger,
    ayarYaz: async (k, v) => { al(await db.from('ayarlar').upsert({ user_id: kullanici, anahtar: k, deger: v }, { onConflict: 'user_id,anahtar' })); },
  };
}

async function telegramUyar(metin) {
  if (!env('TELEGRAM_BOT_TOKEN') || !env('TELEGRAM_CHAT_ID')) return;
  await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: env('TELEGRAM_CHAT_ID'), text: metin.slice(0, 3900) }) }).catch(() => {});
}

Deno.serve(async (istek) => {
  const c = cors(istek);
  const cevap = (o, durum = 200) => new Response(JSON.stringify(o), { status: durum, headers: { ...c, 'content-type': 'application/json; charset=utf-8' } });
  if (istek.method === 'OPTIONS') return new Response(null, { status: 204, headers: c });
  let imap = null;
  try {
    const db = createClient(env('SUPABASE_URL'), gizliAnahtar(), { auth: { persistSession: false } });
    const sahip = al(await db.from('sahip').select('user_id').single()).user_id;
    const govde = await istek.json().catch(() => ({}));
    const cron = env('CRON_SECRET').length >= 20 && istek.headers.get('x-cron-secret') === env('CRON_SECRET');
    if (!cron) {
      const jeton = (istek.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const u = jeton ? (await db.auth.getUser(jeton)).data?.user : null;
      if (!u || u.id !== sahip) return cevap({ hata: 'yetkisiz' }, 401);
    }
    const islem = String(govde.islem || 'tara');
    // Zamanlanmış görev (cron) yalnız tarama ve geçmiş taraması yapabilir; içerik getirme/taşıma panelden, giriş yapmış sahiple olur.
    if (cron && !['tara', 'ara', 'gecmis'].includes(islem)) return cevap({ hata: 'yetkisiz' }, 401);
    if (!env('POSTA_SIFRE') || !env('POSTA_SUNUCU') || !env('POSTA_KULLANICI')) return cevap({ hata: 'Posta ayarları girilmemiş: Supabase > Edge Functions > Secrets bölümüne POSTA_SUNUCU, POSTA_KULLANICI ve POSTA_SIFRE ekleyin.' }, 400);
    const hesap = env('POSTA_KULLANICI').toLowerCase();
    imap = new ImapFlow({ host: env('POSTA_SUNUCU'), port: Number(env('POSTA_PORT') || 993), secure: env('POSTA_TLS') !== 'kapali',   // kapali: yalnız yerel testte
      auth: { user: hesap, pass: env('POSTA_SIFRE') }, logger: false, socketTimeout: 90000 });
    await imap.connect();
    const vt = vtBagdastir(db, sahip);
    const ayristir = (k) => PostalMime.parse(k);
    const satir = async () => { const r = al(await db.from('postalar').select('*').eq('user_id', sahip).eq('id', govde.id).single()); if (!r.uid) throw new Error('Postanın sunucudaki yeri bilinmiyor; "Şimdi tara" ile yenileyin.'); return r; };

    if (islem === 'test') return cevap({ tamam: true, hesap, klasorler: (await imap.list()).map(k => k.path) });
    if (islem === 'tara') {
      const k = (await vt.ayarOku('posta_kurallari')) || {};
      const kurallar = { engelli: k.engelli || [], guvenilir: k.guvenilir || [], kendiAlanlar: [hesap.split('@')[1], ...(k.kendiAlanlar || [])] };
      const r = await tara({ imap, ayristir, db: vt, hesap, kullanici: sahip, kurallar, enCok: Number(govde.enCok) || 30 });
      if (r.karantina) await telegramUyar(`🛡️ Posta güvenliği: ${r.karantina} tehlikeli/engelli posta karantinaya alındı (${hesap}). Muhasebe Otomasyon > Posta > Karantina bölümünden bakabilirsiniz.`);
      return cevap(r);
    }
    if (islem === 'ara') return cevap(await ara({ imap, olcut: govde.olcut || { gonderen: ['edm'] }, klasor: govde.klasor || 'INBOX' }));
    if (islem === 'gecmis') {
      const k = (await vt.ayarOku('posta_kurallari')) || {};
      const kurallar = { engelli: k.engelli || [], guvenilir: k.guvenilir || [], kendiAlanlar: [hesap.split('@')[1], ...(k.kendiAlanlar || [])] };
      const r = await gecmisTara({ imap, ayristir, db: vt, hesap, kullanici: sahip, kurallar, olcut: govde.olcut || { gonderen: ['edm'] },
        klasor: govde.klasor || 'INBOX', enCok: Math.min(Number(govde.enCok) || 25, 40), bastan: !!govde.bastan });
      if (r.karantina) await telegramUyar(`🛡️ Posta güvenliği (geçmiş taraması): ${r.karantina} posta karantinaya alındı (${hesap}).`);
      return cevap(r);
    }
    if (islem === 'getir') {
      const s = await satir();
      const g = await getir({ imap, ayristir, klasor: s.klasor, uid: s.uid });
      if (!s.okundu) await db.from('postalar').update({ okundu: true }).eq('id', s.id);
      return cevap(g);
    }
    if (islem === 'tasi') {
      const s = await satir();
      const hedef = govde.hedef === 'karantina' ? await karantinaKlasoru(imap) : 'INBOX';
      if (hedef === s.klasor) return cevap({ tamam: true });
      const yeniUid = await tasi({ imap, klasor: s.klasor, uid: s.uid, hedef });
      al(await db.from('postalar').update({ klasor: hedef, uid: yeniUid, guvenlik: { ...s.guvenlik, karantina: hedef !== 'INBOX', elle: true } }).eq('id', s.id));
      return cevap({ tamam: true, klasor: hedef, uid: yeniUid });
    }
    return cevap({ hata: 'bilinmeyen işlem' }, 400);
  } catch (e) {
    const m = String(e?.responseText || e?.message || e);
    return cevap({ hata: /auth|login|credentials|AUTHENTICATIONFAILED/i.test(m) ? 'Posta sunucusu giriş bilgilerini kabul etmedi (kullanıcı adı veya şifre).' : m }, 500);
  } finally { try { await imap?.logout(); } catch { /* bağlantı zaten kapanmış */ } }
});
