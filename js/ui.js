import * as E from './engine.js';
import * as S from './store.js';
import * as R from './rapor.js';
import * as X from './excel.js';

const BANKALAR = {
  kamu: ['VakıfBank', 'Ziraat Bankası', 'Halkbank'],
  ozel: ['İş Bankası', 'Garanti BBVA', 'Yapı Kredi', 'Akbank', 'QNB', 'DenizBank', 'TEB', 'ING', 'HSBC', 'Şekerbank', 'Odeabank', 'Fibabanka', 'Alternatif Bank', 'Anadolubank', 'Enpara'],
  katilim: ['Kuveyt Türk', 'Türkiye Finans', 'Albaraka Türk', 'Vakıf Katılım', 'Ziraat Katılım', 'Emlak Katılım', 'TOM Bank', 'Hayat Finans', 'Dünya Katılım'],
};
const bugunTarih = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
let veri, rapor, bugun = bugunTarih(), sayfa = ['panel'];
let filtre = { bas: bugun.slice(0, 4) + '-01-01', bit: bugun, banka: '', segment: '', grup: 'ay' };

/* ---------- küçük yardımcılar (veri hiçbir yerde innerHTML ile basılmaz) ---------- */
function el(tag, ozellik = {}, ...cocuk) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(ozellik)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...cocuk.flat().filter(c => c !== null && c !== undefined && c !== false));
  return n;
}
const tl = x => (x === null || x === undefined ? '—' : Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const tr = s => (s ? s.split('-').reverse().join('.') : '—');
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
  return el('div', { class: 'tablo' }, el('table', {},
    el('thead', {}, el('tr', {}, basliklar.map((b, i) => el('th', { class: sayisal.includes(i) ? 's' : null }, b)))),
    el('tbody', {}, satirlar.map((s, j) => el('tr', tikla ? { class: 'tikla', tabIndex: 0, onclick: () => tikla(j), onkeydown: e => e.key === 'Enter' && tikla(j) } : {}, s.map(td)))),
    alt ? el('tfoot', {}, el('tr', {}, alt.map(td))) : null));
}

