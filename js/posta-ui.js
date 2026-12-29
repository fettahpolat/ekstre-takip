/* Posta kutusu ekranı (017): Gmail gibi çalışan posta istemcisi.
   Hesaplar js/posta-kutu.js'te (saf), güvenlik js/posta-analiz.js'te, sunucu işleri Supabase'deki "posta" fonksiyonunda.
   Bu dosya yalnız ekran: sol menü, konuşma listesi, okuma görünümü, yazma pencereleri, ayarlar, klavye kısayolları.
   Ekranın kökü (kok) kalıcıdır: uygulama yeniden çizildiğinde yazma pencereleri ve arama kutusu kaybolmaz.
   Posta HTML'i betik çalıştırmayan bir çerçevede (sandbox) ve uzak resimleri engelleyen güvenlik kuralıyla gösterilir. */
import { el } from './dom.js';
import * as K from './posta-kutu.js';
import * as PA from './posta-analiz.js';
import * as O from './okuma.js';
import { paketle, taslakEkYolu } from './posta-parca.js';

let C = null;                                     // ui.js bağlamı: { veri, S, ayarYaz, yenile, belgeIndir }
const D = { klasor: 'gelen', kategori: '', ara: '', sayfa: 0, secili: new Set(), acik: null, odak: 0, acilan: new Set(), resimIzin: new Set(), yanMenu: false, gTusu: 0 };
const icerik = new Map(), yukleniyor = new Set(), hatalar = new Map();
const pencereler = [];                            // açık yazma pencereleri
let bildirim = null, bildirimZaman = null;
const kok = el('div', { class: 'pk' });
const yaziKatmani = el('div', { class: 'pk-yazi-katman' });
const bildirimKutusu = el('div', { class: 'pk-bildirim', role: 'status' });
const diyalogKatmani = el('div', { class: 'pk-diyalog-katman' });   // pencereler yeniden çizimde kaybolmasın
const yukseklik = new Map();   // çerçeve yükseklikleri: yeniden çizimde sayfa zıplamasın
const araKutusu = el('input', { type: 'search', class: 'pk-ara', placeholder: 'Postalarda ara', 'aria-label': 'Postalarda ara',
  onkeydown: e => { if (e.key === 'Enter') { D.ara = araKutusu.value.trim(); D.sayfa = 0; D.acik = null; D.secili.clear(); ciz(); } if (e.key === 'Escape') araKutusu.blur(); } });

/* ---------- veri ve ayarlar ---------- */
const V = () => C.veri;
const doldur = (n, ...c) => n.replaceChildren(...c.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
const hesap = () => V().ayarlar.find(a => a.anahtar === 'posta_durum')?.deger?.hesap || V().postalar.find(p => p.hesap)?.hesap || 'info@germbainsaat.com';
const ayar = (k, v = {}) => V().ayarlar.find(a => a.anahtar === k)?.deger ?? v;
const ayarlar = () => ({ ad: '', imza: '', geriAl: 5, boyut: 50, resimler: 'sor', kategoriler: true, konusma: true, ...ayar('posta_ayar') });
const etiketler = () => ayar('posta_etiketler', []);
const filtreler = () => ayar('posta_filtreleri', []);
const kurallar = () => ({ engelli: [], guvenilir: [], ...ayar('posta_kurallari') });
async function ayarKaydet(k, v) { await C.ayarYaz(k, v); V().ayarlar = await C.S.tabloOku('ayarlar'); }
const RENKLER = ['#1a73e8', '#188038', '#e37400', '#d93025', '#9334e6', '#00897b', '#5f6368', '#c2185b'];
const etiketRengi = ad => etiketler().find(e => e.ad === ad)?.renk || '#5f6368';
const v17 = () => !V().v17Yok;

/* ---------- sunucu (Supabase "posta" fonksiyonu) ---------- */
/* Dosyalar base64'e çevrilmeden tek istekte gider; tarayıcı büyük dosyayı belleğe almaz */
async function cagirDosyali(bilgi, dosyalar) { return C.S.DENEME ? deneme(bilgi) : C.S.fonksiyon('posta', new Blob(paketle(bilgi, dosyalar), { type: 'application/octet-stream' })); }
/* Taslak ekleri posta sunucusunda durur (deneme modunda bu tarayıcıda; eski taslaklarınki depoda) */
async function taslakEkYaz(e) {
  if (!C.S.DENEME) return (await cagirDosyali({ islem: 'taslak_ek', ad: e.ad, tur: e.tur }, [e.dosya])).yol;
  const yol = `deneme/posta-taslak/${crypto.randomUUID()}`; await C.S.dosyaYaz(yol, e.dosya); return yol;
}
const taslakEkOku = yol => (taslakEkYolu(yol) ? cagir({ islem: 'taslak_ek_oku', yol }) : C.S.dosyaOku(yol));
const taslakEkSil = yol => (taslakEkYolu(yol) ? cagir({ islem: 'taslak_ek_sil', yol }) : C.S.dosyaSil(yol)).catch(() => {});
async function cagir(govde) { return C.S.DENEME ? deneme(govde) : C.S.fonksiyon('posta', govde); }
const kucukHata = e => String(e?.message || e).replace(/^Error:\s*/, '');
function bildir(metin, { geriAl, eylem, sure = 7000 } = {}) {
  clearTimeout(bildirimZaman);
  bildirim = { metin, geriAl, eylem };
  doldur(bildirimKutusu, el('span', {}, metin),
    geriAl ? el('button', { type: 'button', onclick: async () => { bildirimKapat(); await calis(geriAl); } }, 'Geri al') : null,
    eylem ? el('button', { type: 'button', onclick: async () => { bildirimKapat(); await calis(eylem.is); } }, eylem.ad) : null,
    el('button', { type: 'button', class: 'pk-kapat', 'aria-label': 'Kapat', onclick: bildirimKapat }, '×'));
  bildirimKutusu.classList.add('acik');
  if (sure) bildirimZaman = setTimeout(bildirimKapat, sure);
}
function bildirimKapat() { bildirim = null; bildirimKutusu.classList.remove('acik'); }
async function calis(f) { try { await f(); } catch (e) { bildir('Hata: ' + kucukHata(e), { sure: 12000 }); console.error(e); } }

/* Postaları yerelde günceller (ekran hemen değişir), veritabanına yazar; okundu ve yıldız sunucudaki postaya da yazılır */
async function guncelle(idler, alanlar, { sunucu = true } = {}) {
  idler = [...new Set(idler)].filter(Boolean);
  if (!idler.length) return;
  const satirlar = V().postalar.filter(p => idler.includes(p.id));
  const eski = satirlar.map(p => ({ id: p.id, ...Object.fromEntries(Object.keys(alanlar).map(k => [k, p[k]])) }));
  for (const p of satirlar) Object.assign(p, alanlar);
  ciz();
  for (let i = 0; i < idler.length; i += 20) await Promise.all(idler.slice(i, i + 20).map(id => C.S.guncelle('postalar', id, alanlar)));
  if (sunucu && !C.S.DENEME && ('okundu' in alanlar || 'yildiz' in alanlar)) {
    const uidli = satirlar.filter(p => p.uid).map(p => p.id);
    if (uidli.length) cagir({ islem: 'bayrak', ids: uidli, ...('okundu' in alanlar ? { okundu: alanlar.okundu } : {}), ...('yildiz' in alanlar ? { yildiz: alanlar.yildiz } : {}) }).catch(() => {});
  }
  return async () => { for (const e of eski) { const { id, ...a } = e; Object.assign(V().postalar.find(p => p.id === id) || {}, a); await C.S.guncelle('postalar', id, a); } ciz(); };
}
async function yenidenOku() { V().postalar = await C.S.tabloOku('postalar'); ciz(); }

/* ---------- konuşmalar ve klasörler ---------- */
let onbellek = { anahtar: null, liste: [] };
function tumKonusmalar() {
  const l = V().postalar, anahtar = l.length + ':' + l.reduce((t, p) => t + (p.okundu ? 1 : 0) + (p.yildiz ? 2 : 0) + (p.cop ? 4 : 0) + (p.arsiv ? 8 : 0), 0) + ':' + (l.at(-1)?.id || '');
  if (onbellek.anahtar !== anahtar || onbellek.veri !== l) {
    onbellek = { anahtar, veri: l, liste: ayarlar().konusma ? K.konusmalar(l, { hesap: hesap() }) : l.map(p => K.konusmaOzet([p])).sort((a, b) => b.siraTarih.localeCompare(a.siraTarih)) };
  }
  return onbellek.liste;
}
const simdi = () => new Date().toISOString();
function konusmaKlasorde(k, klasor) {
  const s = simdi(), l = k.postalar.filter(p => K.klasordeMi(p, klasor, s));
  return l.length ? { ...K.konusmaOzet(l, s), id: k.id, tum: k } : null;
}
const kategoriOf = k => { const p = [...k.postalar].reverse().find(x => !x.gonderildi && !x.taslak) || k.son; return p.kategori || PA.kategoriBul(p); };
function gorunenListe() {
  const s = simdi();
  if (D.ara) {
    const q = K.aramaCoz(D.ara), kl = K.aramaKlasoru(q);
    return tumKonusmalar().map(k => {
      const l = k.postalar.filter(p => (kl ? K.klasordeMi(p, kl, s) : !p.cop && !K.karantinada(p)) && K.aramaUyar(p, q, s));
      return l.length ? { ...K.konusmaOzet(k.postalar, s), id: k.id, tum: k, eslesen: l } : null;
    }).filter(Boolean);
  }
  let l = tumKonusmalar().map(k => konusmaKlasorde(k, D.klasor)).filter(Boolean);
  if (D.klasor === 'gelen' && ayarlar().kategoriler && D.kategori) l = l.filter(k => kategoriOf(k) === D.kategori);
  return l;
}
const okunmamisSay = klasor => tumKonusmalar().filter(k => { const x = konusmaKlasorde(k, klasor); return x && x.okunmamis; }).length;
const sayi = klasor => tumKonusmalar().filter(k => konusmaKlasorde(k, klasor)).length;
const kisiAdi = (ad, adres) => (K.adresGecerli(adres) && adres.toLowerCase() === hesap().toLowerCase() ? 'ben' : ad || adres || '?');
function katilimcilar(k) {
  const l = [];
  for (const p of k.postalar) {
    const ad = p.taslak ? 'Taslak' : p.gonderildi ? 'ben' : kisiAdi(p.gonderen_ad, p.gonderen_adres);
    if (!l.includes(ad)) l.push(ad);
  }
  const s = l.slice(-3).join(', ');
  return k.sayi > 1 ? `${s} (${k.sayi})` : s;
}

/* ---------- küçük ekran parçaları ---------- */
const dugme = (yazi, is, o = {}) => el('button', { type: 'button', class: o.sinif || 'pk-d', title: o.ipucu || (typeof yazi === 'string' ? yazi : ''), 'aria-label': o.ipucu || (typeof yazi === 'string' ? yazi : undefined), disabled: o.kapali, onclick: e => { e.stopPropagation(); calis(is); } }, yazi);
const simge = (s, is, ipucu, sinif = '') => dugme(s, is, { ipucu, sinif: 'pk-simge ' + sinif });
const cip = (ad, renk) => el('span', { class: 'pk-cip', style: `--renk:${renk || etiketRengi(ad)}` }, ad);
const harfRengi = s => RENKLER[[...String(s || '?')].reduce((t, c) => t + c.charCodeAt(0), 0) % RENKLER.length];
const avatar = (ad, adres) => el('span', { class: 'pk-avatar', style: `background:${harfRengi(adres || ad)}` }, String(ad || adres || '?').trim().charAt(0).toLocaleUpperCase('tr'));
const tamTarih = t => (t ? new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const SEVIYE_SINIF = { temiz: 'y', supheli: 's_', tehlikeli: 'k', engelli: 'k' };
/* Açılır menü; ogeler dizi ya da her açılışta yeniden hesaplanan fonksiyon olabilir */
function acilirMenu(tetik, ogeler, sinif = '') {
  const m = el('div', { class: 'pk-menu ' + sinif, role: 'menu' });
  const menuDoldur = () => m.replaceChildren(...(typeof ogeler === 'function' ? ogeler() : ogeler).filter(Boolean).map(o => o === '-' ? el('hr') : o instanceof Node ? o
    : el('button', { type: 'button', role: 'menuitem', disabled: o.kapali, onclick: e => { e.stopPropagation(); kapat(); calis(o.is); } }, o.ad)));
  menuDoldur();
  const sar = el('span', { class: 'pk-menu-sar' }, tetik, m);
  const kapat = () => { m.classList.remove('acik'); document.removeEventListener('click', disari, true); };
  const disari = e => { if (!sar.contains(e.target)) kapat(); };
  tetik.addEventListener('click', e => { e.stopPropagation(); const a = !m.classList.contains('acik'); document.querySelectorAll('.pk-menu.acik').forEach(x => x.classList.remove('acik')); if (a) { if (typeof ogeler === 'function') menuDoldur(); m.classList.add('acik'); document.addEventListener('click', disari, true); } });
  return sar;
}
function pencereAc(baslik, ...govde) {
  const perde = el('div', { class: 'pk-perde', onclick: e => { if (e.target === perde) perde.remove(); }, onkeydown: e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); perde.remove(); } } });
  const kapat = () => perde.remove();
  perde.append(el('div', { class: 'pk-diyalog', role: 'dialog', 'aria-label': baslik },
    el('div', { class: 'pk-diyalog-ust' }, el('b', {}, baslik), el('button', { type: 'button', class: 'pk-kapat', 'aria-label': 'Kapat', onclick: kapat }, '×')),
    el('div', { class: 'pk-diyalog-govde' }, ...govde.map(g => (typeof g === 'function' ? g(kapat) : g)))));
  diyalogKatmani.append(perde);
  perde.querySelector('input,select,textarea,button:not(.pk-kapat)')?.focus();
  return kapat;
}

