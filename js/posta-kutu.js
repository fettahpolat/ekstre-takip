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
export const ENCOK_GONDERIM = 35 * 1024 * 1024;   // posta sunucusu tek postada 50 MB kabul eder; ek postada yaklaşık üçte bir büyür
export const ALICI_SINIRI = 17 * 1024 * 1024;     // Gmail gibi alıcılar 25 MB'tan (kodlanmış) büyük postayı geri çevirir
export function gonderimDenetle(t = {}, ekBoyutu = 0) {
  const hatalar = [], uyarilar = [];
  const hepsi = ['kime', 'cc', 'bcc'].flatMap(k => adresCoz(t[k]).map(a => ({ ...a, alan: k })));
  if (!hepsi.length) hatalar.push('En az bir alıcı yazın.');
  for (const a of hepsi.filter(a => a.gecersiz)) hatalar.push(`"${a.adres}" geçerli bir e-posta adresi değil.`);
  if (hepsi.length > 100) hatalar.push('Bir postada en çok 100 alıcı olabilir.');
  if (ekBoyutu > ENCOK_GONDERIM) hatalar.push(`Ekler toplam ${Math.round(ekBoyutu / 1048576)} MB; tek postada en çok 35 MB gönderilebilir.`);
  else if (ekBoyutu > ALICI_SINIRI) uyarilar.push(`Ekler toplam ${Math.round(ekBoyutu / 1048576)} MB. Bazı alıcıların posta sunucusu (Gmail gibi) bu kadar büyük postayı geri çevirebilir.`);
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