// alanlar: {ad, etiket, tip: metin|para|tarih|sayi|secim|onay|uzun, secenek, deger, zorunlu, oneri}
function form(alanlar, dugme, kaydet, ...ekDugme) {
  const gir = {};
  const kutular = alanlar.map(a => {
    let g;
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

async function yukle() {
  veri = await S.hepsiniOku();
  veri.tatiller = veri.ayarlar.find(a => a.anahtar === 'tatiller')?.deger || [];
  bugun = bugunTarih();
  rapor = R.hesapla(veri, bugun);
}
async function yenile() { await yukle(); ciz(); }
function git(...s) { sayfa = s; ciz(); window.scrollTo(0, 0); }
async function ayarYaz(anahtar, deger) {
  const a = veri.ayarlar.find(x => x.anahtar === anahtar);
  if (a) await S.guncelle('ayarlar', a.id, { deger }); else await S.ekle('ayarlar', { anahtar, deger });
}
async function silOnayli(tabloAdi, id, soru = 'Bu kayıt silinsin mi? Geri alınamaz.') {
  if (confirm(soru)) { await S.sil(tabloAdi, id); await yenile(); return true; }
  return false;
}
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
    oranEksik ? uyari('s_', 'Bazı eski tarihler için oran tanımlı değil; o günlerin faizi hesaplanamadı. Ayarlar > Oranlar bölümünden ekleyin.') : null,
    gecikmis.length ? uyari('k', el('b', {}, `Asgarisi ödenmemiş görünen ${gecikmis.length} ekstre:`), el('ul', {}, gecikmis.map(g => el('li', {}, `${hesapAdi(g.hesap)}: son ödeme ${tr(g.tarih)}, asgari ${tl(g.asgari)} ₺, ödenen ${tl(g.odenen)} ₺`)))) : null,
    el('div', { class: 'izgara' },
      olcu('Kart borcu (son ekstreler − ödemeler)', kartBorc), olcu('Ek hesap borcu (kesilen faiz dahil)', kmhBorc),
      olcu('Süren dönemde bugün dahil işleyen (tahmin)', acikIslemis + kartBugune, 'Faiz + KKDF + BSMV'),
      olcu('Bu ay kesilen faiz + vergi (gerçekleşen)', topla(rapor.gercekFaiz, bugun.slice(0, 7) + '-01')),
      olcu('Bu yıl (gerçekleşen)', topla(rapor.gercekFaiz, bugun.slice(0, 4) + '-01-01')),
      olcu('Tüm kayıtlar (gerçekleşen)', topla(rapor.gercekFaiz, '0000-00-00'))),
    el('h2', {}, 'Önümüzdeki 45 gün'),
    tablo(['Tarih', 'Kalan', 'Olay', 'Kart / hesap', 'Dönem borcu', 'Asgari', 'Ödenen', 'Durum'], satirlar.map(x => {
      const g = E.diffDays(bugun, x.tarih);
      let d = null;
      if (x.tur === 'son_odeme') d = !x.girildi ? rozet('Ekstre girilmedi', 's_') : x.odendi ? rozet('Ödendi', 'y') : x.asgariTamam ? rozet('Asgari ödendi', 's_') : rozet('Ödenecek', g <= 3 ? 'k' : '');
      return [tr(x.tarih), rozet(g === 0 ? 'Bugün' : `${g} gün`, g <= 3 ? 'k' : g <= 7 ? 's_' : ''), olayAd[x.tur], hesapAdi(x.hesap), x.borc === null || x.borc === undefined ? '—' : tl(x.borc), x.asgari === null || x.asgari === undefined ? '—' : tl(x.asgari), x.tur === 'son_odeme' ? tl(x.odenen) : '—', d];
    }), { sayisal: [4, 5, 6], bos: 'Hesap eklediğinizde tarihler burada listelenir.', tikla: j => { const x = satirlar[j]; x.hesap.tur === 'kart' ? git('donem', x.hesap.id, x.donem) : git('hesap', x.hesap.id); } }),
  ];
}

/* ---------- Kartlar, hesaplar ve şablonlar ---------- */
function hesaplar() {
  const l = [...veri.hesaplar].sort((a, b) => hesapAdi(a).localeCompare(hesapAdi(b), 'tr'));
  return [el('h1', {}, 'Kartlar ve ek hesaplar'), el('div', { class: 'satir' }, btn('+ Yeni kart / ek hesap', () => git('hesapForm'), 'ana')), el('p', {}),
    tablo(['Banka', 'Ad', 'Tür', 'Kullanım', 'Limit', 'Kesim günü', 'Durum'], l.map(h => [h.banka, h.ad + (h.son4 ? ' •' + h.son4 : ''), h.tur === 'kart' ? 'Kredi kartı' : 'Ek hesap', h.segment === 'ticari' ? 'Ticari' : 'Bireysel', tl(h.limit_tutari), h.tur === 'kart' ? h.kesim_gunu : '—', h.aktif === false ? 'Pasif' : 'Aktif']),
      { sayisal: [4], tikla: j => git('hesap', l[j].id), bos: 'Henüz kayıt yok.' })];
}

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
    { ad: 'limit_tutari', etiket: 'Limit (₺)', tip: 'para', deger: h.limit_tutari },
    { ad: 'kesim_gunu', etiket: 'Hesap kesim günü (kart)', tip: 'sayi', deger: h.kesim_gunu },
    { ad: 'son_odeme_farki', etiket: 'Kesimden son ödemeye gün (kart)', tip: 'sayi', deger: h.son_odeme_farki },
    { ad: 'baslangic_donem', etiket: 'Takip başlangıcı (YYYY-AA), geçmiş için geriye alın', zorunlu: true, deger: h.baslangic_donem },
    { ad: 'akdi', etiket: 'Banka aylık akdi oranı % (boş: yasal azami)', tip: 'para', deger: a.akdi },
    { ad: 'gecikme', etiket: 'Banka aylık gecikme oranı % (boş: azami)', tip: 'para', deger: a.gecikme },
    { ad: 'nakit_akdi', etiket: 'Kart nakit avans akdi % (boş: azami)', tip: 'para', deger: a.nakit_akdi },
    { ad: 'nakit_gecikme', etiket: 'Kart nakit avans gecikme % (boş: azami)', tip: 'para', deger: a.nakit_gecikme },
    { ad: 'kkdf', etiket: 'KKDF % (boş: bireysel 15, ticari 0)', tip: 'para', deger: a.kkdf },
    { ad: 'bsmv', etiket: 'BSMV % (boş: bireysel 15, ticari 5)', tip: 'para', deger: a.bsmv },
    { ad: 'asgariye_akdi', etiket: 'Kart: ödenmeyen asgariye kesim–son ödeme arası akdi uygulanır', tip: 'onay', deger: evet(a.asgariye_akdi) },
    { ad: 'odeme_gunu_faizli', etiket: 'Kart: geç ödemede ödeme günü de faizli', tip: 'onay', deger: a.odeme_gunu_faizli },
    { ad: 'kesim_kaydir', etiket: 'Kart: kesim tatile gelirse sonraki iş günü', tip: 'onay', deger: a.kesim_kaydir },
    { ad: 'son_odeme_kaydir', etiket: 'Kart: son ödeme tatile gelirse sonraki iş günü', tip: 'onay', deger: evet(a.son_odeme_kaydir) },
    { ad: 'valor_kullanim', etiket: 'Ek hesap: tatilde kullanımın valörü', tip: 'secim', secenek: [['onceki', 'Önceki iş günü (VakıfBank sözleşmesi)'], ['ayni', 'Aynı gün']], deger: a.valor_kullanim || 'onceki' },
    { ad: 'valor_odeme', etiket: 'Ek hesap: yatan paranın valörü', tip: 'secim', secenek: [['sonraki', 'Takip eden iş günü (VakıfBank sözleşmesi)'], ['tatilse_sonraki', 'İş günü aynı gün, tatilde sonraki iş günü'], ['ayni', 'Aynı gün']], deger: a.valor_odeme || 'sonraki' },
    { ad: 'tahakkuk_gunu', etiket: 'Ek hesap: faiz günü (boş: ayın son iş günü)', tip: 'sayi', deger: a.tahakkuk_gunu },
    { ad: 'ek_alanlar', etiket: 'Bu karta özel ekstre alanları (virgülle)', deger: ozelAlan, ipucu: 'Puan, Kalan taksit borcu' },
    { ad: 'aktif', etiket: 'Aktif (hatırlatmalar gelsin)', tip: 'onay', deger: h.aktif !== false },
  ], 'Kaydet', async o => {
    if (o.son4 && !/^\d{4}$/.test(o.son4)) throw new Error('Yalnızca kartın son 4 hanesini yazın.');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(o.baslangic_donem)) throw new Error('Takip başlangıcı YYYY-AA biçiminde olmalı.');
    if (o.tur === 'kart' && !(o.kesim_gunu >= 1 && o.kesim_gunu <= 31)) throw new Error('Kredi kartı için kesim günü (1-31) gerekli.');
    const anahtarlar = ['akdi', 'gecikme', 'nakit_akdi', 'nakit_gecikme', 'kkdf', 'bsmv', 'asgariye_akdi', 'odeme_gunu_faizli', 'kesim_kaydir', 'son_odeme_kaydir', 'valor_kullanim', 'valor_odeme', 'tahakkuk_gunu'];
    const ayarlar = Object.fromEntries(anahtarlar.map(k => [k, o[k]]));
    ayarlar.ek_alanlar = (o.ek_alanlar || '').split(',').map(s => s.trim()).filter(Boolean);
    for (const k of anahtarlar) delete o[k];
    delete o.ek_alanlar;
    const kayit = { ...o, ayarlar, son_odeme_farki: o.son_odeme_farki || 10, kesim_gunu: o.tur === 'kart' ? o.kesim_gunu : null };
    if (id) { await S.guncelle('hesaplar', id, kayit); await yukle(); git('hesap', id); }
    else { const [y] = await S.ekle('hesaplar', kayit); await yukle(); git('hesap', y.id); }
  });
  f.gir.banka.addEventListener('input', () => {
    const t = Object.keys(BANKALAR).find(k => BANKALAR[k].includes(f.gir.banka.value));
    if (t) f.gir.banka_turu.value = t;
  });
  return [el('h1', {}, id ? 'Şablonu düzenle' : kopya ? 'Şablondan yeni kart' : 'Yeni kart / ek hesap'),
    uyari('s_', 'Bu form kartın şablonudur. Oranları ve kuralları bankanızın sözleşmesine ve ekstresine göre ayarlayın; dönemler bu şablondan otomatik oluşur.'), kutu(f)];
}