/* ---------- eylemler (liste ve okuma görünümü ortak) ---------- */
const secilenKonusmalar = () => gorunenListe().filter(k => D.secili.has(k.id));
const hedefPostalar = l => l.flatMap(k => (D.ara ? k.tum.postalar : k.postalar));
async function arsivle(l) {
  const ids = hedefPostalar(l).filter(p => !p.taslak).map(p => p.id);
  const geri = await guncelle(ids, { arsiv: true }); listeyeDon(l);
  bildir(`${l.length > 1 ? l.length + ' konuşma' : 'Konuşma'} arşivlendi.`, { geriAl: geri });
}
async function gelenKutusunaTasi(l) { const geri = await guncelle(hedefPostalar(l).map(p => p.id), { arsiv: false, ertele: null }); bildir('Gelen kutusuna taşındı.', { geriAl: geri }); }
async function copeAt(l) {
  const postalar = hedefPostalar(l), taslaklar = postalar.filter(p => p.taslak), digerleri = postalar.filter(p => !p.taslak);
  for (const t of taslaklar) await taslakSil(t, { sessiz: true });
  if (digerleri.length) {
    for (const p of digerleri) Object.assign(p, { cop: simdi(), arsiv: false }); listeyeDon(l); ciz();
    const r = await cagir({ islem: 'cop', ids: digerleri.map(p => p.id) });
    await yenidenOku();
    if (r?.hatalar?.length) return bildir(`${r.tamam || 0} posta çöpe taşındı; ${r.hatalar.length} tanesinde sorun: ${r.hatalar.slice(0, 2).join(' | ')}`, { sure: 15000 });
  } else listeyeDon(l);
  bildir(`${l.length > 1 ? l.length + ' konuşma' : 'Konuşma'} çöp kutusuna taşındı.`, digerleri.length ? { geriAl: async () => { await cagir({ islem: 'geri', ids: digerleri.map(p => p.id) }); await yenidenOku(); } } : {});
}
async function copuGeriAl(l) { const ids = hedefPostalar(l).map(p => p.id); await cagir({ islem: 'geri', ids }); await yenidenOku(); listeyeDon(l); bildir(`${ids.length} posta geri alındı.`); }
async function kaliciSil(l) {
  const ids = hedefPostalar(l).map(p => p.id);
  if (!confirm(`${ids.length} posta sunucudan kalıcı olarak silinecek. Bu işlem geri alınamaz. Devam edilsin mi?`)) return;
  const r = await cagir({ islem: 'kalici_sil', ids }); await yenidenOku(); listeyeDon(l);
  bildir(r?.hatalar?.length ? `${r.tamam} silindi; sorun: ${r.hatalar[0]}` : `${ids.length} posta kalıcı olarak silindi.`);
}
async function copuBosalt() {
  const ids = V().postalar.filter(p => p.cop).map(p => p.id);
  if (!ids.length || !confirm(`Çöp kutusundaki ${ids.length} posta kalıcı olarak silinecek. Geri alınamaz. Devam edilsin mi?`)) return;
  for (let i = 0; i < ids.length; i += 100) await cagir({ islem: 'kalici_sil', ids: ids.slice(i, i + 100) });
  await yenidenOku(); bildir('Çöp kutusu boşaltıldı.');
}
async function spam(l) {
  const ids = hedefPostalar(l).filter(p => !p.taslak && !p.gonderildi).map(p => p.id);
  listeyeDon(l);
  for (const id of ids) await cagir({ islem: 'tasi', id, hedef: 'karantina' });
  await yenidenOku(); bildir(`${ids.length} posta spam ve karantinaya taşındı.`);
}
async function spamDegil(l) {
  const ps = hedefPostalar(l);
  if (ps.some(p => p.seviye === 'tehlikeli') && !confirm('Bu postalardan biri tehlikeli olarak işaretli. Yine de gelen kutusuna alınsın mı? Eklerini açmayın.')) return;
  listeyeDon(l);
  for (const p of ps) await cagir({ islem: 'tasi', id: p.id, hedef: 'gelen' });
  await yenidenOku(); bildir('Gelen kutusuna taşındı.');
}
async function okunduYap(l, deger) { const geri = await guncelle(hedefPostalar(l).filter(p => !p.taslak).map(p => p.id), { okundu: deger }); if (!deger) listeyeDon(l); bildir(deger ? 'Okundu olarak işaretlendi.' : 'Okunmadı olarak işaretlendi.', { geriAl: geri, sure: 4000 }); }
async function yildizla(l, deger) {
  for (const k of l) {
    const ps = D.ara ? k.tum.postalar : k.postalar;
    if (deger) await guncelle([ps.filter(p => !p.taslak).at(-1)?.id], { yildiz: true }); else await guncelle(ps.filter(p => p.yildiz).map(p => p.id), { yildiz: false });
  }
}
async function onemli(l, deger) { await guncelle(hedefPostalar(l).map(p => p.id), { onemli: deger }); bildir(deger ? 'Önemli olarak işaretlendi.' : 'Önemli işareti kaldırıldı.', { sure: 3000 }); }
async function ertele(l, zaman) {
  if (!v17()) return bildir('Ertelemek için veritabanı güncellemesi (017) gerekiyor.');
  const geri = await guncelle(hedefPostalar(l).filter(p => !p.taslak).map(p => p.id), { ertele: zaman, okundu: false }, { sunucu: false });
  listeyeDon(l);
  bildir(`${l.length > 1 ? l.length + ' konuşma' : 'Konuşma'} ${new Date(zaman).toLocaleString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} tarihine ertelendi.`, { geriAl: geri });
}
async function erteleKaldir(l) { await guncelle(hedefPostalar(l).map(p => p.id), { ertele: null }); bildir('Erteleme kaldırıldı; gelen kutusunda.'); }
async function etiketDegistir(l, ad, ekle) {
  if (!v17()) return bildir('Etiket için veritabanı güncellemesi (017) gerekiyor.');
  for (const p of hedefPostalar(l)) {
    const yeni = ekle ? [...new Set([...(p.etiketler || []), ad])] : (p.etiketler || []).filter(x => x !== ad);
    if (yeni.length !== (p.etiketler || []).length) await guncelle([p.id], { etiketler: yeni }, { sunucu: false });
  }
  bildir(ekle ? `"${ad}" etiketi eklendi.` : `"${ad}" etiketi kaldırıldı.`, { sure: 3000 });
}
async function kategoriDegistir(l, v) { await guncelle(hedefPostalar(l).map(p => p.id), { kategori: v, kategori_elle: true }, { sunucu: false }); bildir(`"${PA.KATEGORILER[v]}" kategorisine taşındı.`); }
function listeyeDon(l) { if (D.acik && l.some(k => k.id === D.acik)) D.acik = null; for (const k of l) D.secili.delete(k.id); }

function erteleMenusu(tetik, l) {
  return acilirMenu(tetik, [el('div', { class: 'pk-menu-baslik' }, 'Şu zamana kadar ertele:'),
    ...K.erteleSecenekleri().map(s => ({ ad: `${s.ad} · ${new Date(s.zaman).toLocaleString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`, is: () => ertele(l(), s.zaman) })),
    '-', { ad: 'Tarih ve saat seç…', is: () => tarihSec('Ertele', z => ertele(l(), z)) }]);
}
function tarihSec(baslik, sonra) {
  const y = new Date(Date.now() + 864e5); y.setHours(8, 0, 0, 0);
  const g = el('input', { type: 'datetime-local', value: new Date(y - y.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) });
  pencereAc(baslik, el('label', {}, 'Tarih ve saat', g), kapat => el('div', { class: 'pk-satir' }, dugme('Kaydet', async () => {
    const z = new Date(g.value); if (isNaN(z) || z < new Date()) throw new Error('İleri bir tarih ve saat seçin.'); kapat(); await sonra(z.toISOString());
  }, { sinif: 'pk-ana-d' }), dugme('Vazgeç', kapat)));
}
function etiketMenusu(tetik, l) {
  const m = () => {
    const secili = hedefPostalar(l());
    return [el('div', { class: 'pk-menu-baslik' }, 'Etiketle:'), ...etiketler().map(e => {
      const hepsi = secili.length && secili.every(p => (p.etiketler || []).includes(e.ad));
      return { ad: `${hepsi ? '☑' : '☐'} ${e.ad}`, is: () => etiketDegistir(l(), e.ad, !hepsi) };
    }), '-', { ad: 'Yeni etiket oluştur…', is: () => etiketOlustur(ad => etiketDegistir(l(), ad, true)) }];
  };
  return acilirMenu(tetik, m);
}
async function etiketOlustur(sonra) {
  const ad = (prompt('Yeni etiketin adı:') || '').trim().slice(0, 40);
  if (!ad) return;
  if (!etiketler().some(e => e.ad === ad)) await ayarKaydet('posta_etiketler', [...etiketler(), { ad, renk: RENKLER[etiketler().length % RENKLER.length] }]);
  await sonra?.(ad); ciz();
}

/* ---------- üst çubuk ve sol menü ---------- */
function ustCubuk() {
  const gelismis = () => {
    const g = {}; const alan = (k, et, o = {}) => el('label', {}, et, (g[k] = el('input', { type: o.tip || 'text', placeholder: o.ipucu || '' })));
    pencereAc('Gelişmiş arama', el('div', { class: 'pk-izgara2' }, alan('kimden', 'Kimden'), alan('kime', 'Kime'), alan('konu', 'Konu'), alan('icerir', 'Şu kelimeleri içerir'),
      alan('icermez', 'Şunları içermez'), alan('boyut', 'Boyutu şundan büyük', { ipucu: '5M, 300K' }), alan('sonra', 'Şu tarihten sonra', { tip: 'date' }), alan('once', 'Şu tarihten önce', { tip: 'date' }),
      el('label', { class: 'onay' }, (g.ek = el('input', { type: 'checkbox' })), 'Eki var'),
      el('label', {}, 'Ara', (g.klasor = el('select', {}, [['', 'Tüm postalar'], ['gelen', 'Gelen kutusu'], ['gonderilen', 'Gönderilmiş'], ['yildizli', 'Yıldızlı'], ['taslak', 'Taslaklar'], ['karantina', 'Spam'], ['cop', 'Çöp'], ...etiketler().map(e => ['etiket:' + e.ad, 'Etiket: ' + e.ad])].map(([v, y]) => el('option', { value: v }, y)))))),
    kapat => el('div', { class: 'pk-satir' }, dugme('Ara', () => {
      const t = s => (/\s/.test(s) ? `"${s}"` : s), q = [];
      if (g.kimden.value.trim()) q.push('kimden:' + t(g.kimden.value.trim())); if (g.kime.value.trim()) q.push('kime:' + t(g.kime.value.trim()));
      if (g.konu.value.trim()) q.push('konu:' + t(g.konu.value.trim())); if (g.icerir.value.trim()) q.push(g.icerir.value.trim());
      for (const w of g.icermez.value.trim().split(/\s+/).filter(Boolean)) q.push('-' + w);
      if (g.boyut.value.trim()) q.push('larger:' + g.boyut.value.trim()); if (g.sonra.value) q.push('sonra:' + g.sonra.value); if (g.once.value) q.push('once:' + g.once.value);
      if (g.ek.checked) q.push('ek:var'); if (g.klasor.value) q.push(g.klasor.value.startsWith('etiket:') ? 'etiket:' + t(g.klasor.value.slice(7)) : 'in:' + g.klasor.value);
      araKutusu.value = D.ara = q.join(' '); D.acik = null; D.sayfa = 0; kapat(); ciz();
    }, { sinif: 'pk-ana-d' }), dugme('Filtre oluştur', () => { kapat(); filtreDuzenle({ kimden: g.kimden.value.trim(), kime: g.kime.value.trim(), konu: g.konu.value.trim(), kelime: g.icerir.value.trim(), ekli: g.ek.checked }); })));
  };
  const durum = ayar('posta_durum', {});
  return el('div', { class: 'pk-ust' },
    simge('☰', () => { D.yanMenu = !D.yanMenu; ciz(); }, 'Menü', 'pk-mobil'),
    el('div', { class: 'pk-ara-sar' }, el('span', { class: 'pk-ara-simge', 'aria-hidden': 'true' }, '⌕'), araKutusu,
      D.ara ? simge('×', () => { araKutusu.value = D.ara = ''; D.acik = null; ciz(); }, 'Aramayı temizle') : null,
      simge('⚙', gelismis, 'Gelişmiş arama ve arama seçenekleri', 'pk-ara-gelismis')),
    el('span', { class: 'pk-ust-bilgi', title: 'Son tarama' }, durum.son_tarama ? `Son tarama ${K.postaTarihi(durum.son_tarama)}` : ''),
    simge('⟳', tara, 'Yeni postaları getir'),
    simge('?', kisayolYardim, 'Klavye kısayolları'),
    simge('⚙', ayarPenceresi, 'Posta ayarları'));
}
function yanMenu() {
  const kl = (k, ad, n, o = {}) => el('button', { type: 'button', class: 'pk-klasor' + (!D.ara && D.klasor === k ? ' secili' : '') + (n ? ' kalin' : ''),
    onclick: () => { D.klasor = k; D.ara = araKutusu.value = ''; D.acik = null; D.sayfa = 0; D.secili.clear(); D.yanMenu = false; ciz(); } },
  o.renk ? el('span', { class: 'pk-nokta', style: `background:${o.renk}` }) : el('span', { class: 'pk-klasor-simge', 'aria-hidden': 'true' }, o.simge || ''), el('span', { class: 'pk-klasor-ad' }, ad), n ? el('span', { class: 'pk-sayi' }, String(n)) : null);
  const SIMGE = { gelen: '📥', yildizli: '★', ertelenen: '🕓', onemli: '❯', gonderilen: '➤', planli: '🗓', taslak: '📄', hepsi: '✉', karantina: '⚠', cop: '🗑' };
  return el('nav', { class: 'pk-yan' + (D.yanMenu ? ' acik' : '') },
    el('button', { type: 'button', class: 'pk-olustur', onclick: () => yeniPencere() }, '✎  Oluştur'),
    K.KLASORLER.filter(([k]) => v17() || !['ertelenen', 'gonderilen', 'planli', 'taslak'].includes(k)).map(([k, ad]) => kl(k, ad,
      k === 'gelen' ? okunmamisSay('gelen') : k === 'taslak' || k === 'planli' ? sayi(k) : k === 'karantina' ? okunmamisSay('karantina') : 0, { simge: SIMGE[k] })),
    el('div', { class: 'pk-yan-baslik' }, el('span', {}, 'Etiketler'), v17() ? simge('+', () => etiketOlustur(), 'Yeni etiket') : null),
    etiketler().map(e => kl('etiket:' + e.ad, e.ad, okunmamisSay('etiket:' + e.ad), { renk: e.renk })),
    !etiketler().length ? el('p', { class: 'pk-soluk pk-kucuk' }, v17() ? 'Etiket yok. "+" ile oluşturun.' : '') : null);
}

