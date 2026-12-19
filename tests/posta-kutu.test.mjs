import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../js/posta-kutu.js';

// Uydurma veriler: gerçek kişi ve kurum değildir
const HESAP = 'info@ornekinsaat.com';
const p = (id, o) => ({ id, okundu: true, ekler: [], etiketler: [], klasor: 'INBOX', ...o });

test('adres çözme: ad, tırnaklı ad, virgül, noktalı virgül, geçersiz, tekrar', () => {
  const l = K.adresCoz('Ali Usta <Ali@Ornek.com>, "Bey, Veli" <veli@ornek.com>; deneme@x.com.tr, bozuk@, ali@ornek.com');
  assert.deepEqual(l.map(a => a.adres), ['ali@ornek.com', 'veli@ornek.com', 'deneme@x.com.tr', 'bozuk@']);
  assert.equal(l[1].ad, 'Bey, Veli');
  assert.equal(l[3].gecersiz, true);
  assert.equal(K.adresYaz({ ad: 'Bey, Veli', adres: 'v@o.com' }), '"Bey, Veli" <v@o.com>');
  assert.equal(K.adresGecerli('a.b+c@alt.ornek.com.tr'), true);
  assert.equal(K.adresGecerli('a b@c.com'), false);
});

test('konu kökü ve ön ekler (Re, Ynt, Fwd, İlt)', () => {
  assert.equal(K.konuKoku('Re: YNT: Fwd: Hakediş Ödemesi'), 'hakedis odemesi');
  assert.equal(K.konuKoku('İLT: hakediş ödemesi'), 'hakedis odemesi');
  assert.equal(K.yanitKonusu('Re: Teklif'), 'Re: Teklif');
  assert.equal(K.yanitKonusu('Teklif'), 'Re: Teklif');
  assert.equal(K.ileriKonusu('Re: Teklif'), 'Fwd: Teklif');
  assert.equal(K.yanitMi('Ynt: x'), true);
  assert.equal(K.yanitMi('Yanıt bekliyoruz'), false);
});

test('konuşmalar: başlıkla bağlanan yanıtlar, başlıksız Re:, aynı konulu bağımsız postalar ayrı kalır', () => {
  const l = [
    p('1', { tarih: '2026-12-01T09:00:00Z', konu: 'Teklif', gonderen_adres: 'satis@tedarik.com', alici: HESAP, mesaj_kimligi: '<a1@tedarik.com>' }),
    p('2', { tarih: '2026-12-01T10:00:00Z', konu: 'Re: Teklif', gonderen_adres: HESAP, alici: 'satis@tedarik.com', gonderildi: true, mesaj_kimligi: '<b1@ornek>', yanit_kimligi: '<a1@tedarik.com>', referanslar: '<a1@tedarik.com>' }),
    p('3', { tarih: '2026-12-02T08:00:00Z', konu: 'RE: Teklif', gonderen_adres: 'satis@tedarik.com', alici: HESAP, okundu: false }),   // başlıksız yanıt
    p('4', { tarih: '2026-12-03T08:00:00Z', konu: 'e-Fatura bildirimi', gonderen_adres: 'bildirim@efatura.com', alici: HESAP }),
    p('5', { tarih: '2026-12-04T08:00:00Z', konu: 'e-Fatura bildirimi', gonderen_adres: 'bildirim@efatura.com', alici: HESAP }),
    p('6', { tarih: '2026-12-05T08:00:00Z', konu: 'Re: Teklif', gonderen_adres: 'baska@firma.com', alici: HESAP }),   // başka kişi: ayrı konuşma
  ];
  const k = K.konusmalar(l, { hesap: HESAP });
  const grup = k.map(x => x.postalar.map(y => y.id).join(','));
  assert.ok(grup.includes('1,2,3'));
  assert.ok(grup.includes('4') && grup.includes('5') && grup.includes('6'));
  const t = k.find(x => x.sayi === 3);
  assert.equal(t.okunmamis, true); assert.equal(t.konu, 'Teklif'); assert.equal(t.son.id, '3');
  assert.equal(k[0].son.id, '6');   // en yeni üstte
});