function hesapDetay(id) {
  const h = veri.hesaplar.find(x => x.id === id);
  if (!h) return hesaplar();
  const bas = [el('h1', {}, hesapAdi(h)), el('div', { class: 'satir' },
    btn('Şablonu düzenle', () => git('hesapForm', id)), btn('Bu şablonla yeni kart', () => git('hesapForm', null, id)),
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
  const od = veri.odemeler.filter(ic).sort((a, b) => a.tarih.localeCompare(b.tarih));
  return [tablo(['Tarih', 'Tutar', 'Nereden ödendi', 'Açıklama', ''], od.map(o => [tr(o.tarih), tl(o.tutar), o.kaynak, o.aciklama, silBtn('odemeler', o.id)]), { sayisal: [1], bos: 'Bu döneme ait ödeme yok.' })];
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
    const ek = { akdi: o.ozel_akdi, gecikme: o.ozel_gecikme, alanlar: Object.fromEntries(ekAlan.map((a, i) => [a, o['x' + i]])) };
    ekAlan.forEach((_, i) => delete o['x' + i]); delete o.ozel_akdi; delete o.ozel_gecikme;
    o.asgari_tutar ??= E.asgariOneri(h, o.donem_borcu, o.kesim_tarihi);
    o.nakit_tutar ??= 0; o.faizsiz_tutar ??= 0;
    const y = { ...o, ek, hesap_id: hid, donem: ym };
    if (kayit) await S.guncelle('ekstreler', kayit.id, y); else await S.ekle('ekstreler', y);
    await yenile();
  }, kayit ? btn('Ekstreyi sil', () => silOnayli('ekstreler', kayit.id), 'tehlike') : null);

  const parca = [el('h1', {}, `${hesapAdi(h)} · ${ym}`),
    el('div', { class: 'satir' }, btn('← Tüm dönemler', () => git('hesap', hid)), btn('Önceki ay', () => git('donem', hid, E.ayEkle(ym, -1))), btn('Sonraki ay', () => git('donem', hid, E.ayEkle(ym, 1)))),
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

  parca.push(...harcamaBolumu(h, E.donemBilgisi(h, E.ayEkle(ym, -1), veri.ekstreler, veri.tatiller).kesim_tarihi, d.kesim_tarihi));
  return parca;
}

function harcamaBolumu(h, bas, bit) {
  const l = veri.islemler.filter(x => x.hesap_id === h.id && x.tarih > bas && x.tarih <= bit).sort((a, b) => a.tarih.localeCompare(b.tarih));
  const adlar = [...new Set(veri.islemler.map(x => x.alici))].slice(0, 500);
  return [el('h2', {}, `Ekstredeki harcamalar: kime / nereye (${tr(bas)} sonrası, ${tr(bit)} dahil)`),
    tablo(['Tarih', 'Kime / nereye', 'Tutar', 'Kategori', 'Açıklama', ''], l.map(o => [tr(o.tarih), o.alici, tl(o.tutar), o.kategori, o.aciklama, silBtn('islemler', o.id)]),
      { sayisal: [2], bos: 'Bu ekstre için harcama satırı yok.', alt: ['Toplam', '', tl(l.reduce((a, x) => a + E.num(x.tutar), 0)), '', '', ''] }),
    kutu(form([
      { ad: 'tarih', etiket: 'İşlem tarihi', tip: 'tarih', zorunlu: true, deger: bit < bugun ? bit : bugun },
      { ad: 'alici', etiket: 'Kime / nereye', zorunlu: true, oneri: adlar },
      { ad: 'tutar', etiket: 'Tutar (iade ise eksi)', tip: 'para', zorunlu: true },
      { ad: 'kategori', etiket: 'Kategori', oneri: ['Alışveriş', 'Taksit', 'Nakit avans', 'Fatura', 'Vergi / SGK', 'Akaryakıt', 'Aidat / ücret'] },
      { ad: 'aciklama', etiket: 'Açıklama' },
    ], 'Harcama ekle', async o => { await S.ekle('islemler', { ...o, hesap_id: h.id }); await yenile(); }),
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
    ], 'Ekle', async o => {
      if (o.tutar < 0) throw new Error('Tutar eksi olamaz.');
      await S.ekle('kmh_hareketleri', { ...o, hesap_id: h.id }); await yenile();
    }), el('p', { class: 'soluk' }, 'İlk kayıtta o günkü açık borcu "Kullanım" olarak girin. Bankanın kestiği faizi yalnızca "faiz" satırı olarak girin; ayrıca kullanım yazmayın. Bu tutara faiz yürümez; sonra yatan para önce bunu kapatır.')),
    el('h2', {}, 'Aylık faiz (sistem tahmini ve bankanın kestiği)'),
    tablo(['Dönem', 'İlk gün', 'Faiz günü', 'Borçlu gün', 'Ortalama borç', T.faiz, 'KKDF', 'BSMV', 'Tahmin toplam', 'Banka kesintisi', 'Durum'],
      donem.map(d => [d.donem, tr(d.ilk), tr(d.tahakkuk), d.borcGun, tl(d.ortalama), tl(d.faiz), tl(d.kkdf), tl(d.bsmv), tl(d.toplam), gercekAy(d.donem) ? tl(gercekAy(d.donem)) : '—', d.kapali ? 'Kapandı' : 'Sürüyor']),
      { sayisal: [3, 4, 5, 6, 7, 8, 9] }),
    el('h2', {}, 'Hareketler'),
    tablo(['Tarih', 'Hareket', 'Tutar', 'KKDF', 'BSMV', 'Kime / kimden', 'Açıklama', ''],
      hareket.map(x => [tr(x.tarih), tipAd[x.tip], tl(x.tutar), x.tip === 'faiz' ? tl(E.num(x.kkdf)) : '', x.tip === 'faiz' ? tl(E.num(x.bsmv)) : '', x.alici, x.aciklama, silBtn('kmh_hareketleri', x.id)]), { sayisal: [2, 3, 4] }),
  ];
}

