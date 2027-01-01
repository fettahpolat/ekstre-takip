/* Google Drive yedeği: saf yardımcılar. Yedeği kullanıcının kendi Google hesabındaki Apps Script alır (driveKodu); Supabase'de Google anahtarı tutulmaz.
   Betik supabase/functions/yedek'e bağlanır; o fonksiyon kayıtları yalnız okur. Sitede anahtarın kendisi değil özeti saklanır. */

export const SURUM = 4;   // betik değişince artar; site, Google'daki betiğin eski kaldığını bundan anlar
/* Yalnız Drive'da duran dosyanın adresi; dosya sitedeyse null */
export const driveAdresi = b => (b?.depodan_silindi && /^[\w-]{10,100}$/.test(b.drive_id || '') ? `https://drive.google.com/file/d/${b.drive_id}/view` : null);

/* Sayfa içinde gösterme (SURUM 3): betik web uygulaması olarak yayınlanınca site, yalnız Drive'da duran dosyayı ondan alır.
   Site önce yedek fonksiyonundan 5 dakikalık imzalı bilet ister; betik imzayı kendi anahtarının özetiyle denetler. */
export const goruntuAdresi = u => (typeof u === 'string' && /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,200}\/exec$/.test(u.trim()) ? u.trim() : null);
export const biletAdresi = (adres, bilet) => {
  const a = goruntuAdresi(adres);
  if (!a || !/^[\w-]{10,100}$/.test(bilet?.id || '') || !/^\d{10,14}$/.test(String(bilet?.son || '')) || !/^[0-9a-f]{64}$/.test(bilet?.imza || '')) return null;
  return `${a}?id=${bilet.id}&son=${bilet.son}&imza=${bilet.imza}`;
};
/* Betiğin cevabı: { icerik: base64, tur, ad } veya { hata } */
export function betikCevabi(j) {
  if (!j || typeof j !== 'object') throw new Error('Drive\'dan anlaşılır cevap gelmedi.');
  if (j.hata) throw new Error(`Drive: ${j.hata}`);
  if (typeof j.icerik !== 'string') throw new Error('Drive\'dan dosya gelmedi.');
  const ham = atob(j.icerik), v = new Uint8Array(ham.length);
  for (let i = 0; i < ham.length; i++) v[i] = ham.charCodeAt(i);
  return { buffer: v.buffer, tur: String(j.tur || ''), ad: String(j.ad || '') };
}

export const anahtarUret = (rastgele = crypto.getRandomValues(new Uint8Array(32))) => [...rastgele].map(x => x.toString(16).padStart(2, '0')).join('');

/* Ayarlar sayfasındaki durum satırı. ayar: { ozet }, durum: { tarih, kayit, dosya, toplam, eksik, kalan } */
export function driveDurumu(ayar, durum, bugun) {
  if (!ayar?.ozet) return { tur: 'kapali', yazi: 'Kurulmadı.' };
  if (!durum?.tarih || (ayar.kuruldu && durum.tarih < ayar.kuruldu)) return { tur: 'bekliyor', yazi: 'Kod hazırlandı, ilk yedek bekleniyor.' };
  const gun = Math.round((Date.parse(bugun) - Date.parse(durum.tarih)) / 864e5), tarih = durum.tarih.split('-').reverse().join('.');
  const sorun = [durum.eksik ? `${durum.eksik} dosya alınamadı` : '', durum.kalan ? `${durum.kalan} dosya sonraki çalışmaya kaldı` : ''].filter(Boolean).join(', ');
  const yazi = `Son Drive yedeği: ${tarih} (${durum.kayit} kayıt, ${durum.toplam} dosya)${sorun ? '; ' + sorun : ''}.`;
  if (gun > 1) return { tur: 'gecikti', yazi: `${yazi} ${gun} gündür Drive'a yeni bilgi gitmedi; Google'daki betiği açıp "yedekle"yi çalıştırın.` };
  return { tur: sorun ? 'eksik' : 'tamam', yazi };
}

