/* Banka hesap özeti (ekstre) PDF'inden alan ayıklama ve öneri üretme. Saf fonksiyonlardır: DOM, ağ ve veritabanı kullanmaz.
   Yalnız Yapı Kredi örneğiyle doğrulandı; başka bankada bulamadığı alanı "eksik" diye işaretler, uydurmaz.
   Kişisel veri saklanmaz: ad, adres, müşteri numarası ve tam kart numarası sonuçta yoktur; yalnız kartın son 4 hanesi vardır. */
import { trSayi, fromDay, toDay, yuvarla, num, uygulananOran, oranListesi, hareketOdemeleri, etkinLimit, ayEkle } from './engine.js';
import { sadelestir as n } from './belge.js';
import { maskele } from './ekstre-fark.js';

const AY = { ocak: 1, subat: 2, mart: 3, nisan: 4, mayis: 5, haziran: 6, temmuz: 7, agustos: 8, eylul: 9, ekim: 10, kasim: 11, aralik: 12 };
const PARA = /(?:^|\s)([+-]?\d{1,3}(?:\.\d{3})*,\d{2})(?!\d)/;   // 1.234,56 (başında + veya -)
const BANKALAR = [['yapi ve kredi|yapi kredi|yapikredi', 'Yapı Kredi'], ['garanti', 'Garanti BBVA'], ['akbank', 'Akbank'], ['turkiye is bankasi|isbank', 'İş Bankası'],
  ['qnb', 'QNB'], ['ziraat', 'Ziraat Bankası'], ['halkbank|halk bankasi', 'Halkbank'], ['vakifbank|vakiflar bankasi', 'VakıfBank'], ['denizbank', 'Denizbank'],
  ['turk ekonomi', 'TEB'], ['ing bank', 'ING'], ['enpara', 'Enpara'], ['kuveyt turk', 'Kuveyt Türk'], ['albaraka', 'Albaraka'], ['fibabanka', 'Fibabanka'],
  ['odeabank', 'Odeabank'], ['sekerbank', 'Şekerbank'], ['anadolubank', 'Anadolubank'], ['hsbc', 'HSBC'], ['tom bank|tombank|\\btom\\b', 'TOM Bank']];

/* "1 Aralık 2026", "01.12.2026" → "2026-12-01" (geçersizse null) */
export function tarihOku(s) {
  const t = n(s);
  let g, a, y, m;
  if ((m = /(\d{1,2})\s+([a-z]+)\s+(\d{4})/.exec(t)) && AY[m[2]]) { g = +m[1]; a = AY[m[2]]; y = +m[3]; }
  else if ((m = /(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(t))) { g = +m[1]; a = +m[2]; y = +m[3]; }
  else return null;
  const iso = `${y}-${String(a).padStart(2, '0')}-${String(g).padStart(2, '0')}`;
  try { return a >= 1 && a <= 12 && fromDay(toDay(iso)) === iso ? iso : null; } catch { return null; }
}
/* "+5.717,26" → 5717.26 ; "-10,00" → -10 */
export function paraOku(s) {
  const m = /([+-])?\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+(?:\.\d{1,2})?)/.exec(String(s ?? ''));
  if (!m) return null;
  const v = trSayi(m[2]);
  return v === null ? null : (m[1] === '-' ? -v : v);
}

export function ekstreMi(metin = '') {
  const t = n(metin);
  return /hesap kesim tarihi/.test(t) && /son odeme tarihi/.test(t) && /donem borcu|toplam borc|hesap ozeti borcu/.test(t);
}

const sinifla = (aciklama, alacak) => {
  const d = n(aciklama);
  if (alacak) {
    if (/iptal|iade/.test(d)) return 'iade';
    return /odeme|tahsilat|havale|eft|fast|yatir/.test(d) ? 'odeme' : 'iade';
  }
  if (/kkdf/.test(d)) return 'kkdf';
  if (/bsmv/.test(d)) return 'bsmv';
  if (/faiz/.test(d)) return 'faiz';
  if (/\b(ucret|ucreti|aidat)\b/.test(d)) return 'ucret';
  if (/nakit (avans|cekim)|\batm\b/.test(d)) return 'nakit';
  return 'harcama';
};

