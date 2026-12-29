/* Gelen posta özeti sayfası: yalnız okur ve listeler; cariye, faturaya veya başka bir yere kayıt yazmaz. Sınıflama js/posta-ozet.js'te. */
import { el, tl, tr } from './dom.js';
import * as O from './posta-ozet.js';
import { edmBaglantisi } from './fatura-pdf.js';

const RENK = { hukuki: 'k', tebligat: 'k', borc: 's_', vergi: 's_', kestigim: 'y' }, TUTARLI = ['borc', 'vergi', 'kesilen', 'kestigim'];
const SURE = [[30, 'Son 30 gün'], [60, 'Son 60 gün'], [180, 'Son 6 ay'], [365, 'Son 1 yıl']];
const f = { gun: 60, tur: '', diger: false };

export function sayfa(ctx) {
  const { veri, bugun, btn, kutu, uyari, rozet, tablo } = ctx, bas = el('h1', {}, 'Gelen posta özeti');
  if (veri.v6Yok) return [bas, uyari('s_', 'Bu sayfa için posta kutusu veritabanı güncellemesi (006) çalıştırılmalı.')];
  const tum = O.postaOzeti(veri.postalar, veri.faturalar, { bugun, gun: f.gun }), say = O.ozetSayilari(tum);
  if (f.tur && !say[f.tur]) f.tur = '';
  const l = tum.filter(x => (f.tur ? x.tur === f.tur : f.diger || x.tur !== 'diger')), onizleme = new Map(veri.postalar.map(p => [p.id, p.onizleme]));
  const sec = (etiket, liste, deger, degis) => el('label', {}, etiket, el('select', { onchange: e => { degis(e.target.value); ctx.ciz(); } }, liste.map(([v, y]) => el('option', { value: v, selected: v === deger }, y))));
  const kar = tum.filter(x => x.karantina && ['kesilen', 'kestigim'].includes(x.tur)).length;
  const tutarYaz = x => (x.tutar != null ? tl(x.tutar / 100) : TUTARLI.includes(x.tur) ? el('span', { class: 'soluk' }, x.belgeler.length ? 'ekte' : 'postada yok') : '');
  const tarihNotu = x => (x.son_odeme ? el('span', {}, tr(x.son_odeme), ' ', x.gecikti ? rozet('Günü geçti', 'k') : null) : x.teblig ? `Tebliğ: ${tr(x.teblig)}` : '');
  return [bas,
    el('p', { class: 'soluk' }, 'Posta kutusuna gelenler okunup listelenir. Bu sayfa cariye veya başka bir yere kayıt yazmaz. Borcun ödenip ödenmediği postadan bilinemez.'),
    kutu(el('div', { class: 'satir filtre' }, sec('Süre', SURE, f.gun, v => { f.gun = Number(v); }),
      sec('Tür', [['', 'Hepsi'], ...Object.keys(O.TURLER).filter(t => say[t]).map(t => [t, `${O.TURLER[t]} (${say[t].adet})`])], f.tur, v => { f.tur = v; }),
      say.diger && !f.tur ? el('label', { class: 'onay' }, el('input', { type: 'checkbox', checked: f.diger, onchange: e => { f.diger = e.target.checked; ctx.ciz(); } }), `Reklam ve diğerlerini de göster (${say.diger.adet})`) : null),
    TUTARLI.some(t => say[t]) ? el('ul', {}, TUTARLI.filter(t => say[t]).map(t => el('li', {}, `${O.TURLER[t]}: ${say[t].adet} posta`, say[t].tutar ? `, bilinen tutar ${tl(say[t].tutar / 100)} TL` : '', say[t].tutarsiz ? `, ${say[t].tutarsiz} tanesinin tutarı postada yazmıyor` : ''))) : null),
    say.hukuki || say.tebligat ? uyari('k', `${(say.hukuki?.adet || 0) + (say.tebligat?.adet || 0)} ihtar veya resmi tebligat var. Süreleri olabilir; önce bunlara bakın.`) : null,
    kar ? uyari('s_', `${kar} fatura bildirimi karantinada. Gerçek olduğundan eminseniz Posta sayfasında "Spam değil" ile geri alın. `, btn('Postayı aç', () => ctx.git('posta'), 'kucuk')) : null,
    tablo(['Tarih', 'Tür', 'Kimden', 'Tutar', 'Son ödeme / tebliğ', 'Konu', ''], l.map(x => () => [tr(x.tarih), rozet(O.TURLER[x.tur], RENK[x.tur]), x.kimden, tutarYaz(x), tarihNotu(x),
      el('span', {}, x.fatura_no || x.konu || '(konu yok)', x.tekrar > 1 ? el('span', { class: 'soluk' }, ` · ${x.tekrar} kez geldi`) : null, x.eski ? el('span', { class: 'soluk' }, ' · yerine yeni bildirim geldi') : null, x.karantina ? [' ', rozet('Karantinada', 's_')] : null),
      el('span', {}, x.karantina ? null : x.belgeler.slice(0, 3).map(b => btn('Eki aç', () => ctx.belgeIndir(b.id), 'kucuk')), x.fatura_no && !x.karantina && edmBaglantisi(onizleme.get(x.id)) ? el('a', { href: edmBaglantisi(onizleme.get(x.id)), target: '_blank', rel: 'noopener noreferrer' }, "EDM'de aç") : null)]),
    { sayisal: [3], bos: 'Bu seçimde posta yok.' }),
    tum.some(x => x.tur === 'kesilen' && x.tutar == null) ? el('p', { class: 'soluk' }, "Fatura bildirimlerinde tutar yazmaz. EDM'den toplu indirdiğiniz dosyayı Faturalar sayfasına yükleyince tutarlar burada da görünür.") : null];
}