/* ---------- liste görünümü ---------- */
function listeGorunumu() {
  const a = ayarlar(), liste = gorunenListe(), BOYUT = Number(a.boyut) || 50, sayfaSay = Math.max(1, Math.ceil(liste.length / BOYUT));
  if (D.sayfa >= sayfaSay) D.sayfa = sayfaSay - 1;
  const sayfa = liste.slice(D.sayfa * BOYUT, (D.sayfa + 1) * BOYUT);
  if (D.odak >= sayfa.length) D.odak = Math.max(0, sayfa.length - 1);
  for (const id of [...D.secili]) if (!liste.some(k => k.id === id)) D.secili.delete(id);
  const secili = () => secilenKonusmalar();
  const tumu = sayfa.length && sayfa.every(k => D.secili.has(k.id)), biraz = !tumu && sayfa.some(k => D.secili.has(k.id));
  const secKutusu = el('input', { type: 'checkbox', checked: tumu, 'aria-label': 'Hepsini seç', onclick: e => { e.stopPropagation(); tumu || biraz ? D.secili.clear() : sayfa.forEach(k => D.secili.add(k.id)); ciz(); } });
  secKutusu.indeterminate = biraz;
  const secMenusu = acilirMenu(el('button', { type: 'button', class: 'pk-simge pk-kucuk-ok', 'aria-label': 'Seçim' }, '▾'), [
    { ad: 'Tümü', is: () => { sayfa.forEach(k => D.secili.add(k.id)); ciz(); } }, { ad: 'Hiçbiri', is: () => { D.secili.clear(); ciz(); } },
    { ad: 'Okunmuş', is: () => { D.secili = new Set(sayfa.filter(k => !k.okunmamis).map(k => k.id)); ciz(); } }, { ad: 'Okunmamış', is: () => { D.secili = new Set(sayfa.filter(k => k.okunmamis).map(k => k.id)); ciz(); } },
    { ad: 'Yıldızlı', is: () => { D.secili = new Set(sayfa.filter(k => k.yildiz).map(k => k.id)); ciz(); } }, { ad: 'Yıldızsız', is: () => { D.secili = new Set(sayfa.filter(k => !k.yildiz).map(k => k.id)); ciz(); } }]);
  const kl = D.ara ? null : D.klasor, n = D.secili.size;
  const arac = el('div', { class: 'pk-arac' }, el('span', { class: 'pk-sec' }, secKutusu, secMenusu),
    n ? [
      kl === 'cop' ? [dugme('Geri al', () => copuGeriAl(secili()), { ipucu: 'Çöpten geri al' }), dugme('Kalıcı sil', () => kaliciSil(secili()), { sinif: 'pk-d tehlike' })]
        : kl === 'karantina' ? [dugme('Spam değil', () => spamDegil(secili())), dugme('Çöpe at', () => copeAt(secili()))]
          : kl === 'taslak' || kl === 'planli' ? [dugme('Taslakları sil', () => copeAt(secili()))]
            : [kl === 'arsiv' || kl === 'ertelenen' || (kl && kl.startsWith('etiket:')) ? simge('📥', () => gelenKutusunaTasi(secili()), 'Gelen kutusuna taşı') : simge('🗄', () => arsivle(secili()), 'Arşivle (e)'),
              simge('⚠', () => spam(secili()), 'Spam bildir (!)'), simge('🗑', () => copeAt(secili()), 'Sil (#)'),
              el('span', { class: 'pk-ayrac' }),
              secili().some(k => k.okunmamis) ? simge('✉', () => okunduYap(secili(), true), 'Okundu olarak işaretle') : simge('✉̸', () => okunduYap(secili(), false), 'Okunmadı olarak işaretle'),
              erteleMenusu(el('button', { type: 'button', class: 'pk-simge', title: 'Ertele (b)', 'aria-label': 'Ertele' }, '🕓'), secili),
              v17() ? etiketMenusu(el('button', { type: 'button', class: 'pk-simge', title: 'Etiketle (l)', 'aria-label': 'Etiketle' }, '🏷'), secili) : null,
              acilirMenu(el('button', { type: 'button', class: 'pk-simge', title: 'Diğer', 'aria-label': 'Diğer' }, '⋮'), [
                { ad: 'Okundu olarak işaretle', is: () => okunduYap(secili(), true) }, { ad: 'Okunmadı olarak işaretle', is: () => okunduYap(secili(), false) },
                { ad: 'Yıldız ekle', is: () => yildizla(secili(), true) }, { ad: 'Yıldızı kaldır', is: () => yildizla(secili(), false) },
                { ad: 'Önemli olarak işaretle', is: () => onemli(secili(), true) }, { ad: 'Önemli değil', is: () => onemli(secili(), false) },
                kl === 'ertelenen' ? { ad: 'Ertelemeyi kaldır', is: () => erteleKaldir(secili()) } : null,
                '-', ...Object.entries(PA.KATEGORILER).map(([v, y]) => ({ ad: `Kategori: ${y}`, is: () => kategoriDegistir(secili(), v) })),
                '-', { ad: 'Bu gibi postaları filtrele', is: () => { const p = secili()[0]?.son; filtreDuzenle({ kimden: p?.gonderen_adres || '' }); } }])]]
      : [simge('⟳', tara, 'Yeni postaları getir'), kl === 'cop' && sayi('cop') ? dugme('Çöp kutusunu boşalt', copuBosalt, { sinif: 'pk-d tehlike' }) : null,
        kl && kl !== 'cop' && okunmamisSay(kl) ? acilirMenu(el('button', { type: 'button', class: 'pk-simge', title: 'Diğer', 'aria-label': 'Diğer' }, '⋮'), [{ ad: 'Hepsini okundu yap', is: () => okunduYap(liste.filter(k => k.okunmamis), true) }]) : null],
    el('span', { class: 'pk-bosluk' }),
    el('span', { class: 'pk-soluk pk-kucuk' }, liste.length ? `${D.sayfa * BOYUT + 1}–${Math.min(liste.length, (D.sayfa + 1) * BOYUT)} / ${liste.length}` : ''),
    simge('‹', () => { D.sayfa--; D.odak = 0; ciz(); }, 'Daha yeni', D.sayfa <= 0 ? 'pasif' : ''),
    simge('›', () => { D.sayfa++; D.odak = 0; ciz(); }, 'Daha eski', D.sayfa >= sayfaSay - 1 ? 'pasif' : ''));
  arac.querySelectorAll('.pasif').forEach(b => (b.disabled = true));

  const sekmeler = !D.ara && D.klasor === 'gelen' && a.kategoriler ? el('div', { class: 'pk-sekmeler', role: 'tablist' }, [['', 'Tümü'], ['birincil', 'Birincil'], ...Object.entries(PA.KATEGORILER).filter(([v]) => v !== 'birincil')].map(([v, y]) => {
    const n = v ? tumKonusmalar().filter(k => { const x = konusmaKlasorde(k, 'gelen'); return x && x.okunmamis && kategoriOf(x) === v; }).length : 0;
    return el('button', { type: 'button', role: 'tab', class: 'pk-sekme' + (D.kategori === v ? ' secili' : ''), 'aria-selected': D.kategori === v, onclick: () => { D.kategori = v; D.sayfa = 0; D.secili.clear(); ciz(); } }, y, n ? el('span', { class: 'pk-sayi' }, `${n} yeni`) : null);
  })) : null;

  const BOS = { gelen: 'Gelen kutunuz boş. Yeni postalar her 10 dakikada bir gelir; hemen bakmak için ⟳.', yildizli: 'Yıldızlı posta yok. Önemli postaları yıldızlayın, burada toplansın.', ertelenen: 'Ertelenen posta yok.',
    onemli: 'Önemli olarak işaretli posta yok.', gonderilen: 'Gönderilmiş posta yok.', planli: 'Planlanmış posta yok. Yazarken "Gönder ▾ › Planlı gönder" ile zaman seçebilirsiniz.', taslak: 'Taslak yok.',
    hepsi: 'Posta yok.', karantina: 'Spam ve karantinada posta yok. 🎉', cop: 'Çöp kutusu boş.' };
  const bos = D.ara ? `"${D.ara}" aramasına uyan posta yok.` : BOS[D.klasor] || 'Bu etikette posta yok.';
  return [arac, sekmeler,
    !D.ara && D.klasor === 'cop' && sayi('cop') ? el('div', { class: 'pk-serit' }, 'Çöp kutusundaki postalar sunucuda da çöp klasöründedir; kalıcı silinene kadar geri alınabilir.') : null,
    !D.ara && D.klasor === 'karantina' ? el('div', { class: 'pk-serit' }, 'Tehlikeli ve engelli göndericiden gelen postalar buraya taşınır. Eklerini açmayın; emin olduğunuz postayı "Spam değil" ile geri alın.') : null,
    sayfa.length ? el('div', { class: 'pk-liste', role: 'list' }, sayfa.map((k, i) => satir(k, i))) : el('div', { class: 'pk-bos' }, bos)];
}
function satir(k, i) {
  const son = k.son, sec = D.secili.has(k.id), simdiS = simdi();
  const ekler = k.postalar.flatMap(p => (p.ekler || []).filter(e => !e.satir_ici)).slice(0, 3);
  const etiketL = k.etiketler.filter(e => !D.klasor.startsWith('etiket:') || D.klasor.slice(7) !== e);
  const ac = () => { D.acik = k.id; D.odak = i; ciz(); acildi(k); };
  const tasla = k.postalar.find(p => p.taslak);
  const tarihYazi = D.klasor === 'planli' && tasla?.planli ? '🗓 ' + K.postaTarihi(tasla.planli) : D.klasor === 'ertelenen' && k.ertele ? '🕓 ' + K.postaTarihi(k.ertele) : K.postaTarihi(son.tarih || son.olusturma);
  const kl = D.ara ? null : D.klasor;
  return el('div', { class: `pk-sira${k.okunmamis ? ' okunmamis' : ''}${sec ? ' secildi' : ''}${D.odak === i ? ' odak' : ''}`, role: 'listitem', tabIndex: -1, 'data-id': k.id,
    onclick: () => (tasla && k.sayi === 1 ? taslakAc(tasla) : ac()) },
  el('span', { class: 'pk-sira-sol' },
    el('input', { type: 'checkbox', checked: sec, 'aria-label': 'Seç', onclick: e => { e.stopPropagation(); sec ? D.secili.delete(k.id) : D.secili.add(k.id); ciz(); } }),
    el('button', { type: 'button', class: 'pk-yildiz' + (k.yildiz ? ' acik' : ''), title: k.yildiz ? 'Yıldızlı' : 'Yıldızsız', 'aria-label': k.yildiz ? 'Yıldızı kaldır' : 'Yıldızla', onclick: e => { e.stopPropagation(); calis(() => yildizla([k], !k.yildiz)); } }, k.yildiz ? '★' : '☆'),
    el('button', { type: 'button', class: 'pk-onemli' + (k.onemli ? ' acik' : ''), title: k.onemli ? 'Önemli' : 'Önemli olarak işaretle', 'aria-label': 'Önemli', onclick: e => { e.stopPropagation(); calis(() => onemli([k], !k.onemli)); } }, '❯')),
  el('span', { class: 'pk-kimden' }, kl === 'gonderilen' || kl === 'taslak' || kl === 'planli' ? 'Kime: ' + (K.adresCoz(son.alici || son.taslak?.kime).map(a => a.ad || a.adres).join(', ') || '(alıcı yok)') : katilimcilar(k.tum || k),
    k.taslakVar && kl !== 'taslak' && kl !== 'planli' ? el('span', { class: 'pk-taslak-yazi' }, ' Taslak') : null),
  el('span', { class: 'pk-ozet' },
    k.seviye !== 'temiz' ? el('span', { class: 'rozet ' + SEVIYE_SINIF[k.seviye] }, PA.SEVIYELER[k.seviye]) : null,
    etiketL.map(e => cip(e)), el('span', { class: 'pk-konu' }, k.konu || '(konusuz)'),
    el('span', { class: 'pk-onizleme' }, ' – ' + (son.taslak ? K.htmldenDuzMetin(son.taslak.html || '').slice(0, 140) : son.onizleme || '')),
    son.taslak?.hata ? el('span', { class: 'rozet k' }, 'Gönderilemedi') : null,
    ekler.length ? el('span', { class: 'pk-ek-cipleri' }, ekler.map(e => el('span', { class: 'pk-ek-cip' + (e.risk === 'tehlikeli' ? ' tehlike' : '') }, ekSimge(e.ad), ' ', e.ad))) : null),
  el('span', { class: 'pk-tarih', title: tamTarih(son.tarih) }, (ekler.length ? '📎 ' : ''), tarihYazi),
  el('span', { class: 'pk-hizli' }, kl === 'cop' ? simge('↶', () => copuGeriAl([k]), 'Geri al') : kl === 'taslak' || kl === 'planli' ? simge('🗑', () => copeAt([k]), 'Sil') : [
    kl === 'arsiv' ? simge('📥', () => gelenKutusunaTasi([k]), 'Gelen kutusuna taşı') : simge('🗄', () => arsivle([k]), 'Arşivle'),
    simge('🗑', () => copeAt([k]), 'Sil'),
    k.okunmamis ? simge('✉', () => okunduYap([k], true), 'Okundu yap') : simge('✉̸', () => okunduYap([k], false), 'Okunmadı yap'),
    simge('🕓', () => { D.secili = new Set([k.id]); tarihSec('Ertele', z => ertele([k], z)); }, 'Ertele')]));
}
const ekSimge = ad => ({ pdf: '📕', xml: '🧾', jpg: '🖼', jpeg: '🖼', png: '🖼', gif: '🖼', zip: '🗜', rar: '🗜', xlsx: '📗', xls: '📗', docx: '📘', doc: '📘' })[PA.uzanti(ad)] || '📎';

