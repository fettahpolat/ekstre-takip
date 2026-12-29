// @ts-nocheck
// OTOMATİK ÜRETİLDİ (node tools/posta-uret.mjs). Supabase Edge Function adı: posta. "Verify JWT" KAPALI olmalı (yetkiyi fonksiyon kendisi denetler).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { ImapFlow } from 'npm:imapflow@2';
import PostalMime from 'npm:postal-mime@4';
import nodemailer from 'npm:nodemailer@6';
import MailComposer from 'npm:nodemailer@6/lib/mail-composer/index.js';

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

/* ---------- İçerik taraması (virüs kontrolü): dosyanın içine bakar ----------
   Gerçek bir antivirüs motoru değildir; e-postayla gelen zararlı yazılımların bilinen taşıma yollarını yakalar:
   arşiv içine gizlenmiş program, şifreli arşiv, makrolu belge, PDF içinde komut/gömülü dosya, RTF içinde nesne, sahte giriş sayfası. */
const latin1 = (b, bas = 0, son = b.length) => { let s = ''; for (let i = bas; i < Math.min(son, b.length); i += 8192) s += String.fromCharCode(...b.subarray(i, Math.min(i + 8192, son, b.length))); return s; };
/* ZIP (docx/xlsx dahil) içindeki dosya adları ve şifreli mi? Merkezi dizinden okunur, dosya açılmaz. */
export function zipIcerik(b) {
  if (!b || b.length < 22) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let son = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { son = i; break; }
  if (son < 0) return null;
  const adet = v.getUint16(son + 10, true); let o = v.getUint32(son + 16, true);
  const adlar = []; let sifreli = false;
  for (let k = 0; k < adet && o + 46 <= b.length && v.getUint32(o, true) === 0x02014b50; k++) {
    if (v.getUint16(o + 8, true) & 1) sifreli = true;
    const n = v.getUint16(o + 28, true), e = v.getUint16(o + 30, true), c = v.getUint16(o + 32, true);
    adlar.push(new TextDecoder().decode(b.subarray(o + 46, o + 46 + n)));
    o += 46 + n + e + c;
  }
  return { adlar, sifreli };
}
export function icerikTara(ad, b) {
  if (!b || !b.length) return null;
  const uz = uzanti(ad), ic = icerikTuru(b);
  if (ic === 'zip') {
    const z = zipIcerik(b);
    if (z) {
      if (z.sifreli) return ['tehlikeli', 'Şifreli arşiv: virüs taramasından kaçmak için kullanılır, göndereni arayıp teyit etmeden açmayın'];
      const prog = z.adlar.find(x => CALISTIRILABILIR.has(uzanti(x)) || MAKROLU.has(uzanti(x)));
      if (prog) return ['tehlikeli', `Arşivin içinde program veya makrolu dosya var: ${prog.split('/').pop()}`];
      if (z.adlar.some(x => /vbaProject\.bin$/i.test(x))) return ['tehlikeli', 'Belgenin içinde gizli makro var'];
      if (z.adlar.some(x => /oleObject|activeX/i.test(x)) && !ARSIV.has(uz)) return ['supheli', 'Belgenin içinde gömülü nesne var'];
      if (ARSIV.has(uz) && z.adlar.length && z.adlar.every(x => /\.(pdf|jpe?g|png|xml|xlsx|docx|txt|csv)$/i.test(x) || x.endsWith('/'))) return ['temiz_arsiv', null];
      const ic2 = z.adlar.find(x => ARSIV.has(uzanti(x)) || SAYFA.has(uzanti(x)));
      if (ic2) return ['supheli', `Arşivin içinde başka arşiv veya web sayfası var: ${ic2.split('/').pop()}`];
    }
  }
  if (ic === 'pdf') {
    const t = latin1(b, 0, 4 * 1024 * 1024);
    if (/\/Launch\b/.test(t)) return ['tehlikeli', 'PDF açılınca program çalıştırmaya çalışıyor (/Launch)'];
    if (/\/EmbeddedFile\b/.test(t) && /\.(exe|scr|js|vbs|bat|cmd|hta|ps1|jar|lnk)\b/i.test(t)) return ['tehlikeli', 'PDF içine program gömülmüş'];
    if (/\/(JavaScript|JS)\b/.test(t)) return ['supheli', 'PDF içinde komut (JavaScript) var'];
    if (/\/EmbeddedFile\b/.test(t)) return ['supheli', 'PDF içinde gömülü dosya var'];
  }
  if (ic === 'ole') {
    const t = latin1(b, 0, 8 * 1024 * 1024);
    if (/_VBA_PROJECT|VBA[\s\S]{0,40}dir|Attribute VB_/.test(t)) return ['tehlikeli', 'Eski Office belgesinde makro var'];
  }
  const bas = latin1(b, 0, 2 * 1024 * 1024);
  if (/^\s*\{\\rt/.test(bas) && /\\objdata|\\object\b/.test(bas)) return ['tehlikeli', 'RTF belgesinde gömülü nesne var (bilinen saldırı yolu)'];
  if ((SAYFA.has(uz) || ic === 'html') && /<input[^>]+type\s*=\s*["']?password|<form[^>]+action\s*=\s*["']?https?:/i.test(bas)) return ['tehlikeli', 'Ek, şifre isteyen sahte bir giriş sayfası'];
  return null;
}

/* Tek ekin riski */
export function ekRiski({ ad, tur = '', boyut = 0, ilkBaytlar, icerik, virus } = {}) {
  const adTemiz = String(ad || 'adsız').replace(/[‎‏‪-‮⁦-⁩]/g, '');   // yönü ters çeviren gizli karakterler
  const uz = uzanti(adTemiz), ic = icerikTuru(ilkBaytlar);
  const r = (risk, neden) => ({ ad: adTemiz, tur, boyut, uzanti: uz, risk, neden, muhasebe: risk === 'guvenli' && MUHASEBE.has(uz) });
  if (adTemiz !== String(ad || 'adsız')) return r('tehlikeli', 'Dosya adında uzantıyı gizleyen yön karakteri var');
  if (virus?.zararli > 0) return r('tehlikeli', `Virüs veritabanında zararlı olarak kayıtlı (${virus.zararli} antivirüs)`);
  if (ic === 'exe') return r('tehlikeli', 'Dosyanın içi bir program (adı ne olursa olsun açmayın)');
  if (CALISTIRILABILIR.has(uz)) return r('tehlikeli', `.${uz} dosyası açılınca program çalıştırır`);
  const parcalar = adTemiz.toLowerCase().split('.').slice(1);
  if (parcalar.length >= 2 && CALISTIRILABILIR.has(parcalar.at(-1))) return r('tehlikeli', 'Çift uzantı: belge gibi görünen program');
  if (MAKROLU.has(uz)) return r('tehlikeli', 'Makro içeren Office dosyası');
  const tarama = icerik ? icerikTara(adTemiz, icerik) : null;
  if (tarama && tarama[0] !== 'temiz_arsiv') return r(tarama[0], tarama[1]);
  if (SAYFA.has(uz) || ic === 'html') return r('supheli', 'Web sayfası eki: sahte giriş sayfası olabilir');
  if (ARSIV.has(uz) && tarama?.[0] === 'temiz_arsiv') return r('guvenli', null);
  if (ARSIV.has(uz)) return r('supheli', 'Sıkıştırılmış dosya: içi kontrol edilemedi, açmadan önce göndereni teyit edin');
  if (ESKI_OFIS.has(uz) || ic === 'ole') return r('supheli', 'Eski Office biçimi makro taşıyabilir');
  if (uz === 'pdf' && ic && ic !== 'pdf') return r('supheli', 'Adı PDF ama içi PDF değil');
  if ((uz === 'jpg' || uz === 'jpeg') && ic && ic !== 'jpg') return r('supheli', 'Adı resim ama içi farklı');
  if (uz === 'png' && ic && ic !== 'png') return r('supheli', 'Adı resim ama içi farklı');
  return r('guvenli', null);
}

/* Bankaların ve kamu kurumlarının gerçek alan adları: bunlara benzeyen ama aynı olmayan adresler sahte sayılır */
export const RESMI_ALANLAR = ['ziraatbank.com.tr', 'ziraatkatilim.com.tr', 'garantibbva.com.tr', 'garanti.com.tr', 'yapikredi.com.tr', 'vakifbank.com.tr', 'vakifkatilim.com.tr', 'isbank.com.tr',
  'akbank.com', 'halkbank.com.tr', 'qnb.com.tr', 'qnbfinansbank.com', 'denizbank.com', 'enpara.com', 'teb.com.tr', 'ing.com.tr', 'kuveytturk.com.tr', 'albaraka.com.tr', 'turkiyefinans.com.tr',
  'sekerbank.com.tr', 'odeabank.com.tr', 'fibabanka.com.tr', 'gib.gov.tr', 'sgk.gov.tr', 'turkiye.gov.tr', 'ptt.gov.tr', 'hmb.gov.tr', 'edm.com.tr', 'edmbilisim.com.tr', 'edmbilisim.com', 'hepsiburada.com', 'trendyol.com'];
const RISKLI_UZANTI = new Set(['zip', 'mov', 'top', 'xyz', 'click', 'loan', 'work', 'rest', 'gq', 'tk', 'ml', 'cf', 'ga', 'cam', 'quest', 'sbs', 'cfd', 'icu', 'buzz', 'monster']);
const kok = d => { const p = String(d || '').split('.'); const i = p.length >= 3 && /^(com|net|org|gov|edu|k12|bel|av|gen|biz|info|web|tv)$/.test(p.at(-2)) ? -3 : -2; return p.slice(i)[0] || ''; };
const resmiMi = d => RESMI_ALANLAR.some(r => d === r || d.endsWith('.' + r));
/* Alan adı sahte mi? Türkçe dışı benzer harfler (Kiril "а" gibi), punycode, resmi bir alana çok benzeyen ad */
export function sahteAlan(d, kendiAlanlar = []) {
  d = String(d || '').toLowerCase().trim();
  if (!d) return null;
  if (/[^\x00-\x7f]/.test(d) || d.split('.').some(x => x.startsWith('xn--'))) return 'Alan adında Latin harfine benzeyen yabancı harfler var (punycode / Kiril): taklit adres';
  if (resmiMi(d) || kendiAlanlar.some(k => d === k || d.endsWith('.' + k))) return null;
  const k = kok(d);
  for (const r of [...RESMI_ALANLAR, ...kendiAlanlar]) {
    const rk = kok(r);
    if (rk.length < 4) continue;
    const u = uzaklik(k, rk);
    if (k !== rk && u > 0 && u <= (rk.length >= 8 ? 2 : 1)) return `Alan adı ${r} adresine çok benziyor ama aynı değil (${d})`;
    if (k === rk && d !== r) return `Alan adı ${r} ile aynı adı taşıyor ama uzantısı farklı (${d})`;
    if (k !== rk && rk.length >= 6 && k.includes(rk)) return `Alan adı ${r} markasını taşıyor ama resmi adresi değil (${d})`;
  }
  return null;
}
/* HTML içindeki bağlantılar: görünen yazı bir adres gösterip başka yere gidiyor mu, sahte alana gidiyor mu? */
export function baglantiKontrol(html = '', kendiAlanlar = []) {
  const sorun = [];
  const re = /<a\b[^>]*href\s*=\s*["']?([^"' >]+)[^>]*>([\s\S]*?)<\/a>/gi; let m, sayi = 0;
  while ((m = re.exec(String(html))) && sayi++ < 300) {
    const hedef = (/^https?:\/\/([^/:?#]+)/i.exec(m[1]) || [])[1]?.toLowerCase();
    if (!hedef) continue;
    const yazi = m[2].replace(/<[^>]+>/g, '').trim().toLowerCase();
    const gorunen = (/(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})/.exec(yazi) || [])[1];
    if (gorunen && gorunen.replace(/^www\./, '') !== hedef.replace(/^www\./, '') && !hedef.endsWith('.' + gorunen.replace(/^www\./, '')))
      sorun.push(`Bağlantı "${gorunen}" gösteriyor ama ${hedef} adresine gidiyor`);
    const s = sahteAlan(hedef, kendiAlanlar);
    if (s) sorun.push('Bağlantı: ' + s);
    if (RISKLI_UZANTI.has(hedef.split('.').pop())) sorun.push(`Bağlantı riskli uzantılı bir alana gidiyor (${hedef})`);
  }
  return [...new Set(sorun)].slice(0, 5);
}

/* Gmail'deki gibi kategori: kural tabanlı, kullanıcı elle değiştirebilir */
export const KATEGORILER = { birincil: 'Birincil', fatura: 'Faturalar', banka: 'Banka', resmi: 'Resmi kurum', santiye: 'Şantiye ve tedarikçi', bildirim: 'Bildirim ve reklam' };
export function kategoriBul(p = {}) {
  const adres = String(p.gonderen_adres || p.gonderen?.adres || '').toLowerCase(), d = alanAdi(adres);
  const t = n(`${p.gonderen_ad || p.gonderen?.ad || ''} ${p.konu || ''} ${p.onizleme || ''}`);
  if (/e-?fatura|e-?arsiv|fatura(niz)?\b|invoice|irsaliye|edm|uyumsoft|logo e|izibiz|foriba|qnb e-?solutions/.test(t) || /edm|efatura|earsiv|uyumsoft|izibiz/.test(d)) return 'fatura';
  if (/\.gov\.tr$|\.bel\.tr$|\.k12\.tr$/.test(d) || /\b(sgk|gelir idaresi|vergi dairesi|belediye|noter|tebligat|e-?devlet|icra|mahkeme|uyap|tapu|kep)\b/.test(t)) return 'resmi';
  if (RESMI_ALANLAR.slice(0, 22).some(r => d === r || d.endsWith('.' + r)) || /\b(banka|bankasi|hesap ozeti|ekstre|dekont|kredi karti|eft|havale|fast)\b/.test(t)) return 'banka';
  if (/\b(beton|demir|celik|nalbur|insaat|yapi denetim|hakedis|irsaliye|teklif|siparis|metraj|santiye|tesisat|elektrik malzeme|hirdavat|kereste|cimento)\b/.test(t)) return 'santiye';
  if (/^(no-?reply|noreply|bilgi|info|bulten|newsletter|kampanya|news|marketing|notification|bildirim)/.test(adres.split('@')[0]) || /\b(kampanya|indirim|firsat|abonelik|bulten|unsubscribe|abonelikten cik)\b/.test(t)) return 'bildirim';
  return 'birincil';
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

    // Sahte alan adı: kendi alanımıza veya bir banka/kurum alanına benzeyen, yabancı harfli, riskli uzantılı adresler
    const kendi = (kurallar.kendiAlanlar || []).filter(Boolean).map(x => x.toLowerCase());
    const sahte = sahteAlan(alan, kendi);
    if (sahte) puan += ekle(50, sahte);
    if (alan && RISKLI_UZANTI.has(alan.split('.').pop())) puan += ekle(15, `Gönderen riskli uzantılı bir alan adı kullanıyor (.${alan.split('.').pop()})`);
    // Banka / kamu kurumu adıyla ücretsiz veya alakasız adresten gelen posta
    if (KURUM.test(ad) && UCRETSIZ.has(alan))
      puan += ekle(35, `Gönderen adı "${p.gonderen?.ad}" bir kurum gibi görünüyor ama adres ${alan || 'belirsiz'}`);
    else if (KURUM.test(ad) && alan && b.dmarc !== 'pass' && !resmiMi(alan) && !sahte && /\b(banka|bankasi|gelir idaresi|sgk|e-?devlet)\b/.test(ad))
      puan += ekle(20, `Gönderen adı bir banka veya kurum adı taşıyor ama adres kurumun resmi alanı değil (${alan})`);
    // Kendi şirketimizin adıyla dışarıdan gelen posta (CEO / muhasebe taklidi)
    if (kendi.length && alan && !kendi.includes(alan) && kendi.some(k => kok(k).length >= 4 && ad.replace(/[^a-z0-9]/g, '').includes(kok(k))))
      puan += ekle(30, `Gönderen adı şirketimizin adını taşıyor ama adres dışarıdan (${alan})`);
    // Görünen adda Kiril / Yunan harfi (taklit)
    if (/[Ͱ-ϿЀ-ӿ]/.test(p.gonderen?.ad || '')) puan += ekle(20, 'Gönderen adında Latin harfine benzeyen yabancı harfler var');
    for (const b_ of baglantiKontrol(p.html, kendi)) puan += ekle(/gidiyor$|gidiyor \(/.test(b_) && !/sahte|benziyor|markasını|yabancı/.test(b_) ? 20 : 30, b_);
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
    if (/(acil|bugun|hemen|derhal|urgent)[^.]{0,60}(odeme|havale|eft|transfer)|(odeme|havale|eft)[^.]{0,60}(acil|bugun|hemen|derhal)/.test(govde))
      puan += ekle(10, 'Acele ödeme istiyor: dolandırıcıların sık kullandığı bir baskı yöntemi');
    if (/https?:\/\/(\d{1,3}\.){3}\d{1,3}|https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|cutt\.ly|is\.gd|shorturl\.at)\//.test(govde))
      puan += ekle(10, 'Kısaltılmış veya IP adresli bağlantı içeriyor');
  }
  puan = Math.min(puan, 99);
  const seviye = tehlikeliEk.length || puan >= 60 ? 'tehlikeli' : supheliEk.length || puan >= 30 ? 'supheli' : 'temiz';
  return { seviye, puan, guvenilir, nedenler: [...new Set(nedenler)], ekler, ...b, kategori: kategoriBul({ gonderen: p.gonderen, konu: p.konu, onizleme: String(p.metin || '').slice(0, 300) }) };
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

/* ===== Posta kutusu çekirdeği (js/posta-kutu.js) ===== */
/* Posta kutusu çekirdeği (017). Saf fonksiyonlardır: ağ, veritabanı ve DOM kullanmaz.
   Hem panelde (js/posta-ui.js) hem Supabase'deki "posta" fonksiyonunda çalışır (tools/posta-uret.mjs içine kopyalar).
   İçindekiler: adres çözme, konu kökü, konuşma (thread) gruplama, klasörler, Gmail gibi arama, filtreler,
   yanıt/iletme taslağı, güvenli HTML, erteleme zamanları, kısa tarih. */

const kucuk = s => String(s ?? '').toLocaleLowerCase('tr');
const sade = s => kucuk(s).replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]).replace(/i̇/g, 'i');
export const kacir = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------- Adresler ---------- */
const ADRES = /^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[a-z]{2,}$/i;
export const adresGecerli = a => ADRES.test(String(a || '').trim());
/* "Ad Soyad <a@b.com>, c@d.com; "Soyad, Ad" <e@f.com>" → [{ad, adres}] (geçersizler {adres, gecersiz:true}) */
export function adresCoz(metin) {
  const out = [], s = String(metin || '');
  let parca = '', tirnak = false, acili = 0;
  const bitir = () => {
    const p = parca.trim(); parca = '';
    if (!p) return;
    const m = /^(.*?)<([^<>]*)>\s*$/.exec(p);
    let ad = m ? m[1].trim().replace(/^"(.*)"$/, '$1').trim() : '', adres = (m ? m[2] : p).trim().replace(/^mailto:/i, '');
    if (!m && /\s/.test(adres)) { const a = adres.split(/\s+/).find(x => x.includes('@')); if (a) { ad = adres.replace(a, '').trim(); adres = a.replace(/[<>]/g, ''); } }
    out.push(adresGecerli(adres) ? { ad, adres: adres.toLowerCase() } : { ad, adres, gecersiz: true });
  };
  for (const c of s) {
    if (c === '"') tirnak = !tirnak;
    if (!tirnak && c === '<') acili++;
    if (!tirnak && c === '>') acili = Math.max(0, acili - 1);
    if (!tirnak && !acili && (c === ',' || c === ';' || c === '\n')) { bitir(); continue; }
    parca += c;
  }
  bitir();
  const gor = new Set();
  return out.filter(a => (a.gecersiz || !gor.has(a.adres)) && gor.add(a.adres));
}
export const adresYaz = a => (a?.ad ? `${/[",;<>@]/.test(a.ad) ? `"${a.ad.replace(/"/g, '')}"` : a.ad} <${a.adres}>` : a?.adres || '');
const adresler = metin => adresCoz(metin).filter(a => !a.gecersiz).map(a => a.adres);

/* Adres defteri: gelen postaların göndereni ve gönderilen postaların alıcıları; en çok yazışılan önce */
export function kisiler(postalar = [], hesap = '') {
  const m = new Map(), h = kucuk(hesap);
  const ekle = (ad, adres, tarih, puan) => {
    adres = kucuk(adres).trim(); if (!adresGecerli(adres) || adres === h) return;
    const k = m.get(adres) || { ad: '', adres, sayi: 0, son: '' };
    if (ad && !k.ad) k.ad = ad; k.sayi += puan; if (String(tarih || '') > k.son) k.son = String(tarih || '');
    m.set(adres, k);
  };
  for (const p of postalar) {
    if (p.taslak) continue;
    if (p.gonderildi) for (const a of adresCoz(`${p.alici || ''},${p.cc || ''}`)) { if (!a.gecersiz) ekle(a.ad, a.adres, p.tarih, 3); }
    else ekle(p.gonderen_ad, p.gonderen_adres, p.tarih, 1);
  }
  return [...m.values()].sort((a, b) => b.sayi - a.sayi || b.son.localeCompare(a.son));
}

/* ---------- Konu ---------- */
const ON_EK = /^\s*((re|r|aw|sv|fw|fwd|wg|tr|ynt|yanıt|yanit|ilt|İlt|ilet|İlet|iletilen|İletilen|cevap|antw|rv|enc)\s*(\[\d+\])?\s*[:：]\s*)+/i;
export const konuKoku = k => sade(String(k || '').replace(ON_EK, '')).replace(/\s+/g, ' ').trim();
export const yanitMi = k => ON_EK.test(String(k || ''));
export const yanitKonusu = k => (/^\s*(re|ynt)\s*:/i.test(k || '') ? k : `Re: ${String(k || '').replace(ON_EK, '')}`);
export const ileriKonusu = k => `Fwd: ${String(k || '').replace(ON_EK, '')}`;

/* ---------- Konuşmalar (thread) ----------
   Gmail gibi: yanıtlar başlıktaki Message-ID / In-Reply-To / References ile bağlanır.
   Eski postalarda bu başlıklar kayıtlı değilse, "Re:" gibi ön ekli posta aynı konu köklü ve aynı kişiyle yazışılmış
   önceki postaya bağlanır. Ön eksiz ve başlıksız aynı konulu postalar (her ay gelen "e-Fatura" gibi) birleştirilmez. */
const kimlikler = s => (String(s || '').match(/<[^<>\s]+>/g) || []).map(x => x.toLowerCase());
const karsiTaraf = (p, hesap) => new Set([p.gonderen_adres, ...adresler(p.alici), ...adresler(p.cc)].map(kucuk).filter(a => a && a !== kucuk(hesap)));
export function konusmalar(postalar = [], { hesap = '' } = {}) {
  const ata = new Map();
  const bul = x => { while (ata.get(x) !== x) { ata.set(x, ata.get(ata.get(x))); x = ata.get(x); } return x; };
  const birlestir = (a, b) => { if (!ata.has(a)) ata.set(a, a); if (!ata.has(b)) ata.set(b, b); const x = bul(a), y = bul(b); if (x !== y) ata.set(y, x); };
  const sirali = [...postalar].sort((a, b) => String(a.tarih || a.olusturma || '').localeCompare(String(b.tarih || b.olusturma || '')));
  const kimlikDugum = new Map();
  for (const p of sirali) {
    const d = 'p:' + p.id; if (!ata.has(d)) ata.set(d, d);
    const t = p.taslak || {};
    const kendi = kimlikler(p.mesaj_kimligi)[0];
    if (kendi) { kimlikDugum.set(kendi, d); birlestir(d, 'm:' + kendi); }
    for (const r of [...kimlikler(p.referanslar || t.referanslar), ...kimlikler(p.yanit_kimligi || t.yanit_kimligi)]) birlestir(d, 'm:' + r);
  }
  // Başlıksız yanıtlar: konu kökü + karşı taraf
  const sonKonu = new Map();
  for (const p of sirali) {
    const kok = konuKoku(p.konu || p.taslak?.konu);
    const baslikli = kimlikler(p.referanslar).length || kimlikler(p.yanit_kimligi).length || kimlikler(p.taslak?.referanslar).length;
    if (kok && !baslikli && yanitMi(p.konu || p.taslak?.konu)) {
      const aday = (sonKonu.get(kok) || []).slice().reverse().find(o => { const a = karsiTaraf(o, hesap); return [...karsiTaraf(p, hesap)].some(x => a.has(x)); });
      if (aday) birlestir('p:' + aday.id, 'p:' + p.id);
    }
    if (kok) sonKonu.set(kok, [...(sonKonu.get(kok) || []), p]);
  }
  const gruplar = new Map();
  for (const p of sirali) { const k = bul('p:' + p.id); if (!gruplar.has(k)) gruplar.set(k, []); gruplar.get(k).push(p); }
  return [...gruplar.values()].map(l => konusmaOzet(l)).sort((a, b) => b.siraTarih.localeCompare(a.siraTarih));
}
export function konusmaOzet(l, simdi = new Date().toISOString()) {
  const son = l.at(-1), ilk = l[0];
  const ertele = l.map(p => p.ertele).filter(Boolean).sort().at(-1) || null;
  const siraTarih = [son.tarih || son.olusturma || '', ertele && ertele <= simdi ? ertele : ''].sort().at(-1);
  const etiketler = [...new Set(l.flatMap(p => p.etiketler || []))];
  return { id: 'k:' + ilk.id, postalar: l, son, ilk, sayi: l.length, siraTarih, ertele,
    konu: (l.find(p => !p.taslak) || ilk).konu || ilk.taslak?.konu || '',
    okunmamis: l.some(p => !p.okundu && !p.taslak), yildiz: l.some(p => p.yildiz), onemli: l.some(p => p.onemli),
    ekli: l.some(p => (p.ekler || []).some(e => !e.satir_ici)), taslakVar: l.some(p => p.taslak), etiketler,
    seviye: l.some(p => p.seviye === 'tehlikeli' || p.seviye === 'engelli') ? 'tehlikeli' : l.some(p => p.seviye === 'supheli') ? 'supheli' : 'temiz' };
}

/* ---------- Klasörler ---------- */
export const KLASORLER = [
  ['gelen', 'Gelen kutusu'], ['yildizli', 'Yıldızlı'], ['ertelenen', 'Ertelenenler'], ['onemli', 'Önemli'], ['gonderilen', 'Gönderilmiş'],
  ['planli', 'Planlanmış'], ['taslak', 'Taslaklar'], ['hepsi', 'Tüm postalar'], ['karantina', 'Spam ve karantina'], ['cop', 'Çöp kutusu']];
export const karantinada = p => /karantina|spam|junk/i.test(p.klasor || '');
export const gonderilmis = p => !!p.gonderildi || /(^|[./])(sent|gönderilmiş|gonderilmis|sent items|sent messages|gönderilen)$/i.test(p.klasor || '');
export function klasordeMi(p, k, simdi = new Date().toISOString()) {
  if (p.taslak) return k === (p.planli ? 'planli' : 'taslak') || (k === 'hepsi' && !p.planli);
  if (k === 'cop') return !!p.cop;
  if (p.cop) return false;
  if (k === 'karantina') return karantinada(p);
  if (karantinada(p)) return false;
  const ertelendi = p.ertele && p.ertele > simdi;
  if (k.startsWith('etiket:')) return (p.etiketler || []).includes(k.slice(7));
  switch (k) {
    case 'hepsi': return true;
    case 'gelen': return !gonderilmis(p) && !p.arsiv && !ertelendi;
    case 'okunmamis': return !p.okundu && !gonderilmis(p) && !p.arsiv && !ertelendi;
    case 'yildizli': return !!p.yildiz;
    case 'onemli': return !!p.onemli;
    case 'ertelenen': return !!ertelendi;
    case 'gonderilen': return gonderilmis(p);
    case 'arsiv': return !!p.arsiv && !gonderilmis(p);
    default: return false;
  }
}

/* ---------- Arama (Gmail operatörleri, Türkçe karşılıklarıyla) ----------
   kimden:/from:  kime:/to:  cc:  konu:/subject:  ek:var/has:attachment  dosya:/filename:  etiket:/label:
   is:/durum: okunmamis|unread okunmus|read yildizli|starred onemli|important  in:/klasor: gelen|inbox gonderilen|sent taslak|drafts cop|trash spam|karantina hepsi|anywhere arsiv
   once:/before:  sonra:/after: (2026-12-01, 2026/12/01, 01.12.2026)  older_than:/newer_than: 3d 2w 1m 1y  larger:/smaller: 5M 300K
   "tam ifade"  -hariç  kelime1 OR kelime2 */
const ALAN = { kimden: 'from', from: 'from', kime: 'to', to: 'to', cc: 'cc', bcc: 'cc', konu: 'subject', subject: 'subject', ek: 'has', has: 'has',
  dosya: 'filename', filename: 'filename', etiket: 'label', label: 'label', is: 'is', durum: 'is', in: 'in', klasor: 'in', 'klasör': 'in',
  once: 'before', 'önce': 'before', before: 'before', sonra: 'after', after: 'after', older_than: 'older', newer_than: 'newer', larger: 'larger', buyuk: 'larger', 'büyük': 'larger', smaller: 'smaller', kucuk: 'smaller', 'küçük': 'smaller' };
const tarihCoz = s => {
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s) || null;
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};
const boyutCoz = s => { const m = /^(\d+(?:[.,]\d+)?)\s*([kmg]?)b?$/i.exec(s || ''); return m ? Number(m[1].replace(',', '.')) * ({ '': 1, k: 1024, m: 1048576, g: 1073741824 })[m[2].toLowerCase()] : null; };
const sureCoz = s => { const m = /^(\d+)\s*([dwmy]|g|h|a|y)$/i.exec(s || ''); return m ? Number(m[1]) * ({ d: 1, g: 1, w: 7, h: 7, m: 30, a: 30, y: 365 })[m[2].toLowerCase()] * 864e5 : null; };
export function aramaCoz(metin) {
  const s = { terimler: [], bos: true };
  const parcalar = String(metin || '').match(/-?[^\s:"]+:"[^"]*"|-?"[^"]*"|\S+/g) || [];
  let veya = false;
  for (let p of parcalar) {
    if (p === 'OR' || p === 'VEYA' || p === '|') { veya = true; continue; }
    const haric = p.startsWith('-') && p.length > 1; if (haric) p = p.slice(1);
    const m = /^([^\s:"]+):(.*)$/.exec(p);
    let alan = m && ALAN[kucuk(m[1])] ? ALAN[kucuk(m[1])] : 'metin';
    let deger = (alan === 'metin' ? p : m[2]).replace(/^"(.*)"$/, '$1');
    if (!deger && alan !== 'metin') continue;
    const t = { alan, deger, haric };
    if (alan === 'before' || alan === 'after') t.tarih = tarihCoz(deger);
    if (alan === 'larger' || alan === 'smaller') t.boyut = boyutCoz(deger);
    if (alan === 'older' || alan === 'newer') t.sure = sureCoz(deger);
    if (veya && s.terimler.length) { const o = s.terimler.pop(); s.terimler.push({ veya: [...(o.veya || [o]), t] }); } else s.terimler.push(t);
    veya = false;
  }
  s.bos = !s.terimler.length;
  s.klasor = s.terimler.find(t => t.alan === 'in' && !t.haric)?.deger || null;
  return s;
}
const IS = { okunmamis: 'unread', 'okunmamış': 'unread', unread: 'unread', okunmus: 'read', 'okunmuş': 'read', read: 'read', yildizli: 'starred', 'yıldızlı': 'starred', starred: 'starred',
  onemli: 'important', 'önemli': 'important', important: 'important', ertelenen: 'snoozed', snoozed: 'snoozed' };
const IN = { gelen: 'gelen', inbox: 'gelen', gonderilen: 'gonderilen', 'gönderilen': 'gonderilen', 'gönderilmiş': 'gonderilen', sent: 'gonderilen', taslak: 'taslak', taslaklar: 'taslak', drafts: 'taslak',
  cop: 'cop', 'çöp': 'cop', trash: 'cop', spam: 'karantina', karantina: 'karantina', hepsi: 'hepsi', anywhere: 'hepsi', arsiv: 'arsiv', 'arşiv': 'arsiv', planli: 'planli', scheduled: 'planli', ertelenen: 'ertelenen', snoozed: 'ertelenen' };
export const aramaKlasoru = s => (s?.klasor ? IN[sade(s.klasor)] || IN[kucuk(s.klasor)] || null : null);
function terimUyar(p, t, simdi) {
  const d = sade(t.deger), ic = x => sade(x).includes(d);
  const ekler = p.ekler || [];
  switch (t.alan) {
    case 'from': return ic(`${p.gonderen_ad || ''} ${p.gonderen_adres || ''}`);
    case 'to': return ic(`${p.alici || ''} ${p.taslak?.kime || ''}`);
    case 'cc': return ic(`${p.cc || ''} ${p.taslak?.cc || ''}`);
    case 'subject': return ic(p.konu || p.taslak?.konu);
    case 'has': return /^(var|attachment|ek|dosya|evet)$/.test(d) ? ekler.some(e => !e.satir_ici) : /^(yildiz|star)/.test(d) ? !!p.yildiz : ekler.some(e => ic(e.ad));
    case 'filename': return ekler.some(e => ic(e.ad) || sade(e.ad).endsWith('.' + d));
    case 'label': return (p.etiketler || []).some(e => sade(e) === d || sade(e).includes(d));
    case 'is': { const x = IS[kucuk(t.deger)] || IS[d]; return x === 'unread' ? !p.okundu : x === 'read' ? !!p.okundu : x === 'starred' ? !!p.yildiz : x === 'important' ? !!p.onemli : x === 'snoozed' ? !!(p.ertele && p.ertele > simdi) : false; }
    case 'in': { const k = IN[kucuk(t.deger)] || IN[d]; return k ? klasordeMi(p, k, simdi) : false; }
    case 'before': return t.tarih ? String(p.tarih || '').slice(0, 10) < t.tarih : true;
    case 'after': return t.tarih ? String(p.tarih || '').slice(0, 10) >= t.tarih : true;
    case 'older': return t.sure ? Date.parse(p.tarih || 0) < Date.parse(simdi) - t.sure : true;
    case 'newer': return t.sure ? Date.parse(p.tarih || 0) >= Date.parse(simdi) - t.sure : true;
    case 'larger': return t.boyut != null ? (p.boyut || 0) > t.boyut : true;
    case 'smaller': return t.boyut != null ? (p.boyut || 0) < t.boyut : true;
    default: return ic(`${p.gonderen_ad || ''} ${p.gonderen_adres || ''} ${p.alici || ''} ${p.cc || ''} ${p.konu || ''} ${p.onizleme || ''} ${ekler.map(e => e.ad).join(' ')} ${(p.etiketler || []).join(' ')} ${p.taslak ? `${p.taslak.kime || ''} ${p.taslak.konu || ''} ${p.taslak.metin || ''}` : ''}`);
  }
}
export function aramaUyar(p, sorgu, simdi = new Date().toISOString()) {
  const s = typeof sorgu === 'string' ? aramaCoz(sorgu) : sorgu;
  if (!s || s.bos) return true;
  return s.terimler.every(t => t.veya ? t.veya.some(x => terimUyar(p, x, simdi) !== x.haric) : terimUyar(p, t, simdi) !== t.haric);
}

/* ---------- Filtreler (Gmail "Bu gibi postaları filtrele") ----------
   filtre: { id, kimden, kime, konu, kelime, ekli, islem: { etiket, arsivle, yildiz, onemli, okundu, kategori } }
   Sunucu yeni postayı kaydederken uygular; panelde "Mevcut postalara da uygula" seçeneği vardır. */
export function filtreUyar(p, f = {}) {
  // Birden çok adres virgülle yazılabilir ("a@x.com, y.com"): biri uyarsa yeter
  const ic = (deger, hedef) => !deger || String(deger).split(/[,;]/).map(x => sade(x).trim()).filter(Boolean).some(x => sade(hedef).includes(x));
  if (!f.kimden && !f.kime && !f.konu && !f.kelime && !f.ekli) return false;
  return ic(f.kimden, `${p.gonderen_ad || ''} ${p.gonderen_adres || ''}`) && ic(f.kime, `${p.alici || ''} ${p.cc || ''}`)
    && (!f.konu || sade(p.konu).includes(sade(f.konu)))
    && (!f.kelime || aramaUyar(p, f.kelime))
    && (!f.ekli || (p.ekler || []).some(e => !e.satir_ici));
}
export function filtreUygula(p, filtreler = []) {
  const alan = {};
  for (const f of filtreler) {
    if (!filtreUyar(p, f)) continue;
    const i = f.islem || {};
    if (i.etiket) alan.etiketler = [...new Set([...(alan.etiketler || p.etiketler || []), i.etiket])];
    if (i.arsivle) alan.arsiv = true;
    if (i.yildiz) alan.yildiz = true;
    if (i.onemli) alan.onemli = true;
    if (i.okundu) alan.okundu = true;
    if (i.kategori) { alan.kategori = i.kategori; alan.kategori_elle = true; }
  }
  return alan;
}

/* ---------- Güvenli HTML ----------
   Asıl koruma panelde: posta, betik çalıştırmayan (sandbox) bir çerçevede, uzak resimleri engelleyen güvenlik kuralıyla gösterilir.
   Bu temizlik ikinci kattır: betik, form, çerçeve, olay öznitelikleri ve javascript: bağlantıları atılır. */
export function htmlTemizle(html = '', { cid = {} } = {}) {
  let h = String(html || '');
  h = h.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|iframe|object|embed|applet|frameset|frame|noscript|template|svg|math)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|iframe|object|embed|applet|frameset|frame|noscript|template|base|link|meta|form|input|button|textarea|select|option|svg|math)\b[^>]*>/gi, '')
    .replace(/\s(on[a-z]+|formaction|srcdoc|xmlns:xlink|xlink:href)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(href|src|background|action|poster|lowsrc|dynsrc)\s*=\s*("\s*(?:javascript|vbscript|data:text\/html|livescript)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html|livescript)[^']*'|(?:javascript|vbscript|livescript):[^\s>]+)/gi, '')
    .replace(/url\(\s*["']?\s*(?:javascript|vbscript|livescript)[^)]*\)/gi, 'none')
    .replace(/expression\s*\(|behavior\s*:|-moz-binding/gi, 'x')
    .replace(/@import[^;]*;?/gi, '');
  h = h.replace(/(["'(\s=])cid:([^"')\s>]+)/gi, (t, on, id) => { const v = cid[id] || cid[id.replace(/^<|>$/g, '')]; return v ? on + v : on + 'about:blank'; });
  const uzakResim = /<img\b[^>]*\ssrc\s*=\s*["']?\s*https?:/i.test(h) || /url\(\s*["']?\s*https?:/i.test(h) || /\sbackground\s*=\s*["']?\s*https?:/i.test(h);
  return { html: h, uzakResim };
}
/* Düz metin postayı HTML'e çevirir: kaçış, bağlantılar tıklanır hale gelir, ">" ile başlayan alıntılar soluk gösterilir */
export function metinHtml(metin = '') {
  return kacir(metin).replace(/(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)])/g, '<a href="$1">$1</a>')
    .split('\n').map(s => /^\s*&gt;/.test(s) ? `<span style="color:#777">${s}</span>` : s).join('<br>');
}
/* Çerçevede gösterilecek tam belge. resimler=false iken uzak resim ve stil dosyası yüklenmez (izleme pikseli çalışmaz). */
export function cerceveBelgesi(govde, { resimler = false, metin = false } = {}) {
  const csp = `default-src 'none'; img-src data: blob: about:${resimler ? ' https: http:' : ''}; style-src 'unsafe-inline'; font-src data:; media-src data:`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank">` +
    `<style>html,body{margin:0;padding:0}body{font:14px/1.5 Arial,Helvetica,sans-serif;color:#222;word-wrap:break-word;overflow-wrap:anywhere}` +
    `img{max-width:100%;height:auto}table{max-width:100%}pre{white-space:pre-wrap}blockquote{margin:0 0 0 .8ex;border-left:1px solid #ccc;padding-left:1ex}a{color:#1a5fb4}` +
    `${metin ? 'body{white-space:normal;font-family:Consolas,Menlo,monospace;font-size:13px}' : ''}</style></head><body>${govde}</body></html>`;
}

/* ---------- Yanıt ve iletme ---------- */
const tamTarih = t => { if (!t) return ''; const d = new Date(t); return isNaN(d) ? String(t) : d.toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }); };
/* p: posta satırı; icerik: getir sonucu ({ html, metin, kimden, kime, cc, yanitla, mesaj_kimligi, referanslar }); tur: yanit | tumune | ilet */
export function yanitTaslagi(p, icerik = {}, { tur = 'yanit', hesap = '', imza = '' } = {}) {
  const h = kucuk(hesap);
  const kimden = icerik.kimden || { ad: p.gonderen_ad || '', adres: p.gonderen_adres || '' };
  const kime = icerik.kime || adresCoz(p.alici), cc = icerik.cc || adresCoz(p.cc);
  const benden = kucuk(kimden.adres) === h || gonderilmis(p);
  const yanitla = icerik.yanitla?.adres ? icerik.yanitla : kimden;
  const govdeHtml = icerik.html || metinHtml(icerik.metin || p.onizleme || '');
  const imzaHtml = imza ? `<br><br><div class="imza">-- <br>${metinHtml(imza)}</div>` : '';
  const kimlik = icerik.mesaj_kimligi || p.mesaj_kimligi || '';
  const refs = [...new Set([...kimlikler(icerik.referanslar || p.referanslar), ...kimlikler(kimlik)])].slice(-20).join(' ');
  if (tur === 'ilet') {
    const bas = `---------- İletilen ileti ----------<br>Kimden: ${kacir(adresYaz(kimden))}<br>Tarih: ${kacir(tamTarih(p.tarih))}<br>Konu: ${kacir(p.konu || '')}<br>Kime: ${kacir(kime.map(adresYaz).join(', '))}${cc.length ? `<br>Cc: ${kacir(cc.map(adresYaz).join(', '))}` : ''}<br><br>`;
    return { kime: '', cc: '', bcc: '', konu: ileriKonusu(p.konu), html: `<br>${imzaHtml}<br><div class="alinti">${bas}${govdeHtml}</div>`, iletilen_id: p.id, yanit_kimligi: '', referanslar: refs };
  }
  let alici = benden ? kime : [yanitla];
  let kopya = [];
  if (tur === 'tumune') {
    const gor = new Set([h, ...alici.map(a => kucuk(a.adres))]);
    kopya = [...(benden ? [] : kime), ...cc].filter(a => a.adres && !gor.has(kucuk(a.adres)) && gor.add(kucuk(a.adres)));
  }
  const ust = `${kacir(tamTarih(p.tarih))} tarihinde ${kacir(adresYaz(kimden))} şunu yazdı:`;
  return { kime: alici.map(adresYaz).join(', '), cc: kopya.map(adresYaz).join(', '), bcc: '', konu: yanitKonusu(p.konu),
    html: `<br>${imzaHtml}<br><div class="alinti">${ust}<blockquote style="margin:0 0 0 .8ex;border-left:1px solid #ccc;padding-left:1ex">${govdeHtml}</blockquote></div>`,
    yanit_kimligi: kimlik, referanslar: refs, iletilen_id: null };
}
/* HTML'den gönderilecek düz metin (alternatif gövde) */
export function htmldenDuzMetin(html = '') {
  return String(html).replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr|h\d|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ').replace(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => (t.replace(/<[^>]+>/g, '') === h ? h : `${t.replace(/<[^>]+>/g, '')} (${h})`))
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
/* Gönderim öncesi denetim: alıcı, adres biçimi, boyut; "ek" deyip eki unutmak (Gmail gibi uyarır) */
export const ENCOK_GONDERIM = 20 * 1024 * 1024;
export function gonderimDenetle(t = {}, ekBoyutu = 0) {
  const hatalar = [], uyarilar = [];
  const hepsi = ['kime', 'cc', 'bcc'].flatMap(k => adresCoz(t[k]).map(a => ({ ...a, alan: k })));
  if (!hepsi.length) hatalar.push('En az bir alıcı yazın.');
  for (const a of hepsi.filter(a => a.gecersiz)) hatalar.push(`"${a.adres}" geçerli bir e-posta adresi değil.`);
  if (hepsi.length > 100) hatalar.push('Bir postada en çok 100 alıcı olabilir.');
  if (ekBoyutu > ENCOK_GONDERIM) hatalar.push(`Ekler toplam ${Math.round(ekBoyutu / 1048576)} MB; en çok 20 MB gönderilebilir.`);
  if (!String(t.konu || '').trim()) uyarilar.push('Konu boş.');
  const yazi = sade(htmldenDuzMetin(String(t.html || '').split('class="alinti"')[0]));
  if (!ekBoyutu && !t.iletilen_id && /\b(ekte|ekteki|ekli|ek olarak|ekde|ekinde|attached|attachment)\b/.test(yazi)) uyarilar.push('Yazıda "ekte" geçiyor ama ek eklenmemiş.');
  return { hatalar, uyarilar, alicilar: hepsi.filter(a => !a.gecersiz) };
}

/* ---------- Erteleme, tarih, boyut ---------- */
export function erteleSecenekleri(simdi = new Date()) {
  const d = new Date(simdi), saat = (g, h) => { const x = new Date(d); x.setDate(x.getDate() + g); x.setHours(h, 0, 0, 0); return x; };
  const bugunSonra = new Date(d); bugunSonra.setHours(d.getHours() + 3, 0, 0, 0);
  const gun = d.getDay(), cts = (6 - gun + 7) % 7 || 7, pzt = (8 - gun) % 7 || 7;
  const l = [];
  if (bugunSonra.getDate() === d.getDate() && bugunSonra.getHours() <= 20) l.push({ ad: 'Bugün daha sonra', zaman: bugunSonra });
  l.push({ ad: 'Yarın', zaman: saat(1, 8) });
  if (gun !== 5 && gun !== 6) l.push({ ad: 'Bu hafta sonu', zaman: saat(cts, 8) });
  l.push({ ad: 'Gelecek hafta', zaman: saat(pzt, 8) });
  return l.map(x => ({ ad: x.ad, zaman: x.zaman.toISOString() }));
}
export function postaTarihi(t, simdi = new Date()) {
  if (!t) return '';
  const d = new Date(t), s = new Date(simdi);
  if (isNaN(d)) return '';
  if (d.toDateString() === s.toDateString()) return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  if (d.getFullYear() === s.getFullYear()) return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  return d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}
export const boyutYaz = b => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round((b || 0) / 1024))} KB`);

/* Klavye kısayolları (Gmail ile aynı tuşlar) */
export const KISAYOLLAR = [
  ['c', 'Yeni posta yaz'], ['/', 'Aramaya git'], ['j / k', 'Sonraki / önceki konuşma'], ['o veya Enter', 'Konuşmayı aç'], ['u', 'Listeye dön'],
  ['e', 'Arşivle'], ['#', 'Çöpe at'], ['!', 'Spam (karantina)'], ['r', 'Yanıtla'], ['a', 'Tümünü yanıtla'], ['f', 'İlet'], ['s', 'Yıldızla'],
  ['x', 'Seç'], ['Shift + i', 'Okundu yap'], ['Shift + u', 'Okunmadı yap'], ['+', 'Önemli işaretle'], ['b', 'Ertele'], ['l', 'Etiket ekle'],
  ['g sonra i', 'Gelen kutusu'], ['g sonra s', 'Yıldızlı'], ['g sonra t', 'Gönderilmiş'], ['g sonra d', 'Taslaklar'], ['g sonra a', 'Tüm postalar'],
  ['Ctrl + Enter', 'Yazarken gönder'], ['Esc', 'Pencereyi kapat'], ['?', 'Bu listeyi göster']];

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

/* ===== Posta fonksiyonu (Supabase Edge Function: posta) =====
   Gizli anahtarlar (Supabase > Edge Functions > Secrets), değerlerini yalnız Fettah girer:
   POSTA_SUNUCU (mail.germbainsaat.com), POSTA_KULLANICI (info@germbainsaat.com), POSTA_SIFRE, isteğe bağlı POSTA_PORT (993),
   CRON_SECRET (bildirim ile aynı), isteğe bağlı TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID (karantina uyarısı), PANEL_ADRESI,
   isteğe bağlı VIRUSTOTAL_KEY (eklerin yalnız SHA-256 özeti sorulur; dosyanın kendisi gönderilmez).
   Posta gönderme (017): aynı kullanıcı adı ve şifreyle SMTP. Sunucu POSTA_SUNUCU, port 465 (SSL). Farklıysa isteğe bağlı POSTA_SMTP_SUNUCU, POSTA_SMTP_PORT.
   Supabase 25 ve 587 numaralı portlardan dışarı bağlantıya izin vermez; 465 kullanılır. */
const env = (a) => Deno.env.get(a) || '';
const gizliAnahtar = () => JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY');
const izinli = () => (env('PANEL_ADRESI') || 'https://fettahpolat.github.io').split(',').map(s => s.trim());
const al = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };

function cors(istek) {
  const o = istek.headers.get('origin') || '';
  // Yetki CORS'a değil oturum anahtarına (JWT, yalnız sistem sahibi) ve zamanlayıcı gizlisine bağlıdır. Bu yüzden istek yapan adres
  // yansıtılır: site PANEL_ADRESI dışında bir adresten (alan adı, www, yerel kopya) açılınca da tarayıcı isteği engellemez.
  const izin = izinli().map(x => { try { return new URL(x).origin; } catch { return x.replace(/\/+$/, ''); } });
  return { 'Access-Control-Allow-Origin': o || izin[0], 'Vary': 'Origin',
    'Access-Control-Allow-Headers': istek.headers.get('access-control-request-headers') || 'authorization, content-type, apikey, x-client-info, x-cron-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '600' };
}

function vtBagdastir(db, kullanici) {
  return {
    postaVar: async (h, o) => (al(await db.from('postalar').select('id').eq('user_id', kullanici).eq('hesap', h).eq('ozet', o).limit(1)) || []).length > 0,
    // 017 çalıştırılmamışsa yeni sütunlar (cc, yanıt başlıkları, gönderildi, etiket…) atılıp eski biçimle yazılır
    postaEkle: async (s) => {
      let r = await db.from('postalar').insert(s).select('id').single();
      if (r.error && /column|PGRST204|schema cache/i.test(`${r.error.code} ${r.error.message}`)) {
        const { cc, yanit_kimligi, referanslar, etiketler, gonderildi, taslak, planli, ertele, ...eski } = s;
        r = await db.from('postalar').insert(eski).select('id').single();
      }
      return al(r);
    },
    postaBul: async (id) => (al(await db.from('postalar').select('*').eq('user_id', kullanici).eq('id', id).limit(1)) || [])[0] || null,
    postaSil: async (id) => { al(await db.from('postalar').delete().eq('user_id', kullanici).eq('id', id)); },
    postaGuncelle: async (id, a) => { al(await db.from('postalar').update(a).eq('user_id', kullanici).eq('id', id)); },
    planlilar: async (simdi) => { const r = await db.from('postalar').select('*').eq('user_id', kullanici).not('taslak', 'is', null).lte('planli', simdi).limit(10); return r.error ? [] : r.data; },
    dosyaOku: async (yol) => { const r = await db.storage.from('belgeler').download(yol); if (r.error) throw new Error('Taslak eki okunamadı: ' + r.error.message); return new Uint8Array(await r.data.arrayBuffer()); },
    dosyaSil: async (yollar) => { await db.storage.from('belgeler').remove(yollar); },
    belgeBul: async (o) => (al(await db.from('belgeler').select('id').eq('user_id', kullanici).eq('ozet', o).limit(1)) || [])[0] || null,
    belgeEkle: async (s) => al(await db.from('belgeler').insert(s).select('id').single()),
    dosyaYaz: async (yol, bayt, tur) => { const r = await db.storage.from('belgeler').upload(yol, bayt, { contentType: tur, upsert: false }); if (r.error && !/exists|Duplicate/i.test(r.error.message)) throw new Error(r.error.message); },
    kutuEkle: async (s) => { al(await db.from('gelen_kutusu').insert(s)); },
    ayarOku: async (k) => (al(await db.from('ayarlar').select('deger').eq('user_id', kullanici).eq('anahtar', k).limit(1)) || [])[0]?.deger,
    ayarYaz: async (k, v) => { al(await db.from('ayarlar').upsert({ user_id: kullanici, anahtar: k, deger: v }, { onConflict: 'user_id,anahtar' })); },
  };
}

/* Virüs veritabanı: yalnız özet (hash) sorulur. Anahtar yoksa sorgu yapılmaz, yerel içerik taraması yine çalışır. */
function virusSorgusu() {
  const k = env('VIRUSTOTAL_KEY');
  if (!k) return undefined;
  let kalan = 4;   // ücretsiz anahtar dakikada 4 sorguya izin verir
  return async (ozet) => {
    if (kalan-- <= 0) return null;
    const r = await fetch(`https://www.virustotal.com/api/v3/files/${ozet}`, { headers: { 'x-apikey': k } });
    if (r.status === 404) return { zararli: 0, toplam: 0, bilinmiyor: true };
    if (!r.ok) return null;
    const st = (await r.json())?.data?.attributes?.last_analysis_stats || {};
    return { zararli: (st.malicious || 0) + (st.suspicious || 0), toplam: Object.values(st).reduce((a, b) => a + (Number(b) || 0), 0) };
  };
}

async function telegramUyar(metin) {
  if (!env('TELEGRAM_BOT_TOKEN') || !env('TELEGRAM_CHAT_ID')) return;
  await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: env('TELEGRAM_CHAT_ID'), text: metin.slice(0, 3900) }) }).catch(() => {});
}

/* SMTP: posta derleme (nodemailer MailComposer) ve gönderme. Bcc başlığı postaya yazılmaz, yalnız zarfa eklenir. */
const derle = (secenek) => new Promise((ok, red) => new MailComposer(secenek).compile().build((e, b) => (e ? red(e) : ok(new Uint8Array(b)))));
function smtpGonderici(hesap) {
  const port = Number(env('POSTA_SMTP_PORT') || 465);
  const t = nodemailer.createTransport({ host: env('POSTA_SMTP_SUNUCU') || env('POSTA_SUNUCU'), port, secure: port === 465, requireTLS: port !== 465 && env('POSTA_TLS') !== 'kapali',
    auth: { user: hesap, pass: env('POSTA_SIFRE') }, connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 60000,
    tls: env('POSTA_TLS') === 'kapali' ? { rejectUnauthorized: false } : undefined, ignoreTLS: env('POSTA_TLS') === 'kapali' });
  return async (ham, zarf) => {
    try { await t.sendMail({ envelope: zarf, raw: ham }); }
    catch (e) { const m = String(e?.response || e?.message || e); throw new Error(/auth|535|credentials/i.test(m) ? 'Giden posta sunucusu (SMTP) giriş bilgilerini kabul etmedi.' : /ETIMEDOUT|ECONNREFUSED|timeout/i.test(m) ? `Giden posta sunucusuna bağlanılamadı (port ${port}). Gerekirse POSTA_SMTP_SUNUCU / POSTA_SMTP_PORT ayarlayın.` : `Posta gönderilemedi: ${m}`); }
  };
}
const postaAyari = async (vt) => (await vt.ayarOku('posta_ayar')) || {};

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
      const kurallar = { engelli: k.engelli || [], guvenilir: k.guvenilir || [], kendiAlanlar: [hesap.split('@')[1], ...(k.kendiAlanlar || [])], filtreler: (await vt.ayarOku('posta_filtreleri')) || [] };
      const r = await tara({ imap, ayristir, db: vt, hesap, kullanici: sahip, kurallar, enCok: Number(govde.enCok) || 30, virusSorgu: virusSorgusu() });
      // Gönderilmiş klasörü (telefondan gönderilenler de görünsün) ve zamanı gelen planlı postalar
      try {
        const g = await gonderilenKlasoru(imap, { olustur: false });
        if (g) { const rg = await tara({ imap, ayristir, db: vt, hesap, kullanici: sahip, kurallar, enCok: 15, ilkGun: 30, klasor: g, durumAnahtari: 'posta_durum_gonderilen', gonderilen: true }); r.gonderilen = rg.yeni; if (rg.hata.length) r.hata.push(...rg.hata.map(x => 'Gönderilmiş: ' + x)); }
      } catch (e) { r.hata.push('Gönderilmiş klasörü taranamadı: ' + e.message); }
      try {
        const pg = await planliGonder({ imap, ayristir, db: vt, hesap, kullanici: sahip, adim: (await postaAyari(vt)).ad || '', derle, gonderici: smtpGonderici(hesap) });
        r.planli = pg.gonderilen; if (pg.hata.length) r.hata.push(...pg.hata.map(x => 'Planlı: ' + x));
      } catch (e) { r.hata.push('Planlı gönderim: ' + e.message); }
      if (r.karantina) await telegramUyar(`🛡️ Posta güvenliği: ${r.karantina} tehlikeli/engelli posta karantinaya alındı (${hesap}). Muhasebe Otomasyon > Posta > Karantina bölümünden bakabilirsiniz.`);
      return cevap(r);
    }
    if (islem === 'ara') return cevap(await ara({ imap, olcut: govde.olcut || { gonderen: ['edm'] }, klasor: govde.klasor || 'INBOX' }));
    if (islem === 'gecmis') {
      const k = (await vt.ayarOku('posta_kurallari')) || {};
      const kurallar = { engelli: k.engelli || [], guvenilir: k.guvenilir || [], kendiAlanlar: [hesap.split('@')[1], ...(k.kendiAlanlar || [])], filtreler: (await vt.ayarOku('posta_filtreleri')) || [] };
      const r = await gecmisTara({ imap, ayristir, db: vt, hesap, kullanici: sahip, kurallar, olcut: govde.olcut || { gonderen: ['edm'] },
        klasor: govde.klasor || 'INBOX', enCok: Math.min(Number(govde.enCok) || 25, 40), bastan: !!govde.bastan });
      if (r.karantina) await telegramUyar(`🛡️ Posta güvenliği (geçmiş taraması): ${r.karantina} posta karantinaya alındı (${hesap}).`);
      return cevap(r);
    }
    if (islem === 'getir') {
      const s = await satir();
      const g = await getir({ imap, ayristir, klasor: s.klasor, uid: s.uid });
      if (!s.okundu) { await db.from('postalar').update({ okundu: true }).eq('id', s.id); await bayrakYaz({ imap, klasor: s.klasor, uidler: [s.uid], ekle: ['\\Seen'] }).catch(() => {}); }
      // Eski postalarda konuşma başlıkları kayıtlı değilse ilk açılışta tamamlanır (017 yoksa sessizce geçer)
      if (!s.yanit_kimligi && !s.referanslar && (g.yanit_kimligi || g.referanslar || g.cc.length))
        await db.from('postalar').update({ yanit_kimligi: g.yanit_kimligi, referanslar: g.referanslar ? String(g.referanslar).slice(-2000) : null, cc: g.cc.map(adresYaz).join(', ').slice(0, 500) || null }).eq('id', s.id);
      return cevap(g);
    }
    if (islem === 'ek') { const s = await satir(); return cevap(await ekGetir({ imap, ayristir, klasor: s.klasor, uid: s.uid, no: govde.no, zorla: !!govde.zorla })); }
    if (islem === 'kaynak') { const s = await satir(); return cevap(await kaynakGetir({ imap, klasor: s.klasor, uid: s.uid })); }
    if (islem === 'bayrak') {
      // { ids, okundu?: bool, yildiz?: bool } → \Seen ve \Flagged (veritabanını panel zaten günceller)
      const satirlar = al(await db.from('postalar').select('id,klasor,uid').eq('user_id', sahip).in('id', (govde.ids || []).slice(0, 200))) || [];
      const ekle = [], cikar = [];
      if (govde.okundu === true) ekle.push('\\Seen'); if (govde.okundu === false) cikar.push('\\Seen');
      if (govde.yildiz === true) ekle.push('\\Flagged'); if (govde.yildiz === false) cikar.push('\\Flagged');
      let n = 0;
      for (const k of [...new Set(satirlar.filter(x => x.uid).map(x => x.klasor))]) n += await bayrakYaz({ imap, klasor: k, uidler: satirlar.filter(x => x.klasor === k && x.uid).map(x => x.uid), ekle, cikar });
      return cevap({ tamam: n });
    }
    if (islem === 'gonder') {
      // { kime, cc, bcc, konu, html, ekler:[{ad,tur,veri(base64)}], yanit_kimligi, referanslar, iletilen_id, ekleri_ilet, taslak_id }
      const ekler = (govde.ekler || []).map(e => ({ ad: e.ad, tur: e.tur, icerik: base64Coz(e.veri) }));
      if (govde.iletilen_id && govde.ekleri_ilet !== false) {
        const o = await vt.postaBul(govde.iletilen_id);
        if (o?.uid) ekler.push(...await iletilenEkler({ imap, ayristir, klasor: o.klasor, uid: o.uid }));
      }
      const r = await gonder({ imap, db: vt, hesap, kullanici: sahip, adim: (await postaAyari(vt)).ad || '', derle, gonderici: smtpGonderici(hesap), posta: { ...govde, ekler } });
      if (govde.taslak_id) {
        const t = await vt.postaBul(govde.taslak_id);
        if (t?.taslak) { await vt.postaSil(t.id); const yollar = (t.taslak.ekler || []).map(e => e.yol).filter(Boolean); if (yollar.length) await vt.dosyaSil(yollar).catch(() => {}); }
      }
      return cevap(r);
    }
    if (islem === 'tasi') {
      const s = await satir();
      const hedef = govde.hedef === 'karantina' ? await karantinaKlasoru(imap) : 'INBOX';
      if (hedef === s.klasor) return cevap({ tamam: true });
      const yeniUid = await tasi({ imap, klasor: s.klasor, uid: s.uid, hedef });
      al(await db.from('postalar').update({ klasor: hedef, uid: yeniUid, guvenlik: { ...s.guvenlik, karantina: hedef !== 'INBOX', elle: true } }).eq('id', s.id));
      return cevap({ tamam: true, klasor: hedef, uid: yeniUid });
    }
    // Çöp kutusu, geri alma ve kalıcı silme: tek posta (id) ya da toplu (ids, en çok 100)
    if (['cop', 'geri', 'kalici_sil'].includes(islem)) {
      const idler = (Array.isArray(govde.ids) ? govde.ids : [govde.id]).filter(Boolean).slice(0, 100);
      const satirlar = al(await db.from('postalar').select('*').eq('user_id', sahip).in('id', idler)) || [];
      const cop = islem === 'geri' ? null : await copKlasoru(imap);
      let tamam = 0; const hatalar = [];
      for (const s of satirlar) {
        try {
          if (islem === 'cop') {
            const yeniUid = s.uid && s.klasor !== cop ? await tasi({ imap, klasor: s.klasor, uid: s.uid, hedef: cop }) : s.uid;
            al(await db.from('postalar').update({ klasor: cop, uid: yeniUid, cop: new Date().toISOString(), arsiv: false, guvenlik: { ...s.guvenlik, onceki_klasor: s.klasor } }).eq('id', s.id));
          } else if (islem === 'geri') {
            const hedef = s.guvenlik?.onceki_klasor || 'INBOX';
            const yeniUid = s.uid && s.klasor !== hedef ? await tasi({ imap, klasor: s.klasor, uid: s.uid, hedef }) : s.uid;
            al(await db.from('postalar').update({ klasor: hedef, uid: yeniUid, cop: null }).eq('id', s.id));
          } else {
            if (!s.cop) throw new Error('Kalıcı silme yalnız çöp kutusundaki posta için yapılır');
            if (s.uid) await kaliciSil({ imap, klasor: s.klasor, uid: s.uid });
            al(await db.from('postalar').delete().eq('id', s.id));
          }
          tamam++;
        } catch (e) { hatalar.push(String(e?.message || e)); }
      }
      return cevap({ tamam, hatalar });
    }
    return cevap({ hata: 'bilinmeyen işlem' }, 400);
  } catch (e) {
    const m = String(e?.responseText || e?.message || e);
    return cevap({ hata: /auth|login|credentials|AUTHENTICATIONFAILED/i.test(m) ? 'Posta sunucusu giriş bilgilerini kabul etmedi (kullanıcı adı veya şifre).' : m }, 500);
  } finally { try { await imap?.logout(); } catch { /* bağlantı zaten kapanmış */ } }
});
