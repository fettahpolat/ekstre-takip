/* Personel ay sonu: bize bağlı personelin aylık hakedişi, bankadan yatan asgarisi ve kalanı. Hesaplar js/personel.js'te; bağlamı (ctx) js/ui.js verir. */
import { el, tl, tr } from './dom.js';
import { NET_ASGARI, personelAyi, bordroHazirla, gunlukUcret, bizdenMi } from './personel.js';
import { yevmiyeKaynak } from './santiye-hesap.js';

const sec = { santiyeId: '', ay: '', sekil: 'nakit' }, soluk = m => el('p', { class: 'soluk' }, m), kurus = v => Math.round(Number(v || 0) * 100);
const oncekiAy = ay => { const [y, m] = ay.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
const ayinSonu = ay => { const [y, m] = ay.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

export function sayfa(ctx) {
  const { veri, S, bugun, btn, kutu, tablo, uyari, rozet } = ctx, bas = el('h1', {}, 'Personel ay sonu');
  if (veri.v9Yok || veri.v11Yok || veri.v16Yok || veri.v27Yok) return [bas, uyari('k', "Bu sayfa için Supabase SQL Editor'de supabase/migrations/027_personel.sql bir kez çalıştırılmalı. Mevcut verilere dokunmaz.")];
  const s = sec; s.ay ||= ctx.donemGunu !== bugun ? ctx.donemGunu.slice(0, 7) : Number(bugun.slice(8, 10)) <= 15 ? oncekiAy(bugun.slice(0, 7)) : bugun.slice(0, 7);
  if (!veri.santiyeler.some(x => x.id === s.santiyeId)) s.santiyeId = veri.santiyeler[0]?.id || '';
  const santiyeId = ctx.kilit || s.santiyeId, ay = s.ay, yil = ay.slice(0, 4), sayi = ctx.sayiYazi;
  if (!santiyeId) return [bas, uyari('s_', 'Önce bir şantiye ekleyin.')];
  const ayar = veri.ayarlar.find(a => a.anahtar === 'net_asgari')?.deger || {}, net = Number(ayar[yil] ?? NET_ASGARI[yil] ?? 0);
  const r = personelAyi({ ...veri, hareketler: veri.cari_hareketleri }, { santiyeId, ay, bugun }), hazir = net ? bordroHazirla(veri, { santiyeId, ay, net, bugun }) : [];
  const sgksiz = r.satirlar.filter(x => x.isci.sgkli === false && x.isci.aktif !== false), belirsiz = r.satirlar.filter(x => x.isci.sgkli == null), carisiz = r.satirlar.filter(x => !x.cari);
  const tarih = ayinSonu(ay) < bugun ? ayinSonu(ay) : bugun;

  const isle = async (x, gun, tutar, puantajdan) => {
    if (!x.cari) throw new Error(`${x.isci.ad} kişisinin carisi yok. İşçiler sekmesinde kişiyi açıp bir kez kaydedin.`);
    const g = x.isci.gunluk_ucret, y = { miktar: gun || null, birim: 'gün', birim_fiyat: g != null && kurus(tutar) === Math.round(gun * kurus(g)) ? g : null, tutar, aciklama: `Aylık hakediş ${ctx.ayYazi(ay)}: ${sayi(gun)} gün${puantajdan ? ' (puantajdan)' : ''}` };
    if (x.kayit) await S.guncelle('cari_hareketleri', x.kayit.id, y);
    else await S.ekle('cari_hareketleri', { santiye_id: santiyeId, cari_id: x.cari.id, tarih, tur: 'borc', kategori: 'Yevmiye', donem: ay, kaynak: yevmiyeKaynak(santiyeId, x.cari.id, ay), ...y });
  };
  const elle = async x => {
    if (!(Number(x.isci.gunluk_ucret) > 0)) throw new Error(`${x.isci.ad} için önce ücret girin (Puantaj ve yemek > İşçiler).`);
    const t = prompt(`${x.isci.ad}, ${ctx.ayYazi(ay)}: kaç gün? Günlük ${tl(x.isci.gunluk_ucret)} TL.`, x.gun ? String(x.gun).replace('.', ',') : ''); if (t == null) return;
    const gun = Number(t.trim().replace(',', '.')); if (!(gun > 0 && gun <= 62)) throw new Error('Gün 0 ile 62 arasında olmalı (yarım gün 0,5).');
    await isle(x, gun, Math.round(gun * kurus(x.isci.gunluk_ucret)) / 100, false); await ctx.yenile();
  };
  const ode = async (cari, tutar, t, sekil, aciklama) => S.ekle('cari_hareketleri', { santiye_id: santiyeId, cari_id: cari.id, tarih: t, donem: ay, tur: 'odeme', tutar, odeme_turu: sekil, fatura_turu: 'gayri_resmi', odeyen: 'Germba', alan: cari.ad, aciklama });
  const kapat = x => async () => {
    if (x.isci.sgkli === true && !x.bordroVar && x.hakedis > 0) throw new Error(`${x.isci.ad} SGK'lı ama bu ayın asgarisi bordroda yok. Önce "Asgari bordrosunu hazırla" deyin; yoksa asgari de elden ödenmiş olur.`);
    if (!confirm(`${x.isci.ad}: ${tl(x.kalan)} TL ${s.sekil === 'nakit' ? 'elden' : 'bankadan'} ödendi olarak yazılsın mı?`)) return;
    if (!x.islendi && x.hakedis > 0) await isle(x, x.puantajGun, x.puantajTutar, true);
    await ode(x.cari, x.kalan, bugun, s.sekil, `Ücret kalanı ${ctx.ayYazi(ay)}`); await ctx.yenile();
  };
  const isleneceek = r.satirlar.filter(x => x.cari && ((!x.islendi && x.puantajTutar > 0) || x.fark)), kisiler = r.satirlar.filter(x => x.cari);
  const avans = !kisiler.length ? null : ctx.form([
    { ad: 'cari', etiket: 'Personel', tip: 'secim', zorunlu: true, secenek: [['', 'Seçin'], ...kisiler.map(x => [x.cari.id, x.isci.ad])] }, { ad: 'tutar', etiket: 'Tutar (TL)', tip: 'para', zorunlu: true },
    { ad: 'tarih', etiket: 'Tarih', tip: 'tarih', zorunlu: true, deger: bugun }, { ad: 'sekil', etiket: 'Ödeme şekli', tip: 'secim', secenek: [['nakit', 'Elden (nakit)'], ['eft', 'Bankadan']] }, { ad: 'aciklama', etiket: 'Açıklama', deger: 'Avans' }],
  'Avansı kaydet', async o => { if (!(o.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.'); await ode(kisiler.find(x => x.cari.id === o.cari).cari, o.tutar, o.tarih, o.sekil, `${o.aciklama || 'Avans'} ${ctx.ayYazi(ay)}`); await ctx.yenile(); });

  const satir = x => [el('span', {}, el('b', {}, x.isci.ad), el('div', { class: 'soluk' }, [x.isci.kategori, x.isci.aylik_ucret ? `aylık ${tl(x.isci.aylik_ucret)}` : null, x.isci.gunluk_ucret != null ? `günlük ${tl(x.isci.gunluk_ucret)}` : 'ücret girilmemiş'].filter(Boolean).join(' · '))),
    x.isci.sgkli === true ? rozet("SGK'lı", 'y') : x.isci.sgkli === false ? rozet("SGK'sız", 'k') : rozet('Belirtilmedi', 's_'), el('span', {}, x.gun ? sayi(x.gun) : '—', x.pazar ? el('div', { class: 'soluk' }, `${x.pazar} pazar dahil`) : null), tl(x.devir), el('span', {}, tl(x.hakedis), x.harcama ? el('div', { class: 'soluk' }, `+ ${tl(x.harcama)} harcaması`) : null),
    el('span', {}, tl(x.asgari), x.asgariBekleyen ? el('div', { class: 'soluk' }, 'yatacak') : null), tl(x.odenen), el('b', {}, tl(x.kalan)),
    el('div', { class: 'satir yazdirma-yok' }, x.fark ? btn('Hakedişi güncelle', async () => { await isle(x, x.puantajGun, x.puantajTutar, true); await ctx.yenile(); }, 'kucuk ana') : null,
      !x.puantajGun && (!x.islendi || x.kayit) ? btn(x.islendi ? 'Günü düzelt' : 'Gün gir', () => elle(x), 'kucuk') : null,
      x.cari && x.kalan > 0 ? btn('Kalanı ödendi yap', kapat(x), 'kucuk ana') : null, x.cari ? btn('Cari', () => ctx.cariAc(x.cari.id, santiyeId), 'kucuk') : null)];
  return [bas,
    soluk("Bize bağlı personelin aylık hesabı. Örnek: aylık 60.000 TL, 30'a bölününce günlük 2.000 TL. 28 gün çalıştı, hakedişi 56.000 TL. Bankadan 28.075,50 TL asgari yattı, 5.000 TL avans aldı; kalan 22.924,50 TL. Taşeronun işçisi bu sayfada yoktur, onu taşeron öder."),
    soluk("Aylık ücreti 30'a bölünen personelde pazarlar ücretlidir ve kendiliğinden eklenir; yalnız çalışılan günleri yazın. Eksiksiz ay her zaman 30 gündür. Bir hafta hiç çalışmayana o pazar eklenmez. Pazarı ödemeyecekseniz o güne 0 yevmiye, pazar çalışana fazladan ödeyecekseniz 2 yevmiye yazın."),
    el('div', { class: 'satir filtre yazdirma-yok' }, ctx.kilit ? null : el('select', { onchange: e => { s.santiyeId = e.target.value; ctx.ciz(); } }, veri.santiyeler.map(x => el('option', { value: x.id, selected: x.id === santiyeId }, x.ad))),
      el('input', { type: 'month', value: ay, onchange: e => { if (e.target.value) { s.ay = e.target.value; ctx.ciz(); } } }),
      el('label', {}, 'Kalan nasıl ödeniyor', el('select', { onchange: e => { s.sekil = e.target.value; } }, [['nakit', 'Elden (nakit)'], ['eft', 'Bankadan']].map(([v, y]) => el('option', { value: v, selected: s.sekil === v }, y)))), btn('Yazdır / PDF olarak kaydet', () => window.print())),
    el('h2', {}, `${ctx.santiyeAdi(santiyeId)} · ${ctx.ayYazi(ay)}`),
    el('div', { class: 'izgara' }, [['Hakediş', r.toplam.hakedis], ['Bankadan asgari', r.toplam.asgari], ['Avans ve ödenen', r.toplam.odenen], ['Kalan', r.toplam.kalan]].map(([a, t]) => kutu(el('div', { class: 'soluk' }, a), el('b', {}, `${tl(t)} TL`)))),
    sgksiz.length ? uyari('k', el('b', {}, `${sgksiz.length} personel SGK'sız görünüyor: `), sgksiz.map(x => x.isci.ad).join(', '), '. Tespit edilirse kişi başı ceza kesilir, iş kazasında masrafın tamamı size dönebilir. İşe girişini mali müşavirle bildirin.') : null,
    belirsiz.length ? uyari('s_', `SGK durumu seçilmemiş: ${belirsiz.map(x => x.isci.ad).join(', ')}. Puantaj ve yemek > İşçiler'den seçin.`) : null,
    carisiz.length ? uyari('s_', `Carisi açılmamış: ${carisiz.map(x => x.isci.ad).join(', ')}. İşçiler sekmesinde kişiyi açıp kaydedin.`) : null,
    r.satirlar.some(x => x.asgari > 0 && kurus(x.asgari) > kurus(x.hakedis)) ? uyari('s_', 'Asgarisi hakedişinden fazla olan kişi var; gün sayısını veya bordrodaki SGK gününü kontrol edin.') : null,
    el('div', { class: 'satir yazdirma-yok' }, isleneceek.length ? btn(`1. Hakedişleri cariye işle (${isleneceek.length})`, async () => { for (const x of isleneceek) await isle(x, x.puantajGun, x.puantajTutar, true); await ctx.yenile(); }, 'ana') : null,
      hazir.length ? btn(`2. Asgari bordrosunu hazırla (${hazir.length} kişi)`, async () => {
        if (!confirm(`${hazir.map(b => `${b.ad}: ${b.sgk_gun} gün, ${tl(b.asgari_tutar)} TL`).join('\n')}\n\nBordroya "ödenecek" olarak yazılsın mı? SGK gününü mali müşavirin bordrosuyla karşılaştırın.`)) return; await S.ekle('bordro', hazir); await ctx.yenile(); }, 'ana') : null, btn('Bordroya git', () => ctx.git(...(ctx.kilit ? ['santiye', ctx.kilit, 'bordro'] : ['bordro'])))),
    tablo(['Personel', 'SGK', 'Gün', 'Önceki aydan', 'Hakediş', 'Bankadan asgari', 'Avans / ödenen', 'Kalan', ''], r.satirlar.map(satir), { sayisal: [2, 3, 4, 5, 6, 7], bos: "Bu şantiyede bize bağlı personel yok. Puantaj ve yemek > İşçiler'den ekleyin.", alt: ['Toplam', '', '', tl(r.toplam.devir), tl(r.toplam.hakedis), tl(r.toplam.asgari), tl(r.toplam.odenen), tl(r.toplam.kalan), ''] }),
    avans ? el('details', { class: 'yazdirma-yok' }, el('summary', {}, 'Avans veya ara ödeme gir'), kutu(avans)) : null,
    el('details', { class: 'yazdirma-yok' }, el('summary', {}, `Net asgari ücret (${yil}): ${net ? tl(net) + ' TL' : 'girilmemiş'}`), ctx.form([{ ad: 'net', etiket: `${yil} aylık net asgari ücret (TL)`, tip: 'para', zorunlu: true, deger: net || '' }], 'Kaydet', async o => { if (!(o.net > 0)) throw new Error('Tutar sıfırdan büyük olmalı.'); await ctx.ayarYaz('net_asgari', { ...ayar, [yil]: o.net }); await ctx.yenile(); })),
    soluk('Kalanı ödeme kaydı "gayri resmi" işaretlenir: bordroda olmadığı için resmi listelere girmez, sizin hesabınızda görünür. Ücretin tamamının bordroda ve bankada görünmesi gerekir; farkı mali müşavirle konuşun.')].flat().filter(Boolean);
}

/* İşçi formunun kaydı: bize bağlı personelin kendi carisi yoksa açar. Döner: cari id */
export async function personelCarisi(ctx, ad, onceki, brans) {
  const { veri, S } = ctx, eski = onceki?.cari_id ? veri.cariler.find(c => c.id === onceki.cari_id) : null;
  if (onceki?.cari_id && bizdenMi(onceki, eski)) { if (eski.ad !== ad.trim() && !veri.cariler.some(c => c.id !== eski.id && ctx.sadelestirAd(c.ad) === ctx.sadelestirAd(ad))) await S.guncelle('cariler', eski.id, { ad: ad.trim() }); return eski.id; }
  const c = veri.cariler.find(x => ctx.sadelestirAd(x.ad) === ctx.sadelestirAd(ad));
  if (c && c.tur && c.tur !== 'personel') throw new Error(`"${c.ad}" adında başka türde bir cari var. Personelin adını ayırt edici yazın (örn. sonuna "personel" ekleyin).`);
  if (c) { if (!c.tur) await S.guncelle('cariler', c.id, { tur: 'personel' }); return c.id; }
  const [y] = await S.ekle('cariler', { ad: ad.trim(), tur: 'personel', ...(brans && !veri.v15Yok ? { brans } : {}) }); return y.id;
}
export { gunlukUcret };
