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