/* ---------- Raporlar ---------- */
function raporlar() {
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
  const ay = bugun.slice(0, 7), oncekiAy = E.ayEkle(ay, -1), yil = +bugun.slice(0, 4);
  const odm = R.grupla(s.odemeler, x => x.kime), alici = R.aliciOzeti(s.harcamalar);
  return [el('h1', {}, 'Raporlar'), kutu(f, el('div', { class: 'satir' },
    hazir('Bu ay', ay + '-01', bugun), hazir('Geçen ay', oncekiAy + '-01', E.ayGunu(oncekiAy, 31)), hazir('Son 3 ay', E.ayEkle(ay, -2) + '-01', bugun),
    hazir('Son 12 ay', E.ayEkle(ay, -11) + '-01', bugun), hazir('Bu yıl', yil + '-01-01', bugun), hazir('Geçen yıl', (yil - 1) + '-01-01', (yil - 1) + '-12-31'), hazir('Tümü', '', bugun))),
    tablo([R.GRUPLAR[filtre.grup][0], 'Yapılan ödeme', 'Gerçekleşen faiz', 'KKDF', 'BSMV', 'Faiz+vergi', 'Ücret', 'Sistem tahmini'], satir.map(x => [x.grup, ...anahtar.map(k => tl(x[k]))]),
      { sayisal: [1, 2, 3, 4, 5, 6, 7], alt: ['TOPLAM', ...anahtar.map(k => tl(satir.reduce((a, x) => a + x[k], 0)))] }),
    el('p', { class: 'soluk' }, '"Gerçekleşen" bankanın kestiği ve sizin girdiğiniz tutardır. "Sistem tahmini" ayrı bir hesaptır; ikisini toplamayın.'),
    el('h2', {}, 'Hangi bankaya ne ödedim?'), tablo(['Banka', 'Ödeme sayısı', 'Toplam'], odm.map(x => [x.grup, x.adet, tl(x.tutar)]), { sayisal: [1, 2] }),
    el('h2', {}, 'Karttan / ek hesaptan kime ödendi?'), tablo(['Kime / nereye', 'İşlem sayısı', 'Toplam'], alici.slice(0, 200).map(x => [x.grup, x.adet, tl(x.tutar)]), { sayisal: [1, 2] }),
    alici.length > 200 ? el('p', { class: 'soluk' }, 'İlk 200 gösteriliyor; tamamı Excel çıktısında.') : null];
}

