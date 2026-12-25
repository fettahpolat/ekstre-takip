/* Finans > Resmi ve gerçek hesap (şantiyede: Cariler > Resmi ve gerçek hesap). Hesaplar js/resmi.js'te; bağlamı (ctx) js/ui.js verir. */
import { el, tl, tr } from './dom.js';
import { MEVZUAT as M, nakitAsimlari, eldenUcret, belgeFarki, tevkifatKontrol } from './resmi.js';

const soluk = m => el('p', { class: 'soluk' }, m);
export function sayfa(ctx) {
  const { veri, bugun, kilit: id, btn, kutu, tablo, uyari, rozet } = ctx, burada = x => !id || x.santiye_id === id;
  const hareketler = ctx.hareketler(), h = hareketler.filter(burada), f = veri.faturalar || [], ad = x => (x.cari_id ? ctx.cariAdi(x.cari_id) : x.alan);
  const b = belgeFarki({ hareketler, faturalar: f, cariler: veri.cariler }, id || ''), nakit = nakitAsimlari(h, { bugun }), ucret = eldenUcret(h, veri.cariler), tev = tevkifatKontrol(f, veri.cariler).filter(x => burada(x.fatura));
  const sekilsiz = h.filter(x => (x.tur === 'odeme' || x.tur === 'pesin') && !x.odeme_turu && !x.kaynak).length, acil = nakit.filter(x => x.bildirilebilir);
  return [el('h1', {}, 'Resmi ve gerçek hesap'),
    soluk('Sahada yapılan iş ile elinizdeki belge arasındaki fark. Amaç eksik faturayı, fişi ve bordroyu zamanında tamamlamaktır. İç kontroldür, resmî kaydın yerine geçmez; eksikleri mali müşavirinizle konuşup kapatın.'),
    bugun.slice(0, 4) > String(M.yil) ? uyari('s_', `Aşağıdaki sınır ve cezalar ${M.yil} yılına ait. ${bugun.slice(0, 4)} rakamlarını mali müşavirinizden alıp güncelletin.`) : null,
    acil.length ? uyari('k', el('b', {}, 'Bugün yapılacak: '), acil.map(x => `${ad(x)} için ${tr(x.tarih)} tarihli ${tl(x.toplam)} TL nakit ödeme`).join('; '), `. ${acil.map(x => tr(x.bildirimSon)).sort()[0]} gününe kadar vergi dairesine kendiliğinden bildirilirse ödeyene ceza kesilmez. Mali müşavirinizi arayın.`) : null,
    el('div', { class: 'izgara' }, [['Yapılan iş / alınan mal', tl(b.toplam.is) + ' TL'], ['Belgeli bölüm', b.toplam.oran == null ? '—' : `%${String(b.toplam.oran).replace('.', ',')}`], ['Belgesi eksik', tl(b.toplam.eksik) + ' TL'], ['Gayri resmi ödenen', tl(b.toplam.gayriOdenen) + ' TL']].map(([a, t]) => kutu(el('div', { class: 'soluk' }, a), el('b', {}, t)))),
    el('h2', {}, 'Belgesi eksik iş'), soluk('Örnek: taşeron 100.000 TL\'lik iş yaptı, 40.000\'i için fatura kesti, işçisine 28.000 bordrodan ödendi. Kalan 32.000 TL\'nin belgesi eksiktir; gider yazılamaz.'),
    tablo(['Cari', 'Yapılan iş / mal', 'Faturalı', 'Fişli', 'Bordrolu', 'Belgesi eksik', 'Belgeli', ''], b.satirlar.map(x => [el('b', {}, x.ad), tl(x.is), tl(x.faturali), tl(x.fis), tl(x.bordro), tl(x.eksik), x.eksik ? rozet(`%${String(x.oran).replace('.', ',')}`, x.oran < 50 ? 'k' : 's_') : rozet('Tamam', 'y'), btn('Cariye git', () => ctx.cariAc(x.cariId, id || undefined), 'kucuk')]),
      { sayisal: [1, 2, 3, 4, 5], bos: 'Henüz iş veya mal kaydı yok.' }),
    el('h2', {}, `${tl(M.nakitSiniri).replace(',00', '')} TL'yi aşan nakit`), soluk('Aynı gün aynı kişiyle yapılan nakit işlemler toplanır: 10.000 + 10.000 + 11.000 sınırı aşar. Bir fatura farklı günlerde parça parça nakit ödenirse de toplamına bakılır; o durumu burada göremezsiniz, bankadan ödeyin.'),
    tablo(['Tarih', 'Kişi / firma', 'Yön', 'Nakit toplam', 'Olası ceza (en az)', 'Durum'], nakit.map(x => [tr(x.tarih), ad(x), x.yon === 'odeme' ? 'Ödeme' : 'Tahsilat', `${tl(x.toplam)} (${x.adet} işlem)`, tl(x.ceza), x.bildirilebilir ? rozet(`Bildirim son gün ${tr(x.bildirimSon)}`, 'k') : rozet('Süre geçti', 's_')]),
      { sayisal: [3, 4], bos: 'Sınırı aşan nakit işlem yok.' }),
    sekilsiz ? soluk(`${sekilsiz} ödemede "Ödeme şekli" boş; nakit olup olmadığı bilinmediği için burada görünmez.`) : null,
    ucret.length ? [el('h2', {}, 'Elden verilen ücret'), soluk(`Türkiye genelinde ${M.ucretIsciEsigi} ve daha çok işçisi olan işveren ücreti bankadan öder. Ceza kişi başı ayda ${tl(M.ucretCezasi)} TL. Elden verilen ücret "ödendi" diye ispatlanamaz; işçi yeniden isteyebilir.`),
      tablo(['Ay', 'Kişi', 'Elden ödenen', 'Olası ceza'], ucret.map(x => [ctx.ayYazi(x.ay), String(x.kisi), tl(x.toplam), tl(x.kisi * M.ucretCezasi)]), { sayisal: [1, 2, 3] })] : null,
    tev.length ? [el('h2', {}, 'Tevkifatı kontrol edilecek faturalar'), soluk('Bu faturalarda KDV\'nin bir bölümünü satıcıya değil vergi dairesine ödemeniz gerekebilir. Faturayı ödemeden mali müşavire sorun.'),
      tablo(['Tarih', 'Fatura', 'Firma', 'Tür', 'KDV', 'Beklenen tevkifat'], tev.map(x => [tr(x.fatura.tarih), x.fatura.fatura_no, x.fatura.karsi_unvan || '—', `${x.tur} ${x.pay}/10`, tl(x.fatura.kdv), tl(x.beklenen)]), { sayisal: [4, 5] })] : null,
    el('details', {}, el('summary', {}, 'Kullanılan kurallar'), tablo(['Kural', `${M.yil} değeri`], [
      ['Nakit ödeme ve tahsilat sınırı (aynı gün, aynı kişi)', `${tl(M.nakitSiniri)} TL`], ['Sınırı aşan nakdin cezası, iki tarafa ayrı ayrı', `Tutarın %${M.nakitCezaYuzde}'u, en az ${tl(M.nakitCezaAlt)} TL (birinci sınıf tüccar)`], ['Ödeyenin cezasız bildirim süresi', `${M.bildirimIsGunu} iş günü`],
      ['Ücreti bankadan ödeme zorunluluğu', `${M.ucretIsciEsigi} işçi`], ['Yapım işinde KDV tevkifatı', `${M.yapimTevkifat.pay}/10; iş toplamı KDV dahil ${tl(M.yapimTevkifat.altSinir)} TL ve üstüyse`], ['Yapı denetimde KDV tevkifatı', `${M.yapiDenetimPay}/10; firmanın o şantiyedeki toplamı KDV dahil ${tl(M.tevkifatAltSinir[M.yil])} TL'yi aşıyorsa`]]),
      soluk(`Son kontrol ${tr(M.kontrol)}. Bilgiler meslek sitelerinden derlendi; uygulamadan önce mali müşavirinize onaylatın.`))].flat().filter(Boolean);
}
