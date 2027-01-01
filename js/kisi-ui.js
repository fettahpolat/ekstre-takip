/* Personel sayfası: Kişiler (kişi kartı), Puantaj (aylık çizelge), Ay sonu, Bordro. Hesaplar js/kisi.js, js/personel.js, js/puantaj.js.
   Kimlik, telefon ve IBAN yalnız 038'deki gizli tablolardadır; ekranda kapalı gelir, "Göster" deyince açılır ve sayfa değişince yine kapanır.
   ui.js bağlamı: yonetimCtx + { isciFormu, tum, paylar: { aySonu, bordro } } */
import { el, tl, tr } from './dom.js';
import * as K from './kisi.js';
import * as I from './iban.js';
import { izgara } from './izgara.js';
import { BRANSLAR, yevmiyeKaynak } from './santiye-hesap.js';

const SEKMELER = [['kisiler', 'Kişiler'], ['puantaj', 'Puantaj'], ['aySonu', 'Ay sonu ve ödeme'], ['bordro', 'Bordro (asgari ve SGK)']];
const D = { sekme: 'kisiler', id: '', ara: '', grup: '', santiyeId: '', ay: '', acik: false, duzen: '', tumu: false, secim: null };
const say = n => String(n ?? 0).replace('.', ','), soluk = (...m) => el('p', { class: 'soluk' }, ...m), kurus = v => Math.round(Number(v || 0) * 100);
const GOC = ctx => ctx.uyari('k', el('b', {}, 'Veritabanı güncellemesi yapılmamış. '), "Kimlik, iletişim, IBAN ve giriş çıkış bilgileri için Supabase SQL Editor'de supabase/migrations/038_kisi_karti.sql bir kez çalıştırılmalı.");
export function kisiAc(id) { Object.assign(D, { sekme: 'kisiler', id, acik: false, duzen: '' }); }

export function sekmeAc(sekme) { Object.assign(D, { sekme, id: '', acik: false, duzen: '' }); }

export function sayfa(ctx) {
  const { veri } = ctx, bas = el('h1', {}, 'Personel');
  if (veri.v9Yok || veri.v11Yok || veri.v27Yok) return [bas, ctx.uyari('k', 'Bu sayfa için supabase/migrations klasöründeki 009, 011 ve 027 çalıştırılmış olmalı.')];
  D.ay ||= ctx.donemGunu.slice(0, 7); if (ctx.kilit) D.santiyeId = ctx.kilit;
  if (D.santiyeId && !veri.santiyeler.some(s => s.id === D.santiyeId)) D.santiyeId = '';
  const ust = el('div', { class: 'sekmeler yazdirma-yok', role: 'group', 'aria-label': 'Bölümler' }, SEKMELER.map(([k, ad]) => el('button', { type: 'button', class: D.sekme === k ? 'secili' : '', 'aria-pressed': String(D.sekme === k), onclick: () => { D.sekme = k; D.id = ''; D.acik = false; D.duzen = ''; ctx.ciz(); } }, ad)));
  const ic = D.sekme === 'puantaj' ? puantaj(ctx) : D.sekme === 'kisiler' ? (D.id && veri.isciler.some(i => i.id === D.id) ? kart(ctx, D.id) : liste(ctx)) : ctx.paylar[D.sekme]().flat(Infinity).filter(x => x && x.tagName !== 'H1');
  return [bas, ust, ...ic].flat(Infinity).filter(Boolean);
}
const sec = (deger, secenek, f, ad) => el('select', { 'aria-label': ad, onchange: e => f(e.target.value) }, secenek.map(([v, y]) => el('option', { value: v, selected: v === deger }, y)));
const ayGir = ctx => el('input', { type: 'month', 'aria-label': 'Ay', value: D.ay, onchange: e => { if (e.target.value) { D.ay = e.target.value; ctx.ciz(); } } });
const santiyeSec = (ctx, bos) => (ctx.kilit ? null : sec(D.santiyeId, [['', bos], ...ctx.veri.santiyeler.map(s => [s.id, s.ad])], v => { D.santiyeId = v; ctx.ciz(); }, 'Şantiye'));

