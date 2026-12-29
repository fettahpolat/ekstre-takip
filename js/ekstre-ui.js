/* Kart ekstresi ekranı: kart ve dönem seçilir, bankanın hesap özeti düzeninde ekstre çizilir. Hesap js/ekstre-uret.js'tedir. */
import { el, tl, tr } from './dom.js';
import * as U from './ekstre-uret.js';
import { ayEkle, bos } from './engine.js';
import * as P from './ekstre-pdf.js';

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const uzunTarih = (s, iki) => (s ? `${iki ? s.slice(8) : Number(s.slice(8))} ${AYLAR[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}` : '—');
export const donemAdi = ym => `${AYLAR[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`;
const para = v => (bos(v) ? '—' : tl(v) + ' TL');
const oran = v => (bos(v) ? '—' : `%${tl(v)} / %${tl(v * 12)}`);
const tam = v => Number(v || 0).toLocaleString('tr-TR');
let secili = null, gorunum = 'orijinal';   // orijinal: bankanın PDF'i, sistem: kayıtlardan çizilen ekstre

/* Ekstre kâğıdı. Banka belgesi gibi görünmesin diye bankanın logosu, sicil ve belge numarası konmaz; altında nereden geldiği yazar. */
export function kagit(h, e) {
  const bilgi = [['Hesap Kesim Tarihi', uzunTarih(e.kesim_tarihi)], ['Son Ödeme Tarihi', uzunTarih(e.son_odeme_tarihi)], ['Dönem Borcu', para(e.donem_borcu), 1],
    ['Ödenmesi Gereken Asgari Tutar/Oran', `${para(e.asgari_tutar)} / ${e.asgari_oran}%`, 1], ['Önceki Dönem Hesap Özeti Borcu', para(e.onceki_borc)],
    ['Dönem İçi Harcamalar', para(e.harcamalar)], ['Dönem İçi Ödemeler', (e.odemeler ? '+' : '') + para(e.odemeler)], ['Kalan Toplam Taksit Tutarı', para(e.kalan_taksit)],
    e.puan ? ['Kullanılabilir Toplam Puan/TL Karşılığı', `${tam(e.puan.kalan)} / ${para(e.puan.tl)}`] : null,
    ['Bir Sonraki Ay Hesap Kesim Tarihi', uzunTarih(e.sonraki_kesim)], ['Bir Sonraki Ay Son Ödeme Tarihi', uzunTarih(e.sonraki_son_odeme)],
    ['Kart Limiti', para(e.limit)], ['Nakit Çekim Limiti', para(e.nakit_limiti)], ['Kart Numarası', h.son4 ? `**** **** **** ${h.son4}` : '—']].filter(Boolean);
  const satir = s => [el('tr', { class: s.taksit ? 'taksitli' : null }, el('td', {}, uzunTarih(s.islem_tarihi, true)), el('td', {}, s.aciklama), el('td', { class: 's' }, (s.alacak ? '+' : '') + tl(s.tutar)),
    el('td', { class: 's' }, s.kalan ? `${tl(s.kalan.tutar)} / ${s.kalan.adet}` : ''), el('td', { class: 's' }, bos(s.puan) ? '' : tam(s.puan))),
  s.taksit ? el('tr', { class: 'taksit' }, el('td', {}), el('td', { colSpan: 4 }, `${tl(s.taksit.toplam)} TL'lik işlemin ${s.taksit.no} / ${s.taksit.adet} taksidi`)) : null];
  return el('section', { class: 'ekstre-kagit' },
    el('div', { class: 'ekstre-bas' }, el('div', {}, el('b', {}, h.banka), el('div', {}, h.ad)), el('div', { class: 'ekstre-tur' }, el('b', {}, 'Kredi Kartı Hesap Özeti'), el('div', {}, donemAdi(e.donem)))),
    el('h3', {}, 'HESAP BİLGİLERİ'),
    el('table', { class: 'ekstre-bilgi' }, el('tbody', {}, bilgi.map(([a, d, kalin]) => el('tr', { class: kalin ? 'kalin' : null }, el('td', {}, a), el('td', {}, d))))),
    el('table', { class: 'ekstre-oran' }, el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'Alışveriş (Aylık/Yıllık)'), el('th', {}, 'Nakit Çekim (Aylık/Yıllık)'))),
      el('tbody', {}, el('tr', {}, el('td', {}, 'Akdi Faiz Oranı'), el('td', {}, oran(e.oranlar.akdi)), el('td', {}, oran(e.oranlar.nakit_akdi))),
        el('tr', {}, el('td', {}, 'Gecikme Faiz Oranı'), el('td', {}, oran(e.oranlar.gecikme)), el('td', {}, oran(e.oranlar.nakit_gecikme))))),
    el('div', { class: 'ekstre-kaydir' }, el('table', { class: 'ekstre-islem' }, el('thead', {}, el('tr', {}, el('th', {}, 'İşlem Tarihi'), el('th', {}, 'İşlemler'), el('th', { class: 's' }, 'Tutar(TL)'), el('th', { class: 's' }, 'Kalan Tutar/Taksit'), el('th', { class: 's' }, 'Puan'))),
      el('tbody', {}, el('tr', {}, el('td', {}), el('td', {}, 'ÖNCEKİ DÖNEM HESAP ÖZETİ BORCU'), el('td', { class: 's' }, tl(e.onceki_borc)), el('td', {}), el('td', {})), e.satirlar.map(satir)),
      el('tfoot', {}, el('tr', {}, el('td', {}, 'TOPLAM'), el('td', {}), el('td', { class: 's' }, tl(e.donem_borcu)), el('td', {}), el('td', { class: 's' }, e.puan ? tam(e.satirlar.reduce((t, s) => t + Number(s.puan || 0), 0)) : ''))))),
    e.puan ? el('div', { class: 'ekstre-kaydir' }, el('h3', {}, 'PUAN ÖZETİ'), el('table', { class: 'ekstre-puan' }, el('thead', {}, el('tr', {}, ['Devreden', 'Bu Ay Kazanılan', 'Bu Ay Kullanılan', 'Kalan', 'TL Karşılığı'].map(x => el('th', { class: 's' }, x)))),
      el('tbody', {}, el('tr', {}, [e.puan.devreden, e.puan.kazanilan, e.puan.kullanilan, e.puan.kalan].map(x => el('td', { class: 's' }, tam(x))), el('td', { class: 's' }, tl(e.puan.tl)))))) : null,
    el('p', { class: 'ekstre-not' }, e.kaynak === 'banka' ? 'Muhasebe sisteminin çıktısıdır, banka belgesi değildir. Rakamlar bankanın bu döneme ait ekstresinden kaydedildi.'
      : `Muhasebe sisteminin hesabıdır, banka belgesi değildir. ${e.acik ? 'Dönem henüz kesilmedi; bugüne kadar girilen kayıtlarla hesaplandı.' : 'Bankanın ekstresi henüz yüklenmedi.'} Yeni kazanılan puan ve girilmemiş harcama görünmez.`));
}