test('klasörler: gelen, gönderilmiş, ertelenen, taslak, planlı, çöp, karantina, etiket', () => {
  const simdi = '2026-12-10T12:00:00Z';
  const gelen = p('a', {}), gonderilen = p('b', { gonderildi: true, klasor: 'INBOX.Sent' }), ertelenen = p('c', { ertele: '2026-12-11T08:00:00Z' });
  const doldu = p('d', { ertele: '2026-12-10T08:00:00Z' }), taslak = p('e', { taslak: { konu: 'x' }, klasor: 'Taslaklar' }), planli = p('f', { taslak: {}, planli: '2026-12-12T08:00:00Z' });
  const cop = p('g', { cop: simdi }), kar = p('h', { klasor: 'INBOX.Karantina' }), etiketli = p('i', { etiketler: ['Şantiye'], arsiv: true });
  const k = (x, y) => K.klasordeMi(x, y, simdi);
  assert.equal(k(gelen, 'gelen'), true); assert.equal(k(gonderilen, 'gelen'), false); assert.equal(k(gonderilen, 'gonderilen'), true);
  assert.equal(k(ertelenen, 'gelen'), false); assert.equal(k(ertelenen, 'ertelenen'), true); assert.equal(k(doldu, 'gelen'), true);
  assert.equal(k(taslak, 'taslak'), true); assert.equal(k(taslak, 'gelen'), false); assert.equal(k(planli, 'planli'), true); assert.equal(k(planli, 'taslak'), false);
  assert.equal(k(cop, 'cop'), true); assert.equal(k(cop, 'hepsi'), false); assert.equal(k(kar, 'karantina'), true); assert.equal(k(kar, 'gelen'), false);
  assert.equal(k(etiketli, 'etiket:Şantiye'), true); assert.equal(k(etiketli, 'gelen'), false); assert.equal(k(etiketli, 'hepsi'), true);
});

test('arama: Gmail operatörleri, Türkçe karşılıkları, tırnak, hariç, VEYA, tarih ve boyut', () => {
  const simdi = '2026-12-10T12:00:00Z';
  const a = p('1', { gonderen_ad: 'Örnek Bankası', gonderen_adres: 'ekstre@ornekbanka.com', konu: 'Kredi kartı hesap özeti', onizleme: 'Aralık dönemi', tarih: '2026-12-05T08:00:00Z', boyut: 2 * 1048576,
    ekler: [{ ad: 'ekstre.pdf' }], okundu: false, etiketler: ['Banka'] });
  const b = p('2', { gonderen_adres: 'satis@tedarik.com', konu: 'Beton teklifi', onizleme: 'C30 beton', tarih: '2026-11-01T08:00:00Z', boyut: 30000, yildiz: true });
  const u = (x, s) => K.aramaUyar(x, s, simdi);
  assert.equal(u(a, 'kimden:banka'), true); assert.equal(u(b, 'from:banka'), false);
  assert.equal(u(a, 'konu:"hesap özeti"'), true); assert.equal(u(a, '"hesap ozeti"'), true);
  assert.equal(u(a, 'ek:var'), true); assert.equal(u(b, 'has:attachment'), false); assert.equal(u(a, 'filename:pdf'), true);
  assert.equal(u(a, 'is:unread'), true); assert.equal(u(b, 'durum:yildizli'), true); assert.equal(u(a, 'etiket:banka'), true);
  assert.equal(u(a, 'after:2026-12-01'), true); assert.equal(u(b, 'sonra:01.12.2026'), false); assert.equal(u(b, 'once:2026/12/01'), true);
  assert.equal(u(a, 'newer_than:7d'), true); assert.equal(u(b, 'older_than:1m'), true);
  assert.equal(u(a, 'larger:1M'), true); assert.equal(u(b, 'buyuk:1M'), false);
  assert.equal(u(a, 'beton OR banka'), true); assert.equal(u(b, 'beton OR banka'), true); assert.equal(u(b, '-beton'), false);
  assert.equal(u(a, 'kredi -kimden:tedarik'), true);
  assert.equal(K.aramaKlasoru(K.aramaCoz('in:gönderilen fatura')), 'gonderilen');
  assert.equal(K.aramaKlasoru(K.aramaCoz('fatura')), null);
});