/* ---------- okuma görünümü (konuşma) ---------- */
function acildi(k) {
  const ps = konusmaPostalari(k).filter(p => !p.taslak);
  const okunmamis = ps.filter(p => !p.okundu);
  D.acilan = new Set([...okunmamis.map(p => p.id), ps.at(-1)?.id].filter(Boolean));
  if (okunmamis.length) guncelle(okunmamis.map(p => p.id), { okundu: true }).catch(() => {});
  for (const id of D.acilan) icerikGetir(V().postalar.find(p => p.id === id));
}
async function icerikGetir(p, yeniden = false) {
  if (!p || p.taslak || yukleniyor.has(p.id) || (icerik.has(p.id) && !yeniden)) return;
  yukleniyor.add(p.id); hatalar.delete(p.id); ciz();
  try { icerik.set(p.id, await cagir({ islem: 'getir', id: p.id })); } catch (e) { hatalar.set(p.id, kucukHata(e)); } finally { yukleniyor.delete(p.id); ciz(); }
}
const konusmaPostalari = k0 => (k0.tum || k0).postalar.filter(p => (!D.ara && D.klasor === 'cop' ? p.cop : !p.cop) && (!D.ara && D.klasor === 'karantina' ? true : !K.karantinada(p) || (k0.postalar || []).includes(p)));
function okumaGorunumu(k0) {
  const gos = konusmaPostalari(k0), k = K.konusmaOzet(gos), liste = gorunenListe(), sira = liste.findIndex(x => x.id === k0.id);
  const git = i => { const x = liste[i]; if (!x) return; D.acik = x.id; ciz(); acildi(x); };
  const kl = D.ara ? null : D.klasor, l = () => [{ ...k0, postalar: gos, tum: { postalar: gos } }];
  const ilkGelen = k.postalar.find(p => !p.gonderildi && !p.taslak) || k.son;
  const kar = k.postalar.some(K.karantinada), copte = k.postalar.every(p => p.cop);
  const arac = el('div', { class: 'pk-arac' },
    simge('←', () => { D.acik = null; ciz(); }, 'Listeye dön (u)'),
    copte ? [dugme('Geri al', () => copuGeriAl(l())), dugme('Kalıcı sil', () => kaliciSil(l()), { sinif: 'pk-d tehlike' })]
      : kar ? [dugme('Spam değil', () => spamDegil(l())), simge('🗑', () => copeAt(l()), 'Sil')]
        : [k0.postalar.some(p => p.arsiv) || kl === 'ertelenen' ? simge('📥', () => gelenKutusunaTasi(l()), 'Gelen kutusuna taşı') : simge('🗄', () => arsivle(l()), 'Arşivle (e)'),
          simge('⚠', () => spam(l()), 'Spam bildir (!)'), simge('🗑', () => copeAt(l()), 'Sil (#)'), el('span', { class: 'pk-ayrac' }),
          simge('✉̸', () => okunduYap(l(), false), 'Okunmadı olarak işaretle'),
          erteleMenusu(el('button', { type: 'button', class: 'pk-simge', title: 'Ertele (b)', 'aria-label': 'Ertele' }, '🕓'), l),
          v17() ? etiketMenusu(el('button', { type: 'button', class: 'pk-simge', title: 'Etiketle (l)', 'aria-label': 'Etiketle' }, '🏷'), l) : null],
    acilirMenu(el('button', { type: 'button', class: 'pk-simge', title: 'Diğer', 'aria-label': 'Diğer' }, '⋮'), [
      { ad: k0.onemli ? 'Önemli değil' : 'Önemli olarak işaretle', is: () => onemli(l(), !k0.onemli) },
      ...Object.entries(PA.KATEGORILER).map(([v, y]) => ({ ad: `Kategori: ${y}`, is: () => kategoriDegistir(l(), v) })), '-',
      { ad: 'Tümünü yazdır', is: () => yazdir(k) }, { ad: 'Bu gibi postaları filtrele', is: () => filtreDuzenle({ kimden: ilkGelen.gonderen_adres || '' }) },
      ilkGelen.gonderen_adres && !PA.kuralEslesir(kurallar().engelli, ilkGelen.gonderen_adres) ? { ad: `"${ilkGelen.gonderen_adres}" adresini engelle`, is: () => engelle(ilkGelen) } : null,
      ilkGelen.gonderen_adres && !PA.kuralEslesir(kurallar().guvenilir, ilkGelen.gonderen_adres) ? { ad: 'Güvenilir gönderen yap', is: () => kuralEkle('guvenilir', ilkGelen.gonderen_adres).then(() => bildir('Güvenilir gönderenlere eklendi.')) } : null]),
    el('span', { class: 'pk-bosluk' }),
    sira >= 0 ? el('span', { class: 'pk-soluk pk-kucuk' }, `${sira + 1} / ${liste.length}`) : null,
    simge('‹', () => git(sira - 1), 'Daha yeni (k)', sira <= 0 ? 'pasif' : ''), simge('›', () => git(sira + 1), 'Daha eski (j)', sira < 0 || sira >= liste.length - 1 ? 'pasif' : ''));
  arac.querySelectorAll('.pasif').forEach(b => (b.disabled = true));
  const guv = k.postalar.find(p => p.seviye && p.seviye !== 'temiz' && !p.gonderildi);
  return [arac, el('div', { class: 'pk-okuma' },
    el('div', { class: 'pk-konu-basligi' }, el('h2', {}, k0.konu || '(konusuz)'),
      k.etiketler.map(e => el('span', { class: 'pk-cip-sar' }, cip(e), v17() ? el('button', { type: 'button', class: 'pk-cip-sil', 'aria-label': `${e} etiketini kaldır`, onclick: () => calis(() => etiketDegistir(l(), e, false)) }, '×') : null)),
      !k.postalar.every(p => p.gonderildi) ? el('span', { class: 'pk-cip pk-cip-gri' }, PA.KATEGORILER[kategoriOf(k)] || '') : null,
      k.postalar.some(K.karantinada) ? el('span', { class: 'pk-cip', style: '--renk:#d93025' }, 'Karantina') : null),
    guv ? guvenlikSeridi(guv) : null,
    k.postalar.map((p, i) => p.taslak ? taslakKarti(p) : mesajKarti(p, i === k.postalar.length - 1, k)),
    copte || kar ? null : el('div', { class: 'pk-yanit-dugmeleri' },
      dugme('↩  Yanıtla', () => yanitla(k.postalar.filter(p => !p.taslak).at(-1), 'yanit'), { sinif: 'pk-d pk-hap' }),
      K.adresCoz(`${k.son.alici || ''},${k.son.cc || ''}`).length > 1 ? dugme('↩↩  Tümünü yanıtla', () => yanitla(k.postalar.filter(p => !p.taslak).at(-1), 'tumune'), { sinif: 'pk-d pk-hap' }) : null,
      dugme('↪  İlet', () => yanitla(k.postalar.filter(p => !p.taslak).at(-1), 'ilet'), { sinif: 'pk-d pk-hap' })))];
}
function guvenlikSeridi(p) {
  const g = p.guvenlik || {};
  const dogrulama = ['spf', 'dkim', 'dmarc'].map(x => `${x.toUpperCase()}: ${g[x] || '—'}`).join(' · ') + (g.spam?.puan != null ? ` · Spam puanı: ${g.spam.puan}` : '');
  return el('details', { class: `pk-guvenlik ${SEVIYE_SINIF[p.seviye]}`, open: p.seviye !== 'supheli' },
    el('summary', {}, p.seviye === 'tehlikeli' || p.seviye === 'engelli' ? '⚠ Bu posta tehlikeli olabilir. Bağlantılara tıklamayın, ekleri açmayın, ödeme yapmadan önce telefonla teyit edin.' : '⚠ Bu postada dikkat edilmesi gereken noktalar var.',
      ` (${PA.SEVIYELER[p.seviye]}, puan ${g.puan ?? '?'})`),
    el('ul', {}, (g.nedenler || []).map(n => el('li', {}, n))), el('p', { class: 'pk-soluk pk-kucuk' }, dogrulama));
}
function mesajKarti(p, son, k) {
  const acik = D.acilan.has(p.id) || (son && !D.acilan.size);
  const ic = icerik.get(p.id), benden = K.gonderilmis(p);
  const ad = benden ? (ayarlar().ad || 'ben') : (p.gonderen_ad || p.gonderen_adres || '?');
  const baslik = el('div', { class: 'pk-mesaj-ust', onclick: () => { if (acik && !son) D.acilan.delete(p.id); else { D.acilan.add(p.id); icerikGetir(p); } ciz(); } },
    avatar(ad, benden ? hesap() : p.gonderen_adres),
    el('div', { class: 'pk-mesaj-kim' }, el('span', {}, el('b', {}, ad), ' ', el('span', { class: 'pk-soluk pk-kucuk' }, benden ? '' : `<${p.gonderen_adres || '?'}>`)),
      acik ? kimeDetay(p, ic) : el('span', { class: 'pk-soluk pk-tek-satir' }, p.onizleme || '')),
    el('span', { class: 'pk-mesaj-sag' },
      el('span', { class: 'pk-soluk pk-kucuk', title: tamTarih(p.tarih) }, (p.ekler || []).some(e => !e.satir_ici) ? '📎 ' : '', tamTarih(p.tarih)),
      el('button', { type: 'button', class: 'pk-yildiz' + (p.yildiz ? ' acik' : ''), 'aria-label': p.yildiz ? 'Yıldızı kaldır' : 'Yıldızla', onclick: e => { e.stopPropagation(); calis(() => guncelle([p.id], { yildiz: !p.yildiz })); } }, p.yildiz ? '★' : '☆'),
      acik ? simge('↩', () => yanitla(p, 'yanit'), 'Yanıtla') : null,
      acik ? acilirMenu(el('button', { type: 'button', class: 'pk-simge', title: 'Diğer', 'aria-label': 'Diğer', onclick: e => e.stopPropagation() }, '⋮'), [
        { ad: 'Yanıtla', is: () => yanitla(p, 'yanit') }, { ad: 'Tümünü yanıtla', is: () => yanitla(p, 'tumune') }, { ad: 'İlet', is: () => yanitla(p, 'ilet') }, '-',
        { ad: 'Yazdır', is: () => yazdir({ ...k, postalar: [p] }) }, { ad: 'Orijinali göster', is: () => orijinal(p), kapali: !p.uid },
        { ad: 'Buradan itibaren okunmadı yap', is: () => okunduYap([{ postalar: k.postalar.filter(x => (x.tarih || '') >= (p.tarih || '')), tum: k }], false) },
        { ad: p.onemli ? 'Önemli değil' : 'Önemli olarak işaretle', is: () => guncelle([p.id], { onemli: !p.onemli }) }]) : null));
  if (!acik) return el('div', { class: 'pk-mesaj kapali' }, baslik);
  return el('div', { class: 'pk-mesaj' }, baslik, mesajGovdesi(p, ic), ekBolumu(p, ic));
}
function kimeDetay(p, ic) {
  const kime = ic?.kime?.length ? ic.kime : K.adresCoz(p.alici), cc = ic?.cc?.length ? ic.cc : K.adresCoz(p.cc);
  const kisa = [...kime, ...cc].map(a => kisiAdi(a.ad, a.adres)).join(', ');
  return el('details', { class: 'pk-kime', onclick: e => e.stopPropagation() }, el('summary', {}, 'kime: ' + (kisa || '—')),
    el('table', {}, el('tbody', {},
      [['Kimden', K.adresYaz(ic?.kimden || { ad: p.gonderen_ad, adres: p.gonderen_adres })], ic?.yanitla && ic.yanitla.adres !== ic.kimden?.adres ? ['Yanıt adresi', K.adresYaz(ic.yanitla)] : null,
        ['Kime', kime.map(K.adresYaz).join(', ')], cc.length ? ['Cc', cc.map(K.adresYaz).join(', ')] : null, p.guvenlik?.bcc ? ['Bcc', p.guvenlik.bcc] : null,
        ['Tarih', tamTarih(p.tarih)], ['Konu', p.konu || ''], !p.gonderildi && p.guvenlik ? ['Doğrulama', ['spf', 'dkim', 'dmarc'].map(x => `${x.toUpperCase()} ${p.guvenlik[x] || '—'}`).join(' · ')] : null]
        .filter(Boolean).map(([a, b]) => el('tr', {}, el('td', { class: 'pk-soluk' }, a + ':'), el('td', {}, b))))));
}
function mesajGovdesi(p, ic) {
  if (yukleniyor.has(p.id) && !ic) return el('div', { class: 'pk-govde pk-soluk' }, 'Yükleniyor…');
  if (hatalar.has(p.id)) return el('div', { class: 'pk-govde' }, el('div', { class: 'uyari s_' }, 'İçerik getirilemedi: ' + hatalar.get(p.id) + ' ', dugme('Tekrar dene', () => icerikGetir(p, true))),
    el('p', { class: 'pk-soluk' }, p.onizleme || ''));
  if (!ic) { icerikGetir(p); return el('div', { class: 'pk-govde pk-soluk' }, p.onizleme || 'Yükleniyor…'); }
  const kural = kurallar(), a = ayarlar();
  const izin = D.resimIzin.has(p.id) || a.resimler === 'her' || K.gonderilmis(p) || (ayar('posta_resim_izinli', []).some(x => PA.kuralEslesir([x], p.gonderen_adres)) && p.seviye === 'temiz') || PA.kuralEslesir(kural.guvenilir, p.gonderen_adres);
  const tehlike = p.seviye === 'tehlikeli' || p.seviye === 'engelli';
  const govde = ic.html ? ic.html : K.metinHtml(ic.metin || '');
  const cerceve = el('iframe', { class: 'pk-cerceve', title: 'Posta içeriği', sandbox: 'allow-same-origin allow-popups allow-popups-to-escape-sandbox', referrerPolicy: 'no-referrer',
    srcdoc: K.cerceveBelgesi(govde, { resimler: izin && !tehlike, metin: !ic.html }) });
  if (yukseklik.has(p.id)) cerceve.style.height = yukseklik.get(p.id);
  const boyutla = () => { try { const d = cerceve.contentDocument; if (!d?.body) return; cerceve.style.height = Math.min(Math.max(d.documentElement.scrollHeight, d.body.scrollHeight, 60), 20000) + 'px'; yukseklik.set(p.id, cerceve.style.height);
    if (tehlike) d.querySelectorAll('a[href]').forEach(x => { x.removeAttribute('href'); x.title = 'Tehlikeli postada bağlantılar kapatıldı'; }); } catch { /* farklı kaynak */ } };
  cerceve.addEventListener('load', () => { boyutla(); setTimeout(boyutla, 300); setTimeout(boyutla, 1500); try { cerceve.contentDocument.querySelectorAll('img').forEach(i => i.addEventListener('load', boyutla)); } catch { /* */ } });
  return el('div', { class: 'pk-govde' },
    ic.uzakResim && !izin ? el('div', { class: 'pk-serit' }, tehlike ? 'Bu postadaki resimler güvenlik nedeniyle gösterilmiyor.' : ['Uzak resimler gösterilmiyor (gönderen postayı açtığınızı öğrenemesin diye). ',
      dugme('Resimleri göster', () => { D.resimIzin.add(p.id); ciz(); }, { sinif: 'pk-bag' }), ' · ',
      p.gonderen_adres ? dugme('Bu gönderenden her zaman göster', async () => { await ayarKaydet('posta_resim_izinli', [...new Set([...ayar('posta_resim_izinli', []), p.gonderen_adres.toLowerCase()])]); ciz(); }, { sinif: 'pk-bag' }) : null]) : null,
    cerceve,
    ic.kesildi || ic.metinKesildi ? el('p', { class: 'pk-soluk pk-kucuk' }, 'Posta çok uzun olduğu için kısaltıldı. ', p.uid ? dugme('Orijinali göster', () => orijinal(p), { sinif: 'pk-bag' }) : null) : null);
}
function ekBolumu(p, ic) {
  const ekler = (ic?.ekler || (p.ekler || []).map((e, no) => ({ ...e, no }))).filter(e => !e.satir_ici);
  if (!ekler.length) return null;
  const kayit = no => (p.ekler || [])[no] || {};
  return el('div', { class: 'pk-ekler' }, el('div', { class: 'pk-soluk pk-kucuk' }, `${ekler.length} ek`), el('div', { class: 'pk-ek-izgara' }, ekler.map(e => {
    const r = kayit(e.no), risk = r.risk || 'guvenli', belge = r.belge_id && V().belgeler.some(b => b.id === r.belge_id);
    return el('div', { class: `pk-ek ${risk}`, title: r.neden || e.ad },
      el('button', { type: 'button', class: 'pk-ek-ac', onclick: () => calis(() => ekAc(p, e, r)) }, el('span', { class: 'pk-ek-simge' }, ekSimge(e.ad)), el('span', { class: 'pk-ek-ad' }, e.ad),
        el('span', { class: 'pk-soluk pk-kucuk' }, K.boyutYaz(e.boyut), risk !== 'guvenli' ? el('span', { class: 'rozet ' + (risk === 'supheli' ? 's_' : 'k') }, risk === 'supheli' ? 'Şüpheli' : 'Tehlikeli') : null)),
      el('span', { class: 'pk-ek-eylem' }, simge('⤓', () => ekIndir(p, e, r), 'İndir'), belge ? simge('🗂', () => C.belgeIndir(r.belge_id), 'Belge arşivindeki kopyası') : null));
  })), (p.ekler || []).some(e => e.belge_id) ? el('p', { class: 'pk-soluk pk-kucuk' }, 'Muhasebe ekleri belge arşivine yazıldı ve Aktarım sayfasında onayınıza sunuldu. Dosya posta sunucusunda durur, Drive yedeğine oradan alınır.') : null);
}
const ekOnbellek = new Map();
async function ekVerisi(p, e, r) {
  const anahtar = p.id + ':' + e.no;
  if (ekOnbellek.has(anahtar)) return ekOnbellek.get(anahtar);
  if (r.risk === 'tehlikeli' && !confirm(`"${e.ad}" tehlikeli olarak işaretli (${r.neden || 'program olabilir'}). Açarsanız bilgisayarınıza virüs bulaşabilir. Yine de indirilsin mi?`)) return null;
  bildir(`"${e.ad}" getiriliyor…`, { sure: 0 });
  let x;
  try { x = await cagir({ islem: 'ek', id: p.id, no: e.no, zorla: r.risk === 'tehlikeli', ikili: true }); } finally { bildirimKapat(); }
  if (x.engellendi) throw new Error(`Ek engellendi: ${x.neden}`);
  const blob = new Blob([x instanceof Blob ? x : Uint8Array.from(atob(x.veri), c => c.charCodeAt(0))], { type: x.tur || e.tur || 'application/octet-stream' });
  if (blob.size <= 15 * 1048576) ekOnbellek.set(anahtar, blob);   // çok büyük ek bellekte tutulmaz
  return blob;
}
async function ekIndir(p, e, r) {
  const blob = await ekVerisi(p, e, r); if (!blob) return;
  const u = URL.createObjectURL(blob), a = el('a', { href: u, download: e.ad });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000);
}
async function ekAc(p, e, r) {
  const uz = PA.uzanti(e.ad), gorunur = ['pdf', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'txt', 'csv'].includes(uz);
  if (!gorunur || r.risk !== 'guvenli') return ekIndir(p, e, r);
  const blob = await ekVerisi(p, e, r); if (!blob) return;
  const tur = uz === 'pdf' ? 'application/pdf' : /jpe?g/.test(uz) ? 'image/jpeg' : uz === 'png' ? 'image/png' : uz === 'gif' ? 'image/gif' : uz === 'webp' ? 'image/webp' : 'text/plain;charset=utf-8';
  const u = URL.createObjectURL(new Blob([blob], { type: tur }));
  const pdfKap = el('div', { class: 'pk-onizleme-pdf' });
  const perde = el('div', { class: 'pk-onizleme-perde', onclick: ev => { if (ev.target === perde || ev.target === pdfKap) kapat(); } });
  const kapat = () => { perde.remove(); URL.revokeObjectURL(u); };
  perde._kapat = kapat;
  perde.append(el('div', { class: 'pk-onizleme-ust' }, el('b', {}, ekSimge(e.ad), ' ', e.ad), el('span', { class: 'pk-bosluk' }),
    dugme('⤓ İndir', () => ekIndir(p, e, r), { sinif: 'pk-d pk-acik-d' }), el('button', { type: 'button', class: 'pk-kapat pk-acik-d', 'aria-label': 'Kapat', onclick: kapat }, '×')),
  tur.startsWith('image/') ? el('img', { class: 'pk-onizleme-resim', src: u, alt: e.ad }) : uz === 'pdf' ? pdfKap : el('pre', { class: 'pk-onizleme-metin' }, (await blob.slice(0, 2e6).text())));
  diyalogKatmani.append(perde);
  if (uz === 'pdf') {
    try { const r2 = await O.pdfCiz(await blob.arrayBuffer(), pdfKap, { genislik: Math.min(900, window.innerWidth - 40) });
      if (r2.toplam > r2.sayfa) pdfKap.append(el('p', { class: 'pk-onizleme-not' }, `İlk ${r2.sayfa} sayfa gösteriliyor (toplam ${r2.toplam}). Tamamı için indirin.`)); }
    catch (h) { pdfKap.replaceChildren(el('p', { class: 'pk-onizleme-not' }, 'Bu PDF önizlenemedi (' + kucukHata(h) + '). İndirip açabilirsiniz.')); }
  }
}
async function orijinal(p) {
  const r = await cagir({ islem: 'kaynak', id: p.id });
  pencereAc('Orijinal ileti', el('pre', { class: 'pk-kaynak' }, r.kaynak + (r.kesildi ? '\n\n[… kısaltıldı]' : '')),
    el('div', { class: 'pk-satir' }, dugme('İndir (.eml)', () => { const u = URL.createObjectURL(new Blob([r.kaynak], { type: 'message/rfc822' })); const a = el('a', { href: u, download: (p.konu || 'posta').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) + '.eml' }); document.body.append(a); a.click(); a.remove(); }),
      dugme('Panoya kopyala', async () => { await navigator.clipboard.writeText(r.kaynak); bildir('Kopyalandı.'); })));
}
async function yazdir(k) {
  const ps = k.postalar.filter(p => !p.taslak);
  for (const p of ps) if (!icerik.has(p.id)) await icerikGetir(p);
  const parca = ps.map(p => { const ic = icerik.get(p.id) || {}; return `<div style="border-top:1px solid #ccc;padding:12px 0"><b>${K.kacir(K.adresYaz({ ad: p.gonderen_ad, adres: p.gonderen_adres }))}</b><br><small>${K.kacir(tamTarih(p.tarih))}<br>Kime: ${K.kacir(p.alici || '')}${p.cc ? '<br>Cc: ' + K.kacir(p.cc) : ''}</small><div style="margin-top:8px">${ic.html || K.metinHtml(ic.metin || p.onizleme || '')}</div>${(p.ekler || []).filter(e => !e.satir_ici).length ? `<small>Ekler: ${K.kacir(p.ekler.filter(e => !e.satir_ici).map(e => e.ad).join(', '))}</small>` : ''}</div>`; }).join('');
  const f = el('iframe', { class: 'pk-yazdir', sandbox: 'allow-same-origin allow-modals', srcdoc: K.cerceveBelgesi(`<h2>${K.kacir(k.konu || '(konusuz)')}</h2><small>${ps.length} ileti</small>${parca}`, { resimler: true }) });
  f.addEventListener('load', () => { try { f.contentWindow.print(); } finally { setTimeout(() => f.remove(), 2000); } });
  document.body.append(f);
}
async function engelle(p) {
  const ne = prompt('Engellenecek adres veya alan adı (bundan sonra gelen postaları doğrudan karantinaya gider):', p.gonderen_adres); if (!ne) return;
  await kuralEkle('engelli', ne);
  if (!K.karantinada(p) && !p.cop && p.uid) await cagir({ islem: 'tasi', id: p.id, hedef: 'karantina' });
  await yenidenOku(); D.acik = null; bildir(`"${ne}" engellendi.`);
}
async function kuralEkle(liste, deger) {
  deger = String(deger || '').trim().toLowerCase(); if (!deger) return;
  const k = kurallar(), digeri = liste === 'engelli' ? 'guvenilir' : 'engelli';
  await ayarKaydet('posta_kurallari', { ...k, [liste]: [...new Set([...(k[liste] || []), deger])], [digeri]: (k[digeri] || []).filter(x => x !== deger) });
}