/* ---------- Ayarlar ---------- */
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
    el('h2', {}, 'Yedek'), kutu(el('p', {}, 'Düzenli yedek alın; ücretsiz Supabase planında panelden indirilebilir yedek yoktur.'), el('div', { class: 'satir' },
      btn('Yedek indir (.json)', () => { const { tatiller, ...y } = veri; return X.indir(`ekstre-yedek-${bugun}.json`, JSON.stringify(y), 'application/json'); }),
      el('label', {}, 'Yedekten geri yükle', dosya('.json', async d => { const y = JSON.parse(await d.text()); if (!Array.isArray(y.hesaplar)) throw new Error('Bu bir yedek dosyası değil.'); const n = await S.geriYukle(y); await yenile(); alert(`${n} eksik kayıt geri yüklendi.`); })))),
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

/* ---------- Çatı ---------- */
const SAYFA = { panel, hesaplar, hesapForm, hesap: hesapDetay, donem: donemSayfasi, raporlar, ayarlar };
const MENU = [['panel', 'Panel'], ['hesaplar', 'Kartlar ve hesaplar'], ['raporlar', 'Raporlar ve Excel'], ['ayarlar', 'Ayarlar']];
function ciz() {
  const aktif = ['hesap', 'donem', 'hesapForm'].includes(sayfa[0]) ? 'hesaplar' : sayfa[0];
  document.getElementById('kok').replaceChildren(
    el('header', {}, el('b', {}, 'Ekstre Takip'), el('nav', {}, MENU.map(([k, ad]) => btn(ad, () => git(k), k === aktif ? 'secili' : null))), S.DENEME ? null : btn('Çıkış', cik)),
    el('main', {}, S.DENEME ? uyari('s_', 'DENEME MODU: Supabase bağlı değil. Şifre koruması yoktur; veriler yalnızca bu tarayıcıda durur ve bildirim gönderilmez.') : null,
      ...SAYFA[sayfa[0]](...sayfa.slice(1)).flat().filter(Boolean)));
}
async function cik() { await S.cikis(); location.reload(); }

function girisEkrani() {
  document.getElementById('kok').replaceChildren(el('div', { class: 'kutu giris' }, el('h1', {}, 'Ekstre Takip'),
    form([{ ad: 'e', etiket: 'E-posta', zorunlu: true }, { ad: 's', etiket: 'Şifre', tip: 'sifre', zorunlu: true }], 'Giriş yap', async o => { await S.giris(o.e, o.s); await basla(); })));
}
// 30 dakika işlem yapılmazsa oturum kapanır
let sonHareket = Date.now();
['click', 'keydown', 'touchstart'].forEach(t => addEventListener(t, () => (sonHareket = Date.now()), { passive: true }));
if (!S.DENEME) setInterval(async () => { if (Date.now() - sonHareket > 30 * 60000 && await S.oturum()) cik(); }, 60000);

async function basla() {
  if (!(await S.oturum())) return girisEkrani();
  await yukle(); ciz();
}
basla().catch(e => (document.getElementById('kok').textContent = 'Başlatılamadı: ' + e.message));
