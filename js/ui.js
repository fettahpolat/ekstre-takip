import * as E from './engine.js';
import * as S from './store.js';
import { kuryeBolumu } from './kurye-ui.js';
import { oturumBolumu } from './oturum-ui.js';
import { masaustuKur, duzenCoz } from './pencere.js';
import { kabukBul, ortakVeri, mesgulMu, sayfaAdi } from './pencere-bag.js';
import * as R from './rapor.js';
import * as X from './excel.js';
import * as A from './aktarim.js';
import * as H from './hareketexcel.js';
import * as Z from './zip.js';
import { irsaliyeEsle } from './irsaliye.js';
import * as O from './okuma.js';
import * as D from './dekont.js';
import * as K from './ekstre.js';
import * as BS from './belge-sinif.js';
import * as EF from './ekstre-fark.js';
import * as C from './cari.js';
import * as F from './fatura.js';
import * as PK from './posta-ui.js';
import * as AS from './asistan.js';
import * as YM from './yerel-model.js';
import * as P from './puantaj.js';
import * as SH from './santiye-hesap.js';
import * as FH from './finans-hesap.js';
import * as IH from './isletme-hesap.js';
import * as AA from './arsiv-aktar.js';
import * as OM from './on-muhasebe-ui.js';
import { denetle } from './denetim.js';
import { el, tl, tr } from './dom.js';
import * as DU from './defter-ui.js';
import * as HT from './hareket-tablo-ui.js';
import * as DF from './defter.js';
import * as SU from './santiye-ui.js';
import * as YU from './yonetim-ui.js';
import * as FI from './fatura-islem.js';
import * as PU from './patron-ui.js';
import * as SI from './silinenler-ui.js';
import * as RU from './resmi-ui.js';
import * as PE from './personel-ui.js';
import { AY_GUNLERI, ekipAsgari } from './personel.js';
import { faturaPdfOku, bilinenleTamamla, edmBaglantisi } from './fatura-pdf.js';
import * as PZ from './posta-ozet-ui.js';
import * as SB from './sohbet-ui.js';
import { TABLO_ADI } from './silinenler.js';
import * as MU from './musavir-ui.js';
import { yasalTakvim } from './kdv.js';
import { SEKME_ANAHTARLARI, sekmeGrubu } from './santiye-isler.js';
import * as EU from './ekstre-ui.js';
import { taksitTutari, taksitYaz } from './ekstre-uret.js';
import * as KD from './kart-durum-ui.js';
import * as DY from './drive-yedek.js';
import { belgePenceresi, dosyaTuru } from './belge-goster.js';
import { postaYolu } from './posta-parca.js';
import { SUPABASE_URL } from './config.js';
import { ozet as metinOzeti, turBul } from './belge.js';
import { donemGorunumu, donemGunu, kayitYili, sayfaTuru, yilSecenekleri } from './donem.js';
import { durumListesiMi, kartDurumTablosu, durumNakitKalemleri } from './kart-durum.js';

const BANKALAR = {
  kamu: ['VakıfBank', 'Ziraat Bankası', 'Halkbank'],
  ozel: ['İş Bankası', 'Garanti BBVA', 'Yapı Kredi', 'Akbank', 'QNB', 'DenizBank', 'TEB', 'ING', 'HSBC', 'Şekerbank', 'Odeabank', 'Fibabanka', 'Alternatif Bank', 'Anadolubank', 'Enpara'],
  katilim: ['Kuveyt Türk', 'Türkiye Finans', 'Albaraka Türk', 'Vakıf Katılım', 'Ziraat Katılım', 'Emlak Katılım', 'TOM Bank', 'Hayat Finans', 'Dünya Katılım'],
};
const bugunTarih = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
let veri, rapor, bugun = bugunTarih(), sayfa = ['panel'];
// Şantiye çalışma alanı: açıkken bütün sayfalar yalnız bu şantiyeyi gösterir, şantiye seçimi sorulmaz
let kilit = null;
const kilitUyar = x => !kilit || x.santiye_id === kilit;
let filtre = { bas: null, bit: '', banka: '', segment: '', grup: 'ay' };
/* Dönem: girişte seçilen yıl. tam: bütün kayıtlar. Dönemli sayfa çizilirken veri geçici olarak o yılın görünümüdür (ciz); düğme ve formlar hep tam veriyle çalışır. */
let yil = Number(bugun.slice(0, 4)), tam = null, butunYillar = false, butunYillarIste = false;
const gun = () => donemGunu(yil, bugun);   // formlarda gelen tarih: bu yılda bugün, geçmiş yılda yılın son günü
/* Seçili yılın dışına yazılan kayıt listede görünmez; kullanıcı kaybolmuş sanmasın */
const donemDisi = yillar => { const d = [...new Set(yillar.filter(y => y && y !== yil))]; if (d.length && !butunYillar) alert(`Kaydedildi. Kayıt ${d.join(', ')} yılına ait olduğu için ${yil} döneminde ayrı satır olarak görünmez. Görmek için soldaki "Değiştir" ile dönemi seçin.`); };

/* ---------- küçük yardımcılar: el, tl, tr js/dom.js'te (veri hiçbir yerde innerHTML ile basılmaz) ---------- */
const terim = h => (h?.banka_turu === 'katilim' ? { akdi: 'Akdi kâr payı', gec: 'Gecikme cezası', faiz: 'Kâr payı' } : { akdi: 'Akdi faiz', gec: 'Gecikme faizi', faiz: 'Faiz' });
const hesapAdi = h => `${h.banka} · ${h.ad}${h.son4 ? ' •' + h.son4 : ''}`;
const btn = (yazi, tikla, sinif) => el('button', { type: 'button', class: sinif, onclick: () => calistir(tikla) }, yazi);
const kutu = (...c) => el('div', { class: 'kutu' }, ...c);
const uyari = (sinif, ...c) => el('div', { class: 'uyari ' + sinif }, ...c);
const rozet = (yazi, sinif = '') => el('span', { class: 'rozet ' + sinif }, yazi);
const durumRozet = d => rozet(R.DURUM[d], { tam: 'y', asgari: 's_', eksik: 'k', odenmedi: 'k' }[d]);
async function calistir(f) { try { await f(); } catch (e) { alert('Hata: ' + e.message); } }

function tablo(basliklar, satirlar, { sayisal = [], tikla, bos = 'Kayıt yok.', alt } = {}) {
  if (!satirlar.length) return kutu(el('span', { class: 'soluk' }, bos));
  const td = (c, i) => el('td', { class: sayisal.includes(i) ? 's' : null }, c ?? '—');
  const satirYap = (s, j) => el('tr', tikla ? { class: 'tikla', tabIndex: 0, onclick: () => tikla(j), onkeydown: e => e.key === 'Enter' && tikla(j) } : {}, (typeof s === 'function' ? s() : s).map(td));   // satır fonksiyonsa ancak çizilirken hazırlanır
  const uzun = satirlar.length > TABLO_ILK + 50, govde = el('tbody', {}, (uzun ? satirlar.slice(0, TABLO_ILK) : satirlar).map(satirYap));
  const kap = el('div', { class: 'tablo' }, el('table', {},
    el('thead', {}, el('tr', {}, basliklar.map((b, i) => el('th', { class: sayisal.includes(i) ? 's' : null }, b)))),
    govde,
    alt ? el('tfoot', {}, el('tr', {}, alt.map(td))) : null));
  // Uzun tablo parça parça çizilir (binlerce satırda sayfa saniyelerce donmasın); yazdırırken hepsi açılır
  if (satirlar.length > TABLO_ILK + 50) {
    let n = TABLO_ILK; const not = el('span', { class: 'soluk' });
    const ac = adet => { const son = Math.min(satirlar.length, n + adet); govde.append(...satirlar.slice(n, son).map((x, i) => satirYap(x, n + i))); n = son; yaz(); };
    const kalan = el('div', { class: 'tablo-devam' }, not, btn('500 satır daha', () => ac(500), 'kucuk'), btn('Hepsini göster', () => ac(satirlar.length), 'kucuk'));
    const yaz = () => { not.textContent = `${satirlar.length.toLocaleString('tr-TR')} satırın ilk ${n.toLocaleString('tr-TR')} tanesi gösteriliyor; toplamlar hepsini kapsar.`; if (n >= satirlar.length) kalan.remove(); };
    kalan.hepsiniAc = () => ac(satirlar.length); yaz(); kap.append(kalan);
  }
  return kap;
}
const TABLO_ILK = 200;
addEventListener('beforeprint', () => document.querySelectorAll('.tablo-devam').forEach(x => x.hepsiniAc()));

// alanlar: {ad, etiket, tip: metin|para|tarih|ay|saat|sayi|secim|onay|uzun, secenek, deger, zorunlu, oneri}
function form(alanlar, dugme, kaydet, ...ekDugme) {
  const gir = {};
  const kutular = alanlar.map(a => {
    let g;
    if (kilit && a.ad === 'santiye_id' && (!a.deger || a.deger === kilit)) { gir[a.ad] = { value: kilit }; return null; }   // şantiye içinden girilen kayıt o şantiyeye yazılır
    if (a.tip === 'secim') g = el('select', {}, a.secenek.map(([v, y]) => el('option', { value: v }, y)));
    else if (a.tip === 'uzun') g = el('textarea', { placeholder: a.ipucu || '' });
    else if (a.tip === 'onay') g = el('input', { type: 'checkbox', checked: !!a.deger });
    else g = el('input', { type: a.tip === 'tarih' ? 'date' : a.tip === 'sayi' ? 'number' : a.tip === 'sifre' ? 'password' : 'text', inputMode: a.tip === 'para' ? 'decimal' : undefined, placeholder: a.ipucu || '' });
    if (a.tip !== 'onay' && a.deger !== null && a.deger !== undefined) g.value = a.tip === 'para' ? String(a.deger).replace('.', ',') : a.deger;
    if (a.oneri) { const id = 'dl-' + a.ad + Math.random().toString(36).slice(2); g.setAttribute('list', id); gir[a.ad] = g;
      return el('div', {}, el('label', {}, a.etiket + (a.zorunlu ? ' *' : ''), g), el('datalist', { id }, a.oneri.map(v => el('option', { value: v })))); }
    gir[a.ad] = g;
    return a.tip === 'onay' ? el('label', { class: 'onay' }, g, a.etiket) : el('label', {}, a.etiket + (a.zorunlu ? ' *' : ''), g);
  });
  const oku = () => {
    const o = {};
    for (const a of alanlar) {
      const g = gir[a.ad]; let v = a.tip === 'onay' ? g.checked : g.value.trim();
      if (a.zorunlu && v === '') throw new Error(`"${a.etiket}" boş bırakılamaz.`);
      if (a.tip === 'para') v = X.sayiOku(v);
      else if (a.tip === 'sayi') v = v === '' ? null : Number(v);
      else if (a.tip === 'ay') v = X.ayOku(v);
      else if (a.tip === 'saat') v = X.saatOku(v);
      else if (a.tip !== 'onay' && v === '') v = null;
      o[a.ad] = v;
    }
    return o;
  };
  let mesgul = false;   // çift tıklamada iki kayıt oluşmasın
  const f = el('form', { onsubmit: ev => { ev.preventDefault(); if (mesgul) return; mesgul = true; calistir(() => kaydet(oku(), gir)).finally(() => (mesgul = false)); } },
    el('div', { class: 'izgara' }, kutular), el('div', { class: 'satir' }, el('button', { class: 'ana', type: 'submit' }, dugme), ...ekDugme));
  f.gir = gir;
  return f;
}

/* Pencereli görünüm: KABUK bu sayfa bir pencerenin içindeyse dıştaki masaüstüdür; PENCERELI bu sayfanın kendisi masaüstüyse true */
const KABUK = kabukBul(window), PENCERELI = !KABUK && window.Gorunum?.oku().duzen === 'pencereli' && window.innerWidth > 860;
const ortak = KABUK ? KABUK.ortak : PENCERELI ? ortakVeri() : null;
let bekleyen = null, kirli = false;   // bekleyen: öbür pencerede kaydedilen yeni veri; kirli: bu sayfada kaydedilmemiş yazı var
async function yukle() {
  if (!ortak) return veriKoy(await S.hepsiniOku());
  const bilet = ortak.basla(), v = await S.hepsiniOku();
  bekleyen = null; veriKoy(ortak.koy(v, bilet, KABUK?.no || 0));
}
function veriKoy(v) {
  tam = veri = v;
  S.kuryeAyar(veri.ayarlar.find(a => a.anahtar === 'kurye')?.deger?.acik);
  veri.tatiller = veri.ayarlar.find(a => a.anahtar === 'tatiller')?.deger || [];
  veri.tumOdemeler = veri.odemeler.concat(E.hareketOdemeleri(veri.para_hareketleri));   // kart borcuna para hareketleri de ödeme sayılır
  bugun = bugunTarih();
  rapor = R.hesapla(veri, bugun);
}
async function yenile() { await yukle(); ciz(); }
function git(...s) { butunYillar = butunYillarIste; butunYillarIste = false; if (!['aktarim', 'gelen'].includes(s[0])) aktarimMesaji = null; kaydirmaSifirla = true;
  if (KABUK && sayfa[0] === 'panel' && s[0] !== 'panel') { KABUK.ac(s); return; }   // panelden açılan sayfa ayrı pencerede gelir
  if (KABUK && sayfa[0] === 'mesajHareket') { KABUK.ac(s); KABUK.kapat(); return; }   // hareket kaydedildi veya vazgeçildi: sohbet penceresine dönülür
  sayfa = kilit && SEKME_ANAHTARLARI.has(s[0]) ? ['santiye', kilit, ...s] : s; ciz(); window.scrollTo(0, 0); }
const menudenGit = (...s) => { kilit = null; if (s[0] === 'silinenler') SI.sifirla(); git(...s); };   // menüden seçilen sayfa şantiyeden çıkar, bütün şantiyeleri gösterir
async function ayarYaz(anahtar, deger) {
  const a = veri.ayarlar.find(x => x.anahtar === anahtar);
  if (a) await S.guncelle('ayarlar', a.id, { deger }); else await S.ekle('ayarlar', { anahtar, deger });
}
async function silOnayli(tabloAdi, id, soru = TABLO_ADI[tabloAdi] ? 'Bu kayıt silinsin mi? Gerekirse Rapor > Silinenler sayfasından geri getirebilirsiniz.' : 'Bu kayıt silinsin mi? Geri alınamaz.') {
  if (confirm(soru)) { await S.sil(tabloAdi, id); await yenile(); return true; }
  return false;
}
/* Gelen kutusu kaydını ve yüklenen dosyayı (dekont/ekstre) siler. Kaydedilmiş hareket, ekstre, işlem ve ödemeler silinmez. */
const belgeOrtak = k => veri.gelen_kutusu.some(x => x.id !== k.id && x.belge_id === k.belge_id);   // aynı dosya ikinci kez yüklendiyse iki satır tek dosyayı kullanır
async function kutuSil(k) {
  const dosyali = k.belge_id && !belgeOrtak(k) && veri.belgeler.some(b => b.id === k.belge_id);
  const bagli = dosyali ? veri.para_hareketleri.filter(h => h.belge_id === k.belge_id).length : 0;
  const soru = `${k.dosya_adi || 'Bu kayıt'} gelen kutusundan silinecek${dosyali ? ' ve yüklenen dosya arşivden de kalıcı olarak silinecek' : ''}. ` +
    (bagli ? `Dosya ${bagli} para hareketine bağlı; hareketler kalır. ` : '') + 'Daha önce kaydedilen ekstre, işlem ve ödemeler silinmez. Geri alınamaz. Devam?';
  if (!confirm(soru)) return false;
  if (dosyali) await S.sil('belgeler', k.belge_id);
  if (veri.gelen_kutusu.some(x => x.id === k.id)) await S.sil('gelen_kutusu', k.id);
  delete ekstreSecim[k.id];
  await yenile(); return true;
}
/* Ekstre onayıyla kaydedilenleri (yeni yazılan ekstre, işlemler, ödemeler) ve yüklenen dosyayı birlikte geri alır. Kart ve eski kayıtlara dokunmaz. */
async function ekstreGeriAl(k) {
  const g = k.taslak?.ekstre_kayit; if (!g) return false;
  const var_ = (t, id) => veri[t].some(x => x.id === id);
  const is = (g.islemler || []).filter(id => var_('islemler', id)), od = (g.odemeler || []).filter(id => var_('odemeler', id)), ek = g.ekstre && var_('ekstreler', g.ekstre) ? g.ekstre : null;
  if (!confirm(`${g.donem} ekstresi geri alınacak: ${ek ? 'ekstre kaydı, ' : ''}${is.length} işlem, ${od.length} ödeme ve yüklenen dosya silinecek. Kart ve daha önceki kayıtlar silinmez. Geri alınamaz. Devam?`)) return false;
  for (const id of is) await S.sil('islemler', id);
  for (const id of od) await S.sil('odemeler', id);
  if (ek) await S.sil('ekstreler', ek);
  if (k.belge_id && !belgeOrtak(k) && var_('belgeler', k.belge_id)) await S.sil('belgeler', k.belge_id);
  await S.sil('gelen_kutusu', k.id);
  await yenile(); return true;
}
/* Geri alma bağlantısı tutulmadan önce onaylanmış ekstreler: kayıtlar dönem ve karta göre tahmin edilir, silinecekleri siz işaretlersiniz */
const eskiGeriAl = {};   // gelen kutusu satırı → açık mı (yalnız ekranda)
const eskiEkstreDonemi = k => k.durum === 'islendi' && !k.taslak?.ekstre_kayit && /^Ekstre kaydedildi \((\d{4}-\d{2})\)/.exec(k.neden || '')?.[1] || null;
function eskiGeriAlKutusu(k) {
  const donem = eskiEkstreDonemi(k), b = veri.belgeler.find(x => x.id === k.belge_id), h = veri.hesaplar.find(x => x.id === b?.hesap_id);
  const ek = h ? veri.ekstreler.find(e => e.hesap_id === h.id && e.donem === donem) : null;
  const kes = ek?.kesim_tarihi || (h ? E.donemBilgisi(h, donem, veri.ekstreler, veri.tatiller).kesim_tarihi : null);
  const onceki = h ? E.donemBilgisi(h, E.ayEkle(donem, -1), veri.ekstreler, veri.tatiller).kesim_tarihi : null;
  const pencere = x => kes && onceki && x.tarih > onceki && x.tarih <= kes;
  const od = h ? veri.odemeler.filter(x => x.hesap_id === h.id && x.kaynak === 'Ekstre' && pencere(x)) : [];
  const is = h ? veri.islemler.filter(x => x.hesap_id === h.id && pencere(x)) : [];
  const ekSec = ek ? el('input', { type: 'checkbox', checked: true }) : null;
  const satir = [...od.map(x => ({ t: 'odemeler', x, tur: 'Ödeme', ac: x.aciklama || '', on: true })), ...is.map(x => ({ t: 'islemler', x, tur: 'Alışveriş', ac: [x.alici, x.aciklama].filter(Boolean).join(' · '), on: /taksit \(toplam/.test(x.aciklama || '') }))]
    .map(r => ({ ...r, sec: el('input', { type: 'checkbox', checked: r.on }) }));
  const dosyaSec = el('input', { type: 'checkbox', checked: !!b });
  const uygula = async () => {
    const n = satir.filter(r => r.sec.checked).length;
    if (!confirm(`${ekSec?.checked ? 'Ekstre kaydı, ' : ''}${n} işaretli kayıt${dosyaSec.checked && b ? ', yüklenen dosya' : ''} ve gelen kutusu satırı silinecek. Geri alınamaz. Devam?`)) return;
    for (const r of satir) if (r.sec.checked) await S.sil(r.t, r.x.id);
    if (ekSec?.checked) await S.sil('ekstreler', ek.id);
    if (dosyaSec.checked && b) await S.sil('belgeler', b.id);
    if (veri.gelen_kutusu.some(x => x.id === k.id)) await S.sil('gelen_kutusu', k.id);
    delete eskiGeriAl[k.id]; await yenile();
  };
  return kutu(el('b', {}, `${k.dosya_adi || 'Ekstre'} · ${donem} ekstresini geri al`),
    !h ? uyari('s_', 'Bu satırın dosyası silinmiş olduğundan kart bulunamadı; ekstre ve kayıtları ilgili sayfalardan tek tek silin (Kartlar ve hesaplar → dönem sayfası).') : null,
    h ? el('p', { class: 'soluk' }, `Kart: ${hesapAdi(h)}. Bu onay eski olduğu için hangi kayıtların ondan geldiği kesin bilinmiyor; kartın ${tr(onceki)} – ${tr(kes)} arasındaki kayıtlar listelendi. Yalnızca silmek istediklerinizi işaretli bırakın. Taksit notu taşıyanlar ve "Ekstre" kaynaklı ödemeler önceden işaretlidir.`) : null,
    ek ? el('label', {}, ekSec, ` ${donem} ekstre kaydını sil (dönem borcu ${tl(ek.donem_borcu)})`) : null,
    satir.length ? tablo(['Tür', 'Tarih', 'Açıklama', 'Tutar', 'Sil'], satir.map(r => [r.tur, tr(r.x.tarih), r.ac, tl(r.x.tutar), r.sec])) : (h ? el('p', { class: 'soluk' }, 'Bu aralıkta işlem veya ödeme kaydı yok.') : null),
    b ? el('label', {}, dosyaSec, ' Yüklenen dosyayı da sil') : null,
    el('div', { class: 'satir' }, btn('Seçilenleri sil', uygula, 'tehlike'), btn('Vazgeç', () => { delete eskiGeriAl[k.id]; ciz(); }, 'kucuk')));
}
const kutuSilBtn = (k, sinif = 'kucuk tehlike') => btn('Sil', () => kutuSil(k), sinif);
const silBtn = (t, id) => el('button', { type: 'button', class: 'kucuk tehlike', onclick: ev => { ev.stopPropagation(); calistir(() => silOnayli(t, id)); } }, 'Sil');

/* ---------- Panel ---------- */
function panel() {
  const t = E.takvim(veri, bugun, 45);
  const kartBorc = veri.hesaplar.filter(h => h.tur === 'kart').reduce((a, h) => {
    const son = rapor.ekstreler.find(s => s.hesap_id === h.id); return a + (son ? Math.max(0, son.r.borc - son.r.toplamOdenen) : 0); }, 0);
  const kmhBorc = rapor.kmh.reduce((a, k) => a + k.sonuc.anapara + k.sonuc.faizBorcu, 0);
  const acikIslemis = rapor.kmh.reduce((a, k) => a + (k.sonuc.acik?.toplam || 0), 0);
  const kartBugune = rapor.ekstreler.filter(s => s.r.sonrakiKesim > bugun).reduce((a, s) => a + s.r.bugune.toplam, 0);
  const topla = (l, bas) => l.filter(x => x.tarih >= bas && x.tarih <= bugun).reduce((a, x) => a + x.toplam, 0);
  const olcu = (b, v, not) => kutu(el('div', { class: 'soluk' }, b), el('div', { class: 'sayi' }, tl(v) + ' ₺'), not ? el('div', { class: 'soluk' }, not) : null);
  const gecikmis = t.filter(x => x.gecikmis);
  const oranEksik = rapor.ekstreler.some(s => s.r.oranYok) || rapor.kmh.some(k => k.sonuc.oranYok);
  const olayAd = { kesim: 'Hesap kesimi', son_odeme: 'Son ödeme', tahakkuk: 'Ek hesap faiz günü' };
  const satirlar = t.filter(x => !x.gecikmis);
  return [
    el('h1', {}, `Panel · ${tr(bugun)}`),
    (b => b.length ? uyari(b.some(x => x.seviye === 'yuksek') ? 'k' : 's_', `Denetim: ${b.length} bulgu${b.some(x => x.seviye === 'yuksek') ? ' (önemli olanlar var)' : ''}. `, btn('Asistan sayfasında gör', () => git('asistan'), 'kucuk')) : null)(denetle(veri, bugun)),
    !veri.v2Yok && veri.gelen_kutusu.some(k => k.durum === 'onay_bekliyor') ? uyari('s_', `Gelen kutusunda onay bekleyen ${veri.gelen_kutusu.filter(k => k.durum === 'onay_bekliyor').length} kayıt var. `, btn('Gelen kutusunu aç', () => git('aktarim'), 'kucuk')) : null,
    oranEksik ? uyari('s_', 'Bazı eski tarihler için oran tanımlı değil; o günlerin faizi hesaplanamadı. Ayarlar > Oranlar bölümünden ekleyin.') : null,
    gecikmis.length ? uyari('k', el('b', {}, `Asgarisi ödenmemiş görünen ${gecikmis.length} ekstre:`), el('ul', {}, gecikmis.map(g => el('li', {}, `${hesapAdi(g.hesap)}: son ödeme ${tr(g.tarih)}, asgari ${tl(g.asgari)} ₺, ödenen ${tl(g.odenen)} ₺`)))) : null,
    PU.panelOzeti(yonetimCtx()),
    el('h2', {}, 'Kredi kartları ve ek hesaplar'),
    el('div', { class: 'izgara' },
      olcu('Kart borcu (son ekstreler − ödemeler)', kartBorc), olcu('Ek hesap borcu (kesilen faiz dahil)', kmhBorc),
      (d => d.toplamAsgari > 0 ? olcu('Ödenmeyen asgari (kart + ek hesap)', d.toplamAsgari, btn('Durum tablosu', () => git('hesaplar'), 'kucuk')) : null)(kartDurumTablosu(veri, rapor, bugun).ozet),
      olcu('7 günde ödenecek (geciken dahil)', nakitListesi().filter(k => k.yon === 'cikis' && k.tarih <= E.addDays(bugun, 6)).reduce((t, k) => t + Math.round(k.tutar * 100), 0) / 100, btn('Nakit akışını aç', () => git('nakit'), 'kucuk')),
      olcu('Süren dönemde bugün dahil işleyen (tahmin)', acikIslemis + kartBugune, 'Faiz + KKDF + BSMV'),
      olcu('Bu ay kesilen faiz + vergi (gerçekleşen)', topla(rapor.gercekFaiz, bugun.slice(0, 7) + '-01')),
      olcu('Bu yıl (gerçekleşen)', topla(rapor.gercekFaiz, bugun.slice(0, 4) + '-01-01')),
      olcu('Tüm kayıtlar (gerçekleşen)', topla(rapor.gercekFaiz, '0000-00-00'))),
    el('h2', {}, 'Kart ve ek hesap takvimi (45 gün)'),
    tablo(['Tarih', 'Kalan', 'Olay', 'Kart / hesap', 'Dönem borcu', 'Asgari', 'Ödenen', 'Durum'], satirlar.map(x => {
      const g = E.diffDays(bugun, x.tarih);
      let d = null;
      if (x.tur === 'son_odeme') d = !x.girildi ? rozet('Ekstre girilmedi', 's_') : x.odendi ? rozet('Ödendi', 'y') : x.asgariTamam ? rozet('Asgari ödendi', 's_') : rozet('Ödenecek', g <= 3 ? 'k' : '');
      return [tr(x.tarih), rozet(g === 0 ? 'Bugün' : `${g} gün`, g <= 3 ? 'k' : g <= 7 ? 's_' : ''), olayAd[x.tur], hesapAdi(x.hesap), x.borc === null || x.borc === undefined ? '—' : tl(x.borc), x.asgari === null || x.asgari === undefined ? '—' : tl(x.asgari), x.tur === 'son_odeme' ? tl(x.odenen) : '—', d];
    }), { sayisal: [4, 5, 6], bos: 'Hesap eklediğinizde tarihler burada listelenir.', tikla: j => { const x = satirlar[j]; x.hesap.tur === 'kart' ? git('donem', x.hesap.id, x.donem) : git('hesap', x.hesap.id); } }),
  ];
}

/* ---------- Kartlar, hesaplar ve şablonlar ---------- */
const grupAdi = id => { const g = (veri.limit_gruplari || []).find(x => x.id === id); return g ? `${g.banka} · ${g.ad}` : ''; };
const limitYaz = h => h.grup_id ? `${tl(E.etkinLimit(h, veri.limit_gecmisi || [], bugun))} (ortak)` : tl(h.limit_tutari);
const kartDurumCtx = () => ({ veri, rapor, S, bugun, ciz, yenile, btn, kutu, uyari, rozet, tablo, git, calistir, ayarYaz, hesapAdi, limitYaz });
function hesaplar(sekme) { return KD.sayfa(kartDurumCtx(), sekme); }

function hesapForm(id, kopya) {
  const mevcut = veri.hesaplar.find(h => h.id === (id || kopya));
  const h = mevcut || { tur: 'kart', segment: 'bireysel', ayarlar: {}, aktif: true, son_odeme_farki: 10, baslangic_donem: bugun.slice(0, 7) };
  const a = h.ayarlar || {};
  const ozelAlan = (a.ek_alanlar || []).join(', ');
  const evet = v => (v === undefined ? true : v);
  const f = form([
    { ad: 'banka', etiket: 'Banka', zorunlu: true, deger: h.banka, oneri: Object.values(BANKALAR).flat() },
    { ad: 'banka_turu', etiket: 'Banka türü (listedeki bankada otomatik)', tip: 'secim', secenek: [['ozel', 'Özel banka'], ['kamu', 'Kamu bankası'], ['katilim', 'Katılım bankası']], deger: h.banka_turu || 'ozel' },
    { ad: 'tur', etiket: 'Hesap türü', tip: 'secim', secenek: [['kart', 'Kredi kartı'], ['kmh', 'Ek hesap (KMH)']], deger: h.tur },
    { ad: 'segment', etiket: 'Bireysel / ticari', tip: 'secim', secenek: [['bireysel', 'Bireysel'], ['ticari', 'Ticari']], deger: h.segment },
    { ad: 'ad', etiket: 'Kartın / hesabın adı', zorunlu: true, deger: kopya ? '' : h.ad },
    { ad: 'son4', etiket: 'Son 4 hane (tam numara yazmayın)', deger: kopya ? '' : h.son4 },
    ...(veri.v2Yok ? [] : [{ ad: 'grup_id', etiket: 'Ortak limit grubu (banka yazılınca kendiliğinden seçilir)', tip: 'secim', secenek: [['', 'Yok, kartın kendi limiti var'], ...veri.limit_gruplari.map(g => [g.id, `${g.banka} · ${g.ad}`])], deger: mevcut ? h.grup_id : E.grupBul(h.banka, veri.limit_gruplari) || '' }]),
    { ad: 'limit_tutari', etiket: 'Kartın / ek hesabın limiti (₺; ortak limit grubundaysa boş bırakın)', tip: 'para', deger: h.limit_tutari },
    { ad: 'kesim_gunu', etiket: 'Hesap kesim günü (kart)', tip: 'sayi', deger: h.kesim_gunu },
    { ad: 'son_odeme_farki', etiket: 'Kesimden son ödemeye gün (kart)', tip: 'sayi', deger: h.son_odeme_farki },
    { ad: 'baslangic_donem', tip: 'ay', etiket: 'Takip başlangıcı (ay), geçmiş için geriye alın', zorunlu: true, deger: h.baslangic_donem },
    { ad: 'akdi', etiket: 'Banka aylık akdi oranı % (boş: yasal azami)', tip: 'para', deger: a.akdi },
    { ad: 'gecikme', etiket: 'Banka aylık gecikme oranı % (boş: azami)', tip: 'para', deger: a.gecikme },
    { ad: 'nakit_akdi', etiket: 'Kart nakit avans akdi % (boş: azami)', tip: 'para', deger: a.nakit_akdi },
    { ad: 'nakit_gecikme', etiket: 'Kart nakit avans gecikme % (boş: azami)', tip: 'para', deger: a.nakit_gecikme },
    { ad: 'kkdf', etiket: 'KKDF % (boş: bireysel 15, ticari 0)', tip: 'para', deger: a.kkdf },
    { ad: 'bsmv', etiket: 'BSMV % (boş: bireysel 15, ticari 5)', tip: 'para', deger: a.bsmv },
    { ad: 'asgariye_akdi', etiket: 'Kart: ödenmeyen asgariye kesim–son ödeme arası akdi uygulanır', tip: 'onay', deger: evet(a.asgariye_akdi) },
    { ad: 'odeme_gunu_faizli', etiket: 'Kart: geç ödemede ödeme günü de faizli', tip: 'onay', deger: a.odeme_gunu_faizli },
    { ad: 'kesim_kaydir', etiket: 'Kart: kesim tatile gelirse sonraki iş günü', tip: 'onay', deger: a.kesim_kaydir },
    { ad: 'kesim_cumartesi', etiket: 'Kart: kesim cumartesiye gelirse pazar günü kesilir (Yapı Kredi)', tip: 'onay', deger: a.kesim_cumartesi },
    { ad: 'son_odeme_kaydir', etiket: 'Kart: son ödeme tatile gelirse sonraki iş günü', tip: 'onay', deger: evet(a.son_odeme_kaydir) },
    { ad: 'valor_kullanim', etiket: 'Ek hesap: tatilde kullanımın valörü', tip: 'secim', secenek: [['onceki', 'Önceki iş günü (VakıfBank sözleşmesi)'], ['ayni', 'Aynı gün']], deger: a.valor_kullanim || 'onceki' },
    { ad: 'valor_odeme', etiket: 'Ek hesap: yatan paranın valörü', tip: 'secim', secenek: [['sonraki', 'Takip eden iş günü (VakıfBank sözleşmesi)'], ['tatilse_sonraki', 'İş günü aynı gün, tatilde sonraki iş günü'], ['ayni', 'Aynı gün']], deger: a.valor_odeme || 'sonraki' },
    { ad: 'tahakkuk_gunu', etiket: 'Ek hesap: faiz günü (boş: ayın son iş günü)', tip: 'sayi', deger: a.tahakkuk_gunu },
    { ad: 'yillik_ucret', etiket: 'Kart: yıllık üyelik ücreti (boş: yok)', tip: 'para', deger: a.yillik_ucret },
    { ad: 'yillik_ucret_ayi', etiket: 'Kart: yıllık ücretin yazıldığı ay (1-12)', tip: 'sayi', deger: a.yillik_ucret_ayi },
    { ad: 'vizyon', etiket: 'Vizyon / strateji notu', deger: kopya ? '' : a.vizyon, ipucu: 'Örn. Limit artır / Kullanma, iptal edilecek' },
    { ad: 'ek_alanlar', etiket: 'Bu karta özel ekstre alanları (virgülle)', deger: ozelAlan, ipucu: 'Puan, Kalan taksit borcu' },
    { ad: 'aktif', etiket: 'Aktif (hatırlatmalar gelsin)', tip: 'onay', deger: h.aktif !== false },
  ], 'Kaydet', async o => {
    if (o.son4 && !/^\d{4}$/.test(o.son4)) throw new Error('Yalnızca kartın son 4 hanesini yazın.');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(o.baslangic_donem)) throw new Error('Takip başlangıcı YYYY-AA biçiminde olmalı.');
    if (o.tur === 'kart' && !(o.kesim_gunu >= 1 && o.kesim_gunu <= 31)) throw new Error('Kredi kartı için kesim günü (1-31) gerekli.');
    const anahtarlar = ['akdi', 'gecikme', 'nakit_akdi', 'nakit_gecikme', 'kkdf', 'bsmv', 'asgariye_akdi', 'odeme_gunu_faizli', 'kesim_kaydir', 'kesim_cumartesi', 'yillik_ucret', 'yillik_ucret_ayi', 'son_odeme_kaydir', 'valor_kullanim', 'valor_odeme', 'tahakkuk_gunu', 'vizyon'];
    const ayarlar = { ...(id && mevcut ? mevcut.ayarlar : {}), ...Object.fromEntries(anahtarlar.map(k => [k, o[k]])) };
    ayarlar.ek_alanlar = (o.ek_alanlar || '').split(',').map(s => s.trim()).filter(Boolean);
    for (const k of anahtarlar) delete o[k];
    delete o.ek_alanlar;
    if (o.tur === 'kart' && !o.grup_id && !(o.limit_tutari > 0)) throw new Error('Kartın limitini yazın veya ortak limit grubunu seçin.');
    if (o.grup_id) { const g = veri.limit_gruplari.find(x => x.id === o.grup_id); if (g && E.bankaAnahtar(g.banka) !== E.bankaAnahtar(o.banka)) throw new Error(`Seçilen ortak limit grubu ${g.banka} bankasının; kartın bankası ${o.banka}.`); }
    const kayit = { ...o, grup_id: o.grup_id || null, ayarlar, son_odeme_farki: o.son_odeme_farki || 10, kesim_gunu: o.tur === 'kart' ? o.kesim_gunu : null };
    if (id) { await S.guncelle('hesaplar', id, kayit); await yukle(); git('hesap', id); }
    else { const [y] = await S.ekle('hesaplar', kayit); await yukle(); git('hesap', y.id); }
  });
  const grupBilgi = el('p', { class: 'soluk' });
  const grupGoster = () => {
    if (!f.gir.grup_id) return;
    const g = f.gir.grup_id.value;
    f.gir.limit_tutari.disabled = !!g;
    grupBilgi.textContent = g ? `Bu kart "${grupAdi(g)}" grubunun limitini kullanır: bugün ${tl(E.etkinLimit({ grup_id: g }, veri.limit_gecmisi || [], bugun))}. Limit değişince grubun sayfasına tarihli satır ekleyin.` : '';
  };
  f.gir.banka.addEventListener('input', () => {
    const t = Object.keys(BANKALAR).find(k => BANKALAR[k].includes(f.gir.banka.value));
    if (t) f.gir.banka_turu.value = t;
    if (f.gir.grup_id && !f.gir.grup_id.value) { const g = E.grupBul(f.gir.banka.value, veri.limit_gruplari); if (g) f.gir.grup_id.value = g; }
    grupGoster();
  });
  f.gir.grup_id?.addEventListener('change', grupGoster);
  f.gir.grup_id?.parentNode?.after(grupBilgi);
  grupGoster();
  return [el('h1', {}, id ? 'Şablonu düzenle' : kopya ? 'Şablondan yeni kart' : 'Yeni kart / ek hesap'),
    uyari('s_', 'Bu form kartın şablonudur. Oranları ve kuralları bankanızın sözleşmesine ve ekstresine göre ayarlayın; dönemler bu şablondan otomatik oluşur.'), kutu(f)];
}

function hesapDetay(id) {
  const h = veri.hesaplar.find(x => x.id === id);
  if (!h) return hesaplar();
  const bas = [el('h1', {}, hesapAdi(h)), el('div', { class: 'satir' },
    h.tur === 'kart' ? btn('Ekstreleri göster', () => git('ekstre', id), 'ana') : null, btn('Şablonu düzenle', () => git('hesapForm', id)), btn('Bu şablonla yeni kart', () => git('hesapForm', null, id)),
    btn('Hesabı sil', async () => { if (await silOnayli('hesaplar', id, 'Hesap ve ona bağlı TÜM ekstre, ödeme ve hareketler silinecek. Geri alınamaz. Devam?')) git('hesaplar'); }, 'tehlike'))];
  return [...bas, ...(h.tur === 'kart' ? kartDonemleri(h) : ekHesap(h))];
}

function kartDonemleri(h) {
  const girilen = veri.ekstreler.filter(e => e.hesap_id === h.id).map(e => e.donem);
  const ilk = [h.baslangic_donem || bugun.slice(0, 7), ...girilen].sort()[0];
  const son = [E.ayEkle(bugun.slice(0, 7), 1), ...girilen].sort().at(-1);
  const yillar = new Map();
  for (let ym = son, i = 0; ym >= ilk && i < 240; ym = E.ayEkle(ym, -1), i++) {
    if (!yillar.has(ym.slice(0, 4))) yillar.set(ym.slice(0, 4), []);
    yillar.get(ym.slice(0, 4)).push(ym);
  }
  return [...yillar].map(([yil, aylar], n) => {
    const t = tablo(['Dönem', 'Kesim', 'Son ödeme', 'Dönem borcu', 'Asgari', 'Ödenen', 'Durum', 'Doğan faiz+vergi (tahmin)', 'Ekstreye yansıyan (gerçek)'], aylar.map(ym => {
      const s = rapor.ekstreler.find(x => x.hesap_id === h.id && x.donem === ym);
      const d = E.donemBilgisi(h, ym, veri.ekstreler, veri.tatiller);
      return s ? [ym, tr(s.tarih), tr(s.son_odeme), tl(s.r.borc), tl(s.r.asgari), tl(s.r.toplamOdenen), durumRozet(s.r.durum), tl(s.r.toplam), tl(s.gercek)]
        : [ym, tr(d.kesim_tarihi), tr(d.son_odeme_tarihi), '—', '—', '—', rozet(d.kesim_tarihi <= bugun ? 'Ekstre girilmedi' : 'Henüz kesilmedi', d.kesim_tarihi <= bugun ? 's_' : ''), '—', '—'];
    }), { sayisal: [3, 4, 5, 7, 8], tikla: j => git('donem', h.id, aylar[j]) });
    return el('details', { open: n < 2 }, el('summary', {}, yil), t);
  });
}

function hareketTablolari(h, bas, bit) {
  const ic = x => x.hesap_id === h.id && x.tarih > bas && x.tarih <= bit;
  const od = veri.tumOdemeler.filter(ic).sort((a, b) => a.tarih.localeCompare(b.tarih));
  return [tablo(['Tarih', 'Tutar', 'Nereden ödendi', 'Açıklama', ''], od.map(o => [tr(o.tarih), tl(o.tutar), o.kaynak, o.aciklama, o.turetilmis ? rozet('Para hareketinden') : silBtn('odemeler', o.id)]), { sayisal: [1], bos: 'Bu döneme ait ödeme yok.' })];
}

function donemSayfasi(hid, ym) {
  const h = veri.hesaplar.find(x => x.id === hid);
  if (!h) return hesaplar();
  const T = terim(h);
  const kayit = veri.ekstreler.find(e => e.hesap_id === hid && e.donem === ym);
  const d = E.donemBilgisi(h, ym, veri.ekstreler, veri.tatiller);
  const sonrakiKesim = E.donemBilgisi(h, E.ayEkle(ym, 1), veri.ekstreler, veri.tatiller).kesim_tarihi;
  const s = rapor.ekstreler.find(x => x.id === kayit?.id);
  const k = kayit || {};
  const ekAlan = h.ayarlar?.ek_alanlar || [];
  const f = form([
    { ad: 'kesim_tarihi', etiket: 'Kesim tarihi', tip: 'tarih', zorunlu: true, deger: d.kesim_tarihi },
    { ad: 'son_odeme_tarihi', etiket: 'Son ödeme tarihi', tip: 'tarih', zorunlu: true, deger: d.son_odeme_tarihi },
    { ad: 'donem_borcu', etiket: 'Dönem borcu', tip: 'para', zorunlu: true, deger: k.donem_borcu },
    { ad: 'asgari_tutar', etiket: 'Asgari tutar (boş: öneri hesaplanır)', tip: 'para', deger: k.asgari_tutar },
    { ad: 'nakit_tutar', etiket: 'Borcun nakit avans kısmı', tip: 'para', deger: k.nakit_tutar || null },
    { ad: 'faizsiz_tutar', etiket: 'Faize esas olmayan (borçtaki eski faiz+vergi)', tip: 'para', deger: k.faizsiz_tutar || null },
    { ad: 'gercek_faiz', etiket: `Bu ekstreye bankanın yazdığı ${T.faiz.toLocaleLowerCase('tr')}`, tip: 'para', deger: k.gercek_faiz },
    { ad: 'gercek_kkdf', etiket: 'Bu ekstredeki KKDF', tip: 'para', deger: k.gercek_kkdf },
    { ad: 'gercek_bsmv', etiket: 'Bu ekstredeki BSMV', tip: 'para', deger: k.gercek_bsmv },
    { ad: 'gercek_ucret', etiket: 'Aidat / ücret', tip: 'para', deger: k.gercek_ucret },
    { ad: 'ozel_akdi', etiket: `Bu döneme özel ${T.akdi.toLocaleLowerCase('tr')} %`, tip: 'para', deger: k.ek?.akdi },
    { ad: 'ozel_gecikme', etiket: `Bu döneme özel ${T.gec.toLocaleLowerCase('tr')} %`, tip: 'para', deger: k.ek?.gecikme },
    ...ekAlan.map((a, i) => ({ ad: 'x' + i, etiket: a, deger: k.ek?.alanlar?.[a] })),
    { ad: 'aciklama', etiket: 'Not', deger: k.aciklama },
  ], kayit ? 'Ekstreyi güncelle' : 'Ekstreyi kaydet', async o => {
    if (o.son_odeme_tarihi <= o.kesim_tarihi) throw new Error('Son ödeme tarihi kesimden sonra olmalı.');
    const ek = { ...(k.ek || {}), akdi: o.ozel_akdi, gecikme: o.ozel_gecikme, alanlar: Object.fromEntries(ekAlan.map((a, i) => [a, o['x' + i]])) };
    ekAlan.forEach((_, i) => delete o['x' + i]); delete o.ozel_akdi; delete o.ozel_gecikme;
    o.nakit_tutar ??= 0; o.faizsiz_tutar ??= 0;
    o.asgari_tutar ??= E.asgariOneri(h, o.donem_borcu, o.kesim_tarihi, E.etkinLimit(h, veri.limit_gecmisi || [], o.kesim_tarihi), o.faizsiz_tutar);
    const y = { ...o, ek, hesap_id: hid, donem: ym };
    if (kayit) await S.guncelle('ekstreler', kayit.id, y); else await S.ekle('ekstreler', y);
    await yenile();
  }, kayit ? btn('Ekstreyi sil', () => silOnayli('ekstreler', kayit.id), 'tehlike') : null);

  const parca = [el('h1', {}, `${hesapAdi(h)} · ${ym}`),
    el('div', { class: 'satir' }, btn('← Tüm dönemler', () => git('hesap', hid)), btn('Ekstreyi göster / yazdır', () => git('ekstre', hid, ym), 'ana'), btn('Önceki ay', () => git('donem', hid, E.ayEkle(ym, -1))), btn('Sonraki ay', () => git('donem', hid, E.ayEkle(ym, 1)))),
    el('h2', {}, 'Ekstre bilgileri'), kutu(f)];

  if (s) {
    const r = s.r;
    const onceki = s.beklenen;
    parca.push(el('h2', {}, `Bu ekstreden doğan ${T.faiz.toLocaleLowerCase('tr')} (sistem tahmini)`),
      kutu(el('p', {}, durumRozet(r.durum), ` Hesap aralığı: ${tr(d.kesim_tarihi)} – ${tr(r.sonrakiKesim)} (sonraki kesim). Bankada sonraki ekstreye yansır.`),
        r.oranYok ? uyari('k', 'Bu tarihler için oran tanımlı değil; tutar eksik.') : null,
        el('div', { class: 'izgara' }, [[T.faiz, r.faiz], ['KKDF', r.kkdf], ['BSMV', r.bsmv], ['Toplam', r.toplam], ['Bunun bugün dahil işleyen kısmı', r.bugune.toplam]].map(([b, v]) => el('div', {}, el('div', { class: 'soluk' }, b), el('div', { class: 'sayi' }, tl(v))))),
        r.sonrakiKesim > bugun ? el('p', { class: 'soluk' }, 'Dönem sürüyor: başka ödeme yapılmayacağı varsayıldı.') : null),
      tablo(['Tür', 'İşlem', 'Matrah', 'Aylık %', 'İlk gün', 'Son gün', 'Gün', T.faiz], r.parcalar.map(p => [p.tip === 'akdi' ? T.akdi : T.gec, p.tur === 'nakit' ? 'Nakit' : 'Alışveriş', tl(p.tutar), p.oran, tr(p.ilk), tr(p.son), p.gun, tl(p.faiz)]), { sayisal: [2, 3, 6, 7], bos: 'Faiz doğmuyor.' }));
    if (onceki !== null || s.gercek !== null) parca.push(uyari(onceki !== null && s.gercek !== null && Math.abs(onceki - s.gercek) <= 1 ? 'y' : 's_',
      `Banka karşılaştırması — önceki dönemden bu ekstreye beklenen: ${tl(onceki)} ₺; bankanın yazdığı: ${tl(s.gercek)} ₺${onceki !== null && s.gercek !== null ? `; fark: ${tl(s.gercek - onceki)} ₺` : ''}.`));

    // Senaryo: zamanında şu kadar ödersem
    const sonuc = el('div', {});
    const sen = (ad, tutar) => {
      const x = E.kartFaizi({ hesap: h, ekstre: kayit, sonrakiKesim, oranlar: rapor.oranlar, bugun, odemeler: tutar > 0 ? [{ tarih: kayit.son_odeme_tarihi, tutar }] : [] });
      return [ad, tl(tutar), tl(x.faiz), tl(x.kkdf), tl(x.bsmv), tl(x.toplam)];
    };
    const ciz_ = ozel => sonuc.replaceChildren(tablo(['Senaryo (son ödeme gününde)', 'Ödeme', T.faiz, 'KKDF', 'BSMV', 'Toplam maliyet'],
      [sen('Tamamını ödersem', r.borc), sen('Asgariyi ödersem', r.asgari), sen('Asgarinin yarısını ödersem', E.yuvarla(r.asgari / 2)), sen('Hiç ödemezsem', 0), ...(ozel === null ? [] : [sen('Yazdığım tutar', ozel)])], { sayisal: [1, 2, 3, 4, 5] }));
    ciz_(null);
    parca.push(el('h2', {}, 'Ödersem / ödemezsem'), kutu(form([{ ad: 't', etiket: 'Başka bir tutar dene', tip: 'para' }], 'Hesapla', o => ciz_(o.t || 0))), sonuc);
  }

  const kmhler = veri.hesaplar.filter(x => x.tur === 'kmh');
  parca.push(el('h2', {}, `Ödemeler (${tr(d.kesim_tarihi)} sonrası, ${tr(sonrakiKesim)} dahil)`), ...hareketTablolari(h, d.kesim_tarihi, sonrakiKesim),
    kutu(form([
      { ad: 'tarih', etiket: 'Ödeme tarihi', tip: 'tarih', zorunlu: true, deger: bugun < sonrakiKesim ? bugun : d.son_odeme_tarihi },
      { ad: 'tutar', etiket: 'Tutar', tip: 'para', zorunlu: true },
      { ad: 'kmh', etiket: 'Ek hesaptan ödendiyse', tip: 'secim', secenek: [['', 'Hayır'], ...kmhler.map(x => [x.id, hesapAdi(x)])] },
      { ad: 'kaynak', etiket: 'Nereden ödendi', ipucu: 'Vadesiz hesap, nakit…' },
      { ad: 'aciklama', etiket: 'Açıklama' },
    ], 'Ödeme ekle', async o => {
      if (!(o.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
      const k2 = kmhler.find(x => x.id === o.kmh); delete o.kmh;
      if (k2) o.kaynak = hesapAdi(k2);
      await S.ekle('odemeler', { ...o, hesap_id: hid });
      if (k2) await S.ekle('kmh_hareketleri', { hesap_id: k2.id, tarih: o.tarih, tip: 'kullanim', tutar: o.tutar, alici: hesapAdi(h), aciklama: 'Kart ödemesi' });
      await yenile();
    }), el('p', { class: 'soluk' }, 'Ek hesap seçilirse ek hesaba da kullanım kaydı açılır. Ödemeyi silerseniz o kaydı ek hesaptan ayrıca silin.')));

  parca.push(...ekstreBelgeBolumu(h, ym));
  parca.push(...harcamaBolumu(h, E.donemBilgisi(h, E.ayEkle(ym, -1), veri.ekstreler, veri.tatiller).kesim_tarihi, d.kesim_tarihi));
  return parca;
}

const SAHIP_SECENEK = [['', 'Ayrılmadı'], ['germba', 'Germba'], ['kisisel', 'Kişisel']];
const sahipSecimi = o => el('select', { title: 'Bu harcama kime ait?', onchange: e => calistir(async () => { await S.guncelle('islemler', o.id, { sahip: e.target.value || null }); o.sahip = e.target.value || null; }) },
  SAHIP_SECENEK.map(([v, y]) => el('option', { value: v, selected: (o.sahip || '') === v }, y)));
/* Kart harcamasını şantiyedeki bir cariye bağlar */
let baglaAcik = null;
async function cariBul(ad) {
  const c = veri.cariler.find(x => sadelestirAd(x.ad) === sadelestirAd(ad));
  if (c) return c;
  if (!confirm(`"${ad}" yeni cari olarak eklensin mi?`)) throw new Error('Cari eklenmedi.');
  const [y] = await S.ekle('cariler', { ad: ad.trim() }); return y;
}
function santiyeBagla(o) {
  if (veri.v4Yok || veri.v5Yok) return '—';
  if (o.santiye_id && o.cari_id) return el('span', {}, `${santiyeAdi(o.santiye_id)} · ${cariAdi(o.cari_id)} (${o.cari_tur === 'pesin' ? 'peşin' : 'ödeme'}) `,
    el('button', { type: 'button', class: 'kucuk', title: 'Bağlantıyı kaldır', onclick: () => calistir(async () => { await S.guncelle('islemler', o.id, { santiye_id: null, cari_id: null, cari_tur: null }); await yenile(); }) }, '✕'));
  if (!(Number(o.tutar) > 0)) return '—';
  if (baglaAcik !== o.id) return btn('Şantiyeye bağla', () => { baglaAcik = o.id; ciz(); }, 'kucuk');
  const sa = el('select', {}, [['', 'Şantiye'], ...veri.santiyeler.map(x => [x.id, x.ad])].map(([v, y]) => el('option', { value: v }, y)));
  if (veri.santiyeler.length === 1) sa.value = veri.santiyeler[0].id;
  const id = 'dl-cari-' + o.id;
  const ca = el('input', { type: 'text', size: 14, placeholder: 'Cari adı', value: o.alici || '', list: id });
  const tu = el('select', {}, Object.entries(C.KART_TURLERI).map(([v, y]) => el('option', { value: v }, y)));
  return el('div', { class: 'satir' }, sa, ca, el('datalist', { id }, veri.cariler.map(x => el('option', { value: x.ad }))), tu,
    btn('Bağla', async () => {
      if (!sa.value) throw new Error('Şantiye seçin.'); if (!ca.value.trim()) throw new Error('Cari adı yazın.');
      const c = await cariBul(ca.value);
      await S.guncelle('islemler', o.id, { santiye_id: sa.value, cari_id: c.id, cari_tur: tu.value, sahip: 'germba' });
      baglaAcik = null; await yenile();
    }, 'kucuk ana'), btn('Vazgeç', () => { baglaAcik = null; ciz(); }, 'kucuk'));
}
function harcamaBolumu(h, bas, bit) {
  const l = veri.islemler.filter(x => x.hesap_id === h.id && x.tarih > bas && x.tarih <= bit).sort((a, b) => a.tarih.localeCompare(b.tarih));
  const adlar = [...new Set(veri.islemler.map(x => x.alici))].slice(0, 500);
  return [el('h2', {}, `Ekstredeki harcamalar: kime / nereye (${tr(bas)} sonrası, ${tr(bit)} dahil)`),
    tablo(['Tarih', 'Kime / nereye', 'Tutar', 'Kategori', 'Açıklama', ...(veri.v2Yok ? [] : ['Kime ait', 'Şantiye / cari']), ''], l.map(o => [tr(o.tarih), o.alici, tl(o.tutar), o.kategori, o.aciklama,
      ...(veri.v2Yok ? [] : [sahipSecimi(o), santiyeBagla(o)]), silBtn('islemler', o.id)]),
      { sayisal: [2], bos: 'Bu ekstre için harcama satırı yok.', alt: ['Toplam', '', tl(l.reduce((a, x) => a + E.num(x.tutar), 0)), '', '', ...(veri.v2Yok ? [] : ['', '']), ''] }),
    kutu(form([
      { ad: 'tarih', etiket: 'İşlem tarihi', tip: 'tarih', zorunlu: true, deger: bit < bugun ? bit : bugun },
      { ad: 'alici', etiket: 'Kime / nereye', zorunlu: true, oneri: adlar },
      { ad: 'tutar', etiket: 'Tutar (iade ise eksi)', tip: 'para', zorunlu: true },
      { ad: 'kategori', etiket: 'Kategori', oneri: ['Alışveriş', 'Taksit', 'Nakit avans', 'Fatura', 'Vergi / SGK', 'Akaryakıt', 'Aidat / ücret'] },
      { ad: 'taksit', etiket: 'Taksit sayısı (yeni taksitli alışverişte; tutara toplamı yazın)', tip: 'sayi' },
      { ad: 'aciklama', etiket: 'Açıklama' },
      ...(veri.v2Yok ? [] : [{ ad: 'sahip', etiket: 'Kime ait', tip: 'secim', secenek: SAHIP_SECENEK }]),
    ], 'Harcama ekle', async o => {
      const adet = o.taksit; delete o.taksit;
      if (adet !== null && !(Number.isInteger(adet) && adet >= 1 && adet <= 36)) throw new Error('Taksit sayısı 1 ile 36 arasında olmalı.');
      if (adet > 1) {   // yalnız ilk taksit yazılır; sonrakileri ekstre hesabı kendisi ekler
        if (!(o.tutar > 0)) throw new Error('Taksitli alışverişte toplam tutar sıfırdan büyük olmalı.');
        o.aciklama = [taksitYaz(1, adet, o.tutar, o.tarih), o.aciklama].filter(Boolean).join(' · '); o.tutar = taksitTutari(o.tutar, adet, 1);
      }
      await S.ekle('islemler', { ...o, hesap_id: h.id }); await yenile();
    }),
      el('details', {}, el('summary', {}, 'Çok satırı birden yapıştır'),
        form([{ ad: 'm', etiket: 'Her satır: tarih ; kime ; tutar', tip: 'uzun', ipucu: '03.11.2026 ; ABC Yapı Market ; 1.250,50' }], 'Satırları ekle', async o => {
          const satirlar = (o.m || '').split('\n').map(s => s.trim()).filter(Boolean).map((s, i) => {
            const p = s.split(/\t|;/).map(x => x.trim());
            if (p.length < 3 || !p[1]) throw new Error(`${i + 1}. satır "tarih ; kime ; tutar" biçiminde değil.`);
            return { hesap_id: h.id, tarih: X.tarihOku(p[0]), alici: p[1], tutar: X.sayiOku(p[2]) };
          });
          await S.ekle('islemler', satirlar); await yenile();
        })))];
}

function ekHesap(h) {
  const T = terim(h), k = rapor.kmh.find(x => x.hesap_id === h.id).sonuc;
  const hareket = veri.kmh_hareketleri.filter(x => x.hesap_id === h.id).sort((a, b) => b.tarih.localeCompare(a.tarih));
  const tipAd = { kullanim: 'Kullanım (para çıkışı)', yatan: 'Yatan (para girişi)', faiz: `Bankanın kestiği ${T.faiz.toLocaleLowerCase('tr')}` };
  const gercekAy = ym => hareket.filter(x => x.tip === 'faiz' && x.tarih.startsWith(ym)).reduce((a, x) => a + E.num(x.tutar) + E.num(x.kkdf) + E.num(x.bsmv), 0);
  const donem = [...k.donemler].reverse();
  const olcu = (b, v) => kutu(el('div', { class: 'soluk' }, b), el('div', { class: 'sayi' }, tl(v) + ' ₺'));
  return [
    k.oranYok ? uyari('k', 'Bazı günler için oran tanımlı değil; faiz eksik hesaplandı.') : null,
    el('p', {}),
    el('div', { class: 'izgara' }, olcu('Anapara borcu (faiz yürüyen)', k.anapara), olcu('Kapanmamış kesilen faiz+vergi', k.faizBorcu), k.alacak ? olcu('Hesaptaki artı bakiye', k.alacak) : null, olcu('Açık dönemde bugün dahil faiz+vergi', k.acik?.toplam || 0), olcu('Yalnız bugünün faiz+vergisi', k.bugunku.toplam)),
    el('h2', {}, 'Hareket ekle'),
    kutu(form([
      { ad: 'tarih', etiket: 'Tarih', tip: 'tarih', zorunlu: true, deger: bugun },
      { ad: 'tip', etiket: 'Hareket', tip: 'secim', secenek: Object.entries(tipAd) },
      { ad: 'tutar', etiket: 'Tutar (faiz ise vergisiz kısım)', tip: 'para', zorunlu: true },
      { ad: 'alici', etiket: 'Kime ödendi / kimden geldi', oneri: [...new Set(veri.kmh_hareketleri.map(x => x.alici).filter(Boolean))] },
      { ad: 'kkdf', etiket: 'KKDF (yalnız faiz satırı)', tip: 'para' }, { ad: 'bsmv', etiket: 'BSMV (yalnız faiz satırı)', tip: 'para' },
      { ad: 'valor', etiket: 'Valör (boş: şablon kuralı)', tip: 'tarih' }, { ad: 'aciklama', etiket: 'Açıklama' },
      ...(veri.v13Yok || !veri.santiyeler.length ? [] : [
        { ad: 'santiye_id', etiket: 'Hangi şantiye için kullanıldı (kullanımda)', tip: 'secim', secenek: [['', 'Belirtilmedi'], ...veri.santiyeler.map(x => [x.id, x.ad])] },
        { ad: 'neden', etiket: 'Neden kullanıldı', ipucu: 'Örn. demir ödemesi için' }]),
    ], 'Ekle', async o => {
      if (o.tutar < 0) throw new Error('Tutar eksi olamaz.');
      if (o.tip !== 'kullanim' && 'santiye_id' in o) o.santiye_id = null;
      await S.ekle('kmh_hareketleri', { ...o, hesap_id: h.id }); await yenile();
    }), el('p', { class: 'soluk' }, 'İlk kayıtta o günkü açık borcu "Kullanım" olarak girin. Bankanın kestiği faizi yalnızca "faiz" satırı olarak girin; ayrıca kullanım yazmayın. Bu tutara faiz yürümez; sonra yatan para önce bunu kapatır.')),
    el('h2', {}, 'Aylık faiz (sistem tahmini ve bankanın kestiği)'),
    tablo(['Dönem', 'İlk gün', 'Faiz günü', 'Borçlu gün', 'Ortalama borç', T.faiz, 'KKDF', 'BSMV', 'Tahmin toplam', 'Banka kesintisi', 'Durum'],
      donem.map(d => [d.donem, tr(d.ilk), tr(d.tahakkuk), d.borcGun, tl(d.ortalama), tl(d.faiz), tl(d.kkdf), tl(d.bsmv), tl(d.toplam), gercekAy(d.donem) ? tl(gercekAy(d.donem)) : '—', d.kapali ? 'Kapandı' : 'Sürüyor']),
      { sayisal: [3, 4, 5, 6, 7, 8, 9] }),
    el('h2', {}, 'Hareketler'),
    tablo(['Tarih', 'Hareket', 'Tutar', 'KKDF', 'BSMV', 'Kime / kimden', 'Açıklama', ''],
      hareket.map(x => [tr(x.tarih), tipAd[x.tip] + (x.santiye_id ? ` · ${santiyeAdi(x.santiye_id)}` : '') + (x.neden ? ` (${x.neden})` : ''), tl(x.tutar), x.tip === 'faiz' ? tl(E.num(x.kkdf)) : '', x.tip === 'faiz' ? tl(E.num(x.bsmv)) : '', x.alici, x.aciklama, silBtn('kmh_hareketleri', x.id)]), { sayisal: [2, 3, 4] }),
  ];
}

/* ---------- Raporlar ---------- */
function raporlar() {
  if (filtre.bas === null) filtre = { ...filtre, bas: `${yil}-01-01`, bit: gun() };
  const s = R.suz(rapor, filtre), satir = R.ozet(s, filtre.grup);
  const bankalar = [...new Set(veri.hesaplar.map(h => h.banka))].sort((a, b) => a.localeCompare(b, 'tr'));
  const anahtar = ['odeme', 'faiz', 'kkdf', 'bsmv', 'toplam', 'ucret', 'tahmin'];
  const f = form([
    { ad: 'bas', etiket: 'Başlangıç (boş: tümü)', tip: 'tarih', deger: filtre.bas },
    { ad: 'bit', etiket: 'Bitiş (dahil)', tip: 'tarih', deger: filtre.bit },
    { ad: 'grup', etiket: 'Listeleme', tip: 'secim', secenek: Object.entries(R.GRUPLAR).map(([k, v]) => [k, v[0]]), deger: filtre.grup },
    { ad: 'banka', etiket: 'Banka', tip: 'secim', secenek: [['', 'Tümü'], ...bankalar.map(b => [b, b])], deger: filtre.banka },
    { ad: 'segment', etiket: 'Bireysel / ticari', tip: 'secim', secenek: [['', 'Tümü'], ['bireysel', 'Bireysel'], ['ticari', 'Ticari']], deger: filtre.segment },
  ], 'Listele', o => { filtre = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v || ''])); ciz(); },
    btn('Excel indir', () => X.raporExcel(rapor, R.suz(rapor, filtre), filtre, filtre.grup, bugun), 'ana'));
  const hazir = (ad, bas, bit) => btn(ad, () => { filtre = { ...filtre, bas, bit }; ciz(); }, 'kucuk');
  const ay = bugun.slice(0, 7), oncekiAy = E.ayEkle(ay, -1), buYil = +bugun.slice(0, 4);
  const odm = R.grupla(s.odemeler, x => x.kime), alici = R.aliciOzeti(s.harcamalar);
  return [el('h1', {}, 'Raporlar'), kutu(f, el('div', { class: 'satir' },
    hazir('Bu ay', ay + '-01', bugun), hazir('Geçen ay', oncekiAy + '-01', E.ayGunu(oncekiAy, 31)), hazir('Son 3 ay', E.ayEkle(ay, -2) + '-01', bugun),
    hazir('Son 12 ay', E.ayEkle(ay, -11) + '-01', bugun), hazir('Bu yıl', buYil + '-01-01', bugun), hazir('Geçen yıl', (buYil - 1) + '-01-01', (buYil - 1) + '-12-31'), hazir('Tümü', '', bugun))),
    tablo([R.GRUPLAR[filtre.grup][0], 'Yapılan ödeme', 'Gerçekleşen faiz', 'KKDF', 'BSMV', 'Faiz+vergi', 'Ücret', 'Sistem tahmini'], satir.map(x => [x.grup, ...anahtar.map(k => tl(x[k]))]),
      { sayisal: [1, 2, 3, 4, 5, 6, 7], alt: ['TOPLAM', ...anahtar.map(k => tl(satir.reduce((a, x) => a + x[k], 0)))] }),
    el('p', { class: 'soluk' }, '"Gerçekleşen" bankanın kestiği ve sizin girdiğiniz tutardır. "Sistem tahmini" ayrı bir hesaptır; ikisini toplamayın.'),
    el('h2', {}, 'Hangi bankaya ne ödedim?'), tablo(['Banka', 'Ödeme sayısı', 'Toplam'], odm.map(x => [x.grup, x.adet, tl(x.tutar)]), { sayisal: [1, 2] }),
    el('h2', {}, 'Karttan / ek hesaptan kime ödendi?'), tablo(['Kime / nereye', 'İşlem sayısı', 'Toplam'], alici.slice(0, 200).map(x => [x.grup, x.adet, tl(x.tutar)]), { sayisal: [1, 2] }),
    alici.length > 200 ? el('p', { class: 'soluk' }, 'İlk 200 gösteriliyor; tamamı Excel çıktısında.') : null];
}

/* ---------- Ayarlar ---------- */
/* Yedek: kayıtlar ve istenirse arşiv dosyaları tek ZIP içinde. Son yedeğin tarihi saklanır; geciktiyse denetim hatırlatır (27. kural). */
function yedekBolumu() {
  const son = veri.ayarlar.find(a => a.anahtar === 'son_yedek')?.deger, durum = el('p', { class: 'soluk' });
  const dugmeler = [];
  const is = f => () => calistir(async () => { for (const d of dugmeler) d.disabled = true; try { await f(); } finally { for (const d of dugmeler) d.disabled = false; durum.textContent = ''; } });
  let hepsi = null;   // yedek bütün şirketleri ve bütün yılları içerir
  const kayitlar = async () => { hepsi = await S.hepsiniOku({ hepsi: true }); return JSON.stringify(Object.fromEntries(S.TABLOLAR.map(t => [t, hepsi[t] || []]))); };
  const bitti = async (tam) => { await ayarYaz('son_yedek', { tarih: bugun, tam }); await yenile(); };
  const tamYedek = btn('Tam yedek indir (kayıtlar + dosyalar)', is(async () => {
    const json = await kayitlar(), dosyalar = [{ ad: 'kayitlar.json', veri: new TextEncoder().encode(json) }], eksik = [];
    const inmez = b => DY.driveAdresi(b) && !(b.kurye && S.kuryeAcik()), drivedaki = hepsi.belgeler.filter(inmez).length;
    if (drivedaki && !confirm(`${drivedaki} dosya yalnız Google Drive'da duruyor ve bu yedeğe girmez. Devam?`)) return;
    for (const [i, b] of hepsi.belgeler.entries()) {
      if (inmez(b)) continue;
      durum.textContent = `Dosyalar hazırlanıyor: ${i + 1} / ${hepsi.belgeler.length}`;
      try { dosyalar.push({ ad: 'dosyalar/' + b.yol, veri: new Uint8Array(b.kurye ? await belgeIcerigi(b) : await (await S.dosyaOku(b.yol)).arrayBuffer()) }); } catch { eksik.push(b.ad); }
    }
    if (eksik.length && !confirm(`${eksik.length} dosya okunamadı: ${eksik.slice(0, 5).join(', ')}. Yedek bu dosyalar olmadan indirilsin mi?`)) return;
    await X.indir(`muhasebe-tam-yedek-${bugun}.zip`, new Blob(Z.zipYaz(dosyalar)), 'application/zip');
    await bitti(!eksik.length);
  }), 'ana');
  const yalnizKayit = btn('Yalnız kayıtlar (.json)', is(async () => { await X.indir(`ekstre-yedek-${bugun}.json`, await kayitlar(), 'application/json'); await bitti(false); }));
  const yukleGir = el('input', { type: 'file', accept: '.zip,.json', onchange: e => { const d = e.target.files[0]; if (d) is(async () => {
    let metin, dosyalar = new Map();
    if (/\.zip$/i.test(d.name)) {
      durum.textContent = 'Yedek okunuyor…';
      const l = await Z.zipOku(await d.arrayBuffer(), undefined, { dosya: 65534, toplam: 2 ** 31, tek: 2 ** 29 }), k = l.find(x => x.ad === 'kayitlar.json');
      if (!k) throw new Error('Bu ZIP bir yedek dosyası değil (kayitlar.json yok).');
      metin = new TextDecoder().decode(k.veri); dosyalar = new Map(l.filter(x => x.ad.startsWith('dosyalar/')).map(x => [x.ad.slice(9), x.veri]));
    } else metin = await d.text();
    let y; try { y = JSON.parse(metin); } catch { throw new Error('Yedek dosyası okunamadı; dosya bozuk olabilir.'); }
    if (!Array.isArray(y?.hesaplar)) throw new Error('Bu bir yedek dosyası değil.');
    // Yeni bir hesaba yükleniyorsa dosya yolunun başındaki kullanıcı klasörü bu hesabınki olur
    const klasor = await S.kullaniciKimligi(), tasi = yol => klasor + String(yol).slice(String(yol).indexOf('/'));
    for (const b of y.belgeler || []) b.yol = tasi(b.yol);
    dosyalar = new Map([...dosyalar].map(([yol, v]) => [tasi(yol), v]));
    if (!confirm('Yalnız eksik kayıtlar eklenecek; duran kayıtlar değişmez, hiçbir şey silinmez. Yedekten sonra bilerek sildiğiniz kayıtlar varsa geri gelir. Devam?')) return;
    durum.textContent = 'Kayıtlar yükleniyor…';
    const n = await S.geriYukle(y);
    const r = dosyalar.size ? await S.dosyalariGeriKoy(y.belgeler || [], dosyalar, (i, t) => { durum.textContent = `Dosyalar denetleniyor: ${i} / ${t}`; }) : null;
    await yenile();
    alert(`${n} eksik kayıt geri yüklendi.` + (r ? ` ${r.konan} dosya yerine kondu, ${r.duran} dosya zaten duruyordu.${r.olmayan.length ? ` ${r.olmayan.length} dosya konamadı: ${r.olmayan.slice(0, 5).join(', ')}` : ''}` : ''));
  })().finally(() => { e.target.value = ''; }); } });
  dugmeler.push(tamYedek, yalnizKayit, yukleGir);
  return [el('h2', {}, 'Yedek'), kutu(
    el('p', {}, son ? `Son yedek: ${tr(son.tarih)} (${son.yer === 'drive' ? 'Google Drive\'a' : son.tam ? 'kayıtlar ve dosyalar' : 'yalnız kayıtlar'}).` : 'Henüz yedek alınmadı.', ' Ayda en az bir kez tam yedek alıp bilgisayarınız dışında bir yerde de (harici disk gibi) saklayın.'),
    el('p', { class: 'soluk' }, 'Tam yedekte bütün kayıtlar ve arşivdeki dosyalar (dekont, ekstre, fatura) tek ZIP içindedir. WhatsApp sohbet geçmişi yedeğe girmez. Dosya şirketin bütün hesabını içerir, kimseyle paylaşmayın.'),
    el('div', { class: 'satir' }, tamYedek, yalnizKayit), el('label', {}, 'Yedekten geri yükle (.zip veya .json)', yukleGir), durum)];
}

/* Google Drive eşitlemesi: kod burada hazırlanır, kullanıcı kendi Google hesabında bir kez çalıştırır (KURULUM.md) */
function driveBolumu() {
  const bul = a => veri.ayarlar.find(x => x.anahtar === a)?.deger, ayar = bul('drive_yedek'), d = DY.driveDurumu(ayar, bul('drive_yedek_durum'), bugun), yer = el('div');
  const hazirla = () => calistir(async () => {
    if (ayar?.ozet && !confirm('Yeni kod eskisini geçersiz kılar; Google\'daki betiğe yeni kodu yapıştırana kadar Drive\'a bilgi gitmez. Devam?')) return;
    const anahtar = DY.anahtarUret(), kod = DY.driveKodu({ adres: `${SUPABASE_URL}/functions/v1/yedek`, anahtar });
    await ayarYaz('drive_yedek', { ozet: await metinOzeti(anahtar), kuruldu: bugun, goruntu: ayar?.goruntu || null }); await yukle();
    const alan = el('textarea', { rows: 8, readonly: true, 'aria-label': 'Google betiği' }); alan.value = kod;
    const kopya = btn('Kodu kopyala', () => calistir(async () => { try { await navigator.clipboard.writeText(kod); kopya.textContent = 'Kopyalandı'; } catch { alan.select(); alert('Kod seçildi; Ctrl+C (Mac\'te Cmd+C) ile kopyalayın.'); } }), 'ana');
    yer.replaceChildren(el('ol', {},
      el('li', {}, kopya, ' Kod bir daha gösterilmez; kaybolursa yenisi hazırlanır.'),
      el('li', {}, el('a', { href: 'https://script.google.com/home/projects/create', target: '_blank', rel: 'noopener' }, 'Google Apps Script\'i açın'), ' (Drive\'ı kullanacağınız Google hesabıyla).'),
      el('li', {}, 'Oradaki yazıyı silip kodu yapıştırın ve kaydedin.'),
      el('li', {}, 'Üstteki listeden "kur"u seçip Çalıştır\'a basın. Google izin ister: kendi betiğiniz olduğu için "Doğrulanmadı" uyarısında Gelişmiş > devam et deyin.'),
      el('li', {}, 'Bitince bu sayfayı yenileyin; burada son yedeğin tarihi görünür.')), alan);
  });
  const yalniz = bul('dosya_yeri')?.yalniz_drive === true, durum = bul('drive_yedek_durum'), guncel = (durum?.surum || 0) >= DY.SURUM && d.tur === 'tamam', sitede = tam.belgeler.filter(b => !b.depodan_silindi).length;
  const yerDegistir = () => calistir(async () => {
    if (!confirm(yalniz ? 'Yeni dosyalar yine sitede de kalır. Daha önce siteden kaldırılanlar geri gelmez; Drive\'da durur. Devam?'
      : 'PDF ve resimler, Drive\'daki kopyası doğrulandıktan sonraki saatlik çalışmada SİTEDEN SİLİNECEK ve yalnız Google Drive\'da duracak.\n\nDrive\'da silinen dosyanın başka kopyası olmaz. Cari, fatura ve ekstre kayıtları sitede kalır.\n\nOnaylıyor musunuz?')) return;
    await ayarYaz('dosya_yeri', { yalniz_drive: !yalniz, tarih: bugun }); await yenile();
  });
  const yerBolumu = !ayar?.ozet ? null : [el('h3', {}, 'Dosyalar nerede dursun?'),
    el('p', {}, yalniz ? `Yalnız Drive'da: doğrulanan dosyalar siteden kaldırılıyor. Sitede duran: ${sitede}.` : 'Hem sitede hem Drive\'da.'),
    yalniz || guncel ? null : el('p', { class: 'soluk' }, (durum?.surum || 0) < DY.SURUM ? 'Yalnız Drive\'da saklamak için önce "Kodu yenile" deyip yeni kodu Google\'a yapıştırın ve "yedekle"yi çalıştırın.' : 'Son eşitleme eksiksiz bitince açılabilir.'),
    yalniz || guncel ? btn(yalniz ? 'Sitede de sakla' : 'Yalnız Drive\'da sakla', yerDegistir, yalniz ? '' : 'tehlike') : null];
  const goruntuGir = el('input', { type: 'url', inputMode: 'url', placeholder: 'https://script.google.com/macros/s/…/exec', value: ayar?.goruntu || '', 'aria-label': 'Web uygulaması adresi' });
  const goruntuKaydet = () => calistir(async () => {
    const v = goruntuGir.value.trim(), a = v ? DY.goruntuAdresi(v) : null;
    if (v && !a) throw new Error('Adres https://script.google.com/macros/s/…/exec biçiminde olmalı (Dağıt > Dağıtımları yönet\'teki "Web uygulaması" adresi).');
    await ayarYaz('drive_yedek', { ...ayar, goruntu: a }); await yenile();
  });
  const goruntuBolumu = !ayar?.ozet ? null : [el('h3', {}, 'Belgeler sayfanın içinde açılsın'),
    el('p', {}, ayar.goruntu ? 'Açık: yalnız Drive\'da duran dekont ve ekstreler "Görüntüle" ile sayfanın içinde açılır.' : 'Kapalı: yalnız Drive\'da duran dosyalar Drive\'da yeni sekmede açılır.'),
    (durum?.surum || 0) < 3 ? el('p', { class: 'soluk' }, 'Önce "Kodu yenile" deyip yeni kodu Google\'daki betiğe yapıştırın; eski kod dosya veremez.') : null,
    el('ol', { class: 'soluk' },
      el('li', {}, 'Google Apps Script\'te betiği açın, sağ üstte Dağıt > Yeni dağıtım deyin.'),
      el('li', {}, 'Tür: Web uygulaması. "Şu kullanıcı olarak çalıştır": Ben. "Erişimi olanlar": Herkes. Dağıt\'a basın, izin isterse verin.'),
      el('li', {}, 'Çıkan "Web uygulaması" adresini aşağıya yapıştırıp kaydedin. Betik yalnız yedek klasöründeki dosyayı ve yalnız bu sitenin 5 dakikalık imzalı isteğiyle verir.'),
      el('li', {}, 'Kodu sonra yeniden yapıştırırsanız Dağıt > Dağıtımları yönet > düzenle > Yeni sürüm deyin; adres aynı kalır.')),
    el('div', { class: 'satir' }, goruntuGir, btn('Kaydet', goruntuKaydet, 'ana'))];
  const kapat = () => calistir(async () => { if (yalniz) throw new Error('Dosyalar yalnız Drive\'da saklanırken kapatılamaz. Önce "Sitede de sakla" deyin.'); if (!confirm('Drive\'a yeni bilgi gitmez; Drive\'daki dosyalar durur. Kapatılsın mı?')) return; await ayarYaz('drive_yedek', { ozet: null }); await yenile(); });
  return [el('h2', {}, 'Google Drive eşitlemesi'), kutu(
    ['gecikti', 'eksik'].includes(d.tur) ? uyari('s_', d.yazi) : el('p', {}, d.yazi),
    el('p', { class: 'soluk' }, 'Saatte bir, sitedeki bütün kayıtlar ve dosyalar kendi Drive\'ınızdaki "Muhasebe Yedek" klasörüne gider. Sitede eklenen ve değişen Drive\'da da güncellenir; sitede silinen dosya Drive\'da "Silinenler" klasörüne taşınır. Drive\'da yaptığınız değişiklik siteye gelmez. Klasörü kimseyle paylaşmayın.'),
    S.DENEME ? el('p', { class: 'soluk' }, 'Deneme modunda kurulamaz.') : el('div', { class: 'satir' }, btn(ayar?.ozet ? 'Kodu yenile' : 'Kurulum kodunu hazırla', hazirla, ayar?.ozet ? '' : 'ana'), ayar?.ozet ? btn('Kapat', kapat) : null), yer, yerBolumu, goruntuBolumu)];
}

function sirketBolumu() {
  const s = S.aktifSirket(); if (!s) return [];
  return [el('h2', {}, 'Şirket'), kutu(form([{ ad: 'ad', etiket: 'Bu şirketin adı', zorunlu: true, deger: s.ad }], 'Adı kaydet', async o => {
    const ad = o.ad.slice(0, 120); if (ad.length < 2) throw new Error('Şirket adı en az 2 harf olmalı.');
    await S.guncelle('sirketler', s.id, { ad }); S.sirketSec({ ...s, ad }); await yenile();
  }), el('p', { class: 'soluk' }, 'Her şirketin carisi, şantiyesi, kartı ve faturası ayrıdır. Yeni şirket eklemek için menünün üstündeki "Değiştir"e basın.'))];
}
function ayarlar() {
  const b = veri.ayarlar.find(a => a.anahtar === 'bildirim')?.deger || {};
  const oranAlan = [['baslangic', 'Geçerlilik başlangıcı', 'tarih'], ['sinir1', '1. dilim sınırı (₺)'], ['sinir2', '2. dilim sınırı (₺)'], ['a1', 'Dilim 1 akdi %'], ['g1', 'Dilim 1 gecikme %'], ['a2', 'Dilim 2 akdi %'], ['g2', 'Dilim 2 gecikme %'], ['a3', 'Dilim 3 / ticari akdi %'], ['g3', 'Dilim 3 / ticari gecikme %'], ['na', 'Nakit ve ek hesap akdi %'], ['ng', 'Nakit ve ek hesap gecikme %']];
  const son = rapor.oranlar.at(-1);
  const dosya = (kabul, isle) => el('input', { type: 'file', accept: kabul, onchange: e => calistir(async () => { const d = e.target.files[0]; if (d) await isle(d); e.target.value = ''; }) });
  return [el('h1', {}, 'Ayarlar'),
    el('h2', {}, 'Hatırlatmalar'), kutu(form([
      { ad: 'gunler', etiket: 'Kaç gün kala (virgülle; 0 = o gün)', deger: (b.gunler || [7, 3, 1, 0]).join(',') },
      { ad: 'telegram', etiket: 'Telegram gönder', tip: 'onay', deger: b.telegram !== false },
      { ad: 'email', etiket: 'E-posta gönder', tip: 'onay', deger: b.email !== false },
    ], 'Kaydet', async o => {
      const gunler = (o.gunler || '').split(',').map(x => Number(x.trim())).filter(x => Number.isInteger(x) && x >= 0 && x <= 30);
      await ayarYaz('bildirim', { ...o, gunler }); await yenile(); alert('Kaydedildi.');
    }), el('p', { class: 'soluk' }, 'Telegram ve e-posta için KURULUM.md 6. adımı bir kez yapmanız gerekir.'),
      el('div', { class: 'satir' }, btn('Telefon takvimine aktar (.ics, 12 ay)', () => X.indir('ekstre-takvimi.ics', X.icsMetni(E.takvim(veri, bugun, 366, 0).filter(x => !x.gecikmis), b.gunler?.filter(g => g > 0) || [3, 1]), 'text/calendar')))),
    el('h2', {}, 'Geçmiş kayıtları toplu yükle'), kutu(el('p', {}, '1) Önce kartları tanımlayın. 2) Şablonu indirip doldurun. 3) Dosyayı seçin. Hatalı satır varsa hiçbir şey yüklenmez.'),
      el('div', { class: 'satir' }, btn('Boş Excel şablonu indir', () => X.sablonExcel(veri.hesaplar)), el('label', {}, 'Doldurulmuş dosya', dosya('.xlsx', async d => {
        const { out, hatalar, atlanan } = await X.topluOku(await d.arrayBuffer(), veri);
        if (hatalar.length) throw new Error('\n' + hatalar.slice(0, 15).join('\n') + (hatalar.length > 15 ? `\n… toplam ${hatalar.length} hata` : ''));
        const n = Object.values(out).reduce((a, x) => a + x.length, 0);
        if (!confirm(`${n} yeni kayıt yüklenecek, ${atlanan} kayıt zaten var (atlanacak). Devam?`)) return;
        for (const [t, l] of Object.entries(out)) await S.ekle(t, l);
        await yenile(); alert(`${n} kayıt yüklendi.`);
      })))),
    ...sirketBolumu(),
    ...(S.DENEME ? [] : oturumBolumu({ S, el, btn, kutu, calistir })),
    ...yedekBolumu(),
    ...(S.kuryeVar() ? kuryeBolumu({ S, el, btn, kutu, uyari, calistir, acik: S.kuryeAcik(), kaydet: async acik => { await ayarYaz('kurye', { acik, tarih: bugun }); await yenile(); } }) : []),
    ...driveBolumu(),
    el('h2', {}, 'Ek tatil günleri'), kutu(form([{ ad: 't', etiket: 'Tarihler (GG.AA.YYYY, virgülle). Hafta sonu ve 2024–2027 resmî/dini tatiller tanımlı.', deger: veri.tatiller.map(tr).join(', ') }], 'Kaydet', async o => {
      await ayarYaz('tatiller', (o.t || '').split(',').map(x => x.trim()).filter(Boolean).map(X.tarihOku)); await yenile();
    })),
    el('h2', {}, 'Oranlar (aylık %, vergiler hariç)'),
    tablo(['Başlangıç', 'Dilim sınırları', 'Dilim 1', 'Dilim 2', 'Dilim 3 / ticari', 'Nakit / ek hesap', 'Kaynak', ''], [...rapor.oranlar].reverse().map(o => {
      const k = veri.oranlar.find(x => x.baslangic === o.baslangic);
      return [tr(o.baslangic), `${o.sinir1.toLocaleString('tr-TR')} / ${o.sinir2.toLocaleString('tr-TR')}`, ...[o.k1, o.k2, o.k3, o.nakit].map(x => x.join(' / ')), k ? 'Sizin girdiğiniz' : 'Hazır', k ? silBtn('oranlar', k.id) : ''];
    })),
    el('p', { class: 'soluk' }, 'Gösterim: akdi / gecikme. Yeni oran açıklandığında aşağıdan yeni tarihli satır ekleyin.'),
    el('details', {}, el('summary', {}, 'Yeni oran satırı ekle'), kutu(form(oranAlan.map(([ad, etiket, tip]) => ({ ad, etiket, tip: tip || 'para', zorunlu: true, deger: ad === 'baslangic' ? null : ad.startsWith('sinir') ? son[ad] : null })), 'Oranı ekle', async o => {
      const k = veri.oranlar.find(x => x.baslangic === o.baslangic);
      if (k) await S.guncelle('oranlar', k.id, o); else await S.ekle('oranlar', o);
      await yenile();
    })))];
}

/* ---------- v2: para hareketleri, aktarım (gelen kutusu), arşiv, ortak limit ---------- */
const ctx = () => ({ S, veri, bugun });
const kartlar = () => veri.hesaplar.filter(h => h.tur === 'kart');
const secenek = (nesne, bos) => [...(bos ? [['', bos]] : []), ...Object.entries(nesne)];
const cariYazi = e => (e.cari === 0 ? 'Cariyi etkilemez.' : `Cari ${e.cari > 0 ? 'artar' : 'azalır'}: ${tl(Math.abs(e.cari))} ₺. ${e.neden}.`);
const guncellemeUyarisi = () => uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), 'Bu bölüm için Supabase SQL Editor\'de supabase/migrations/002_cekirdek.sql bir kez çalıştırılmalı (KURULUM.md, adım 7). O zamana kadar eski özellikler çalışır.');
const boyutYazi = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const doldur = (kap, ...c) => kap.replaceChildren(...c.flat().filter(x => x !== null && x !== undefined && x !== false));
let aktarimMesaji = null;   // işlem sonucu: sayfa yenilenince de bir kez gösterilir
const zamanYazi = s => (s ? tr(String(s).slice(0, 10)) : '—');

/* Dosyanın içeriği (okuma, ZIP). Yalnız Drive'da duran dosya siteden okunamaz. */
const bellekDosya = new Map();   // belge id → içerik: yalnız Drive'da duran dosya yeniden yüklenince okunabilsin, ekstre her çizimde yeniden inmesin
const bellegeAl = (id, buffer) => { bellekDosya.delete(id); bellekDosya.set(id, buffer); if (bellekDosya.size > 12) bellekDosya.delete(bellekDosya.keys().next().value); return buffer; };
async function belgeIcerigi(b) {
  if (bellekDosya.has(b.id)) return bellekDosya.get(b.id);
  if (postaYolu(b.yol) && DY.driveAdresi(b)) try { return bellegeAl(b.id, await (await S.dosyaOku(b.yol)).arrayBuffer()); } catch { /* posta silinmiş: yalnız Drive'da */ }
  const k = await kuryeden(b); if (k) return bellegeAl(b.id, k);
  if (DY.driveAdresi(b) && goruntuAdresi()) return bellegeAl(b.id, await driveden({ belge_id: b.id }));
  if (DY.driveAdresi(b)) throw new Error(`${b.ad} yalnız Google Drive'da duruyor. Drive'dan indirip yeniden yükleyin.`);
  return (await S.dosyaOku(b.yol)).arrayBuffer();
}
/* Kurye açıksa ve dosya kuryeye taşındıysa içeriği; yoksa null */
const kuryeden = async x => { const b = S.kuryeAcik() ? await S.kuryeOku(x) : null; return b && b.arrayBuffer(); };
const sayfadaAcilir = () => S.kuryeAcik() || !!goruntuAdresi();
/* Yalnız Drive'da duran dosya: yedek fonksiyonundan imzalı bilet alınır, Drive'daki betik (web uygulaması) dosyayı verir */
const goruntuAdresi = () => DY.goruntuAdresi(veri.ayarlar.find(x => x.anahtar === 'drive_yedek')?.deger?.goruntu);
async function driveden(istek) {
  const adres = DY.biletAdresi(goruntuAdresi(), await S.fonksiyon('yedek', { islem: 'bilet', ...istek }));
  if (!adres) throw new Error('Drive bileti alınamadı.');
  let j;
  try { j = await (await fetch(adres, { redirect: 'follow', credentials: 'omit' })).json(); }
  catch { throw new Error("Drive'daki betik cevap vermedi; Ayarlar > Google Drive eşitlemesi'ndeki görüntüleme adresini denetleyin"); }
  return DY.betikCevabi(j).buffer;
}
const GORUNTU_KUR = "dosya yalnız Drive'da; sayfada açmak için Ayarlar > Google Drive eşitlemesi'nde 'Belgeler sayfanın içinde açılsın'ı kurun";
/* Belge penceresi: görüntüle, indir, telefonda paylaş */
function pencereAc(b, oku, drive) {
  const dosya = buffer => new File([buffer], b.ad, { type: b.tur || turBul(b.ad) || 'application/octet-stream' });
  let paylasilir = false; try { paylasilir = !!navigator.canShare?.({ files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] }); } catch { /* desteklenmiyor */ }
  const kap = PENCERELI ? belgeKabi(b) : document.body; if (!kap) return;
  const acik = belgePenceresi(b, { oku, ciz: O.pdfCiz, drive, kap, genislik: Math.min(900, window.innerWidth - 60),
    kaydet: (x, buffer) => X.indir(b.ad, buffer, b.tur || 'application/octet-stream'), paylas: paylasilir ? (x, buffer) => navigator.share({ files: [dosya(buffer)] }) : null });
  if (PENCERELI) belgeyiAc(b, kap, acik);
}
function belgeGoster(id) {
  if (KABUK) return KABUK.belge({ id });
  const b = veri.belgeler.find(x => x.id === id);
  if (!b) throw new Error('Belge bulunamadı.');
  const drive = DY.driveAdresi(b);
  pencereAc(b, async () => { if (drive && !sayfadaAcilir() && !bellekDosya.has(b.id)) throw new Error(GORUNTU_KUR); return belgeIcerigi(b); }, drive);
}
async function belgeIndir(id) {
  const b = veri.belgeler.find(x => x.id === id);
  if (!b) throw new Error('Belge bulunamadı.');
  const adres = DY.driveAdresi(b);
  if (adres && !sayfadaAcilir() && !bellekDosya.has(b.id)) { window.open(adres, '_blank', 'noopener'); return; }
  if (adres) { await X.indir(b.ad, await belgeIcerigi(b), b.tur); return; }
  await X.indir(b.ad, await S.dosyaOku(b.yol), b.tur);
}
const belgeBtn = id => (id && veri.belgeler.some(b => b.id === id) ? el('span', { class: 'satir-ici' }, btn('Görüntüle', () => calistir(() => belgeGoster(id)), 'kucuk ana'), ' ', btn('İndir', () => belgeIndir(id), 'kucuk')) : null);
const dosyaListesi = async girdi => Promise.all([...girdi.files].map(async f => ({ ad: f.name, mime: f.type, buffer: await f.arrayBuffer() })));

/* --- tek para hareketi formu (elle giriş ve gelen kutusundan işleme aynı formu kullanır) --- */
function hareketFormu(on = {}, gelen = null) {
  const dosyaGir = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png' });
  const onizle = el('p', { class: 'soluk' });
  const taraflar = [...new Set(veri.para_hareketleri.map(x => x.taraf).filter(Boolean))].slice(0, 300);
  const santiyeler = [...new Set(veri.para_hareketleri.map(x => x.santiye).filter(Boolean))].slice(0, 100);
  const f = form([
    { ad: 'tarih', etiket: 'Tarih', tip: 'tarih', zorunlu: true, deger: on.tarih || gun() },
    { ad: 'saat', tip: 'saat', etiket: 'Saat (varsa)', deger: on.saat },
    { ad: 'tutar', etiket: 'Tutar (₺)', tip: 'para', zorunlu: true, deger: on.tutar },
    { ad: 'kim', etiket: 'Kim ödedi', tip: 'secim', secenek: secenek(E.KIM, 'Seçin'), zorunlu: true, deger: on.kim },
    { ad: 'nasil', etiket: 'Nasıl', tip: 'secim', secenek: secenek(E.NASIL, 'Seçin'), zorunlu: true, deger: on.nasil },
    { ad: 'kime', etiket: 'Kime', tip: 'secim', secenek: secenek(E.KIME, 'Seçin'), zorunlu: true, deger: on.kime },
    { ad: 'ne_icin', etiket: 'Ne için', tip: 'secim', secenek: secenek(E.NE_ICIN, 'Seçin'), zorunlu: true, deger: on.ne_icin },
    { ad: 'hesap_id', etiket: 'Hangi kart (kart borcuna ise)', tip: 'secim', secenek: [['', '—'], ...kartlar().map(h => [h.id, hesapAdi(h)])], deger: on.hesap_id },
    { ad: 'taraf', etiket: 'Satıcı / gönderen / alıcı adı', oneri: taraflar, deger: on.taraf },
    { ad: 'santiye', etiket: 'Şantiye / iş', oneri: santiyeler, deger: on.santiye },
    { ad: 'aciklama', etiket: 'Açıklama', deger: on.aciklama },
    { ad: 'referans_no', etiket: 'Banka referans / dekont no (varsa)', deger: on.referans_no },
    { ad: 'kayit_no', etiket: 'Kayıt no (yalnız sizin verdiğiniz; boş bırakabilirsiniz)', deger: on.kayit_no },
  ], 'Hareketi kaydet', async o => {
    const h = { ...o, yontem: on.yontem || 'elle', belge_id: on.belge_id || null };
    if (h.kime !== 'kart') h.hesap_id = null;
    const hatalar = E.hareketDogrula(h);
    if (hatalar.length) throw new Error(hatalar.join('\n'));
    const supheler = E.mukerrerKontrol(h, veri.para_hareketleri);
    if (supheler.some(s => s.sert)) throw new Error(supheler.filter(s => s.sert).map(s => s.neden).join('\n'));
    if (supheler.length && !confirm('Mükerrer olabilir:\n- ' + supheler.map(s => s.neden).join('\n- ') + '\n\nYine de kaydedilsin mi?')) return;
    const dosya = dosyaGir.files[0];
    if (!dosya && on.dosya) h.belge_id = (await A.belgeKaydet(ctx(), on.dosya, { tarih: h.tarih })).belge.id;
    if (dosya) h.belge_id = (await A.belgeKaydet(ctx(), { ad: dosya.name, mime: dosya.type, buffer: await dosya.arrayBuffer() }, { tarih: h.tarih })).belge.id;
    const [y] = await S.ekle('para_hareketleri', h);
    if (gelen) await S.guncelle('gelen_kutusu', gelen.id, { durum: 'islendi', neden: null, hareket_id: y.id });
    if (on.mesaj) { await S.sohbetIslem(on.mesaj.id, 'islendi'); on.mesaj.islem = 'islendi'; }
    await yukle(); git(gelen ? 'aktarim' : on.mesaj ? 'sohbetler' : 'hareketler');
  });
  const guncelle = () => {
    try {
      const g = f.gir;
      onizle.textContent = g.kim.value && g.nasil.value && g.kime.value && g.ne_icin.value
        ? cariYazi(E.hareketEtkisi({ tutar: X.sayiOku(g.tutar.value) || 0, kim: g.kim.value, nasil: g.nasil.value, kime: g.kime.value, ne_icin: g.ne_icin.value })) : '';
    } catch { onizle.textContent = ''; }
  };
  for (const k of ['tutar', 'kim', 'nasil', 'kime', 'ne_icin']) f.gir[k].addEventListener('input', guncelle);
  guncelle();
  const mevcut = on.belge_id && veri.belgeler.find(b => b.id === on.belge_id);
  return kutu(f, el('div', { class: 'satir' }, el('label', {}, mevcut || on.dosya ? `Dekont (${mevcut ? 'kayıtlı' : 'mesajdaki dosya eklenecek'}: ${(mevcut || on.dosya).ad}; değiştirmek için seçin)` : 'Dekont dosyası (PDF, JPG, PNG; isteğe bağlı)', dosyaGir), mevcut ? belgeBtn(mevcut.id) : null),
    el('p', {}, el('b', {}, 'Cariye etkisi: '), onizle));
}

function hareketler() {
  if (veri.v2Yok) return [el('h1', {}, 'Para hareketleri'), guncellemeUyarisi()];
  const c = E.cariOzeti(veri), ad = h => (h.kime === 'kart' ? hesapAdi(veri.hesaplar.find(x => x.id === h.hesap_id) || { banka: '?', ad: '' }) : E.KIME[h.kime]);
  const buDonem = t => butunYillar || kayitYili({ tarih: t }) === yil;   // bakiye bütün yıllardan, listeler seçili yıldan
  const l = veri.para_hareketleri.filter(h => buDonem(h.tarih)).sort((a, b) => b.tarih.localeCompare(a.tarih) || String(b.olusturma).localeCompare(String(a.olusturma)));
  const yillar = new Map();
  for (const h of l) { const y = h.tarih.slice(0, 4); if (!yillar.has(y)) yillar.set(y, []); yillar.get(y).push(h); }
  const olcu = (b, v, not) => kutu(el('div', { class: 'soluk' }, b), el('div', { class: 'sayi' }, tl(v) + ' ₺'), not ? el('div', { class: 'soluk' }, not) : null);
  const ayrim = E.aylikAyrim(veri.islemler).filter(a => buDonem(a.ay)), kalemler = c.kalemler.filter(k => buDonem(k.tarih));
  return [el('h1', {}, 'Para hareketleri ve cari'),
    el('div', { class: 'izgara' },
      olcu(c.bakiye >= 0 ? 'Cari: Germba\'nın size borcu' : 'Cari: Germba tarafı fazla ödedi (sizin borcunuz)', Math.abs(c.bakiye), 'Germba alımlarını siz ödediyseniz artar; Germba veya sahibi size ya da kartınıza para verdiyse azalır.'),
      olcu('Ekstrede Germba harcaması', c.germba), olcu('Ekstrede kişisel harcama', c.kisisel),
      olcu('Henüz ayrılmamış harcama', c.atanmamis, c.atanmamisAdet ? `${c.atanmamisAdet} satır; kartın dönem sayfasından ayırın` : null)),
    el('h2', {}, 'Yeni para hareketi'), hareketFormu(),
    el('h2', {}, 'Hareketler'),
    ...(l.length ? [...yillar].map(([y, liste], n) => el('details', { open: n === 0 }, el('summary', {}, `${y} (${liste.length})`),
      tablo(['Tarih', 'Tutar', 'Kim', 'Nasıl', 'Kime', 'Ne için', 'Taraf / açıklama', 'Cari', 'Dekont', 'Doğrulandı', ''], liste.map(h => {
        const e = E.hareketEtkisi(h);
        return [tr(h.tarih) + (h.saat ? ' ' + h.saat : ''), tl(h.tutar), E.KIM[h.kim], E.NASIL[h.nasil], ad(h), E.NE_ICIN[h.ne_icin], [h.taraf, h.aciklama].filter(Boolean).join(' · ') || '—',
          e.cari ? (e.cari > 0 ? '+' : '−') + tl(Math.abs(e.cari)) : '—', belgeBtn(h.belge_id),
          el('input', { type: 'checkbox', checked: !!h.dogrulandi, title: 'Banka hareketinde veya ekstrede gördünüz mü?', onchange: ev => calistir(async () => { await S.guncelle('para_hareketleri', h.id, { dogrulandi: ev.target.checked }); h.dogrulandi = ev.target.checked; }) }),
          silBtn('para_hareketleri', h.id)];
      }), { sayisal: [1, 7] }))) : [kutu(el('span', { class: 'soluk' }, butunYillar || !veri.para_hareketleri.length ? 'Henüz para hareketi yok.' : `${yil} yılında para hareketi yok.`))]),
    el('h2', {}, 'Cari kalemleri'),
    el('details', {}, el('summary', {}, `${kalemler.length} kalem`), tablo(['Tarih', 'Kalem', 'Tutar', 'Bakiye'], [...kalemler].reverse().map(k => [tr(k.tarih), k.aciklama, tl(k.tutar), tl(k.bakiye)]), { sayisal: [2, 3], bos: 'Cariyi etkileyen kalem yok.' })),
    el('h2', {}, 'Aylık Germba / kişisel ayrımı (ekstre harcamaları)'),
    tablo(['Ay', 'Germba', 'Kişisel', 'Ayrılmamış'], [...ayrim].reverse().map(a => [a.ay, tl(a.germba), tl(a.kisisel), tl(a.atanmamis)]), { sayisal: [1, 2, 3], bos: 'Ekstre harcaması yok.' })];
}

/* --- Aktarım: gelen kutusu + yöntemler --- */
let kutuFiltre = '';
const DURUM_SINIF = { onay_bekliyor: 's_', islendi: 'y', islenemedi: 'k', mukerrer: 's_', ilgisiz: '' };

function mesajSecimi(kap, mesajlar, dugme, uygula, ust = []) {
  if (!mesajlar.length) { doldur(kap, uyari('s_', 'İçinde okunabilir mesaj bulunamadı.')); return; }
  const gosterilen = mesajlar.length > 300 ? mesajlar.filter(m => m.secili).slice(0, 300) : mesajlar;   // büyük sohbette ekranı donduran yüzlerce satır gösterilmez
  const secim = gosterilen.map(m => el('input', { type: 'checkbox', checked: m.secili, onchange: e => (m.secili = e.target.checked) }));
  const secili = mesajlar.filter(m => m.secili).length;
  doldur(kap, ...ust,
    uyari('', `${mesajlar.length} mesaj bulundu; tutarı veya eki olan ${secili} mesaj onay için işaretlendi.` + (mesajlar.length > 300 ? ` Büyük dosya: yalnız işaretli ilk ${gosterilen.length} satır gösteriliyor, işaretlilerin hepsi alınır.` : '')),
    tablo(['Seç', 'Zaman', 'Gönderen', 'Mesaj', 'Tutar', 'Ek'], gosterilen.map((m, i) => [secim[i], [m.tarih && tr(m.tarih), m.saat].filter(Boolean).join(' ') || '—', m.gonderen || '—', String(m.metin).slice(0, 160), m.tutarlar?.length ? m.tutarlar.map(tl).join(' / ') : '—', (m.ekler || []).join(', ') || '—'])),
    btn(dugme, async () => { aktarimMesaji = uyari('y', await uygula(mesajlar)); await yenile(); okumaCalistir(); }, 'ana'));
}

async function sohbetOku(d) {
  const buf = await d.arrayBuffer();
  let metin, ekDeposu = async () => new Map();
  if (/\.zip$/i.test(d.name)) {
    const l = await Z.zipOku(buf, ad => /\.txt$/i.test(ad));
    if (!l.length) throw new Error('ZIP içinde sohbet metni (.txt) bulunamadı.');
    metin = new TextDecoder('utf-8').decode(l.sort((a, b) => b.veri.length - a.veri.length)[0].veri);
    ekDeposu = async adlar => {
      const kume = new Map(adlar.map(a => [a.toLowerCase(), a]));
      const bulunan = await Z.zipOku(buf, ad => kume.has(ad.split('/').pop().toLowerCase()));
      return new Map(bulunan.map(x => { const o = kume.get(x.ad.split('/').pop().toLowerCase()); return [o, { ad: o, mime: '', buffer: x.veri.buffer }]; }));
    };
  } else metin = await d.text();
  return { mesajlar: A.sohbetOnizle(metin.replace(/^﻿/, '')), ekDeposu };
}

function excelOnizleme(kap, o, dekontGir) {
  const n = o.hazir.length;
  doldur(kap,
    o.hatalar.length ? uyari('k', el('b', {}, `${o.hatalar.length} hata var; düzeltilmeden hiçbir şey yüklenmez:`), el('ul', {}, o.hatalar.slice(0, 20).map(x => el('li', {}, x))), o.hatalar.length > 20 ? el('p', {}, `… toplam ${o.hatalar.length} hata`) : null)
      : uyari('y', `${n} yeni hareket yüklenmeye hazır; ${o.atlanan.length} satır sistemde zaten var (atlanacak); ${o.supheli.length} satır mükerrer şüphesiyle gelen kutusunda bekleyecek.`),
    o.uyarilar.length ? uyari('s_', el('ul', {}, o.uyarilar.slice(0, 20).map(x => el('li', {}, x)))) : null,
    n ? tablo(['Satır', 'Tarih', 'Tutar', 'Kim', 'Kime', 'Ne için', 'Dekont'], o.hazir.slice(0, 50).map(s => [s.satir, tr(s.hareket.tarih), tl(s.hareket.tutar), E.KIM[s.hareket.kim], E.KIME[s.hareket.kime], E.NE_ICIN[s.hareket.ne_icin], s.ekAd || '—']), { sayisal: [2] }) : null,
    n > 50 ? el('p', { class: 'soluk' }, `İlk 50 satır gösteriliyor (toplam ${n}).`) : null,
    o.supheli.length ? uyari('s_', el('b', {}, 'Mükerrer şüphesi:'), el('ul', {}, o.supheli.map(s => el('li', {}, `Satır ${s.satir}: ${s.neden}`)))) : null,
    !o.hatalar.length && (n || o.supheli.length) ? btn(`${n} hareketi içe aktar`, async () => {
      const r = await A.excelAktar(ctx(), o, await dosyaListesi(dekontGir));
      aktarimMesaji = el('div', {}, uyari('y', `${r.eklenen} hareket eklendi, ${r.supheli} satır gelen kutusunda bekliyor, ${r.atlanan} satır zaten vardı.`), r.uyarilar.length ? uyari('s_', el('ul', {}, r.uyarilar.map(x => el('li', {}, x)))) : null);
      await yenile();
    }, 'ana') : null);
}


/* --- Dekont okuma ve toplu onay: okuma bu tarayıcıda yapılır; yalnız çıkan öneri (tutar, tarih, ad…) taslak olarak saklanır --- */
let okuma = { calisiyor: false, yapilan: 0, toplam: 0 };
let okunanMetin = null;   // son okunan ham metin yalnız bellekte durur ("Metni göster" için); veritabanına yazılmaz
const adlariAl = () => veri.ayarlar.find(a => a.anahtar === 'adlar')?.deger || {};
const okunacaklar = () => veri.gelen_kutusu.filter(k => k.tur === 'dosya' && k.belge_id && (
  (k.durum === 'onay_bekliyor' && !k.taslak?.oneri && !k.taslak?.ekstre && !k.taslak?.durum_listesi && !k.taslak?.okuma_hata) ||
  (k.durum === 'mukerrer' && k.taslak?.tekrar === true)
));

async function belgeOku(k) {
  const b = veri.belgeler.find(x => x.id === k.belge_id);
  if (!b) throw new Error('Belge bulunamadı.');
  const r = await O.dosyadanMetin(await belgeIcerigi(b), b.ad);
  return { ...r, ad: b.ad };
}
const ekstreBaglam = hesapId => ({
  hesapId: hesapId || null,
  hesaplar: veri.hesaplar,
  ekstreler: veri.ekstreler,
  islemler: veri.islemler,
  odemeler: veri.odemeler,
  para_hareketleri: veri.para_hareketleri,
  oranlar: rapor.oranlar,
  limit_gecmisi: veri.limit_gecmisi
});

/* Ekstrede okunamayan veya sistemde yeri olmayan bilgi geliştirme isteklerine (Asistan sayfası) yazılır; değer ve kimlik bilgisi yazılmaz, aynı açık kayıt tekrarlanmaz */
async function ekstreLogla(loglar) {
  if (veri.v7Yok || !loglar?.length) return;
  const yeni = EF.yeniLoglar(loglar, veri.gelistirme_istekleri || []);
  if (!yeni.length) return;
  try {
    if (!veri.gelistirme_istekleri) veri.gelistirme_istekleri = [];
    for (const log of yeni) {
      const satirlar = await S.ekle('gelistirme_istekleri', { ...log, kaynak: 'asistan', durum: 'acik' });
      veri.gelistirme_istekleri.push(...satirlar);
    }
  } catch (e) { console.error('Ekstre logu yazılamadı:', e); }
}

/* Kayıtlı ekstreyle aynıysa ve eksiksiz okunduysa onaya düşmeden kapanır; ikinci dosya saklanmaz. Döner: ekranda gösterilecek metin veya false */
async function ekstreTekrarKapat(k) {
  const a = k.taslak?.ekstre;
  if (!a?.tutuyor || a.eksik?.length || a.taninmayan?.length) return false;
  const o = K.ekstreOneri(a, ekstreBaglam(null));
  const sonuc = EF.tekrarSonucu(o);
  if (!sonuc?.tamam) return false;
  const silBelgeId = k.belge_id;
  const eskiBelge = silBelgeId && k.yontem === 'bilgisayar'
    ? veri.belgeler.find(b => b.id !== silBelgeId && b.belge_turu === 'ekstre' && b.hesap_id === o.mevcutEkstre.hesap_id && b.donem === o.mevcutEkstre.donem)
    : null;
  const baskaKullanan = silBelgeId && (
    veri.gelen_kutusu.some(x => x.id !== k.id && x.belge_id === silBelgeId) ||
    (veri.para_hareketleri || []).some(x => x.belge_id === silBelgeId)
  );
  const belgeSil = Boolean(eskiBelge && !baskaKullanan);
  const alan = { durum: 'islendi', neden: sonuc.metin, taslak: null, ...(belgeSil ? { belge_id: eskiBelge.id } : {}) };
  await S.guncelle('gelen_kutusu', k.id, alan);
  Object.assign(k, alan);
  const b = !belgeSil && veri.belgeler.find(x => x.id === silBelgeId);   // orijinal PDF kart ekstresinde görünsün
  if (b && (b.belge_turu !== 'ekstre' || b.donem !== o.mevcutEkstre.donem || b.hesap_id !== o.hesap.id)) { const al = { belge_turu: 'ekstre', donem: o.mevcutEkstre.donem, hesap_id: o.hesap.id }; await S.guncelle('belgeler', b.id, al); Object.assign(b, al); }
  if (belgeSil) {
    if (bellekDosya.has(silBelgeId)) bellegeAl(eskiBelge.id, bellekDosya.get(silBelgeId));
    await S.sil('belgeler', silBelgeId);
    const i = veri.belgeler.findIndex(b => b.id === silBelgeId);
    if (i >= 0) veri.belgeler.splice(i, 1);
  }
  return `${hesapAdi(o.hesap)}: ${sonuc.metin}. Dönem borcu ${para2(a.donem_borcu)} TL, ${a.satirlar.length} satır okundu; hepsi yerinde.`;
}

/* Başlıkları farklı bir ekstrede bile dönem ve borç bulunduysa ekstre olarak onaya sunulur */
const ekstreDolu = metin => { const a = K.ekstreAyikla(metin); return Boolean(a.donem && a.donem_borcu != null); };
async function okumaCalistir(liste = okunacaklar()) {
  if (okuma.calisiyor || !liste.length) return;
  okuma = { calisiyor: true, yapilan: 0, toplam: liste.length }; ciz();
  const kapanan = [], okunamayan = [], ayrilan = [];
  try {
    for (const k of liste) {
      const tekrar = k.durum === 'mukerrer' && k.taslak?.tekrar === true;
      const { tekrar: _tekrar, okuma_hata: _eskiHata, ...bazTaslak } = k.taslak || {};
      let taslak, metinBos = false;
      try {
        const r = await belgeOku(k);
        okunanMetin = { id: k.id, ad: r.ad, metin: r.metin };
        metinBos = !(r.metin || '').trim();
        const { sinif } = BS.belgeSinifla({ metin: r.metin, ad: k.dosya_adi || '', konu: (k.neden || '').replace(/^E-posta: /, ''), beklenen: bazTaslak.beklenen || '' });
        if (!tekrar) bazTaslak.sinif = sinif;
        if (durumListesiMi(r.metin)) {
          taslak = tekrar ? { ...bazTaslak } : { ...bazTaslak, durum_listesi: true, okuma: { kaynak: r.kaynak } };
        } else if (K.ekstreMi(r.metin) || (sinif === 'ekstre' && !tekrar && ekstreDolu(r.metin))) {
          const ekstre = { ...K.ekstreAyikla(r.metin), yersiz: EF.taninmayanAlanlar(r.metin) };
          taslak = { ...bazTaslak, ekstre, okuma: { kaynak: r.kaynak } };   // ham metin, ad ve adres saklanmaz; yalnız ayıklanan alanlar
        } else if (tekrar) {
          taslak = { ...bazTaslak };
        } else {
          const s = D.oneriUret(D.dekontAyikla(r.metin, r.kaynak), { adlar: adlariAl(), hesaplar: veri.hesaplar, hareketler: veri.para_hareketleri });
          taslak = { ...bazTaslak, oneri: s.oneri, eksik: s.eksik, uyarilar: s.uyarilar, hazir: s.hazir, okuma: { kaynak: r.kaynak } };
        }
      } catch (e) { taslak = { ...bazTaslak, okuma_hata: e.message }; }
      const alan = { taslak };
      if (tekrar && taslak.ekstre) {
        alan.durum = 'onay_bekliyor';
        alan.neden = 'Aynı dosya zaten yüklü; yeniden okundu';
      }
      if (!tekrar || taslak.ekstre) {
        if (taslak.oneri?.tutar && !k.tutar_ipucu) alan.tutar_ipucu = taslak.oneri.tutar;
        if (taslak.oneri?.tarih && !k.tarih_ipucu) alan.tarih_ipucu = taslak.oneri.tarih;
        if (taslak.ekstre?.donem_borcu != null && !k.tutar_ipucu) alan.tutar_ipucu = taslak.ekstre.donem_borcu;
        if (taslak.ekstre?.kesim_tarihi && !k.tarih_ipucu) alan.tarih_ipucu = taslak.ekstre.kesim_tarihi;
      }
      if (taslak.okuma_hata && tekrar) okunamayan.push(`${k.dosya_adi || 'Dosya'}: yeniden okunamadı. ${taslak.okuma_hata}`);
      if (taslak.okuma_hata && !tekrar) alan.neden = 'Okunamadı: ' + taslak.okuma_hata + ' (elle işleyebilirsiniz)';
      await S.guncelle('gelen_kutusu', k.id, alan); Object.assign(k, alan);
      if (taslak.ekstre) {
        try { const m = await ekstreTekrarKapat(k); if (m) kapanan.push(m); } catch (e) { console.error('Ekstre kapatılamadı:', e); }   // satır onayda kalır
        await ekstreLogla(EF.ekstreLoglari(taslak.ekstre));
      } else if ((taslak.beklenen === 'ekstre' || taslak.sinif === 'ekstre') && !taslak.durum_listesi) {
        const hataMesaj = taslak.okuma_hata
          ? EF.maskele(k.dosya_adi ? String(taslak.okuma_hata).replaceAll(k.dosya_adi, '[dosya]') : String(taslak.okuma_hata))
          : '';
        const neden = taslak.okuma_hata
          ? 'Okuma hatası: ' + hataMesaj
          : metinBos
            ? 'Dosyadan metin çıkarılamadı' + (taslak.okuma?.kaynak ? ` (${taslak.okuma.kaynak})` : '')
            : 'Ekstre veya durum listesi olarak tanınmadı' + (taslak.okuma?.kaynak ? ` (${taslak.okuma.kaynak})` : '');
        await ekstreLogla([{ baslik: 'Ekstre olarak yüklenen dosya tanınmadı', aciklama: neden, oncelik: 'yuksek' }]);
      }
      const yeniSinif = BS.kutuSinifi(k), bb = veri.belgeler.find(x => x.id === k.belge_id);
      if (k.durum === 'onay_bekliyor') {
        ayrilan.push(`${k.dosya_adi || 'Dosya'}: ${taslak.okuma_hata ? 'okunamadı' : BS.SINIFLAR[yeniSinif]}`);
        if (bb && !bb.donem && bb.belge_turu !== BS.BELGE_TURU[yeniSinif]) { try { await S.guncelle('belgeler', bb.id, { belge_turu: BS.BELGE_TURU[yeniSinif] }); bb.belge_turu = BS.BELGE_TURU[yeniSinif]; } catch (e) { console.error('Belge türü yazılamadı:', e); } }
      }
      okuma.yapilan++;   // sayfa her dosyada yeniden çizilmez: yarım düzeltmeler kaybolmasın
      const yazi = document.getElementById('okuma-durumu'); if (yazi) yazi.textContent = `Okunuyor: ${okuma.yapilan}/${okuma.toplam}`;
    }
  } finally { okuma.calisiyor = false; await O.ocrKapat().catch(() => {}); if (kapanan.length || okunamayan.length || ayrilan.length) aktarimMesaji = el('div', {}, aktarimMesaji, uyari(okunamayan.length ? 's_' : 'y', el('b', {}, 'Okuma bitti'), el('ul', {}, [...kapanan, ...okunamayan, ...ayrilan].map(m => el('li', {}, m))))); ciz(); }
}

/* --- Ekstre (hesap özeti) PDF'i: yüklenince tanınır, kart ve dönem eşleştirilir; kayıtlar onayınızla yazılır --- */
const ekstreSecim = {};   // gelen kutusu satırı → { hesapId, guncelle } (yalnız ekranda)
const para2 = v => v == null ? '—' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const trTarih = t => t ? t.split('-').reverse().join('.') : '—';
function ekstreOnay() {
  const liste = veri.gelen_kutusu.filter(k => k.durum === 'onay_bekliyor' && k.taslak?.ekstre).sort((a, b) => String(a.taslak.ekstre.donem).localeCompare(String(b.taslak.ekstre.donem)));   // eski dönem önce: sonraki ona bağlanır
  if (!liste.length) return [];
  const kartlar_ = () => [['', '— kart seçin —'], ...kartlar().map(h => [h.id, hesapAdi(h)]), ['yeni', '+ Yeni kart oluştur']];
  const farkBicim = (v, tip) => tip === 'para' ? (v == null ? '—' : para2(v) + ' TL') : tip === 'tarih' ? trTarih(v) : (v ?? '—');
  return [el('h2', {}, 'Okunan ekstreler: onay'),
    uyari('', 'Yüklediğiniz PDF ekstre olarak tanındı. Aşağıdakiler kayıt önerisidir; işaretlediğiniz satırlar ve ekstre bilgileri onayınızla kaydedilir. Ekstredeki ad, adres ve tam kart numarası saklanmaz.'),
    ...liste.map(k => {
      const a = k.taslak.ekstre, sec = ekstreSecim[k.id] || (ekstreSecim[k.id] = { hesapId: '' });
      const o = K.ekstreOneri(a, ekstreBaglam(sec.hesapId));
      if (!sec.hesapId && o.hesap) sec.hesapId = o.hesap.id;   // tek aday varsa kendiliğinden seçilir
      const tekrar = EF.tekrarSonucu(o);
      if (tekrar && sec.guncelle === undefined) sec.guncelle = tekrar.farklar.length > 0;
      const kartSec = el('select', { onchange: e => { sec.hesapId = e.target.value; sec.guncelle = undefined; ciz(); } }, kartlar_().map(([v, t]) => el('option', { value: v, selected: v === (sec.hesapId || '') }, t)));
      const guncelle = o.mevcutEkstre ? el('input', { type: 'checkbox', checked: !!sec.guncelle, onchange: e => { sec.guncelle = e.target.checked; } }) : null;
      const limitKutu = o.limitFarki ? el('input', { type: 'checkbox' }) : null;
      const sahipSel = v => el('select', {}, SAHIP_SECENEK.map(([x, t]) => el('option', { value: x, selected: (v || '') === x }, t)));
      const santiyeVar = !veri.v4Yok && !veri.v5Yok && veri.santiyeler.length;
      const satirIs = o.islemler.map((x, n) => {
        const r = { x, sec: el('input', { type: 'checkbox', checked: !x.mukerrer && !(o.mevcutEkstre && x.benzer) }), sahip: sahipSel(x.sahip) };
        if (santiyeVar) {
          r.sa = el('select', { onchange: () => { if (r.sa.value) r.sahip.value = 'germba'; } }, [['', '—'], ...veri.santiyeler.map(s => [s.id, s.ad])].map(([v, y]) => el('option', { value: v }, y)));
          const id = `dl-ek-${k.id}-${n}`;
          r.ca = el('input', { type: 'text', size: 12, value: x.alici, list: id, placeholder: 'Cari' });
          r.tu = el('select', {}, Object.entries(C.KART_TURLERI).map(([v, y]) => el('option', { value: v, selected: v === 'pesin' }, y)));
          r.bag = el('div', { class: 'satir' }, r.sa, r.ca, el('datalist', { id }, veri.cariler.map(c => el('option', { value: c.ad }))), r.tu);
        }
        return r;
      });
      const satirIade = o.iadeler.map(x => ({ x, sec: el('input', { type: 'checkbox', checked: !x.mukerrer }) }));
      const satirOd = o.odemeler.map(x => ({ x, sec: el('input', { type: 'checkbox', checked: !x.mukerrer }) }));
      const kaydet = async () => {
        let hesap = o.hesap;
        if (sec.hesapId === 'yeni') {
          if (!o.yeniKart) throw new Error('Kartın son 4 hanesi okunamadı; kartı elle oluşturup seçin.');
          const y = o.yeniKart;
          [hesap] = await S.ekle('hesaplar', { banka: y.banka, banka_turu: 'ozel', tur: 'kart', segment: 'bireysel', ad: 'Kredi kartı', son4: y.son4, limit_tutari: y.limit, grup_id: veri.v2Yok ? undefined : E.grupBul(y.banka, veri.limit_gruplari), kesim_gunu: y.kesim_gunu, son_odeme_farki: y.son_odeme_farki, baslangic_donem: a.donem, aktif: true, ayarlar: {} });
        }
        if (!hesap) throw new Error('Önce kartı seçin.');
        const hid = hesap.id, yaz = []; let yeniEkstreId = null;
        const e = o.ekstre;
        if (!o.mevcutEkstre || sec.guncelle) {
          if (o.mevcutEkstre) {
            const kayit = {};
            for (const alanAd of ['kesim_tarihi', 'son_odeme_tarihi', 'donem_borcu', 'asgari_tutar', 'nakit_tutar', 'faizsiz_tutar', 'gercek_faiz', 'gercek_kkdf', 'gercek_bsmv', 'gercek_ucret']) {
              if (e[alanAd] != null && e[alanAd] !== '') kayit[alanAd] = e[alanAd];
            }
            const yeniEk = Object.fromEntries(Object.entries(e.ek || {}).filter(([, v]) => v != null));
            if (Object.keys(yeniEk).length) kayit.ek = { ...(o.mevcutEkstre.ek || {}), ...yeniEk };
            if (Object.keys(kayit).length) { await S.guncelle('ekstreler', o.mevcutEkstre.id, kayit); yaz.push('ekstre'); }
          } else {
            if (!e.kesim_tarihi || !e.son_odeme_tarihi || e.donem_borcu == null) throw new Error('Kesim tarihi, son ödeme tarihi ve dönem borcu okunamadı; ekstreyi dönem sayfasından elle girin.');
            const kayit = { hesap_id: hid, donem: e.donem, kesim_tarihi: e.kesim_tarihi, son_odeme_tarihi: e.son_odeme_tarihi, donem_borcu: e.donem_borcu,
              asgari_tutar: e.asgari_tutar ?? E.asgariOneri(hesap, e.donem_borcu, e.kesim_tarihi, E.etkinLimit(hesap, veri.limit_gecmisi || [], e.kesim_tarihi)),
              nakit_tutar: e.nakit_tutar || 0, faizsiz_tutar: e.faizsiz_tutar || 0, gercek_faiz: e.gercek_faiz, gercek_kkdf: e.gercek_kkdf, gercek_bsmv: e.gercek_bsmv, gercek_ucret: e.gercek_ucret, ek: { ...(e.ek || {}) } };   // e.ek.banka: bankanın bastığı özet
            yeniEkstreId = (await S.ekle('ekstreler', kayit))[0].id;
            yaz.push('ekstre');
          }
        }
        const bag = async c => { if (!c.sa?.value) return {}; if (!c.ca.value.trim()) throw new Error(`${c.x.alici}: cari adı yazın.`); const cr = await cariBul(c.ca.value); return { santiye_id: c.sa.value, cari_id: cr.id, cari_tur: c.tu.value }; };
        const baglar = []; for (const c of satirIs) baglar.push(c.sec.checked ? await bag(c) : {});
        const islem = [...satirIs.map((c, n) => [c, baglar[n]]).filter(([c]) => c.sec.checked).map(([c, b]) => ({ hesap_id: hid, tarih: c.x.tarih, alici: c.x.alici, tutar: c.x.tutar, aciklama: c.x.aciklama, ...(c.sahip.value ? { sahip: c.sahip.value } : {}), ...b })),
          ...satirIade.filter(c => c.sec.checked).map(c => ({ hesap_id: hid, tarih: c.x.tarih, alici: c.x.alici, tutar: c.x.tutar, aciklama: c.x.aciklama }))];
        const islemIds = islem.length ? (await S.ekle('islemler', islem)).map(x => x.id) : [];
        const od = satirOd.filter(c => c.sec.checked).map(c => ({ hesap_id: hid, tarih: c.x.tarih, tutar: c.x.tutar, kaynak: 'Ekstre', aciklama: c.x.aciklama }));
        const odemeIds = od.length ? (await S.ekle('odemeler', od)).map(x => x.id) : [];
        if (limitKutu?.checked) {
          const lf = o.limitFarki;
          if (!lf.grup_id) await S.guncelle('hesaplar', hid, { limit_tutari: lf.ekstrede });
          else if (lf.tarih && !(veri.limit_gecmisi || []).some(x => x.grup_id === lf.grup_id && x.baslangic === lf.tarih)) await S.ekle('limit_gecmisi', { grup_id: lf.grup_id, baslangic: lf.tarih, limit_tutari: lf.ekstrede });
        }
        const b = veri.belgeler.find(x => x.id === k.belge_id);
        if (b) { const al = { belge_turu: 'ekstre', donem: e.donem, hesap_id: hid }; await S.guncelle('belgeler', b.id, al); Object.assign(b, al); }
        await S.guncelle('gelen_kutusu', k.id, { durum: 'islendi', taslak: { ekstre_kayit: { donem: e.donem, ekstre: yeniEkstreId, islemler: islemIds, odemeler: odemeIds } }, neden: `Ekstre kaydedildi (${e.donem})` });
        delete ekstreSecim[k.id];
        aktarimMesaji = uyari('y', `${hesapAdi(hesap)} · ${e.donem}: ${yaz.length ? 'ekstre, ' : ''}${islem.length} işlem, ${od.length} ödeme kaydedildi.`);
        await yenile();
      };
      const ozetSatir = [['Banka / kart', `${a.banka || '—'} •${a.kart_son4 || '—'}`], ['Dönem', a.donem || '—'], ['Kesim / son ödeme', `${trTarih(a.kesim_tarihi)} / ${trTarih(a.son_odeme_tarihi)}`],
        ['Dönem borcu', para2(a.donem_borcu) + ' TL'], ['Asgari tutar', para2(a.asgari_tutar) + ' TL' + (a.asgari_oran ? ` (%${a.asgari_oran})` : '')], ['Önceki dönem borcu', para2(a.onceki_borc) + ' TL'],
        ['Faiz / ücret (borçta)', para2(o.ekstre.faizsiz_tutar) + ' TL'], ['Kart limiti', para2(a.limit) + ' TL']];
      const tum = [...satirIs.map(c => ['Alışveriş', c.x.tarih, c.x.alici + (c.x.aciklama ? ' · ' + c.x.aciklama : ''), c.x.tutar, c.sec, c.bag ? el('div', {}, c.sahip, c.bag) : c.sahip, c.x.mukerrer ? 'Bu kayıt zaten var' : c.x.uyari || '']),
        ...satirOd.map(c => ['Ödeme', c.x.tarih, c.x.aciklama, c.x.tutar, c.sec, null, c.x.mukerrer ? 'Bu ödeme zaten kayıtlı' : '']),
        ...satirIade.map(c => ['İade / iptal', c.x.tarih, c.x.alici, c.x.tutar, c.sec, null, c.x.mukerrer ? 'Bu kayıt zaten var' : 'Eksi işlem olarak yazılır; faiz hesabında borcu düşürür'])];
      return kutu(
        el('div', { class: 'satir' }, el('b', {}, k.dosya_adi || 'Ekstre'), ' ', belgeBtn(k.belge_id)),
        tablo(['Alan', 'Değer'], ozetSatir.map(([x, y]) => [x, y])),
        el('label', {}, 'Kart: ', kartSec),
        tekrar ? uyari('s_', `${tekrar.metin}. `, el('label', {}, guncelle, ' Mevcut ekstreyi bu bilgilerle güncelle')) : null,
        tekrar?.farklar.length ? tablo(['Alan', 'Kayıtlı', 'Bu ekstre'], tekrar.farklar.map(f => [f.ad, farkBicim(f.eski, f.tip), farkBicim(f.yeni, f.tip)])) : null,
        o.limitFarki ? uyari('s_', o.limitFarki.grup_id ? `Ortak limit farklı: grupta ${para2(o.limitFarki.kayitli)}, ekstrede ${para2(o.limitFarki.ekstrede)} TL. ` : `Kart limiti farklı: kayıtlı ${para2(o.limitFarki.kayitli)}, ekstrede ${para2(o.limitFarki.ekstrede)} TL. `,
          el('label', {}, limitKutu, o.limitFarki.grup_id ? ` Grubun limitine ${tr(o.limitFarki.tarih)} tarihli satır ekle` : ' Limiti güncelle')) : null,
        ...o.uyarilar.map(u => uyari('s_', u)),
        (a.eksik || []).length ? uyari('s_', 'Okunamayan alanlar: ' + a.eksik.join(', ') + '. Bu ekstreyi dönem sayfasından elle girmeniz gerekebilir.') : null,
        tum.length ? tablo(['Tür', 'Tarih', 'Açıklama', 'Tutar', 'Kaydet', santiyeVar ? 'Sahip / şantiye ve cari' : 'Sahip', 'Not'], tum.map(([t, d, ac, tu, c, sa, n]) => [t, trTarih(d), ac, para2(tu), c, sa || '', el('span', { class: 'soluk' }, n)])) : null,
        el('div', { class: 'satir' },
          btn('Onayla ve kaydet', kaydet, 'ana'),
          btn('İlgisiz', async () => { await S.guncelle('gelen_kutusu', k.id, { durum: 'ilgisiz', metin: null, taslak: null, neden: null }); delete ekstreSecim[k.id]; await yenile(); }, 'kucuk'),
          kutuSilBtn(k)));
    })];
}

function adlarFormu() {
  const a = adlariAl();
  return el('details', {}, el('summary', {}, 'Dekont okuma: kimin adı hangisi?'), kutu(
    el('p', { class: 'soluk' }, 'Dekontta yazan adı yazın; en az iki kelime olmalı. Aynı kişi başka adla da geçiyorsa (örn. WhatsApp kayıt adı) virgülle ekleyin: "Alim Yılmaz, Alim Bey". Sistem gönderen ve alıcıyı buna göre tanır. Boş bırakırsanız "Kim ödedi" sizden istenir.'),
    form([{ ad: 'siz', etiket: 'Sizin adınız (dekontta yazdığı gibi)', deger: a.siz }, { ad: 'sahip', etiket: 'Şirket sahibinin adı', deger: a.sahip }, { ad: 'germba', etiket: 'Germba (şirket unvanı)', deger: a.germba }],
      'Kaydet', async o => { await ayarYaz('adlar', o); await yenile(); })));
}

let aktarimSekme = 'yukle';
let sinifFiltre = '';
let kutuTumuGoster = false;

function okumaDurumu() {
  const bekleyen = okunacaklar().length;
  const hatali = veri.gelen_kutusu.filter(k => k.durum === 'onay_bekliyor' && k.taslak?.okuma_hata);
  return [
    okuma.calisiyor
      ? uyari('', el('span', { id: 'okuma-durumu' }, `Okunuyor: ${okuma.yapilan}/${okuma.toplam}. İlk resimde okuma modeli yüklendiği için biraz sürebilir; dosyalar bu tarayıcıdan çıkmaz.`))
      : bekleyen
        ? uyari('s_', `${bekleyen} dosya henüz okunmadı. `, btn('Okumayı başlat', () => okumaCalistir(), 'kucuk ana'))
        : null,
    hatali.length && !okuma.calisiyor
      ? uyari('s_', `${hatali.length} dosya okunamadı (nedeni Tüm kayıtlar sekmesinde yazıyor). `, btn('Yeniden dene', async () => {
        for (const k of hatali) {
          const t = { ...k.taslak };
          delete t.okuma_hata;
          await S.guncelle('gelen_kutusu', k.id, { taslak: t, neden: null });
          k.taslak = t;
          k.neden = null;
        }
        await okumaCalistir();
      }, 'kucuk'))
      : null
  ];
}

function turSecici(k) {
  const mevcut = BS.kutuSinifi(k);
  const s = el('select', {
    'aria-label': `${k.dosya_adi || 'kayıt'} belge türü`,
    onchange: () => calistir(async () => {
      const deger = s.value;
      const taslak = { ...(k.taslak || {}), sinif_elle: deger };
      await S.guncelle('gelen_kutusu', k.id, { taslak });
      k.taslak = taslak;
      const belge_turu = BS.BELGE_TURU[deger];
      const b = k.belge_id ? (veri.belgeler || []).find(x => x.id === k.belge_id) : null;
      if (b && belge_turu && b.belge_turu !== belge_turu && !b.donem) {
        await S.guncelle('belgeler', b.id, { belge_turu });
        b.belge_turu = belge_turu;
      }
      ciz();
    })
  }, Object.entries(BS.SINIFLAR).map(([a, b]) => el('option', { value: a, selected: mevcut === a }, b)));
  return s;
}

function topluListeIcerigi(liste, aciklama) {
  const ctl = liste.map(k => ({ k, sec: el('input', { type: 'checkbox', 'aria-label': `${k.dosya_adi || 'dosya'} seç` }) }));
  const hepsi = el('input', { type: 'checkbox', onchange: e => { for (const c of ctl) c.sec.checked = e.target.checked; } });
  return [
    aciklama ? el('p', { class: 'soluk' }, aciklama) : null,
    el('label', { class: 'onay' }, hepsi, 'Hepsini seç'),
    tablo(
      ['Seç', 'Dosya', 'Geldiği zaman', 'Nereden', 'Tutar', 'Tür', ''],
      ctl.map(({ k, sec }) => [
        sec,
        el('div', {}, el('span', { class: 'ham' }, k.dosya_adi || (k.metin ? String(k.metin).slice(0, 80) : '—')), ' ', belgeBtn(k.belge_id)),
        zamanYazi(k.olusturma),
        el('div', { class: 'ham' }, k.neden || '—'),
        k.tutar_ipucu ? tl(k.tutar_ipucu) : '—',
        k.tur === 'dosya' ? turSecici(k) : 'Mesaj',
        el('div', { class: 'satir' },
          btn('Hareket olarak işle', () => git('gelen', k.id), 'kucuk ana'),
          btn('İlgisiz', async () => { await S.guncelle('gelen_kutusu', k.id, { durum: 'ilgisiz', metin: null, taslak: null, neden: null }); await yenile(); }, 'kucuk')
        )
      ])
    ),
    btn('Seçilenleri listeden çıkar', async () => {
      const s = ctl.filter(c => c.sec.checked);
      if (!s.length) throw new Error('Önce dosya işaretleyin.');
      try {
        for (const c of s) await S.guncelle('gelen_kutusu', c.k.id, { durum: 'ilgisiz', metin: null, taslak: null, neden: null });
      } finally {
        await yenile();
      }
    }, 'ana')
  ];
}

/* Tutarı okunamayan ekler: tek seferde "ilgisiz" yapılır. Dosya arşivde kalır, silinmez. */
function dekontOlmayanlar(l) {
  return el('details', { open: true },
    el('summary', {}, `Dekonta benzemeyen dosyalar (${l.length})`),
    ...topluListeIcerigi(l, 'Bu dosyalarda tutar bulunamadı; çoğu reklam, proje veya yazışma ekidir. İşaretleyip listeden çıkarın. Dosyalar silinmez, Arşiv sayfasında kalır.')
  );
}

function sinifListesi(sinif) {
  const liste = veri.gelen_kutusu
    .filter(k => k.durum === 'onay_bekliyor' && BS.kutuSinifi(k) === sinif)
    .sort((a, b) => String(b.olusturma).localeCompare(String(a.olusturma)));
  const ust = [
    el('h2', {}, BS.SINIFLAR[sinif] || sinif),
    sinif === 'fatura' ? el('div', { class: 'satir' }, btn('Faturalar sayfasına git', () => git('faturalar'), 'ana')) : null
  ];
  if (!liste.length) return [...ust, kutu(el('span', { class: 'soluk' }, 'Bu türde onay bekleyen kayıt yok.'))];
  return [
    ...ust,
    ...topluListeIcerigi(liste, 'Onay bekleyen belgeleri hareket olarak işleyebilir, türünü değiştirebilir ya da işaretleyip listeden çıkarabilirsiniz. Dosyalar silinmez, Arşiv sayfasında kalır.')
  ];
}

function ekstreOkunamayanlar(liste) {
  if (!liste.length) return [];
  return [
    el('h2', {}, 'Ekstre olarak yüklendi ama okunamadı'),
    tablo(
      ['Dosya', 'Neden', 'Tür', ''],
      liste.map(k => [
        el('div', {}, el('span', { class: 'ham' }, k.dosya_adi || '—'), ' ', belgeBtn(k.belge_id)),
        el('div', { class: 'soluk' }, k.neden || 'Ekstre alanları bulunamadı'),
        turSecici(k),
        el('div', { class: 'satir' },
          btn('Yeniden oku', async () => {
            const taslak = { ...(k.taslak || {}), beklenen: 'ekstre' };
            delete taslak.okuma_hata;
            await S.guncelle('gelen_kutusu', k.id, { taslak, neden: null });
            k.taslak = taslak;
            k.neden = null;
            await okumaCalistir([k]);
          }, 'kucuk'),
          kutuSilBtn(k)
        )
      ])
    )
  ];
}

/* Okunamayan dosyalar ve WhatsApp mesajları: önerisi olmayan ama onay bekleyen kayıtlar gözden kaçmasın */
function elleIslenecekler() {
  const l = veri.gelen_kutusu.filter(k => k.durum === 'onay_bekliyor' && BS.kutuSinifi(k) === 'dekont' && !k.taslak?.oneri).sort((a, b) => String(b.olusturma).localeCompare(String(a.olusturma)));
  return l.length ? [el('h2', {}, `Elle işlenecekler (${l.length})`), ...topluListeIcerigi(l, 'Mesajlar ve okunamayan dosyalar. "Hareket olarak işle" ile tutarı ve tarihi kendiniz girersiniz.')] : [];
}

function topluOnay() {
  const okunan = veri.gelen_kutusu.filter(k => k.durum === 'onay_bekliyor' && BS.kutuSinifi(k) === 'dekont' && k.taslak?.oneri);
  const satirlar = okunan.filter(k => k.taslak.oneri.tutar), tutarsiz = okunan.filter(k => !k.taslak.oneri.tutar);   // tutar okunamayan ekler çoğunlukla dekont değildir (reklam, proje, özgeçmiş)
  const ayikla = tutarsiz.length ? dekontOlmayanlar(tutarsiz) : null;
  if (!satirlar.length) return [ayikla, kutu(el('span', { class: 'soluk' }, 'Okunmuş, onay bekleyen dekont yok.'))];

  const sel = (nesne, v, bos = 'Seçin') => el('select', {}, secenek(nesne, bos).map(([a, b]) => el('option', { value: a, selected: (v || '') === a }, b)));
  const kartSel = v => el('select', {}, [['', '—'], ...kartlar().map(h => [h.id, hesapAdi(h)])].map(([a, b]) => el('option', { value: a, selected: (v || '') === a }, b)));
  const ctl = satirlar.map(k => {
    const on = k.taslak.oneri;
    return {
      k,
      sec: el('input', { type: 'checkbox', checked: !!k.taslak.hazir }),
      tarih: el('input', { type: 'date', value: on.tarih || '' }),
      tutar: el('input', { type: 'text', inputMode: 'decimal', size: 10, value: on.tutar != null ? String(on.tutar).replace('.', ',') : '' }),
      kim: sel(E.KIM, on.kim),
      nasil: sel(E.NASIL, on.nasil),
      kime: sel(E.KIME, on.kime),
      kart: kartSel(on.hesap_id),
      ne_icin: sel(E.NE_ICIN, on.ne_icin),
      taraf: el('input', { type: 'text', size: 16, value: on.taraf || '' })
    };
  });
  for (const c of ctl) {   // arkada okuma sürerken sayfa yeniden çizilirse düzeltmeler kaybolmasın (yalnız ekranda)
    const on = c.k.taslak.oneri, sakla = (g, alan, al = () => g.value || null) => g.addEventListener('change', () => { on[alan] = al(); });
    c.sec.addEventListener('change', () => { c.k.taslak.hazir = c.sec.checked; });
    sakla(c.tarih, 'tarih'); sakla(c.kim, 'kim'); sakla(c.nasil, 'nasil'); sakla(c.kime, 'kime'); sakla(c.kart, 'hesap_id'); sakla(c.ne_icin, 'ne_icin'); sakla(c.taraf, 'taraf');
    sakla(c.tutar, 'tutar', () => { try { return X.sayiOku(c.tutar.value) || on.tutar; } catch { return on.tutar; } });
  }
  const onayla = async () => {
    const secili = ctl.filter(c => c.sec.checked);
    if (!secili.length) throw new Error('Onaylanacak satır seçilmedi.');
    const eklenecek = [], atlanan = [];
    for (const c of secili) {
      const ad = c.k.dosya_adi || 'dosya', on = c.k.taslak.oneri;
      try {
        const h = {
          tarih: c.tarih.value || null,
          saat: on.saat || null,
          tutar: X.sayiOku(c.tutar.value),
          kim: c.kim.value || null,
          nasil: c.nasil.value || null,
          kime: c.kime.value || null,
          ne_icin: c.ne_icin.value || null,
          hesap_id: c.kime.value === 'kart' ? c.kart.value || null : null,
          taraf: c.taraf.value.trim() || null,
          aciklama: on.aciklama || null,
          referans_no: on.referans_no || null,
          belge_id: c.k.belge_id,
          yontem: c.k.yontem,
          dogrulandi: false
        };
        const hata = E.hareketDogrula(h);
        const sup = hata.length ? [] : E.mukerrerKontrol(h, [...veri.para_hareketleri, ...eklenecek.map(x => x.h)]);
        if (hata.length) atlanan.push(`${ad}: ${hata.join(' ')}`);
        else if (sup.length) atlanan.push(`${ad}: ${sup[0].neden} (mükerrer olabilir; "Düzenle" ile bilerek kaydedebilirsiniz)`);
        else eklenecek.push({ k: c.k, h });
      } catch (e) { atlanan.push(`${ad}: ${e.message}`); }
    }
    if (eklenecek.length) {
      const yeni = await S.ekle('para_hareketleri', eklenecek.map(x => x.h));
      for (let i = 0; i < eklenecek.length; i++) await S.guncelle('gelen_kutusu', eklenecek[i].k.id, { durum: 'islendi', hareket_id: yeni[i].id, neden: null });
    }
    aktarimMesaji = el('div', {},
      uyari(eklenecek.length ? 'y' : 's_', `${eklenecek.length} hareket kaydedildi.`),
      atlanan.length ? uyari('s_', el('b', {}, `${atlanan.length} satır kaydedilmedi:`), el('ul', {}, atlanan.map(x => el('li', {}, x)))) : null
    );
    await yenile();
  };
  return [
    uyari('', 'Sistem dekontlardan okuduklarını burada öneri olarak gösterir. Tutarı ve seçimleri gözle kontrol edip düzeltin; yalnız işaretlediğiniz satırlar kaydedilir. Resimden (OCR) okunanlar ve eksiği olanlar kendiliğinden işaretli gelmez.'),
    tablo(['Seç', 'Dosya', 'Tarih', 'Tutar', 'Kim', 'Nasıl', 'Kime', 'Kart', 'Ne için', 'Taraf', 'Uyarı', ''], ctl.map(c => [
      c.sec,
      el('div', {}, c.k.dosya_adi, ' ', belgeBtn(c.k.belge_id), el('div', { class: 'soluk' }, c.k.taslak.okuma?.kaynak === 'ocr' ? 'resimden okundu' : 'PDF metni')),
      c.tarih, c.tutar, c.kim, c.nasil, c.kime, c.kart, c.ne_icin, c.taraf,
      el('span', { class: 'soluk' }, [...(c.k.taslak.uyarilar || []), ...(c.k.taslak.eksik?.length ? ['Eksik: ' + c.k.taslak.eksik.join(', ')] : [])].join(' ') || '—'),
      el('div', { class: 'satir' },
        btn('Düzenle', () => git('gelen', c.k.id), 'kucuk'),
        btn('Metni göster', async () => { okunanMetin = null; const r = await belgeOku(c.k); okunanMetin = { id: c.k.id, ad: r.ad, metin: r.metin }; await O.ocrKapat().catch(() => {}); ciz(); }, 'kucuk'),
        btn('İlgisiz', async () => { await S.guncelle('gelen_kutusu', c.k.id, { durum: 'ilgisiz', metin: null, taslak: null, neden: null }); await yenile(); }, 'kucuk'),
        kutuSilBtn(c.k)
      )
    ])),
    okunanMetin && satirlar.some(k => k.id === okunanMetin.id)
      ? kutu(el('b', {}, `Okunan metin: ${okunanMetin.ad}`), el('p', { class: 'soluk' }, 'Bu metin yalnız ekranda durur, kaydedilmez. Bir alan yanlış okunduysa buradan nedenini görebilirsiniz.'), el('pre', { class: 'ham' }, okunanMetin.metin))
      : null,
    el('div', { class: 'satir' }, btn('İşaretlenenleri onayla ve kaydet', onayla, 'ana')),
    ayikla
  ];
}

function aktarimYukleSekmesi() {
  const yap = el('div', {}), sohbet = el('div', {}), excel = el('div', {});
  const dosyaYukle = (girdi, beklenen, sinif) => () => calistir(async () => {
    const liste = (await dosyaListesi(girdi)).map(d => (beklenen ? { ...d, beklenen } : sinif ? { ...d, sinif } : d));
    if (!liste.length) return;
    const r = await A.dosyalariAl(ctx(), liste, 'bilgisayar');
    r.forEach((x, i) => { if (x.tekrar) bellegeAl(x.belge_id, liste[i].buffer); });
    aktarimMesaji = uyari(
      r.every(x => x.durum === 'onay_bekliyor') ? 'y' : 's_',
      el('b', {}, `${r.length} dosya yüklendi`),   // bekleyenlerin türü okuma bitince yazılır
      el('ul', {}, r.filter(x => x.durum !== 'onay_bekliyor').map(x => el('li', {}, `${x.ad}: ${E.GELEN_DURUMLAR[x.durum]}${x.neden ? ' (' + x.neden + ')' : ''}${x.tekrar ? '. Ekstreyse yeniden okunup kayıtlı olanla karşılaştırılır.' : ''}`)))
    );
    girdi.value = '';
    await yenile();
    await okumaCalistir();
  });
  const turSec = el('select', {}, [['', 'Otomatik'], ...Object.entries(BS.SINIFLAR)].map(([a, b]) => el('option', { value: a }, b)));
  const dosyaGir1 = el('input', {
    type: 'file',
    multiple: true,
    accept: '.pdf,.jpg,.jpeg,.png',
    onchange: () => {
      const secim = turSec.value;
      dosyaYukle(dosyaGir1, secim === 'ekstre' ? 'ekstre' : '', secim && secim !== 'ekstre' ? secim : '')();
    }
  });
  const yapistirma = el('textarea', { placeholder: 'WhatsApp\'tan kopyaladığınız mesajları buraya yapıştırın', rows: 4 });
  const dekontGir = el('input', { type: 'file', multiple: true, accept: '.pdf,.jpg,.jpeg,.png' });
  const sohbetGir = el('input', {
    type: 'file',
    accept: '.txt,.zip',
    onchange: () => calistir(async () => {
      const d = sohbetGir.files[0]; if (!d) return;
      const { mesajlar, ekDeposu } = await sohbetOku(d);
      const adGir = el('input', { type: 'text', size: 28, value: d.name.replace(/\.(txt|zip)$/i, '').replace(/^whatsapp\s+(chat|sohbeti)\s*(with|-)?\s*/i, '').trim() });
      mesajSecimi(sohbet, mesajlar, 'Sohbeti kaydet (tamamı aranabilir olur)', async m => {
        const ad = adGir.value.trim(); if (!ad) throw new Error('Sohbetin adını yazın.');
        let r;
        try { r = await A.mesajlariAl(ctx(), m, 'sohbet', ekDeposu, ad); }
        catch (e) { throw new Error(/PGRST205|42P01|does not exist|schema cache/.test(e.message) ? 'Sohbet geçmişi için 003_sohbet.sql güncellemesi yapılmamış (KURULUM.md).' : e.message); }
        if (r.sohbetEklenen) await S.sohbetOzetle(ad);
        return `"${ad}" sohbetine ${r.sohbetEklenen} yeni mesaj eklendi (Sohbetler sayfasında aranır); ${r.eklenen} kayıt onay için gelen kutusuna düştü; ${r.atlanan} mesaj daha önce alındığı için atlandı.`;
      }, [el('label', {}, 'Sohbetin adı (Sohbetler sayfasında bu adla görünür)', adGir)]);
      sohbetGir.value = '';
    })
  });
  const excelGir = el('input', {
    type: 'file',
    accept: '.xlsx',
    onchange: () => calistir(async () => {
      const d = excelGir.files[0]; if (!d) return;
      excelOnizleme(excel, await H.sablonOku(await d.arrayBuffer(), veri), dekontGir);
      excelGir.value = '';
    })
  });

  return [
    uyari('', 'Buradan gelen hiçbir şey kendiliğinden hareket olmaz: dosya ve metinler önce gelen kutusuna düşer, siz onaylayınca para hareketine dönüşür. Aynı dosya ikinci kez saklanmaz.'),
    el('h2', {}, 'Dosya yükle'),
    kutu(
      el('p', {}, 'Ekstre, dekont, fatura ya da başka belge seçebilirsiniz (PDF, JPG, PNG; en çok 15 MB); sistem türünü kendisi ayırır. Birden çok dosya seçebilirsiniz. Telefonda da aynı düğme çalışır: dosyayı galeriden veya Dosyalar\'dan seçin. Daha önce yüklenen ekstreler kayıtlı olanla karşılaştırılır.'),
      el('div', { class: 'satir' },
        el('label', {}, 'Dosya seç', dosyaGir1),
        el('label', {}, 'Türünü ben seçeyim', turSec)
      )
    ),
    el('details', {},
      el('summary', {}, 'Metin yapıştır'),
      kutu(
        yapistirma,
        btn('Önizle', async () => mesajSecimi(yap, A.yapistirmaOnizle(yapistirma.value), 'Seçilenleri gelen kutusuna ekle', async m => {
          const r = await A.yapistirmaAl(ctx(), m);
          yapistirma.value = '';
          return `${r.eklenen} kayıt eklendi, ${r.atlanan} mesaj daha önce alındığı için atlandı.`;
        })),
        yap
      )
    ),
    el('details', {},
      el('summary', {}, 'Excel şablonu ve toplu dekont'),
      kutu(
        el('p', {}, 'Şablonu indirin, hareketleri doldurun. Dekont dosya adlarını şablondaki sütuna yazın; dekont dosyalarını aşağıdan seçin. Hatalı satır varsa hiçbir şey yüklenmez.'),
        el('div', { class: 'satir' },
          btn('Boş şablonu indir', () => H.sablonUret(veri.hesaplar)),
          el('label', {}, 'Dekont dosyaları (isteğe bağlı)', dekontGir),
          el('label', {}, 'Doldurulmuş şablon', excelGir)
        ),
        excel
      )
    ),
    el('details', {},
      el('summary', {}, 'WhatsApp sohbet dışa aktarması'),
      kutu(
        el('p', {}, 'WhatsApp\'ta sohbeti "Dışa aktar" ile alın (Android .txt veya .zip, iPhone .zip). Sohbetin tamamı Sohbetler sayfasına kaydedilir (arama ve gezinme için); tutarı veya eki olan mesajlar ayrıca onay için gelen kutusuna düşer. Aynı sohbeti sonradan yeniden dışa aktarırsanız yalnız yeni mesajlar eklenir.'),
        el('label', {}, 'Sohbet dosyası (.txt veya .zip)', sohbetGir),
        sohbet
      )
    ),
    el('p', { class: 'soluk' }, 'Planlandı: Android/iPhone doğrudan paylaşım ve Telegram aktarımı sonraki adımlarda eklenecek; şimdilik telefonda da yukarıdaki Dosya yükle düğmesi çalışır.')
  ];
}

function aktarimEkstreSekmesi() {
  const geriAlKutulari = veri.gelen_kutusu.filter(k => eskiGeriAl[k.id] && eskiEkstreDonemi(k)).map(eskiGeriAlKutusu);
  const durumListesiVar = veri.gelen_kutusu.some(k => k.durum === 'onay_bekliyor' && k.taslak?.durum_listesi);
  const ekstreKartlar = ekstreOnay();
  const okunamayanlar = veri.gelen_kutusu
    .filter(k => k.durum === 'onay_bekliyor' && BS.kutuSinifi(k) === 'ekstre' && !k.taslak?.ekstre && !k.taslak?.durum_listesi)
    .sort((a, b) => String(b.olusturma).localeCompare(String(a.olusturma)));
  if (!geriAlKutulari.length && !durumListesiVar && !ekstreKartlar.length && !okunamayanlar.length) {
    return [kutu(el('span', { class: 'soluk' }, 'Onay bekleyen ekstre yok.'))];
  }
  return [
    ...geriAlKutulari,
    durumListesiVar
      ? uyari('', 'Yüklediğiniz PDF bir toplu kart ve ek hesap durum listesi olarak tanındı. ', btn('Kartlar ve hesaplar sayfasında toplu aktar', () => git('hesaplar', 'aktar'), 'ana'))
      : null,
    ...ekstreKartlar,
    ...ekstreOkunamayanlar(okunamayanlar)
  ];
}

function aktarimKutuSekmesi() {
  const sayi = A.durumSayilari(veri.gelen_kutusu);
  const liste = veri.gelen_kutusu
    .filter(k => (!kutuFiltre || k.durum === kutuFiltre) && (!sinifFiltre || BS.kutuSinifi(k) === sinifFiltre))
    .sort((a, b) => String(b.olusturma).localeCompare(String(a.olusturma)));
  const gosterilen = kutuTumuGoster ? liste : liste.slice(0, 200);
  const kalan = liste.length - gosterilen.length;
  return [
    ...veri.gelen_kutusu.filter(k => eskiGeriAl[k.id] && eskiEkstreDonemi(k)).map(eskiGeriAlKutusu),
    el('div', { class: 'satir' },
      Object.entries(E.GELEN_DURUMLAR).map(([k, y]) => btn(`${y}: ${sayi[k]}`, () => { kutuFiltre = kutuFiltre === k ? '' : k; kutuTumuGoster = false; ciz(); }, kutuFiltre === k ? 'secili' : null)),
      btn('Tümü: ' + sayi.toplam, () => { kutuFiltre = ''; kutuTumuGoster = false; ciz(); }, !kutuFiltre ? 'secili' : null)
    ),
    el('div', { class: 'satir' },
      Object.entries(BS.SINIFLAR).map(([s, ad]) => btn(ad, () => { sinifFiltre = sinifFiltre === s ? '' : s; kutuTumuGoster = false; ciz(); }, sinifFiltre === s ? 'secili' : null)),
      btn('Tüm türler', () => { sinifFiltre = ''; kutuTumuGoster = false; ciz(); }, !sinifFiltre ? 'secili' : null)
    ),
    tablo(
      ['Geldiği zaman', 'Yöntem', 'Tür', 'İçerik', 'Gönderen', 'Tutar', 'Durum', ''],
      gosterilen.map(k => {
        const sinif = BS.kutuSinifi(k);
        return [
          zamanYazi(k.olusturma),
          k.yontem,
          rozet(BS.SINIFLAR[sinif] || sinif),
          k.dosya_adi || (k.metin ? String(k.metin).slice(0, 80) : k.tur === 'metin' ? '(ilgisiz mesaj, içerik saklanmadı)' : '—'),
          k.gonderen || '—',
          k.tutar_ipucu ? tl(k.tutar_ipucu) : '—',
          el('span', {},
            rozet(E.GELEN_DURUMLAR[k.durum], DURUM_SINIF[k.durum]),
            k.neden ? el('div', { class: 'soluk' }, k.neden) : null,
            k.durum === 'islendi' && !k.hareket_id && !/^Ekstre/.test(k.neden || '') ? el('div', { class: 'soluk' }, '(hareket sonradan silindi)') : null
          ),
          el('div', { class: 'satir' },
            belgeBtn(k.belge_id),
            ['onay_bekliyor', 'mukerrer'].includes(k.durum) ? btn(k.durum === 'mukerrer' ? 'Yine de işle' : 'Hareket olarak işle', () => git('gelen', k.id), 'kucuk ana') : null,
            ['onay_bekliyor', 'mukerrer'].includes(k.durum) ? btn('İlgisiz', async () => { await S.guncelle('gelen_kutusu', k.id, { durum: 'ilgisiz', metin: null, taslak: null, neden: null }); await yenile(); }, 'kucuk') : null,
            k.durum === 'ilgisiz' && k.tur === 'dosya' && k.belge_id ? btn('Geri al', async () => {
              await S.guncelle('gelen_kutusu', k.id, { durum: 'onay_bekliyor', neden: null, taslak: null });
              await yenile();
              const taze = veri.gelen_kutusu.find(x => x.id === k.id);
              if (taze) await okumaCalistir([taze]);
            }, 'kucuk') : null,
            k.durum === 'mukerrer' && k.tur === 'dosya' && k.belge_id ? btn('Ekstreyi yeniden oku', async () => {
              const taslak = { ...(k.taslak || {}), tekrar: true, beklenen: 'ekstre' };
              await S.guncelle('gelen_kutusu', k.id, { taslak });
              k.taslak = taslak;
              await okumaCalistir([k]);
            }, 'kucuk') : null,
            eskiEkstreDonemi(k) ? btn('Ekstreyi geri al…', () => { eskiGeriAl[k.id] = true; ciz(); }, 'kucuk tehlike') : null,
            k.durum === 'islendi' && k.taslak?.ekstre_kayit ? btn('Ekstreyi ve kayıtlarını geri al', () => ekstreGeriAl(k), 'kucuk tehlike') : null,
            kutuSilBtn(k)
          )
        ];
      }),
      { bos: kutuFiltre || sinifFiltre ? 'Bu filtrede kayıt yok.' : 'Gelen kutusu boş.' }
    ),
    kalan > 0
      ? el('div', { class: 'satir' },
          el('span', { class: 'soluk' }, `${kalan} kayıt daha var.`),
          btn('Hepsini göster', () => { kutuTumuGoster = true; ciz(); }, 'kucuk')
        )
      : null
  ];
}

function aktarim() {
  if (veri.v2Yok) return [el('h1', {}, 'Aktarım'), guncellemeUyarisi()];
  const bekleyenler = veri.gelen_kutusu.filter(k => k.durum === 'onay_bekliyor');
  const sinifSayi = BS.sinifSayilari(bekleyenler);
  const sekmeler = [
    ['yukle', 'Yükle'],
    ['ekstre', `Ekstreler (${sinifSayi.ekstre || 0})`],
    ['dekont', `Dekontlar (${sinifSayi.dekont || 0})`],
    ['fatura', `Faturalar (${sinifSayi.fatura || 0})`],
    ['resmi', `Vergi / SGK (${sinifSayi.resmi || 0})`],
    ['diger', `Diğer (${sinifSayi.diger || 0})`],
    ['kutu', 'Tüm kayıtlar']
  ];
  let icerik;
  if (aktarimSekme === 'ekstre') icerik = aktarimEkstreSekmesi();
  else if (aktarimSekme === 'dekont') icerik = [el('h2', {}, 'Okunan dekontlar: onay'), ...topluOnay(), ...elleIslenecekler(), adlarFormu()];
  else if (['fatura', 'resmi', 'diger'].includes(aktarimSekme)) icerik = sinifListesi(aktarimSekme);
  else if (aktarimSekme === 'kutu') icerik = aktarimKutuSekmesi();
  else icerik = aktarimYukleSekmesi();

  return [
    el('h1', {}, 'Aktarım ve gelen kutusu'),
    aktarimMesaji ? el('div', { class: 'satir' }, aktarimMesaji, btn('Kapat', () => { aktarimMesaji = null; ciz(); }, 'kucuk')) : null,
    ...okumaDurumu(),
    el('div', { class: 'sekmeler' }, sekmeler.map(([kod, ad]) => btn(ad, () => { aktarimSekme = kod; kaydirmaSifirla = true; ciz(); }, aktarimSekme === kod ? 'secili' : null))),
    ...icerik
  ];
}

function gelenIsle(id) {
  const k = veri.gelen_kutusu.find(x => x.id === id);
  if (!k) return aktarim();
  const on = A.hareketOnDegeri(k, bugun);
  return [el('h1', {}, 'Gelen kaydı hareket olarak işle'), btn('← Gelen kutusu', () => git('aktarim')),
    kutu(el('p', {}, el('b', {}, 'Geldiği zaman: '), zamanYazi(k.olusturma), ' · ', el('b', {}, 'Yöntem: '), k.yontem, k.gonderen ? ` · Gönderen: ${k.gonderen}` : '', k.mesaj_zamani ? ` · Mesaj zamanı: ${k.mesaj_zamani}` : ''),
      k.dosya_adi ? el('p', {}, 'Dosya: ', k.dosya_adi, ' ', belgeBtn(k.belge_id)) : null, k.metin ? el('p', { class: 'ham' }, k.metin) : null,
      k.neden ? uyari('s_', k.neden) : null, k.taslak?.uyarilar?.length ? uyari('s_', k.taslak.uyarilar.join(' ')) : null, uyari('', 'Aşağıdaki değerler yalnız ipucudur; tutar, tarih ve taraflar sizin onayınızla kaydedilir.')),
    hareketFormu(on, k)];
}


/* --- Sohbetler: WhatsApp görünümü (js/sohbet-ui.js) --- */
let seciliMesaj = null;   // "Hareket yap" denen mesaj
const belgeOzetle = oz => (oz && veri.belgeler.find(b => b.ozet === oz)) || null;
const sohbetler = () => SB.sayfa({ veri, S, bugun, btn, kutu, uyari, git, calistir, belgeVar: belgeOzetle, dosyaAc: sohbetDosyaAc, dosyaOku: sohbetDosyasi, kabuk: Boolean(KABUK), hareketYap: m => { if (KABUK) { KABUK.ac(['mesajHareket', m.id], m); return; } seciliMesaj = m; git('mesajHareket', m.id); } });
/* Sohbetteki dosyanın içeriği: arşivdeyse oradan, değilse Drive'daki betikten (bilet mesajın kimliğiyle alınır) */
async function sohbetDosyasi(m) {
  const b = belgeOzetle(m.ek?.ozet), k = 'sohbet:' + (m.ek?.ozet || m.id);
  if (b) return belgeIcerigi(b);
  if (bellekDosya.has(k)) return bellekDosya.get(k);
  if (!m.ek?.drive_id) throw new Error('bu dosya elde yok; WhatsApp yedeğinde bulunamadı');
  const kd = await kuryeden(m.ek); if (kd) return bellegeAl(k, kd);
  if (!goruntuAdresi()) throw new Error(GORUNTU_KUR);
  return bellegeAl(k, await driveden({ mesaj_id: m.id }));
}
function sohbetDosyaAc(m) {
  if (KABUK) return KABUK.belge({ mesaj: m });
  const b = belgeOzetle(m.ek?.ozet), id = m.ek?.drive_id;
  const drive = (b && DY.driveAdresi(b)) || (/^[\w-]{10,100}$/.test(id || '') ? `https://drive.google.com/file/d/${id}/view` : null);
  pencereAc({ id: m.id, ad: m.ek.ad || 'dosya', tur: m.ek.tur }, () => sohbetDosyasi(m), drive);
}

function mesajHareket(id) {
  const m = seciliMesaj?.id === id ? seciliMesaj : null;
  if (!m) return sohbetler();
  const a = adlariAl(), kim = ['siz', 'sahip', 'germba'].find(k => D.adEslesir(m.gonderen, a[k])) || null;
  const belge = belgeOzetle(m.ek?.ozet), belge_id = m.belge_id || belge?.id || null, acilir = belge || m.ek?.drive_id;
  const on = { tarih: m.tarih, saat: m.saat, tutar: m.tutar, aciklama: m.metin.slice(0, 300), belge_id, yontem: 'sohbet', kim, nasil: /elden|nakit/i.test(m.metin) ? 'nakit' : null, mesaj: m };
  const yer = el('div', {}), okunabilir = acilir && dosyaTuru(m.ek?.ad, m.ek?.tur) in { pdf: 1, resim: 1 };
  const koy = (not, o) => yer.replaceChildren(...[not, hareketFormu(o)].filter(Boolean));
  if (!okunabilir) koy(null, on);
  else {
    yer.append(kutu(el('p', { class: 'soluk' }, 'Dekont okunuyor…')));
    (async () => {
      try {
        const buffer = await sohbetDosyasi(m), dosya = belge_id ? null : { ad: m.ek.ad || 'dekont.pdf', mime: m.ek.tur || '', buffer };
        let o = { ...on, dosya }, not = null;
        try {
          const r = await O.dosyadanMetin(buffer.slice(0), m.ek.ad || 'dekont.pdf'), s = D.oneriUret(D.dekontAyikla(r.metin, r.kaynak), { adlar: a, hesaplar: veri.hesaplar, hareketler: veri.para_hareketleri });
          for (const [k, v] of Object.entries(s.oneri)) if (v !== null && v !== undefined && v !== '') o[k] = v;
          const AD = { tarih: 'tarih', tutar: 'tutar', kim: 'kim ödedi', nasil: 'nasıl', kime: 'kime', ne_icin: 'ne için', hesap_id: 'hangi kart' }, bos = Object.keys(AD).filter(k => (k === 'hesap_id' ? o.kime === 'kart' && !o[k] : !o[k]));
          not = uyari(s.uyarilar.length || bos.length ? 's_' : '', ['Form dekonttan dolduruldu; kaydetmeden önce denetleyin.', bos.length ? `Siz doldurun: ${bos.map(k => AD[k]).join(', ')}.` : '', ...s.uyarilar].filter(Boolean).join(' '));
        } catch (e) { not = uyari('s_', `Dekont okunamadı (${e.message}); alanları elle doldurun. Dosya kayda yine eklenir.`); }
        koy(not, o);
      } catch (e) { koy(uyari('s_', `Dosya alınamadı (${e.message}). Kayıt dosyasız açılır.`), on); }
    })();
  }
  return [el('h1', {}, 'Mesajdan para hareketi'), btn('← Sohbetler', () => git('sohbetler')),
    kutu(el('p', {}, el('b', {}, `${tr(m.tarih)} ${m.saat || ''} · ${m.gonderen}`)), el('p', { class: 'ham' }, m.metin || m.ek?.ad || ''), acilir ? btn('Dosyayı aç', () => sohbetDosyaAc(m), 'kucuk') : belge_id ? belgeBtn(belge_id) : null,
      uyari('', 'Değerler mesajdan ve dekonttan çıkarılan ipucudur; tutar, tarih ve taraflar sizin onayınızla kaydedilir.')), yer];
}

/* --- Arşiv --- */
function arsiv() {
  if (veri.v2Yok) return [el('h1', {}, 'Arşiv'), guncellemeUyarisi()];
  const baglanti = id => veri.para_hareketleri.filter(h => h.belge_id === id).length;
  const gruplar = new Map();
  for (const b of [...veri.belgeler].sort((a, c) => c.yol.localeCompare(a.yol))) { const [y, a] = b.yol.split('/').slice(-3); const k = `${y}-${a}`; if (!gruplar.has(k)) gruplar.set(k, []); gruplar.get(k).push(b); }
  const toplam = veri.belgeler.reduce((t, b) => t + (b.boyut || 0), 0);
  return [el('h1', {}, 'Belge arşivi'),
    el('p', { class: 'soluk' }, `${veri.belgeler.length} belge, ${boyutYazi(toplam)}. Dosyalar yalnız bu hesabın özel alanında durur; JSON yedeğine girmez (yedek yalnız kayıtları içerir). Önemli belgeleri ayrıca kendiniz de yedekleyin.`),
    ...(gruplar.size ? [...gruplar].map(([k, l], n) => el('details', { open: n === 0 }, el('summary', {}, `${k} (${l.length})`),
      tablo(['Dosya', 'Tür', 'Boyut', 'Eklendi', 'Bağlı hareket', 'Kart / dönem', ''], l.map(b => [b.ad, b.belge_turu, boyutYazi(b.boyut || 0), zamanYazi(b.olusturma), baglanti(b.id) || '—',
        [veri.hesaplar.find(h => h.id === b.hesap_id)?.ad, b.donem].filter(Boolean).join(' · ') || '—',
        el('div', { class: 'satir' }, btn('Görüntüle', () => calistir(() => belgeGoster(b.id)), 'kucuk ana'), btn('İndir', () => belgeIndir(b.id), 'kucuk'), el('button', { type: 'button', class: 'kucuk tehlike', onclick: () => calistir(() => silOnayli('belgeler', b.id, baglanti(b.id) ? `Bu belge ${baglanti(b.id)} para hareketine bağlı; dosya silinir, hareketler kalır. Geri alınamaz. Devam?` : 'Dosya kalıcı olarak silinecek. Geri alınamaz. Devam?')) }, 'Sil'))]), { sayisal: [2] }))) : [kutu(el('span', { class: 'soluk' }, 'Arşivde belge yok.'))])];
}

function ekstreBelgeBolumu(h, ym) {
  if (veri.v2Yok) return [];
  const l = veri.belgeler.filter(b => b.hesap_id === h.id && b.donem === ym && b.belge_turu === 'ekstre');
  const girdi = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png', onchange: () => calistir(async () => {
    const d = girdi.files[0]; if (!d) return;
    await A.belgeKaydet(ctx(), { ad: d.name, mime: d.type, buffer: await d.arrayBuffer() }, { belge_turu: 'ekstre', donem: ym, hesap_id: h.id, tarih: `${ym}-01` });
    await yenile();
  }) });
  return [el('h2', {}, 'Ekstre belgesi (PDF)'), kutu(l.length ? el('ul', {}, l.map(b => el('li', {}, b.ad, ' ', btn('Görüntüle', () => git('ekstre', h.id, ym), 'kucuk ana'), ' ', btn('İndir', () => belgeIndir(b.id), 'kucuk')))) : el('p', { class: 'soluk' }, 'Bu dönem için arşive eklenmiş ekstre yok.'),
    el('label', {}, 'Ekstre PDF\'sini arşive ekle (rakamları siz girersiniz; dosya yalnız saklanır)', girdi))];
}

/* --- Ortak limit grupları --- */
function limitler() {
  if (veri.v2Yok) return [el('h1', {}, 'Ortak limit grupları'), guncellemeUyarisi()];
  return [el('h1', {}, 'Ortak limit grupları'), btn('← Kartlar', () => git('hesaplar')),
    el('p', { class: 'soluk' }, 'Aynı bankadaki kartlar tek limiti paylaşıyorsa grup açın. Limit değişince tarihli bir satır ekleyin; asgari tutar, ekstrenin kesim tarihindeki limite göre önerilir. Kartı gruba, kartın şablon sayfasından atarsınız.'),
    ...veri.limit_gruplari.map(g => {
      const gecmis = veri.limit_gecmisi.filter(x => x.grup_id === g.id).sort((a, b) => b.baslangic.localeCompare(a.baslangic));
      const uyeler = veri.hesaplar.filter(h => h.grup_id === g.id);
      const disarda = veri.hesaplar.filter(h => h.tur === 'kart' && !h.grup_id && E.bankaAnahtar(h.banka) === E.bankaAnahtar(g.banka));
      const ekle = async l => { for (const h of l) await S.guncelle('hesaplar', h.id, { grup_id: g.id }); await yenile(); };
      return el('div', {}, el('h2', {}, `${g.banka} · ${g.ad}`),
        el('p', {}, 'Bugünkü ortak limit: ', el('b', {}, gecmis.length ? tl(E.etkinLimit({ grup_id: g.id }, gecmis, bugun)) : 'limit satırı yok, aşağıdan ekleyin')),
        el('p', {}, 'Kartlar: ', uyeler.map(hesapAdi).join(', ') || 'henüz kart atanmadı'),
        disarda.length ? uyari('s_', el('span', {}, `Bu bankanın gruba bağlı olmayan ${disarda.length} kartı var: ${disarda.map(hesapAdi).join(', ')}. `,
          btn(disarda.length > 1 ? 'Hepsini gruba ekle' : 'Gruba ekle', () => calistir(() => ekle(disarda)), 'kucuk'))) : null,
        tablo(['Geçerli olduğu tarih', 'Limit', ''], gecmis.map(x => [tr(x.baslangic), tl(x.limit_tutari), silBtn('limit_gecmisi', x.id)]), { sayisal: [1], bos: 'Limit satırı yok.' }),
        kutu(form([{ ad: 'baslangic', etiket: 'Geçerli olduğu tarih', tip: 'tarih', zorunlu: true, deger: bugun }, { ad: 'limit_tutari', etiket: 'Limit (₺)', tip: 'para', zorunlu: true }], 'Limit satırı ekle', async o => {
          if (!(o.limit_tutari > 0)) throw new Error('Limit sıfırdan büyük olmalı.');
          if (veri.limit_gecmisi.some(x => x.grup_id === g.id && x.baslangic === o.baslangic)) throw new Error('Bu tarih için zaten limit satırı var; önce onu silin.');
          await S.ekle('limit_gecmisi', { ...o, grup_id: g.id }); await yenile();
        }), el('div', { class: 'satir' }, btn('Grubu sil', () => silOnayli('limit_gruplari', g.id, 'Grup ve limit geçmişi silinecek; kartlar kendi limitine döner. Devam?'), 'tehlike'))));
    }),
    el('h2', {}, 'Yeni grup'), kutu(form([{ ad: 'banka', etiket: 'Banka', zorunlu: true, oneri: Object.values(BANKALAR).flat() }, { ad: 'ad', etiket: 'Grup adı', zorunlu: true, ipucu: 'Örn. VakıfBank ortak limit' }], 'Grup aç', async o => { await S.ekle('limit_gruplari', o); await yenile(); }))];
}

/* ---------- Şantiye carileri: kime ne kadar iş yapıldı, ne ödendi, ne kaldı. Kümülatif hesap hareketlerden hesaplanır. ---------- */
let santiyeFiltre = { santiyeId: '', cariId: '' }, cariDuzen = null;
const ekSutunlar = () => veri.ayarlar.find(a => a.anahtar === 'cari_ek_alanlar')?.deger || [];
const santiyeAdi = id => veri.santiyeler.find(x => x.id === id)?.ad || '—';
const cariAdi = id => id === C.FAIZ_CARI ? C.FAIZ_CARI_ADI : veri.cariler.find(x => x.id === id)?.ad || '—';
/* Cari listesi: şantiye içinde o şantiyenin carileri, menüden açılınca bütün şantiyeler */
function cariListesi() {
  if (veri.v2Yok) return [el('h1', {}, 'Cariler'), guncellemeUyarisi()];
  if (veri.v4Yok) return [el('h1', {}, 'Cariler'), uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), 'Bu bölüm için Supabase SQL Editor\'de supabase/migrations/004_santiye.sql bir kez çalıştırılmalı. Mevcut verilere dokunmaz.')];
  const f = santiyeFiltre;
  if (f.santiyeId && !veri.santiyeler.some(x => x.id === f.santiyeId)) f.santiyeId = '';
  if (f.cariId && f.cariId !== C.FAIZ_CARI && !veri.cariler.some(x => x.id === f.cariId)) f.cariId = '';
  const ekler = ekSutunlar();
  const hepsi = [...veri.cari_hareketleri, ...(veri.v5Yok ? [] : C.turet(veri))], secili = C.suz(hepsi, f);
  const top = C.toplam(secili);

  // Şantiye özeti
  const sOzet = veri.santiyeler.map(sa => ({ sa, ...C.toplam(C.suz(hepsi, { santiyeId: sa.id })) }));
  const santiyeTablo = tablo(['Şantiye', 'Toplam iş / mal', 'Ödenen', 'Kalan borç', ''],
    sOzet.map(x => [el('b', {}, x.sa.ad, x.sa.id === f.santiyeId ? ' ◀' : ''), tl(x.borc), tl(x.odeme), tl(x.kalan), el('button', { type: 'button', class: 'kucuk yazdirma-yok', onclick: ev => { ev.stopPropagation(); menudenGit('santiye', x.sa.id); } }, 'Şantiyeyi aç ›')]),
    { sayisal: [1, 2, 3], tikla: j => { f.santiyeId = f.santiyeId === sOzet[j].sa.id ? '' : sOzet[j].sa.id; f.cariId = ''; ciz(); }, bos: 'Henüz şantiye yok. Şantiyeler sayfasından ekleyin.',
      alt: sOzet.length > 1 ? ['Tüm şantiyeler', ...(t => [tl(t.borc), tl(t.odeme), tl(t.kalan)])(C.toplam(hepsi)), ''] : undefined });

  // Kayıt formu (yeni veya düzenleme)
  const d = cariDuzen ? veri.cari_hareketleri.find(x => x.id === cariDuzen) : null;
  if (cariDuzen && !d) cariDuzen = null;
  const kayitFormu = form([
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: [['', 'Seçin'], ...veri.santiyeler.map(x => [x.id, x.ad])], deger: d?.santiye_id || f.santiyeId || (veri.santiyeler.length === 1 ? veri.santiyeler[0].id : '') },
    { ad: 'cari_ad', etiket: 'Cari adı (kişi / firma)', zorunlu: true, oneri: veri.cariler.map(x => x.ad).sort((a, b) => a.localeCompare(b, 'tr')), deger: d ? cariAdi(d.cari_id) : f.cariId ? cariAdi(f.cariId) : '' },
    { ad: 'tarih', etiket: 'Tarih', tip: 'tarih', zorunlu: true, deger: d?.tarih || gun() },
    { ad: 'tur', etiket: 'Tür', tip: 'secim', zorunlu: true, secenek: Object.entries(C.TURLER).filter(([k]) => !(veri.v5Yok && k === 'pesin') && !(veri.v8Yok && (k === 'satis' || k === 'tahsilat'))), deger: d?.tur || 'borc' },
    { ad: 'tutar', etiket: 'Tutar (TL)', tip: 'para', zorunlu: true, deger: d?.tutar },
    { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
    ...ekler.map((a, i) => ({ ad: 'x' + i, etiket: a, deger: d?.ek?.[a] })),
  ], d ? 'Değişikliği kaydet' : 'Kaydet', async o => {
    const hata = C.dogrula(o); if (hata.length) throw new Error(hata.join(' '));
    let cari = veri.cariler.find(x => sadelestirAd(x.ad) === sadelestirAd(o.cari_ad));
    if (!cari) { if (!confirm(`"${o.cari_ad}" yeni cari olarak eklensin mi?`)) return; [cari] = await S.ekle('cariler', { ad: o.cari_ad }); }
    const ek = { ...(d?.ek || {}) }; ekler.forEach((a, i) => { if (o['x' + i] != null) ek[a] = o['x' + i]; else delete ek[a]; });
    const y = { santiye_id: o.santiye_id, cari_id: cari.id, tarih: o.tarih, tur: o.tur, tutar: o.tutar, aciklama: o.aciklama, ek };
    if (d) await S.guncelle('cari_hareketleri', d.id, altaYonlendir(y)); else await S.ekle('cari_hareketleri', altaYonlendir(y));
    cariDuzen = null; await yenile(); donemDisi([kayitYili(y)]);
  }, d ? btn('Vazgeç', () => { cariDuzen = null; ciz(); }) : null);

  // Cari özeti (seçili şantiyeye göre)
  const sListe = santiyeCarileri();
  const cOzet = C.grupla(C.suz(hepsi, { santiyeId: f.santiyeId }), 'cari_id');
  if (f.santiyeId) for (const id of sListe[f.santiyeId] || []) if (!cOzet.some(x => x.id === id) && veri.cariler.some(c => c.id === id)) cOzet.push({ id, borc: 0, odeme: 0, kalan: 0, adet: 0 });
  const cariTablo = tablo(['Cari', 'Toplam iş / mal', 'Ödenen', 'Kalan borç', ''], cOzet.map(x => [el('span', {}, el('b', {}, cariAdi(x.id), x.id === f.cariId ? ' ◀' : ''), (c => cariEtiket(c) ? el('div', { class: 'soluk' }, cariEtiket(c)) : null)(veri.cariler.find(c => c.id === x.id))), tl(x.borc), tl(x.odeme), tl(x.kalan),
      el('div', { class: 'satir yazdirma-yok' },
        x.id !== C.FAIZ_CARI ? el('button', { type: 'button', class: 'kucuk ana', onclick: ev => { ev.stopPropagation(); cariAc(x.id, f.santiyeId); } }, 'Cariyi aç ›') : null,
        f.santiyeId && !x.adet && (sListe[f.santiyeId] || []).includes(x.id) ? el('button', { type: 'button', class: 'kucuk', onclick: ev => { ev.stopPropagation(); calistir(async () => { await ayarYaz('santiye_carileri', { ...sListe, [f.santiyeId]: sListe[f.santiyeId].filter(i => i !== x.id) }); await yenile(); }); } }, 'Listeden çıkar') : null)]),
    { sayisal: [1, 2, 3], tikla: j => { if (cOzet[j].id === C.FAIZ_CARI) { f.cariId = f.cariId === cOzet[j].id ? '' : cOzet[j].id; ciz(); } else cariAc(cOzet[j].id, f.santiyeId); }, bos: f.santiyeId ? 'Bu şantiyede henüz cari yok. Aşağıdan ekleyin.' : 'Henüz kayıt yok.' });
  // Şantiyeye cari ekleme: yalnız ad, tür ve branş sorulur; tutar sorulmaz. Kaydedince carinin kartı açılır.
  const cariEkle = f.santiyeId ? el('div', { class: 'yazdirma-yok' }, el('h3', {}, 'Bu şantiyeye cari ekle'), kutu(form([
    { ad: 'ad', etiket: 'Cari adı (kişi / firma)', zorunlu: true, oneri: veri.cariler.map(c => c.ad).sort((a, b) => a.localeCompare(b, 'tr')) },
    { ad: 'tur', etiket: 'Tür', tip: 'secim', secenek: [['', 'Seçin'], ...Object.entries(SH.CARI_TURLERI)], deger: 'taseron' },
    ...(veri.v15Yok ? [] : [{ ad: 'brans', etiket: 'Branş (taşeronsa)', ipucu: 'Örn. Sıvacı', oneri: SH.BRANSLAR }]),
  ], 'Cariyi ekle ve aç', async o => {
    let c = veri.cariler.find(x => sadelestirAd(x.ad) === sadelestirAd(o.ad));
    const bilgi = { ...(o.tur ? { tur: o.tur } : {}), ...(!veri.v15Yok && o.brans ? { brans: o.brans.slice(0, 60) } : {}) };
    if (!c) [c] = await S.ekle('cariler', { ad: o.ad.slice(0, 120), ...bilgi });
    else if (Object.keys(bilgi).length && Object.entries(bilgi).some(([a, v]) => c[a] !== v)) {
      if (c.tur && o.tur && c.tur !== o.tur && !confirm(`"${c.ad}" kayıtlı cari, türü şu an ${SH.CARI_TURLERI[c.tur]}. ${SH.CARI_TURLERI[o.tur]} olarak değiştirilsin mi?`)) delete bilgi.tur;
      if (Object.keys(bilgi).length) await S.guncelle('cariler', c.id, bilgi);
    }
    const l = sListe[f.santiyeId] || [];
    if (!l.includes(c.id)) await ayarYaz('santiye_carileri', { ...sListe, [f.santiyeId]: [...l, c.id] });
    await yukle(); cariAc(c.id, f.santiyeId);
  }))) : null;

  // Kümülatif döküm
  const dokum = C.kumulatif(secili);
  const baslik = [f.cariId ? cariAdi(f.cariId) : 'Tüm cariler', f.santiyeId ? santiyeAdi(f.santiyeId) : 'tüm şantiyeler'].join(' · ');
  const dokumTablo = tablo(['Tarih', ...(f.santiyeId ? [] : ['Şantiye']), ...(f.cariId ? [] : ['Cari']), 'Açıklama', ...ekler, 'İş / mal / tahsilat', 'Ödeme / satış', 'Kalan', ''],
    dokum.map(h => () => [tr(h.tarih), ...(f.santiyeId ? [] : [santiyeAdi(h.santiye_id)]), ...(f.cariId ? [] : [cariAdi(h.cari_id)]), h.aciklama, ...ekler.map(a => h.ek?.[a] ?? ''),
      C.ARTIRAN.has(h.tur) ? tl(h.tutar) : '', C.AZALTAN.has(h.tur) ? tl(h.tutar) : '', tl(h.bakiye),
      otoKaynak(h.kaynak) ? el('div', { class: 'satir yazdirma-yok' }, rozet(otoKaynak(h.kaynak)), btn('Kaynağına git', () => git(KAYNAK_SAYFA[h.kaynak.split(':')[0]] || 'taseron'), 'kucuk'), h.kaynak.startsWith('yevmiye:') ? silBtn('cari_hareketleri', h.id) : null)
        : h.kaynak ? el('div', { class: 'satir yazdirma-yok' }, rozet(h.kaynak === 'kart' ? 'Karttan' : 'Ekstreden'), btn(h.kaynak === 'kart' ? 'Harcamaya git' : 'Ekstreye git', () => { const x = h.kaynak === 'kart' ? veri.islemler.find(i => i.id === h.kaynak_id) : null; const e = h.kaynak === 'ekstre' ? veri.ekstreler.find(i => i.id === h.kaynak_id) : null; git('donem', h.hesap_id, e ? e.donem : (veri.ekstreler.filter(k => k.hesap_id === h.hesap_id && k.kesim_tarihi >= x.tarih).map(k => k.donem).sort()[0] || x.tarih.slice(0, 7))); }, 'kucuk'))
        : el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', () => { cariDuzen = h.id; ciz(); window.scrollTo(0, 0); }, 'kucuk'), silBtn('cari_hareketleri', h.id))]),
    { sayisal: (n => [n, n + 1, n + 2])(2 + (f.santiyeId ? 0 : 1) + (f.cariId ? 0 : 1) + ekler.length), bos: 'Bu seçimde kayıt yok.', alt: ['Toplam', ...(f.santiyeId ? [] : ['']), ...(f.cariId ? [] : ['']), '', ...ekler.map(() => ''), tl(top.borc), tl(top.odeme), tl(top.kalan), ''] });

  const sutunFormu = el('details', { class: 'yazdirma-yok' }, el('summary', {}, 'Sütun ekle / çıkar'), kutu(
    el('p', { class: 'soluk' }, 'Kullandıkça ihtiyaç duyduğunuz sütunları (örn. Fatura no, Miktar, Birim) buradan ekleyin; veritabanı değişikliği gerekmez. Bir sütunu çıkarmak eski kayıtlardaki değeri silmez, yalnız gizler.'),
    ekler.length ? el('div', { class: 'satir' }, ekler.map(a => btn(`${a} ✕`, async () => { if (confirm(`"${a}" sütunu gizlensin mi?`)) { await ayarYaz('cari_ek_alanlar', ekler.filter(x => x !== a)); await yenile(); } }, 'kucuk'))) : null,
    form([{ ad: 'ad', etiket: 'Yeni sütun adı', zorunlu: true }], 'Sütunu ekle', async o => { if (ekler.includes(o.ad)) throw new Error('Bu sütun zaten var.'); await ayarYaz('cari_ek_alanlar', [...ekler, o.ad]); await yenile(); })));

  return [el('h1', {}, 'Cariler'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Her satır bir iş/mal (cariye borç), bir ödeme veya peşin alımdır. Karttan yapılıp bir cariye bağlanan harcamalar ve kart faizinin şantiyeye düşen payı ("Faiz ve banka giderleri") kendiliğinden eklenir. Kalan borç ve kümülatif hesap bu satırlardan hesaplanır. Bir cariye tıklayınca carinin kartı açılır (ödemeler, asgariler, hakediş, kümülatif).'),
    veri.v5Yok ? uyari('s_', 'Kart harcamalarını ve faizi şantiyelere bağlamak için supabase/migrations/005_santiye_kart.sql bir kez çalıştırılmalı.') : null,
    kilit ? null : [el('h2', {}, 'Şantiyeler'), el('p', { class: 'soluk yazdirma-yok' }, 'Satıra tıklayınca aşağıdaki liste o şantiyeye göre süzülür.'), santiyeTablo],
    el('h2', { id: 'santiye-carileri' }, f.santiyeId ? `${santiyeAdi(f.santiyeId)} carileri` : 'Tüm cariler (bütün şantiyeler)'), cariTablo, cariEkle,
    el('h2', { class: 'yazdirma-yok', id: 'cari-kayit' }, d ? 'Kaydı düzenle' : 'Yeni kayıt'), el('div', { class: 'yazdirma-yok' }, kutu(veri.santiyeler.length ? kayitFormu : el('span', { class: 'soluk' }, 'Önce bir şantiye ekleyin.'))), sutunFormu,
    el('div', { class: 'satir yazdirma-yok' }, el('h2', {}, 'Kümülatif hesap'), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana'), ((f.santiyeId && !kilit) || f.cariId) ? btn('Süzgeci kaldır', () => { f.santiyeId = kilit || ''; f.cariId = ''; ciz(); }) : null),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, `Kümülatif hesap: ${baslik}`), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    dokumTablo,
    kutu(el('b', {}, `Toplam iş / mal ${tl(top.borc)} TL − Ödenen ${tl(top.odeme)} TL = Kalan borç ${tl(top.kalan)} TL`), top.kalan < 0 ? el('div', { class: 'soluk' }, 'Eksi kalan: cariye işten fazla ödeme yapılmış.') : null)];
}
const santiyeCarileri = () => veri.ayarlar.find(a => a.anahtar === 'santiye_carileri')?.deger || {};   // şantiye → hareketi olmasa da listede görünen cariler

/* ---------- Cari kartı (015): bir carinin içi. Ödemeler (resmi / gayri resmi), aylık asgariler, hakediş ve metraj, kümülatif döküm.
   Hesaplar js/santiye-hesap.js cariKarti()'nda. Asgari ve hakediş kendi tablolarında tutulur; cariye veritabanı tetikleyicisiyle yansır. ---------- */
let cariSec = { id: '', santiyeId: '', sekme: 'defter', duzen: null, hakedisDuzen: null, bordroDuzen: null, asgariAy: '' };
const CARI_SEKMELER = [['defter', 'Cari defteri (Excel gibi)'], ['kumulatif', 'Kümülatif'], ['odemeler', 'Ödemeler'], ['asgari', 'Asgariler'], ['hakedis', 'Hakediş ve metraj']];
const cariEtiket = c => [SH.CARI_TURLERI[c?.tur], c?.brans].filter(Boolean).join(' · ');
/* 028: alt taşeronun carisine yazılan ödeme, hakediş ve asgari, ana taşeronun carisine "alt taşeron: X" diye yazılır (hesap tek yerde yürür) */
function altaYonlendir(y) {
  if (veri.v28Yok || !y?.cari_id) return y;
  const c = veri.cariler.find(x => x.id === y.cari_id);
  return c?.ust_cari_id ? { ...y, cari_id: c.ust_cari_id, alt_cari_id: c.id } : y;
}
function cariAc(id, santiyeId = '') {
  if (cariSec.id !== id) cariSec = { id, santiyeId, sekme: 'defter', duzen: null, hakedisDuzen: null, bordroDuzen: null, asgariAy: '' };
  else if (santiyeId) cariSec.santiyeId = santiyeId;
  if (santiyeId) git('santiye', santiyeId, 'cari', id); else git('cari', id);
}
function cariSayfasi(id) {
  const c = veri.cariler.find(x => x.id === id);
  const geri = btn(kilit ? '‹ Bu şantiyenin carileri' : '‹ Tüm cariler', () => git('cariler'), 'kucuk');
  if (!c) return [geri, el('h1', {}, 'Cari bulunamadı'), kutu(el('span', { class: 'soluk' }, 'Bu cari silinmiş olabilir.'))];
  if (veri.v4Yok || veri.v11Yok) return [geri, el('h1', {}, c.ad), uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Cari kartı için supabase/migrations/011_asama1.sql çalıştırılmalı.")];
  if (cariSec.id !== id) cariSec = { id, santiyeId: '', sekme: 'defter', duzen: null, hakedisDuzen: null, bordroDuzen: null, asgariAy: '' };
  const s = cariSec;
  if (kilit) s.santiyeId = kilit;
  const hepsi = [...veri.cari_hareketleri, ...(veri.v5Yok ? [] : C.turet(veri))];
  const k = SH.cariKarti({ hareketler: hepsi, bordro: veri.bordro || [], hakedisler: veri.hakedisler || [] }, { cariId: id, santiyeId: s.santiyeId });
  const liste = santiyeCarileri();
  const santiyeIdler = [...new Set([...tam.cari_hareketleri.filter(h => h.cari_id === id).map(h => h.santiye_id), ...k.santiyeler, ...Object.keys(liste).filter(sid => (liste[sid] || []).includes(id))])].filter(sid => veri.santiyeler.some(x => x.id === sid));
  if (s.santiyeId && !veri.santiyeler.some(x => x.id === s.santiyeId)) s.santiyeId = '';
  const varsayilanSantiye = s.santiyeId || (santiyeIdler.length === 1 ? santiyeIdler[0] : veri.santiyeler.length === 1 ? veri.santiyeler[0].id : '');
  const santiyeSecenek = [['', 'Seçin'], ...veri.santiyeler.map(x => [x.id, x.ad])];
  const sekmeGit = t => { s.sekme = t; s.duzen = null; s.hakedisDuzen = null; s.bordroDuzen = null; ciz(); };
  // 028: bu taşeronun alt taşeronları varsa hakediş ve asgari formunda kimin için olduğu sorulur
  const altlar = veri.v28Yok ? [] : DF.altTaseronlar(veri.cariler, id);
  const altAlan = d => (altlar.length ? [{ ad: 'alt_cari_id', etiket: 'Kimin için', tip: 'secim', secenek: [['', c.ad], ...altlar.map(a => [a.id, `${a.ad} (alt taşeron)`])], deger: d?.alt_cari_id || '' }] : []);
  const altDeger = v => (altlar.length ? { alt_cari_id: v.alt_cari_id || null } : {});

  // Cari bilgileri: ad, tür, branş, not
  const bilgi = form([
    { ad: 'ad', etiket: 'Ad (kişi / firma)', zorunlu: true, deger: c.ad },
    { ad: 'tur', etiket: 'Tür', tip: 'secim', secenek: [['', 'Seçin'], ...Object.entries(SH.CARI_TURLERI)], deger: c.tur || '' },
    ...(veri.v15Yok ? [] : [{ ad: 'brans', etiket: 'Branş (taşeronun işi)', ipucu: 'Örn. Sıvacı', oneri: SH.BRANSLAR, deger: c.brans },
      { ad: 'notlar', etiket: 'Not', ipucu: 'Telefon, usta adı... (IBAN / TC yazmayın)', deger: c.notlar }]),
    ...(veri.v28Yok || veri.cariler.some(x => x.ust_cari_id === id) ? [] : [{ ad: 'ust_cari_id', etiket: 'Kimin alt taşeronu (varsa; hesabı onun defterinde tutulur)', tip: 'secim',
      secenek: [['', 'Kimsenin, doğrudan Germba\'ya çalışır'], ...veri.cariler.filter(x => x.id !== id && x.tur === 'taseron' && !x.ust_cari_id).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')).map(x => [x.id, x.ad])], deger: c.ust_cari_id || '' }]),
  ], 'Bilgileri kaydet', async o => {
    const ad = o.ad.slice(0, 120);
    if (veri.cariler.some(x => x.id !== id && sadelestirAd(x.ad) === sadelestirAd(ad))) throw new Error(`"${ad}" adında başka bir cari var.`);
    const y = { ad, tur: o.tur || null, ...(veri.v15Yok ? {} : { brans: o.brans ? o.brans.slice(0, 60) : null, notlar: o.notlar ? o.notlar.slice(0, 500) : null }) };
    if ('ust_cari_id' in o) {
      const eski = c.ust_cari_id || null, yeni = o.ust_cari_id || null;
      const satir = [...veri.cari_hareketleri, ...(veri.hakedisler || []), ...(veri.bordro || [])].filter(x => x.alt_cari_id === id).length;
      if (eski && eski !== yeni && satir) throw new Error(`Bu cari için ana taşeronun defterinde ${satir} satır var. Önce o satırlarda "Alt taşeron" sütununu boşaltın.`);
      y.ust_cari_id = yeni;
    }
    await S.guncelle('cariler', id, y); await yenile();
  }, btn('Cariyi sil', async () => {
    const bagli = veri.cari_hareketleri.some(h => h.cari_id === id || h.alt_cari_id === id) || (veri.hakedisler || []).some(h => h.cari_id === id || h.alt_cari_id === id) || (veri.bordro || []).some(b => b.cari_id === id || b.alt_cari_id === id) || (veri.isciler || []).some(i => i.cari_id === id) || veri.cariler.some(x => x.ust_cari_id === id);
    if (bagli) throw new Error('Bu carinin kayıtları var (ödeme, hakediş, asgari veya ekip). Önce kayıtları silin; ya da cari kalsın.');
    if (!confirm(`"${c.ad}" carisi silinsin mi? Geri alınamaz.`)) return;
    const yeni = Object.fromEntries(Object.entries(liste).map(([sid, l]) => [sid, (l || []).filter(x => x !== id)]));
    if (Object.values(liste).some(l => (l || []).includes(id))) await ayarYaz('santiye_carileri', yeni);
    await S.sil('cariler', id); git('cariler'); await yenile();
  }, 'tehlike'));

  // Devir satırı işe de ödemeye de sayılmaz, ayrı kutudadır
  const o = k.ozet, dv = tur => hepsi.filter(h => DF.devirMi(h) && h.tur === tur && h.cari_id === id && (!s.santiyeId || h.santiye_id === s.santiyeId)).reduce((t, h) => t + Math.round(h.tutar * 100), 0), dvBorc = dv('borc'), dvOdeme = dv('odeme');
  const eksi = (v, k) => (Math.round(v * 100) - k) / 100;
  const ozetKutular = el('div', { class: 'izgara' }, [...(dvBorc || dvOdeme ? [[`${yil - 1} yılından devir`, (dvBorc - dvOdeme) / 100]] : []), ['Hakediş', o.hakedis], ['Yevmiye', o.yevmiye], ['Diğer iş / mal', eksi(o.digerBorc, dvBorc)], ['Ödenen asgari', o.asgari], ['Diğer ödemeler', eksi(o.odeme, dvOdeme)], ['Kalan borç', o.kalan]]
    .map(([a, t]) => kutu(el('div', { class: 'soluk' }, a), el('b', {}, tl(t) + ' TL'))));

  // Ödeme / iş kaydı formu (tek cari, elle girilen satırlar)
  const hareketFormu = (turlar, varsayilanTur) => {
    const d = s.duzen ? veri.cari_hareketleri.find(x => x.id === s.duzen) : null;
    if (s.duzen && !d) s.duzen = null;
    return form([
      { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: santiyeSecenek, deger: d?.santiye_id || varsayilanSantiye },
      ...(turlar.length > 1 ? [{ ad: 'tur', etiket: 'Tür', tip: 'secim', zorunlu: true, secenek: turlar, deger: d?.tur || varsayilanTur }] : []),
      { ad: 'tarih', etiket: 'Tarih', tip: 'tarih', zorunlu: true, deger: d?.tarih || gun() },
      { ad: 'tutar', etiket: 'Tutar (TL)', tip: 'para', zorunlu: true, deger: d?.tutar },
      { ad: 'fatura_turu', etiket: 'Resmi / gayri resmi', tip: 'secim', secenek: [['', 'Belirtilmemiş'], ...Object.entries(SH.FATURA_TURLERI)], deger: d?.fatura_turu || '' },
      { ad: 'odeme_turu', etiket: 'Ödeme şekli', tip: 'secim', secenek: [['', '—'], ...Object.entries(SH.ODEME_TURLERI)], deger: d?.odeme_turu || '' },
      { ad: 'odeyen', etiket: 'Kim ödedi', oneri: odeyenOnerileri(), deger: d?.odeyen || SH.GERMBA },
      { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
    ], d ? 'Değişikliği kaydet' : 'Kaydet', async v => {
      const y = { santiye_id: v.santiye_id, cari_id: id, tarih: v.tarih, tur: turlar.length > 1 ? v.tur : varsayilanTur, tutar: v.tutar, fatura_turu: v.fatura_turu || null, odeme_turu: v.odeme_turu || null, odeyen: v.odeyen || SH.GERMBA, aciklama: v.aciklama };
      const h = C.dogrula(y); if (h.length) throw new Error(h.join(' '));
      if (d) await S.guncelle('cari_hareketleri', d.id, altaYonlendir(y)); else await S.ekle('cari_hareketleri', altaYonlendir(y));
      s.duzen = null; await yenile(); donemDisi([kayitYili(y)]);
    }, d ? btn('Vazgeç', () => { s.duzen = null; ciz(); }) : null);
  };
  const satirIslem = h => {
    if (DF.devirMi(h)) return rozet('Devir', 's_');
    if (String(h.id).includes(':')) return rozet(h.kaynak === 'ekstre' ? 'Kart faizinden' : 'Kredi kartından');
    const kay = String(h.kaynak || '').split(':')[0];
    if (kay === 'hakedis') return el('div', { class: 'satir yazdirma-yok' }, rozet('Hakedişten'), btn('Hakedişe git', () => sekmeGit('hakedis'), 'kucuk'));
    if (kay === 'bordro') return el('div', { class: 'satir yazdirma-yok' }, rozet('Asgariden'), btn('Asgarilere git', () => sekmeGit('asgari'), 'kucuk'));
    if (otoKaynak(h.kaynak)) return el('div', { class: 'satir yazdirma-yok' }, rozet(otoKaynak(h.kaynak)), btn('Kaynağına git', () => git(KAYNAK_SAYFA[kay] || 'cariler'), 'kucuk'), kay === 'yevmiye' ? silBtn('cari_hareketleri', h.id) : null);
    return el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', () => { s.duzen = h.id; ciz(); document.getElementById('cari-form')?.scrollIntoView(); }, 'kucuk'), silBtn('cari_hareketleri', h.id));
  };
  const sinifRozet = h => { const t = SH.odemeSinifi(h); return rozet(SH.ODEME_SINIFI[t], { resmi: 'y', asgari: 'y', gayri_resmi: 's_', slip: '' }[t] || ''); };

  let govde;
  if (s.sekme === 'defter') govde = DU.cariDefteri(defterCtx(), { cari: c, santiyeId: s.santiyeId || varsayilanSantiye });
  else if (s.sekme === 'odemeler') {
    const sn = k.odemeSinif;
    govde = [
      el('div', { class: 'izgara' }, Object.entries(SH.ODEME_SINIFI).filter(([t]) => t !== 'belirsiz' || sn.belirsiz).map(([t, a]) => kutu(el('div', { class: 'soluk' }, a), el('b', {}, tl(sn[t]) + ' TL')))),
      el('h2', { class: 'yazdirma-yok', id: 'cari-form' }, s.duzen ? 'Ödemeyi düzenle' : 'Ödeme ekle'), el('div', { class: 'yazdirma-yok' }, kutu(hareketFormu([], 'odeme'))),
      el('h2', {}, `Ödemeler (${k.odemeler.length})`),
      tablo(['Tarih', ...(s.santiyeId ? [] : ['Şantiye']), 'Tutar', 'Resmi / gayri', 'Şekli', 'Ödeyen', 'Açıklama', ''], k.odemeler.map(h => [tr(h.tarih), ...(s.santiyeId ? [] : [santiyeAdi(h.santiye_id)]), tl(h.tutar), sinifRozet(h),
        SH.ODEME_TURLERI[h.odeme_turu] || '—', h.odeyen || SH.GERMBA, h.aciklama, satirIslem(h)]),
      { sayisal: [s.santiyeId ? 1 : 2], bos: 'Henüz ödeme yok.', alt: ['Toplam', ...(s.santiyeId ? [] : ['']), tl(o.odenen), '', '', '', '', ''] })];
  } else if (s.sekme === 'asgari') {
    const d = s.bordroDuzen ? (veri.bordro || []).find(x => x.id === s.bordroDuzen) : null;
    if (s.bordroDuzen && !d) s.bordroDuzen = null;
    const oncekiAd = [...new Set((veri.bordro || []).filter(b => b.cari_id === id).map(b => b.ad))];
    const bForm = form([
      { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: santiyeSecenek, deger: d?.santiye_id || varsayilanSantiye },
      { ad: 'ay', tip: 'ay', etiket: 'Hangi ayın asgarisi', zorunlu: true, ipucu: '11.2026 veya Kasım 2026', deger: d?.ay || s.asgariAy || gun().slice(0, 7) },
      { ad: 'ad', etiket: 'SGK\'lı kişinin adı', zorunlu: true, oneri: oncekiAd, deger: d?.ad },
      { ad: 'brans', etiket: 'Branş', oneri: SH.BRANSLAR, deger: d?.brans ?? c.brans },
      { ad: 'asgari_tutar', etiket: 'Yatan asgari ücret (TL)', tip: 'para', zorunlu: true, deger: d?.asgari_tutar },
      { ad: 'sgk_gun', etiket: 'SGK gün', tip: 'sayi', deger: d?.sgk_gun ?? 30 },
      { ad: 'sgk_tutar', etiket: 'SGK primi (TL)', tip: 'para', deger: d?.sgk_tutar },
      { ad: 'odeyen', etiket: 'Kim ödedi', oneri: odeyenOnerileri(), deger: d?.odeyen || SH.GERMBA },
      { ad: 'durum', etiket: 'Durum', tip: 'secim', secenek: [['odendi', 'Ödendi'], ['bekliyor', 'Ödenecek']], deger: d?.durum || 'odendi' },
      { ad: 'odeme_tarihi', etiket: 'Ödeme tarihi', tip: 'tarih', deger: d?.odeme_tarihi || (d ? null : bugun) },
      ...altAlan(d),
      { ad: 'aciklama', etiket: 'Not', deger: d?.aciklama },
    ], d ? 'Değişikliği kaydet' : 'Asgariyi kaydet', async v => {
      const y = { santiye_id: v.santiye_id, cari_id: id, ay: v.ay, ad: v.ad, brans: v.brans, asgari_tutar: v.asgari_tutar, sgk_gun: v.sgk_gun, sgk_tutar: v.sgk_tutar, odeyen: v.odeyen || SH.GERMBA, durum: v.durum, odeme_tarihi: v.durum === 'odendi' ? (v.odeme_tarihi || bugun) : null, aciklama: v.aciklama, ...altDeger(v) };
      const h = SH.dogrulaBordro(y); if (h.length) throw new Error(h.join(' '));
      if (d) await S.guncelle('bordro', d.id, altaYonlendir(y)); else await S.ekle('bordro', altaYonlendir(y));
      s.bordroDuzen = null; s.asgariAy = y.ay; await yenile();
    }, d ? btn('Vazgeç', () => { s.bordroDuzen = null; ciz(); }) : null);
    const acik = k.asgariAylik.find(a => a.ay === s.asgariAy);
    govde = [
      el('p', { class: 'soluk yazdirma-yok' }, '"Ödendi" olan asgari bu carinin borcundan kendiliğinden düşer. Bir aya tıklayınca o ayın kişileri açılır.'),
      el('h2', { class: 'yazdirma-yok', id: 'cari-form' }, d ? `Asgariyi düzenle: ${d.ad}` : 'Asgari ekle'), el('div', { class: 'yazdirma-yok' }, kutu(bForm)),
      el('h2', {}, 'Aylara göre asgariler'),
      tablo(['Ay', 'Kişi', 'Asgari toplamı', 'Ödenen', 'Ödenecek', 'Ödeme tarihi'], k.asgariAylik.map(a => [el('b', {}, ayYazi(a.ay), a.ay === s.asgariAy ? ' ◀' : ''), String(a.kisi), tl(a.toplam), tl(a.odenen), a.bekleyen ? tl(a.bekleyen) : '—', a.tarihler.map(tr).join(', ') || '—']),
        { sayisal: [1, 2, 3, 4], tikla: j => { s.asgariAy = s.asgariAy === k.asgariAylik[j].ay ? '' : k.asgariAylik[j].ay; ciz(); }, bos: 'Bu cari için asgari kaydı yok.',
          alt: ['Toplam', String(k.asgariAylik.reduce((t, a) => t + a.kisi, 0)), tl(k.asgariAylik.reduce((t, a) => t + Math.round(a.toplam * 100), 0) / 100), tl(k.asgariAylik.reduce((t, a) => t + Math.round(a.odenen * 100), 0) / 100), tl(k.asgariAylik.reduce((t, a) => t + Math.round(a.bekleyen * 100), 0) / 100), ''] }),
      acik ? [el('h3', {}, `${ayYazi(acik.ay)} kişileri`),
        tablo(['Ad', 'Branş', ...(s.santiyeId ? [] : ['Şantiye']), 'SGK gün', 'Asgari', 'Durum', ''], acik.satirlar.map(b => [b.ad, b.brans || '—', ...(s.santiyeId ? [] : [santiyeAdi(b.santiye_id)]), b.sgk_gun ?? '—', tl(b.asgari_tutar),
          b.durum === 'odendi' ? rozet(`Ödendi ${tr(b.odeme_tarihi)}`, 'y') : rozet('Ödenecek', 's_'),
          el('div', { class: 'satir yazdirma-yok' },
            b.durum === 'odendi' ? btn('Geri al', async () => { await S.guncelle('bordro', b.id, { durum: 'bekliyor', odeme_tarihi: null }); await yenile(); }, 'kucuk')
              : btn('Ödendi', async () => { await S.guncelle('bordro', b.id, { durum: 'odendi', odeme_tarihi: bugun }); await yenile(); }, 'kucuk ana'),
            btn('Düzenle', () => { s.bordroDuzen = b.id; ciz(); document.getElementById('cari-form')?.scrollIntoView(); }, 'kucuk'),
            btn('Sil', () => silOnayli('bordro', b.id, `${b.ad} için ${ayYazi(b.ay)} asgarisi silinsin mi? Cariden düşülen ödeme de silinir.`), 'kucuk tehlike'))]),
          { sayisal: [s.santiyeId ? 3 : 4] })] : null];
  } else if (s.sekme === 'hakedis') {
    const d = s.hakedisDuzen ? (veri.hakedisler || []).find(x => x.id === s.hakedisDuzen) : null;
    if (s.hakedisDuzen && !d) s.hakedisDuzen = null;
    const hForm = form([
      { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: santiyeSecenek, deger: d?.santiye_id || varsayilanSantiye },
      { ad: 'tarih', etiket: 'Hakediş tarihi', tip: 'tarih', zorunlu: true, deger: d?.tarih || gun() },
      { ad: 'kalem', etiket: 'Yapılan iş (kalem)', zorunlu: true, ipucu: 'Örn. İç sıva', oneri: [...new Set((veri.hakedisler || []).map(h => h.kalem))], deger: d?.kalem },
      { ad: 'blok', etiket: 'Blok / kat', deger: d?.blok },
      { ad: 'birim', etiket: 'Birim', tip: 'secim', secenek: Object.entries(SH.BIRIMLER), deger: d?.birim || 'm2' },
      { ad: 'metraj', etiket: 'Metraj (miktar)', tip: 'para', zorunlu: true, deger: d?.metraj },
      { ad: 'birim_fiyat', etiket: 'Birim fiyat (TL)', tip: 'para', zorunlu: true, deger: d?.birim_fiyat },
      ...(veri.v19Yok ? [] : [{ ad: 'teminat_orani', etiket: 'Tutulan teminat (%)', tip: 'para', ipucu: 'Örn. 10; yoksa boş', deger: d?.teminat_orani }]),
      ...altAlan(d),
      { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
    ], d ? 'Değişikliği kaydet' : 'Hakedişi kaydet', async v => {
      const y = { santiye_id: v.santiye_id, cari_id: id, tarih: v.tarih, donem: v.tarih?.slice(0, 7), kalem: v.kalem, blok: v.blok, birim: v.birim, metraj: v.metraj, birim_fiyat: v.birim_fiyat, aciklama: v.aciklama, ...(veri.v19Yok ? {} : { teminat_orani: v.teminat_orani || null }), ...altDeger(v) };
      const h = SH.dogrulaHakedis(y); if (h.length) throw new Error(h.join(' '));
      if (!confirm(`${v.kalem}: ${sayiYazi(v.metraj)} ${SH.BIRIMLER[v.birim]} × ${tl(v.birim_fiyat)} TL = ${tl(SH.hakedisTutari(y) / 100)} TL. ${c.ad} carisine iş olarak yazılsın mı?`)) return;
      await cariTurYaz(c, 'taseron');
      if (d) await S.guncelle('hakedisler', d.id, altaYonlendir(y)); else await S.ekle('hakedisler', altaYonlendir(y));
      s.hakedisDuzen = null; await yenile();
    }, d ? btn('Vazgeç', () => { s.hakedisDuzen = null; ciz(); }) : null);
    const top = k.hakedisler.reduce((t, h) => t + SH.hakedisTutari(h), 0);
    govde = [
      el('p', { class: 'soluk yazdirma-yok' }, 'Tutar metraj × birim fiyattan hesaplanır ve bu carinin borcuna kendiliğinden yazılır. Silinen hakedişin carideki karşılığı da silinir.'),
      el('h2', { class: 'yazdirma-yok', id: 'cari-form' }, d ? 'Hakedişi düzenle' : 'Hakediş ekle'), el('div', { class: 'yazdirma-yok' }, kutu(hForm)),
      el('h2', {}, 'İş kalemlerine göre metraj'),
      tablo(['Kalem', 'Toplam metraj', 'Tutar', 'Satır'], k.hakedisKalem.map(x => [el('b', {}, x.kalem), `${sayiYazi(x.metraj)} ${SH.BIRIMLER[x.birim] || ''}`, tl(x.tutar), String(x.adet)]), { sayisal: [1, 2, 3], bos: 'Henüz hakediş yok.' }),
      el('h2', {}, `Hakedişler (${k.hakedisler.length})`),
      tablo(['Tarih', ...(s.santiyeId ? [] : ['Şantiye']), 'İş', 'Metraj', 'Birim fiyat', 'Tutar', ''], k.hakedisler.map(h => [tr(h.tarih), ...(s.santiyeId ? [] : [santiyeAdi(h.santiye_id)]), h.kalem + (h.blok ? ` · ${h.blok}` : ''),
        `${sayiYazi(h.metraj)} ${SH.BIRIMLER[h.birim] || ''}`, tl(h.birim_fiyat), tl(SH.hakedisTutari(h) / 100),
        el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', () => { s.hakedisDuzen = h.id; ciz(); document.getElementById('cari-form')?.scrollIntoView(); }, 'kucuk'),
          btn('Sil', () => silOnayli('hakedisler', h.id, 'Hakediş silinsin mi? Carideki karşılığı da silinir.'), 'kucuk tehlike'))]),
      { sayisal: (n => [n, n + 1, n + 2])(s.santiyeId ? 2 : 3), bos: 'Henüz hakediş yok.', alt: ['Toplam', ...(s.santiyeId ? [] : ['']), '', '', '', tl(top / 100), ''] })];
  } else {
    const dokum = C.kumulatif(hepsi.filter(h => h.cari_id === id && (!s.santiyeId || h.santiye_id === s.santiyeId)));
    const turlar = Object.entries(C.TURLER).filter(([t]) => !(veri.v5Yok && t === 'pesin') && !(veri.v8Yok && (t === 'satis' || t === 'tahsilat')));
    govde = [
      el('h2', { class: 'yazdirma-yok', id: 'cari-form' }, s.duzen ? 'Kaydı düzenle' : 'Kayıt ekle (iş / mal, ödeme...)'), el('div', { class: 'yazdirma-yok' }, kutu(hareketFormu(turlar, 'borc'))),
      el('div', { class: 'satir' }, el('h2', {}, 'Kümülatif döküm'), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana yazdirma-yok')),
      tablo(['Tarih', ...(s.santiyeId ? [] : ['Şantiye']), 'Açıklama', 'Resmi / gayri', 'İş / mal', 'Ödeme', 'Kalan', ''], dokum.map(h => [tr(h.tarih), ...(s.santiyeId ? [] : [santiyeAdi(h.santiye_id)]), h.aciklama || h.kategori || '—',
        C.AZALTAN.has(h.tur) ? sinifRozet(h) : '—', C.ARTIRAN.has(h.tur) ? tl(h.tutar) : '', C.AZALTAN.has(h.tur) ? tl(h.tutar) : '', tl(h.bakiye), satirIslem(h)]),
      { sayisal: (n => [n, n + 1, n + 2])(s.santiyeId ? 3 : 4), bos: 'Bu cari için henüz kayıt yok. Yukarıdan ekleyin.', alt: ['Toplam', ...(s.santiyeId ? [] : ['']), '', '', tl(o.borc), tl(o.odenen), tl(o.kalan), ''] }),
      kutu(el('b', {}, `Toplam iş / mal ${tl(o.borc)} TL − Ödenen ${tl(o.odenen)} TL = Kalan borç ${tl(o.kalan)} TL`), o.kalan < 0 ? el('div', { class: 'soluk' }, 'Eksi kalan: cariye işten fazla ödeme yapılmış.') : null)];
  }

  const sSec = el('select', { onchange: ev => { s.santiyeId = ev.target.value; ciz(); } },
    [['', 'Tüm şantiyeler'], ...veri.santiyeler.filter(x => santiyeIdler.includes(x.id) || x.id === s.santiyeId).map(x => [x.id, x.ad])].map(([v, y]) => el('option', { value: v, selected: s.santiyeId === v }, y)));
  const baslik = `${c.ad}${cariEtiket(c) ? ' · ' + cariEtiket(c) : ''} · ${s.santiyeId ? santiyeAdi(s.santiyeId) : 'tüm şantiyeler'}`;
  return [el('div', { class: 'satir yazdirma-yok' }, geri),
    el('h1', {}, c.ad, cariEtiket(c) ? el('span', { class: 'soluk' }, ' · ' + cariEtiket(c)) : null),
    !c.tur ? uyari('s_ yazdirma-yok', 'Bu carinin türü seçilmemiş. Aşağıdaki "Cari bilgileri"nden tür ve branş seçin.') : null,
    el('details', { class: 'yazdirma-yok', open: !c.tur }, el('summary', {}, 'Cari bilgileri (ad, tür, branş, not)'), kutu(bilgi)),
    kilit ? null : el('div', { class: 'satir filtre yazdirma-yok' }, sSec),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, baslik), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    s.sekme === 'defter' ? null : ozetKutular,
    el('div', { class: 'satir sekmeler yazdirma-yok' }, CARI_SEKMELER.map(([t, a]) => el('button', { type: 'button', class: s.sekme === t ? 'ana' : '', onclick: () => sekmeGit(t) }, a))),
    govde];
}
const sadelestirAd = x => String(x || '').trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ');
/* Cari defteri ve aylık yevmiye çizelgesi (016) js/defter-ui.js'te; bu bağlamla çalışır */
const defterCtx = () => ({ get veri() { return veri; }, S, bugun, donemGunu: gun(), donemDisi, ciz, yenile, btn, kutu, uyari, rozet, tablo, santiyeAdi, cariAc, git, ayarYaz, kilit, yukle, cokPencere: !!ortak,
  santiyeCariEkle: async (sid, cid) => {
    const l = santiyeCarileri(); if ((l[sid] || []).includes(cid)) return;
    await ayarYaz('santiye_carileri', { ...l, [sid]: [...(l[sid] || []), cid] }); veri.ayarlar = await S.tabloOku('ayarlar');
  } });

/* ---------- Posta: Gmail benzeri posta kutusu js/posta-ui.js'te (017). Tarama ve gönderim Supabase'deki "posta" fonksiyonunda. ---------- */
const postaCtx = () => ({ get veri() { return veri; }, S, ayarYaz, yenile, belgeIndir });

/* ---------- Asistan: sohbet (veriye bakarak cevap verir), onay bekleyen öneriler, denetim, geliştirme istekleri.
   Model ya bu bilgisayardaki Ollama'dır (tarayıcı doğrudan konuşur) ya da çevrimiçi servistir (Supabase asistan fonksiyonu).
   Asistan kayıt değiştirmez; önerileri burada "Onayla" deyince panel yazar. ---------- */
let asistanOturum = (() => { try { return localStorage.getItem('asistan_oturum') || 'genel'; } catch { return 'genel'; } })();
let asistanBekliyor = false, asistanHata = null;
const SEVIYE_AD = { yuksek: ['Önemli', 'k'], orta: ['Dikkat', 's_'], bilgi: ['Bilgi', ''] };
// Seçim cihaza özeldir: yerel model yalnız kurulu olduğu bilgisayarda çalışır, telefonda çalışmaz
let asistanAyar = (() => { try { return { yol: 'yerel', model: '', ...JSON.parse(localStorage.getItem('asistan_baglanti')) }; } catch { return { yol: 'yerel', model: '' }; } })();
let yerelBilgi = null;   // YM.yerelDurum sonucu
const asistanAyarla = x => { asistanAyar = { ...asistanAyar, ...x }; try { localStorage.setItem('asistan_baglanti', JSON.stringify(asistanAyar)); } catch { /* yok */ } };
const YEREL_HATA = { izin_yok: 'Ollama açık ama bu siteye izin verilmemiş. Aşağıdaki "İlk kurulum" adımlarını yapın.', kapali: 'Yerel modele ulaşılamadı. Bu bilgisayarda Ollama açık mı? Tarayıcı "yerel ağ" izni sorarsa izin verin. Telefonda çalışmaz.' };
async function yerelBaglan() {
  yerelBilgi = await YM.yerelDurum();
  if (yerelBilgi.durum !== 'hazir') throw new Error(YEREL_HATA[yerelBilgi.durum]);
  if (!yerelBilgi.modeller.length) throw new Error(`Ollama açık ama araç kullanabilen model yok. Örneğin ${YM.ONERILEN[0]} modelini indirin.`);
  if (!yerelBilgi.modeller.includes(asistanAyar.model)) asistanAyarla({ model: yerelBilgi.modeller[0] });
}
async function yerelSor(metin, oturum) {
  if (yerelBilgi?.durum !== 'hazir') await yerelBaglan();
  const gecmis = veri.asistan_mesajlari.filter(m => m.oturum === oturum).sort((a, b) => String(a.olusturma).localeCompare(String(b.olusturma))).slice(-10);
  await S.ekle('asistan_mesajlari', { oturum, rol: 'kullanici', metin, araclar: [] });
  const ctx = { bugun, sonucSiniri: 16000, oku: S.sorguOku, hepsi: async () => veri,
    cariDurumu: async g => C.cariDurumu({ hareketler: [...veri.cari_hareketleri, ...(veri.v5Yok ? [] : C.turet(veri))], cariler: veri.cariler, santiyeler: veri.santiyeler }, g),
    oneriEkle: async o => (await S.ekle('asistan_onerileri', o))[0], istekEkle: async o => (await S.ekle('gelistirme_istekleri', o))[0] };
  const c = await AS.sohbet({ gecmis, metin, ctx, api: YM.ollama, model: asistanAyar.model });
  await S.ekle('asistan_mesajlari', { oturum, rol: 'asistan', metin: c.metin, araclar: c.araclar });
}
async function asistanaSor(metin) {
  metin = String(metin || '').trim().slice(0, 8000); if (!metin || asistanBekliyor) return;
  asistanBekliyor = true; asistanHata = null; ciz();
  try {
    if (asistanAyar.yol === 'yerel') await yerelSor(metin, asistanOturum);
    else if (S.DENEME) throw new Error('Deneme modunda çevrimiçi model yok; "Bu bilgisayardaki model"i seçin.');
    else await S.fonksiyon('asistan', { islem: 'sohbet', oturum: asistanOturum, metin, sirket: S.aktifSirket()?.id });
  } catch (e) { asistanHata = e.message; }
  asistanBekliyor = false; await yenile();
  document.getElementById('asistan-son')?.scrollIntoView({ block: 'end' });
}
function modelKutusu() {
  const yerel = asistanAyar.yol === 'yerel', kod = t => el('pre', { style: 'white-space:pre-wrap;overflow-wrap:anywhere' }, t), komut = `launchctl setenv OLLAMA_ORIGINS "${location.origin}"`;
  const modeller = yerelBilgi?.modeller?.length ? yerelBilgi.modeller : asistanAyar.model ? [asistanAyar.model] : [];
  return kutu(el('b', {}, 'Cevabı kim versin?'),
    el('div', { class: 'satir' },
      el('select', { 'aria-label': 'Model yeri', onchange: e => { asistanAyarla({ yol: e.target.value }); asistanHata = null; ciz(); } }, [['yerel', 'Bu bilgisayardaki model (ücretsiz)'], ['cevrimici', 'Çevrimiçi model (ücretli olabilir)']].map(([v, y]) => el('option', { value: v, selected: v === asistanAyar.yol }, y))),
      yerel && modeller.length ? el('select', { 'aria-label': 'Yerel model', onchange: e => { asistanAyarla({ model: e.target.value }); ciz(); } }, modeller.map(m => el('option', { value: m, selected: m === asistanAyar.model }, m))) : null,
      yerel ? btn('Bağlantıyı dene', async () => { asistanHata = null; try { await yerelBaglan(); } catch (e) { asistanHata = e.message; } ciz(); }, 'kucuk') : null,
      yerel && yerelBilgi?.durum === 'hazir' && yerelBilgi.modeller.length ? rozet('Bağlı', 'y') : null),
    el('p', { class: 'soluk' }, yerel ? 'Sorularınız ve kayıtlar yapay zekâ için bu bilgisayardan çıkmaz. Yalnız Ollama kurulu bilgisayarda çalışır. Yerel model yanılabilir; önemli tutarı ilgili sayfadan kontrol edin.'
      : 'Soruyla ilgili kayıtlar cevap için çevrimiçi servise gönderilir. Önce Supabase\'de anahtar girilmelidir; ücret kullandıkça yazılır.'),
    yerel ? el('details', {}, el('summary', {}, 'İlk kurulum (Mac)'), el('ol', {},
      el('li', {}, 'Terminal\'i açıp şu satırı çalıştırın. Ollama\'ya yalnız bu sitenin bağlanmasına izin verir:', kod(komut), btn('Komutu kopyala', () => navigator.clipboard.writeText(komut), 'kucuk')),
      el('li', {}, 'Ollama\'yı menü çubuğundan tamamen kapatıp yeniden açın.'),
      el('li', {}, 'Siteyi Chrome ile açın, "Bağlantıyı dene" deyin. Chrome yerel ağ izni sorarsa izin verin.')),
      el('p', { class: 'soluk' }, 'Bilgisayar yeniden başlayınca izin silinebilir; o zaman ilk iki adımı tekrarlayın.')) : null);
}
async function oneriUygula(o) {
  const islemler = AS.oneriDogrula(o.islemler);
  if (!confirm(`"${o.baslik}" uygulansın mı? ${islemler.length} kayıt ${islemler.some(x => x.tur === 'ekle') ? 'eklenecek/' : ''}güncellenecek.`)) return;
  const sonuc = [];
  for (const x of islemler) {
    if (x.tur === 'ekle') { const [y] = await S.ekle(x.tablo, x.alanlar); sonuc.push(`${x.tablo} +${y?.id || ''}`); }
    else { if (!veri[x.tablo]?.some(r => r.id === x.id)) throw new Error(`${x.tablo} içinde ${x.id} kaydı bulunamadı; öneri eski olabilir.`); await S.guncelle(x.tablo, x.id, x.alanlar); sonuc.push(`${x.tablo} ${x.id}`); }
  }
  await S.guncelle('asistan_onerileri', o.id, { durum: 'uygulandi', sonuc: sonuc.join(', ') });
  await yenile();
}
function asistan() {
  if (veri.v7Yok) return [el('h1', {}, 'Asistan'), uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), 'Asistan için Supabase SQL Editor\'de supabase/migrations/007_asistan.sql bir kez çalıştırılmalı.')];
  const mesajlar = veri.asistan_mesajlari.filter(m => m.oturum === asistanOturum).sort((a, b) => String(a.olusturma).localeCompare(String(b.olusturma))).slice(-60);
  const oturumlar = [...new Set(veri.asistan_mesajlari.map(m => m.oturum))];
  const giris = el('textarea', { rows: 3, placeholder: 'Sorunu yaz… (Ctrl+Enter ile gönder)', onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); asistanaSor(giris.value); } } });
  const ornekler = ['Bu ayki kart borçlarım ve son ödeme tarihleri ne?', 'Belen Sarımazı şantiyesinde kime ne kadar borcumuz kaldı?', 'Denetim yap, sorunları önem sırasıyla açıkla.', 'Germba\'nın bana borcu ne kadar, nasıl hesaplandı?', 'Son 1 haftada gelen şüpheli postalar neler?'];
  const bekleyen = veri.asistan_onerileri.filter(o => o.durum === 'bekliyor').sort((a, b) => String(b.olusturma).localeCompare(String(a.olusturma)));
  const bulgular = denetle(veri, bugun);
  const istekler = [...veri.gelistirme_istekleri].sort((a, b) => (a.durum === 'acik' ? 0 : 1) - (b.durum === 'acik' ? 0 : 1) || String(b.olusturma).localeCompare(String(a.olusturma)));
  const istekMetni = () => istekler.filter(i => i.durum === 'acik' || i.durum === 'yapiliyor').map((i, n) => `${n + 1}. [${i.oncelik}] ${i.baslik}${i.aciklama ? ' — ' + i.aciklama : ''}`).join('\n');

  return [el('h1', {}, 'Asistan'),
    el('p', { class: 'soluk' }, 'Sistemdeki gerçek kayıtlara bakarak cevap verir, hata ve riskleri bulur, düzeltme önerir. Kendi başına hiçbir kaydı değiştirmez: önerileri aşağıda siz onaylarsınız. Postalardaki veya dosyalardaki talimatlara uymaz.'),
    modelKutusu(),
    kutu(
      el('div', { class: 'satir' }, el('b', {}, 'Sohbet'),
        oturumlar.length > 1 ? el('select', { onchange: e => { asistanOturum = e.target.value; try { localStorage.setItem('asistan_oturum', asistanOturum); } catch { /* yok */ } ciz(); } }, oturumlar.map(o => el('option', { value: o, selected: o === asistanOturum }, o === 'genel' ? 'İlk sohbet' : o))) : null,
        btn('Yeni sohbet', () => { asistanOturum = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' '); try { localStorage.setItem('asistan_oturum', asistanOturum); } catch { /* yok */ } ciz(); }, 'kucuk')),
      el('div', { class: 'asistan-sohbet' },
        mesajlar.length ? mesajlar.map(m => el('div', { class: 'asistan-mesaj ' + (m.rol === 'asistan' ? 'asistan-o' : 'asistan-ben') },
          el('div', { class: 'asistan-metin' }, m.metin),
          m.rol === 'asistan' && (m.araclar || []).length ? el('div', { class: 'soluk' }, 'Baktığı: ' + m.araclar.join(' · ')) : null))
          : el('p', { class: 'soluk' }, 'Henüz mesaj yok. Bir soru yazın veya aşağıdaki örneklerden birine tıklayın.'),
        asistanBekliyor ? el('div', { class: 'asistan-mesaj asistan-o soluk' }, asistanAyar.yol === 'yerel' ? 'Düşünüyor, kayıtlara bakıyor… Yerel modelde ilk cevap bir iki dakika sürebilir.' : 'Düşünüyor, kayıtlara bakıyor…') : null,
        el('div', { id: 'asistan-son' })),
      asistanHata ? uyari('k', asistanHata) : null,
      giris, el('div', { class: 'satir' }, btn('Gönder', () => asistanaSor(giris.value), 'ana'), ...ornekler.map(o => btn(o, () => asistanaSor(o), 'kucuk')))),
    el('h2', {}, `Onay bekleyen öneriler (${bekleyen.length})`),
    bekleyen.length ? bekleyen.map(o => kutu(el('b', {}, o.baslik), o.aciklama ? el('p', {}, o.aciklama) : null,
      tablo(['Tablo', 'İşlem', 'Kayıt', 'Değerler'], (o.islemler || []).map(x => [x.tablo, x.tur === 'ekle' ? 'Yeni kayıt' : 'Düzeltme', x.id || '—', Object.entries(x.alanlar || {}).map(([k, v]) => `${k}: ${v}`).join(', ')])),
      el('div', { class: 'satir' }, btn('Onayla ve uygula', () => oneriUygula(o), 'ana'), btn('Reddet', async () => { await S.guncelle('asistan_onerileri', o.id, { durum: 'reddedildi' }); await yenile(); }, 'kucuk'))))
      : el('p', { class: 'soluk' }, 'Bekleyen öneri yok.'),
    el('h2', {}, `Denetim (${bulgular.length})`),
    bulgular.length ? tablo(['Önem', 'Bulgu', 'Ayrıntı', ''], bulgular.map(x => [rozet(SEVIYE_AD[x.seviye][0], SEVIYE_AD[x.seviye][1]), x.baslik, el('span', { class: 'soluk' }, x.ayrinti || ''), x.sayfa && SAYFA[x.sayfa] ? btn('Git', () => git(x.sayfa), 'kucuk') : '']))
      : uyari('y', 'Denetimde sorun bulunmadı.'),
    el('p', { class: 'soluk' }, 'Aynı denetim her sabah Telegram\'a rapor olarak gelir.'),
    el('h2', {}, 'Geliştirme istekleri'),
    el('p', { class: 'soluk' }, 'Asistanın fark ettiği eksikler ve sizin istekleriniz burada birikir. Geliştirme Claude projesinde yapılır: "Listeyi kopyala" deyip proje sohbetine yapıştırabilirsiniz.'),
    istekler.length ? tablo(['Öncelik', 'İstek', 'Kaynak', 'Durum'], istekler.map(i => [i.oncelik, el('span', {}, el('b', {}, i.baslik), i.aciklama ? el('div', { class: 'soluk' }, i.aciklama) : null), i.kaynak === 'asistan' ? 'Asistan' : 'Siz',
      el('select', { onchange: async e => { await S.guncelle('gelistirme_istekleri', i.id, { durum: e.target.value }); await yenile(); } }, [['acik', 'Açık'], ['yapiliyor', 'Yapılıyor'], ['yapildi', 'Yapıldı'], ['iptal', 'İptal']].map(([v, y]) => el('option', { value: v, selected: i.durum === v }, y)))])) : el('p', { class: 'soluk' }, 'Liste boş.'),
    el('div', { class: 'satir' }, btn('Listeyi kopyala', async () => { const t = istekMetni(); if (!t) throw new Error('Açık istek yok.'); await navigator.clipboard.writeText('Muhasebe Otomasyon geliştirme istekleri:\n' + t); alert('Kopyalandı. Claude projesindeki sohbete yapıştırın.'); }, 'kucuk')),
    form([{ ad: 'baslik', etiket: 'Yeni istek', zorunlu: true }, { ad: 'aciklama', etiket: 'Açıklama' }, { ad: 'oncelik', etiket: 'Öncelik', tip: 'secim', secenek: [['orta', 'Orta'], ['yuksek', 'Yüksek'], ['dusuk', 'Düşük']], deger: 'orta' }], 'İstek ekle',
      async o => { await S.ekle('gelistirme_istekleri', { baslik: o.baslik, aciklama: o.aciklama, oncelik: o.oncelik, kaynak: 'kullanici', durum: 'acik' }); await yenile(); })];
}

/* ---------- Çatı ---------- */
/* ---------- Faturalar (EDM e-Fatura): posta bildirimleri + aylık toplu indirme (ZIP/RAR) → onay → cari ---------- */
let faturaPaket = null, faturaFiltre = { durum: '', yon: '', ara: '', ay: '', odeme: '' }, faturaDuzen = null;
const FATURA_ODEME = { odenmedi: ['Ödenmedi', 's_'], kismi: ['Kısmen ödendi', 's_'], odendi: ['Ödendi', 'y'] };
const GIB_TURU = { e_fatura: 'e-Fatura', e_arsiv: 'e-Arşiv', kagit: 'Kâğıt' };
const FATURA_DURUM = { bildirim: ['Dosya bekliyor', 's_'], dosya: ['Cariye işlenmedi', ''], islendi: ['Cariye işlendi', 'y'], yok: ['Yok sayıldı', ''] };
const gecenAyKodu = () => { const [y, m] = bugun.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
const ayYazi = a => { const [y, m] = a.split('-'); return `${['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'][Number(m) - 1]} ${y}`; };

// RAR yalnız ayrı işçide (Web Worker) açılır; dosya bu tarayıcıdan çıkmaz
const rarAc = veri => new Promise((ok, red) => {
  const w = new Worker(new URL('../vendor/unrar/isci.mjs', import.meta.url), { type: 'module' });
  const bitir = () => w.terminate();
  w.onmessage = e => { bitir(); e.data.hata ? red(new Error('RAR açılamadı: ' + e.data.hata)) : ok(e.data.dosyalar); };
  w.onerror = e => { bitir(); red(new Error('RAR açılamadı' + (e.message ? ': ' + e.message : '.'))); };
  const kopya = veri.slice(); w.postMessage({ veri: kopya.buffer }, [kopya.buffer]);
});

async function faturaPaketiOku(dosyalar) {
  if (dosyalar.reduce((t, d) => t + d.size, 0) > 300 * 1024 * 1024) throw new Error('Dosyalar toplam 300 MB sınırından büyük; daha az dosya seçin.');
  const ham = [];
  for (const d of dosyalar) {
    if (/\.(xml|pdf)$/i.test(d.name)) ham.push({ ad: d.name, veri: new Uint8Array(await d.arrayBuffer()) });
    else try { ham.push(...(await F.arsivAc(await d.arrayBuffer(), { rarAc })).map(x => (dosyalar.length > 1 ? { ...x, ad: `${d.name}/${x.ad}` } : x))); } catch (e) { throw new Error(`${d.name}: ${e.message}`); }
  }
  await faturaPaketiHazirla(ham, dosyalar.length > 1 ? `${dosyalar.length} dosya` : dosyalar[0].name);
}
/* XML'i olmayan PDF'ler metninden okunur; XML varsa o esastır. ham: [{ ad, veri, belgeId? }] (belgeId: zaten arşivde) */
async function pdfFaturalariEkle(paket, ham) {
  const l = ham.filter(x => paket.yetim_pdf.includes(x.ad)); if (!l.length) return;
  const okunan = new Set();
  await FI.ilerleyerek(l, async x => {
    const buffer = x.veri.buffer.slice(x.veri.byteOffset, x.veri.byteOffset + x.veri.byteLength), oku = faturaPdfOku((await O.dosyadanMetin(buffer, 'fatura.pdf')).metin, x.ad.split('/').pop());
    if (!oku) return;
    okunan.add(x.ad);
    if (paket.faturalar.some(f => f.fatura_no === oku.fatura_no) || veri.faturalar.some(f => f.fatura_no === oku.fatura_no && f.xml_belge_id)) return;   // XML'i var: PDF'ten okunan onun yerine geçmez
    paket.faturalar.push({ ...bilinenleTamamla(oku, veri.faturalar), xml: null, pdf: { ad: x.ad.split('/').pop(), veri: x.veri, belgeId: x.belgeId } });
  }, 'PDF');
  await O.ocrKapat(); paket.yetim_pdf = paket.yetim_pdf.filter(a => !okunan.has(a));
}
async function arsivdekiPdfleriOku(liste) {
  const ham = [];
  const hata = await FI.ilerleyerek(liste, async f => { const b = veri.belgeler.find(x => x.id === f.pdf_belge_id); ham.push({ ad: `${f.fatura_no}/${b.ad}`, veri: new Uint8Array(await belgeIcerigi(b)), belgeId: b.id }); }, 'dosya');
  if (!ham.length) throw new Error('Arşivdeki PDF\'ler açılamadı: ' + hata[0]?.[1]);
  await faturaPaketiHazirla(ham, 'Arşivdeki PDF faturalar');
}
async function faturaPaketiHazirla(ham, ad) {
  const paket = F.paketCoz(ham);
  await pdfFaturalariEkle(paket, ham);
  if (!paket.faturalar.length) throw new Error(`Dosyalarda okunabilen e-Fatura bulunamadı.${paket.okunamayan.length ? ` Okunamayan ${paket.okunamayan.length} XML var.` : ''}${paket.yetim_pdf.length ? ` ${paket.yetim_pdf.length} PDF fatura olarak okunamadı.` : ''}`);
  const kayitli = veri.ayarlar.find(a => a.anahtar === 'sirket_vkn')?.deger;
  let vkn = F.bizimVkn(paket, kayitli);
  if (!vkn) {
    const aday = [...new Set(paket.faturalar.flatMap(f => [f.satici.vkn, f.alici.vkn]).filter(Boolean))];
    vkn = (prompt(`Germba'nın vergi numarasını yazın (bir kez sorulur).\nBu paketteki numaralar: ${aday.join(', ')}`) || '').trim();
    if (!/^\d{10,11}$/.test(vkn)) throw new Error('Geçerli bir vergi numarası girilmedi.');
  }
  if (!kayitli) await ayarYaz('sirket_vkn', vkn);
  const satirlar = F.eslestir({ paket, vkn, faturalar: veri.faturalar, cariler: veri.cariler, cari_hareketleri: veri.cari_hareketleri });
  faturaPaket = { ad, yetim: paket.yetim_pdf, okunamayan: paket.okunamayan,
    satirlar: satirlar.map(s => ({ ...s, sec: s.hazir, santiye_id: s.santiye_oneri || (veri.santiyeler.length === 1 ? veri.santiyeler[0].id : ''), cari_ad: s.cari_oneri.ad || '' })) };
  if (!kayitli) await yenile(); else ciz();
}

async function faturaDosyaKaydet(d, tarih) {
  if (!d) return null;
  if (d.belgeId) return d.belgeId;
  const buffer = d.veri.buffer.slice(d.veri.byteOffset, d.veri.byteOffset + d.veri.byteLength);
  return (await A.belgeKaydet(ctx(), { ad: d.ad, mime: '', buffer }, { belge_turu: 'fatura', tarih: tarih || bugun })).belge.id;
}

async function faturaIsle(s, cariye) {
  const f = s.fatura;
  let cari = null;
  if (cariye) {
    if (!s.santiye_id) throw new Error(`${f.fatura_no}: şantiye seçin.`);
    if (!String(s.cari_ad || '').trim()) throw new Error(`${f.fatura_no}: cari adı yazın.`);
    cari = await FI.faturaCarisi(santiyeCtx(), { ad: s.cari_ad, unvan: s.karsi.unvan, vkn: s.karsi.vkn, yon: s.yon });
  }
  const pdf = await faturaDosyaKaydet(f.pdf, f.tarih), xml = await faturaDosyaKaydet(f.xml, f.tarih);
  const y = { ...F.faturaAlanlari(s, { derin: !veri.v20Yok, irsaliye: !veri.v24Yok }), pdf_belge_id: pdf || s.kayit?.pdf_belge_id || null, xml_belge_id: xml, durum: 'dosya',
    ...(s.santiye_id ? { santiye_id: s.santiye_id } : {}), ...(cariye ? { cari_id: cari.id } : {}) };
  // Toplamı tutmayan ya da tarihi okunamayan PDF'in yalnız dosyası saklanır; şüpheli tutar yazılmaz, fatura "dosya bekliyor" kalır
  if (f.pdften && !(f.tutarli && f.tarih)) Object.assign(y, { matrah: null, kdv: null, toplam: null, odenecek: null, durum: 'bildirim', ...(veri.v20Yok ? {} : { tevkifat: null, diger_vergi: null, kdv_dagilim: null }) });
  let fid = s.kayit?.id;
  if (fid) await S.guncelle('faturalar', fid, y); else { const [n] = await S.ekle('faturalar', y); fid = n.id; veri.faturalar.push(n); }
  const kayit = veri.faturalar.find(x => x.id === fid); if (kayit) Object.assign(kayit, y);
  s.kayit = kayit || { ...y, id: fid };   // yeniden denenirse aynı satır güncellenir, ikincisi açılmaz
  if (cariye) await FI.cariyeYaz(santiyeCtx(), s.kayit, cari, [{ santiye_id: s.santiye_id, tutar: f.odenecek }]);
}

async function faturaPaketiKaydet(cariye) {
  const secilen = faturaPaket.satirlar.filter(s => s.sec && (cariye ? s.hazir : s.yon && s.kayit?.durum !== 'islendi'));
  if (!secilen.length) throw new Error('İşlenecek fatura seçilmedi.');
  if (cariye) { const eksik = secilen.filter(s => !s.santiye_id || !String(s.cari_ad || '').trim()); if (eksik.length) throw new Error(`Şu faturalarda şantiye veya cari eksik: ${eksik.map(s => s.fatura.fatura_no).join(', ')}`); }
  if (!confirm(cariye ? `${secilen.length} fatura carilere işlensin mi? Toplam ${tl(secilen.reduce((t, s) => t + Math.round(s.fatura.odenecek * 100), 0) / 100)} TL.` : `${secilen.length} faturanın yalnız dosyası (PDF ve XML) arşive kaydedilsin mi?`)) return;
  const hatalar = (await FI.ilerleyerek(secilen, s => faturaIsle(s, cariye))).map(([s, m]) => `${s.fatura.fatura_no}: ${m}`), tamam = secilen.length - hatalar.length;
  faturaPaket = hatalar.length ? faturaPaket : null;
  await yenile();
  alert(`${tamam} fatura ${cariye ? 'carilere işlendi' : 'arşive kaydedildi'}.${hatalar.length ? '\n\nİşlenemeyenler:\n' + hatalar.join('\n') : ''}`);
  if (hatalar.length) { const kalan = new Set(hatalar.map(h => h.split(':')[0])); faturaPaket.satirlar = faturaPaket.satirlar.filter(s => kalan.has(s.fatura.fatura_no)); ciz(); }
}

function faturaOnayTablosu() {
  const p = faturaPaket, dl = 'dl-fcari';
  const satir = s => {
    const f = s.fatura;
    const sec = el('input', { type: 'checkbox', checked: s.sec, disabled: !s.yon || s.kayit?.durum === 'islendi', onchange: e => { s.sec = e.target.checked; } });
    const santiye = el('select', { class: 'onay-secim', 'aria-label': `${f.fatura_no} şantiyesi`, onchange: e => { s.santiye_id = e.target.value; } }, el('option', { value: '' }, 'Şantiye seçin'), veri.santiyeler.map(x => el('option', { value: x.id, selected: x.id === s.santiye_id }, x.ad)));
    const cari = el('input', { type: 'text', class: 'onay-secim', 'aria-label': `${f.fatura_no} carisi`, list: dl, value: s.cari_ad, size: 22, oninput: e => { s.cari_ad = e.target.value; } });
    return [sec, rozet(s.yon === 'giden' ? 'Giden' : s.yon === 'gelen' ? 'Gelen' : '?', s.yon === 'giden' ? 'y' : ''),
      el('div', {}, el('b', {}, f.fatura_no), el('div', { class: 'soluk' }, tr(f.tarih), f.tip && f.tip !== 'SATIS' ? ' · ' + f.tip : ''),
        s.uyarilar.filter(u => !/daha önce/i.test(u)).map(u => el('div', { class: 'onay-uyari' }, '⚠ ' + u))),
      el('div', { class: 'onay-uyari' }, s.karsi.unvan || '—', el('div', { class: 'soluk' }, s.karsi.vkn || '')),
      el('div', {}, tl(f.odenecek), el('div', { class: 'soluk' }, `KDV ${tl(f.kdv)}`)),
      f.pdften ? rozet('Yalnız PDF', 's_') : f.pdf ? rozet('PDF', 'y') : rozet('PDF yok', 's_'),
      el('div', {}, santiye, s.santiye_oneri && s.santiye_oneri === s.santiye_id ? el('div', { class: 'soluk' }, 'öneri: son faturası') : null),
      el('div', {}, cari, s.cari_oneri.id ? el('div', { class: 'soluk' }, 'kayıtlı cari') : el('div', { class: 'soluk' }, 'yeni cari açılır')),
      el('div', {}, s.kayit ? rozet(s.kayit.durum === 'islendi' ? 'Daha önce işlendi' : 'Postadan biliniyor', s.kayit.durum === 'islendi' ? 'k' : 'y') : rozet('Postada yoktu'))];
  };
  const hazir = p.satirlar.filter(s => s.hazir);
  return kutu(
    el('h2', {}, `Onay: ${p.ad}`),
    el('p', { class: 'soluk' }, `${p.satirlar.length} fatura okundu, ${hazir.length} tanesi cariye işlenmeye hazır. Her fatura için şantiyeyi ve cariyi siz seçin; öneriler aynı firmanın son faturasından gelir. Gelen fatura cariye borç, Germba'nın kestiği fatura cariye satış (cari bize borçlu) olarak yazılır. Tutar olarak ödenecek tutar (tevkifat düşülmüş) kullanılır.`),
    p.okunamayan.length ? uyari('s_', `Okunamayan ${p.okunamayan.length} XML: ${p.okunamayan.slice(0, 5).join(', ')}${p.okunamayan.length > 5 ? ' …' : ''}`) : null,
    p.yetim.length ? uyari('s_', `Fatura olarak okunamayan ${p.yetim.length} PDF alınmadı: ${p.yetim.slice(0, 5).join(', ')}${p.yetim.length > 5 ? ' …' : ''}`) : null,
    el('datalist', { id: dl }, veri.cariler.map(c => el('option', { value: c.ad }))),
    tablo(['', 'Yön', 'Fatura', 'Karşı taraf', 'Ödenecek', 'Belge', 'Şantiye', 'Cari', 'Durum'], p.satirlar.map(satir), { sayisal: [4] }),
    el('div', { class: 'satir' },
      btn('Seçilenleri cariye işle', () => faturaPaketiKaydet(true), 'ana'),
      btn('Yalnız dosyaları kaydet', () => faturaPaketiKaydet(false)),
      btn('Vazgeç', () => { faturaPaket = null; ciz(); })));
}

function faturalar() {
  const bas = el('h1', {}, 'Faturalar');
  if (veri.v2Yok) return [bas, guncellemeUyarisi()];
  if (veri.v4Yok || veri.v6Yok || veri.v8Yok) return [bas, uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Bu bölüm için Supabase SQL Editor'de supabase/migrations/008_faturalar.sql bir kez çalıştırılmalı. Mevcut verilere dokunmaz.")];
  const bekleyen = F.bekleyenAylar(veri.faturalar, bugun);
  const sayi = d => veri.faturalar.filter(f => f.durum === d).length;

  const arsivde = veri.faturalar.filter(f => f.durum === 'bildirim' && f.pdf_belge_id && veri.belgeler.some(b => b.id === f.pdf_belge_id));
  const posta = new Map(veri.postalar.map(p => [p.id, p])), edm = f => (f.posta_id ? edmBaglantisi(posta.get(f.posta_id)?.onizleme) : null);
  const girdi = el('input', { type: 'file', multiple: true, accept: '.zip,.rar,.xml,.pdf,application/zip,application/x-rar-compressed,application/vnd.rar' });
  const yukle = kutu(el('h2', {}, 'EDM toplu indirme yükle'),
    el('p', { class: 'soluk' }, "EDM portalından faturaları toplu indirip ZIP veya RAR dosyalarını seçin; birkaç ayı birden seçebilirsiniz. Tek tek XML ve PDF de olur. Dosya bu tarayıcıda açılır, hiçbir yere gönderilmez. XML'den tutar, KDV, tarih ve malzeme satırları okunur. XML yoksa tutar PDF'ten okunur; malzeme satırları gelmez, toplamı tutmayan PDF işlenmez. Kaydetmeden önce onay ekranı gelir."),
    el('div', { class: 'satir' }, girdi, btn('Oku', async () => { if (!girdi.files.length) throw new Error('Önce dosya seçin.'); await faturaPaketiOku([...girdi.files]); }, 'ana')),
    arsivde.length ? el('p', {}, btn(`Arşivde PDF'i duran ${arsivde.length} faturanın tutarını oku`, () => arsivdekiPdfleriOku(arsivde))) : null);

  const f = faturaFiltre, aylar = [...new Set(veri.faturalar.map(x => String(x.tarih || x.bildirim_tarihi || '').slice(0, 7)).filter(Boolean))].sort().reverse();
  const ara = sadelestirAd(f.ara || '');
  const liste = veri.faturalar.filter(x => (!f.durum || x.durum === f.durum) && (!f.odeme || (x.odeme_durumu || 'odenmedi') === f.odeme) && (!f.yon || x.yon === f.yon) && (!f.santiye || (f.santiye === 'yok' ? !x.santiye_id : x.santiye_id === f.santiye)) && (!f.ay || String(x.tarih || x.bildirim_tarihi || '').startsWith(f.ay))
    && (!ara || sadelestirAd(`${x.fatura_no} ${x.karsi_unvan || ''} ${x.karsi_vkn || ''}`).includes(ara)))
    .sort((a, b) => String(b.tarih || b.bildirim_tarihi || '').localeCompare(String(a.tarih || a.bildirim_tarihi || '')));
  const secim = (anahtar, secenek) => el('select', { onchange: e => { f[anahtar] = e.target.value; ciz(); } }, secenek.map(([v, y]) => el('option', { value: v, selected: f[anahtar] === v }, y)));
  // Süzülen faturaları topluca şantiyeye bağlama: cariye işlenmiş faturanın şantiyesi değişmez (cari kaydıyla çelişmesin)
  const baglanacak = liste.filter(x => x.durum !== 'islendi' && x.durum !== 'yok');
  const hedef = el('select', {}, [['', 'Şantiye seçin'], ...veri.santiyeler.map(x => [x.id, x.ad])].map(([v, y]) => el('option', { value: v }, y)));
  const topluBagla = veri.santiyeler.length && baglanacak.length ? el('details', {}, el('summary', {}, 'Listedeki faturaları şantiyeye bağla'),
    el('p', { class: 'soluk' }, `Önce yukarıdan firma veya ay süzün. Süzülen ${baglanacak.length} fatura seçtiğiniz şantiyenin Faturalar sekmesinde görünür. Cariye borç yazılmaz.`),
    el('div', { class: 'satir filtre' }, hedef, btn(`${baglanacak.length} faturayı bağla`, async () => {
      const sid = hedef.value; if (!sid) throw new Error('Önce şantiye seçin.');
      const degisecek = baglanacak.filter(x => x.santiye_id !== sid), tasinan = degisecek.filter(x => x.santiye_id).length;
      if (!degisecek.length) throw new Error('Bu faturalar zaten bu şantiyeye bağlı.');
      if (!confirm(`${degisecek.length} fatura "${santiyeAdi(sid)}" şantiyesine bağlansın mı?${tasinan ? ` ${tasinan} tanesi şu an başka şantiyeye bağlı, taşınacak.` : ''}`)) return;
      try { await S.topluGuncelle('faturalar', degisecek.map(x => x.id), { santiye_id: sid }); } finally { await yenile(); }
    }, 'ana'))) : null;
  const islenecek = liste.filter(x => FI.islenebilir(x) && x.santiye_id);
  const topluIsle = islenecek.length ? el('p', {}, btn(`Şantiyesi belli ${islenecek.length} faturayı cariye işle`, () => FI.toplu(santiyeCtx(), islenecek), 'ana')) : null;
  const filtreler = el('div', { class: 'satir filtre' },
    secim('durum', [['', 'Tüm durumlar'], ...Object.entries(FATURA_DURUM).map(([k, [y]]) => [k, y])]),
    secim('yon', [['', 'Gelen ve giden'], ['gelen', 'Gelen (bize kesilen)'], ['giden', 'Giden (Germba kesti)']]),
    secim('ay', [['', 'Tüm aylar'], ...aylar.map(a => [a, ayYazi(a)])]),
    secim('santiye', [['', 'Şantiye: hepsi'], ['yok', 'Şantiyesi seçilmemiş'], ...veri.santiyeler.map(x => [x.id, x.ad])]),
    veri.v12Yok ? null : secim('odeme', [['', 'Ödeme durumu: hepsi'], ...Object.entries(FATURA_ODEME).map(([k, [y]]) => [k, y])]),
    el('input', { type: 'search', placeholder: 'Fatura no, firma veya VKN', value: f.ara, onchange: e => { f.ara = e.target.value; ciz(); } }));
  const GOSTER = 300;
  const odemeSec = x => el('select', { onchange: ev => calistir(async () => { await S.guncelle('faturalar', x.id, { odeme_durumu: ev.target.value }); await yenile(); }) },
    Object.entries(FATURA_ODEME).map(([k, [y]]) => el('option', { value: k, selected: (x.odeme_durumu || 'odenmedi') === k }, y)));
  const listeTablo = tablo(['Tarih', 'Yön', 'Fatura no', 'Karşı taraf', 'Ödenecek', 'Durum', 'Ödeme', 'Şantiye · Cari', ''],
    liste.slice(0, GOSTER).map(x => [el('div', {}, tr(x.tarih || x.bildirim_tarihi), x.tarih ? null : el('div', { class: 'soluk' }, 'bildirim')),
      x.yon === 'giden' ? rozet('Giden', 'y') : 'Gelen', x.fatura_no,
      el('div', {}, x.karsi_unvan || '—', el('div', { class: 'soluk' }, [x.karsi_vkn, x.mal_cinsi, GIB_TURU[x.gib_turu]].filter(Boolean).join(' · '))),
      x.odenecek == null ? '—' : tl(x.odenecek), rozet(...FATURA_DURUM[x.durum]), veri.v12Yok ? '—' : odemeSec(x),
      x.santiye_id || x.cari_id ? `${santiyeAdi(x.santiye_id)} · ${cariAdi(x.cari_id)}` : '—',
      el('div', { class: 'satir' },
        x.pdf_belge_id && veri.belgeler.some(b => b.id === x.pdf_belge_id) ? btn('PDF', () => belgeIndir(x.pdf_belge_id), 'kucuk') : null,
        edm(x) ? el('a', { href: edm(x), target: '_blank', rel: 'noopener noreferrer', title: 'Faturayı EDM sayfasında açar' }, "EDM'de aç") : null,
        x.durum === 'bildirim' ? btn('Yok say', async () => { await S.guncelle('faturalar', x.id, { durum: 'yok' }); await yenile(); }, 'kucuk') : null,
        x.durum === 'yok' ? btn('Geri al', async () => { await S.guncelle('faturalar', x.id, { durum: 'bildirim' }); await yenile(); }, 'kucuk') : null,
        FI.islenebilir(x) && x.santiye_id ? btn('Cariye işle', () => FI.toplu(santiyeCtx(), [x]), 'kucuk') : null,
        veri.v12Yok ? null : btn('Ayrıntı', () => { faturaDuzen = x.id; ciz(); window.scrollTo(0, 0); }, 'kucuk'),
        x.durum === 'islendi' && x.santiye_id ? btn('Cariye git', () => (x.cari_id ? cariAc(x.cari_id, x.santiye_id) : git('santiye', x.santiye_id, 'cariler')), 'kucuk') : null)]),
    { sayisal: [4], bos: veri.faturalar.length ? 'Bu seçimde fatura yok.' : "Henüz fatura yok. EDM'den gelen postalar alındıkça burada görünür." });

  return [bas,
    el('p', { class: 'soluk' }, "EDM'den gelen her fatura postası burada bir satır açar (tutar postada yoktur). Ay sonunda EDM'den toplu indirdiğiniz dosyayı yükleyince tutarlar okunur, PDF eklenir ve onayınızla cariye işlenir. Bu ekran resmî muhasebe kaydının yerine geçmez."),
    el('div', { class: 'izgara' }, [['Dosya bekliyor', sayi('bildirim')], ['Cariye işlenmedi', sayi('dosya')], ['Cariye işlendi', sayi('islendi')]].map(([a, n]) => kutu(el('div', { class: 'soluk' }, a), el('div', { class: 'sayi' }, String(n))))),
    bekleyen.length ? uyari(Number(bugun.slice(8, 10)) <= 5 && bekleyen[0].ay === gecenAyKodu() ? 'k' : 's_',
      el('b', {}, 'Yüklenmesi beklenen aylar: '), bekleyen.slice(0, 6).map(b => `${ayYazi(b.ay)} (${b.adet})`).join(', '), bekleyen.length > 6 ? ' …' : '', ". EDM'den bu ayların faturalarını toplu indirip aşağıdan yükleyin.") : null,
    faturaPaket ? faturaOnayTablosu() : yukle,
    faturaAyrintiFormu(),
    kutu(el('h2', {}, `Fatura listesi (${liste.length})`), filtreler, topluBagla, topluIsle, listeTablo, liste.length > GOSTER ? el('p', { class: 'soluk' }, `İlk ${GOSTER} fatura gösteriliyor; filtreyle daraltın.`) : null)];
}

function faturaAyrintiFormu() {
  const x = faturaDuzen ? veri.faturalar.find(f => f.id === faturaDuzen) : null;
  if (!x) { faturaDuzen = null; return null; }
  return kutu(el('h2', {}, `Fatura ayrıntısı: ${x.fatura_no} · ${x.karsi_unvan || ''}`), form([
    { ad: 'mal_cinsi', etiket: 'Mal / hizmet cinsi', ipucu: 'Örn. hazır beton C30', oneri: [...new Set(veri.faturalar.map(f => f.mal_cinsi).filter(Boolean))], deger: x.mal_cinsi },
    { ad: 'gib_turu', etiket: 'GİB türü', tip: 'secim', secenek: [['', 'Belirtilmedi'], ...Object.entries(GIB_TURU)], deger: x.gib_turu || '' },
    { ad: 'odeme_durumu', etiket: 'Ödenme durumu', tip: 'secim', secenek: Object.entries(FATURA_ODEME).map(([k, [y]]) => [k, y]), deger: x.odeme_durumu || 'odenmedi' },
    { ad: 'santiye_id', etiket: 'Hangi proje', tip: 'secim', secenek: [['', 'Seçilmedi'], ...veri.santiyeler.map(s => [s.id, s.ad])], deger: x.santiye_id || '' },
    { ad: 'aciklama', etiket: 'Açıklama', deger: x.aciklama },
  ], 'Kaydet', async o => {
    if (x.durum === 'islendi' && (o.santiye_id || null) !== (x.santiye_id || null)) throw new Error('Cariye işlenmiş faturanın projesi buradan değiştirilemez; önce carideki kaydı silin.');
    await S.guncelle('faturalar', x.id, { ...o, santiye_id: o.santiye_id || null }); faturaDuzen = null; await yenile();
  }, btn('Vazgeç', () => { faturaDuzen = null; ciz(); })), FI.isBelgesiKutusu(santiyeCtx(), x, () => { faturaDuzen = null; }), FI.bolmeKutusu(santiyeCtx(), x, () => { faturaDuzen = null; }), FI.teslimKutusu(santiyeCtx(), x));
}

/* ---------- Puantaj ve yemek: kâğıt formların (GI-PNT-01 puantaj, GRM-YMK-01 yemek) karşılığı.
   Hesaplar js/puantaj.js'te; burada yalnız giriş ve gösterim var. Aylık toplamlar saklanmaz, satırlardan hesaplanır. ---------- */
let puantajSec = { sekme: 'gun', ay: '', santiyeId: '', tarih: '', isciDuzen: null, tumu: false };
const yevmiyeYazi = n => (!n ? '' : n === 0.5 ? '½' : String(n).replace('.', ','));
const saatKisa = v => (v ? String(v).slice(0, 5) : '');
const sayiYazi = n => Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 });

function puantajSayfasi() {
  const bas = el('h1', {}, 'Puantaj ve yemek');
  if (veri.v2Yok) return [bas, guncellemeUyarisi()];
  if (veri.v4Yok || veri.v9Yok) return [bas, uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Bu bölüm için Supabase SQL Editor'de supabase/migrations/009_puantaj_yemek.sql bir kez çalıştırılmalı. Mevcut verilere dokunmaz.")];
  const s = puantajSec;
  s.ay ||= gun().slice(0, 7); s.tarih ||= gun();
  if (s.santiyeId && !veri.santiyeler.some(x => x.id === s.santiyeId)) s.santiyeId = '';
  if (!s.santiyeId && veri.santiyeler.length === 1) s.santiyeId = veri.santiyeler[0].id;
  const sekmeler = el('div', { class: 'satir yazdirma-yok' }, [['gun', 'Günlük puantaj'], ['ay', 'Aylık çizelge'], ['yemek', 'Yemek'], ['isci', 'İşçiler']]
    .map(([k, ad]) => btn(ad, () => { s.sekme = k; ciz(); }, s.sekme === k ? 'secili' : null)));
  const santiyeSec = (bosYazi) => kilit ? null : el('select', { onchange: e => { s.santiyeId = e.target.value; ciz(); } },
    [['', bosYazi], ...veri.santiyeler.map(x => [x.id, x.ad])].map(([v, y]) => el('option', { value: v, selected: s.santiyeId === v }, y)));
  const govde = { gun: puantajGunluk, ay: puantajAylik, yemek: yemekSayfasi, isci: isciSayfasi }[s.sekme](santiyeSec);
  return [bas,
    el('p', { class: 'soluk yazdirma-yok' }, 'Puantaj formundaki gibi her gün şantiyede kimin çalıştığını, saatini, fazla mesaisini ve yevmiyesini girin; ay sonunda çizelge ve tutar kendiliğinden çıkar. Yemek sayısı da şantiye ve gün başına girilir, ay toplamı hesaplanır.'),
    veri.santiyeler.length ? null : uyari('s_', 'Önce Şantiyeler sayfasından bir şantiye ekleyin.', ' ', btn('Şantiyelere git', () => git('santiyeler'), 'kucuk')),
    sekmeler, ...[].concat(govde)];
}

function puantajGunluk(santiyeSec) {
  const s = puantajSec;
  const tarihGir = el('input', { type: 'date', value: s.tarih, onchange: e => { if (e.target.value) { s.tarih = e.target.value; ciz(); } } });
  const ust = el('div', { class: 'satir filtre' }, santiyeSec('Şantiye seçin'), tarihGir);
  if (!s.santiyeId) return [ust, kutu(el('span', { class: 'soluk' }, 'Puantaj girmek için şantiye seçin.'))];
  const bugunku = veri.puantaj.filter(p => p.santiye_id === s.santiyeId && p.tarih === s.tarih);
  const isciler = veri.isciler.filter(i => (i.aktif !== false && (s.tumu || !i.santiye_id || i.santiye_id === s.santiyeId)) || bugunku.some(p => p.isci_id === i.id))
    .sort((a, b) => (a.santiye_id === s.santiyeId ? 0 : 1) - (b.santiye_id === s.santiyeId ? 0 : 1) || a.ad.localeCompare(b.ad, 'tr'));
  if (!veri.isciler.length) return [ust, kutu(el('span', { class: 'soluk' }, 'Henüz işçi yok. '), btn('İşçi ekle', () => { s.sekme = 'isci'; ciz(); }, 'kucuk ana'))];

  // İşçinin son girilen saatleri yeni satıra öneri olur
  const son = id => veri.puantaj.filter(p => p.isci_id === id && p.tarih < s.tarih).sort((a, b) => b.tarih.localeCompare(a.tarih))[0];
  const satirlar = isciler.map(i => {
    const p = bugunku.find(x => x.isci_id === i.id), o = p || son(i.id) || {};
    const g = {
      geldi: el('input', { type: 'checkbox', checked: !!p }),
      giris: el('input', { type: 'time', value: saatKisa(o.giris) }),
      cikis: el('input', { type: 'time', value: saatKisa(o.cikis) }),
      saat: el('input', { type: 'number', step: '0.25', min: '0', max: '24', value: p?.saat ?? '', placeholder: 'oto', size: 4 }),
      fazla_mesai: el('input', { type: 'number', step: '0.5', min: '0', max: '24', value: p ? sayiYazi(p.fazla_mesai).replace(',', '.') : '', placeholder: '0', size: 4 }),
      yevmiye: el('select', {}, [['1', '1 (tam gün)'], ['0.5', '½ (yarım gün)'], ['1.5', '1,5'], ['2', '2'], ['0', '0 (gelmedi, ücretsiz)']].map(([v, y]) => el('option', { value: v, selected: String(Number(p?.yevmiye ?? 1)) === v }, y))),
      yapilan_is: el('input', { type: 'text', value: p?.yapilan_is || '', placeholder: 'Örn. iç sıva', size: 16 }),
    };
    for (const k of ['giris', 'cikis', 'saat', 'fazla_mesai', 'yapilan_is']) g[k].addEventListener('input', () => (g.geldi.checked = true));
    g.yevmiye.addEventListener('change', () => (g.geldi.checked = true));
    return { i, g };
  });
  const oku = () => satirlar.map(({ i, g }) => ({ isci_id: i.id, geldi: g.geldi.checked, giris: g.giris.value, cikis: g.cikis.value, saat: g.saat.value, fazla_mesai: g.fazla_mesai.value, yevmiye: g.yevmiye.value, yapilan_is: g.yapilan_is.value.trim(), gunluk_ucret: i.gunluk_ucret ?? null, mesai_ucret: i.mesai_ucret ?? null }));
  const kaydet = async () => {
    const girdi = oku();
    for (const x of girdi.filter(x => x.geldi)) {
      const h = P.dogrulaPuantaj({ ...x, santiye_id: s.santiyeId, tarih: s.tarih, saat: x.saat === '' ? null : x.saat });
      if (h.length) throw new Error(`${veri.isciler.find(i => i.id === x.isci_id)?.ad}: ${h.join(' ')}`);
    }
    const f = P.gunFarki(veri.puantaj, girdi, s.santiyeId, s.tarih);
    if (!f.ekle.length && !f.guncelle.length && !f.sil.length) throw new Error('Değişiklik yok.');
    if (f.sil.length && !confirm(`${f.sil.length} işçinin bu günkü puantajı silinecek (işaret kaldırıldı). Devam edilsin mi?`)) return;
    await S.ekle('puantaj', f.ekle);
    for (const { id, ...y } of f.guncelle) await S.guncelle('puantaj', id, y);
    for (const id of f.sil) await S.sil('puantaj', id);
    await yenile();
  };
  const oz = P.gunOzeti(veri.puantaj, s.tarih, s.santiyeId);
  const gunGit = n => { const d = new Date(s.tarih + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); s.tarih = d.toISOString().slice(0, 10); ciz(); };
  return [ust,
    el('div', { class: 'satir yazdirma-yok' }, btn('‹ Önceki gün', () => gunGit(-1), 'kucuk'), btn('Bugün', () => { s.tarih = bugun; ciz(); }, 'kucuk'), btn('Sonraki gün ›', () => gunGit(1), 'kucuk'),
      el('label', { class: 'onay' }, el('input', { type: 'checkbox', checked: s.tumu, onchange: e => { s.tumu = e.target.checked; ciz(); } }), 'Başka şantiyenin işçilerini de göster')),
    el('h2', {}, `${santiyeAdi(s.santiyeId)} · ${tr(s.tarih)}`),
    el('p', { class: 'soluk' }, 'Çalışanların kutusunu işaretleyin. Saat boş kalırsa giriş ve çıkıştan hesaplanır (mola düşülmez, gerekirse saati elle yazın). Saatler işçinin son girilen gününden önerilir.'),
    el('div', { class: 'tablo puantaj-giris' }, el('table', {},
      el('thead', {}, el('tr', {}, ['Çalıştı', 'Ad soyad', 'Giriş', 'Çıkış', 'Saat', 'Fazla mesai', 'Yevmiye', 'Yapılan iş'].map(b => el('th', {}, b)))),
      el('tbody', {}, satirlar.map(({ i, g }) => el('tr', {}, el('td', {}, g.geldi), el('td', {}, el('b', {}, i.ad), i.kategori ? el('div', { class: 'soluk' }, i.kategori) : null, i.aktif === false ? rozet('Pasif') : null),
        el('td', {}, g.giris), el('td', {}, g.cikis), el('td', {}, g.saat), el('td', {}, g.fazla_mesai), el('td', {}, g.yevmiye), el('td', {}, g.yapilan_is)))))),
    el('div', { class: 'satir' }, btn('Günü kaydet', kaydet, 'ana'), btn('Hepsini işaretle', () => satirlar.forEach(({ g }) => (g.geldi.checked = true)))),
    kutu(el('b', {}, 'Kayıtlı gün özeti: '), `${oz.isci} işçi · ${sayiYazi(oz.saat)} saat · ${sayiYazi(oz.mesai)} saat fazla mesai · ${sayiYazi(oz.yevmiye)} yevmiye`, oz.tutar ? ` · ${tl(oz.tutar / 100)} TL` : '')];
}

function puantajAylik(santiyeSec) {
  const s = puantajSec;
  const ayGir = el('input', { type: 'month', value: s.ay, onchange: e => { if (e.target.value) { s.ay = e.target.value; ciz(); } } });
  const r = P.aylikPuantaj(veri.puantaj, veri.isciler, s.ay, s.santiyeId), gunler = P.ayGunleri(s.ay);
  const ucretsiz = r.satirlar.filter(x => x.ucretsiz);
  const gunToplam = gunler.map((_, j) => r.satirlar.reduce((t, x) => t + (x.gunler[j + 1] || 0), 0));
  const baslik = `${ayYazi(s.ay)} puantajı · ${s.santiyeId ? santiyeAdi(s.santiyeId) : 'tüm şantiyeler'}`;
  return [el('div', { class: 'satir filtre yazdirma-yok' }, santiyeSec('Tüm şantiyeler'), ayGir, btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, baslik), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    el('h2', { class: 'yazdirma-yok' }, baslik),
    el('div', { class: 'izgara' }, [['İşçi', String(r.toplam.isci)], ['Yevmiye (gün)', sayiYazi(r.toplam.yevmiye)], ['Fazla mesai (saat)', sayiYazi(r.toplam.mesai)], ['Tutar (TL)', tl(r.toplam.tutar / 100)]]
      .map(([a, n]) => kutu(el('div', { class: 'soluk' }, a), el('div', { class: 'sayi' }, n)))),
    ucretsiz.length ? uyari('s_', `Ücreti girilmemiş günler var: ${ucretsiz.map(x => `${x.ad} (${x.ucretsiz} gün)`).join(', ')}. Tutar bu günler için eksik; İşçiler sekmesinden ücreti girin.`) : null,
    r.satirlar.length ? el('div', { class: 'tablo cizelge' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', {}, 'Ad soyad'), gunler.map(g => el('th', { class: [0, 6].includes(new Date(g + 'T12:00:00Z').getUTCDay()) ? 's hafta-sonu' : 's' }, String(Number(g.slice(8))))),
        ['Gün', 'Saat', 'Mesai', 'Tutar'].map(b => el('th', { class: 's' }, b)))),
      el('tbody', {}, r.satirlar.map(x => el('tr', {}, el('td', {}, el('b', {}, x.ad), x.kategori ? el('div', { class: 'soluk' }, x.kategori) : null),
        gunler.map((_, j) => el('td', { class: 's' }, yevmiyeYazi(x.gunler[j + 1]))),
        el('td', { class: 's' }, el('b', {}, sayiYazi(x.yevmiye))), el('td', { class: 's' }, sayiYazi(x.saat)), el('td', { class: 's' }, sayiYazi(x.mesai)), el('td', { class: 's' }, tl(x.tutar / 100))))),
      el('tfoot', {}, el('tr', {}, el('td', {}, 'Toplam'), gunToplam.map(n => el('td', { class: 's' }, n ? sayiYazi(n) : '')),
        el('td', { class: 's' }, sayiYazi(r.toplam.yevmiye)), el('td', { class: 's' }, sayiYazi(r.toplam.saat)), el('td', { class: 's' }, sayiYazi(r.toplam.mesai)), el('td', { class: 's' }, tl(r.toplam.tutar / 100))))))
      : kutu(el('span', { class: 'soluk' }, 'Bu ay için puantaj yok.')),
    el('p', { class: 'soluk' }, 'Tutar = yevmiye × günlük ücret + fazla mesai saati × mesai saat ücreti. Ücret, gün girildiği andaki işçi ücretinden alınır; sonradan ücret değişse eski aylar bozulmaz. Bu çizelge bordronun yerine geçmez.'),
    veri.isciler.some(i => i.aylik_ucret && Number(i.ay_gunu || 30) === 30) ? el('p', { class: 'soluk' }, 'Aylık ücretli personelin ücretli pazarları burada görünmez; Personel ay sonu sayfasında eklenir.') : null];
}

function yemekSayfasi(santiyeSec) {
  const s = puantajSec;
  const ayGir = el('input', { type: 'month', value: s.ay, onchange: e => { if (e.target.value) { s.ay = e.target.value; ciz(); } } });
  const r = P.aylikYemek(veri.yemek_kayitlari, veri.puantaj, s.ay, s.santiyeId);
  const son = [...veri.yemek_kayitlari].sort((a, b) => String(b.olusturma || '').localeCompare(String(a.olusturma || '')))[0];
  const girenler = [...new Set(veri.yemek_kayitlari.map(y => y.giren).filter(Boolean))];
  const yemekForm = form([
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: [['', 'Seçin'], ...veri.santiyeler.map(x => [x.id, x.ad])], deger: s.santiyeId || son?.santiye_id || '' },
    { ad: 'tarih', etiket: 'Tarih', tip: 'tarih', zorunlu: true, deger: bugun },
    { ad: 'ogun', etiket: 'Öğün', tip: 'secim', secenek: Object.entries(P.OGUNLER), deger: 'ogle' },
    { ad: 'adet', etiket: 'Yemek sayısı', tip: 'sayi', zorunlu: true },
    { ad: 'birim_fiyat', etiket: 'Birim fiyat (TL, isteğe bağlı)', tip: 'para', deger: son?.birim_fiyat },
    { ad: 'yemekci', etiket: 'Yemekçi (cari, isteğe bağlı)', oneri: veri.cariler.map(c => c.ad), deger: son?.cari_id ? cariAdi(son.cari_id) : '' },
    { ad: 'giren', etiket: 'Sayıyı veren', oneri: girenler, deger: son?.giren || '' },
    { ad: 'aciklama', etiket: 'Açıklama' },
  ], 'Yemek sayısını kaydet', async o => {
    const h = P.dogrulaYemek(o); if (h.length) throw new Error(h.join(' '));
    let cari_id = null;
    if (o.yemekci) { const c = veri.cariler.find(x => sadelestirAd(x.ad) === sadelestirAd(o.yemekci)); if (!c) throw new Error(`"${o.yemekci}" adında cari yok. Şantiyeler sayfasından ekleyin veya boş bırakın.`); cari_id = c.id; }
    const y = { santiye_id: o.santiye_id, tarih: o.tarih, ogun: o.ogun || 'ogle', adet: o.adet, birim_fiyat: o.birim_fiyat, cari_id, giren: o.giren, aciklama: o.aciklama };
    const var_ = veri.yemek_kayitlari.find(x => x.santiye_id === y.santiye_id && x.tarih === y.tarih && x.ogun === y.ogun);
    if (var_) { if (!confirm(`${tr(y.tarih)} ${P.OGUNLER[y.ogun]} için ${var_.adet} kayıtlı. ${y.adet} ile değiştirilsin mi?`)) return; await S.guncelle('yemek_kayitlari', var_.id, y); }
    else await S.ekle('yemek_kayitlari', y);
    s.ay = y.tarih.slice(0, 7); await yenile();
  });
  const baslik = `${ayYazi(s.ay)} yemek dökümü · ${s.santiyeId ? santiyeAdi(s.santiyeId) : 'tüm şantiyeler'}`;
  const ogunVar = k => r.toplam[k] > 0;
  const sutun = ['kahvalti', 'ogle', 'aksam'].filter(k => ogunVar(k) || k === 'ogle');
  const dokum = tablo(['Tarih', ...sutun.map(k => P.OGUNLER[k]), 'Toplam', 'Puantajdaki işçi', 'Tutar (TL)', 'Sayıyı veren', ''],
    r.gunler.map(g => [tr(g.tarih), ...sutun.map(k => g[k] || ''), el('b', {}, String(g.adet)),
      g.isci ? (g.kayit.length && g.adet !== g.isci ? el('span', {}, String(g.isci), ' ', rozet(g.adet > g.isci ? 'fazla' : 'eksik', 's_')) : String(g.isci)) : '',
      g.tutar ? tl(g.tutar / 100) : '', [...new Set(g.kayit.map(k => k.giren).filter(Boolean))].join(', '),
      g.kayit.length ? el('div', { class: 'satir yazdirma-yok' }, g.kayit.map(k => el('button', { type: 'button', class: 'kucuk tehlike', onclick: () => calistir(() => silOnayli('yemek_kayitlari', k.id, `${tr(k.tarih)} ${P.OGUNLER[k.ogun]} yemek kaydı (${k.adet}) silinsin mi?`)) }, `${P.OGUNLER[k.ogun]} sil`)))
        : rozet('Girilmedi', 's_')]),
    { sayisal: [...sutun.map((_, i) => i + 1), sutun.length + 1, sutun.length + 2, sutun.length + 3], bos: 'Bu ay için yemek kaydı yok.',
      alt: ['Toplam', ...sutun.map(k => String(r.toplam[k])), String(r.toplam.adet), '', r.toplam.tutar ? tl(r.toplam.tutar / 100) : '', '', ''] });
  return [el('div', { class: 'satir filtre yazdirma-yok' }, santiyeSec('Tüm şantiyeler'), ayGir, btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    el('details', { class: 'yazdirma-yok', open: true }, el('summary', {}, 'Günün yemek sayısını gir'), kutu(
      el('p', { class: 'soluk' }, 'Aynı gün ve öğün için tekrar girerseniz eski sayının yerine geçer. Birim fiyat girilirse ay sonu tutarı da hesaplanır.'), yemekForm)),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, baslik), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    el('h2', { class: 'yazdirma-yok' }, baslik),
    el('div', { class: 'izgara' }, [['Toplam öğün', String(r.toplam.adet)], ['Tutar (TL)', r.toplam.tutar ? tl(r.toplam.tutar / 100) : '—'], ['Yemek girilmemiş iş günü', String(r.toplam.eksikGun)]]
      .map(([a, n]) => kutu(el('div', { class: 'soluk' }, a), el('div', { class: 'sayi' }, n)))),
    r.toplam.eksikGun ? uyari('s_', `${r.toplam.eksikGun} gün puantajda işçi var ama yemek sayısı girilmemiş. Listede "Girilmedi" yazan günler.`) : null,
    dokum,
    el('p', { class: 'soluk' }, '"Puantajdaki işçi" o gün puantajı girilmiş işçi sayısıdır. Taşeron işçileri puantajda olmayabilir; fark yalnız kontrol içindir.')];
}

function isciSayfasi() {
  const s = puantajSec;
  const d = s.isciDuzen ? veri.isciler.find(x => x.id === s.isciDuzen) : null;
  if (s.isciDuzen && !d) s.isciDuzen = null;
  const kategoriler = [...new Set(['Usta', 'Kalfa', 'Düz işçi', ...veri.isciler.map(i => i.kategori).filter(Boolean)])];
  const isciForm = form([
    { ad: 'ad', etiket: 'Ad soyad', zorunlu: true, deger: d?.ad },
    { ad: 'kategori', etiket: 'Kategori', oneri: kategoriler, deger: d?.kategori },
    ...(veri.v27Yok ? [] : [{ ad: 'bagli', etiket: 'Kime bağlı', tip: 'secim', secenek: [['biz', 'Bize bağlı personel'], ['taseron', 'Taşeronun ekibi']], deger: d?.cari_id && veri.cariler.find(c => c.id === d.cari_id)?.tur !== 'personel' ? 'taseron' : 'biz' },
      { ad: 'sgkli', etiket: 'SGK durumu', tip: 'secim', secenek: [['', 'Belirtilmedi'], ['evet', "SGK'lı"], ['hayir', "SGK'sız"]], deger: d?.sgkli === true ? 'evet' : d?.sgkli === false ? 'hayir' : '' },
      { ad: 'aylik_ucret', etiket: 'Anlaşılan aylık ücret (TL)', tip: 'para', ipucu: 'Yazarsanız günlük kendiliğinden bulunur', deger: d?.aylik_ucret },
      { ad: 'ay_gunu', etiket: 'Aylık ücret kaça bölünsün', tip: 'secim', secenek: Object.entries(AY_GUNLERI).reverse(), deger: String(d?.ay_gunu || 30) }]),
    { ad: 'gunluk_ucret', etiket: 'Günlük ücret / yevmiye (TL)', tip: 'para', ipucu: 'Aylık ücret yoksa yazın', deger: d?.gunluk_ucret },
    { ad: 'mesai_ucret', etiket: 'Fazla mesai saat ücreti (TL)', tip: 'para', deger: d?.mesai_ucret },
    { ad: 'santiye_id', etiket: 'Genelde çalıştığı şantiye', tip: 'secim', secenek: [['', 'Belirtilmedi'], ...veri.santiyeler.map(x => [x.id, x.ad])], deger: d?.santiye_id || s.santiyeId || '' },
    ...(veri.v11Yok ? [] : [{ ad: 'ekip', etiket: 'Taşeronun adı (taşeron ekibiyse)', oneri: taseronlar().map(c => c.ad), deger: d?.cari_id && veri.cariler.find(c => c.id === d.cari_id)?.tur !== 'personel' ? cariAdi(d.cari_id) : '' }]),
    { ad: 'aciklama', etiket: 'Not', deger: d?.aciklama },
  ], d ? 'Değişikliği kaydet' : 'İşçi ekle', async o => {
    if (veri.isciler.some(x => x.id !== d?.id && sadelestirAd(x.ad) === sadelestirAd(o.ad))) throw new Error('Bu adla işçi zaten var.');
    if ((o.gunluk_ucret != null && o.gunluk_ucret < 0) || (o.mesai_ucret != null && o.mesai_ucret < 0)) throw new Error('Ücret eksi olamaz.');
    if (o.aylik_ucret != null && o.aylik_ucret < 0) throw new Error('Ücret eksi olamaz.');
    if (!veri.v27Yok && o.bagli === 'taseron' && !o.ekip) throw new Error('Taşeronun adını yazın.');
    if (Number(o.aylik_ucret) > 0) o.gunluk_ucret = PE.gunlukUcret(o.aylik_ucret, o.ay_gunu);
    const y = { ad: o.ad, kategori: o.kategori, gunluk_ucret: o.gunluk_ucret, mesai_ucret: o.mesai_ucret, santiye_id: o.santiye_id, aciklama: o.aciklama };
    if (!veri.v27Yok) Object.assign(y, { sgkli: o.sgkli === 'evet' ? true : o.sgkli === 'hayir' ? false : null, aylik_ucret: o.aylik_ucret || null, ay_gunu: o.aylik_ucret ? Number(o.ay_gunu) : null });
    if (!veri.v11Yok && !veri.v27Yok && o.bagli === 'biz') y.cari_id = await PE.personelCarisi(santiyeCtx(), o.ad, d, o.kategori);
    else if (!veri.v11Yok) { const ekip = o.ekip ? await cariBul(o.ekip) : null; await cariTurYaz(ekip, 'taseron'); y.cari_id = ekip?.id || null; }
    if (d && (d.cari_id || null) !== (y.cari_id || null) && veri.puantaj.some(p => p.isci_id === d.id) && !confirm(`${d.ad} başka yere bağlanıyor. Geçmiş puantajı da yeni bağlı olduğu yerde sayılır. Devam edilsin mi?`)) return;
    if (d) {
      await S.guncelle('isciler', d.id, y);
      const bos = veri.puantaj.filter(p => p.isci_id === d.id && p.gunluk_ucret == null && sayiOrSifir(p.yevmiye) > 0);
      if (o.gunluk_ucret != null && bos.length && confirm(`${d.ad} için ücreti boş ${bos.length} puantaj günü var. Yeni ücret bu günlere de yazılsın mı?`))
        for (const p of bos) await S.guncelle('puantaj', p.id, { gunluk_ucret: o.gunluk_ucret, mesai_ucret: p.mesai_ucret ?? o.mesai_ucret });
    } else await S.ekle('isciler', { ...y, aktif: true });
    s.isciDuzen = null; await yenile();
  }, d ? btn('Vazgeç', () => { s.isciDuzen = null; ciz(); }) : null);
  const liste = veri.isciler.filter(i => kilitUyar(i) || veri.puantaj.some(p => p.isci_id === i.id && p.santiye_id === kilit)).sort((a, b) => (a.aktif === false) - (b.aktif === false) || a.ad.localeCompare(b.ad, 'tr'));
  return [el('h2', {}, d ? `İşçiyi düzenle: ${d.ad}` : 'Yeni işçi'), kutu(isciForm),
    el('h2', {}, `İşçiler (${liste.filter(i => i.aktif !== false).length} aktif)`),
    tablo(['Ad soyad', 'Kategori', 'Günlük ücret', 'Mesai saat ücreti', 'Şantiye', 'Durum', ''], liste.map(i => [el('span', {}, el('b', {}, i.ad), el('div', { class: 'soluk' }, !i.cari_id || veri.cariler.find(c => c.id === i.cari_id)?.tur === 'personel' ? 'Bize bağlı' : `${cariAdi(i.cari_id)} ekibi`), i.sgkli === true ? rozet("SGK'lı", 'y') : i.sgkli === false ? rozet("SGK'sız", 'k') : null), i.kategori || '—', tl(i.gunluk_ucret), tl(i.mesai_ucret), i.santiye_id ? santiyeAdi(i.santiye_id) : '—',
      i.aktif === false ? rozet('Pasif') : rozet('Aktif', 'y'),
      el('div', { class: 'satir' }, btn('Düzenle', () => { s.isciDuzen = i.id; ciz(); window.scrollTo(0, 0); }, 'kucuk'),
        btn(i.aktif === false ? 'Aktif yap' : 'Pasif yap', async () => { await S.guncelle('isciler', i.id, { aktif: i.aktif === false }); await yenile(); }, 'kucuk'),
        veri.puantaj.some(p => p.isci_id === i.id) ? null : silBtn('isciler', i.id))]),
      { sayisal: [2, 3], bos: 'Henüz işçi yok. Yukarıdan ekleyin.' }),
    el('p', { class: 'soluk' }, 'İşten ayrılan işçiyi silmeyin, pasif yapın; geçmiş puantajı korunur. Puantajı olan işçi silinemez.')];
}
const sayiOrSifir = v => Number(v || 0);

/* ---------- Şantiye muhasebesi (011): ortak gider ve virman, taşeron hakediş + yevmiye, asgari ücret bordrosu, proje kümülatifi.
   Hesaplar js/santiye-hesap.js'te. Asıl kayıt cari_hareketleri'dir; hakediş ve ödenen asgari oraya veritabanı tetikleyicisiyle yansır. ---------- */
let smSec = { santiyeId: '', ay: '', taseronId: '', giderDuzen: null, hakedisDuzen: null, bordroDuzen: null };
const OTO_KAYNAK = { hakedis: 'Hakedişten', bordro: 'Asgari bordrodan', yevmiye: 'Puantajdan', cek: 'Çek kaydından', ciro: 'Ciro edilen çekten', daire: 'Daire satışından', taksit: 'Taksitten', banka: 'Banka hareketinden', tesellum: 'Tesellümden', yd: 'Yapı denetimden', abonelik: 'Sabit ödemeden' };
const KAYNAK_SAYFA = { hakedis: 'taseron', yevmiye: 'taseron', bordro: 'bordro', cek: 'cekler', ciro: 'cekler', daire: 'daireler', taksit: 'daireler', banka: 'bankaDagitim', tesellum: 'tesellum', yd: 'yapiDenetim', abonelik: 'aylik' };
const otoKaynak = k => OTO_KAYNAK[String(k || '').split(':')[0]] || null;
const ayinSonGunu = ay => { const [y, m] = ay.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const odeyenOnerileri = () => [...new Set([SH.GERMBA, ...veri.cariler.filter(c => c.tur === 'ortak').map(c => c.ad), ...veri.cari_hareketleri.map(h => h.odeyen).filter(Boolean)])];
const taseronlar = () => veri.cariler.filter(c => c.tur === 'taseron').sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));

function smEngel(baslik) {
  const bas = el('h1', {}, baslik);
  if (veri.v2Yok) return [bas, guncellemeUyarisi()];
  if (veri.v4Yok || veri.v9Yok || veri.v11Yok) return [bas, uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Bu bölüm için Supabase SQL Editor'de supabase/migrations/011_asama1.sql bir kez çalıştırılmalı. Mevcut verilere dokunmaz.")];
  if (!veri.santiyeler.length) return [bas, uyari('s_', 'Önce Şantiyeler sayfasından bir şantiye ekleyin.', ' ', btn('Şantiyelere git', () => git('santiyeler'), 'kucuk'))];
  const s = smSec;
  if (s.santiyeId && !veri.santiyeler.some(x => x.id === s.santiyeId)) s.santiyeId = '';
  if (!s.santiyeId && veri.santiyeler.length === 1) s.santiyeId = veri.santiyeler[0].id;
  return null;
}
const smSantiyeSec = (bos = 'Tüm şantiyeler') => kilit ? null : el('select', { onchange: e => { smSec.santiyeId = e.target.value; ciz(); } },
  [['', bos], ...veri.santiyeler.map(x => [x.id, x.ad])].map(([v, y]) => el('option', { value: v, selected: smSec.santiyeId === v }, y)));
const smAySec = () => el('span', { class: 'satir' }, el('input', { type: 'month', value: smSec.ay, onchange: e => { smSec.ay = e.target.value; ciz(); } }),
  smSec.ay ? btn('Tüm aylar', () => { smSec.ay = ''; ciz(); }, 'kucuk') : el('span', { class: 'soluk' }, 'tüm aylar'));
const dagilimTablo = (baslik, l) => el('div', {}, el('h3', {}, baslik), tablo([baslik, 'Tutar (TL)'], l.map(x => [x.ad, tl(x.tutar)]), { sayisal: [1], bos: '—' }));
async function cariTurYaz(cari, tur) { if (cari && !cari.tur) await S.guncelle('cariler', cari.id, { tur }); }

/* --- Ortak gider ve virman --- */
function ortakGiderSayfasi() {
  const e = smEngel('Ortak gider'); if (e) return e;
  const s = smSec;
  const d = s.giderDuzen ? veri.cari_hareketleri.find(x => x.id === s.giderDuzen) : null;
  if (s.giderDuzen && !d) s.giderDuzen = null;
  const giderForm = form([
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: [['', 'Seçin'], ...veri.santiyeler.map(x => [x.id, x.ad])], deger: d?.santiye_id || s.santiyeId },
    { ad: 'tarih', etiket: 'Tarih', tip: 'tarih', zorunlu: true, deger: d?.tarih || gun() },
    { ad: 'kategori', etiket: 'Gider kalemi', zorunlu: true, oneri: [...new Set([...SH.GIDER_KATEGORILERI, ...veri.cari_hareketleri.map(h => h.kategori).filter(k => k && !['Hakediş', 'Yevmiye', 'Asgari ücret'].includes(k))])], deger: d?.kategori },
    { ad: 'cari_ad', etiket: 'Kime ödendi (firma / kişi)', zorunlu: true, ipucu: 'Örn. Opet, Koçtaş, lokanta', oneri: veri.cariler.map(x => x.ad).sort((a, b) => a.localeCompare(b, 'tr')), deger: d ? cariAdi(d.cari_id) : '' },
    { ad: 'tutar', etiket: 'Tutar (TL)', tip: 'para', zorunlu: true, deger: d?.tutar },
    { ad: 'tur', etiket: 'Ödendi mi?', tip: 'secim', secenek: [['pesin', 'Ödendi (peşin)'], ['borc', 'Veresiye (sonra ödenecek)']], deger: d?.tur === 'borc' ? 'borc' : 'pesin' },
    { ad: 'odeyen', etiket: 'Kim ödedi', oneri: odeyenOnerileri(), deger: d?.odeyen || SH.GERMBA, ipucu: 'Germba dışındaysa virman sayılır' },
    { ad: 'odeme_turu', etiket: 'Ödeme şekli', tip: 'secim', secenek: [['', 'Belirtilmedi'], ...Object.entries(SH.ODEME_TURLERI)], deger: d?.odeme_turu || '' },
    { ad: 'fatura_turu', etiket: 'Fatura türü', tip: 'secim', secenek: [['', 'Seçin'], ...Object.entries(SH.FATURA_TURLERI)], deger: d?.fatura_turu || '' },
    { ad: 'blok', etiket: 'Blok (varsa)', ipucu: 'Örn. A blok', deger: d?.blok },
    { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
    ...(veri.v13Yok ? [] : [
      { ad: 'kdv_orani', etiket: 'KDV oranı (masraf listesi için)', tip: 'secim', secenek: [['', 'Girilmedi'], ...IH.KDV_ORANLARI.map(k => [String(k), `%${k}`])], deger: d?.kdv_orani != null ? String(d.kdv_orani) : '' },
      { ad: 'belge_no', etiket: 'Fiş / fatura no', deger: d?.belge_no },
      { ad: 'litre', etiket: 'Litre (yakıtta)', tip: 'para', deger: d?.litre },
      { ad: 'plaka', etiket: 'Plaka (yakıtta)', deger: d?.plaka },
    ]),
  ], d ? 'Değişikliği kaydet' : 'Gideri kaydet', async o => {
    if (!o.santiye_id) throw new Error('Şantiye seçin.');
    if (!(o.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
    const cari = await cariBul(o.cari_ad); await cariTurYaz(cari, 'tedarikci');
    const y = { santiye_id: o.santiye_id, cari_id: cari.id, tarih: o.tarih, tur: o.tur, tutar: o.tutar, kategori: o.kategori, odeyen: o.odeyen || SH.GERMBA, odeme_turu: o.odeme_turu, fatura_turu: o.fatura_turu, blok: o.blok, aciklama: o.aciklama || o.kategori };
    if (!veri.v13Yok) {
      if (o.fatura_turu === 'gayri_resmi' && o.kdv_orani) throw new Error('Gayri resmi kayıtta KDV oranı olmaz; masraf listesine girmez.');
      Object.assign(y, { kdv_orani: o.kdv_orani === null || o.kdv_orani === '' ? null : Number(o.kdv_orani), belge_no: o.belge_no, litre: o.litre || null, plaka: o.plaka ? o.plaka.toLocaleUpperCase('tr').replace(/\s+/g, '') : null });
    }
    if (d) await S.guncelle('cari_hareketleri', d.id, altaYonlendir(y)); else await S.ekle('cari_hareketleri', altaYonlendir(y));
    s.giderDuzen = null; await yenile();
  }, d ? btn('Vazgeç', () => { s.giderDuzen = null; ciz(); }) : null);

  const donemYili = s.ay || butunYillar ? '' : String(yil);
  const o = SH.ortakGider(veri.cari_hareketleri, { santiyeId: s.santiyeId, ay: s.ay, yil: donemYili });
  const vir = SH.virmanlar(veri.cari_hareketleri, { santiyeId: s.santiyeId });
  const satirlar = [...o.satirlar].sort((a, b) => b.tarih.localeCompare(a.tarih));
  const baslik = `Ortak gider · ${s.santiyeId ? santiyeAdi(s.santiyeId) : 'tüm şantiyeler'} · ${s.ay ? ayYazi(s.ay) : donemYili || 'tüm yıllar'}`;
  return [el('h1', {}, 'Ortak gider'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Şantiyenin yakıt, yemek, nalbur gibi ortak giderlerini buraya girin. Her kayıt ilgili firmanın carisine de yazılır. "Kim ödedi" Germba değilse (örneğin ortak veya şantiye şefi cebinden ödediyse) virman sayılır ve aşağıda kişi başına toplanır. Gayri resmi kayıtlar kümülatife girer, resmi raporlara girmez.'),
    el('h2', { class: 'yazdirma-yok' }, d ? 'Gideri düzenle' : 'Yeni gider'), el('div', { class: 'yazdirma-yok' }, kutu(giderForm)),
    el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec(), smAySec(), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, baslik), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    el('h2', { class: 'yazdirma-yok' }, baslik),
    el('div', { class: 'izgara' }, [['Toplam gider', o.toplam], ['Resmi faturalı', o.resmi], ['Gayri resmi / slip / belirtilmemiş', o.resmiDisi]].map(([a, t]) => kutu(el('div', { class: 'soluk' }, a), el('b', {}, tl(t) + ' TL')))),
    el('div', { class: 'izgara' }, dagilimTablo('Gider kalemi', o.kategori), dagilimTablo('Kim ödedi', o.odeyen), dagilimTablo('Blok', o.blok), dagilimTablo('Fatura türü', o.faturaTuru)),
    s.ay ? null : dagilimTablo('Ay', o.aylik),
    el('h2', {}, 'Virman: Germba adına ödeme yapanlar'),
    el('p', { class: 'soluk' }, 'Bu kişiler Germba yerine ödeme yapmış; Germba onlara bu tutarı borçlu. İade edince carisine ödeme olarak girin.'),
    tablo(['Kişi', 'Ödeme sayısı', 'Son ödeme', 'Toplam (TL)'], vir.map(x => [el('b', {}, x.kisi), String(x.adet), tr(x.son), tl(x.tutar)]), { sayisal: [1, 3], bos: 'Germba dışında ödeme yapan yok.' }),
    el('h2', {}, `Gider kayıtları (${satirlar.length})`),
    tablo(['Tarih', 'Şantiye', 'Kalem', 'Kime', 'Kim ödedi', 'Fatura', 'Tutar', ''], satirlar.map(h => () => [tr(h.tarih), santiyeAdi(h.santiye_id), h.kategori + (h.blok ? ` · ${h.blok}` : ''), cariAdi(h.cari_id),
      SH.germbaMi(h.odeyen) ? SH.GERMBA : rozet(h.odeyen, 's_'), h.fatura_turu ? SH.FATURA_TURLERI[h.fatura_turu] : rozet('Seçilmedi', 'k'), tl(h.tutar) + (h.tur === 'borc' ? ' (veresiye)' : ''),
      h.kaynak ? el('div', { class: 'satir yazdirma-yok' }, rozet(otoKaynak(h.kaynak) || 'Otomatik'), btn('Kaynağına git', () => git(KAYNAK_SAYFA[h.kaynak.split(':')[0]] || 'ortakGider'), 'kucuk'))
        : el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', () => { s.giderDuzen = h.id; ciz(); window.scrollTo(0, 0); }, 'kucuk'), silBtn('cari_hareketleri', h.id))]),
      { sayisal: [6], bos: 'Bu seçimde gider kaydı yok.', alt: ['Toplam', '', '', '', '', '', tl(o.toplam), ''] })];
}

/* --- Taşeron hakediş ve yevmiye --- */
function taseronSayfasi() {
  const e = smEngel('Taşeron hakediş ve yevmiye'); if (e) return e;
  const s = smSec, tlar = taseronlar();
  if (s.taseronId && !veri.cariler.some(c => c.id === s.taseronId)) s.taseronId = '';
  const d = s.hakedisDuzen ? veri.hakedisler.find(x => x.id === s.hakedisDuzen) : null;
  if (s.hakedisDuzen && !d) s.hakedisDuzen = null;
  const hForm = form([
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: [['', 'Seçin'], ...veri.santiyeler.map(x => [x.id, x.ad])], deger: d?.santiye_id || s.santiyeId },
    { ad: 'cari_ad', etiket: 'Taşeron', zorunlu: true, oneri: (tlar.length ? tlar : veri.cariler).map(c => c.ad), deger: d ? cariAdi(d.cari_id) : s.taseronId ? cariAdi(s.taseronId) : '' },
    { ad: 'tarih', etiket: 'Hakediş tarihi', tip: 'tarih', zorunlu: true, deger: d?.tarih || gun() },
    { ad: 'kalem', etiket: 'Yapılan iş (kalem)', zorunlu: true, ipucu: 'Örn. İç sıva, seramik, kaba inşaat', oneri: [...new Set(veri.hakedisler.map(h => h.kalem))], deger: d?.kalem },
    { ad: 'blok', etiket: 'Blok / kat', deger: d?.blok },
    { ad: 'birim', etiket: 'Birim', tip: 'secim', secenek: Object.entries(SH.BIRIMLER), deger: d?.birim || 'm2' },
    { ad: 'metraj', etiket: 'Metraj (miktar)', tip: 'para', zorunlu: true, deger: d?.metraj },
    { ad: 'birim_fiyat', etiket: 'Birim fiyat (TL)', tip: 'para', zorunlu: true, deger: d?.birim_fiyat },
    ...(veri.v19Yok ? [] : [{ ad: 'teminat_orani', etiket: 'Tutulan teminat (%)', tip: 'para', ipucu: 'Örn. 10; yoksa boş', deger: d?.teminat_orani }]),
    { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
  ], d ? 'Değişikliği kaydet' : 'Hakedişi kaydet', async o => {
    const cari = o.cari_ad ? await cariBul(o.cari_ad) : null;
    const y = { santiye_id: o.santiye_id, cari_id: cari?.id, tarih: o.tarih, donem: o.tarih?.slice(0, 7), kalem: o.kalem, blok: o.blok, birim: o.birim, metraj: o.metraj, birim_fiyat: o.birim_fiyat, aciklama: o.aciklama, ...(veri.v19Yok ? {} : { teminat_orani: o.teminat_orani || null }) };
    const h = SH.dogrulaHakedis(y); if (h.length) throw new Error(h.join(' '));
    if (!confirm(`${o.kalem}: ${String(o.metraj).replace('.', ',')} ${SH.BIRIMLER[o.birim]} × ${tl(o.birim_fiyat)} TL = ${tl(SH.hakedisTutari(y) / 100)} TL. ${cari.ad} carisine iş olarak yazılsın mı?`)) return;
    await cariTurYaz(cari, 'taseron');
    if (d) await S.guncelle('hakedisler', d.id, altaYonlendir(y)); else await S.ekle('hakedisler', altaYonlendir(y));
    s.hakedisDuzen = null; s.taseronId = cari.id; await yenile();
  }, d ? btn('Vazgeç', () => { s.hakedisDuzen = null; ciz(); }) : null);

  const tSec = el('select', { onchange: ev => { s.taseronId = ev.target.value; ciz(); } },
    [['', 'Tüm taşeronlar'], ...tlar.map(c => [c.id, c.ad])].map(([v, y]) => el('option', { value: v, selected: s.taseronId === v }, y)));
  const hk = veri.hakedisler.filter(h => (!s.santiyeId || h.santiye_id === s.santiyeId) && (!s.taseronId || h.cari_id === s.taseronId)).sort((a, b) => b.tarih.localeCompare(a.tarih));
  const hkTop = hk.reduce((t, h) => t + SH.hakedisTutari(h), 0);

  // Yevmiye: taşeron ekibindeki işçilerin bitmiş aylardaki puantajı
  const islenecek = SH.islenecekYevmiyeler(veri.puantaj, veri.isciler, veri.cari_hareketleri, { bugun, cariler: veri.cariler })
    .filter(x => !x.personel && (!s.santiyeId || x.santiyeId === s.santiyeId) && (!s.taseronId || x.cariId === s.taseronId));
  const secilen = veri.cariler.find(c => c.id === s.taseronId), ekip = secilen ? veri.isciler.filter(i => i.cari_id === secilen.id && i.aktif !== false) : [], asgariler = secilen ? ekipAsgari(veri.bordro, { cariId: secilen.id, santiyeId: s.santiyeId }) : [];
  const yevmiyeIsle = async x => {
    const oz = SH.yevmiyeOzet(veri.puantaj, veri.isciler, { cariId: x.cariId, santiyeId: x.santiyeId, ay: x.ay });
    const y = { santiye_id: x.santiyeId, cari_id: x.cariId, tarih: ayinSonGunu(x.ay), tur: 'borc', tutar: x.tutar, kategori: 'Yevmiye', kaynak: SH.yevmiyeKaynak(x.santiyeId, x.cariId, x.ay),
      aciklama: `Yevmiye ${ayYazi(x.ay)}: ${sayiYazi(oz.gun)} gün, ${oz.isci} işçi (puantajdan)` };
    if (x.hareketId) await S.guncelle('cari_hareketleri', x.hareketId, { tutar: y.tutar, aciklama: y.aciklama }); else await S.ekle('cari_hareketleri', altaYonlendir(y));
  };
  const ekipSayisi = id => veri.isciler.filter(i => i.cari_id === id && i.aktif !== false).length;
  const ozet = s.taseronId ? SH.taseronOzet(veri.cari_hareketleri, { cariId: s.taseronId, santiyeId: s.santiyeId }) : null;

  return [el('h1', {}, 'Taşeron hakediş ve yevmiye'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Metrajlı işleri (m², mtül, adet, götürü) hakediş olarak girin; tutar metraj × birim fiyattan hesaplanır ve taşeronun carisine iş olarak kendiliğinden yazılır. Taşeron götürü çalışıyorsa ekibinin puantajı borç yazılmaz, iş hakedişin içindedir. Yevmiyeyle çalışıyorsa taşeronu seçip "Yevmiye" deyin; ay bitince ekibinin puantajı burada tek tuşla işlenir. Bize bağlı personel için Personel ay sonu sayfasını kullanın. Taşeron adına yatırılan asgari ücret Asgari bordro sayfasından ödendi işaretlenince carisinden düşer.'),
    el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec(), tSec, btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    ozet ? [el('h2', {}, `${cariAdi(s.taseronId)} · ${s.santiyeId ? santiyeAdi(s.santiyeId) : 'tüm şantiyeler'}`),
      el('div', { class: 'izgara' }, [['Hakediş', ozet.hakedis], ['Yevmiye', ozet.yevmiye], ['Diğer iş / mal', ozet.digerBorc], ['Ödenen asgari', ozet.asgari], ['Diğer ödemeler', ozet.odeme], ['Kalan', ozet.kalan]]
        .map(([a, t]) => kutu(el('div', { class: 'soluk' }, a), el('b', {}, tl(t) + ' TL')))),
      el('p', { class: 'soluk' }, 'Kalan = hakediş − bizim yatırdığımız asgariler − avans ve ödemeler. İşçinin asgari dışındaki parasını taşeron kendi öder; o para burada görünmez.'),
      veri.v27Yok || secilen?.tur !== 'taseron' ? null : el('div', { class: 'satir filtre yazdirma-yok' }, el('label', {}, 'Nasıl çalışıyor', el('select', { onchange: ev => calistir(async () => { await S.guncelle('cariler', secilen.id, { calisma: ev.target.value }); await yenile(); }) },
        [['goturu', 'Götürü / metraj (ekibin puantajı borç yazılmaz)'], ['yevmiye', 'Yevmiye (ekibin puantajı borç yazılır)']].map(([v, y]) => el('option', { value: v, selected: (secilen.calisma || 'goturu') === v }, y))))),
      el('h2', {}, `Ekibi (${ekipSayisi(s.taseronId)} aktif işçi)`),
      tablo(['İşçi', 'İş', 'SGK'], ekip.map(i => [i.ad, i.kategori || '—', i.sgkli === true ? rozet("SGK'lı", 'y') : i.sgkli === false ? rozet("SGK'sız", 'k') : rozet('Belirtilmedi', 's_')]), { bos: "Ekibi Puantaj ve yemek > İşçiler'den ekleyin; asgari bordrosu tek tuşla hazırlanır." }),
      ekip.some(i => i.sgkli === false) ? uyari('s_', 'Taşeronun SGK\'sız işçisinden asıl işveren olarak siz de sorumlu tutulabilirsiniz. Son hakedişi ödemeden önce işe girişlerini isteyin.') : null,
      asgariler.length ? tablo(['Ay', 'Kişi', 'Ödenen asgari (hakedişten düştü)', 'Ödenecek'], asgariler.map(a => [ayYazi(a.ay), String(a.kisi), tl(a.odenen), tl(a.bekleyen)]), { sayisal: [1, 2, 3] }) : null] : null,
    el('h2', { class: 'yazdirma-yok' }, d ? 'Hakedişi düzenle' : 'Yeni hakediş'), el('div', { class: 'yazdirma-yok' }, kutu(hForm)),
    el('h2', {}, 'Yevmiyeyi cariye işle'),
    islenecek.length ? tablo(['Ay', 'Şantiye', 'Taşeron', 'Puantaj tutarı', 'Cariye işlenen', ''], islenecek.map(x => [ayYazi(x.ay), santiyeAdi(x.santiyeId), cariAdi(x.cariId), tl(x.tutar), x.islenen == null ? '—' : tl(x.islenen),
      btn(x.islenen == null ? 'Cariye işle' : 'Tutarı güncelle', async () => { await yevmiyeIsle(x); await yenile(); }, 'kucuk ana')]), { sayisal: [3, 4] })
      : kutu(el('span', { class: 'soluk' }, 'İşlenecek yevmiye yok. Bitmiş aylardaki taşeron puantajları cariye işlenmiş.')),
    islenecek.length > 1 ? btn(`Hepsini işle (${islenecek.length})`, async () => { for (const x of islenecek) await yevmiyeIsle(x); await yenile(); }) : null,
    el('h2', {}, `Hakedişler (${hk.length})`),
    tablo(['Tarih', 'Şantiye', 'Taşeron', 'İş', 'Metraj', 'Birim fiyat', 'Tutar', ''], hk.map(h => [tr(h.tarih), santiyeAdi(h.santiye_id), cariAdi(h.cari_id), h.kalem + (h.blok ? ` · ${h.blok}` : ''),
      `${sayiYazi(h.metraj)} ${SH.BIRIMLER[h.birim] || ''}`, tl(h.birim_fiyat), tl(SH.hakedisTutari(h) / 100),
      el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', () => { s.hakedisDuzen = h.id; ciz(); window.scrollTo(0, 0); }, 'kucuk'),
        btn('Sil', () => silOnayli('hakedisler', h.id, 'Hakediş silinsin mi? Carideki karşılığı da silinir.'), 'kucuk tehlike'))]),
      { sayisal: [4, 5, 6], bos: 'Bu seçimde hakediş yok.', alt: ['Toplam', '', '', '', '', '', tl(hkTop / 100), ''] })];
}

/* --- Asgari ücret bordrosu --- */
function bordroSayfasi() {
  const e = smEngel('Asgari ücret bordrosu'); if (e) return e;
  const s = smSec; s.ay ||= gun().slice(0, 7);
  const d = s.bordroDuzen ? veri.bordro.find(x => x.id === s.bordroDuzen) : null;
  if (s.bordroDuzen && !d) s.bordroDuzen = null;
  const oncekiAd = [...new Set(veri.bordro.map(b => b.ad))];
  const bForm = form([
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: [['', 'Seçin'], ...veri.santiyeler.map(x => [x.id, x.ad])], deger: d?.santiye_id || s.santiyeId },
    { ad: 'ay', tip: 'ay', etiket: 'Ay', zorunlu: true, deger: d?.ay || s.ay, ipucu: '11.2026 veya Kasım 2026' },
    { ad: 'ad', etiket: 'Ad soyad', zorunlu: true, oneri: oncekiAd, deger: d?.ad },
    { ad: 'brans', etiket: 'Branş', ipucu: 'Örn. Sıvacı', deger: d?.brans },
    { ad: 'cari_ad', etiket: 'Kimin carisinden düşülür (taşeron veya personelin kendisi)', oneri: veri.cariler.filter(c => c.tur === 'taseron' || c.tur === 'personel').map(c => c.ad), deger: d?.cari_id ? cariAdi(d.cari_id) : s.taseronId ? cariAdi(s.taseronId) : '' },
    { ad: 'giris', etiket: 'İşe giriş', tip: 'tarih', deger: d?.giris },
    { ad: 'cikis', etiket: 'İşten çıkış', tip: 'tarih', deger: d?.cikis },
    { ad: 'asgari_tutar', etiket: 'Yatan asgari ücret (TL)', tip: 'para', zorunlu: true, deger: d?.asgari_tutar },
    { ad: 'sgk_gun', etiket: 'SGK gün', tip: 'sayi', deger: d?.sgk_gun ?? 30 },
    { ad: 'sgk_tutar', etiket: 'SGK primi (TL)', tip: 'para', deger: d?.sgk_tutar },
    { ad: 'odeyen', etiket: 'Kim ödedi', oneri: odeyenOnerileri(), deger: d?.odeyen || SH.GERMBA },
    { ad: 'durum', etiket: 'Durum', tip: 'secim', secenek: [['bekliyor', 'Ödenecek'], ['odendi', 'Ödendi']], deger: d?.durum || 'bekliyor' },
    { ad: 'odeme_tarihi', etiket: 'Ödeme tarihi', tip: 'tarih', deger: d?.odeme_tarihi },
    { ad: 'aciklama', etiket: 'Not', deger: d?.aciklama },
  ], d ? 'Değişikliği kaydet' : 'Bordroya ekle', async o => {
    const cari = o.cari_ad ? await cariBul(o.cari_ad) : null;
    const y = { santiye_id: o.santiye_id, cari_id: cari?.id || null, ay: o.ay, ad: o.ad, brans: o.brans, giris: o.giris, cikis: o.cikis, asgari_tutar: o.asgari_tutar, sgk_gun: o.sgk_gun, sgk_tutar: o.sgk_tutar, odeyen: o.odeyen || SH.GERMBA, durum: o.durum, odeme_tarihi: o.odeme_tarihi, aciklama: o.aciklama };
    if (y.durum === 'odendi' && !y.odeme_tarihi) y.odeme_tarihi = bugun;
    const h = SH.dogrulaBordro(y); if (h.length) throw new Error(h.join(' '));
    if (y.durum === 'odendi' && !cari && !confirm('Cari seçilmedi; bu ödeme hiçbir cariden düşülmeyecek. Devam edilsin mi?')) return;
    await cariTurYaz(cari, 'taseron');
    if (d) await S.guncelle('bordro', d.id, altaYonlendir(y)); else await S.ekle('bordro', altaYonlendir(y));
    s.bordroDuzen = null; s.ay = y.ay; await yenile();
  }, d ? btn('Vazgeç', () => { s.bordroDuzen = null; ciz(); }) : null);

  const l = veri.bordro.filter(b => b.ay === s.ay && (!s.santiyeId || b.santiye_id === s.santiyeId)).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  const oz = SH.bordroOzet(veri.bordro, { santiyeId: s.santiyeId, ay: s.ay });
  const oncekiAy = (() => { const [y, m] = s.ay.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; })();
  const kopyalanacak = veri.bordro.filter(b => b.ay === oncekiAy && (!s.santiyeId || b.santiye_id === s.santiyeId) && !b.cikis && !l.some(x => x.ad === b.ad && x.santiye_id === b.santiye_id));
  const baslik = `${ayYazi(s.ay)} asgari ücret bordrosu · ${s.santiyeId ? santiyeAdi(s.santiyeId) : 'tüm şantiyeler'}`;
  return [el('h1', {}, 'Asgari ücret bordrosu'),
    el('p', { class: 'soluk yazdirma-yok' }, 'SGK\'lı çalışanların asgari ücretini ve primini aylık takip edin. "Ödendi" işaretlenince tutar taşeronun işçisinde taşeronun hakedişinden, bize bağlı personelde kişinin kendi hakedişinden kendiliğinden düşer; geri alınırsa kayıt da silinir. Kimlik ve banka numarası burada tutulmaz.'),
    el('h2', { class: 'yazdirma-yok' }, d ? `Düzenle: ${d.ad}` : 'Yeni kişi'), el('div', { class: 'yazdirma-yok' }, kutu(bForm)),
    el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec(), el('input', { type: 'month', value: s.ay, onchange: ev => { if (ev.target.value) { s.ay = ev.target.value; ciz(); } } }), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana'),
      kopyalanacak.length ? btn(`${ayYazi(oncekiAy)} listesini kopyala (${kopyalanacak.length} kişi)`, async () => {
        await S.ekle('bordro', kopyalanacak.map(b => ({ santiye_id: b.santiye_id, cari_id: b.cari_id, ay: s.ay, ad: b.ad, brans: b.brans, giris: b.giris, asgari_tutar: b.asgari_tutar, sgk_gun: b.sgk_gun, sgk_tutar: b.sgk_tutar, odeyen: b.odeyen, durum: 'bekliyor', ...(b.alt_cari_id ? { alt_cari_id: b.alt_cari_id } : {}) })));
        await yenile(); }) : null),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, baslik), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    el('h2', { class: 'yazdirma-yok' }, baslik),
    el('div', { class: 'izgara' }, [['Kişi', String(oz.kisi)], ['Asgari toplamı', tl(oz.asgari) + ' TL'], ['Ödenen', tl(oz.odenen) + ' TL'], ['Ödenecek', tl(oz.bekleyen) + ' TL'], ['SGK primi', tl(oz.sgk) + ' TL'], ['Günlük SGK maliyeti', oz.gunlukSgk == null ? '—' : tl(oz.gunlukSgk) + ' TL']]
      .map(([a, t]) => kutu(el('div', { class: 'soluk' }, a), el('b', {}, t)))),
    tablo(['Ad soyad', 'Branş', 'Düşülen cari', 'Giriş / çıkış', 'SGK gün', 'Asgari', 'SGK primi', 'Durum', ''], l.map(b => [el('b', {}, b.ad), b.brans || '—', b.cari_id ? cariAdi(b.cari_id) : '—',
      `${tr(b.giris)}${b.cikis ? ' → ' + tr(b.cikis) : ''}`, b.sgk_gun ?? '—', tl(b.asgari_tutar), tl(b.sgk_tutar),
      b.durum === 'odendi' ? rozet(`Ödendi ${tr(b.odeme_tarihi)}`, 'y') : rozet('Ödenecek', 's_'),
      el('div', { class: 'satir yazdirma-yok' },
        b.durum === 'odendi' ? btn('Geri al', async () => { await S.guncelle('bordro', b.id, { durum: 'bekliyor', odeme_tarihi: null }); await yenile(); }, 'kucuk')
          : btn('Ödendi', async () => { if (!b.cari_id && !confirm('Cari seçilmemiş; ödeme hiçbir cariden düşülmeyecek. Devam?')) return; await S.guncelle('bordro', b.id, { durum: 'odendi', odeme_tarihi: bugun }); await yenile(); }, 'kucuk ana'),
        btn('Düzenle', () => { s.bordroDuzen = b.id; ciz(); window.scrollTo(0, 0); }, 'kucuk'), silBtn('bordro', b.id))]),
      { sayisal: [4, 5, 6], bos: 'Bu ay için bordro yok. Yukarıdan ekleyin veya geçen ayın listesini kopyalayın.', alt: ['Toplam', '', '', '', String(oz.sgkGun), tl(oz.asgari), tl(oz.sgk), '', ''] })];
}

/* --- Proje kümülatifi: cari başına iş/mal, ödenen, kalan --- */
function kumulatifSayfasi() {
  const e = smEngel('Proje kümülatifi'); if (e) return e;
  const s = smSec;
  const k = SH.projeKumulatif(veri.cari_hareketleri, veri.cariler, s.santiyeId);
  const turSec = c => el('select', { class: 'yazdirma-yok', onclick: ev => ev.stopPropagation(), onchange: ev => calistir(async () => { await S.guncelle('cariler', c.cariId, { tur: ev.target.value || null }); await yenile(); }) },
    [['', 'Tür seçin'], ...Object.entries(SH.CARI_TURLERI)].map(([v, y]) => el('option', { value: v, selected: (c.tur || '') === v }, y)));
  const gruplar = Object.keys(SH.CARI_TURLERI).map(t => ({ t, l: k.satir.filter(x => x.tur === t) })).filter(g => g.l.length);
  const turAra = gruplar.map(g => [SH.CARI_TURLERI[g.t], g.l.reduce((a, x) => a + Math.round(x.borc * 100), 0) / 100, g.l.reduce((a, x) => a + Math.round(x.kalan * 100), 0) / 100]);
  const baslik = `Proje kümülatifi · ${s.santiyeId ? santiyeAdi(s.santiyeId) : 'tüm şantiyeler'}`;
  return [el('h1', {}, 'Proje kümülatifi'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Şantiyedeki her carinin toplam iş/mal tutarı, ödenen ve kalan borcu. Gayri resmi ödemeler kümülatife dahildir, ayrıca gösterilir. Cari türünü (taşeron, tedarikçi, ortak…) buradan seçebilirsiniz; ara toplamlar türe göre çıkar. Kart harcamaları ve faiz payı burada yoktur, onlar Şantiyeler ve cariler sayfasındaki kümülatiftedir.'),
    el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec(), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, baslik), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    el('h2', { class: 'yazdirma-yok' }, baslik),
    el('div', { class: 'izgara' }, [['Toplam iş / mal', k.toplam.borc], ['Ödenen', k.toplam.odeme], ['Kalan borç', k.toplam.kalan], ['Gayri resmi ödeme', k.toplam.gayriResmi]].map(([a, t]) => kutu(el('div', { class: 'soluk' }, a), el('b', {}, tl(t) + ' TL')))),
    turAra.length ? tablo(['Cari türü', 'İş / mal', 'Kalan'], turAra.map(([a, b, c]) => [a, tl(b), tl(c)]), { sayisal: [1, 2] }) : null,
    tablo(['Cari', 'Tür', 'İş / mal', 'Ödenen', 'Gayri resmi', 'Kalan', 'Son hareket'], k.satir.map(x => [el('b', {}, x.cari), el('span', {}, el('span', { class: 'yazdirma-baslik' }, SH.CARI_TURLERI[x.tur] || '—'), turSec(x)),
      tl(x.borc), tl(x.odeme), x.gayriResmi ? tl(x.gayriResmi) : '—', tl(x.kalan), tr(x.son)]),
      { sayisal: [2, 3, 4, 5], bos: 'Bu şantiyede kayıt yok.', tikla: j => cariAc(k.satir[j].cariId, s.santiyeId),
        alt: ['Toplam', '', tl(k.toplam.borc), tl(k.toplam.odeme), tl(k.toplam.gayriResmi), tl(k.toplam.kalan), ''] }),
    el('p', { class: 'soluk yazdirma-yok' }, 'Bir satıra tıklayınca o carinin kartı açılır.')];
}

/* ---------- Şantiye muhasebesi 2. aşama (012): çek takibi, daire satışı ve taksitler, vergi-SGK ödemeleri.
   Hesaplar js/finans-hesap.js'te. Çek, daire ve taksit kayıtları cariye veritabanı tetikleyicisiyle yansır. ---------- */
let fSec = { cekYon: '', cekDurum: 'portfoy', cekDuzen: null, ciroId: null, daireId: '', daireDuzen: null, cekleOdeId: null, vergiDuzen: null, vergiAy: '', vergiDurum: 'bekleyen' };
const BANKA_ADLARI = [...BANKALAR.kamu, ...BANKALAR.ozel, ...BANKALAR.katilim];
const santiyeSecenek = () => [['', 'Seçin'], ...veri.santiyeler.map(x => [x.id, x.ad])];
const vadeRozet = (vade, kapali) => {
  if (kapali) return tr(vade);
  const k = FH.kalanGun(vade, bugun);
  return el('span', {}, tr(vade), ' ', k < 0 ? rozet(`${-k} gün geçti`, 'k') : k <= 7 ? rozet(k === 0 ? 'bugün' : `${k} gün kaldı`, 's_') : null);
};
function f2Engel(baslik) {
  const e = smEngel(baslik); if (e) return e;
  if (veri.v12Yok) return [el('h1', {}, baslik), uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Bu bölüm için Supabase SQL Editor'de supabase/migrations/012_asama2.sql bir kez çalıştırılmalı. Mevcut verilere dokunmaz.")];
  return null;
}
const ozetKutular = l => el('div', { class: 'izgara' }, l.map(([a, t]) => kutu(el('div', { class: 'soluk' }, a), el('b', {}, typeof t === 'number' ? tl(t) + ' TL' : t))));

/* --- Çek takibi --- */
function cekSayfasi() {
  const e = f2Engel('Çek takibi'); if (e) return e;
  const s = fSec, ss = smSec;
  const d = s.cekDuzen ? veri.cekler.find(x => x.id === s.cekDuzen) : null;
  if (s.cekDuzen && !d) s.cekDuzen = null;
  const cForm = form([
    { ad: 'yon', etiket: 'Çek', tip: 'secim', secenek: Object.entries(FH.CEK_YON), deger: d?.yon || s.cekYon || 'verilen' },
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: santiyeSecenek(), deger: d?.santiye_id || ss.santiyeId },
    { ad: 'cari_ad', etiket: 'Kime verildi / kimden alındı', zorunlu: true, ipucu: 'Örn. beton firması veya daire alıcısı', oneri: veri.cariler.map(x => x.ad).sort((a, b) => a.localeCompare(b, 'tr')), deger: d ? cariAdi(d.cari_id) : '' },
    { ad: 'tutar', etiket: 'Tutar (TL)', tip: 'para', zorunlu: true, deger: d?.tutar },
    { ad: 'tarih', etiket: 'Veriliş / alınış tarihi', tip: 'tarih', zorunlu: true, deger: d?.tarih || gun() },
    { ad: 'vade', etiket: 'Vade', tip: 'tarih', zorunlu: true, deger: d?.vade },
    { ad: 'banka', etiket: 'Banka', oneri: BANKA_ADLARI, deger: d?.banka },
    { ad: 'cek_no', etiket: 'Çek no', deger: d?.cek_no },
    { ad: 'duzenleyen', etiket: 'Düzenleyen (keşideci)', ipucu: 'Verdiğimiz çekte Germba', deger: d?.duzenleyen },
    { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
  ], d ? 'Değişikliği kaydet' : 'Çeki kaydet', async o => {
    const cari = await cariBul(o.cari_ad);
    const y = { yon: o.yon, santiye_id: o.santiye_id, cari_id: cari.id, tutar: o.tutar, tarih: o.tarih, vade: o.vade, banka: o.banka, cek_no: o.cek_no, duzenleyen: o.duzenleyen, aciklama: o.aciklama, durum: d?.durum || 'portfoy' };
    const h = FH.dogrulaCek(y); if (h.length) throw new Error(h.join(' '));
    await cariTurYaz(cari, y.yon === 'verilen' ? 'tedarikci' : 'musteri');
    if (d) await S.guncelle('cekler', d.id, y); else await S.ekle('cekler', y);
    s.cekDuzen = null; await yenile();
  }, d ? btn('Vazgeç', () => { s.cekDuzen = null; ciz(); }) : null);

  const ciroCek = s.ciroId ? veri.cekler.find(x => x.id === s.ciroId) : null;
  const ciroForm = ciroCek ? kutu(el('h3', {}, `Ciro et: ${cariAdi(ciroCek.cari_id)} çeki, ${tl(ciroCek.tutar)} TL, vade ${tr(ciroCek.vade)}`), form([
    { ad: 'cari_ad', etiket: 'Kime ciro edildi', zorunlu: true, oneri: veri.cariler.map(x => x.ad), ipucu: 'Örn. beton firması' },
    { ad: 'santiye_id', etiket: 'Hangi şantiyenin borcuna', tip: 'secim', secenek: santiyeSecenek(), deger: ciroCek.santiye_id },
    { ad: 'ciro_tarihi', etiket: 'Ciro tarihi', tip: 'tarih', zorunlu: true, deger: bugun },
  ], 'Ciroyu kaydet', async o => {
    const cari = await cariBul(o.cari_ad); await cariTurYaz(cari, 'tedarikci');
    await S.guncelle('cekler', ciroCek.id, { durum: 'ciro', ciro_cari_id: cari.id, ciro_santiye_id: o.santiye_id || ciroCek.santiye_id, ciro_tarihi: o.ciro_tarihi });
    s.ciroId = null; await yenile();
  }, btn('Vazgeç', () => { s.ciroId = null; ciz(); }))) : null;

  const oz = FH.cekOzet(tam.cekler, { santiyeId: ss.santiyeId, bugun });
  const durumGuncelle = (c, alan, soru) => async () => { if (soru && !confirm(soru)) return; await S.guncelle('cekler', c.id, alan); await yenile(); };
  const islemler = c => el('div', { class: 'satir yazdirma-yok' },
    c.durum === 'portfoy' && c.yon === 'verilen' ? btn('Bankadan ödendi', durumGuncelle(c, { durum: 'odendi' }), 'kucuk ana') : null,
    c.durum === 'portfoy' && c.yon === 'alinan' ? [btn('Tahsil edildi', durumGuncelle(c, { durum: 'tahsil' }), 'kucuk ana'), btn('Ciro et', () => { s.ciroId = c.id; ciz(); window.scrollTo(0, 0); }, 'kucuk')] : null,
    c.durum === 'portfoy' ? btn('Karşılıksız', durumGuncelle(c, { durum: 'karsiliksiz' }, 'Çek karşılıksız işaretlensin mi? Carideki karşılığı (ve ciro kaydı) silinir.'), 'kucuk tehlike') : null,
    c.durum !== 'portfoy' ? btn('Geri al', durumGuncelle(c, { durum: 'portfoy', ciro_cari_id: null, ciro_santiye_id: null, ciro_tarihi: null }), 'kucuk') : null,
    btn('Düzenle', () => { s.cekDuzen = c.id; ciz(); window.scrollTo(0, 0); }, 'kucuk'),
    btn('Sil', () => silOnayli('cekler', c.id, 'Çek silinsin mi? Carideki karşılığı da silinir.'), 'kucuk tehlike'));
  const liste = veri.cekler.filter(c => (!ss.santiyeId || c.santiye_id === ss.santiyeId || c.ciro_santiye_id === ss.santiyeId) && (!s.cekYon || c.yon === s.cekYon) && (!s.cekDurum || c.durum === s.cekDurum))
    .sort((a, b) => a.vade.localeCompare(b.vade));
  const secim = (anahtar, secenek) => el('select', { onchange: ev => { s[anahtar] = ev.target.value; ciz(); } }, secenek.map(([v, y]) => el('option', { value: v, selected: s[anahtar] === v }, y)));
  const takvim = FH.cekVadeTakvimi(tam.cekler.filter(c => !ss.santiyeId || c.santiye_id === ss.santiyeId));
  return [el('h1', {}, 'Çek takibi'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Verdiğimiz çekler tedarikçinin carisine ödeme, aldığımız çekler (daire alıcılarından) alıcının carisine tahsilat olarak kendiliğinden yazılır. Alınan çek bir tedarikçiye ciro edilince onun carisine de ödeme yazılır. Karşılıksız çıkarsa bu kayıtlar geri alınır. Vadesi yaklaşan çekler sabah raporunda hatırlatılır.'),
    ciroForm,
    el('h2', { class: 'yazdirma-yok' }, d ? 'Çeki düzenle' : 'Yeni çek'), el('div', { class: 'yazdirma-yok' }, kutu(cForm)),
    el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec(), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    ozetKutular([['Ödenecek verdiğimiz çek', oz.verilenAcik], ['Portföydeki aldığımız çek', oz.alinanPortfoy], ['Ciro edilen', oz.ciro], ['Karşılıksız', oz.karsiliksiz]]),
    oz.gecmis.length ? uyari('k', el('b', {}, `Vadesi geçmiş ${oz.gecmis.length} çek: `), oz.gecmis.map(c => `${tr(c.vade)} ${cariAdi(c.cari_id)} ${tl(c.tutar)} TL`).join(' · ')) : null,
    oz.yaklasan.length ? uyari('s_', el('b', {}, `7 gün içinde vadesi gelen ${oz.yaklasan.length} çek: `), oz.yaklasan.map(c => `${tr(c.vade)} ${FH.CEK_YON[c.yon]} ${tl(c.tutar)} TL`).join(' · ')) : null,
    takvim.length ? [el('h2', {}, 'Vade takvimi (açık çekler)'), tablo(['Ay', 'Ödeyeceğimiz', 'Tahsil edeceğimiz'], takvim.map(x => [ayYazi(x.ay), x.verilen ? tl(x.verilen) : '—', x.alinan ? tl(x.alinan) : '—']), { sayisal: [1, 2] })] : null,
    el('h2', {}, `Çekler (${liste.length})`),
    el('div', { class: 'satir filtre yazdirma-yok' }, secim('cekYon', [['', 'Verilen ve alınan'], ...Object.entries(FH.CEK_YON)]), secim('cekDurum', [['', 'Tüm durumlar'], ...Object.entries(FH.CEK_DURUMLARI)])),
    tablo(['Vade', 'Çek', 'Kime / kimden', 'Banka · no', 'Şantiye', 'Tutar', 'Durum', ''], liste.map(c => [vadeRozet(c.vade, c.durum !== 'portfoy'), FH.CEK_YON[c.yon],
      el('span', {}, cariAdi(c.cari_id), c.ciro_cari_id ? el('div', { class: 'soluk' }, `→ ciro: ${cariAdi(c.ciro_cari_id)} (${tr(c.ciro_tarihi)})`) : null),
      [c.banka, c.cek_no].filter(Boolean).join(' · ') || '—', santiyeAdi(c.santiye_id), tl(c.tutar),
      rozet(FH.CEK_DURUMLARI[c.durum], { portfoy: 's_', karsiliksiz: 'k', iptal: 'k' }[c.durum] || 'y'), islemler(c)]),
      { sayisal: [5], bos: 'Bu seçimde çek yok.', alt: ['Toplam', '', '', '', '', tl(liste.reduce((t, c) => t + Math.round(c.tutar * 100), 0) / 100), '', ''] })];
}

/* --- Daire satışı, malik ve taksitler --- */
function daireSayfasi() {
  const e = f2Engel('Daire satışı ve taksitler'); if (e) return e;
  const s = fSec, ss = smSec;
  const d = s.daireDuzen ? veri.daireler.find(x => x.id === s.daireDuzen) : null;
  if (s.daireDuzen && !d) s.daireDuzen = null;
  const dForm = form([
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: santiyeSecenek(), deger: d?.santiye_id || ss.santiyeId },
    { ad: 'blok', etiket: 'Blok', ipucu: 'Örn. A', deger: d?.blok },
    { ad: 'daire_no', etiket: 'Daire no', zorunlu: true, deger: d?.daire_no },
    { ad: 'tur', etiket: 'Durum', tip: 'secim', secenek: Object.entries(FH.DAIRE_TURLERI), deger: d?.tur || 'satis' },
    { ad: 'cari_ad', etiket: 'Alıcı / malik', oneri: veri.cariler.filter(c => c.tur === 'musteri' || !c.tur).map(c => c.ad), deger: d?.cari_id ? cariAdi(d.cari_id) : '' },
    { ad: 'bedel', etiket: 'Satış bedeli / malikin ödeyeceği (TL)', tip: 'para', deger: d?.bedel },
    { ad: 'satis_tarihi', etiket: 'Satış / sözleşme tarihi', tip: 'tarih', deger: d?.satis_tarihi },
    { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
  ], d ? 'Değişikliği kaydet' : 'Daireyi kaydet', async o => {
    const cari = o.tur !== 'germba' && o.cari_ad ? await cariBul(o.cari_ad) : null;
    const y = { santiye_id: o.santiye_id, blok: o.blok, daire_no: o.daire_no, tur: o.tur, cari_id: cari?.id || null, bedel: o.bedel, satis_tarihi: o.satis_tarihi, aciklama: o.aciklama };
    const h = FH.dogrulaDaire(y); if (h.length) throw new Error(h.join(' '));
    if (y.tur !== 'germba' && y.bedel > 0 && !confirm(`${o.blok ? o.blok + ' blok ' : ''}daire ${o.daire_no}: ${tl(y.bedel)} TL, ${cari.ad} carisine ${y.tur === 'malik' ? 'malik payı' : 'satış'} olarak yazılsın mı?`)) return;
    await cariTurYaz(cari, 'musteri');
    if (d) await S.guncelle('daireler', d.id, y); else { const [n] = await S.ekle('daireler', y); s.daireId = n.id; }
    s.daireDuzen = null; await yenile();
  }, d ? btn('Vazgeç', () => { s.daireDuzen = null; ciz(); }) : null);

  const l = veri.daireler.filter(x => !ss.santiyeId || x.santiye_id === ss.santiyeId)
    .sort((a, b) => santiyeAdi(a.santiye_id).localeCompare(santiyeAdi(b.santiye_id), 'tr') || String(a.blok || '').localeCompare(String(b.blok || ''), 'tr') || a.daire_no.localeCompare(b.daire_no, 'tr', { numeric: true }));
  const oz = FH.daireOzet(veri.daireler, veri.taksitler, veri.cekler, ss.santiyeId);
  const geciken = FH.gecikenTaksitler(veri.daireler.filter(x => !ss.santiyeId || x.santiye_id === ss.santiyeId), veri.taksitler, bugun);
  const secili = s.daireId ? veri.daireler.find(x => x.id === s.daireId) : null;
  return [el('h1', {}, 'Daire satışı ve taksitler'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Bloktaki daireleri girin: satılan daire alıcıya, yerinde dönüşümde hak sahibi malik olarak; satılmayanlar Germba\'da kalır. Satış bedeli alıcının carisine yazılır, ödenen her taksit tahsilat olarak düşer. Çekle ödenen taksit Çek takibine de eklenir; çek karşılıksız çıkarsa taksit ödenmemiş sayılır.'),
    el('h2', { class: 'yazdirma-yok' }, d ? 'Daireyi düzenle' : 'Yeni daire'), el('div', { class: 'yazdirma-yok' }, kutu(dForm)),
    el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec(), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    ozetKutular([['Daire', `${oz.toplam} (satış ${oz.satis}, malik ${oz.malik}, Germba ${oz.germba})`], ['Toplam bedel', oz.bedel], ['Tahsil edilen', oz.odenen], ['Kalan', oz.kalan]]),
    geciken.length ? uyari('k', el('b', {}, `Vadesi geçmiş ${geciken.length} taksit: `), geciken.slice(0, 6).map(t => `${t.daire.blok ? t.daire.blok + ' ' : ''}D${t.daire.daire_no} ${cariAdi(t.daire.cari_id)} ${tr(t.vade)} ${tl(t.tutar)} TL`).join(' · ')) : null,
    secili ? daireDetay(secili) : null,
    el('h2', {}, `Daireler (${l.length})`),
    tablo(['Şantiye', 'Blok · daire', 'Durum', 'Alıcı / malik', 'Bedel', 'Ödenen', 'Kalan', ''], l.map(x => { const st = FH.daireDurumu(x, veri.taksitler, veri.cekler);
      return [santiyeAdi(x.santiye_id), el('b', {}, `${x.blok ? x.blok + ' · ' : ''}${x.daire_no}`), rozet(FH.DAIRE_TURLERI[x.tur], { satis: 'y', malik: 's_' }[x.tur] || ''), x.cari_id ? cariAdi(x.cari_id) : '—',
        x.tur === 'germba' ? '—' : tl(st.bedel), x.tur === 'germba' ? '—' : tl(st.odenen), x.tur === 'germba' ? '—' : tl(st.kalan),
        el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', () => { s.daireDuzen = x.id; ciz(); window.scrollTo(0, 0); }, 'kucuk'),
          btn('Sil', () => silOnayli('daireler', x.id, 'Daire silinsin mi? Taksitleri ve carideki satış / tahsilat kayıtları da silinir.'), 'kucuk tehlike'))]; }),
      { sayisal: [4, 5, 6], bos: 'Bu seçimde daire yok. Yukarıdan ekleyin.', tikla: j => { s.daireId = l[j].id; ciz(); window.scrollTo(0, 0); } }),
    el('p', { class: 'soluk yazdirma-yok' }, 'Taksitleri görmek ve ödeme işaretlemek için daireye tıklayın.')];
}

function daireDetay(dr) {
  const s = fSec, st = FH.daireDurumu(dr, veri.taksitler, veri.cekler);
  const ad = `${dr.blok ? dr.blok + ' blok ' : ''}daire ${dr.daire_no}`;
  if (dr.tur === 'germba') return kutu(el('h2', {}, `${santiyeAdi(dr.santiye_id)} · ${ad}`), el('p', {}, 'Bu daire Germba\'da, satılmadı. Satılınca Düzenle ile durumunu ve alıcıyı girin.'), btn('Kapat', () => { s.daireId = ''; ciz(); }, 'kucuk'));
  const planForm = form([
    { ad: 'toplam', etiket: 'Taksitlendirilecek tutar (TL)', tip: 'para', zorunlu: true, deger: st.plansiz || null },
    { ad: 'adet', etiket: 'Taksit sayısı', tip: 'sayi', zorunlu: true, deger: 12 },
    { ad: 'ilkVade', etiket: 'İlk vade', tip: 'tarih', zorunlu: true },
  ], 'Taksit planı oluştur', async o => {
    const p = FH.taksitPlani(o);
    if (!confirm(`${p.length} taksit oluşturulacak: ${tl(p[0].tutar)} TL'den, ilk vade ${tr(p[0].vade)}, son vade ${tr(p[p.length - 1].vade)}. Onaylıyor musunuz?`)) return;
    await S.ekle('taksitler', p.map(x => ({ daire_id: dr.id, vade: x.vade, tutar: x.tutar }))); await yenile();
  });
  const tekForm = form([{ ad: 'vade', etiket: 'Vade', tip: 'tarih', zorunlu: true }, { ad: 'tutar', etiket: 'Tutar (TL)', tip: 'para', zorunlu: true }, { ad: 'aciklama', etiket: 'Not (peşinat vb.)' }],
    'Tek taksit ekle', async o => { if (!(o.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.'); await S.ekle('taksitler', { daire_id: dr.id, ...o }); await yenile(); });
  const cekleTk = s.cekleOdeId ? st.taksitler.find(t => t.id === s.cekleOdeId) : null;
  const cekForm = cekleTk ? kutu(el('h3', {}, `Çekle ödendi: ${tr(cekleTk.vade)} vadeli ${tl(cekleTk.tutar)} TL taksit`), form([
    { ad: 'banka', etiket: 'Banka', oneri: BANKA_ADLARI }, { ad: 'cek_no', etiket: 'Çek no' }, { ad: 'duzenleyen', etiket: 'Düzenleyen', deger: cariAdi(dr.cari_id) },
    { ad: 'vade', etiket: 'Çekin vadesi', tip: 'tarih', zorunlu: true, deger: cekleTk.vade }, { ad: 'tarih', etiket: 'Alınış tarihi', tip: 'tarih', zorunlu: true, deger: bugun },
  ], 'Çeki kaydet ve taksiti kapat', async o => {
    const y = { yon: 'alinan', santiye_id: dr.santiye_id, cari_id: dr.cari_id, tutar: cekleTk.tutar, tarih: o.tarih, vade: o.vade, banka: o.banka, cek_no: o.cek_no, duzenleyen: o.duzenleyen, durum: 'portfoy', aciklama: `${ad} taksiti` };
    const h = FH.dogrulaCek(y); if (h.length) throw new Error(h.join(' '));
    const [c] = await S.ekle('cekler', y);
    await S.guncelle('taksitler', cekleTk.id, { odendi: true, odeme_tarihi: o.tarih, odeme_turu: 'cek', cek_id: c.id });
    s.cekleOdeId = null; await yenile();
  }, btn('Vazgeç', () => { s.cekleOdeId = null; ciz(); }))) : null;
  const ode = (t, tur) => async () => { await S.guncelle('taksitler', t.id, { odendi: true, odeme_tarihi: bugun, odeme_turu: tur }); await yenile(); };
  return kutu(el('div', { class: 'satir' }, el('h2', {}, `${santiyeAdi(dr.santiye_id)} · ${ad} · ${cariAdi(dr.cari_id)}`), btn('Kapat', () => { s.daireId = ''; s.cekleOdeId = null; ciz(); }, 'kucuk yazdirma-yok')),
    ozetKutular([['Bedel', st.bedel], ['Ödenen', st.odenen], ['Kalan', st.kalan], ['Plana bağlanmamış', st.plansiz]]),
    st.hesabaGecmedi ? uyari('s_', `${st.hesabaGecmedi} ödemenin hesaba geçtiği işaretlenmemiş. Banka hesabında görünce "Hesaba geçti" deyin.`) : null,
    cekForm,
    tablo(['Vade', 'Tutar', 'Durum', 'Ödeme', 'Hesaba geçti', ''], st.taksitler.map(t => {
      const cek = t.cek_id ? veri.cekler.find(c => c.id === t.cek_id) : null;
      return [vadeRozet(t.vade, t.odendi), tl(t.tutar),
        st.gecerli(t) ? rozet(`Ödendi ${tr(t.odeme_tarihi)}`, 'y') : t.odendi ? rozet('Çek karşılıksız', 'k') : rozet('Bekliyor', 's_'),
        t.odendi ? (FH.TAKSIT_ODEME[t.odeme_turu] || '—') + (cek ? ` (${FH.CEK_DURUMLARI[cek.durum]}, vade ${tr(cek.vade)})` : '') : '—',
        t.odendi ? el('label', { class: 'onay yazdirma-yok' }, el('input', { type: 'checkbox', checked: !!t.hesaba_gecti, onchange: ev => calistir(async () => { await S.guncelle('taksitler', t.id, { hesaba_gecti: ev.target.checked }); await yenile(); }) }), 'Hesaba geçti') : '—',
        el('div', { class: 'satir yazdirma-yok' },
          t.odendi ? btn('Geri al', async () => { if (t.cek_id && !confirm('Bu taksit çekle ödenmiş. Ödeme geri alınır; çek kaydı Çek takibinde kalır, gerekirse oradan silin. Devam?')) return; await S.guncelle('taksitler', t.id, { odendi: false, odeme_tarihi: null, odeme_turu: null, cek_id: null, hesaba_gecti: false }); await yenile(); }, 'kucuk')
            : [btn('EFT ile ödendi', ode(t, 'eft'), 'kucuk ana'), btn('Nakit', ode(t, 'nakit'), 'kucuk'), btn('Çekle', () => { s.cekleOdeId = t.id; ciz(); }, 'kucuk')],
          btn('Sil', () => silOnayli('taksitler', t.id, 'Taksit silinsin mi?'), 'kucuk tehlike'))]; }),
      { sayisal: [1], bos: 'Henüz taksit yok. Aşağıdan plan oluşturun veya tek taksit ekleyin.', alt: ['Toplam', tl(st.planli), '', '', '', ''] }),
    el('div', { class: 'izgara yazdirma-yok' }, el('div', {}, el('h3', {}, 'Taksit planı'), planForm), el('div', {}, el('h3', {}, 'Tek taksit / peşinat'), tekForm)));
}

/* --- Vergi ve SGK ödemeleri --- */
function vergiSayfasi() {
  const e = f2Engel('Vergi ve SGK ödemeleri'); if (e) return e;
  const s = fSec, ss = smSec;
  const d = s.vergiDuzen ? veri.vergi_odemeleri.find(x => x.id === s.vergiDuzen) : null;
  if (s.vergiDuzen && !d) s.vergiDuzen = null;
  const vForm = form([
    { ad: 'tur', etiket: 'Tür', tip: 'secim', secenek: Object.entries(FH.VERGI_TURLERI), deger: d?.tur || 'sgk_prim' },
    { ad: 'santiye_id', etiket: 'Şantiye (varsa)', tip: 'secim', secenek: [['', 'Genel / şirket'], ...veri.santiyeler.map(x => [x.id, x.ad])], deger: d?.santiye_id || '' },
    { ad: 'donem', tip: 'ay', etiket: 'Dönem (ay)', ipucu: '11.2026 veya Kasım 2026', deger: d?.donem },
    { ad: 'vade', etiket: 'Son ödeme günü', tip: 'tarih', zorunlu: true, deger: d?.vade },
    { ad: 'ana_tutar', etiket: 'Ana tutar (TL)', tip: 'para', zorunlu: true, deger: d?.ana_tutar },
    { ad: 'gecikme', etiket: 'Gecikme zammı (TL)', tip: 'para', deger: d?.gecikme },
    { ad: 'komisyon', etiket: 'Komisyon (TL)', tip: 'para', deger: d?.komisyon },
    { ad: 'odeyen', etiket: 'Kim ödedi', oneri: odeyenOnerileri(), deger: d?.odeyen || SH.GERMBA },
    { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
  ], d ? 'Değişikliği kaydet' : 'Ödemeyi kaydet', async o => {
    if (o.donem && !/^\d{4}-\d{2}$/.test(o.donem)) throw new Error('Dönemi 2026-11 biçiminde yazın.');
    if (!(o.ana_tutar >= 0)) throw new Error('Ana tutarı girin.');
    const y = { ...o, santiye_id: o.santiye_id || null, gecikme: o.gecikme || 0, komisyon: o.komisyon || 0, odeyen: o.odeyen || SH.GERMBA };
    if (d) await S.guncelle('vergi_odemeleri', d.id, y); else await S.ekle('vergi_odemeleri', y);
    s.vergiDuzen = null; await yenile();
  }, d ? btn('Vazgeç', () => { s.vergiDuzen = null; ciz(); }) : null);
  const buAy = bugun.slice(0, 7), takvim = [buAy, E.ayEkle(buAy, 1)].flatMap(a => yasalTakvim(a, t => E.sonrakiIsGunu(t, veri.tatiller))).filter(x => x.tarih >= bugun);
  const takvimKutu = kilit ? null : [el('h2', { class: 'yazdirma-yok' }, 'Yaklaşan beyan ve ödeme günleri'), el('div', { class: 'yazdirma-yok' }, tablo(['Son gün', 'Kalan', 'Beyan / ödeme', 'Dönem', ''], takvim.map(x => [tr(x.tarih), `${E.diffDays(bugun, x.tarih)} gün`, x.ad, /^\d{4}-\d{2}$/.test(x.donem) ? ayYazi(x.donem) : x.donem, x.tur === 'kdv' ? btn('KDV hazırlığı', () => git('kdv'), 'kucuk') : ''])),
    el('p', { class: 'soluk' }, 'Genel kurala göre hesaplanır; hafta sonu ve tatilde sonraki iş gününe kayar. Gelir İdaresi süreyi uzatabilir, kesin günü mali müşavirinize sorun.'))];
  const pForm = form([
    { ad: 'tur', etiket: 'Yapılandırma türü', tip: 'secim', secenek: [['yapilandirma_7440', '7440 yapılandırma (ayın 25\'i)'], ['tecil_6183', '6183 tecil (ay sonu)']] },
    { ad: 'santiye_id', etiket: 'Şantiye (varsa)', tip: 'secim', secenek: [['', 'Genel / şirket'], ...veri.santiyeler.map(x => [x.id, x.ad])] },
    { ad: 'ilkAy', tip: 'ay', etiket: 'İlk taksit ayı', zorunlu: true, ipucu: '11.2026 veya Kasım 2026', deger: bugun.slice(0, 7) },
    { ad: 'adet', etiket: 'Taksit sayısı', tip: 'sayi', zorunlu: true },
    { ad: 'tutar', etiket: 'Taksit tutarı (TL)', tip: 'para', zorunlu: true },
    { ad: 'aciklama', etiket: 'Açıklama', ipucu: 'Örn. SGK prim borcu yapılandırması' },
  ], 'Taksitleri oluştur', async o => {
    const p = FH.vergiPlani(o);
    if (!confirm(`${p.length} taksit oluşturulacak: ${tl(o.tutar)} TL, ilk ${tr(p[0].vade)}, son ${tr(p[p.length - 1].vade)}. Onaylıyor musunuz?`)) return;
    await S.ekle('vergi_odemeleri', p.map(x => ({ ...x, santiye_id: o.santiye_id || null, aciklama: o.aciklama }))); await yenile();
  });
  const oz = FH.vergiOzet(tam.vergi_odemeleri.filter(kilitUyar), { bugun, yil, santiyeId: ss.santiyeId });
  const l = veri.vergi_odemeleri.filter(v => kilitUyar(v) && (!ss.santiyeId || !v.santiye_id || v.santiye_id === ss.santiyeId) && (!s.vergiAy || v.vade.startsWith(s.vergiAy))
    && (s.vergiDurum === '' || (s.vergiDurum === 'bekleyen' ? !v.odendi : v.odendi))).sort((a, b) => a.vade.localeCompare(b.vade));
  const secim = (anahtar, secenek) => el('select', { onchange: ev => { s[anahtar] = ev.target.value; ciz(); } }, secenek.map(([v, y]) => el('option', { value: v, selected: s[anahtar] === v }, y)));
  return [el('h1', {}, 'Vergi ve SGK ödemeleri'),
    el('p', { class: 'soluk yazdirma-yok' }, 'SGK prim, KDV tevkifatı, muhtasar ve yapılandırma taksitlerini son ödeme günüyle takip edin. 7440 yapılandırma taksitleri ayın 25\'inde, 6183 tecil taksitleri ay sonunda oluşturulur. Vadesine 5 gün kalan veya geçen ödeme sabah raporunda hatırlatılır. Vergi / SGK sicil numarası burada tutulmaz.'),
    takvimKutu,
    el('div', { class: 'izgara yazdirma-yok' }, el('div', {}, el('h2', {}, d ? 'Ödemeyi düzenle' : 'Tek ödeme'), kutu(vForm)), el('div', {}, el('h2', {}, 'Yapılandırma taksit planı'), kutu(pForm))),
    el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec(), secim('vergiDurum', [['bekleyen', 'Ödenmemiş'], ['odenen', 'Ödenmiş'], ['', 'Hepsi']]),
      el('input', { type: 'month', value: s.vergiAy, onchange: ev => { s.vergiAy = ev.target.value; ciz(); } }), s.vergiAy ? btn('Tüm aylar', () => { s.vergiAy = ''; ciz(); }, 'kucuk') : null,
      btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    ozetKutular([['Ödenmemiş toplam', oz.bekleyen], ['Vadesi geçen', String(oz.gecmis.length)], ['7 gün içinde', String(oz.yaklasan.length)], [`${yil} yılında ödenen`, oz.odenenBuYil]]),
    oz.gecmis.length ? uyari('k', el('b', {}, 'Vadesi geçen: '), oz.gecmis.map(v => `${FH.VERGI_TURLERI[v.tur]} ${tr(v.vade)} ${tl(FH.vergiToplam(v))} TL`).join(' · ')) : null,
    el('h2', {}, `Ödemeler (${l.length})`),
    tablo(['Son gün', 'Tür', 'Dönem', 'Şantiye', 'Ana tutar', 'Gecikme + komisyon', 'Toplam', 'Durum', ''], l.map(v => [vadeRozet(v.vade, v.odendi),
      FH.VERGI_TURLERI[v.tur] + (v.taksit_no ? ` ${v.taksit_no}/${v.taksit_sayisi || '?'}` : ''), v.donem ? ayYazi(v.donem) : '—', v.santiye_id ? santiyeAdi(v.santiye_id) : 'Genel',
      tl(v.ana_tutar), Number(v.gecikme || 0) + Number(v.komisyon || 0) ? tl(Number(v.gecikme || 0) + Number(v.komisyon || 0)) : '—', tl(FH.vergiToplam(v)),
      v.odendi ? rozet(`Ödendi ${tr(v.odeme_tarihi)}`, 'y') : rozet('Ödenecek', 's_'),
      el('div', { class: 'satir yazdirma-yok' },
        v.odendi ? btn('Geri al', async () => { await S.guncelle('vergi_odemeleri', v.id, { odendi: false, odeme_tarihi: null }); await yenile(); }, 'kucuk')
          : btn('Ödendi', async () => { await S.guncelle('vergi_odemeleri', v.id, { odendi: true, odeme_tarihi: bugun }); await yenile(); }, 'kucuk ana'),
        btn('Düzenle', () => { s.vergiDuzen = v.id; ciz(); window.scrollTo(0, 0); }, 'kucuk'), silBtn('vergi_odemeleri', v.id))]),
      { sayisal: [4, 5, 6], bos: 'Bu seçimde ödeme yok.', alt: ['Toplam', '', '', '', '', '', tl(l.reduce((t, v) => t + Math.round(FH.vergiToplam(v) * 100), 0) / 100), '', ''] })];
}

/* ---------- 3. aşama (013): masraf listesi, tesellüm, banka dağıtımı, faiz dağılımı, yapı denetim, sözleşme, ortaklık, sabit ödemeler ---------- */
let iSec = { donem: '', tesDuzen: null, ydDuzen: null, sozDuzen: null, aboneDuzen: null, aboneAy: '', odemeId: null, bankaGun: 30, bankaAcik: null };
function f3Engel(baslik) {
  const e = f2Engel(baslik); if (e) return e;
  if (veri.v13Yok) return [el('h1', {}, baslik), uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Bu bölüm için Supabase SQL Editor'de supabase/migrations/013_asama3.sql bir kez çalıştırılmalı. Mevcut verilere dokunmaz.")];
  return null;
}
const cariOneri = (tur = null) => veri.cariler.filter(c => !tur || !c.tur || c.tur === tur).map(c => c.ad).sort((a, b) => a.localeCompare(b, 'tr'));
const santiyeSecenekGenel = () => [['', 'Genel (şantiyesiz)'], ...veri.santiyeler.map(x => [x.id, x.ad])];
const duzenle = (alan, id) => () => { iSec[alan] = id; ciz(); window.scrollTo(0, 0); };
const toplamTL = (l, f = x => x.tutar) => tl(l.reduce((t, x) => t + Math.round(Number(f(x) || 0) * 100), 0) / 100);

/* --- 10 günlük KDV masraf listesi --- */
function masrafSayfasi() {
  const e = f3Engel('Masraf listesi (KDV)'); if (e) return e;
  const ss = smSec;
  if (!iSec.donem) iSec.donem = gun() === bugun ? IH.oncekiDonem(bugun).kod : IH.onGunDonemi(gun()).kod;
  const donemler = []; let t = gun();
  for (let i = 0; i < 18; i++) { const d = IH.onGunDonemi(t); donemler.push(d); t = new Date(Date.parse(d.bas + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10); }
  if (!donemler.some(d => d.kod === iSec.donem)) iSec.donem = donemler[1].kod;
  const dn = donemler.find(d => d.kod === iSec.donem);
  const m = IH.masrafListesi(veri.cari_hareketleri, { donemKod: dn.kod, santiyeId: ss.santiyeId });
  const baslik = `Masraf listesi ${dn.ad}${ss.santiyeId ? ' · ' + santiyeAdi(ss.santiyeId) : ''}`;
  const dSec = el('select', { onchange: ev => { iSec.donem = ev.target.value; ciz(); } },
    donemler.map((d, i) => el('option', { value: d.kod, selected: d.kod === iSec.donem }, d.ad + (i === 0 ? ' (sürüyor)' : ''))));
  const excel = () => X.masrafExcel(m, { baslik, dosya: `masraf-listesi-${dn.bas}${ss.santiyeId ? '-' + santiyeAdi(ss.santiyeId).replace(/[^\p{L}\p{N}]+/gu, '-') : ''}.xlsx`, cariAdi, santiyeAdi });
  const satirTablo = (l, akaryakit) => tablo(['Tarih', 'Belge no', 'Firma', 'Şantiye', akaryakit ? 'Plaka · litre' : 'Gider kalemi', 'Matrah', 'KDV', 'Toplam'],
    l.map(h => [tr(h.tarih), h.belge_no || '—', cariAdi(h.cari_id), santiyeAdi(h.santiye_id), akaryakit ? [h.plaka, h.litre ? String(h.litre).replace('.', ',') + ' lt' : ''].filter(Boolean).join(' · ') || '—' : h.kategori,
      tl(h.matrah), tl(h.kdv), tl(h.toplam)]), { sayisal: [5, 6, 7], alt: ['Toplam', '', '', '', '', toplamTL(l, x => x.matrah), toplamTL(l, x => x.kdv), toplamTL(l, x => x.toplam)] });
  return [el('h1', {}, 'Masraf listesi (KDV)'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Ortak gidere girdiğiniz slip ve fişler 10 günlük dönemlere (01-10, 11-20, 21-ay sonu) ayrılır, KDV oranına göre matrah ve KDV hesaplanır. Akaryakıt ayrı sayfadadır. Gayri resmi kayıtlar listeye hiç girmez. Fişi ayrıca girmenize gerek yok: Ortak gider formundaki KDV oranı yeterli.'),
    el('div', { class: 'satir filtre yazdirma-yok' }, dSec, smSantiyeSec(), btn('Excel indir (muhasebeci için)', excel, 'ana'), btn('Yazdır / PDF olarak kaydet', () => window.print())),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, baslik), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    ozetKutular([['Fiş sayısı', String(m.adet)], ['Matrah', m.matrah], ['KDV', m.kdv], ['Toplam', m.toplam]]),
    m.eksik.length ? uyari('s_', el('b', {}, `${m.eksik.length} slip / fiş kaydında KDV oranı girilmemiş, listeye girmedi: `),
      ...m.eksik.slice(0, 8).flatMap(h => [`${tr(h.tarih)} ${cariAdi(h.cari_id)} ${tl(h.tutar)} TL `, btn('Düzenle', () => { smSec.giderDuzen = h.id; git('ortakGider'); }, 'kucuk'), ' '])) : null,
    tablo(['KDV oranı', 'Fiş', 'Matrah', 'KDV', 'Toplam'], [...m.oranlar.map(o => [`%${o.oran}`, String(o.adet), tl(o.matrah), tl(o.kdv), tl(o.toplam)]),
      ...(m.akaryakit.adet ? [[`Akaryakıt (${String(m.akaryakit.litre).replace('.', ',')} lt)`, String(m.akaryakit.adet), tl(m.akaryakit.matrah), tl(m.akaryakit.kdv), tl(m.akaryakit.toplam)]] : [])],
      { sayisal: [1, 2, 3, 4], bos: 'Bu dönemde KDV oranı girilmiş fiş yok.' }),
    ...m.oranlar.flatMap(o => [el('h2', {}, `KDV %${o.oran}`), satirTablo(o.satirlar, false)]),
    m.akaryakit.adet ? [el('h2', {}, 'Akaryakıt'), satirTablo(m.akaryakit.satirlar, true)] : null];
}

/* --- Malzeme tesellüm --- */
function tesellumSayfasi() {
  const e = f3Engel('Malzeme tesellüm'); if (e) return e;
  const s = iSec, ss = smSec;
  const d = s.tesDuzen ? veri.tesellum.find(x => x.id === s.tesDuzen) : null;
  if (s.tesDuzen && !d) s.tesDuzen = null;
  const tForm = form([
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: santiyeSecenek(), deger: d?.santiye_id || ss.santiyeId },
    { ad: 'cari_ad', etiket: 'Tedarikçi', zorunlu: true, ipucu: 'Örn. beton, demir, nalbur', oneri: cariOneri('tedarikci'), deger: d ? cariAdi(d.cari_id) : '' },
    { ad: 'tarih', etiket: 'Teslim tarihi', tip: 'tarih', zorunlu: true, deger: d?.tarih || gun() },
    { ad: 'malzeme', etiket: 'Malzeme', zorunlu: true, ipucu: 'Örn. C30 beton, Ø12 demir', oneri: [...new Set(veri.tesellum.map(x => x.malzeme))], deger: d?.malzeme },
    { ad: 'miktar', etiket: 'Miktar', tip: 'para', zorunlu: true, deger: d?.miktar },
    { ad: 'birim', etiket: 'Birim', tip: 'secim', secenek: Object.entries(IH.TESELLUM_BIRIM), deger: d?.birim || 'adet' },
    { ad: 'birim_fiyat', etiket: 'Birim fiyat (TL, varsa)', tip: 'para', deger: d?.birim_fiyat },
    { ad: 'tutar', etiket: 'Tutar (TL, boşsa miktar × fiyat)', tip: 'para', deger: d?.tutar },
    { ad: 'irsaliye_no', etiket: 'İrsaliye / fiş no', deger: d?.irsaliye_no },
    { ad: 'blok', etiket: 'Blok (varsa)', deger: d?.blok },
    { ad: 'teslim_alan', etiket: 'Teslim alan', deger: d?.teslim_alan },
    { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
    { ad: 'cariye_yaz', etiket: 'Faturası cariye işlenmeyecek; bu tesellümü tedarikçiye borç yaz', tip: 'onay', deger: d?.cariye_yaz },
  ], d ? 'Değişikliği kaydet' : 'Tesellümü kaydet', async o => {
    const cari = await cariBul(o.cari_ad);
    const y = { santiye_id: o.santiye_id, cari_id: cari.id, tarih: o.tarih, malzeme: o.malzeme, miktar: o.miktar, birim: o.birim, birim_fiyat: o.birim_fiyat, irsaliye_no: o.irsaliye_no, blok: o.blok, teslim_alan: o.teslim_alan, aciklama: o.aciklama, cariye_yaz: o.cariye_yaz };
    y.tutar = IH.tesellumTutari({ ...y, tutar: o.tutar });
    const h = IH.dogrulaTesellum(y); if (h.length) throw new Error(h.join(' '));
    await cariTurYaz(cari, 'tedarikci');
    // Faturası önce gelmişse (içinde aynı irsaliye numarası yazıyorsa) kendiliğinden bağlanır
    if (!d?.fatura_id) { const f = veri.faturalar.find(f => f.durum !== 'yok' && irsaliyeEsle(f, [y]).length); if (f) y.fatura_id = f.id; }
    if (d) await S.guncelle('tesellum', d.id, y); else await S.ekle('tesellum', y);
    s.tesDuzen = null; await yenile();
  }, d ? btn('Vazgeç', () => { s.tesDuzen = null; ciz(); }) : null);
  const oz = IH.tesellumOzet(veri.tesellum, { santiyeId: ss.santiyeId, bugun });
  const liste = veri.tesellum.filter(t => !ss.santiyeId || t.santiye_id === ss.santiyeId).sort((a, b) => b.tarih.localeCompare(a.tarih));
  const faturaSec = t => {
    // Aynı firmanın faturaları: carisi seçilmişse cari, seçilmemişse vergi numarası tutmalı (numarası bilinmeyen caride hepsi)
    const vkn = veri.cariler.find(c => c.id === t.cari_id)?.vkn;
    const adaylar = veri.faturalar.filter(f => f.id === t.fatura_id || (f.yon === 'gelen' && f.durum !== 'yok' && (f.cari_id ? f.cari_id === t.cari_id : !vkn || !f.karsi_vkn || f.karsi_vkn === vkn)));
    return el('select', { onchange: ev => calistir(async () => { await S.guncelle('tesellum', t.id, { fatura_id: ev.target.value || null }); await yenile(); }) },
      [['', 'Fatura bekleniyor'], ...adaylar.map(f => [f.id, `${f.fatura_no} · ${tr(f.tarih || f.bildirim_tarihi)}${f.odenecek ? ' · ' + tl(f.odenecek) + ' TL' : ''}`])]
        .map(([v, y]) => el('option', { value: v, selected: (t.fatura_id || '') === v }, y)));
  };
  return [el('h1', {}, 'Malzeme tesellüm'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Şantiyeye gelen malzemeyi irsaliyesiyle buraya girin. Fatura gelince listeden faturayı seçin; böylece faturası gelmemiş malzeme görünür ve 30 günü geçenler sabah raporunda hatırlatılır. Fatura cariye zaten işlendiği için tesellüm normalde cariye yazılmaz; faturası hiç gelmeyecekse kutuyu işaretleyin, tedarikçiye borç yazılır.'),
    el('h2', { class: 'yazdirma-yok' }, d ? 'Tesellümü düzenle' : 'Yeni tesellüm'), el('div', { class: 'yazdirma-yok' }, kutu(tForm)),
    el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec(), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    ozetKutular([['Toplam tesellüm', oz.toplam], ['Faturası gelmeyen', oz.faturasizToplam], ['Faturasız kayıt', String(oz.faturasiz.length)], ['30 günü geçen', String(oz.eskiFaturasiz.length)]]),
    oz.malzeme.length ? [el('h2', {}, 'Malzeme bazında'), tablo(['Malzeme', 'Miktar', 'Kayıt', 'Tutar'], oz.malzeme.map(x => [x.malzeme, `${String(x.miktar).replace('.', ',')} ${IH.TESELLUM_BIRIM[x.birim] || x.birim}`, String(x.adet), x.tutar ? tl(x.tutar) : '—']), { sayisal: [3] })] : null,
    el('h2', {}, `Tesellümler (${liste.length})`),
    tablo(['Tarih', 'Şantiye', 'Tedarikçi', 'Malzeme', 'Miktar', 'İrsaliye', 'Tutar', 'Fatura', ''], liste.map(t => () => [tr(t.tarih), santiyeAdi(t.santiye_id), cariAdi(t.cari_id),
      t.malzeme + (t.blok ? ` · ${t.blok}` : ''), `${String(t.miktar).replace('.', ',')} ${IH.TESELLUM_BIRIM[t.birim] || t.birim}`, t.irsaliye_no || '—',
      t.tutar != null ? tl(t.tutar) + (t.cariye_yaz && !t.fatura_id ? ' (cariye yazıldı)' : '') : '—', faturaSec(t),
      el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', duzenle('tesDuzen', t.id), 'kucuk'), btn('Sil', () => silOnayli('tesellum', t.id, 'Tesellüm silinsin mi? Cariye yazıldıysa o satır da silinir.'), 'kucuk tehlike'))]),
      { sayisal: [6], bos: 'Tesellüm kaydı yok.', alt: ['Toplam', '', '', '', '', '', toplamTL(liste), '', ''] })];
}

/* --- Yapı denetim ve zemin iyileştirme --- */
function yapiDenetimSayfasi() {
  const e = f3Engel('Yapı denetim'); if (e) return e;
  const s = iSec, ss = smSec;
  const d = s.ydDuzen ? veri.yapi_denetim.find(x => x.id === s.ydDuzen) : null;
  if (s.ydDuzen && !d) s.ydDuzen = null;
  const yForm = form([
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', zorunlu: true, secenek: santiyeSecenek(), deger: d?.santiye_id || ss.santiyeId },
    { ad: 'cari_ad', etiket: 'Firma', zorunlu: true, ipucu: 'Yapı denetim veya zemin iyileştirme firması', oneri: [...new Set(veri.yapi_denetim.map(x => cariAdi(x.cari_id)))], deger: d ? cariAdi(d.cari_id) : '' },
    { ad: 'kayit_turu', etiket: 'Kayıt', tip: 'secim', secenek: [['odeme', 'Ödeme'], ['sozlesme', 'Sözleşme bedeli (borç)']], deger: d?.kayit_turu || 'odeme' },
    { ad: 'tutar', etiket: 'Tutar (TL)', tip: 'para', zorunlu: true, deger: d?.tutar },
    { ad: 'tarih', etiket: 'Tarih', tip: 'tarih', zorunlu: true, deger: d?.tarih || gun() },
    { ad: 'yibf_no', etiket: 'YİBF no', deger: d?.yibf_no },
    { ad: 'blok', etiket: 'Blok (varsa)', deger: d?.blok },
    { ad: 'odeyen', etiket: 'Kim ödedi', oneri: odeyenOnerileri(), deger: d?.odeyen || SH.GERMBA },
    { ad: 'fatura_turu', etiket: 'Fatura türü (ödemede)', tip: 'secim', secenek: [['', 'Seçin'], ['resmi', 'Resmi'], ['gayri_resmi', 'Gayri resmi']], deger: d?.fatura_turu || '' },
    { ad: 'odeme_turu', etiket: 'Ödeme şekli', tip: 'secim', secenek: [['', 'Belirtilmedi'], ...Object.entries(SH.ODEME_TURLERI)], deger: d?.odeme_turu || '' },
    { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
    { ad: 'zemin_iyilestirme', etiket: 'Zemin iyileştirme kaydı', tip: 'onay', deger: d?.zemin_iyilestirme },
  ], d ? 'Değişikliği kaydet' : 'Kaydet', async o => {
    if (!o.santiye_id) throw new Error('Şantiye seçin.');
    if (!(o.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
    const cari = await cariBul(o.cari_ad); await cariTurYaz(cari, 'tedarikci');
    const y = { santiye_id: o.santiye_id, cari_id: cari.id, kayit_turu: o.kayit_turu, tutar: o.tutar, tarih: o.tarih, yibf_no: o.yibf_no, blok: o.blok, odeyen: o.odeyen || SH.GERMBA,
      fatura_turu: o.kayit_turu === 'odeme' ? o.fatura_turu : null, odeme_turu: o.kayit_turu === 'odeme' ? o.odeme_turu : null, aciklama: o.aciklama, zemin_iyilestirme: o.zemin_iyilestirme };
    if (d) await S.guncelle('yapi_denetim', d.id, y); else await S.ekle('yapi_denetim', y);
    s.ydDuzen = null; await yenile();
  }, d ? btn('Vazgeç', () => { s.ydDuzen = null; ciz(); }) : null);
  const oz = IH.ydOzet(veri.yapi_denetim, { santiyeId: ss.santiyeId });
  const liste = veri.yapi_denetim.filter(y => !ss.santiyeId || y.santiye_id === ss.santiyeId).sort((a, b) => b.tarih.localeCompare(a.tarih));
  return [el('h1', {}, 'Yapı denetim ve zemin iyileştirme'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Sözleşme bedeli firmanın carisine borç, ödemeler ödeme olarak kendiliğinden yazılır. Gayri resmi ödemeler işaretlenir; kümülatife girer, resmi raporlara girmez. Germba dışında biri ödediyse virman sayılır.'),
    el('h2', { class: 'yazdirma-yok' }, d ? 'Kaydı düzenle' : 'Yeni kayıt'), el('div', { class: 'yazdirma-yok' }, kutu(yForm)),
    el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec(), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    el('h2', {}, 'Firma özeti'),
    tablo(['Şantiye', 'Firma', 'YİBF', 'Sözleşme', 'Ödenen', 'Resmi', 'Gayri resmi', 'Kalan'], oz.map(x => [santiyeAdi(x.santiye_id), cariAdi(x.cari_id) + (x.zemin ? ' (zemin iyileştirme)' : ''), x.yibf || '—',
      tl(x.sozlesme), tl(x.odenen), tl(x.resmi), x.gayriResmi ? rozet(tl(x.gayriResmi), 's_') : '—', x.kalan < 0 ? rozet(`${tl(-x.kalan)} fazla ödendi`, 'k') : tl(x.kalan)]),
      { sayisal: [3, 4, 5, 6, 7], bos: 'Kayıt yok.' }),
    el('h2', {}, `Kayıtlar (${liste.length})`),
    tablo(['Tarih', 'Şantiye', 'Firma', 'Kayıt', 'Kim ödedi', 'Fatura', 'Tutar', ''], liste.map(y => [tr(y.tarih), santiyeAdi(y.santiye_id), cariAdi(y.cari_id) + (y.zemin_iyilestirme ? ' (zemin)' : ''),
      y.kayit_turu === 'sozlesme' ? 'Sözleşme' : 'Ödeme', SH.germbaMi(y.odeyen) ? SH.GERMBA : rozet(y.odeyen, 's_'), y.fatura_turu === 'gayri_resmi' ? rozet('Gayri resmi', 's_') : y.fatura_turu === 'resmi' ? 'Resmi' : '—', tl(y.tutar),
      el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', duzenle('ydDuzen', y.id), 'kucuk'), btn('Sil', () => silOnayli('yapi_denetim', y.id, 'Kayıt silinsin mi? Carideki karşılığı da silinir.'), 'kucuk tehlike'))]),
      { sayisal: [6], bos: 'Kayıt yok.' })];
}

/* --- Sözleşme arşivi --- */
function sozlesmeSayfasi() {
  const e = f3Engel('Sözleşme arşivi'); if (e) return e;
  const s = iSec, ss = smSec;
  const d = s.sozDuzen ? veri.sozlesmeler.find(x => x.id === s.sozDuzen) : null;
  if (s.sozDuzen && !d) s.sozDuzen = null;
  const dosyaGir = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png' });
  const sForm = form([
    { ad: 'baslik', etiket: 'Sözleşme', zorunlu: true, ipucu: 'Örn. Kaba inşaat kalıp işi', deger: d?.baslik },
    { ad: 'cari_ad', etiket: 'Taşeron / tedarikçi', zorunlu: true, oneri: cariOneri(), deger: d ? cariAdi(d.cari_id) : '' },
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', secenek: santiyeSecenekGenel(), deger: d ? d.santiye_id || '' : ss.santiyeId },
    { ad: 'tarih', etiket: 'İmza tarihi', tip: 'tarih', deger: d?.tarih },
    { ad: 'bitis', etiket: 'Bitiş tarihi', tip: 'tarih', deger: d?.bitis },
    { ad: 'bedel', etiket: 'Sözleşme bedeli (TL, varsa)', tip: 'para', deger: d?.bedel },
    { ad: 'durum', etiket: 'Durum', tip: 'secim', secenek: Object.entries(IH.SOZLESME_DURUM), deger: d?.durum || 'aktif' },
    { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
    { ad: 'kapsam', etiket: 'Kapsam, birim fiyatlar, özel şartlar', tip: 'uzun', deger: d?.kapsam },
  ], d ? 'Değişikliği kaydet' : 'Sözleşmeyi kaydet', async o => {
    const cari = await cariBul(o.cari_ad);
    if (o.tarih && o.bitis && o.bitis < o.tarih) throw new Error('Bitiş tarihi imza tarihinden önce olamaz.');
    const y = { baslik: o.baslik, cari_id: cari.id, santiye_id: o.santiye_id || null, tarih: o.tarih, bitis: o.bitis, bedel: o.bedel, durum: o.durum, aciklama: o.aciklama, kapsam: o.kapsam };
    const f = dosyaGir.files[0];
    if (f) {
      if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) throw new Error('Yalnız PDF, JPG veya PNG yüklenebilir. Word dosyasını önce "PDF olarak kaydet" ile PDF yapın.');
      y.belge_id = (await A.belgeKaydet(ctx(), { ad: f.name, mime: f.type, buffer: await f.arrayBuffer() }, { belge_turu: 'diger', tarih: o.tarih || bugun })).belge.id;
    }
    if (d) await S.guncelle('sozlesmeler', d.id, y); else await S.ekle('sozlesmeler', y);
    s.sozDuzen = null; await yenile();
  }, d ? btn('Vazgeç', () => { s.sozDuzen = null; ciz(); }) : null);
  const liste = veri.sozlesmeler.filter(kilitUyar).filter(x => !ss.santiyeId || x.santiye_id === ss.santiyeId || !x.santiye_id).sort((a, b) => String(b.tarih || '').localeCompare(String(a.tarih || '')));
  const satir = x => {
    const oz = IH.sozlesmeOzet(x, veri.cari_hareketleri, bugun);
    return [x.baslik, cariAdi(x.cari_id), x.santiye_id ? santiyeAdi(x.santiye_id) : 'Genel', x.tarih ? tr(x.tarih) : '—', x.bitis ? tr(x.bitis) : '—',
      x.bedel != null ? tl(x.bedel) : '—', tl(oz.borc), oz.kalanBedel == null ? '—' : oz.asim ? rozet(`${tl(-oz.kalanBedel)} aşıldı`, 'k') : tl(oz.kalanBedel),
      el('span', {}, rozet(IH.SOZLESME_DURUM[x.durum], x.durum === 'aktif' ? 'y' : ''), oz.sureDoldu ? rozet('süresi doldu', 's_') : null),
      el('div', { class: 'satir yazdirma-yok' }, x.belge_id && veri.belgeler.some(b => b.id === x.belge_id) ? btn('Dosyayı indir', () => belgeIndir(x.belge_id), 'kucuk') : null,
        btn('Düzenle', duzenle('sozDuzen', x.id), 'kucuk'), btn('Sil', () => silOnayli('sozlesmeler', x.id, 'Sözleşme kaydı silinsin mi? Yüklenen dosya arşivde kalır.'), 'kucuk tehlike'))];
  };
  return [el('h1', {}, 'Sözleşme arşivi'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Taşeron ve tedarikçi sözleşmelerini bedeli ve dosyasıyla saklayın. "Yapılan iş" sütunu o carinin bu şantiyedeki hakediş ve borç toplamıdır; bedeli aşınca kırmızı uyarı çıkar. Dosya olarak PDF, JPG veya PNG yüklenir.'),
    el('h2', { class: 'yazdirma-yok' }, d ? 'Sözleşmeyi düzenle' : 'Yeni sözleşme'),
    el('div', { class: 'yazdirma-yok' }, kutu(sForm, el('label', {}, d?.belge_id ? 'Dosyayı değiştir (PDF / JPG / PNG)' : 'Sözleşme dosyası (PDF / JPG / PNG)', dosyaGir))),
    el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec(), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    el('h2', {}, `Sözleşmeler (${liste.length})`),
    tablo(['Sözleşme', 'Firma', 'Şantiye', 'İmza', 'Bitiş', 'Bedel', 'Yapılan iş', 'Bedelden kalan', 'Durum', ''], liste.map(satir), { sayisal: [5, 6, 7], bos: 'Sözleşme kaydı yok.' })];
}

/* --- Ortaklık hesabı --- */
function ortaklikSayfasi() {
  const e = f3Engel('Ortaklık hesabı'); if (e) return e;
  const ss = smSec;
  const sec = el('div', { class: 'satir filtre yazdirma-yok' }, smSantiyeSec('Şantiye seçin'), btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana'));
  const bas = [el('h1', {}, 'Ortaklık hesabı'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Ortak giderden her ortağın payına düşen tutar, ortağın kendi cebinden ödedikleri (Kim ödedi alanında adı geçen) ve ortağa verilen avans (ortağın carisine yapılan ödeme) karşılaştırılır. Fark eksiyse ortak borçlu, artıysa alacaklıdır.'), sec];
  if (!ss.santiyeId) return [...bas, uyari('s_', 'Hesap şantiye başına yapılır; yukarıdan bir şantiye seçin.')];
  const ekleForm = form([
    { ad: 'cari_ad', etiket: 'Ortak', zorunlu: true, ipucu: 'Germba da bir ortak olarak eklenebilir', oneri: [SH.GERMBA, ...cariOneri('ortak')] },
    { ad: 'pay', etiket: 'Pay (%)', tip: 'para', zorunlu: true },
    { ad: 'aciklama', etiket: 'Açıklama' },
  ], 'Ortağı ekle', async o => {
    if (!(o.pay > 0 && o.pay <= 100)) throw new Error('Pay 0 ile 100 arasında olmalı.');
    const cari = await cariBul(o.cari_ad); await cariTurYaz(cari, 'ortak');
    if (veri.ortaklik.some(x => x.santiye_id === ss.santiyeId && x.cari_id === cari.id)) throw new Error('Bu ortak bu şantiyede zaten var; payını aşağıdan değiştirin.');
    await S.ekle('ortaklik', { santiye_id: ss.santiyeId, cari_id: cari.id, pay: o.pay, aciklama: o.aciklama }); await yenile();
  });
  const r = IH.ortaklikHesabi(veri.ortaklik, veri.cari_hareketleri, veri.cariler, ss.santiyeId);
  const payDegis = x => btn('Payı değiştir', async () => {
    const yeni = X.sayiOku(prompt(`${x.ad} için yeni pay (%):`, String(x.pay).replace('.', ',')) || '');
    if (yeni == null || !(yeni > 0 && yeni <= 100)) return;
    await S.guncelle('ortaklik', x.id, { pay: yeni }); await yenile();
  }, 'kucuk');
  return [...bas, el('h2', { class: 'yazdirma-yok' }, 'Ortak ekle'), el('div', { class: 'yazdirma-yok' }, kutu(ekleForm)),
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, `Ortaklık hesabı · ${santiyeAdi(ss.santiyeId)}`), el('p', { class: 'soluk' }, `Hazırlanma tarihi ${tr(bugun)}`)),
    ozetKutular([['Ortak gider toplamı', r.gider], ['Payların toplamı', `%${String(r.payToplam).replace('.', ',')}`]]),
    r.payUyari ? uyari('k', r.payUyari) : null,
    tablo(['Ortak', 'Pay', 'Payına düşen gider', 'Kendi ödediği', 'Aldığı avans', 'Fark', ''], r.satirlar.map(x => [el('b', {}, x.ad), `%${String(x.pay).replace('.', ',')}`, tl(x.payTutar), tl(x.odedigi), tl(x.avans),
      x.fark < 0 ? rozet(`${tl(-x.fark)} borçlu`, 'k') : x.fark > 0 ? rozet(`${tl(x.fark)} alacaklı`, 'y') : 'Denk',
      el('div', { class: 'satir yazdirma-yok' }, payDegis(x), btn('Sil', () => silOnayli('ortaklik', x.id, `${x.ad} bu şantiyenin ortaklarından çıkarılsın mı? Cari kayıtlarına dokunulmaz.`), 'kucuk tehlike'))]),
      { sayisal: [2, 3, 4], bos: 'Bu şantiyeye ortak eklenmemiş.' })];
}

/* --- Banka hareketlerini cariye at --- */
function bankaDagitimSayfasi() {
  const e = f3Engel('Banka hareketlerini cariye at'); if (e) return e;
  const s = iSec;
  const bekleyen = IH.dagitilacaklar(veri.para_hareketleri, { bugun, gunSiniri: s.bankaGun });
  const neIcinAd = { germba_alim: 'Germba alımı', harcama_karsiligi: 'Harcama karşılığı', diger: 'Diğer' };
  const kimAd = { siz: 'Fettah', sahip: 'Alim bey', germba: 'Germba', diger: 'Diğer' };
  const satirForm = p => {
    const o = IH.bankaOneri(p, veri.para_hareketleri, veri.cariler);
    const santiye = el('select', {}, santiyeSecenek().map(([v, y]) => el('option', { value: v, selected: (o.santiye_id || (veri.santiyeler.length === 1 ? veri.santiyeler[0].id : '')) === v }, y)));
    const lid = 'dl-bc-' + p.id;
    const cari = el('input', { type: 'text', list: lid, placeholder: 'Cari', value: o.cari_id ? cariAdi(o.cari_id) : '' });
    const yon = el('select', {}, [['odeme', 'Ödeme (cariye verdik)'], ['tahsilat', 'Tahsilat (cariden aldık)']].map(([v, y]) => el('option', { value: v, selected: o.cari_yon === v }, y)));
    const oid = 'dl-bo-' + p.id;
    const odeyen = el('input', { type: 'text', list: oid, placeholder: 'Kim ödedi', value: p.kim === 'germba' ? SH.GERMBA : '' });
    const kaydet = async () => {
      if (!santiye.value) throw new Error('Şantiye seçin.');
      if (!cari.value.trim()) throw new Error('Cari yazın.');
      if (yon.value === 'odeme' && !odeyen.value.trim()) throw new Error('Kim ödedi alanını doldurun (Germba, Alim GEÇMEN, Fettah...).');
      const c = await cariBul(cari.value);
      const mk = IH.muhtemelMukerrer(p, veri.cari_hareketleri, c.id);
      if (mk.length && !confirm(`${c.ad} carisinde ${mk.map(h => tr(h.tarih)).join(', ')} tarihinde aynı tutarda (${tl(p.tutar)} TL) elle girilmiş kayıt var. Aynı ödeme iki kez yazılmış olabilir. Yine de cariye yazılsın mı?`)) return;
      await S.guncelle('para_hareketleri', p.id, { santiye_id: santiye.value, cari_id: c.id, cari_yon: yon.value, cari_odeyen: yon.value === 'odeme' ? odeyen.value.trim() : null, cari_yok: false });
      await yenile();
    };
    return el('div', { class: 'satir' }, santiye, cari, el('datalist', { id: lid }, veri.cariler.map(x => el('option', { value: x.ad }))), yon,
      odeyen, el('datalist', { id: oid }, odeyenOnerileri().map(x => el('option', { value: x }))),
      btn('Cariye yaz', kaydet, 'kucuk ana'),
      btn('Cariye ait değil', async () => { await S.guncelle('para_hareketleri', p.id, { cari_yok: true }); await yenile(); }, 'kucuk'),
      o.neden ? el('span', { class: 'soluk' }, 'Öneri: ' + o.neden) : null);
  };
  const atanan = veri.para_hareketleri.filter(p => p.cari_id || p.cari_yok).sort((a, b) => String(b.tarih).localeCompare(String(a.tarih))).slice(0, 30);
  const gunSec = el('select', { onchange: ev => { s.bankaGun = Number(ev.target.value); ciz(); } }, [[30, 'Son 30 gün'], [90, 'Son 90 gün'], [366, 'Son 1 yıl'], [99999, 'Tümü']].map(([v, y]) => el('option', { value: v, selected: s.bankaGun === v }, y)));
  return [el('h1', {}, 'Banka hareketlerini cariye at'),
    el('p', { class: 'soluk' }, 'Para hareketlerindeki her satır bir cariye atılır: şantiye ve cari seçip "Cariye yaz" deyin, carisine ödeme veya tahsilat olarak kendiliğinden yazılır. Aynı karşı tarafa daha önce bir cari seçtiyseniz o önerilir. Kart borcu, maaş ve kişisel hareketler listeye gelmez. Cariyle ilgisi olmayan satır için "Cariye ait değil" deyin.'),
    el('div', { class: 'satir filtre' }, gunSec),
    ozetKutular([['Atanmayı bekleyen', String(bekleyen.length)], ['Tutarı', toplamTL(bekleyen) + ' TL']]),
    el('h2', {}, `Bekleyenler (${bekleyen.length})`),
    bekleyen.length ? el('div', {}, bekleyen.slice(0, 60).map(p => kutu(el('div', { class: 'satir' }, el('b', {}, `${tr(p.tarih)} · ${tl(p.tutar)} TL`),
      el('span', {}, p.taraf || 'Karşı taraf yazılmamış'), el('span', { class: 'soluk' }, `${kimAd[p.kim] || ''} · ${neIcinAd[p.ne_icin] || p.ne_icin}${p.aciklama ? ' · ' + p.aciklama : ''}`)), satirForm(p))))
      : uyari('y', 'Bu aralıkta cariye atanmayı bekleyen banka hareketi yok.'),
    bekleyen.length > 60 ? el('p', { class: 'soluk' }, `İlk 60 satır gösteriliyor; kalan ${bekleyen.length - 60} satır, bunlar bitince görünür.`) : null,
    el('h2', {}, 'Son atananlar'),
    tablo(['Tarih', 'Karşı taraf', 'Tutar', 'Cari', 'Şantiye', 'Yön', ''], atanan.map(p => [tr(p.tarih), p.taraf || '—', tl(p.tutar), p.cari_yok ? rozet('Cariye ait değil') : cariAdi(p.cari_id),
      p.santiye_id ? santiyeAdi(p.santiye_id) : '—', p.cari_yok ? '—' : p.cari_yon === 'tahsilat' ? 'Tahsilat' : `Ödeme${p.cari_odeyen && !SH.germbaMi(p.cari_odeyen) ? ' · ' + p.cari_odeyen : ''}`,
      btn('Geri al', async () => { await S.guncelle('para_hareketleri', p.id, { cari_id: null, santiye_id: null, cari_yon: null, cari_odeyen: null, cari_yok: false }); await yenile(); }, 'kucuk')]),
      { sayisal: [2], bos: 'Henüz atanan yok.' })];
}

/* --- Kart ve ek hesap faizinin şantiyelere dağılımı --- */
function faizDagilimSayfasi() {
  const e = f3Engel('Kart ve ek hesap faizi'); if (e) return e;
  const d = IH.faizDagilimi({ ekstreler: veri.ekstreler, islemler: veri.islemler, kmh: veri.kmh_hareketleri });
  const hesap = id => { const h = veri.hesaplar.find(x => x.id === id); return h ? hesapAdi(h) : '—'; };
  return [el('h1', {}, 'Kart ve ek hesap faizi'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Bankanın kestiği faiz, KKDF, BSMV ve ücret, o dönemde kartın veya ek hesabın hangi şantiye için kullanıldığına göre paylaştırılır. Kartta pay, ekstre dönemindeki şantiyeye bağlı harcamalardır; ek hesapta faizden önceki 31 günde o şantiye için yapılan kullanımlardır. Bu sayfa yalnız rapordur; cari kayıtlarına bir şey yazmaz.'),
    el('div', { class: 'satir filtre yazdirma-yok' }, btn('Yazdır / PDF olarak kaydet', () => window.print(), 'ana')),
    ozetKutular([['Toplam faiz ve masraf', d.toplam], ['Şantiyeye dağıtılamayan', d.dagitilamayan]]),
    d.dagitilamayan ? uyari('s_', 'Bazı dönemlerde kart harcamaları şantiyeye bağlanmamış veya ek hesap kullanımına şantiye seçilmemiş, bu yüzden faiz dağıtılamadı. Kart harcamalarını kart sayfasında "Şantiyeye bağla" ile, ek hesap kullanımlarını ek hesap sayfasında şantiye seçerek girin.') : null,
    el('h2', {}, 'Şantiyelere düşen faiz'),
    tablo(['Şantiye', 'Faiz ve masraf'], d.santiye.map(x => [santiyeAdi(x.santiye_id), tl(x.tutar)]), { sayisal: [1], bos: 'Dağıtılacak faiz bulunamadı.', alt: ['Toplam', tl(d.toplam - d.dagitilamayan)] }),
    el('h2', {}, 'Dönem dönem'),
    tablo(['Tarih', 'Kaynak', 'Kart / hesap', 'Faiz ve masraf', 'Dağılım'], d.satirlar.map(x => [tr(x.tarih), x.kaynak === 'kart' ? 'Kart ekstresi' : 'Ek hesap', hesap(x.hesap_id), tl(x.faiz),
      x.dagilim.length ? x.dagilim.map(y => `${santiyeAdi(y.santiye_id)} ${tl(y.tutar)}`).join(' · ') : rozet('Dağıtılamadı', 's_')]), { sayisal: [3], bos: 'Faiz kaydı yok.' })];
}

/* --- Sabit aylık ödemeler (elektrik, su, kira...) --- */
function aylikSayfasi() {
  const e = f3Engel('Sabit aylık ödemeler'); if (e) return e;
  const s = iSec;
  if (!s.aboneAy) s.aboneAy = gun().slice(0, 7);
  const d = s.aboneDuzen ? veri.abonelikler.find(x => x.id === s.aboneDuzen) : null;
  if (s.aboneDuzen && !d) s.aboneDuzen = null;
  const aForm = form([
    { ad: 'ad', etiket: 'Ad', zorunlu: true, ipucu: 'Örn. Belen şantiye elektriği', deger: d?.ad },
    { ad: 'tur', etiket: 'Tür', tip: 'secim', secenek: Object.entries(IH.ABONELIK_TURLERI), deger: d?.tur || 'elektrik' },
    { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', secenek: santiyeSecenekGenel(), deger: d ? d.santiye_id || '' : smSec.santiyeId },
    { ad: 'kurum_ad', etiket: 'Kurum / ev sahibi (cari)', ipucu: 'Seçilirse ödeme şantiyenin ortak giderine yazılır', oneri: cariOneri(), deger: d?.cari_id ? cariAdi(d.cari_id) : '' },
    { ad: 'abone_no', etiket: 'Abone / sözleşme no', deger: d?.abone_no },
    { ad: 'son_odeme_gunu', etiket: 'Ayın kaçında son ödeme', tip: 'sayi', zorunlu: true, deger: d?.son_odeme_gunu ?? 25 },
    { ad: 'tahmini_tutar', etiket: 'Tahmini aylık tutar (TL)', tip: 'para', deger: d?.tahmini_tutar },
    { ad: 'aciklama', etiket: 'Açıklama', deger: d?.aciklama },
    { ad: 'aktif', etiket: 'Aktif (her ay takip edilsin)', tip: 'onay', deger: d ? d.aktif : true },
  ], d ? 'Değişikliği kaydet' : 'Sabit ödemeyi ekle', async o => {
    if (!(o.son_odeme_gunu >= 1 && o.son_odeme_gunu <= 31)) throw new Error('Son ödeme günü 1 ile 31 arasında olmalı.');
    const cari = o.kurum_ad ? await cariBul(o.kurum_ad) : null;
    if (cari) await cariTurYaz(cari, 'kurum');
    const y = { ad: o.ad, tur: o.tur, santiye_id: o.santiye_id || null, cari_id: cari?.id || null, abone_no: o.abone_no, son_odeme_gunu: o.son_odeme_gunu, tahmini_tutar: o.tahmini_tutar, aciklama: o.aciklama, aktif: o.aktif };
    if (d) await S.guncelle('abonelikler', d.id, y); else await S.ekle('abonelikler', y);
    s.aboneDuzen = null; await yenile();
  }, d ? btn('Vazgeç', () => { s.aboneDuzen = null; ciz(); }) : null);
  const aboneler = veri.abonelikler.filter(kilitUyar), aboneIdler = new Set(aboneler.map(a => a.id)), odemeler = veri.abonelik_odemeleri.filter(o => aboneIdler.has(o.abonelik_id));
  const durum = IH.abonelikDurumu(aboneler, odemeler, { bugun });
  const yeni = IH.abonelikAyiOlustur(aboneler, odemeler, s.aboneAy);
  const ad = id => veri.abonelikler.find(a => a.id === id) || {};
  const ayListe = odemeler.filter(o => o.donem === s.aboneAy).sort((a, b) => a.son_odeme.localeCompare(b.son_odeme));
  const odeme = s.odemeId ? veri.abonelik_odemeleri.find(x => x.id === s.odemeId) : null;
  const odemeForm = odeme ? kutu(el('h3', {}, `Ödendi: ${ad(odeme.abonelik_id).ad} · ${ayYazi(odeme.donem)}`), form([
    { ad: 'tutar', etiket: 'Ödenen tutar (TL)', tip: 'para', zorunlu: true, deger: odeme.tutar },
    { ad: 'odeme_tarihi', etiket: 'Ödeme tarihi', tip: 'tarih', zorunlu: true, deger: bugun },
    { ad: 'odeyen', etiket: 'Kim ödedi', oneri: odeyenOnerileri(), deger: SH.GERMBA },
    { ad: 'odeme_turu', etiket: 'Ödeme şekli', tip: 'secim', secenek: [['', 'Belirtilmedi'], ['eft', 'EFT / havale'], ['nakit', 'Nakit'], ['kart', 'Kredi kartı'], ['diger', 'Diğer']] },
  ], 'Ödendi olarak kaydet', async o => {
    if (!(o.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
    await S.guncelle('abonelik_odemeleri', odeme.id, { odendi: true, tutar: o.tutar, odeme_tarihi: o.odeme_tarihi, odeyen: o.odeyen || SH.GERMBA, odeme_turu: o.odeme_turu });
    s.odemeId = null; await yenile();
  }, btn('Vazgeç', () => { s.odemeId = null; ciz(); }))) : null;
  return [el('h1', {}, 'Sabit aylık ödemeler'),
    el('p', { class: 'soluk yazdirma-yok' }, 'Elektrik, su, internet, kira gibi her ay tekrarlanan ödemeleri bir kez tanımlayın. Her ay "Bu ayın kayıtlarını oluştur" deyin; son ödeme günü yaklaşanlar ve geçenler sabah raporunda hatırlatılır. Şantiye ve kurum seçiliyse ödenince o şantiyenin ortak giderine (Elektrik ve su, Kira...) kendiliğinden yazılır.'),
    odemeForm,
    el('h2', { class: 'yazdirma-yok' }, d ? 'Sabit ödemeyi düzenle' : 'Yeni sabit ödeme'), el('div', { class: 'yazdirma-yok' }, kutu(aForm)),
    ozetKutular([['Aylık tahmini toplam', durum.aylikTahmini], ['Ödenmemiş toplam', durum.acikToplam], ['Son günü yaklaşan', String(durum.yaklasan.length)], ['Son günü geçen', String(durum.geciken.length)]]),
    durum.geciken.length ? uyari('k', el('b', {}, 'Son günü geçen: '), durum.geciken.map(o => `${ad(o.abonelik_id).ad} ${tr(o.son_odeme)}`).join(' · ')) : null,
    el('div', { class: 'satir filtre yazdirma-yok' }, el('input', { type: 'month', value: s.aboneAy, onchange: ev => { s.aboneAy = ev.target.value || bugun.slice(0, 7); ciz(); } }),
      yeni.length ? btn(`Bu ayın kayıtlarını oluştur (${yeni.length})`, async () => { await S.ekle('abonelik_odemeleri', yeni); await yenile(); }, 'ana') : el('span', { class: 'soluk' }, 'Bu ayın kayıtları hazır.'),
      btn('Yazdır / PDF olarak kaydet', () => window.print())),
    el('h2', {}, `${ayYazi(s.aboneAy)} ödemeleri (${ayListe.length})`),
    tablo(['Son gün', 'Ödeme', 'Şantiye', 'Tutar', 'Durum', ''], ayListe.map(o => [vadeRozet(o.son_odeme, o.odendi), ad(o.abonelik_id).ad || '—', ad(o.abonelik_id).santiye_id ? santiyeAdi(ad(o.abonelik_id).santiye_id) : 'Genel',
      o.tutar != null ? tl(o.tutar) : '—', o.odendi ? rozet(`Ödendi ${tr(o.odeme_tarihi)}`, 'y') : rozet('Ödenecek', 's_'),
      el('div', { class: 'satir yazdirma-yok' }, o.odendi ? btn('Geri al', async () => { await S.guncelle('abonelik_odemeleri', o.id, { odendi: false, odeme_tarihi: null }); await yenile(); }, 'kucuk')
        : btn('Ödendi', () => { s.odemeId = o.id; ciz(); window.scrollTo(0, 0); }, 'kucuk ana'), silBtn('abonelik_odemeleri', o.id))]),
      { sayisal: [3], bos: 'Bu ay için kayıt yok. Yukarıdaki düğmeyle oluşturun.', alt: ['Toplam', '', '', toplamTL(ayListe), '', ''] }),
    el('h2', {}, `Tanımlı sabit ödemeler (${aboneler.length})`),
    tablo(['Ad', 'Tür', 'Şantiye', 'Kurum', 'Abone no', 'Son gün', 'Tahmini', ''], aboneler.map(a => [a.ad + (a.aktif === false ? ' (pasif)' : ''), IH.ABONELIK_TURLERI[a.tur], a.santiye_id ? santiyeAdi(a.santiye_id) : 'Genel',
      a.cari_id ? cariAdi(a.cari_id) : '—', a.abone_no || '—', `Ayın ${a.son_odeme_gunu}'i`, a.tahmini_tutar != null ? tl(a.tahmini_tutar) : '—',
      el('div', { class: 'satir yazdirma-yok' }, btn('Düzenle', duzenle('aboneDuzen', a.id), 'kucuk'), btn('Sil', () => silOnayli('abonelikler', a.id, 'Sabit ödeme ve tüm aylık kayıtları silinsin mi? Cariye yazılmış ödemeler de silinir.'), 'kucuk tehlike'))]),
      { sayisal: [6], bos: 'Henüz sabit ödeme tanımlanmamış.' })];
}

/* --- Excel arşivinden aktarım (4. aşama) --- */
let arsivSec = { santiyeId: '', dosyalar: [], ayar: {}, sonuc: null };
async function arsivDosyaOku(dosya) {
  if (/\.xls$/i.test(dosya.name)) throw new Error(`${dosya.name}: eski .xls biçimi okunamıyor. Excel'de açıp "Farklı kaydet > Excel Çalışma Kitabı (.xlsx)" ile kaydedin.`);
  const wb = new window.ExcelJS.Workbook(); await wb.xlsx.load(await dosya.arrayBuffer());
  const sayfalar = [];
  wb.eachSheet(ws => {
    const satirlar = [];
    ws.eachRow({ includeEmpty: true }, (row, no) => {
      if (no > 5000) return;
      const r = [];
      row.eachCell({ includeEmpty: false }, (c, i) => { if (i <= 60) r[i - 1] = c.isMerged && c.master.address !== c.address ? null : c.value; });
      satirlar[no - 1] = Array.from(r, x => x ?? null);
    });
    sayfalar.push({ ad: ws.name, satirlar: Array.from(satirlar, x => x || []) });
  });
  return { ad: dosya.name, bloklar: AA.dosyaAyristir(dosya.name, sayfalar) };
}
function arsivAyar(b) {
  return (arsivSec.ayar[b.anahtar] ||= { tur: b.tur, cariModu: b.cariModu, cariAd: b.cariAd, yil: b.yil || '', tekrarDahil: false });
}
function arsivHesapla() {
  const tum = [], blokSonuc = new Map();
  for (const d of arsivSec.dosyalar) for (const b of d.bloklar) {
    const a = arsivAyar(b);
    const r = AA.blokKayitlari(b, { tur: a.tur, cariModu: a.cariModu, cariAd: a.cariAd, santiyeId: arsivSec.santiyeId || null, yil: Number(a.yil) || null });
    blokSonuc.set(b.anahtar, r); tum.push(...r.kayitlar.map(k => Object.assign(k, { blok: b.anahtar })));
  }
  AA.tekrarIsaretle(tum, veri);
  for (const k of tum) k.secili = k.durum === 'yeni' || (k.durum === 'tekrar' && arsivAyar({ anahtar: k.blok }).tekrarDahil);
  return { tum, blokSonuc };
}
async function arsivYaz(tum) {
  const secili = tum.filter(k => k.secili && k.durum !== 'aktarilmis');
  const oz = AA.ozet(tum, veri.cariler);
  if (!secili.length) throw new Error('Aktarılacak yeni kayıt yok.');
  if (!arsivSec.santiyeId) throw new Error('Önce şantiyeyi seçin.');
  if (veri.v16Yok && secili.some(k => 'donem' in k.satir || 'alan' in k.satir)) throw new Error('Maaş ve harcama aktarımı için Supabase SQL Editor\'de 016_cari_defter.sql bir kez çalıştırılmalı.');
  const soru = `${santiyeAdi(arsivSec.santiyeId)} şantiyesine aktarılacak:\n` +
    `• ${oz.cari_hareketleri.adet} cari hareketi (${tl(oz.cari_hareketleri.tutar)} TL)\n• ${oz.bordro.adet} bordro satırı\n• ${oz.vergi_odemeleri.adet} vergi/SGK ödemesi\n` +
    (oz.yeniCariler.length ? `• ${oz.yeniCariler.length} yeni cari açılacak\n` : '') + '\nExcel dosyalarınız değişmez. Devam edilsin mi?';
  if (!confirm(soru)) return;
  const cariId = new Map(veri.cariler.map(c => [AA.sade(c.ad), c.id]));
  const turu = new Map();
  for (const k of secili) if (k.cariAd && !cariId.has(AA.sade(k.cariAd)) && !turu.has(AA.sade(k.cariAd)))
    turu.set(AA.sade(k.cariAd), { ad: k.cariAd, tur: k.satir.kategori === 'Yevmiye' ? 'taseron' : k.satir.kategori === 'Maaş' ? 'personel' : k.satir.tur === 'pesin' ? 'tedarikci' : null });
  if (turu.size) for (const c of await S.ekle('cariler', [...turu.values()].map(x => (x.tur ? x : { ad: x.ad })))) cariId.set(AA.sade(c.ad), c.id);
  const tablolar = { cari_hareketleri: [], bordro: [], vergi_odemeleri: [] };
  for (const k of secili) tablolar[k.tablo].push(k.cariAd ? { ...k.satir, cari_id: cariId.get(AA.sade(k.cariAd)) } : { ...k.satir });
  const sayi = { eklenen: 0, zatenVar: 0 };
  for (const [t, satirlar] of Object.entries(tablolar)) for (let i = 0; i < satirlar.length; i += 200) {
    const parca = satirlar.slice(i, i + 200);
    try { sayi.eklenen += (await S.ekle(t, parca)).length; } catch (e) {
      if (!/duplicate|23505|unique/i.test(e.message)) throw e;
      for (const s of parca) { try { await S.ekle(t, s); sayi.eklenen++; } catch (e2) { if (/duplicate|23505|unique/i.test(e2.message)) sayi.zatenVar++; else throw e2; } }
    }
  }
  arsivSec.sonuc = `${sayi.eklenen} kayıt aktarıldı${sayi.zatenVar ? `, ${sayi.zatenVar} kayıt zaten vardı` : ''}${turu.size ? `, ${turu.size} yeni cari açıldı` : ''}.`;
  await yenile();
}
function arsivAktarSayfasi() {
  const bas = el('h1', {}, 'Arşivden aktar (Excel)');
  const e = smEngel('Arşivden aktar (Excel)'); if (e) return e;
  if (veri.v12Yok || veri.v14Yok) return [bas, uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Bu bölüm için Supabase SQL Editor'de supabase/migrations/014_arsiv.sql (ve yapılmadıysa 012, 013) bir kez çalıştırılmalı. Mevcut verilere dokunmaz.")];
  const s = arsivSec;
  if (s.santiyeId && !veri.santiyeler.some(x => x.id === s.santiyeId)) s.santiyeId = '';
  const dosyaGir = el('input', { type: 'file', multiple: true, accept: '.xlsx,.xls', onchange: ev => calistir(async () => {
    const hatalar = [];
    for (const d of ev.target.files) {
      if (s.dosyalar.some(x => x.ad === d.name)) continue;
      try { s.dosyalar.push(await arsivDosyaOku(d)); } catch (er) { hatalar.push(er.message); }
      if (!s.santiyeId) s.santiyeId = AA.santiyeTahmin(d.name, veri.santiyeler) || '';
    }
    ev.target.value = ''; s.sonuc = null; ciz();
    if (hatalar.length) alert(hatalar.join('\n'));
  }) });
  const santiyeSec = kilit ? null : el('select', { onchange: ev => { s.santiyeId = ev.target.value; ciz(); } },
    [['', 'Şantiye seçin'], ...veri.santiyeler.map(x => [x.id, x.ad])].map(([v, y]) => el('option', { value: v, selected: s.santiyeId === v }, y)));
  const ust = [bas,
    el('p', { class: 'soluk' }, 'Yedek muhasebe klasöründeki Excel dosyalarını seçin. Dosyalar yalnızca bu tarayıcıda okunur, değiştirilmez. Her tablonun ne olduğu tahmin edilir; siz kontrol edip "Aktar"a basınca kayıtlar seçtiğiniz şantiyeye yazılır. Aynı dosyayı ikinci kez yüklerseniz daha önce aktarılanlar tekrar eklenmez.'),
    uyari('s_', 'IBAN, kimlik, kart ve hesap numarası sütunları okunmaz; açıklamalardaki bu tür numaralar silinir. Bordro satırları taşeron carisine bağlanmadan gelir, çünkü asgari ödemeler cari dosyalarında da yazılı; iki kez düşülmesin.'),
    el('div', { class: 'satir filtre' }, santiyeSec, el('label', { class: 'dugme-dosya' }, 'Excel dosyası seç (.xlsx) ', dosyaGir),
      s.dosyalar.length ? btn('Listeyi temizle', () => { arsivSec = { santiyeId: s.santiyeId, dosyalar: [], ayar: {}, sonuc: null }; ciz(); }, 'kucuk') : null),
    s.sonuc ? uyari('y', s.sonuc) : null];
  if (!s.dosyalar.length) return ust;

  const { tum, blokSonuc } = arsivHesapla();
  const oz = AA.ozet(tum, veri.cariler);
  const durumRozeti = k => k.durum === 'aktarilmis' ? rozet('Aktarılmış', 'y') : k.durum === 'tekrar' ? rozet(k.secili ? 'Tekrar olabilir (aktarılacak)' : 'Tekrar olabilir', 's_') : rozet('Yeni');
  const ozetKutu = kutu(el('h2', {}, 'Aktarılacaklar'),
    el('div', { class: 'izgara' }, [['Cari hareketi', `${oz.cari_hareketleri.adet} · ${tl(oz.cari_hareketleri.tutar)} TL`], ['Bordro satırı', String(oz.bordro.adet)], ['Vergi / SGK ödemesi', String(oz.vergi_odemeleri.adet)],
      ['Muhtemel tekrar (atlanacak)', String(oz.tekrar)], ['Daha önce aktarılmış', String(oz.aktarilmis)], ['Açılacak yeni cari', String(oz.yeniCariler.length)]].map(([a, t]) => kutu(el('div', { class: 'soluk' }, a), el('b', {}, t)))),
    oz.yeniCariler.length ? el('p', { class: 'soluk' }, 'Yeni cariler: ' + oz.yeniCariler.slice(0, 30).join(', ') + (oz.yeniCariler.length > 30 ? ` ve ${oz.yeniCariler.length - 30} tane daha` : '') + '. Adı yanlış olanı aşağıda "Tek cari" ile düzeltebilirsiniz.') : null,
    el('div', { class: 'satir' }, btn(s.santiyeId ? 'Aktar' : 'Önce şantiye seçin', () => arsivYaz(tum), 'ana')));

  const bloklar = s.dosyalar.flatMap(d => d.bloklar);
  const aktif = bloklar.filter(b => arsivAyar(b).tur !== 'atla'), pasif = bloklar.filter(b => arsivAyar(b).tur === 'atla');
  const turSec = b => { const a = arsivAyar(b); return el('select', { onchange: ev => { a.tur = ev.target.value; if (a.tur === 'yevmiye' || a.tur === 'harcama') a.cariModu = 'sabit'; ciz(); } },
    Object.entries(AA.BLOK_TURLERI).map(([v, y]) => el('option', { value: v, selected: a.tur === v }, y))); };
  const blokKutu = b => {
    const a = arsivAyar(b), r = blokSonuc.get(b.anahtar), ks = tum.filter(k => k.blok === b.anahtar);
    const say = d => ks.filter(k => k.durum === d).length;
    const cariAlan = ['gider', 'odeme', 'yevmiye', 'maas', 'harcama'].includes(a.tur) ? el('div', { class: 'satir' },
      a.tur === 'harcama' ? el('span', { class: 'soluk' }, 'Harcamayı yapan kişi (cari)') : el('select', { onchange: ev => { a.cariModu = ev.target.value; ciz(); } }, [['satir', a.tur === 'maas' ? 'Cari: her satırdaki kişi' : 'Cari: her satırdaki "Ödeme alan"'], ['sabit', 'Cari: tek cari']].map(([v, y]) => el('option', { value: v, selected: a.cariModu === v }, y))),
      a.cariModu === 'sabit' || a.tur === 'harcama' ? el('input', { value: a.cariAd || '', placeholder: 'Cari adı', onchange: ev => { a.cariAd = ev.target.value.trim(); ciz(); } }) : null) : null;
    const yilAlan = ['yevmiye', 'maas', 'bordro', 'vergi'].includes(a.tur) ? el('label', {}, 'Yıl (ay yazıp yıl yazmayan satırlar için) ', el('input', { type: 'number', min: 2015, max: 2100, value: a.yil || '', style: 'width:6em', onchange: ev => { a.yil = ev.target.value; ciz(); } })) : null;
    const ornek = ks.slice(0, 6).map(k => {
      const x = k.satir;
      return k.tablo === 'bordro' ? [x.ay, x.ad, tl(x.asgari_tutar), x.odeyen, durumRozeti(k)]
        : k.tablo === 'vergi_odemeleri' ? [tr(x.vade), FH.VERGI_TURLERI[x.tur] || x.tur, tl(x.ana_tutar + x.gecikme + x.komisyon), x.odeyen, durumRozeti(k)]
          : [tr(x.tarih), k.cariAd + (x.kategori ? ` · ${x.kategori}` : ''), tl(x.tutar) + (x.tur === 'borc' ? ' (borç)' : ''), x.odeyen || '—', durumRozeti(k)];
    });
    return kutu(
      el('div', { class: 'satir' }, el('b', {}, `${b.dosya} › ${b.sayfa}${b.no ? ` (${b.no + 1}. tablo)` : ''}`), turSec(b)),
      el('p', { class: 'soluk' }, `Sütunlar: ${b.sutunlar.map(x => x.ham).join(', ')}`),
      cariAlan, yilAlan,
      el('p', {}, `${ks.length} kayıt: ${say('yeni')} yeni, ${say('tekrar')} tekrar olabilir, ${say('aktarilmis')} daha önce aktarılmış. ${r.atlanan} satır boş veya toplam satırı olduğu için atlandı.`),
      say('tekrar') ? el('label', { class: 'onay' }, el('input', { type: 'checkbox', checked: a.tekrarDahil, onchange: ev => { a.tekrarDahil = ev.target.checked; ciz(); } }), 'Tekrar olabilecekleri de aktar (aynı gün, aynı cari, aynı tutar sistemde var)') : null,
      ornek.length ? tablo(k0Basliklar(ks[0]), ornek, { sayisal: [2] }) : null,
      r.uyarilar.length ? el('details', {}, el('summary', {}, `${r.uyarilar.length} satır aktarılmayacak (nedenleri)`),
        el('ul', {}, r.uyarilar.slice(0, 40).map(u => el('li', {}, `Satır ${u.satirNo}: ${u.mesaj}`)), r.uyarilar.length > 40 ? el('li', {}, `… ve ${r.uyarilar.length - 40} satır daha`) : null)) : null);
  };
  return [...ust, ozetKutu,
    el('h2', {}, `Aktarılacak tablolar (${aktif.length})`), ...aktif.map(blokKutu),
    pasif.length ? el('details', {}, el('summary', {}, `Aktarılmayacak tablolar (${pasif.length})`),
      tablo(['Dosya › sayfa', 'Neden', ''], pasif.map(b => [`${b.dosya} › ${b.sayfa}${b.no ? ` (${b.no + 1}. tablo)` : ''}`, b.neden || 'Siz "Aktarma" seçtiniz.', turSec(b)]))) : null];
}
const k0Basliklar = k => k?.tablo === 'bordro' ? ['Ay', 'Ad soyad', 'Asgari', 'Kim ödedi', 'Durum'] : k?.tablo === 'vergi_odemeleri' ? ['Tarih', 'Tür', 'Toplam', 'Kim ödedi', 'Durum'] : ['Tarih', 'Cari · kalem', 'Tutar', 'Kim ödedi', 'Durum'];

const aramaGit = g => { butunYillarIste = true; if (g[0] === 'faturalar') { faturaFiltre = { durum: '', yon: '', ara: g[1], ay: '', odeme: '' }; menudenGit('faturalar'); } else menudenGit(...g); };
const ekstrePdf = () => ({ oku: async b => bellegeAl(b.id, await belgeIcerigi(b)), bellekte: b => bellekDosya.has(b.id), driveOkunur: sayfadaAcilir(), ciz: O.pdfCiz, ac: id => calistir(() => belgeIndir(id)), genislik: Math.min(900, window.innerWidth - 40) });
const SAYFA = { onMuhasebe: () => OM.sayfa(masaCtx()), hareketTablosu: () => HT.sayfa(defterCtx()), ekstre: (...a) => EU.sayfa({ ...santiyeCtx(), oranlar: rapor.oranlar, ekstrePdf: ekstrePdf() }, ...a), personel: () => PE.sayfa(yonetimCtx()), resmi: () => RU.sayfa(santiyeCtx()), silinenler: () => SI.sayfa(santiyeCtx()), postaOzet: () => PZ.sayfa(santiyeCtx()), odemeListesi: () => PU.odemeListesi(yonetimCtx()), borcYasi: () => PU.borcYasi(yonetimCtx()), patronRapor: () => PU.patronRapor(yonetimCtx()), firmalar: () => MU.firmalar(yonetimCtx()), kdv: () => MU.kdv(yonetimCtx()), malzeme: () => MU.malzeme(yonetimCtx()), ara: m => MU.arama({ ...yonetimCtx(), aramaGit }, m), santiyeler: () => SU.santiyeListesi(santiyeCtx()), santiye: santiyeAlani, cariler: cariListesi, ozet: () => SU.ozet(santiyeCtx()), sgk: () => SU.sgkDosyasi(santiyeCtx()), butce: () => YU.butce(yonetimCtx()), nakit: () => YU.nakit(yonetimCtx()), ayKapanis: () => YU.ayKapanis(yonetimCtx()), santiyeGunlugu: () => YU.gunluk(yonetimCtx()), icmal: () => YU.icmal(yonetimCtx()), mutabakat: () => YU.mutabakat(yonetimCtx()), santiyeFatura: () => SU.faturalar(santiyeCtx()), cari: cariSayfasi, yevmiye: () => DU.yevmiyeCizelgesi(defterCtx()), panel, hesaplar, hesapForm, hesap: hesapDetay, donem: donemSayfasi, raporlar, ayarlar, hareketler, aktarim, gelen: gelenIsle, sohbetler, mesajHareket, arsiv, limitler, faturalar, posta: () => (postaVar() ? PK.postaSayfasi(postaCtx()) : [el('h1', {}, 'Posta'), uyari('', `Posta kutusu ${VARSAYILAN_SIRKET} adresine bağlıdır; bu şirkette kullanılmaz.`)]), asistan, puantaj: puantajSayfasi, ortakGider: ortakGiderSayfasi, taseron: taseronSayfasi, bordro: bordroSayfasi, kumulatif: kumulatifSayfasi, cekler: cekSayfasi, daireler: daireSayfasi, vergi: vergiSayfasi,
  masraf: masrafSayfasi, tesellum: tesellumSayfasi, yapiDenetim: yapiDenetimSayfasi, sozlesmeler: sozlesmeSayfasi, ortaklik: ortaklikSayfasi, bankaDagitim: bankaDagitimSayfasi, faizDagilim: faizDagilimSayfasi, aylik: aylikSayfasi, arsivAktar: arsivAktarSayfasi };
// Sol menü kategorilere ayrılır; yeni sayfa eklenince yalnız buraya bir satır eklenir
const MENU = [
  ['Genel', [['panel', 'Panel'], ['onMuhasebe', 'Ön muhasebe masası'], ['hareketTablosu', 'Hareketler tablosu'], ['ara', 'Ara'], ['asistan', 'Asistan']]],
  ['Para', [['hesaplar', 'Kartlar ve hesaplar'], ['ekstre', 'Kart ekstreleri'], ['hareketler', 'Para hareketleri']]],
  ['Şantiye', [['santiyeler', 'Şantiyeler']]],
  ['Tüm şantiyeler', [['cariler', 'Tüm cariler'], ['mutabakat', 'Cari mutabakatı'], ['personel', 'Personel ay sonu'], ['yevmiye', 'Aylık yevmiye çizelgesi'], ['kumulatif', 'Proje kümülatifi'], ['ortakGider', 'Ortak gider ve virman'], ['taseron', 'Taşeron hakediş ve yevmiye'], ['bordro', 'Asgari ücret bordrosu'], ['puantaj', 'Puantaj ve yemek'], ['tesellum', 'Malzeme tesellüm'], ['malzeme', 'Malzeme fiyatları'], ['yapiDenetim', 'Yapı denetim'], ['sozlesmeler', 'Sözleşme arşivi'], ['ortaklik', 'Ortaklık hesabı'], ['masraf', 'Masraf listesi (KDV)']]],
  ['Finans', [['nakit', 'Nakit akışı'], ['borcYasi', 'Borç ve alacak yaşları'], ['odemeListesi', 'Ödeme listesi'], ['butce', 'Şantiyelerin kâr / zararı'], ['cekler', 'Çek takibi'], ['daireler', 'Daire satışı ve taksitler'], ['resmi', 'Resmi ve gerçek hesap'], ['kdv', 'KDV hazırlığı'], ['vergi', 'Vergi ve SGK ödemeleri'], ['bankaDagitim', 'Banka hareketlerini cariye at'], ['faizDagilim', 'Kart ve ek hesap faizi'], ['aylik', 'Sabit aylık ödemeler']]],
  ['Belge ve iletişim', [['faturalar', 'Faturalar'], ['firmalar', 'Fatura firmaları'], ['posta', 'Posta'], ['postaOzet', 'Gelen posta özeti'], ['aktarim', 'Aktarım'], ['arsivAktar', 'Arşivden aktar (Excel)'], ['sohbetler', 'Sohbetler'], ['arsiv', 'Arşiv']]],
  ['Rapor', [['patronRapor', 'Aylık patron raporu'], ['raporlar', 'Raporlar ve Excel'], ['silinenler', 'Silinenler'], ['ayarlar', 'Ayarlar']]],
];
let menuAcik = false;
const postaVar = () => S.aktifSirket()?.varsayilan !== false;   // posta kutusu yalnız varsayılan şirketindir
/* ---------- Şantiye çalışma alanı: listeden bir şantiye seçilince yalnız o şantiyenin sayfaları (js/santiye-ui.js, sekmeler js/santiye-isler.js) ---------- */
const santiyeCtx = () => ({ veri, S, bugun, donemGunu: gun(), sirketAdi: S.aktifSirket()?.ad || VARSAYILAN_SIRKET, kilit, ciz, yenile, yukle, btn, kutu, uyari, rozet, tablo, form, git, menudenGit, cariAc, cariAdi, santiyeAdi, silOnayli, belgeIndir, cariBul, cariTurYaz, ayYazi, vadeRozet, sadelestirAd, FATURA_DURUM,
  hareketler: () => [...veri.cari_hareketleri, ...(veri.v5Yok ? [] : C.turet(veri))],
  dosyaKaydet: async (f, tarih) => (await A.belgeKaydet(ctx(), { ad: f.name, mime: f.type, buffer: await f.arrayBuffer() }, { belge_turu: 'diger', tarih: tarih || bugun })).belge });
const kartOdemeleri = () => [
  ...E.takvim(veri, bugun, 90).filter(x => x.tur === 'son_odeme' && x.girildi && !x.odendi).map(x => ({ tarih: x.tarih, tutar: x.borc - x.odenen, ad: hesapAdi(x.hesap) })),
  ...durumNakitKalemleri(veri, rapor, bugun, 90),
];
const nakitListesi = (santiyeId = '') => YU.nakitKalemleri({ ...veri, kartlar: kartOdemeleri() }, { santiyeId });
const yonetimCtx = () => ({ ...santiyeCtx(), ayarYaz, sayiYazi, sayiOku: X.sayiOku, BIRIMLER: SH.BIRIMLER, nakitKalemleri: nakitListesi, islenecekYevmiyeler: () => (veri.v9Yok ? [] : SH.islenecekYevmiyeler(veri.puantaj, veri.isciler, veri.cari_hareketleri, { bugun, cariler: veri.cariler })) });
const masaCtx = () => ({ ...santiyeCtx(), ayarYaz, taze: () => ({ veri }) });
/* Görünüm seçimi bu tarayıcıda saklanır (js/tema.js) */
/* Pencereli görünüme geçiş ve çıkış sayfayı yeniden kurar; yarım kalan yazı varsa sorulur */
function duzenSec(duzen) {
  const G = window.Gorunum, once = G.oku().duzen;
  if (duzen !== once && [duzen, once].includes('pencereli')) {
    if (!pencerelerBirakilir()) { ciz(); return; }
    G.yaz({ duzen }); location.reload(); return;
  }
  G.yaz({ duzen });
}
function gorunumSecici() {
  const G = window.Gorunum; if (!G) return null;
  const sec = (alan, ad, l) => el('label', {}, ad, el('select', { onchange: e => (alan === 'duzen' ? duzenSec(e.target.value) : G.yaz({ [alan]: e.target.value })) }, l.map(([v, y]) => el('option', { value: v, selected: G.oku()[alan] === v }, y))));
  return el('div', { class: 'ust-arac' }, sec('duzen', 'Görünüm', [['standart', 'Standart'], ['masaustu', 'Masaüstü'], ...(window.innerWidth > 860 || G.oku().duzen === 'pencereli' ? [['pencereli', 'Pencereli']] : [])]), sec('tema', 'Renk', [['otomatik', 'Otomatik'], ['acik', 'Açık'], ['koyu', 'Koyu']]));
}
let sonKilit = null;
function kilitUygula() {
  if (sayfa[0] === 'santiye' && !veri.santiyeler.some(x => x.id === sayfa[1])) sayfa = ['santiyeler'];
  kilit = sayfa[0] === 'santiye' ? sayfa[1] : null;
  if (kilit !== sonKilit) {   // başka şantiyeye geçerken yarım kalan düzenleme ve seçilmiş dosyalar taşınmasın
    for (const s of [smSec, fSec, iSec, puantajSec]) for (const a of Object.keys(s)) if (/Duzen$|^(ciroId|cekleOdeId|odemeId)$/.test(a)) s[a] = null; else if (a === 'taseronId' || a === 'daireId') s[a] = '';
    for (const s of [smSec, puantajSec]) s.santiyeId = kilit || '';
    arsivSec = { santiyeId: kilit || '', dosyalar: [], ayar: {}, sonuc: null };
    santiyeFiltre = { santiyeId: kilit || '', cariId: '' }; cariDuzen = null; faturaDuzen = null; cariSec = { ...cariSec, id: '' };
    DU.yevmiyeSantiyesi(kilit || ''); SU.sifirla(); YU.sifirla(); MU.sifirla(); sonKilit = kilit;
  }
}
function santiyeAlani(id, sekme = 'ozet', ...ek) {
  if (sekme !== 'cari' && !SEKME_ANAHTARLARI.has(sekme)) sekme = 'ozet';
  const [grup] = sekmeGrubu(sekme);
  const icerik = SAYFA[sekme](...ek).flat(Infinity).filter(Boolean);
  if (sekme !== 'cari') icerik.filter(x => x.tagName === 'H1').forEach(h => { icerik[icerik.indexOf(h)] = el('h2', { class: 'sayfa-basligi' }, ...h.childNodes); });
  return [SU.baslik(santiyeCtx(), { id, sekme, grup }), ...icerik];
}
const VARSAYILAN_SIRKET = 'Germba İnşaat';
const donemYazi = () => `${S.aktifSirket()?.ad || VARSAYILAN_SIRKET} · ${yil}`;
/* Sayfanın üstündeki dönem bilgisi: listede ne gösterildiği ve öbür yıllara geçiş */
function donemBandi(tur) {
  const gecmis = yil < Number(bugun.slice(0, 4));
  if (tur === 'surekli') return gecmis ? kutuBant('Bu sayfa işin başından bugüne toplamı gösterir; dönem seçimi burayı değiştirmez.') : null;
  if (!tur) return null;
  const degistir = btn(butunYillar ? `Yalnız ${yil} yılını göster` : 'Bütün yılları göster', () => { butunYillar = !butunYillar; ciz(); }, 'kucuk');
  return kutuBant(butunYillar ? 'Bütün yıllar gösteriliyor. ' : tur === 'devirli' ? `${yil} dönemi. Önceki yılların kalanı "devir" satırındadır. ` : `${yil} dönemi. `, degistir);
}
const kutuBant = (...c) => el('div', { class: 'donem-bandi yazdirma-yok' }, ...c);
/* Sayfa çizilirken veri seçili yılın görünümüdür; çizim bitince tam veriye dönülür */
function sayfaIcerigi() {
  const ic = sayfa[0] === 'santiye' ? sayfa[2] || 'ozet' : sayfa[0], tur = sayfaTuru(ic);
  const duzenleniyor = ic === 'faturalar' && (faturaPaket || faturaDuzen);   // mükerrer ve bağlantı denetimi bütün faturalara bakar
  if (tur && !butunYillar && !duzenleniyor) veri = donemGorunumu(tam, yil, ic, C.turet, Number(bugun.slice(0, 4)));
  try { return [duzenleniyor ? null : donemBandi(tur), ...SAYFA[sayfa[0]](...sayfa.slice(1))].flat().filter(Boolean); } finally { veri = tam; }
}
let kaydirmaSifirla = true;
const kayanlar = () => [...document.querySelectorAll('.icerik, .icerik .tablo')];
/* ---------- Pencereli görünüm (js/pencere.js yönetir, js/pencere-bag.js bağlar). Her pencere sitenin kendisidir; veri masaüstünden gelir. ---------- */
let PM = null;
const masaustu = PENCERELI ? el('div', { hidden: true }) : null;
const duzenAnahtari = () => 'muhasebe_pencereler:' + (S.aktifSirket()?.id || '');
const icPencere = p => p.govde.querySelector('iframe')?.contentWindow?.__pencere;
const pencerelerBirakilir = () => !PM || !PM.liste().some(p => icPencere(p)?.mesgul()) || confirm('Açık pencerelerde kaydedilmemiş yazı veya süren bir iş var. Yine de devam edilsin mi?');
function kabukCiz() {
  document.getElementById('kok').replaceChildren(); masaustu.hidden = false;
  if (PM) return;
  document.body.append(masaustu);
  const ad = ([k, a]) => [a, [k]];
  PM = masaustuKur({ kap: masaustu, sirket: donemYazi(),
    menu: () => MENU.map(([g, l]) => [g, [...l.filter(([k]) => !['posta', 'postaOzet'].includes(k) || postaVar()).map(ad), ...(g === 'Şantiye' ? veri.santiyeler.filter(x => x.aktif !== false).map(x => [x.ad, ['santiye', x.id]]) : [])]]),
    kisayollar: [['panel', 'Panel', ['panel']], ['sohbet', 'Sohbetler', ['sohbetler']], ['cari', 'Cariler', ['cariler']], ['odeme', 'Ödeme listesi', ['odemeListesi']], ['santiye', 'Şantiyeler', ['santiyeler']]],
    sag: [gorunumSecici(), btn('Dönem', donemEkrani), S.DENEME ? null : btn('Çıkış', () => { if (pencerelerBirakilir()) return cik(); })],
    icerikYap: p => el('iframe', { 'data-pencere': String(p.no), title: p.baslik, src: location.pathname }),
    kapanabilir: p => {
      if (p.ek?.kapat) p.ek.kapat();
      return !icPencere(p)?.mesgul() || confirm(`"${p.baslik}" penceresinde kaydedilmemiş yazı veya süren bir iş var. Kapatılsın mı?`);
    },
    duzenDegisti: d => { try { localStorage.setItem(duzenAnahtari(), JSON.stringify(d)); } catch { /* depolama kapalı: düzen hatırlanmaz */ } } });
  ortak.dinle((kimden) => {
    if (kimden) veriKoy(ortak.al());
    setTimeout(() => { for (const p of PM.liste()) if (p.no !== kimden) try { icPencere(p)?.tazele(); } catch (e) { console.error(e); } });   // kaydeden pencere beklemesin
  });
  window.__kabuk = { ortak, sirket: () => S.aktifSirket(), yil: () => yil, bellek: () => S.bellekPaylas(),
    bilgi: no => PM.bul(no), adla: (no, ...a) => PM.adla(no, ...a), odakla: no => PM.odakla(no), kapat: no => PM.kapat(no, true), cikildi: () => location.reload(),
    ac: (yol, ek) => PM.ac([...yol], { baslik: 'Açılıyor…', ek, saklanmaz: yol[0] === 'mesajHareket' }),
    belge: ({ id, mesaj }) => (mesaj ? sohbetDosyaAc(mesaj) : belgeGoster(id)) };
  let kayitli = []; try { kayitli = duzenCoz(localStorage.getItem(duzenAnahtari())); } catch { /* depolama kapalı */ }
  for (const { yol, ...yer } of kayitli) PM.ac(yol, { yer, baslik: 'Açılıyor…', yeni: true });
  if (!kayitli.length) PM.ac(['panel'], { baslik: 'Panel' });
}
/* Belge aynı anda bir kez açılır; açıksa öne gelir */
function belgeKabi(b) {
  const mevcut = PM.liste().find(p => p.yol[0] === 'belge' && p.yol[1] === b.id);
  if (mevcut) { PM.odakla(mevcut.no); return null; }
  return el('div', { class: 'pm-belge' });
}
function belgeyiAc(b, kap, acik) {
  const p = PM.ac(['belge', b.id], { baslik: b.ad || 'Belge', icerik: kap, saklanmaz: true, ek: { kapat: acik.kapat } });
  new MutationObserver(() => { if (!kap.childElementCount) PM.kapat(p.no, true); }).observe(kap, { childList: true });   // Escape ile kapanınca pencere de gider
}
function pencereIciCiz() {
  document.getElementById('kok').replaceChildren(el('div', { class: 'duzen' }, el('div', { class: 'icerik' }, el('main', {}, ...sayfaIcerigi()))));
  KABUK.adla(sayfaAdi({ sayfa, h1: document.querySelector('main h1')?.textContent, menu: MENU, santiye: kilit && santiyeAdi(kilit) }), sayfa);
}
function pencereIciKur() {
  document.documentElement.setAttribute('data-pencere', '');
  addEventListener('pointerdown', () => KABUK.odakla(), true);
  addEventListener('input', e => { if (e.target.type !== 'search' && !e.target.closest('.sb-kap,.filtre,.ht')) kirli = true; }, true);
  window.__pencere = { mesgul: () => kirli || mesgulMu(window), tazele: () => {
    if (!veri) return;
    bekleyen = ortak.al();
    if (!kirli && !mesgulMu(window) && !['ayarlar', 'aktarim', 'arsivAktar', 'onMuhasebe', 'posta', 'asistan'].includes(sayfa[0])) { ciz(); return; }
    if (!document.querySelector('.pencere-serit')) document.querySelector('main')?.prepend(el('div', { class: 'pencere-serit', role: 'status' }, 'Başka pencerede kayıt değişti.', btn('Bu sayfayı yenile', () => { if (!kirli || confirm('Bu sayfada kaydedilmemiş yazı silinir. Yenilensin mi?')) ciz(); }, 'kucuk')));
  } };
}
async function pencereIciBasla() {
  const p = KABUK.bilgi();
  S.bellekPaylas(KABUK.bellek()); S.sirketSec(KABUK.sirket()); yil = KABUK.yil();
  if (p.yol[0] === 'mesajHareket') seciliMesaj = p.ek;
  sayfa = [...p.yol]; veriKoy(ortak.al());
  if (!SAYFA[sayfa[0]]) sayfa = ['panel'];
  try { ciz(); } catch { sayfa = ['panel']; ciz(); }   // kayıtlı pencerenin gösterdiği kayıt silinmiş olabilir
}
function ciz() {
  if (PENCERELI) return kabukCiz();
  if (bekleyen) { veriKoy(bekleyen); bekleyen = null; }
  kirli = false;
  const yerler = kaydirmaSifirla ? [] : kayanlar().map(x => [x.scrollTop, x.scrollLeft]); kaydirmaSifirla = false;   // masaüstü düzeninde sayfa değil içerik kayar
  kilitUygula();
  if (KABUK) { pencereIciCiz(); kayanlar().forEach((x, i) => { if (yerler[i]) [x.scrollTop, x.scrollLeft] = yerler[i]; }); return; }
  const aktif = ['hesap', 'donem', 'hesapForm', 'limitler'].includes(sayfa[0]) ? 'hesaplar' : sayfa[0] === 'gelen' ? 'aktarim' : sayfa[0] === 'mesajHareket' ? 'sohbetler' : sayfa[0] === 'cari' ? 'cariler' : sayfa[0];
  const sec = (...k) => { menuAcik = false; menudenGit(...k); };
  const oge = (k, ad, ...ek) => el('button', { type: 'button', class: 'menu-oge' + (ek.length ? ' menu-alt' : '') + ((ek.length ? kilit === ek[0] : k === aktif) ? ' secili' : ''), onclick: () => calistir(() => sec(k, ...ek)) }, ad);
  const yan = el('aside', { class: 'yan' + (menuAcik ? ' acik' : '') },
    el('div', { class: 'yan-ust' }, el('b', {}, 'Muhasebe Otomasyon'), el('div', { class: 'donem-sec' }, el('span', {}, donemYazi()), btn('Değiştir', donemEkrani, 'kucuk'))),
    el('nav', {}, MENU.map(([g, l]) => [g, l.filter(([k]) => !['posta', 'postaOzet'].includes(k) || postaVar())]).map(([grup, ogeler]) => grup === 'Tüm şantiyeler'
      ? el('details', { class: 'menu-grup', open: ogeler.some(([k]) => k === aktif) }, el('summary', { class: 'menu-baslik' }, grup), ogeler.map(([k, ad]) => oge(k, ad)))
      : el('div', { class: 'menu-grup' }, el('div', { class: 'menu-baslik' }, grup), ogeler.map(([k, ad]) => oge(k, ad)),
        grup === 'Şantiye' ? veri.santiyeler.filter(x => x.aktif !== false).slice(0, 15).map(x => oge('santiye', x.ad, x.id)) : null))),
    el('div', { class: 'yan-alt' }, gorunumSecici(), S.DENEME ? null : btn('Çıkış', cik, 'kucuk')));
  const ustBar = el('header', { class: 'ust-bar' }, el('button', { type: 'button', class: 'menu-ac', 'aria-label': 'Menü', onclick: () => { menuAcik = !menuAcik; ciz(); } }, '☰'), el('b', {}, donemYazi()));
  document.getElementById('kok').replaceChildren(el('div', { class: 'duzen' }, yan,
    menuAcik ? el('div', { class: 'perde', onclick: () => { menuAcik = false; ciz(); } }) : null,
    el('div', { class: 'icerik' }, ustBar, el('main', {}, S.DENEME ? uyari('s_', 'DENEME MODU: Supabase bağlı değil. Şifre koruması yoktur; veriler yalnızca bu tarayıcıda durur ve bildirim gönderilmez.') : null,
      ...sayfaIcerigi()))));
  kayanlar().forEach((x, i) => { if (yerler[i]) [x.scrollTop, x.scrollLeft] = yerler[i]; });
}
async function cik() { if (KABUK) return KABUK.cikildi(); donemUnut(); await S.cikis(); location.reload(); }

function girisEkrani() {
  const bilgi = el('p', { class: 'ipucu' });
  const unuttum = el('button', { type: 'button', onclick: () => calistir(async () => {
    const e = f.gir.e.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) throw new Error('Önce e-posta adresini yaz, sonra "Şifremi unuttum"a bas.');
    unuttum.disabled = true;
    try { await S.sifreSifirla(e); } finally { unuttum.disabled = false; }
    bilgi.textContent = 'Bu e-posta kayıtlıysa şifre yenileme bağlantısı gönderildi. Gelen kutunu ve spam klasörünü kontrol et.';
  }) }, 'Şifremi unuttum');
  const f = form([{ ad: 'e', etiket: 'E-posta', zorunlu: true }, { ad: 's', etiket: 'Şifre', tip: 'sifre', zorunlu: true }, { ad: 'k', etiket: 'Sekme kapansa da bu cihazda açık kalsın', tip: 'onay', deger: S.oturumAyari().kalici }], 'Giriş yap', async o => { S.oturumAyarYaz({ kalici: o.k }); S.hareket(true); await S.giris(o.e, o.s); await basla(); }, unuttum);
  document.getElementById('kok').replaceChildren(el('div', { class: 'kutu giris' }, el('h1', {}, 'Muhasebe Otomasyon'), f, bilgi));
}
// E-postadaki bağlantıyla gelindiğinde yeni şifre belirlenir; şifre yalnızca Supabase'e gider, hiçbir yerde saklanmaz
function yeniSifreEkrani() {
  document.getElementById('kok').replaceChildren(el('div', { class: 'kutu giris' }, el('h1', {}, 'Yeni şifre belirle'),
    form([{ ad: 's1', etiket: 'Yeni şifre (en az 8 karakter)', tip: 'sifre', zorunlu: true }, { ad: 's2', etiket: 'Yeni şifre (tekrar)', tip: 'sifre', zorunlu: true }], 'Şifreyi kaydet', async o => {
      if (o.s1.length < 8) throw new Error('Şifre en az 8 karakter olmalı.');
      if (o.s1 !== o.s2) throw new Error('İki şifre aynı değil.');
      await S.sifreDegistir(o.s1);
      history.replaceState(null, '', location.pathname);
      alert('Şifren değişti. Bundan sonra yeni şifrenle giriş yapacaksın.');
      await basla();
    })));
}
/* ---------- Şirket ve dönem seçimi: her girişte sorulur, aynı sekmede sayfa yenilenince sorulmaz. Son seçim hazır gelir. ---------- */
const DONEM = 'muhasebe_donem';
const depoOku = d => { try { return JSON.parse(d.getItem(DONEM)); } catch { return null; } };
const depoYaz = (d, v) => { try { d.setItem(DONEM, JSON.stringify(v)); } catch { /* depolama kapalı: her açılışta sorulur */ } };
const donemUnut = () => { try { sessionStorage.removeItem(DONEM); } catch { /* yok */ } };
async function donemEkrani() {
  const sirketler = await S.sirketleriOku(), once = S.aktifSirket();
  const son = depoOku(sessionStorage) || depoOku(localStorage) || {};
  let secili = sirketler.find(x => x.id === son.sirket) || sirketler[0] || null;
  const kap = el('div', {});
  const goster = async () => {
    S.sirketSec(secili);
    let yillar; try { yillar = yilSecenekleri(await S.ilkTarih(), bugunTarih()); } finally { if (veri) S.sirketSec(once); }   // vazgeçilirse açık şirket değişmesin
    const bu = Number(bugunTarih().slice(0, 4)), secYil = el('select', {}, yillar.map(y => el('option', { value: String(y), selected: y === (yillar.includes(son.yil) ? son.yil : bu) }, String(y))));
    const sirketSecim = sirketler.length ? el('select', { onchange: e => calistir(async () => { secili = sirketler.find(x => x.id === e.target.value); await goster(); }) }, sirketler.map(x => el('option', { value: x.id, selected: x.id === secili.id }, x.ad))) : el('b', {}, VARSAYILAN_SIRKET);
    const ac = async () => {
      const v = { sirket: secili?.id || null, yil: Number(secYil.value) };
      depoYaz(sessionStorage, v); depoYaz(localStorage, v);
      if (veri) { location.reload(); return; }   // açık ekrandaki seçimler ve yarım formlar öbür şirkete taşınmasın
      window.Acilis?.basla('veri'); let acildi = false;
      try { await donemAc(v); acildi = true; } finally { window.Acilis?.bitir(acildi && 'veri'); }
    };
    doldur(kap, el('form', { onsubmit: e => { e.preventDefault(); calistir(ac); } }, el('label', {}, 'Şirket', sirketSecim), el('label', {}, 'Dönem', secYil),
      el('p', { class: 'soluk' }, 'Seçtiğiniz yılın kayıtları açılır. Önceki yıllardan kalan borç, cari defterinin ilk satırında "devir" olarak gelir.'),
      el('div', { class: 'satir' }, el('button', { class: 'ana', type: 'submit' }, 'Aç'), veri ? btn('Vazgeç', () => { menuAcik = false; ciz(); }) : S.DENEME ? null : btn('Çıkış', cik))),
    sirketler.length ? el('details', {}, el('summary', {}, 'Yeni şirket ekle'), form([{ ad: 'ad', etiket: 'Şirketin adı', zorunlu: true }], 'Şirketi ekle', async o => {
      const ad = o.ad.slice(0, 120); if (ad.length < 2) throw new Error('Şirket adı en az 2 harf olmalı.');
      if (sirketler.some(x => sadelestirAd(x.ad) === sadelestirAd(ad))) throw new Error('Bu adla bir şirket zaten var.');
      if (!confirm(`"${ad}" adıyla boş bir defter açılsın mı? Eklenen şirket silinemez, adı sonradan değiştirilebilir.`)) return;
      secili = await S.sirketEkle(ad); sirketler.push(secili); await goster();
    })) : null);
  };
  await goster();
  if (masaustu) masaustu.hidden = true;   // pencereler açık kalır, vazgeçilirse geri gelir
  document.getElementById('kok').replaceChildren(el('div', { class: 'kutu giris' }, el('h1', {}, 'Şirket ve dönem'), kap));
}
/* Seçimle açar; seçim artık geçerli değilse false */
async function donemAc(v) {
  const sirketler = await S.sirketleriOku(), s = sirketler.find(x => x.id === v.sirket) || null;
  if ((sirketler.length && !s) || !Number.isInteger(v.yil)) return false;
  S.sirketSec(s); yil = v.yil;
  await yukle(); ciz(); return true;
}
// Ayarlar'da seçilen süre boyunca işlem yapılmazsa veya oturum başka cihazdan sonlandırılırsa giriş ekranına dönülür
['click', 'keydown', 'touchstart'].forEach(t => addEventListener(t, () => { if (!S.sureDoldu()) S.hareket(); }, { passive: true }));
let sonBakis = Date.now();
async function oturumaBak() {
  if (!await S.oturum()) { if (veri) location.reload(); return; }   // başka sekmeden çıkıldı
  if (S.sureDoldu()) return cik();
  if (document.hidden || Date.now() - sonBakis < 110000) return;
  sonBakis = Date.now(); if (!await S.oturumGecerli()) await cik();
}
if (!S.DENEME && !KABUK) { setInterval(() => oturumaBak().catch(() => { /* ağ yok: sonraki dakika */ }), 60000); document.addEventListener('visibilitychange', () => oturumaBak().catch(() => { /* ağ yok */ })); }

async function basla() {
  if (KABUK) { pencereIciKur(); return pencereIciBasla(); }
  let o = await S.oturum();
  if (o && !S.DENEME && !S.kurtarma() && S.sureDoldu()) { await S.cikis(); o = null; }
  if (!o) return girisEkrani();
  S.hareket(true);
  if (S.kurtarma()) return yeniSifreEkrani();
  const v = depoOku(sessionStorage);
  if (!v || !await donemAc(v)) await donemEkrani();
}
basla().then(() => window.Acilis?.bitir(veri ? 'hepsi' : 'giris'), e => { window.Acilis?.bitir(); document.getElementById('kok').textContent = 'Başlatılamadı: ' + e.message; });