export const driveKodu = ({ adres, anahtar }) => {
  if (!/^https:\/\/[\w.-]+\/functions\/v1\/yedek$/.test(adres) || !/^[0-9a-f]{64}$/.test(anahtar)) throw new Error('Yedek adresi veya anahtarı geçersiz.');
  return BETIK.replace('__ADRES__', adres).replace('__ANAHTAR__', anahtar).replace('__SURUM__', SURUM);
};

const BETIK = String.raw`/* Muhasebe yedeği: siteden okur, bu Google hesabının Drive'ına yazar.
   Bir kez "kur" çalıştırılır; sonra saatte bir kendiliğinden çalışır.
   Ekleme, değişiklik ve silme siteden Drive'a gelir; Drive'da yapılan değişiklik siteye gitmez. Bu kodu kimseyle paylaşmayın. */
var ADRES = '__ADRES__';
var ANAHTAR = '__ANAHTAR__';
var SURUM = __SURUM__;
var KLASOR = 'Muhasebe Yedek';
var SURE = 270000;      // Google en çok 6 dakika çalıştırır; 4,5 dakikada durup kalanı sonraya bırakır
var SAKLA_GUN = 30;     // günlük kayıt dosyaları; her ayın ilk yedeği hep kalır

/* Sitenin "Görüntüle" düğmesi: yalnız bu klasördeki dosyayı, sitenin 5 dakikalık imzalı biletiyle verir.
   Dağıt > Yeni dağıtım > Web uygulaması; "Şu kullanıcı olarak çalıştır: Ben", "Erişimi olanlar: Herkes". Adresi sitede Ayarlar'a yapıştırın. */
function doGet(e) {
  var p = (e && e.parameter) || {}, simdi = Date.now();
  var cikti = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  try {
    if (!/^[\w-]{10,100}$/.test(p.id || '') || !/^\d{10,14}$/.test(p.son || '') || !/^[0-9a-f]{64}$/.test(p.imza || '')) return cikti({ hata: 'geçersiz istek' });
    var son = Number(p.son);
    if (son < simdi || son > simdi + 10 * 60000) return cikti({ hata: 'bağlantının süresi doldu, sayfayı yenileyin' });
    var anahtar = ozet_(Utilities.newBlob(ANAHTAR).getBytes());
    if (!esit_(onaltilik_(Utilities.computeHmacSha256Signature(p.id + '.' + p.son, anahtar)), p.imza)) return cikti({ hata: 'imza tutmadı' });
    var kok = PropertiesService.getScriptProperties().getProperty('klasor'), d = DriveApp.getFileById(p.id);
    if (!kok || d.isTrashed() || !icinde_(d, kok)) return cikti({ hata: 'dosya yedek klasöründe değil' });
    if (d.getSize() > 25 * 1048576) return cikti({ hata: 'dosya çok büyük, indirin' });
    return cikti({ icerik: Utilities.base64Encode(d.getBlob().getBytes()), tur: d.getMimeType(), ad: d.getName() });
  } catch (err) { return cikti({ hata: 'dosya alınamadı' }); }
}
function onaltilik_(bayt) { return bayt.map(function (x) { return ((x + 256) % 256).toString(16).padStart(2, '0'); }).join(''); }
function esit_(a, b) { if (a.length !== b.length) return false; var f = 0; for (var i = 0; i < a.length; i++) f |= a.charCodeAt(i) ^ b.charCodeAt(i); return f === 0; }
function icinde_(d, kokId) {
  var l = [d];
  for (var n = 0; n < 6 && l.length; n++) {
    var sonraki = [];
    for (var i = 0; i < l.length; i++) { var u = l[i].getParents(); while (u.hasNext()) { var k = u.next(); if (k.getId() === kokId) return true; sonraki.push(k); } }
    l = sonraki;
  }
  return false;
}

function kur() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'yedekle') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('yedekle').timeBased().everyHours(1).create();
  yedekle();
}

function yedekle() {
  var kilit = LockService.getScriptLock();
  if (!kilit.tryLock(1000)) return;
  try { calis_(); } finally { kilit.releaseLock(); }
}

function calis_() {
  var bas = Date.now(), bugun = Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd'), oz = PropertiesService.getScriptProperties();
  var plan = iste_({ islem: 'plan' }), izler = plan.izler, sayi = 0;
  Object.keys(izler).forEach(function (t) { sayi += izler[t].adet; });

  // Son yedekten beri değişen yoksa hiçbir şey indirilmez; günde bir kez yine de baştan sona denetlenir
  var genel = JSON.stringify(Object.keys(izler).sort().map(function (t) { return izler[t].iz; })), durum = bugun + ' ' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, genel));
  if (oz.getProperty('durum') === durum) {
    iste_({ islem: 'bitti', kayit: sayi, dosya: 0, toplam: Number(oz.getProperty('toplam')) || 0, eksik: 0, kalan: 0, surum: SURUM });
    Logger.log('Değişiklik yok.');
    return;
  }

  var kayitlar = {}, ek = {};
  plan.tablolar.forEach(function (t) { kayitlar[t] = tablo_(t); });
  plan.ek.forEach(function (t) { ek[t] = tablo_(t); });
  var kok = kokKlasor_(), kayitKlasoru = altKlasor_(kok, 'Kayıtlar');
  jsonYaz_(kayitKlasoru, 'kayitlar-' + bugun + '.json', kayitlar);
  jsonYaz_(kayitKlasoru, 'sohbet-ve-gecmis-' + bugun + '.json', ek);
  eskileriAt_(kayitKlasoru, bugun);
  var s = dosyalar_(altKlasor_(kok, 'Dosyalar'), altKlasor_(kok, 'Silinenler'), kayitlar.belgeler || [], bas);

  var tabloTamam = false, tabloHatasi = null;
  try { tabloTamam = eTablo_(kok, Object.assign({}, kayitlar, ek), izler, bas, oz); } catch (e) { tabloHatasi = e; }   // tablo yazılamasa da asıl yedek tamamdır
  if (tabloTamam && !s.eksik.length && !s.kalan) { oz.setProperty('toplam', String(s.toplam)); oz.setProperty('durum', durum); }

  iste_({ islem: 'bitti', kayit: sayi, dosya: s.yeni, toplam: s.toplam, eksik: s.eksik.length, kalan: s.kalan, surum: SURUM });
  Logger.log('Bitti: ' + sayi + ' kayıt, ' + s.yeni + ' yeni dosya, ' + s.tasinan + ' dosya Silinenler\'e taşındı, Drive\'da ' + s.toplam + ' dosya' + (s.kalan ? ', ' + s.kalan + ' dosya sonraki çalışmaya kaldı' : '') + (s.silinen ? ', ' + s.silinen + ' dosya siteden kaldırıldı' : '') + '.');
  if (s.eksik.length) throw new Error(s.eksik.length + ' dosya alınamadı: ' + s.eksik.slice(0, 5).join(', '));   // Google hatayı e-postayla bildirir
  if (tabloHatasi) throw tabloHatasi;
}

/* Okumak için: her tablo ayrı sayfa, bağlı kayıtların adıyla. Yalnız değişen sayfa yeniden yazılır. */
function eTablo_(kok, tumu, izler, bas, oz) {
  var id = oz.getProperty('etablo'), dosya = null, onceki = {};
  if (id) { try { var f = DriveApp.getFileById(id); if (!f.isTrashed()) { dosya = SpreadsheetApp.openById(id); onceki = JSON.parse(oz.getProperty('etabloIz') || '{}'); } } catch (e) { /* silinmiş: yenisi açılır */ } }
  if (!dosya) {
    dosya = SpreadsheetApp.create('Muhasebe kayıtları (yalnız okumak için)');
    DriveApp.getFileById(dosya.getId()).moveTo(kok); oz.setProperty('etablo', dosya.getId());
  }
  var adlar = {};
  Object.keys(tumu).forEach(function (t) { tumu[t].forEach(function (x) { if (x.id && (x.ad || x.baslik)) adlar[x.id] = x.ad || x.baslik; }); });
  var tamam = true;
  Object.keys(izler).forEach(function (t) {
    if (onceki[t] === izler[t].iz) return;
    if (Date.now() - bas > SURE) { tamam = false; return; }
    var satirlar = tumu[t], sayfa = dosya.getSheetByName(t);
    if (!satirlar.length && !sayfa) { onceki[t] = izler[t].iz; return; }
    if (!sayfa) sayfa = dosya.insertSheet(t);
    sayfa.clearContents();
    if (satirlar.length) {
      var sutun = Object.keys(satirlar[0]).filter(function (k) { return k !== 'user_id'; });
      var veri = [sutun].concat(satirlar.map(function (x) { return sutun.map(function (k) { return hucre_(/_id$/.test(k) && adlar[x[k]] ? adlar[x[k]] : x[k]); }); }));
      if (sayfa.getMaxRows() < veri.length) sayfa.insertRowsAfter(sayfa.getMaxRows(), veri.length - sayfa.getMaxRows());
      if (sayfa.getMaxColumns() < sutun.length) sayfa.insertColumnsAfter(sayfa.getMaxColumns(), sutun.length - sayfa.getMaxColumns());
      sayfa.getRange(1, 1, veri.length, sutun.length).setValues(veri);
      sayfa.setFrozenRows(1);
    }
    onceki[t] = izler[t].iz;
  });
  oz.setProperty('etabloIz', JSON.stringify(onceki));
  return tamam;
}
/* Postadan gelen metin formül gibi çalışmasın, baştaki sıfır düşmesin diye başına ' konur */
function hucre_(x) {
  if (x === null || x === undefined) return '';
  if (typeof x === 'number' || typeof x === 'boolean') return x;
  var m = (typeof x === 'object' ? JSON.stringify(x) : String(x)).slice(0, 45000);
  return /^[\s=+\-@0']/.test(m) ? "'" + m : m;
}

function iste_(govde) {
  var kod = 0, metin = '';
  for (var i = 0; i < 3; i++) {
    if (i) Utilities.sleep(3000 * i);
    var r = UrlFetchApp.fetch(ADRES, { method: 'post', contentType: 'application/json', headers: { 'x-yedek-anahtar': ANAHTAR }, payload: JSON.stringify(govde), muteHttpExceptions: true });
    kod = r.getResponseCode(); metin = r.getContentText('UTF-8');
    if (kod === 200) return JSON.parse(metin);
    if (kod < 500) break;
  }
  if (kod === 401) throw new Error('Site bu anahtarı tanımadı. Sitede Ayarlar > Google Drive yedeği bölümünden yeni kod alıp buradakinin yerine yapıştırın.');
  throw new Error('Site yanıt vermedi (' + kod + '): ' + metin.slice(0, 200));
}

function tablo_(ad) {
  var satirlar = [], sonra = null;
  do { var r = iste_({ islem: 'tablo', ad: ad, sonra: sonra }); satirlar = satirlar.concat(r.satirlar); sonra = r.devam; } while (sonra !== null);
  return satirlar;
}

function kokKlasor_() {
  var ozellik = PropertiesService.getScriptProperties(), id = ozellik.getProperty('klasor');
  if (id) { try { var k = DriveApp.getFolderById(id); if (!k.isTrashed()) return k; } catch (e) { /* silinmiş: yenisi açılır */ } }
  var yeni = DriveApp.createFolder(KLASOR);
  ozellik.setProperty('klasor', yeni.getId());
  return yeni;
}
function altKlasor_(ust, ad) { var l = ust.getFoldersByName(ad); return l.hasNext() ? l.next() : ust.createFolder(ad); }

function jsonYaz_(klasor, ad, veri) {
  var metin = JSON.stringify(veri), eski = klasor.getFilesByName(ad), blob = Utilities.newBlob(metin, 'application/json', ad);
  if (!eski.hasNext()) { klasor.createFile(blob); return; }
  var d = eski.next();
  if (blob.getBytes().length < 9e6) { d.setContent(metin); return; }   // Google yerinde yazmayı 10 MB'la sınırlar
  klasor.createFile(blob); d.setTrashed(true);   // eskisi, yenisi yazıldıktan sonra
}

/* Kuryeyle kaydedilen dosya baştan Drive'dadır, burada aranmaz. Klasör: Dosyalar / yıl / ay. Sitede silinen dosya Drive'da Silinenler klasörüne taşınır, yok edilmez. */
function dosyalar_(kok, silinenler, belgeler, bas) {
  var aylar = {}, isler = [], toplam = 0, yeni = 0, eksik = [], kalan = 0, olmasi = {}, fazla = [], dosya = {}, duran = 0, tasinan = 0;
  belgeler = belgeler.filter(function (b) { return !b.kurye; });
  belgeler.forEach(function (b) { olmasi[b.yol.split('/').slice(-3).join('/')] = true; });
  var yl = kok.getFolders();
  while (yl.hasNext()) {
    var y = yl.next(), al = y.getFolders();
    while (al.hasNext()) {
      var a = al.next(), ay = y.getName() + '/' + a.getName(), l = a.getFiles(), var_ = {};
      while (l.hasNext()) {
        var d = l.next(), ad = d.getName();
        if (!/^[0-9a-f]{8,64}-/.test(ad)) continue;   // elle konan dosyaya dokunulmaz
        if (d.isTrashed()) continue;
        duran++;
        if (olmasi[ay + '/' + ad]) { var_[ad] = d.getSize(); dosya[ay + '/' + ad] = d; } else fazla.push(d);
      }
      aylar[ay] = { klasor: a, var_: var_ };
    }
  }
  // Bir hata yüzünden liste boş veya yarım gelirse arşiv boşaltılmasın
  if (fazla.length > 10 && fazla.length > duran / 2) throw new Error('Sitede dosyaların yarısından çoğu görünmüyor (' + fazla.length + ' / ' + duran + '). Güvenlik için Drive\'da hiçbir dosya taşınmadı.');
  fazla.forEach(function (d) { d.moveTo(silinenler); tasinan++; });
  belgeler.forEach(function (b) {
    var p = b.yol.split('/').slice(-3), ay = p[0] + '/' + p[1];
    if (!aylar[ay]) aylar[ay] = { klasor: altKlasor_(altKlasor_(kok, p[0]), p[1]), var_: {} };
    var boy = aylar[ay].var_[p[2]];
    if (boy !== undefined && (!b.boyut || Number(b.boyut) === boy)) { toplam++; return; }
    if (b.depodan_silindi) { eksik.push(p[2] + ' (yalnız Drive\'daydı ve orada bulunamadı; Drive çöp kutusundan geri alın)'); return; }
    aylar[ay].var_[p[2]] = Number(b.boyut) || 0;   // aynı dosya iki kayıtta geçerse bir kez iner
    isler.push({ yol: b.yol, ad: p[2], boyut: Number(b.boyut) || 0, klasor: aylar[ay].klasor });
  });
  for (var i = 0; i < isler.length; i += 20) {
    if (Date.now() - bas > SURE) { kalan = isler.length - i; break; }
    var grup = isler.slice(i, i + 20), adresler = iste_({ islem: 'baglanti', yollar: grup.map(function (x) { return x.yol; }) }).adresler;
    grup.forEach(function (x) {
      try {
        var blob = null, sorun = 'bağlantı yok';
        if (adresler[x.yol]) {
          var r = UrlFetchApp.fetch(adresler[x.yol], { muteHttpExceptions: true });
          if (r.getResponseCode() !== 200) sorun = 'kod ' + r.getResponseCode();
          else { blob = r.getBlob(); sorun = boyutSorunu_(blob, x.boyut); }
        }
        if (sorun) {   // ikinci yol: dosya bağlantıyla değil, metne çevrilmiş olarak gelir
          var d = iste_({ islem: 'dosya', yol: x.yol });
          blob = Utilities.newBlob(Utilities.base64Decode(d.icerik), d.tur, x.ad);
          var ikinci = boyutSorunu_(blob, x.boyut);
          if (ikinci) throw new Error(sorun + '; ikinci yol: ' + ikinci);
        }
        dosya[x.yol.split('/').slice(-3).join('/')] = x.klasor.createFile(blob.setName(x.ad)); yeni++; toplam++;
      } catch (e) { eksik.push(x.ad + ' (' + e.message + ')'); }
    });
  }
  var y = yerBildir_(belgeler, dosya, eksik, bas);
  return { yeni: yeni, toplam: toplam, eksik: eksik, kalan: kalan + y.kalan, tasinan: tasinan, silinen: y.silinen };
}

/* Drive'daki kopyanın içeriği sitedeki özetle karşılaştırılıp yeri bildirilir. Sitede "yalnız Drive'da sakla" açıksa, daha önceki bir çalışmada doğrulanmış dosya siteden kaldırılır. */
function yerBildir_(belgeler, dosya, eksik, bas) {
  var liste = [], gorulen = [], kalan = 0, silinen = 0, ad = {};
  for (var i = 0; i < belgeler.length; i++) {
    var b = belgeler[i], d = dosya[b.yol.split('/').slice(-3).join('/')];
    if (!d) continue;
    ad[b.yol] = d.getName();
    if (b.drive_id === d.getId() && b.drive_tarihi) { gorulen.push(b.yol); continue; }
    if (Date.now() - bas > SURE) { kalan++; continue; }
    liste.push({ yol: b.yol, drive_id: d.getId(), ozet: ozet_(d.getBlob().getBytes()) });
  }
  for (var j = 0; j < liste.length; j += 20) {
    var c = iste_({ islem: 'drivede', dosyalar: liste.slice(j, j + 20) });
    c.uyusmayan.forEach(function (y) { eksik.push(ad[y] + ' (Drive\'daki kopyanın içeriği farklı)'); });
  }
  for (var n = 0; n < gorulen.length; n += 200) { var t = iste_({ islem: 'temizle', yollar: gorulen.slice(n, n + 200) }); silinen += t.silinen; }
  return { kalan: kalan, silinen: silinen };
}
function ozet_(bayt) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bayt).map(function (x) { return ((x + 256) % 256).toString(16).padStart(2, '0'); }).join(''); }

function boyutSorunu_(blob, boyut) {
  var n = blob.getBytes().length;
  return boyut && n !== boyut ? boyut + ' yerine ' + n + ' bayt geldi' : '';
}

function eskileriAt_(klasor, bugun) {
  var l = klasor.getFiles(), liste = [], ayIlk = {};
  while (l.hasNext()) { var d = l.next(), m = /^(kayitlar|sohbet-ve-gecmis)-(\d{4}-\d{2})-(\d{2})\.json$/.exec(d.getName()); if (m) liste.push({ d: d, tarih: m[2] + '-' + m[3], ay: m[1] + m[2] }); }
  liste.sort(function (a, b) { return a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : 0; });
  liste.forEach(function (x) {
    if (!ayIlk[x.ay]) { ayIlk[x.ay] = true; return; }
    if ((Date.parse(bugun) - Date.parse(x.tarih)) / 864e5 > SAKLA_GUN) x.d.setTrashed(true);
  });
}
`;