/* ---------- Kişiler ---------- */
let saat;
function liste(ctx) {
  const { veri } = ctx, hepsi = K.kisiListesi(veri, { ay: D.ay, bugun: ctx.bugun, santiyeId: D.santiyeId }), ara = D.ara.trim().toLocaleLowerCase('tr');
  const GRUP = { '': ['Hepsi', () => true], biz: ['Bizim personel', r => r.bizden], ekip: ['Taşeron işçisi', r => !r.bizden], sgksiz: ["SGK'lı olmayan", r => r.calisiyor && r.isci.sgkli !== true], eksik: ['Kartı eksik', r => r.calisiyor && r.eksik.length], ayrilan: ['Ayrılan', r => !r.calisiyor] };
  const l = hepsi.filter(r => GRUP[D.grup][1](r) && (!ara || `${r.isci.ad} ${r.isci.kategori || ''} ${r.cari?.ad || ''}`.toLocaleLowerCase('tr').includes(ara))), yok = K.kartsizlar(veri);
  const kutu = el('input', { type: 'search', id: 'kk-ara', placeholder: 'Ad, meslek veya taşeron ara', 'aria-label': 'Kişilerde ara', value: D.ara, oninput: e => { D.ara = e.target.value; clearTimeout(saat); saat = setTimeout(() => { ctx.ciz(); const k = document.getElementById('kk-ara'); if (k) { k.focus(); k.setSelectionRange?.(k.value.length, k.value.length); } }, 250); } });
  return [
    veri.v38Yok ? GOC(ctx) : null,
    yok.length ? kartAc(ctx, yok) : null,
    el('div', { class: 'satir filtre' }, kutu, santiyeSec(ctx, 'Bütün şantiyeler'), ayGir(ctx), ctx.btn('Yeni kişi', () => { D.duzen = D.duzen === 'yeni' ? '' : 'yeni'; ctx.ciz(); }, 'ana')),
    D.duzen === 'yeni' ? ctx.kutu(el('h2', {}, 'Yeni kişi'), ctx.isciFormu(null, i => { D.duzen = ''; if (i) D.id = i.id; })) : null,
    el('div', { class: 'satir om-cipler' }, Object.entries(GRUP).map(([k, [ad, f]]) => el('button', { type: 'button', class: 'kucuk' + (D.grup === k ? ' secili' : ''), 'aria-pressed': String(D.grup === k), onclick: () => { D.grup = k; ctx.ciz(); } }, `${ad} ${hepsi.filter(f).length}`))),
    ctx.tablo(['Ad soyad', 'Meslek', 'Bağlı olduğu', 'SGK', `${ctx.ayYazi(D.ay)} puantaj`, 'SGK gün', 'İşe giriş', 'Kartta eksik'], l.map(r => () => [el('b', {}, r.isci.ad), r.isci.kategori || '—', r.bizden ? 'Germba' : r.cari?.ad || '—', sgkRozet(ctx, r.isci), r.gun ? say(r.gun) : '—', r.sgkGun ?? '—',
      r.donem ? `${tr(r.donem.giris)}${r.donem.cikis ? ` → ${tr(r.donem.cikis)}` : ''}` : '—', r.calisiyor ? (veri.v38Yok ? '' : r.eksik.join(', ') || ctx.rozet('Tam', 'y')) : ctx.rozet('Ayrıldı')]),
      { sayisal: [4, 5], tikla: i => { D.id = l[i].isci.id; D.acik = false; D.duzen = ''; ctx.ciz(); window.scrollTo(0, 0); }, bos: hepsi.length ? 'Bu süzgece uyan kişi yok.' : 'Henüz kişi kartı yok. "Yeni kişi" ile ekleyin.' }),
    soluk('Satıra dokununca kişinin kartı açılır: kimlik, telefon, IBAN, SGK, giriş çıkış ve ay ay puantajı.')];
}
const sgkRozet = (ctx, i) => (i.sgkli === true ? ctx.rozet("SGK'lı", 'y') : i.sgkli === false ? ctx.rozet("SGK'sız", 'k') : ctx.rozet('Yazılmamış', 's_'));
/* Bordroda ya da personel carisinde adı geçen kişilere tek seferde kart açar; aynı kişi ikinci kez açılmaz */
function kartAc(ctx, yok) {
  D.secim ||= new Set(); const disi = D.secim, l = yok.filter(g => !disi.has(g.ad));
  return el('details', { class: 'kutu' }, el('summary', {}, el('b', {}, `${yok.length} kişinin adı kayıtlarda var, kartı yok`)),
    soluk('Bordroda ve personel carilerinde geçen adlar. Kart açılınca bordrosu, varsa giriş çıkış tarihi ve carisi karta bağlanır. Kart açmak para kaydı oluşturmaz.'),
    ctx.tablo(['Aç', 'Ad soyad', 'Meslek', 'Bağlı olduğu cari', 'Bordro ayı', 'Son ay'], yok.map(g => [el('input', { type: 'checkbox', checked: !disi.has(g.ad), 'aria-label': `${g.ad} için kart aç`, onchange: e => { e.target.checked ? disi.delete(g.ad) : disi.add(g.ad); ctx.ciz(); } }), g.ad, g.brans || '—', g.bizden ? 'Kendi carisi (personel)' : `${g.cariAd || '—'}${g.cokCari ? ' (birden çok taşeronda geçiyor, sonuncusu)' : ''}`, String(g.ay || '—'), g.sonAy ? ctx.ayYazi(g.sonAy) : '—']), { sayisal: [4] }),
    el('div', { class: 'satir' }, ctx.btn(`${l.length} kişiye kart aç`, async () => {
      if (!l.length || !confirm(`${l.length} kişi için kart açılsın mı?`)) return;
      for (const g of l) {
        const [i] = await ctx.S.ekle('isciler', K.kartSatiri(g)); if (ctx.veri.v38Yok) continue;
        if (g.bordroIdler.length) await ctx.S.topluGuncelle('bordro', g.bordroIdler, { isci_id: i.id });
        if (g.donemler.length) await ctx.S.ekle('is_donemleri', g.donemler.map(d => ({ isci_id: i.id, santiye_id: g.santiye_id, giris: d.giris, cikis: d.cikis })));
      }
      D.secim = null; await ctx.yenile();
    }, 'ana')));
}