/* ---------- yazma penceresi ---------- */
const kisiOnerisi = el('datalist', { id: 'pk-kisiler' });
function kisileriYenile() { kisiOnerisi.replaceChildren(...K.kisiler(V().postalar, hesap()).slice(0, 500).map(k => el('option', { value: K.adresYaz(k) }))); }
async function yanitla(p, tur) {
  if (!p) return;
  let ic = icerik.get(p.id);
  if (!ic && p.uid) { try { await icerikGetir(p); ic = icerik.get(p.id); } catch { /* önizlemeyle devam */ } }
  const t = K.yanitTaslagi(p, ic || {}, { tur, hesap: hesap(), imza: ayarlar().imza });
  yeniPencere({ ...t, ekleri_ilet: tur === 'ilet', iletilenEkler: tur === 'ilet' ? (ic?.ekler || p.ekler || []).filter(e => !e.satir_ici && (p.ekler?.[e.no ?? 0]?.risk || e.risk) !== 'tehlikeli').map(e => e.ad) : [] });
}
function taslakAc(p) { if (pencereler.some(w => w.taslakId === p.id)) return; yeniPencere({ ...p.taslak, taslakId: p.id, planli: p.planli }); }
function taslakKarti(p) {
  const t = p.taslak || {};
  return el('div', { class: 'pk-mesaj pk-taslak-kart', onclick: () => taslakAc(p) },
    el('div', { class: 'pk-mesaj-ust' }, avatar('T', hesap()), el('div', { class: 'pk-mesaj-kim' }, el('b', { class: 'pk-kirmizi' }, p.planli ? `Planlı: ${tamTarih(p.planli)}` : 'Taslak'),
      el('span', { class: 'pk-soluk pk-tek-satir' }, K.htmldenDuzMetin(t.html || '').slice(0, 200))), el('span', { class: 'pk-mesaj-sag' }, simge('🗑', () => taslakSil(p), 'Taslağı sil'))),
    t.hata ? el('div', { class: 'uyari k' }, t.hata) : null);
}
async function taslakSil(p, { sessiz = false } = {}) {
  for (const e of p.taslak?.ekler || []) if (e.yol) await taslakEkSil(e.yol);
  await C.S.sil('postalar', p.id);
  V().postalar = V().postalar.filter(x => x.id !== p.id);
  const w = pencereler.find(x => x.taslakId === p.id); if (w) w.kapat({ kaydetme: true });
  if (!sessiz) bildir(p.planli ? 'Planlı gönderim iptal edildi ve taslak silindi.' : 'Taslak silindi.'); ciz();
}
function yeniPencere(on = {}) {
  if (pencereler.length >= 3) { pencereler[0].kucult(true); }
  kisileriYenile();
  const w = { taslakId: on.taslakId || null, ekler: (on.ekler || []).map(e => ({ ...e })), kayit: null, degisti: false, kucuk: false, tam: false, planli: on.planli || null };
  const g = {
    kime: el('input', { type: 'text', list: 'pk-kisiler', value: on.kime || '', placeholder: 'Alıcılar', 'aria-label': 'Kime', autocomplete: 'off' }),
    cc: el('input', { type: 'text', list: 'pk-kisiler', value: on.cc || '', 'aria-label': 'Cc', autocomplete: 'off' }),
    bcc: el('input', { type: 'text', list: 'pk-kisiler', value: on.bcc || '', 'aria-label': 'Bcc', autocomplete: 'off' }),
    konu: el('input', { type: 'text', value: on.konu || '', placeholder: 'Konu', 'aria-label': 'Konu' }),
  };
  const ccSatir = el('label', { class: 'pk-alan', hidden: !on.cc }, el('span', {}, 'Cc'), g.cc), bccSatir = el('label', { class: 'pk-alan', hidden: !on.bcc }, el('span', {}, 'Bcc'), g.bcc);
  const editor = el('div', { class: 'pk-editor', contentEditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'İleti gövdesi', spellcheck: true });
  // Kayıtlı HTML (taslak, yanıt alıntısı) temizlenerek yüklenir; editörde betik çalışmaz
  editor.innerHTML = K.htmlTemizle(on.html || (ayarlar().imza ? `<br><br><div class="imza">-- <br>${K.metinHtml(ayarlar().imza)}</div>` : '')).html;   // güvenli: htmlTemizle'den geçti
  const ekListe = el('div', { class: 'pk-yazi-ekler' });
  const iletilen = on.iletilen_id && on.ekleri_ilet !== false && (on.iletilenEkler || []).length;
  const ekleriCiz = () => doldur(ekListe, 
    iletilen ? el('span', { class: 'pk-ek-cip' }, `📎 İletilen postanın ekleri: ${on.iletilenEkler.join(', ')}`) : null,
    ...w.ekler.map((e, i) => el('span', { class: 'pk-ek-cip' }, ekSimge(e.ad), ' ', e.ad, ' ', el('span', { class: 'pk-soluk' }, `(${K.boyutYaz(e.boyut)})`),
      el('button', { type: 'button', class: 'pk-cip-sil', 'aria-label': `${e.ad} ekini kaldır`, onclick: () => { const [x] = w.ekler.splice(i, 1); if (x.yol) taslakEkSil(x.yol); ekleriCiz(); degisti(); } }, '×'))),
    w.ekler.reduce((t, e) => t + (e.boyut || 0), 0) > K.ENCOK_GONDERIM ? el('span', { class: 'rozet k' }, 'Ekler 35 MB sınırını aşıyor') : null);
  const dosyaSec = el('input', { type: 'file', multiple: true, hidden: true, onchange: () => { dosyaEkle(dosyaSec.files); dosyaSec.value = ''; } });
  async function dosyaEkle(dosyalar) {
    for (const f of dosyalar) {
      const r = PA.ekRiski({ ad: f.name, boyut: f.size, ilkBaytlar: new Uint8Array(await f.slice(0, 64).arrayBuffer()) });
      if (r.risk === 'tehlikeli') { bildir(`"${f.name}" eklenemez: ${r.neden}. Posta sunucuları bu tür dosyaları reddeder.`); continue; }
      w.ekler.push({ ad: f.name, tur: f.type || 'application/octet-stream', boyut: f.size, dosya: f });
    }
    ekleriCiz(); degisti();
  }
  const baslikYazi = el('span', { class: 'pk-yazi-baslik-yazi' }, on.konu || 'Yeni ileti');
  const durum = el('span', { class: 'pk-soluk pk-kucuk' }, w.taslakId ? 'Taslak' : '');
  let zaman = null;
  function degisti() { w.degisti = true; baslikYazi.textContent = g.konu.value || 'Yeni ileti'; clearTimeout(zaman); zaman = setTimeout(() => calis(() => kaydet()), 2500); }
  for (const x of Object.values(g)) x.addEventListener('input', degisti);
  editor.addEventListener('input', degisti);
  editor.addEventListener('paste', ev => {   // yapıştırılan biçimli metin temizlenir (betik/izleyici gelmesin)
    const h = ev.clipboardData?.getData('text/html');
    if (h) { ev.preventDefault(); document.execCommand('insertHTML', false, K.htmlTemizle(h).html.replace(/<img\b[^>]*src=["']?https?:[^>]*>/gi, '')); }
  });
  const kutu = el('div', { class: 'pk-yazi', role: 'dialog', 'aria-label': 'Yeni ileti',
    ondragover: ev => { ev.preventDefault(); kutu.classList.add('surukle'); }, ondragleave: () => kutu.classList.remove('surukle'),
    ondrop: ev => { ev.preventDefault(); kutu.classList.remove('surukle'); if (ev.dataTransfer?.files?.length) calis(() => dosyaEkle(ev.dataTransfer.files)); },
    onkeydown: ev => {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); calis(gonder); }
      if (ev.key === 'Escape') { ev.preventDefault(); kapat(); }
    } });
  const biçim = (komut, deger) => () => { editor.focus(); document.execCommand(komut, false, deger); degisti(); };
  const arac = el('div', { class: 'pk-bicim', role: 'toolbar', 'aria-label': 'Biçim' },
    simge('B', biçim('bold'), 'Kalın (Ctrl+B)', 'kalin'), simge('I', biçim('italic'), 'İtalik (Ctrl+I)', 'italik'), simge('U', biçim('underline'), 'Altı çizili (Ctrl+U)', 'alti'),
    el('label', { class: 'pk-simge', title: 'Yazı rengi' }, 'A', el('input', { type: 'color', value: '#d93025', 'aria-label': 'Yazı rengi', onchange: e => biçim('foreColor', e.target.value)() })),
    el('select', { class: 'pk-boyut-sec', title: 'Yazı boyutu', 'aria-label': 'Yazı boyutu', onchange: e => { biçim('fontSize', e.target.value)(); e.target.value = ''; } }, [['', 'Boyut'], ['2', 'Küçük'], ['3', 'Normal'], ['5', 'Büyük'], ['6', 'Çok büyük']].map(([v, y]) => el('option', { value: v }, y))),
    simge('•', biçim('insertUnorderedList'), 'Madde işaretli liste'), simge('1.', biçim('insertOrderedList'), 'Numaralı liste'),
    simge('⇤', biçim('outdent'), 'Girintiyi azalt'), simge('⇥', biçim('indent'), 'Girintiyi artır'), simge('❝', biçim('formatBlock', 'blockquote'), 'Alıntı'),
    simge('🔗', () => { const u = prompt('Bağlantı adresi (https://…):', 'https://'); if (u && /^(https?:|mailto:)/i.test(u.trim())) biçim('createLink', u.trim())(); }, 'Bağlantı ekle'),
    simge('⨯', biçim('removeFormat'), 'Biçimi temizle'), simge('↶', biçim('undo'), 'Geri al (Ctrl+Z)'), simge('↷', biçim('redo'), 'Yinele (Ctrl+Y)'));
  const planMenu = acilirMenu(el('button', { type: 'button', class: 'pk-gonder-ok', 'aria-label': 'Gönderme seçenekleri', title: 'Planlı gönder' }, '▾'), [
    el('div', { class: 'pk-menu-baslik' }, 'Planlı gönder'),
    ...(() => { const y = new Date(Date.now() + 864e5); const s = (d, h, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
      const pzt = new Date(); pzt.setDate(pzt.getDate() + ((8 - pzt.getDay()) % 7 || 7));
      return [['Yarın sabah', s(y, 8)], ['Yarın öğleden sonra', s(y, 13)], ['Pazartesi sabah', s(pzt, 8)]]; })()
      .map(([ad, z]) => ({ ad: `${ad} · ${z.toLocaleString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`, is: () => planla(z.toISOString()) })),
    { ad: 'Tarih ve saat seç…', is: () => tarihSec('Planlı gönder', planla) },
    w.planli ? '-' : null, w.planli ? { ad: 'Planı iptal et (taslak olarak kalsın)', is: async () => { w.planli = null; await kaydet(true); bildir('Planlı gönderim iptal edildi; taslaklarda.'); } } : null]);
  const gonderDugmesi = el('button', { type: 'button', class: 'pk-gonder', onclick: () => calis(gonder) }, w.planli ? 'Planlı ✓' : 'Gönder');
  kutu.append(
    el('div', { class: 'pk-yazi-ust', onclick: () => { if (w.kucuk) kucult(false); } }, baslikYazi, el('span', { class: 'pk-bosluk' }),
      simge('—', () => kucult(!w.kucuk), 'Küçült'), simge('⤢', () => { w.tam = !w.tam; kutu.classList.toggle('tam', w.tam); }, 'Tam ekran'), simge('×', () => kapat(), 'Kaydet ve kapat (Esc)')),
    el('div', { class: 'pk-yazi-govde' },
      el('div', { class: 'pk-alan' }, el('span', {}, 'Kime'), g.kime, el('span', { class: 'pk-cc-ac' },
        el('button', { type: 'button', class: 'pk-bag', onclick: () => { ccSatir.hidden = false; g.cc.focus(); } }, 'Cc'), ' ',
        el('button', { type: 'button', class: 'pk-bag', onclick: () => { bccSatir.hidden = false; g.bcc.focus(); } }, 'Bcc'))),
      ccSatir, bccSatir, el('label', { class: 'pk-alan' }, el('span', {}, 'Konu'), g.konu),
      editor, ekListe, arac,
      el('div', { class: 'pk-yazi-alt' }, el('span', { class: 'pk-gonder-sar' }, gonderDugmesi, planMenu),
        simge('📎', () => dosyaSec.click(), 'Dosya ekle'), dosyaSec, durum, el('span', { class: 'pk-bosluk' }),
        simge('🗑', async () => { if (w.degisti && !confirm('Taslak silinsin mi?')) return; await taslakAtilsin(); }, 'Taslağı sil'))));
  ekleriCiz();
  function kucult(d) { w.kucuk = d; kutu.classList.toggle('kucuk', d); }
  async function taslakAtilsin() {
    clearTimeout(zaman); w.kapandi = true;
    const t = V().postalar.find(p => p.id === w.taslakId);
    if (t) await taslakSil(t, { sessiz: true }); else for (const e of w.ekler) if (e.yol) await taslakEkSil(e.yol);
    cikar(); bildir('Taslak silindi.');
  }
  function cikar() { kutu.remove(); const i = pencereler.indexOf(w); if (i >= 0) pencereler.splice(i, 1); }
  async function kapat({ kaydetme = false } = {}) {
    clearTimeout(zaman);
    if (!kaydetme && (w.degisti || w.kayit || w.ekler.some(e => !e.yol)) && !w.kapandi) await calis(() => kaydet(true));
    w.kapandi = true; cikar();
  }
  const veriOku = () => ({ kime: g.kime.value.trim(), cc: g.cc.value.trim(), bcc: g.bcc.value.trim(), konu: g.konu.value.trim(), html: K.htmlTemizle(editor.innerHTML).html,
    yanit_kimligi: on.yanit_kimligi || '', referanslar: on.referanslar || '', iletilen_id: on.iletilen_id || null, ekleri_ilet: on.ekleri_ilet !== false, iletilenEkler: on.iletilenEkler || [] });
  /* Taslak: postalar tablosunda satır (taslak alanı), ekleri posta sunucusunda */
  // Süren kayıt varken kapatma/gönderme onu bekler; ek yarım kalmaz, ikinci taslak oluşmaz
  async function kaydet(zorla = false) {
    if (w.kayit) { if (!zorla) { degisti(); return; } await w.kayit.catch(() => {}); }
    w.kayit = kaydetAsil(zorla).finally(() => { w.kayit = null; });
    return w.kayit;
  }
  async function kaydetAsil(zorla) {
    if (w.kapandi || (!w.degisti && !zorla)) return;
    if (!v17()) { durum.textContent = 'Taslak kaydı için 017 güncellemesi gerekiyor'; return; }
    const v = veriOku();
    if (!w.taslakId && !v.kime && !v.konu && !K.htmldenDuzMetin(v.html).replace(/^--[\s\S]*$/m, '').trim() && !w.ekler.length) return;
    w.degisti = false; durum.textContent = 'Kaydediliyor…';
    try {
      // Büyük ek yazarken yüklenmez; pencere kapanınca ya da posta planlanınca yüklenir
      for (const e of [...w.ekler]) if (!e.yol && e.dosya && (zorla || e.boyut <= 5 * 1048576)) { durum.textContent = `"${e.ad}" kaydediliyor…`; const yol = await taslakEkYaz(e); if (w.ekler.includes(e)) e.yol = yol; else taslakEkSil(yol); }
      const taslak = { ...v, ekler: w.ekler.filter(e => e.yol).map(e => ({ ad: e.ad, tur: e.tur, boyut: e.boyut, yol: e.yol })) };
      const alan = { taslak, planli: w.planli, konu: v.konu.slice(0, 500), alici: v.kime.slice(0, 500), onizleme: K.htmldenDuzMetin(v.html).replace(/\s+/g, ' ').slice(0, 300), tarih: simdi(), okundu: true };
      if (w.taslakId && V().postalar.some(p => p.id === w.taslakId)) { await C.S.guncelle('postalar', w.taslakId, alan); Object.assign(V().postalar.find(p => p.id === w.taslakId), alan); }
      else { const [r] = await C.S.ekle('postalar', { hesap: hesap(), klasor: 'Taslaklar', ozet: 'taslak-' + crypto.randomUUID(), seviye: 'temiz', gonderen_adres: hesap(), ekler: [], guvenlik: {}, ...alan }); w.taslakId = r.id; V().postalar.push(r); }
      durum.textContent = w.ekler.some(e => !e.yol) ? 'Taslak kaydedildi (büyük ek, pencere kapanınca kaydedilir)' : 'Taslak kaydedildi'; ciz();
    } catch (e) { w.degisti = true; throw e; }
  }
  async function planla(zaman_) {
    const v = veriOku(), d = K.gonderimDenetle(v, w.ekler.reduce((t, e) => t + e.boyut, 0));
    if (d.hatalar.length) throw new Error(d.hatalar.join(' '));
    if (d.uyarilar.length && !confirm(d.uyarilar.join('\n') + '\n\nYine de planlansın mı?')) return;
    w.planli = zaman_; w.degisti = true; await kaydet(true);
    w.kapandi = true; cikar(); bildir(`Posta ${new Date(zaman_).toLocaleString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} tarihinde gönderilecek. Planlanmış klasöründen değiştirebilirsiniz.`);
  }
  async function gonder() {
    const v = veriOku(), ekBoyut = w.ekler.reduce((t, e) => t + e.boyut, 0), d = K.gonderimDenetle(v, ekBoyut);
    if (d.hatalar.length) throw new Error(d.hatalar.join(' '));
    if (d.uyarilar.length && !confirm(d.uyarilar.join('\n') + '\n\nYine de gönderilsin mi?')) return;
    clearTimeout(zaman); kutu.hidden = true;
    const sure = Math.max(0, Number(ayarlar().geriAl) || 0) * 1000;
    let iptal = false;
    if (sure) {
      await new Promise(ok => { bildir('Gönderiliyor…', { geriAl: () => { iptal = true; ok(); }, sure: 0 }); setTimeout(ok, sure); });
      if (iptal) { kutu.hidden = false; bildir('Gönderim geri alındı.', { sure: 3000 }); return; }
    }
    bildir('Gönderiliyor…', { sure: 0 });
    try {
      clearTimeout(zaman); await w.kayit?.catch(() => {});
      const dosyalar = [];
      for (const e of w.ekler) dosyalar.push(e.dosya || await taslakEkOku(e.yol));
      const r = await cagirDosyali({ islem: 'gonder', ...v, ekler: w.ekler.map(e => ({ ad: e.ad, tur: e.tur, boyut: e.boyut })), taslak_id: w.taslakId }, dosyalar);
      w.kapandi = true; cikar();
      if (C.S.DENEME && w.taslakId) await C.S.sil('postalar', w.taslakId).catch(() => {});
      if (r.id) icerik.set(r.id, { html: v.html, metin: K.htmldenDuzMetin(v.html), kime: K.adresCoz(v.kime), cc: K.adresCoz(v.cc), ekler: [] });
      await yenidenOku();
      bildir(r.uyari || 'Posta gönderildi.', { eylem: r.id ? { ad: 'İletiyi görüntüle', is: () => { const k = tumKonusmalar().find(x => x.postalar.some(p => p.id === r.id)); if (k) { D.ara = ''; araKutusu.value = ''; D.klasor = 'gonderilen'; D.acik = k.id; ciz(); acildi(k); } } } : null, sure: 8000 });
    } catch (e) {
      kutu.hidden = false; bildirimKapat();
      throw new Error('Posta gönderilemedi: ' + kucukHata(e) + ' (yazdığınız taslakta duruyor)');
    }
  }
  Object.assign(w, { kutu, kapat, kucult });
  pencereler.push(w);
  yaziKatmani.append(kutu);
  setTimeout(() => (on.kime ? editor : g.kime).focus(), 30);
  if (on.kime && editor.firstChild) { const r = document.createRange(); r.setStart(editor, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  return w;
}

/* ---------- ayarlar, filtreler, kısayollar ---------- */
function ayarPenceresi() {
  const a = ayarlar(), g = {};
  const sekme = (ad, ...icerik_) => el('section', { class: 'pk-ayar-bolum' }, el('h3', {}, ad), ...icerik_);
  const sec = (k, et, l) => el('label', {}, et, (g[k] = el('select', {}, l.map(([v, y]) => el('option', { value: v, selected: String(a[k]) === String(v) }, y)))));
  const kuralKutusu = (liste, ad, aciklama) => {
    const k = kurallar(), gir = el('input', { type: 'text', placeholder: 'ornek@firma.com veya firma.com' });
    return el('div', {}, el('b', {}, ad), el('p', { class: 'pk-soluk pk-kucuk' }, aciklama),
      el('div', { class: 'pk-satir pk-sar' }, (k[liste] || []).length ? k[liste].map(x => el('span', { class: 'pk-ek-cip' }, x, el('button', { type: 'button', class: 'pk-cip-sil', 'aria-label': `${x} kaldır`, onclick: () => calis(async () => { await ayarKaydet('posta_kurallari', { ...kurallar(), [liste]: kurallar()[liste].filter(y => y !== x) }); kapatVeAc(); }) }, '×'))) : el('span', { class: 'pk-soluk' }, 'Boş')),
      el('div', { class: 'pk-satir' }, gir, dugme('Ekle', async () => { await kuralEkle(liste, gir.value); kapatVeAc(); })));
  };
  let kapatF;
  const kapatVeAc = () => { kapatF?.(); ayarPenceresi(); };
  kapatF = pencereAc('Posta ayarları',
    sekme('Genel',
      el('label', {}, 'Gönderen adı (alıcının gördüğü ad)', (g.ad = el('input', { type: 'text', value: a.ad, placeholder: 'Örn: Germba İnşaat Muhasebe' }))),
      el('label', {}, 'İmza (her yeni postanın sonuna eklenir)', (g.imza = el('textarea', { rows: 4, value: a.imza }))),
      el('div', { class: 'pk-izgara2' },
        sec('geriAl', 'Gönderimi geri alma süresi', [[0, 'Kapalı'], [5, '5 saniye'], [10, '10 saniye'], [20, '20 saniye'], [30, '30 saniye']]),
        sec('boyut', 'Sayfa başına konuşma', [[25, '25'], [50, '50'], [100, '100']]),
        sec('resimler', 'Uzak resimler', [['sor', 'Göstermeden önce sor'], ['her', 'Her zaman göster']]),
        sec('konusma', 'Konuşma görünümü', [['true', 'Açık (yanıtlar bir arada)'], ['false', 'Kapalı (her posta ayrı)']]),
        sec('kategoriler', 'Gelen kutusu sekmeleri', [['true', 'Kategori sekmeleri açık'], ['false', 'Tek liste']])),
      dugme('Kaydet', async () => {
        await ayarKaydet('posta_ayar', { ...ayar('posta_ayar'), ad: g.ad.value.trim().slice(0, 80), imza: g.imza.value.slice(0, 2000), geriAl: Number(g.geriAl.value), boyut: Number(g.boyut.value),
          resimler: g.resimler.value, konusma: g.konusma.value === 'true', kategoriler: g.kategoriler.value === 'true' });
        onbellek.anahtar = null; kapatF(); bildir('Ayarlar kaydedildi.'); ciz();
      }, { sinif: 'pk-ana-d' })),
    sekme('Etiketler', v17() ? [
      etiketler().length ? el('table', { class: 'pk-tablo' }, el('tbody', {}, etiketler().map((e, i) => el('tr', {},
        el('td', {}, el('input', { type: 'color', value: e.renk || '#5f6368', 'aria-label': `${e.ad} rengi`, onchange: ev => calis(async () => { const l = etiketler().slice(); l[i] = { ...e, renk: ev.target.value }; await ayarKaydet('posta_etiketler', l); ciz(); }) })),
        el('td', {}, cip(e.ad, e.renk)), el('td', { class: 'pk-soluk' }, `${V().postalar.filter(p => (p.etiketler || []).includes(e.ad)).length} posta`),
        el('td', {}, dugme('Yeniden adlandır', async () => {
          const yeni = (prompt('Yeni ad:', e.ad) || '').trim().slice(0, 40); if (!yeni || yeni === e.ad) return;
          const l = etiketler().map(x => (x.ad === e.ad ? { ...x, ad: yeni } : x)); await ayarKaydet('posta_etiketler', l);
          for (const p of V().postalar.filter(p => (p.etiketler || []).includes(e.ad))) await guncelle([p.id], { etiketler: p.etiketler.map(x => (x === e.ad ? yeni : x)) }, { sunucu: false });
          kapatVeAc();
        }), ' ', dugme('Sil', async () => {
          if (!confirm(`"${e.ad}" etiketi silinsin mi? Postalar silinmez, yalnız etiket kalkar.`)) return;
          await ayarKaydet('posta_etiketler', etiketler().filter(x => x.ad !== e.ad));
          for (const p of V().postalar.filter(p => (p.etiketler || []).includes(e.ad))) await guncelle([p.id], { etiketler: p.etiketler.filter(x => x !== e.ad) }, { sunucu: false });
          kapatVeAc();
        }, { sinif: 'pk-d tehlike' })))))) : el('p', { class: 'pk-soluk' }, 'Etiket yok.'),
      dugme('+ Yeni etiket', () => etiketOlustur().then(kapatVeAc))] : el('p', { class: 'pk-soluk' }, 'Etiketler için veritabanı güncellemesi (017) gerekiyor.')),
    sekme('Filtreler', el('p', { class: 'pk-soluk pk-kucuk' }, 'Yeni gelen postalara sunucu uygular: koşula uyan postaya etiket eklenir, arşivlenir, yıldızlanır…'),
      filtreler().length ? el('table', { class: 'pk-tablo' }, el('tbody', {}, filtreler().map(f => el('tr', {}, el('td', {}, filtreYazi(f)),
        el('td', {}, dugme('Düzenle', () => { kapatF(); filtreDuzenle(f); }), ' ', dugme('Sil', async () => { await ayarKaydet('posta_filtreleri', filtreler().filter(x => x.id !== f.id)); kapatVeAc(); }, { sinif: 'pk-d tehlike' })))))) : el('p', { class: 'pk-soluk' }, 'Filtre yok.'),
      dugme('+ Yeni filtre', () => { kapatF(); filtreDuzenle({}); })),
    sekme('Engelli ve güvenilir gönderenler',
      kuralKutusu('engelli', 'Engelli', 'Bu adreslerden gelen her posta doğrudan karantinaya gider.'),
      kuralKutusu('guvenilir', 'Güvenilir', 'Bu adreslerin postaları istenmeyen posta sayılmaz ve resimleri gösterilir. Program eki yine de tehlikeli sayılır.'),
      ayar('posta_resim_izinli', []).length ? el('div', {}, el('b', {}, 'Resimleri her zaman gösterilen gönderenler'), el('div', { class: 'pk-satir pk-sar' }, ayar('posta_resim_izinli', []).map(x => el('span', { class: 'pk-ek-cip' }, x,
        el('button', { type: 'button', class: 'pk-cip-sil', 'aria-label': `${x} kaldır`, onclick: () => calis(async () => { await ayarKaydet('posta_resim_izinli', ayar('posta_resim_izinli', []).filter(y => y !== x)); kapatVeAc(); }) }, '×'))))) : null),
    sekme('Bağlantı ve güvenlik',
      el('p', { class: 'pk-soluk' }, `Hesap: ${hesap()}. Sistem her 10 dakikada yeni postaları tarar, güvenlik kontrolünden geçirir ve zamanı gelen planlı postaları gönderir.`),
      dugme('Bağlantıyı dene', async () => { const r = await cagir({ islem: 'test' }); bildir(`Bağlantı tamam: ${r.hesap}. Klasörler: ${(r.klasorler || []).join(', ')}`, { sure: 12000 }); }),
      el('details', {}, el('summary', {}, 'Güvenlik nasıl çalışır?'), el('ul', { class: 'pk-kucuk' },
        el('li', {}, 'Postalar betik çalıştırmayan, ayrı bir çerçevede gösterilir; uzak resimler siz izin verene kadar yüklenmez (izleme pikseli çalışmaz).'),
        el('li', {}, 'İstenmeyen posta: sunucudaki filtrenin puanı; SPF, DKIM ve DMARC doğrulaması; bankalara, GİB\'e, SGK\'ya veya şirketimize benzeyen sahte alan adları; görünen yazısı başka adrese giden bağlantılar.'),
        el('li', {}, 'Virüs kontrolü: program (.exe, .scr…), çift uzantı, makrolu belge, zip içindeki program, şifreli zip, PDF içinde komut, sahte giriş sayfası. Tehlikeli ek indirilmeden önce uyarılır.'),
        el('li', {}, 'Dolandırıcılık: "IBAN değişti", şifre ve acele ödeme isteyen postalar işaretlenir. IBAN değişikliğini mutlaka telefonla teyit edin.'),
        el('li', {}, 'Tehlikeli postalar Spam ve karantina klasörüne taşınır; tehlikeli postada bağlantılar kapatılır.')))));
}
const filtreYazi = f => [f.kimden && `kimden: ${f.kimden}`, f.kime && `kime: ${f.kime}`, f.konu && `konu: ${f.konu}`, f.kelime && `içerir: ${f.kelime}`, f.ekli && 'eki var'].filter(Boolean).join(', ') + ' → ' +
  [f.islem?.etiket && `"${f.islem.etiket}" etiketi`, f.islem?.arsivle && 'arşivle', f.islem?.yildiz && 'yıldızla', f.islem?.onemli && 'önemli', f.islem?.okundu && 'okundu yap', f.islem?.kategori && `kategori: ${PA.KATEGORILER[f.islem.kategori]}`].filter(Boolean).join(', ');
function filtreDuzenle(on = {}) {
  if (!v17()) return bildir('Filtreler için veritabanı güncellemesi (017) gerekiyor.');
  const g = {}, i = on.islem || {};
  const alan = (k, et, ipucu) => el('label', {}, et, (g[k] = el('input', { type: 'text', value: on[k] || '', placeholder: ipucu || '' })));
  const onay = (k, et, d) => el('label', { class: 'onay' }, (g[k] = el('input', { type: 'checkbox', checked: !!d })), et);
  pencereAc(on.id ? 'Filtreyi düzenle' : 'Filtre oluştur',
    el('p', { class: 'pk-soluk pk-kucuk' }, 'Koşullar (en az biri):'),
    el('div', { class: 'pk-izgara2' }, alan('kimden', 'Kimden', 'adres veya alan adı; virgülle birden çok'), alan('kime', 'Kime'), alan('konu', 'Konu'), alan('kelime', 'İçerir (arama gibi yazılabilir)')),
    onay('ekli', 'Eki var', on.ekli),
    el('p', { class: 'pk-soluk pk-kucuk' }, 'Uyan postaya şunu yap:'),
    el('div', { class: 'pk-izgara2' },
      el('label', {}, 'Etiket ekle', (g.etiket = el('select', {}, [['', '—'], ...etiketler().map(e => [e.ad, e.ad])].map(([v, y]) => el('option', { value: v, selected: i.etiket === v }, y))))),
      el('label', {}, 'Kategori', (g.kategori = el('select', {}, [['', '—'], ...Object.entries(PA.KATEGORILER)].map(([v, y]) => el('option', { value: v, selected: i.kategori === v }, y)))))),
    onay('arsivle', 'Gelen kutusunu atla (arşivle)', i.arsivle), onay('yildiz', 'Yıldızla', i.yildiz), onay('onemli', 'Önemli olarak işaretle', i.onemli), onay('okundu', 'Okundu olarak işaretle', i.okundu),
    onay('mevcut', 'Mevcut postalara da uygula', !on.id),
    kapat => el('div', { class: 'pk-satir' }, dugme('Kaydet', async () => {
      const f = { id: on.id || crypto.randomUUID(), kimden: g.kimden.value.trim(), kime: g.kime.value.trim(), konu: g.konu.value.trim(), kelime: g.kelime.value.trim(), ekli: g.ekli.checked,
        islem: { etiket: g.etiket.value || null, kategori: g.kategori.value || null, arsivle: g.arsivle.checked, yildiz: g.yildiz.checked, onemli: g.onemli.checked, okundu: g.okundu.checked } };
      if (!f.kimden && !f.kime && !f.konu && !f.kelime && !f.ekli) throw new Error('En az bir koşul yazın.');
      if (!Object.values(f.islem).some(Boolean)) throw new Error('En az bir işlem seçin.');
      await ayarKaydet('posta_filtreleri', [...filtreler().filter(x => x.id !== f.id), f]);
      let n = 0;
      if (g.mevcut.checked) for (const p of V().postalar.filter(p => !p.taslak && !p.cop && !K.karantinada(p) && !p.gonderildi)) {
        const a = K.filtreUygula(p, [f]); if (Object.keys(a).length) { await guncelle([p.id], a, { sunucu: false }); n++; }
      }
      kapat(); bildir(`Filtre kaydedildi${n ? `; ${n} mevcut postaya uygulandı` : ''}.`);
    }, { sinif: 'pk-ana-d' }), dugme('Vazgeç', kapat)));
}
function kisayolYardim() { pencereAc('Klavye kısayolları', el('table', { class: 'pk-tablo' }, el('tbody', {}, K.KISAYOLLAR.map(([t, a]) => el('tr', {}, el('td', {}, el('kbd', {}, t)), el('td', {}, a)))))); }

/* ---------- tarama ---------- */
let taraniyor = false;
async function tara() {
  if (taraniyor) return;
  taraniyor = true; bildir('Yeni postalar getiriliyor…', { sure: 0 });
  try {
    const r = await cagir({ islem: 'tara' });
    await yenidenOku();
    bildir([`${r.yeni || 0} yeni posta`, r.karantina ? `${r.karantina} tanesi karantinaya alındı` : '', r.belge ? `${r.belge} muhasebe eki Aktarım'a düştü` : '', r.planli ? `${r.planli} planlı posta gönderildi` : '',
      r.kalan ? `${r.kalan} posta sonraki taramaya kaldı` : ''].filter(Boolean).join(', ') + '.' + (r.hata?.length ? ' Sorunlar: ' + r.hata.slice(0, 3).join(' | ') : ''), { sure: r.hata?.length ? 15000 : 5000 });
  } finally { taraniyor = false; }
}

/* ---------- klavye kısayolları (Gmail ile aynı) ---------- */
let klavyeBagli = false;
function klavye(e) {
  if (!kok.isConnected || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (diyalogKatmani.childElementCount) {   // açık pencere/önizleme varken kısayollar çalışmaz; Esc en üsttekini kapatır
    if (e.key === 'Escape') { e.preventDefault(); const son = diyalogKatmani.lastElementChild; son._kapat ? son._kapat() : son.remove(); }
    return;
  }
  if (t.closest?.('input, textarea, select, [contenteditable="true"], .pk-perde, .pk-onizleme-perde')) return;
  const liste = gorunenListe(), BOYUT = Number(ayarlar().boyut) || 50, sayfa = liste.slice(D.sayfa * BOYUT, (D.sayfa + 1) * BOYUT);
  const acik = D.acik ? liste.find(k => k.id === D.acik) : null;
  const hedef = () => (acik ? [acik] : D.secili.size ? secilenKonusmalar() : sayfa[D.odak] ? [sayfa[D.odak]] : []);
  const k = e.key;
  if (D.gTusu && Date.now() - D.gTusu < 1500) {
    const m = { i: 'gelen', s: 'yildizli', t: 'gonderilen', d: 'taslak', a: 'hepsi', b: 'ertelenen' }[k];
    D.gTusu = 0; if (m) { e.preventDefault(); D.klasor = m; D.ara = araKutusu.value = ''; D.acik = null; D.sayfa = 0; D.secili.clear(); ciz(); } return;
  }
  const yap = f => { e.preventDefault(); calis(f); };
  switch (k) {
    case 'g': D.gTusu = Date.now(); return;
    case 'c': return yap(() => yeniPencere());
    case '/': e.preventDefault(); araKutusu.focus(); araKutusu.select(); return;
    case '?': return yap(kisayolYardim);
    case 'j': case 'k': {
      e.preventDefault();
      if (acik) { const i = liste.indexOf(acik) + (k === 'j' ? 1 : -1); if (liste[i]) { D.acik = liste[i].id; ciz(); acildi(liste[i]); } }
      else { D.odak = Math.max(0, Math.min(sayfa.length - 1, D.odak + (k === 'j' ? 1 : -1))); ciz(); kok.querySelector('.pk-sira.odak')?.scrollIntoView({ block: 'nearest' }); }
      return;
    }
    case 'o': case 'Enter': if (!acik && sayfa[D.odak]) { e.preventDefault(); D.acik = sayfa[D.odak].id; ciz(); acildi(sayfa[D.odak]); } return;
    case 'u': case 'Escape': if (acik) { e.preventDefault(); D.acik = null; ciz(); } else if (k === 'Escape' && D.secili.size) { D.secili.clear(); ciz(); } return;
    case 'x': if (!acik && sayfa[D.odak]) { e.preventDefault(); const id = sayfa[D.odak].id; D.secili.has(id) ? D.secili.delete(id) : D.secili.add(id); ciz(); } return;
    case 'e': return hedef().length && yap(() => arsivle(hedef()));
    case '#': case 'Delete': return hedef().length && yap(() => copeAt(hedef()));
    case '!': return hedef().length && yap(() => spam(hedef()));
    case 's': return hedef().length && yap(() => yildizla(hedef(), !hedef()[0].yildiz));
    case '+': case '=': return hedef().length && yap(() => onemli(hedef(), true));
    case '-': return hedef().length && yap(() => onemli(hedef(), false));
    case 'I': return hedef().length && yap(() => okunduYap(hedef(), true));
    case 'U': return hedef().length && yap(() => okunduYap(hedef(), false));
    case 'b': return hedef().length && yap(() => { const l = hedef(); tarihSec('Ertele', z => ertele(l, z)); });
    case 'l': return hedef().length && v17() && yap(() => { const l = hedef(); const ad = prompt(`Etiket adı (${etiketler().map(x => x.ad).join(', ') || 'yeni'}):`); if (ad?.trim()) return (etiketler().some(x => x.ad === ad.trim()) ? Promise.resolve() : ayarKaydet('posta_etiketler', [...etiketler(), { ad: ad.trim(), renk: RENKLER[etiketler().length % RENKLER.length] }])).then(() => etiketDegistir(l, ad.trim(), true)); });
    case 'r': case 'a': case 'f': if (acik) { const p = konusmaPostalari(acik).filter(x => !x.taslak).at(-1); yap(() => yanitla(p, k === 'r' ? 'yanit' : k === 'a' ? 'tumune' : 'ilet')); } return;
    default:
  }
}

/* ---------- çizim ---------- */
function ciz() {
  if (!C) return;
  if (!klavyeBagli) { document.addEventListener('keydown', klavye); klavyeBagli = true; }
  const acik = D.acik ? gorunenListe().find(k => k.id === D.acik) : null;
  if (D.acik && !acik) D.acik = null;
  const kaydir = kok.querySelector('.pk-ana')?.scrollTop || 0, gorunum = (acik?.id || 'liste') + D.klasor + D.ara + D.sayfa, ayniGorunum = gorunum === D.sonGorunum;
  D.sonGorunum = gorunum;
  doldur(kok, 
    ustCubuk(),
    C.S.DENEME ? el('div', { class: 'pk-serit' }, 'Deneme modu: "⟳" uydurma örnek postalar ekler, gönderilen posta gerçekten gitmez; gerçek posta kutusuna bağlanmaz.') : null,
    !v17() ? el('div', { class: 'uyari s_' }, el('b', {}, 'Veritabanı güncellemesi bekliyor. '), 'Posta okuma ve gönderme çalışır; taslak, planlı gönderim, erteleme, etiket ve filtre için Supabase SQL Editor\'de supabase/migrations/017_posta_kutu.sql bir kez çalıştırılmalı.') : null,
    el('div', { class: 'pk-duzen' }, yanMenu(), D.yanMenu ? el('div', { class: 'pk-yan-perde', onclick: () => { D.yanMenu = false; ciz(); } }) : null,
      el('section', { class: 'pk-ana' }, acik ? okumaGorunumu(acik) : listeGorunumu())),
    yaziKatmani, diyalogKatmani, bildirimKutusu, kisiOnerisi);
  const ana = kok.querySelector('.pk-ana'); if (ana && ayniGorunum) ana.scrollTop = kaydir;
  const n = okunmamisSay('gelen');
  document.title = n ? `Gelen kutusu (${n}) · Muhasebe Otomasyon` : 'Muhasebe Otomasyon';
}

/* Uygulamanın giriş noktası: ui.js her çizimde bağlamı verir, kalıcı kök döner */
let yenilemeZamani = null;
export function postaSayfasi(ctx) {
  C = ctx;
  if (V().v6Yok) return [el('h1', {}, 'Posta'), el('div', { class: 'uyari k' }, el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), 'Posta bölümü için Supabase SQL Editor\'de supabase/migrations/006_posta.sql bir kez çalıştırılmalı.')];
  ciz();
  // Sayfa açıkken dakikada bir yeni postalara bakılır (sunucu her 10 dakikada tarar; panel yalnız veritabanını okur)
  clearInterval(yenilemeZamani);
  if (!C.S.DENEME) yenilemeZamani = setInterval(async () => {
    if (!kok.isConnected) { clearInterval(yenilemeZamani); document.title = 'Muhasebe Otomasyon'; return; }
    if (document.hidden) return;
    try { const l = await C.S.tabloOku('postalar'); if (l.length !== V().postalar.length || l.some((p, i) => p.id !== V().postalar[i]?.id || p.okundu !== V().postalar[i]?.okundu)) { V().postalar = l; V().ayarlar = await C.S.tabloOku('ayarlar'); ciz(); } } catch { /* bağlantı yoksa sonra */ }
  }, 60000);
  return [kok];
}

/* ---------- deneme modu: sunucu yokken ekranın nasıl çalıştığını gösteren uydurma postalar (gerçek kişi ve kurum değildir) ---------- */
const ORNEK = [
  { gonderen: { ad: 'Örnek Banka', adres: 'ekstre@ornekbanka.com.tr' }, konu: 'Kredi kartı hesap özetiniz', metin: 'Sayın müşterimiz, Aralık dönemi hesap özetiniz ektedir.',
    html: '<div style="font-family:Arial"><h2 style="color:#0b5394">Hesap özetiniz hazır</h2><p>Sayın müşterimiz,</p><p>Aralık dönemi kredi kartı <b>hesap özetiniz</b> ektedir.</p><table border="1" cellpadding="6" style="border-collapse:collapse"><tr><td>Dönem borcu</td><td><b>12.450,00 TL</b></td></tr><tr><td>Son ödeme</td><td>05.01.2027</td></tr></table><p><img src="https://izleme.ornek/piksel.gif" width="1" height="1">Saygılarımızla</p></div>',
    basliklar: { 'Authentication-Results': 'spf=pass; dkim=pass; dmarc=pass', 'X-Spam-Status': 'No, score=0.2 required=5.0' }, ekler: [{ ad: 'hesap-ozeti.pdf', tur: 'application/pdf', boyut: 84000, ilkBaytlar: new TextEncoder().encode('%PDF-1.7') }] },
  { gonderen: { ad: 'Örnek Tedarikçi', adres: 'satis@ornektedarikci.com' }, konu: 'C30 beton teklifi', metin: 'Merhaba, istediğiniz C30 beton için teklifimiz ektedir. Saygılar.', mesaj_kimligi: '<teklif1@ornektedarikci.com>',
    html: '<p>Merhaba,</p><p>İstediğiniz <b>C30 beton</b> için teklifimiz ektedir. Metreküp fiyatı nakliye dahildir.</p><p>Saygılar,<br>Satış</p>', basliklar: { 'Authentication-Results': 'spf=pass; dkim=pass; dmarc=pass' },
    ekler: [{ ad: 'teklif.pdf', tur: 'application/pdf', boyut: 41000, ilkBaytlar: new TextEncoder().encode('%PDF-1.7') }] },
  { gonderen: { ad: 'Örnek Tedarikçi', adres: 'satis@ornektedarikci.com' }, konu: 'Re: C30 beton teklifi', metin: 'Teslimatı perşembe sabah yapabiliriz.', yanit_kimligi: '<cevap1@germbainsaat.com>', referanslar: '<teklif1@ornektedarikci.com> <cevap1@germbainsaat.com>',
    html: '<p>Teslimatı perşembe sabah yapabiliriz.</p><blockquote>Teslim tarihi ne olur?</blockquote>', basliklar: { 'Authentication-Results': 'spf=pass; dkim=pass; dmarc=pass' }, ekler: [] },
  { gonderen: { ad: 'Fatura Merkezi', adres: 'fatura@ornek-kargo.xyz' }, konu: 'Ödenmemiş faturanız', metin: 'Ekteki faturayı hemen açınız.', basliklar: { 'Authentication-Results': 'spf=fail; dmarc=fail' }, ekler: [{ ad: 'fatura.pdf.exe', tur: 'application/octet-stream', boyut: 120000 }] },
  { gonderen: { ad: 'Örnek Kamu Bankası', adres: 'guvenlik.banka@gmail.com' }, konu: 'Hesabınız askıya alındı', metin: 'Şifrenizi doğrulayın: http://bit.ly/ornek', basliklar: { 'X-Spam-Status': 'Yes, score=8.4 required=5.0' }, ekler: [] },
];
async function deneme(g) {
  const S = C.S, posta = id => V().postalar.find(p => p.id === id);
  if (g.islem === 'tara') {
    let yeni = 0, karantina = 0;
    const gonderilen = { ozet: 'deneme-g1', konu: 'Re: C30 beton teklifi', alici: 'satis@ornektedarikci.com', onizleme: 'Teslim tarihi ne olur?', mesaj_kimligi: '<cevap1@germbainsaat.com>', yanit_kimligi: '<teklif1@ornektedarikci.com>', referanslar: '<teklif1@ornektedarikci.com>' };
    for (const [i, o] of ORNEK.entries()) {
      const ozet = 'deneme-' + i;
      if (V().postalar.some(p => p.ozet === ozet)) continue;
      const a = PA.postaAnaliz(o, { ...kurallar(), kendiAlanlar: ['germbainsaat.com'] }), k = PA.karantinaMi(a);
      const satir = { hesap: 'info@germbainsaat.com', klasor: k ? 'INBOX.Karantina' : 'INBOX', uid: i + 1, ozet, tarih: new Date(Date.now() - (ORNEK.length - i) * 3600e3 * (i === 2 ? 0.5 : 3)).toISOString(),
        gonderen_ad: o.gonderen.ad, gonderen_adres: o.gonderen.adres, alici: 'info@germbainsaat.com', konu: o.konu, onizleme: o.metin, boyut: 2000 + i * 30000,
        ekler: a.ekler.map(e => ({ ad: e.ad, tur: e.tur, boyut: e.boyut, risk: e.risk, neden: e.neden, belge_id: null })), seviye: a.seviye, kategori: a.kategori,
        guvenlik: { puan: a.puan, nedenler: a.nedenler, spf: a.spf, dkim: a.dkim, dmarc: a.dmarc, spam: a.spam, karantina: k }, okundu: false,
        mesaj_kimligi: o.mesaj_kimligi || `<d${i}@ornek>`, yanit_kimligi: o.yanit_kimligi || null, referanslar: o.referanslar || null, etiketler: [], deneme_html: o.html || null };
      Object.assign(satir, K.filtreUygula(satir, filtreler()));
      await S.ekle('postalar', satir); yeni++; if (k) karantina++;
    }
    if (!V().postalar.some(p => p.ozet === gonderilen.ozet)) await S.ekle('postalar', { hesap: 'info@germbainsaat.com', klasor: 'INBOX.Sent', uid: 99, tarih: new Date(Date.now() - 4 * 3600e3).toISOString(), gonderen_adres: 'info@germbainsaat.com',
      okundu: true, gonderildi: true, seviye: 'temiz', ekler: [], guvenlik: {}, etiketler: [], boyut: 1500, ...gonderilen, deneme_html: '<p>Teslim tarihi ne olur?</p>' });
    await C.ayarYaz('posta_durum', { son_tarama: simdi(), deneme: true });
    V().ayarlar = await S.tabloOku('ayarlar');
    return { yeni, karantina, belge: 0, atlanan: 0, hata: [] };
  }
  if (g.islem === 'getir') {
    const p = posta(g.id); if (!p) throw new Error('Posta bulunamadı.');
    const t = p.deneme_html ? K.htmlTemizle(p.deneme_html) : null;
    return { html: t?.html || null, uzakResim: !!t?.uzakResim, metin: p.onizleme || '', kimden: { ad: p.gonderen_ad || '', adres: p.gonderen_adres || '' }, kime: K.adresCoz(p.alici), cc: K.adresCoz(p.cc), tarih: p.tarih,
      mesaj_kimligi: p.mesaj_kimligi, referanslar: p.referanslar, ekler: (p.ekler || []).map((e, no) => ({ no, ad: e.ad, tur: e.tur, boyut: e.boyut })) };
  }
  if (g.islem === 'ek') {
    const p = posta(g.id), e = p?.ekler?.[g.no]; if (!e) throw new Error('Ek bulunamadı.');
    if (e.risk === 'tehlikeli' && !g.zorla) return { engellendi: true, ad: e.ad, neden: e.neden };
    const metin = PA.uzanti(e.ad) === 'pdf' ? '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 120]/Contents 4 0 R/Resources<</Font<</F1<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>endobj 4 0 obj<</Length 44>>stream\nBT /F1 14 Tf 20 60 Td (Deneme eki) Tj ET\nendstream endobj\ntrailer<</Root 1 0 R>>' : 'deneme';
    return { ad: e.ad, tur: e.tur || 'application/octet-stream', veri: btoa(metin) };
  }
  if (g.islem === 'kaynak') { const p = posta(g.id); return { kaynak: `From: ${p.gonderen_ad || ''} <${p.gonderen_adres}>\nTo: ${p.alici}\nSubject: ${p.konu}\nDate: ${p.tarih}\nMessage-ID: ${p.mesaj_kimligi || ''}\n\n${p.onizleme}` }; }
  if (g.islem === 'bayrak') return { tamam: 0 };
  if (g.islem === 'test') return { tamam: true, hesap: 'info@germbainsaat.com (deneme)', klasorler: ['INBOX', 'INBOX.Sent', 'INBOX.Karantina', 'INBOX.Trash'] };
  if (g.islem === 'tasi') { const p = posta(g.id), hedef = g.hedef === 'karantina' ? 'INBOX.Karantina' : 'INBOX'; await S.guncelle('postalar', g.id, { klasor: hedef, guvenlik: { ...p.guvenlik, karantina: hedef !== 'INBOX', elle: true } }); return { tamam: true }; }
  if (g.islem === 'gonder') {
    const d = K.gonderimDenetle(g, (g.ekler || []).reduce((t, e) => t + e.boyut, 0));
    if (d.hatalar.length) throw new Error(d.hatalar.join(' '));
    const [r] = await S.ekle('postalar', { hesap: 'info@germbainsaat.com', klasor: 'INBOX.Sent', uid: Date.now() % 100000, ozet: 'deneme-g-' + crypto.randomUUID(), tarih: simdi(), gonderen_ad: ayarlar().ad || null, gonderen_adres: 'info@germbainsaat.com',
      alici: g.kime, cc: g.cc || null, konu: g.konu, onizleme: K.htmldenDuzMetin(String(g.html).split('<div class="alinti">')[0]).replace(/\s+/g, ' ').slice(0, 300), boyut: String(g.html).length, okundu: true, gonderildi: true, seviye: 'temiz',
      ekler: (g.ekler || []).map(e => ({ ad: e.ad, tur: e.tur, boyut: e.boyut, risk: 'guvenli' })), guvenlik: g.bcc ? { bcc: g.bcc } : {}, etiketler: [],
      mesaj_kimligi: `<${crypto.randomUUID()}@germbainsaat.com>`, yanit_kimligi: g.yanit_kimligi || null, referanslar: g.referanslar || null, deneme_html: g.html });
    return { tamam: true, id: r.id };
  }
  if (['cop', 'geri', 'kalici_sil'].includes(g.islem)) {
    for (const id of g.ids || [g.id]) {
      const p = posta(id); if (!p) continue;
      if (g.islem === 'cop') await S.guncelle('postalar', id, { klasor: 'INBOX.Trash', cop: simdi(), arsiv: false, guvenlik: { ...p.guvenlik, onceki_klasor: p.klasor } });
      else if (g.islem === 'geri') await S.guncelle('postalar', id, { klasor: p.guvenlik?.onceki_klasor || 'INBOX', cop: null });
      else if (p.cop) await S.sil('postalar', id);
    }
    return { tamam: (g.ids || [g.id]).length, hatalar: [] };
  }
  return {};
}