test('filtreler: koşul uyunca etiket, arşiv, yıldız, okundu ve kategori uygulanır', () => {
  const f = [{ kimden: 'efatura.com', islem: { etiket: 'Faturalar', arsivle: true, okundu: true } }, { konu: 'acil', islem: { yildiz: true, onemli: true } }, { ekli: true, kime: 'muhasebe@', islem: { kategori: 'fatura' } }];
  assert.deepEqual(K.filtreUygula(p('1', { gonderen_adres: 'bildirim@efatura.com', konu: 'Fatura' }), f), { etiketler: ['Faturalar'], arsiv: true, okundu: true });
  assert.deepEqual(K.filtreUygula(p('2', { gonderen_adres: 'x@y.com', konu: 'ACİL ödeme' }), f), { yildiz: true, onemli: true });
  assert.deepEqual(K.filtreUygula(p('3', { gonderen_adres: 'x@y.com', alici: 'muhasebe@ornek.com', ekler: [{ ad: 'a.pdf' }] }), f), { kategori: 'fatura', kategori_elle: true });
  assert.deepEqual(K.filtreUygula(p('4', { gonderen_adres: 'x@y.com', konu: 'merhaba' }), f), {});
  assert.equal(K.filtreUyar(p('5', {}), {}), false);   // koşulsuz filtre hiçbir postaya uymaz
  assert.equal(K.filtreUyar(p('6', { gonderen_adres: 'a@b.com' }), { kimden: 'z.com, b.com' }), true);
});