export function ekstreAyikla(metin = '') {
  const satirlar = String(metin).split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const ns = satirlar.map(n);
  const bul = re => { for (const s of ns) { const m = re.exec(s); if (m) return m; } return null; };
  const uyarilar = [], eksik = [];

  const kesim = tarihOku(bul(/^(?:hesap kesim|kesim|hesap ozeti|ekstre)(?: kesim)? tarihi\s*:?\s*(.+)$/)?.[1]);
  const sonOdeme = tarihOku(bul(/^son odeme tarihi\s*:?\s*(.+)$/)?.[1]);
  const sonrakiKesim = tarihOku(bul(/^bir sonraki ay hesap kesim tarihi\s*:?\s*(.+)$/)?.[1]);
  const sonrakiSon = tarihOku(bul(/^bir sonraki ay son odeme tarihi\s*:?\s*(.+)$/)?.[1]);
  const para = re => { const m = bul(re); return m ? paraOku(m[1]) : null; };
  const borc = para(/^(?:toplam )?donem borcu\s*:?\s*([+-]?[\d.,]+)/);
  const asgariM = bul(/^(?:odenmesi gereken )?asgari (?:odeme )?tutar(?:\/oran)?[^:]*:\s*([\d.,]+)(?:\s*tl)?(?:\s*\/\s*%?\s*(\d+))?/);
  const onceki = para(/^onceki donem hesap ozeti borcu\s*:?\s*([+-]?[\d.,]+)/);
  const harcamalar = para(/^donem ici harcamalar\s*:?\s*([+-]?[\d.,]+)/), kalanTaksit = para(/^kalan toplam taksit tutari\s*:?\s*([\d.,]+)/);
  const puanM = bul(/^worldpuan\s+([\d.]+)\s+([\d.]+)\s+(-?[\d.]+)\s+([\d.]+)\s+([\d.,]+)/);   // devreden, kazanılan, kullanılan, kalan, TL karşılığı
  const tam = s => Number(String(s).replace(/\./g, ''));
  const limit = para(/^kart limiti\s*:?\s*([\d.,]+)/), musteriLimiti = para(/^musteri limiti\s*:?\s*([\d.,]+)/), nakitLimiti = para(/^nakit cekim limiti\s*:?\s*([\d.,]+)/);
  const kartM = bul(/kart numarasi\s*:?\s*\d{4}\s?[\d*]{2,4}\s?[\d*]{2,4}\s?[\d*]{0,4}\s?(\d{4})\b/) || bul(/kart numarasi\s*:?[\d* -]*?(\d{4})\s*$/);
  const oran = re => { const m = bul(re); return m ? [...m[0].matchAll(/%\s*(\d+,\d+)/g)].map(x => trSayi(x[1])) : []; };
  const akdi = oran(/^akdi faiz orani\b.*%/), gecikme = oran(/^gecikme faiz orani\b.*%/);

  const sayim = new Map();
  for (const [re, ad] of BANKALAR) { const c = (n(metin).match(new RegExp(re, 'g')) || []).length; if (c) sayim.set(ad, c); }
  const banka = [...sayim.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  // İşlem tablosu: başlık satırından "TOPLAM" satırına kadar
  const bas = ns.findIndex(s => /^islem tarihi\b/.test(s) && /tutar/.test(s));
  const bit = ns.findIndex((s, i) => i > bas && /^toplam\b/.test(s));
  const tablo = bas >= 0 ? satirlar.slice(bas + 1, bit >= 0 ? bit : undefined) : [];
  const satir = [], taninmayan = [];
  let tabloOnceki = null;
  for (const ham of tablo) {
    const nh = n(ham);
    let m;
    if ((m = /^onceki donem hesap ozeti borcu\s+([\d.,]+)/.exec(nh))) { tabloOnceki = paraOku(m[1]); continue; }
    if ((m = /^(\d{1,2}\s+[^\d\s]+\s+\d{4})\s+(.+)$/.exec(ham)) && tarihOku(m[1])) {
      const kalan = m[2], pm = PARA.exec(kalan);
      if (!pm) { taninmayan.push(ham); continue; }
      const tutarMetni = pm[1], tutarSayi = paraOku(tutarMetni);
      const aciklama = kalan.slice(0, pm.index).trim();
      const alacak = /^[+-]/.test(tutarMetni);
      const son = kalan.slice(pm.index + pm[0].length), kt = /(\d[\d.]*,\d{2})\s*\/\s*(\d+)/.exec(son), pu = /(?:^|\s)(-?\d[\d.]*)\s*$/.exec(kt ? son.slice(kt.index + kt[0].length) : son);
      satir.push({ islem_tarihi: tarihOku(m[1]), aciklama, tutar: Math.abs(tutarSayi), alacak, tur: sinifla(aciklama, alacak), taksit: null, kalan: kt ? { tutar: paraOku(kt[1]), adet: +kt[2] } : null, puan: pu ? tam(pu[1]) : null });
      continue;
    }
    if ((m = /(\d[\d.]*,\d{2})\s*tl\S{0,6}\s+islemin\s+(\d+)\s*\/\s*(\d+)\s*taksidi/.exec(nh)) && satir.length) {
      satir.at(-1).taksit = { toplam: paraOku(m[1]), no: +m[2], adet: +m[3] };
      continue;
    }
    taninmayan.push(ham);
  }
  for (const s of satir) if (s.tur === 'harcama') s.aciklama = s.aciklama.replace(/\s+[A-Z]{2}$/, '');   // satır sonundaki ülke kodu (TR)
  if (taninmayan.length) uyarilar.push(`Tabloda ${taninmayan.length} satır anlaşılamadı: ${taninmayan.slice(0, 3).map(maskele).join(' | ').slice(0, 160)}`);

  const toplam = k => yuvarla(satir.filter(s => s.tur === k).reduce((t, s) => t + s.tutar, 0));
  const ozet = Object.fromEntries(['harcama', 'odeme', 'iade', 'faiz', 'kkdf', 'bsmv', 'ucret', 'nakit'].map(k => [k, toplam(k)]));
  const oncekiBorc = onceki ?? tabloOnceki;
  // Satırlar toplamı dönem borcunu tutturuyor mu? (okumanın doğruluk kontrolü)
  const borclar = yuvarla(satir.filter(s => !s.alacak).reduce((t, s) => t + s.tutar, 0)), alacaklar = yuvarla(satir.filter(s => s.alacak).reduce((t, s) => t + s.tutar, 0));
  const beklenen = oncekiBorc === null || borc === null ? null : yuvarla(oncekiBorc + borclar - alacaklar);
  const tutuyor = beklenen !== null && Math.abs(beklenen - borc) < 0.02;
  if (!tutuyor && beklenen !== null) uyarilar.push(`Satırlar dönem borcunu tutturmuyor: önceki borç + borçlar − alacaklar = ${beklenen.toFixed(2)}, ekstrede ${borc.toFixed(2)}. Satırları kontrol edin.`);
  if (beklenen === null && satir.length) uyarilar.push('Önceki dönem borcu bulunamadığı için satır toplamı doğrulanamadı.');
  const baslikOdeme = para(/^donem ici odemeler\s*:?\s*([+-]?[\d.,]+)/);
  if (baslikOdeme !== null && Math.abs(Math.abs(baslikOdeme) - ozet.odeme) > 0.02) uyarilar.push(`Başlıktaki dönem içi ödemeler (${Math.abs(baslikOdeme).toFixed(2)}) satırlardaki ödemelerle (${ozet.odeme.toFixed(2)}) uyuşmuyor.`);

  if (!kesim) eksik.push('kesim tarihi'); if (!sonOdeme) eksik.push('son ödeme tarihi'); if (borc === null) eksik.push('dönem borcu');
  if (!asgariM) eksik.push('asgari tutar'); if (!kartM) eksik.push('kart son 4 hane'); if (!satir.length) eksik.push('işlem satırları');
  if (kesim && sonOdeme && sonOdeme <= kesim) uyarilar.push('Son ödeme tarihi kesimden sonra değil; tarihleri kontrol edin.');

  return {
    banka, kart_son4: kartM?.[1] || null, donem: kesim ? kesim.slice(0, 7) : null, kesim_tarihi: kesim, son_odeme_tarihi: sonOdeme,
    sonraki_kesim: sonrakiKesim, sonraki_son_odeme: sonrakiSon, donem_borcu: borc, asgari_tutar: asgariM ? paraOku(asgariM[1]) : null, asgari_oran: asgariM?.[2] ? +asgariM[2] : null,
    onceki_borc: oncekiBorc, harcamalar, odemeler: baslikOdeme === null ? null : Math.abs(baslikOdeme), kalan_taksit: kalanTaksit,
    puan: puanM ? { devreden: tam(puanM[1]), kazanilan: tam(puanM[2]), kullanilan: tam(puanM[3]), kalan: tam(puanM[4]), tl: paraOku(puanM[5]) } : null,
    limit, musteri_limiti: musteriLimiti, nakit_limiti: nakitLimiti,
    oranlar: { akdi: akdi[0] ?? null, nakit_akdi: akdi[2] ?? null, gecikme: gecikme[0] ?? null, nakit_gecikme: gecikme[2] ?? null },
    satirlar: satir, ozet, tutuyor, uyarilar, eksik, ...(taninmayan.length ? { taninmayan: taninmayan.slice(0, 10).map(maskele) } : {}),
  };
}

/* Bankanın bastığı özet: ekstrenin aynısı yeniden çizilsin ve dönemler birbirine bağlansın diye ekstreler.ek.banka içinde saklanır.
   Ad, adres, müşteri numarası ve tam kart numarası içermez. */
export const bankaOzeti = a => ({
  onceki_borc: a.onceki_borc ?? null, harcamalar: a.harcamalar ?? null, odemeler: a.odemeler ?? null, kalan_taksit: a.kalan_taksit ?? null, asgari_oran: a.asgari_oran ?? null,
  limit: a.limit ?? null, musteri_limiti: a.musteri_limiti ?? null, nakit_limiti: a.nakit_limiti ?? null, oranlar: a.oranlar || null, puan: a.puan || null,
  sonraki_kesim: a.sonraki_kesim || null, sonraki_son_odeme: a.sonraki_son_odeme || null, satirlar: a.satirlar || [],
});

/* Ayıklanan ekstreden, o anki verilere göre kayıt önerisi. Her ekran çiziminde yeniden hesaplanır (mükerrer durumu güncel kalsın diye).
   ctx: { hesaplar, ekstreler, islemler, odemeler, para_hareketleri, oranlar } */
export function ekstreOneri(a, ctx = {}) {
  const hesaplar = (ctx.hesaplar || []).filter(h => h.tur === 'kart');
  let adaylar = hesaplar.filter(h => a.kart_son4 && h.son4 === a.kart_son4);
  if (adaylar.length > 1 && a.banka) { const b = adaylar.filter(h => n(h.banka).includes(n(a.banka).split(' ')[0])); if (b.length) adaylar = b; }
  const yeniKartSecildi = ctx.hesapId === 'yeni';
  const hesap = yeniKartSecildi ? null : ctx.hesapId ? hesaplar.find(h => h.id === ctx.hesapId) || null : adaylar.length === 1 ? adaylar[0] : null;
  const uyarilar = [...(a.uyarilar || [])];
  if (yeniKartSecildi || ctx.hesapId) { /* kullanıcı seçti: kart uyarısı gerekmez */ }
  else if (adaylar.length > 1) uyarilar.push(`Son hanesi ${a.kart_son4} olan ${adaylar.length} kart var; hangisi olduğunu seçin.`);
  if (!adaylar.length && !yeniKartSecildi && !ctx.hesapId) uyarilar.push(a.kart_son4 ? `Son hanesi ${a.kart_son4} olan kayıtlı kart yok; kartı seçin veya yeni kart oluşturun.` : 'Kart numarası okunamadı; kartı seçin.');

  const hid = hesap?.id || null;
  const mevcutEkstre = hid && a.donem ? (ctx.ekstreler || []).find(e => e.hesap_id === hid && e.donem === a.donem) || null : null;
  const oz = a.ozet || {};
  const topla = (...k) => k.reduce((t, x) => t + (oz[x] || 0), 0);
  const ek = {};
  if (hesap && a.kesim_tarihi && a.donem_borcu !== null) {
    const r = uygulananOran(hesap, ctx.oranlar || oranListesi([]), a.kesim_tarihi, 'alisveris', a.donem_borcu);
    if (a.oranlar?.akdi != null && r.akdi != null && Math.abs(r.akdi - a.oranlar.akdi) > 0.005) ek.akdi = a.oranlar.akdi;
    if (a.oranlar?.gecikme != null && r.gecikme != null && Math.abs(r.gecikme - a.oranlar.gecikme) > 0.005) ek.gecikme = a.oranlar.gecikme;
  }
  const ekstre = {
    donem: a.donem, kesim_tarihi: a.kesim_tarihi, son_odeme_tarihi: a.son_odeme_tarihi, donem_borcu: a.donem_borcu, asgari_tutar: a.asgari_tutar ?? null,
    nakit_tutar: yuvarla(oz.nakit || 0), faizsiz_tutar: yuvarla(topla('faiz', 'kkdf', 'bsmv', 'ucret')),
    gercek_faiz: oz.faiz ? oz.faiz : null, gercek_kkdf: oz.kkdf ? oz.kkdf : null, gercek_bsmv: oz.bsmv ? oz.bsmv : null, gercek_ucret: oz.ucret ? oz.ucret : null, ek: { ...ek, banka: bankaOzeti(a) },
  };
  const onceki = hid && a.donem ? (ctx.ekstreler || []).find(e => e.hesap_id === hid && e.donem === ayEkle(a.donem, -1)) : null;
  if (onceki && a.onceki_borc != null && Math.abs(num(onceki.donem_borcu) - a.onceki_borc) > 0.004)
    uyarilar.push(`Bu ekstredeki önceki dönem borcu (${a.onceki_borc.toFixed(2)}) kayıtlı ${onceki.donem} ekstresinin borcuyla (${num(onceki.donem_borcu).toFixed(2)}) aynı değil. İki dönemden biri yanlış girilmiş olabilir.`);

  // Geçmiş: aynı satıcı için daha önce Germba / kişisel diye ayırdığınız seçim öneri olarak gelir
  const gecmis = new Map();
  for (const x of [...(ctx.islemler || [])].filter(x => x.sahip).sort((p, q) => String(p.tarih).localeCompare(String(q.tarih)))) gecmis.set(n(x.alici), x.sahip);
  const islemVar = (ctx.islemler || []).filter(x => x.hesap_id === hid);
  const islemler = [], iadeler = [], odemeler = [];
  const odemeVar = [...(ctx.odemeler || []), ...hareketOdemeleri(ctx.para_hareketleri || [])].filter(x => x.hesap_id === hid);
  for (const s of a.satirlar || []) {
    if (s.tur === 'harcama' || s.tur === 'nakit') {
      const tarih = s.taksit ? a.kesim_tarihi : s.islem_tarihi;   // taksit satırı özgün alışveriş tarihini taşır; her ay ayrı borç olduğu için kesim tarihine yazılır
      const not = s.taksit ? `${s.taksit.no}/${s.taksit.adet}. taksit (toplam ${s.taksit.toplam.toFixed(2).replace('.', ',')} TL, işlem ${s.islem_tarihi.split('-').reverse().join('.')})` : (s.tur === 'nakit' ? 'Nakit çekim' : null);
      const var_ = hid && islemVar.some(x => x.tarih === tarih && yuvarla(num(x.tutar)) === s.tutar && n(x.alici) === n(s.aciklama));
      const benzer = hid && !var_ && s.taksit ? islemVar.find(x => yuvarla(num(x.tutar)) === s.tutar && n(x.alici) === n(s.aciklama)) : null;
      const adi = hid && !var_ && !benzer ? islemVar.find(x => x.tarih === tarih && yuvarla(num(x.tutar)) === s.tutar) : null;   // kaydın adı sonradan düzeltilmiş olabilir
      islemler.push({ tarih, alici: s.aciklama, tutar: s.tutar, aciklama: not, sahip: gecmis.get(n(s.aciklama)) || null, mukerrer: !!var_,
        uyari: benzer ? `Aynı satıcı ve tutarda ${benzer.tarih} tarihli kayıt var (önceki taksit olabilir)` : adi ? `Aynı gün ve tutarda "${adi.alici}" kaydı var; aynı harcamaysa işaretlemeyin` : null, ...(adi ? { benzer: true } : {}) });
    } else if (s.tur === 'odeme') {
      const var_ = hid && odemeVar.some(x => x.tarih === s.islem_tarihi && yuvarla(num(x.tutar)) === s.tutar);
      odemeler.push({ tarih: s.islem_tarihi, tutar: s.tutar, aciklama: s.aciklama, mukerrer: !!var_ });
    } else if (s.tur === 'iade') {
      iadeler.push({ tarih: s.islem_tarihi, alici: s.aciklama, tutar: -s.tutar, aciklama: 'İade / iptal', mukerrer: !!(hid && islemVar.some(x => x.tarih === s.islem_tarihi && yuvarla(num(x.tutar)) === -s.tutar && n(x.alici) === n(s.aciklama))) });
    }
  }
  // Ortak limit grubundaki kartta ekstredeki limit, grubun kesim tarihindeki limitiyle karşılaştırılır
  const kayitliLimit = hesap?.grup_id ? etkinLimit(hesap, ctx.limit_gecmisi || [], a.kesim_tarihi || '9999-12-31') : num(hesap?.limit_tutari);
  const limitFarki = hesap && a.limit && (!hesap.grup_id || ctx.limit_gecmisi) && Math.abs(kayitliLimit - a.limit) > 0.004
    ? { kayitli: kayitliLimit, ekstrede: a.limit, ...(hesap.grup_id ? { grup_id: hesap.grup_id, tarih: a.kesim_tarihi } : {}) } : null;
  const hazir = (!!hesap || yeniKartSecildi) && a.tutuyor && !(a.eksik || []).length && !mevcutEkstre;
  return { hesap, yeniKartSecildi, adaylar, ekstre, mevcutEkstre, islemler, iadeler, odemeler, limitFarki, uyarilar, hazir,
    yeniKart: a.kart_son4 ? { banka: a.banka || 'Banka', son4: a.kart_son4, limit: a.limit ?? null, kesim_gunu: a.kesim_tarihi ? +a.kesim_tarihi.slice(8) : null,
      son_odeme_farki: a.kesim_tarihi && a.son_odeme_tarihi ? Math.round(toDay(a.son_odeme_tarihi) - toDay(a.kesim_tarihi)) : null } : null };
}