/* ---------- Kişi kartı ---------- */
function kart(ctx, id) {
  const { veri } = ctx, i = veri.isciler.find(x => x.id === id), c = veri.cariler.find(x => x.id === i.cari_id), a = K.kisiAylari(i, ctx.tum, { bugun: ctx.bugun }), calisiyor = K.calisiyor(i, veri.is_donemleri || [], ctx.bugun);
  const top = f => tl(a.aylar.reduce((t, x) => t + kurus(x[f]), 0) / 100);
  return [
    el('div', { class: 'satir yazdirma-yok' }, ctx.btn('‹ Bütün kişiler', () => { D.id = ''; D.acik = false; ctx.ciz(); }, 'kucuk'), c ? ctx.btn(a.bizden ? 'Cari hesabını aç' : `${c.ad} carisini aç`, () => ctx.cariAc(c.id), 'kucuk ana') : null, ctx.btn('Yazdır / PDF', () => window.print(), 'kucuk')),
    el('h2', { class: 'kk-ad' }, i.ad, ' ', calisiyor ? ctx.rozet('Çalışıyor', 'y') : ctx.rozet('Ayrıldı'), ' ', sgkRozet(ctx, i)),
    soluk([i.kategori, a.bizden ? 'Germba personeli' : `${c?.ad || 'Taşeronu yazılmamış'} ekibi`, i.aylik_ucret ? `aylık ${tl(i.aylik_ucret)} TL` : i.gunluk_ucret != null ? `günlük ${tl(i.gunluk_ucret)} TL` : 'ücret yazılmamış'].filter(Boolean).join(' · ')),
    veri.v38Yok ? GOC(ctx) : el('div', { class: 'kk-iki' }, bilgiKutusu(ctx, { isci: i }), ibanKutusu(ctx, { isci: i }), donemKutusu(ctx, i)),
    el('details', { class: 'kutu yazdirma-yok', open: D.duzen === 'is' }, el('summary', {}, el('b', {}, 'İş ve ücret bilgisi')), ctx.isciFormu(i, () => { D.duzen = ''; })),
    el('h2', {}, 'Ay ay puantaj, SGK ve ödeme'),
    ctx.tablo(a.bizden ? ['Ay', 'Puantaj gün', 'SGK gün', 'Hakediş', 'Asgari (resmi)', 'Resmi ödenen', 'Gayri resmi ödenen', 'Yazılmamış', ''] : ['Ay', 'Puantaj gün', 'SGK gün', 'Asgari (resmi)', 'Adına ödenen', ''],
      a.aylar.map(x => { const d = x.gun && x.sgkGun && Math.abs(x.gun - x.sgkGun) > 4 ? ctx.rozet('gün farkı', 's_') : x.bordro && !x.gun ? ctx.rozet('puantaj yok', 's_') : x.gun && !x.bordro ? ctx.rozet('bordro yok', 's_') : ''; const asg = el('span', {}, tl(x.asgari), x.asgariBekleyen ? el('span', { class: 'soluk' }, ' ödenecek') : null);
        return a.bizden ? [ctx.ayYazi(x.ay), say(x.gun), String(x.sgkGun || '—'), el('span', {}, tl(x.hakedis), x.hakedis && !x.islendi ? el('span', { class: 'soluk' }, ' cariye işlenmedi') : null), asg, tl(x.resmi), tl(x.gayri), tl(x.belirsiz), d] : [ctx.ayYazi(x.ay), say(x.gun), String(x.sgkGun || '—'), asg, tl((kurus(x.resmi) + kurus(x.gayri) + kurus(x.belirsiz)) / 100), d]; }),
      { sayisal: a.bizden ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4], bos: 'Bu kişinin puantajı, bordrosu veya ödemesi yok.', alt: a.aylar.length ? (a.bizden ? ['Toplam', '', '', top('hakedis'), top('asgari'), top('resmi'), top('gayri'), top('belirsiz'), ''] : ['Toplam', '', '', top('asgari'), '', '']) : undefined }),
    a.bizden ? null : soluk('Taşeron işçisinin ücretini taşeron öder; burada yalnız asgarisi, SGK günü ve puantajı izlenir. Ona yapılan ödeme taşeronun carisinden düşer.')];
}