export function sayfa(ctx, hid, ym) {
  const { veri, bugun, btn, kutu, uyari, rozet, tablo, git } = ctx, kartlar = veri.hesaplar.filter(h => h.tur === 'kart'), secenek = { bugun, oranlar: ctx.oranlar };
  const bas = el('h1', { class: 'yazdirma-yok' }, 'Kart ekstreleri');
  if (!kartlar.length) return [bas, uyari('', 'Kayıtlı kredi kartı yok. Önce Kartlar ve hesaplar sayfasından kart ekleyin.')];
  const kayitli = id => veri.ekstreler.filter(e => e.hesap_id === id).map(e => e.donem).sort();
  const pdfli = id => (veri.belgeler || []).filter(b => b.belge_turu === 'ekstre' && b.hesap_id === id && b.donem).map(b => b.donem).sort();
  const h = kartlar.find(x => x.id === (hid || secili)) || kartlar.find(x => kayitli(x.id).length) || kartlar[0];
  secili = h.id;
  const zincir = U.ekstreZinciri(veri, h, secenek), son = kayitli(h.id).at(-1) || pdfli(h.id).at(-1), donem = ym || son || bugun.slice(0, 7);
  const e = U.ekstreUret(veri, h, donem, secenek), k = U.ekstreKarsilastir(veri, h, donem, secenek);
  const sec = (etiket, liste, deger, degis) => el('label', {}, etiket, el('select', { onchange: ev => degis(ev.target.value) }, liste.map(([v, y]) => el('option', { value: v, selected: v === deger }, y))));
  const donemler = [...new Set([...zincir.map(z => z.donem), ...pdfli(h.id), donem])].sort().reverse();
  const yazdir = () => { const ad = document.title; document.title = `${h.banka} ${h.son4 || ''} ekstre ${donem}`; window.print(); document.title = ad; };
  const goster = (x, v) => (x.tip === 'tarih' ? tr(v) : tl(v));
  const durum = z => (z.e.kaynak === 'tahmin' ? rozet(z.e.acik ? 'Hesap · dönem açık' : 'Hesap · PDF bekleniyor', 's_') : z.kontrol?.baslangic ? rozet('Banka · ilk dönem') : z.kontrol?.tamam ? rozet('Banka · hesap tutuyor', 'y') : rozet(`Banka · ${z.kontrol.farklar.length} fark`, 'k'));
  const belge = P.ekstreBelgesi(veri.belgeler, h.id, donem), orijinal = !!belge && gorunum === 'orijinal';
  const gorunumBtn = (ad, yazi) => btn(yazi, () => { gorunum = ad; ctx.ciz(); }, (ad === 'orijinal') === orijinal ? 'secili' : null);
  return [bas,
    el('div', { class: 'satir filtre yazdirma-yok' }, sec('Kart', kartlar.map(x => [x.id, `${x.banka} · ${x.ad}${x.son4 ? ' •' + x.son4 : ''}`]), h.id, v => git('ekstre', v)),
      sec('Dönem', donemler.map(d => [d, donemAdi(d) + (kayitli(h.id).includes(d) ? '' : pdfli(h.id).includes(d) ? ' (yalnız PDF)' : ' (hesap)')]), donem, v => git('ekstre', h.id, v)),
      btn('‹ Önceki', () => git('ekstre', h.id, ayEkle(donem, -1))), btn('Sonraki ›', () => git('ekstre', h.id, ayEkle(donem, 1))),
      orijinal ? btn('PDF\'i indir', () => ctx.belgeIndir(belge.id), 'ana') : e.hata ? null : btn('Yazdır / PDF', yazdir, 'ana'), btn('Dönem kaydı ve ödemeler', () => git('donem', h.id, donem)), btn('Ekstre PDF\'i yükle', () => git('aktarim'))),
    belge ? el('div', { class: 'satir yazdirma-yok' }, gorunumBtn('orijinal', 'Orijinal PDF'), gorunumBtn('sistem', 'Sistemdeki kayıt'))
      : el('div', { class: 'yazdirma-yok' }, uyari('s_', `${donemAdi(donem)} ekstresinin orijinal PDF'i sistemde yok. Yüklerseniz kayıtlı olanla karşılaştırılır ve burada görünür. `, btn('PDF\'i yükle', () => git('aktarim'), 'kucuk'))),
    orijinal ? P.orijinal(belge, ctx.ekstrePdf) : null,
    e.hata && !orijinal ? uyari('s_', e.hata) : null,
    e.oranYok ? uyari('k', 'Bu tarihler için faiz oranı tanımlı değil; faiz eksik hesaplandı.') : null,
    e.hata || orijinal ? null : kagit(h, e),
    k && !k.baslangic ? el('div', { class: 'yazdirma-yok' }, el('h2', {}, 'Önceki dönemle bağlantı'),
      uyari(k.tamam ? 'y' : 'k', k.tamam ? 'Bir önceki ekstre, ödemeler, taksitler ve faizden hesaplanan tutar bankanınkiyle kuruşu kuruşuna aynı.' : 'Aşağıdaki alanlar tutmuyor. Eksik ödeme veya harcama, farklı faiz oranı ya da limit satırı olabilir.'),
      el('details', { open: !k.tamam }, el('summary', {}, 'Alan alan karşılaştırma'), tablo(['Alan', 'Banka', 'Sistem', ''], k.satirlar.map(x => [x.ad, goster(x, x.banka), goster(x, x.sistem), x.ayni ? rozet('Aynı', 'y') : rozet('Farklı', 'k')]), { sayisal: [1, 2] }),
        el('p', { class: 'soluk' }, 'Harcamalar ve kart ücreti hesaplanamaz, kayıttan alınır.'))) : null,
    zincir.length ? el('div', { class: 'yazdirma-yok' }, el('h2', {}, 'Dönemler'),
      tablo(['Dönem', 'Kesim', 'Son ödeme', 'Önceki borç', 'Harcama + faiz', 'Ödeme', 'Dönem borcu', 'Asgari', 'Limit', 'Durum'], zincir.map(z => (z.e.hata ? [donemAdi(z.donem), z.e.hata] : [donemAdi(z.donem), tr(z.e.kesim_tarihi), tr(z.e.son_odeme_tarihi), tl(z.e.onceki_borc), tl(z.e.harcamalar), tl(z.e.odemeler), tl(z.e.donem_borcu), `${tl(z.e.asgari_tutar)} (%${z.e.asgari_oran})`, tl(z.e.limit), durum(z)])),
        { sayisal: [3, 4, 5, 6, 7, 8], tikla: j => git('ekstre', h.id, zincir[j].donem) })) : null].filter(Boolean);
}