test('güvenli HTML: betik, olay, javascript:, form, çerçeve atılır; cid resim gömülür; uzak resim fark edilir', () => {
  const r = K.htmlTemizle(`<p onclick="x()">Merhaba</p><script>alert(1)</script><iframe src="https://kotu"></iframe><a href="javascript:alert(1)">tık</a>
    <form action="https://kotu"><input name=s type=password></form><img src="cid:logo1"><img src="https://izle.com/p.gif"><meta http-equiv="refresh" content="0;url=https://kotu">
    <div style="background:url(javascript:alert(1));width:expression(alert(1))">x</div><svg onload=alert(1)><a xlink:href="javascript:1"/></svg>`, { cid: { logo1: 'data:image/png;base64,AAAA' } });
  assert.doesNotMatch(r.html, /script|onclick|javascript:|<iframe|<form|<input|refresh|expression\(|<svg|onload/i);
  assert.match(r.html, /<p>Merhaba<\/p>/);
  assert.match(r.html, /src="data:image\/png;base64,AAAA"/);
  assert.equal(r.uzakResim, true);
  assert.equal(K.htmlTemizle('<img src="cid:yok">').html.includes('about:blank'), true);
  assert.equal(K.htmlTemizle('<p>resimsiz</p>').uzakResim, false);
  const b = K.cerceveBelgesi('<p>x</p>');
  assert.match(b, /img-src data: blob: about:;/); assert.match(b, /default-src 'none'/);
  assert.match(K.cerceveBelgesi('', { resimler: true }), /img-src data: blob: about: https: http:/);
  assert.equal(K.metinHtml('a < b\nhttps://ornek.com/x.\n> alıntı'), 'a &lt; b<br><a href="https://ornek.com/x">https://ornek.com/x</a>.<br><span style="color:#777">&gt; alıntı</span>');
});

test('yanıt, tümünü yanıtla ve iletme taslağı', () => {
  const g = p('1', { gonderen_ad: 'Ali Usta', gonderen_adres: 'ali@ornek.com', alici: `${HESAP}, veli@ornek.com`, cc: 'ayse@ornek.com', konu: 'Hakediş', tarih: '2026-12-01T09:00:00Z', mesaj_kimligi: '<m1@ornek.com>', referanslar: '<m0@ornek.com>' });
  const ic = { html: '<p>Ekte hakediş</p>' };
  const y = K.yanitTaslagi(g, ic, { tur: 'yanit', hesap: HESAP, imza: 'Muhasebe' });
  assert.equal(y.kime, 'Ali Usta <ali@ornek.com>'); assert.equal(y.cc, ''); assert.equal(y.konu, 'Re: Hakediş');
  assert.equal(y.yanit_kimligi, '<m1@ornek.com>'); assert.equal(y.referanslar, '<m0@ornek.com> <m1@ornek.com>');
  assert.match(y.html, /şunu yazdı:<blockquote[^>]*><p>Ekte hakediş<\/p>/); assert.match(y.html, /-- <br>Muhasebe/);
  const t = K.yanitTaslagi(g, ic, { tur: 'tumune', hesap: HESAP });
  assert.equal(t.kime, 'Ali Usta <ali@ornek.com>'); assert.equal(t.cc, 'veli@ornek.com, ayse@ornek.com');
  const i = K.yanitTaslagi(g, ic, { tur: 'ilet', hesap: HESAP });
  assert.equal(i.kime, ''); assert.equal(i.konu, 'Fwd: Hakediş'); assert.equal(i.iletilen_id, '1'); assert.match(i.html, /İletilen ileti[\s\S]*Kimden: Ali Usta &lt;ali@ornek.com&gt;/);
  // Kendi gönderdiğimiz postayı yanıtlayınca alıcı yine karşı taraftır
  const ben = p('2', { gonderen_adres: HESAP, alici: 'ali@ornek.com', gonderildi: true, konu: 'Re: Hakediş' });
  assert.equal(K.yanitTaslagi(ben, {}, { hesap: HESAP }).kime, 'ali@ornek.com');
  // Reply-To varsa yanıt oraya gider
  assert.equal(K.yanitTaslagi(g, { yanitla: { ad: '', adres: 'muhasebe@ornek.com' } }, { hesap: HESAP }).kime, 'muhasebe@ornek.com');
});

test('gönderim denetimi: alıcı, geçersiz adres, boyut, ek unutma uyarısı', () => {
  assert.deepEqual(K.gonderimDenetle({ kime: '' }).hatalar, ['En az bir alıcı yazın.']);
  assert.match(K.gonderimDenetle({ kime: 'ali@', konu: 'x' }).hatalar[0], /geçerli bir e-posta/);
  assert.match(K.gonderimDenetle({ kime: 'a@b.com', konu: 'x' }, 25 * 1048576).hatalar[0], /20 MB/);
  const d = K.gonderimDenetle({ kime: 'a@b.com', html: 'Ekteki faturayı inceleyin<div class="alinti">eski ek</div>' });
  assert.deepEqual(d.uyarilar, ['Konu boş.', 'Yazıda "ekte" geçiyor ama ek eklenmemiş.']);
  assert.equal(K.gonderimDenetle({ kime: 'a@b.com', konu: 'x', html: 'Ekteki fatura' }, 1000).uyarilar.length, 0);
  assert.equal(K.gonderimDenetle({ kime: 'a@b.com', cc: 'c@d.com', bcc: 'e@f.com', konu: 'x' }).alicilar.length, 3);
});

test('düz metin, erteleme seçenekleri, kısa tarih, boyut, adres defteri', () => {
  assert.equal(K.htmldenDuzMetin('<p>Merhaba&nbsp;<b>Ali</b></p><a href="https://o.com">site</a><br>son'), 'Merhaba Ali\nsite (https://o.com)\nson');
  const e = K.erteleSecenekleri(new Date('2026-12-09T10:00:00'));   // çarşamba
  assert.deepEqual(e.map(x => x.ad), ['Bugün daha sonra', 'Yarın', 'Bu hafta sonu', 'Gelecek hafta']);
  assert.equal(new Date(e[1].zaman).getHours(), 8); assert.equal(new Date(e[2].zaman).getDay(), 6); assert.equal(new Date(e[3].zaman).getDay(), 1);
  assert.deepEqual(K.erteleSecenekleri(new Date('2026-12-12T22:00:00')).map(x => x.ad), ['Yarın', 'Gelecek hafta']);   // cumartesi gece
  assert.equal(K.postaTarihi('2026-12-09T08:05:00', new Date('2026-12-09T10:00:00')), '08:05');
  assert.equal(K.postaTarihi('2025-01-02T08:05:00', new Date('2026-12-09T10:00:00')), '02.01.25');
  assert.equal(K.boyutYaz(500), '1 KB'); assert.equal(K.boyutYaz(1572864), '1,5 MB');
  const kisi = K.kisiler([p('1', { gonderen_ad: 'Ali', gonderen_adres: 'ali@o.com' }), p('2', { gonderen_adres: 'ali@o.com' }), p('3', { gonderildi: true, gonderen_adres: HESAP, alici: 'Veli <veli@o.com>' }), p('4', { gonderen_adres: HESAP })], HESAP);
  assert.deepEqual(kisi.map(x => [x.adres, x.ad, x.sayi]), [['veli@o.com', 'Veli', 3], ['ali@o.com', 'Ali', 2]]);
});