const ALANLAR = [
  { ad: 'telefon', etiket: 'Telefon' }, { ad: 'telefon2', etiket: 'İkinci telefon' }, { ad: 'eposta', etiket: 'E-posta' }, { ad: 'adres', etiket: 'Adres' },
  { ad: 'tc_no', etiket: 'TC kimlik no', kisi: true }, { ad: 'dogum_tarihi', etiket: 'Doğum tarihi', tip: 'tarih', kisi: true }, { ad: 'dogum_yeri', etiket: 'Doğum yeri', kisi: true }, { ad: 'baba_adi', etiket: 'Baba adı', kisi: true }, { ad: 'uyruk', etiket: 'Uyruk', kisi: true }, { ad: 'kimlik_seri', etiket: 'Kimlik seri no', kisi: true },
  { ad: 'sgk_sicil', etiket: 'SGK sicil no', isci: true }, { ad: 'meslek_kodu', etiket: 'SGK meslek kodu', isci: true, ipucu: 'Örn. 7112.02' }, { ad: 'acil_kisi', etiket: 'Acil durumda aranacak', kisi: true }, { ad: 'acil_telefon', etiket: 'Acil telefon', kisi: true }, { ad: 'notlar', etiket: 'Not' }];
const gosterim = (a, v) => (!v ? '—' : a.tip === 'tarih' ? (D.acik ? tr(v) : '••.••.••••') : D.acik || a.ad === 'notlar' || a.ad === 'meslek_kodu' || a.ad === 'uyruk' ? (/telefon/.test(a.ad) ? I.telefonYaz(v) : v) : I.gizli(v, /tc|sicil|telefon|seri/.test(a.ad) ? 2 : 0));
const gozBtn = ctx => ctx.btn(D.acik ? 'Gizle' : 'Göster', () => { D.acik = !D.acik; ctx.ciz(); }, 'kucuk');
/* hedef: { isci } ya da { cari }. Kişisel bilgi; kaydı yalnız burada, 038 tablolarındadır */
function bilgiKutusu(ctx, hedef) {
  const bag = hedef.isci ? { isci_id: hedef.isci.id } : { cari_id: hedef.cari.id }, [k, v] = Object.entries(bag)[0], b = ctx.veri.kisi_bilgileri.find(x => x[k] === v), firma = hedef.cari && ['tedarikci', 'kurum'].includes(hedef.cari.tur);
  const alan = ALANLAR.filter(a => !(firma && a.kisi) && !(a.isci && !hedef.isci)), duzen = D.duzen === 'bilgi:' + v;
  if (duzen) return ctx.kutu(el('h3', {}, 'Kimlik ve iletişim'), ctx.form(alan.map(a => ({ ...a, deger: b?.[a.ad] ?? '' })), 'Kaydet', async o => {
    const y = Object.fromEntries(alan.map(a => [a.ad, o[a.ad] || null]));
    if (y.tc_no) { y.tc_no = y.tc_no.replace(/\D/g, ''); if (!I.tcGecerli(y.tc_no)) throw new Error('TC kimlik no 11 hane olmalı ve denetim hanesi tutmalı. Kimliğe bakıp yeniden yazın.'); const e = y.tc_no && ctx.veri.kisi_bilgileri.find(x => x.tc_no === y.tc_no && x.id !== b?.id); if (e) throw new Error(`Bu TC kimlik no ${ctx.veri.isciler.find(i => i.id === e.isci_id)?.ad || 'başka bir kişi'} kartında kayıtlı.`); }
    if (y.dogum_tarihi && y.dogum_tarihi >= ctx.bugun) throw new Error('Doğum tarihi bugünden önce olmalı.');
    for (const a of ['telefon', 'telefon2', 'acil_telefon']) if (y[a]) y[a] = I.telefonYaz(y[a]).slice(0, 40);
    if (b) await ctx.S.guncelle('kisi_bilgileri', b.id, y); else await ctx.S.ekle('kisi_bilgileri', { ...bag, ...y }); D.duzen = ''; await ctx.yenile();
  }, ctx.btn('Vazgeç', () => { D.duzen = ''; ctx.ciz(); })));
  const dolu = alan.filter(a => b?.[a.ad]), eksik = alan.filter(a => !b?.[a.ad]);
  return ctx.kutu(el('div', { class: 'satir kk-bas' }, el('h3', {}, 'Kimlik ve iletişim'), el('span', { class: 'satir yazdirma-yok' }, dolu.length ? gozBtn(ctx) : null, ctx.btn(b ? 'Düzenle' : 'Bilgi gir', () => { D.duzen = 'bilgi:' + v; ctx.ciz(); }, 'kucuk'))),
    dolu.length ? el('dl', { class: 'kk-liste' }, dolu.map(a => [el('dt', {}, a.etiket), el('dd', {}, gosterim(a, b[a.ad]))])) : soluk('Henüz bilgi girilmemiş.'), dolu.length && eksik.length ? soluk(`Boş: ${eksik.map(a => a.etiket.toLocaleLowerCase('tr')).join(', ')}`) : null);
}
const IBAN_TURU = { '': 'Her seferinde sor', resmi: 'Resmi', gayri_resmi: 'Gayri resmi' };
export function ibanKutusu(ctx, hedef) {
  const bag = hedef.isci ? { isci_id: hedef.isci.id } : { cari_id: hedef.cari.id }, [k, v] = Object.entries(bag)[0], l = ctx.veri.ibanlar.filter(x => x[k] === v), duzen = D.duzen === 'iban:' + v;
  const ekleForm = duzen ? ctx.form([{ ad: 'iban', etiket: 'IBAN', zorunlu: true, ipucu: 'TR ile başlayan 26 hane' }, { ad: 'sahip_ad', etiket: 'Hesap başkasının adınaysa kimin', ipucu: 'Örn. eşi, kardeşi' }, { ad: 'fatura_turu', etiket: 'Bu hesaba giden para', tip: 'secim', secenek: Object.entries(IBAN_TURU), deger: '' }, { ad: 'aciklama', etiket: 'Not' }], 'IBAN ekle', async o => {
    await ibanEkle(ctx, { ...bag, iban: o.iban, sahip_ad: o.sahip_ad, fatura_turu: o.fatura_turu, aciklama: o.aciklama }); D.duzen = ''; await ctx.yenile();
  }, ctx.btn('Vazgeç', () => { D.duzen = ''; ctx.ciz(); })) : null;
  return ctx.kutu(el('div', { class: 'satir kk-bas' }, el('h3', {}, `Banka hesapları (${l.length})`), el('span', { class: 'satir yazdirma-yok' }, l.length ? gozBtn(ctx) : null, duzen ? null : ctx.btn('IBAN ekle', () => { D.duzen = 'iban:' + v; ctx.ciz(); }, 'kucuk'))), ekleForm,
    l.length ? ctx.tablo(['IBAN', 'Banka', 'Giden para', ''], l.map(x => [el('span', { class: 'kk-iban' }, D.acik ? I.ibanYaz(x.iban) : I.ibanGizli(x.iban), x.sahip_ad ? el('div', { class: 'soluk' }, `${x.sahip_ad} adına`) : null, x.aciklama ? el('div', { class: 'soluk' }, x.aciklama) : null), I.ibanBankasi(x.iban) || '—',
      sec(x.fatura_turu || '', Object.entries(IBAN_TURU), async t => { try { await ctx.S.guncelle('ibanlar', x.id, { fatura_turu: t || null }); await ctx.yenile(); } catch (e) { alert('Hata: ' + e.message); } }, 'Bu hesaba giden para'),
      el('span', { class: 'satir yazdirma-yok' }, D.acik ? ctx.btn('Kopyala', () => navigator.clipboard.writeText(x.iban), 'kucuk') : null, ctx.btn('Sil', async () => { if (!confirm(`${I.ibanGizli(x.iban)} bu karttan silinsin mi? Silinenler sayfasından geri gelmez, yeniden yazmanız gerekir.`)) return; await ctx.S.sil('ibanlar', x.id); await ctx.yenile(); }, 'kucuk tehlike'))])) : duzen ? null : soluk('IBAN kaydedilince, bu hesaba giden dekont kişiyi kendiliğinden bulur.'));
}
/* IBAN'ı denetleyip yazar. Başka kişide kayıtlıysa adını söyler. */
export async function ibanEkle(ctx, x) {
  const iban = I.ibanDuz(x.iban), V = ctx.veri; if (!I.ibanGecerli(iban)) throw new Error('IBAN geçerli değil: TR ile başlayan 26 hane olmalı ve denetim hanesi tutmalı.');
  const e = V.ibanlar.find(y => y.iban === iban); if (e) throw new Error(`Bu IBAN ${e.odeyen || V.isciler.find(i => i.id === e.isci_id)?.ad || V.cariler.find(c => c.id === e.cari_id)?.ad || 'başka bir kişi'} için kayıtlı.`);
  const [y] = await ctx.S.ekle('ibanlar', { cari_id: x.cari_id || null, isci_id: x.isci_id || null, odeyen: x.odeyen || null, iban, sahip_ad: x.sahip_ad || null, fatura_turu: x.fatura_turu || null, aciklama: x.aciklama || null }); V.ibanlar.push(y); return y;
}
function donemKutusu(ctx, i) {
  const { veri, S } = ctx, l = veri.is_donemleri.filter(d => d.isci_id === i.id).sort((a, b) => b.giris.localeCompare(a.giris)), ac = D.duzen.startsWith('donem:') ? D.duzen.slice(6) : null, d = l.find(x => x.id === ac);
  const form = ac ? ctx.form([{ ad: 'giris', etiket: 'İşe giriş', tip: 'tarih', zorunlu: true, deger: d?.giris }, { ad: 'cikis', etiket: 'İşten çıkış', tip: 'tarih', deger: d?.cikis }, { ad: 'santiye_id', etiket: 'Şantiye', tip: 'secim', secenek: [['', 'Belirtilmedi'], ...veri.santiyeler.map(s => [s.id, s.ad])], deger: d?.santiye_id || i.santiye_id || '' },
    { ad: 'meslek', etiket: 'Meslek', oneri: BRANSLAR, deger: d?.meslek || i.kategori }, { ad: 'sgk_giris', etiket: 'SGK giriş bildirimi', tip: 'tarih', deger: d?.sgk_giris }, { ad: 'sgk_cikis', etiket: 'SGK çıkış bildirimi', tip: 'tarih', deger: d?.sgk_cikis }, { ad: 'aciklama', etiket: 'Not', deger: d?.aciklama }], 'Kaydet', async o => {
    if (o.cikis && o.cikis < o.giris) throw new Error('Çıkış tarihi girişten önce olamaz.');
    const cak = l.find(x => x.id !== d?.id && x.giris <= (o.cikis || '9999') && (x.cikis || '9999') >= o.giris); if (cak) throw new Error(`Bu tarihler ${tr(cak.giris)} girişli dönemle çakışıyor. Önce onun çıkış tarihini yazın.`);
    const y = { giris: o.giris, cikis: o.cikis || null, santiye_id: o.santiye_id || null, meslek: o.meslek || null, sgk_giris: o.sgk_giris || null, sgk_cikis: o.sgk_cikis || null, aciklama: o.aciklama || null };
    if (d) await S.guncelle('is_donemleri', d.id, y); else await S.ekle('is_donemleri', { isci_id: i.id, ...y });
    const son = K.calisiyor(i, [...l.filter(x => x.id !== d?.id), { ...y, isci_id: i.id }], ctx.bugun); if (son !== (i.aktif !== false)) await S.guncelle('isciler', i.id, { aktif: son });   // puantaj listesi de buna bakar
    D.duzen = ''; await ctx.yenile();
  }, ctx.btn('Vazgeç', () => { D.duzen = ''; ctx.ciz(); })) : null;
  return ctx.kutu(el('div', { class: 'satir kk-bas' }, el('h3', {}, 'İşe giriş ve çıkış'), ac ? null : el('span', { class: 'satir yazdirma-yok' }, ctx.btn('Giriş ekle', () => { D.duzen = 'donem:yeni'; ctx.ciz(); }, 'kucuk'))), form,
    l.length ? ctx.tablo(['Giriş', 'Çıkış', 'Şantiye', 'SGK bildirimi', ''], l.map(x => [tr(x.giris), x.cikis ? tr(x.cikis) : ctx.rozet('Çalışıyor', 'y'), x.santiye_id ? ctx.santiyeAdi(x.santiye_id) : '—', el('span', {}, x.sgk_giris ? `giriş ${tr(x.sgk_giris)}` : 'giriş yazılmamış', x.cikis ? el('div', {}, x.sgk_cikis ? `çıkış ${tr(x.sgk_cikis)}` : 'çıkış yazılmamış') : null),
      el('span', { class: 'satir yazdirma-yok' }, ctx.btn('Düzenle', () => { D.duzen = 'donem:' + x.id; ctx.ciz(); }, 'kucuk'), ctx.btn('Sil', async () => { if (!confirm('Bu giriş çıkış kaydı silinsin mi?')) return; await S.sil('is_donemleri', x.id); await ctx.yenile(); }, 'kucuk tehlike'))])) : ac ? null : soluk('Kişi birden çok kez girip çıktıysa her dönemi ayrı ekleyin.'));
}
/* Cari sayfasındaki "Kart ve IBAN" bölümü. Personel carisinde bilgiler kişinin kartındadır, ikinci kez açılmaz. */
export function cariBolumu(ctx, cari) {
  if (ctx.veri.v38Yok) return [GOC(ctx)];
  const i = cari.tur === 'personel' && ctx.veri.isciler.find(x => x.cari_id === cari.id);
  if (i) return [el('p', {}, `${i.ad} personel; kimliği, telefonu, IBAN'ı ve puantajı kişi kartındadır. `, ctx.btn('Kişi kartını aç', () => { kisiAc(i.id); ctx.git('personel'); }, 'ana')), ibanKutusu(ctx, { isci: i })];
  const ekip = ctx.veri.isciler.filter(x => x.cari_id === cari.id);
  return [el('div', { class: 'kk-iki' }, bilgiKutusu(ctx, { cari }), ibanKutusu(ctx, { cari })),
    ekip.length ? [el('h3', {}, `Ekibi (${ekip.length} kişi)`), ctx.tablo(['Ad soyad', 'Meslek', 'SGK', 'IBAN'], ekip.map(x => [x.ad, x.kategori || '—', sgkRozet(ctx, x), String(ctx.veri.ibanlar.filter(y => y.isci_id === x.id).length || '—')]), { sayisal: [3], tikla: n => { kisiAc(ekip[n].id); ctx.git('personel'); } })] : null].flat().filter(Boolean);
}

/* ---------- Puantaj çizelgesi ---------- */
function puantaj(ctx) {
  const { veri, S } = ctx; if (!D.santiyeId && veri.santiyeler.length === 1) D.santiyeId = veri.santiyeler[0].id;
  const ust = el('div', { class: 'satir filtre yazdirma-yok' }, santiyeSec(ctx, 'Şantiye seçin'), ayGir(ctx), el('label', { class: 'onay' }, el('input', { type: 'checkbox', checked: D.tumu, onchange: e => { D.tumu = e.target.checked; ctx.ciz(); } }), 'Öbür şantiyelerin kişilerini de göster'), ctx.btn('Yazdır / PDF', () => window.print(), 'kucuk'), ctx.btn('Saatli giriş ve yemek', () => ctx.git('puantaj'), 'kucuk'));
  if (!D.santiyeId) return [ust, ctx.uyari('', 'Çizelge için şantiye seçin.')];
  const c = K.cizelge(veri, { santiyeId: D.santiyeId, ay: D.ay, bugun: ctx.bugun, tumu: D.tumu }), ay = D.ay;
  const gunler = Array.from({ length: c.gunSayisi }, (_, n) => n + 1), sut = [{ ad: 'ad', etiket: 'Ad soyad', tip: 'metin', salt: 'Kişinin adı kartından değişir.', sinif: 'kk-don' }, ...gunler.map(g => ({ ad: 'g' + g, etiket: String(g), tip: 'metin', sinif: 'kk-gun' + (K.pazarMi(ay, g) ? ' kk-pazar' : '') })), { ad: 'gun', etiket: 'Gün', tip: 'sayi', dar: true, salt: 'Günlerden hesaplanır.' }, { ad: 'sgk', etiket: 'SGK', tip: 'metin', dar: true, sag: true, salt: 'SGK günü bordrodan gelir.' }, { ad: 'tutar', etiket: 'Tutar (TL)', tip: 'para', salt: 'Gün × günlük ücret.' }];
  const isci = id => veri.isciler.find(x => x.id === id), hucre = (s, g) => { const p = s.gunler[g]; return p ? `${say(Number(p.yevmiye))}${Number(p.fazla_mesai) ? '+' : ''}` : null; };
  const isle = async (id, g, metin) => { const r = K.yevmiyeCoz(metin); if (r.hata) throw new Error(r.hata); const V = ctx.tum, t = `${ay}-${String(g).padStart(2, '0')}`; if (t > ctx.bugun && !r.sil) throw new Error('İleri tarihe puantaj yazılmaz.');
    const i = V.isciler.find(x => x.id === id), m = V.puantaj.find(p => p.isci_id === id && p.santiye_id === D.santiyeId && p.tarih === t), y = K.gunYaz(m, i, { santiyeId: D.santiyeId, ay, gun: g, c: r }); if (!y) return;
    if (y.ekle) V.puantaj.push(...await S.ekle('puantaj', y.ekle)); else if (y.guncelle) { await S.guncelle('puantaj', y.guncelle.id, y.guncelle.alanlar); Object.assign(m, y.guncelle.alanlar); } else { await S.sil('puantaj', y.sil); V.puantaj.splice(V.puantaj.indexOf(m), 1); } };
  const yevmiyeler = ctx.islenecekYevmiyeler().filter(y => y.santiyeId === D.santiyeId && y.ay === ay), ucretsiz = c.satirlar.filter(s => s.ucretsiz);
  const g = ad => Number(String(ad).slice(1));
  return [ust,
    el('div', { class: 'yazdirma-baslik' }, el('h2', {}, `${ctx.santiyeAdi(D.santiyeId)} · ${ctx.ayYazi(ay)} puantajı`)),
    soluk('Hücreye yazın: tam gün 1, yarım gün 0,5, çift yevmiye 2, gelmedi 0. Silmek için Delete. Oklarla gezilir; Excel\'den kopyaladığınız günleri de yapıştırabilirsiniz. Yanında + olan günde fazla mesai var.'),
    c.satirlar.length ? izgara({ id: 'puantaj-cizelge', sutunlar: sut, satirlar: c.satirlar.map(s => ({ id: s.isci.id, deger: ad => (ad === 'ad' ? s.isci.ad : ad === 'gun' ? s.gun : ad === 'sgk' ? (s.sgkGun == null ? '—' : String(s.sgkGun)) : ad === 'tutar' ? s.tutar / 100 : hucre(s, g(ad))),
      dugum: ad => (ad === 'ad' ? el('span', {}, el('button', { type: 'button', class: 'kk-isim', onclick: e => { e.stopPropagation(); kisiAc(s.isci.id); ctx.ciz(); } }, s.isci.ad), el('div', { class: 'soluk' }, s.bizden ? s.isci.kategori || 'Germba' : s.cari?.ad)) : null), uyari: s.ucretsiz ? 'Günlük ücreti yazılmamış' : s.sgkGun != null && s.gun && Math.abs(s.sgkGun - s.gun) > 4 ? 'Puantaj günü ile SGK günü arasında 4 günden çok fark var' : null })),
      alt: { ad: 'Çalışan', ...Object.fromEntries(c.gunToplam.map((t, n) => ['g' + (n + 1), t ? say(t) : ''])), gun: say(c.toplam.gun), tutar: tl(c.toplam.tutar / 100) },
      yaz: async (id, ad, m) => { await isle(id, g(ad), m); ctx.ciz(); return id; },
      yapistir: async (id, ad, m) => { const l = m.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(x => x.split('\t')), i0 = c.satirlar.findIndex(s => s.isci.id === id), g0 = g(ad) || 1; let n = 0; const hata = [];
        for (const [a, s] of l.entries()) for (const [b, v] of s.entries()) { const k = c.satirlar[i0 + a]; if (!k || g0 + b > c.gunSayisi || !v.trim()) continue; try { await isle(k.isci.id, g0 + b, v); n++; } catch (e) { hata.push(`${k.isci.ad} ${g0 + b}: ${e.message}`); } } ctx.ciz(); if (hata.length) alert(`${n} gün yazıldı. Yazılamayan:\n${hata.slice(0, 8).join('\n')}`); } })
      : ctx.uyari('', 'Bu şantiyede kişi yok. Kişiler bölümünden kart açın ya da "Öbür şantiyelerin kişilerini de göster" deyin.'),
    ucretsiz.length ? ctx.uyari('s_', `Günlük ücreti yazılmamış: ${ucretsiz.map(s => s.isci.ad).join(', ')}. Ücret yazılmadan tutar çıkmaz; kişinin kartından yazın.`) : null,
    yevmiyeler.length ? ctx.uyari('s_', `${yevmiyeler.length} kişinin yevmiyesi cariye işlenmeyi bekliyor (${tl(yevmiyeler.reduce((t, y) => t + kurus(y.tutar) - kurus(y.islenen), 0) / 100)} TL). `, ctx.btn('Yevmiyeleri cariye işle', () => yevmiyeIsle(ctx, yevmiyeler, ay), 'kucuk ana')) : ay >= ctx.bugun.slice(0, 7) ? soluk('Yevmiye, ay bitince tek düğmeyle kişinin carisine alacak yazılır.') : null,
    soluk('Götürü çalışan taşeronun ekibinde puantaj yalnız SGK günüyle karşılaştırmak içindir; taşeronun alacağına ayrıca yevmiye yazılmaz. Aylık ücretli personelde ücretli pazarlar toplama kendiliğinden eklenir.')].filter(Boolean);
}
async function yevmiyeIsle(ctx, l, ay) {
  if (!confirm(`${l.map(y => `${ctx.cariAdi(y.cariId)}: ${tl(y.tutar)} TL${y.islenen != null ? ` (önceki ${tl(y.islenen)})` : ''}`).join('\n')}\n\nCarilere alacak yazılsın mı?`)) return;
  const [Y, M] = ay.split('-').map(Number), son = `${ay}-${new Date(Date.UTC(Y, M, 0)).getUTCDate()}`;
  for (const y of l) {
    const alan = { tutar: y.tutar, tarih: son < ctx.bugun ? son : ctx.bugun, aciklama: `Puantajdan: ${ctx.ayYazi(ay)}` };
    if (y.hareketId) await ctx.S.guncelle('cari_hareketleri', y.hareketId, alan); else await ctx.S.ekle('cari_hareketleri', ctx.altaYonlendir({ santiye_id: y.santiyeId, cari_id: y.cariId, tur: 'borc', kategori: 'Yevmiye', donem: ay, kaynak: yevmiyeKaynak(y.santiyeId, y.cariId, ay), ...alan }));
  }
  await ctx.yenile();
}
