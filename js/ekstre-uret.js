/* Ekstre üretici: bir kartın seçilen dönemi için bankanın hesap özetiyle aynı alanları hesaplar. Saf fonksiyonlardır: DOM, ağ ve veritabanı kullanmaz.
   Dönemler birbirine zincirlidir: dönem borcu = önceki dönem borcu + harcama + taksit + faiz + ücret − iade − ödeme.
   Banka ekstresi kayıtlı dönemde bankanın rakamı esastır; kayıtlı olmayan dönem bir önceki ekstreden hesaplanır (tahmin). */
import * as E from './engine.js';
import { sadelestir as n } from './belge.js';

const yv = E.yuvarla, num = E.num;
const topla = (l, f = x => x.tutar) => yv(l.reduce((t, x) => t + Math.round(num(f(x)) * 100), 0) / 100);

/* "2/3. taksit (toplam 8999,00 TL, işlem 12.09.2026)": harcama satırının açıklamasındaki taksit bilgisi (js/ekstre.js aynı biçimde yazar) */
export function taksitCoz(aciklama = '') {
  const m = /^(\d+)\/(\d+)\. taksit \(toplam ([\d.,]+) TL, işlem (\d{2})\.(\d{2})\.(\d{4})\)/.exec(aciklama || '');
  return m ? { no: +m[1], adet: +m[2], toplam: E.trSayi(m[3]), islem_tarihi: `${m[6]}-${m[5]}-${m[4]}` } : null;
}
export const taksitYaz = (no, adet, toplam, tarih) => `${no}/${adet}. taksit (toplam ${num(toplam).toFixed(2).replace('.', ',')} TL, işlem ${tarih.split('-').reverse().join('.')})`;
/* Taksit tutarı: kuruş artığı ilk taksittedir (8.999,00 / 3 = 2.999,66 + 2.999,67 + 2.999,67) */
export function taksitTutari(toplam, adet, no) {
  const t = Math.round(num(toplam) * 100), d = Math.round(t / adet);
  return (no === 1 ? t - d * (adet - 1) : d) / 100;
}
const taksitKalan = t => (t.no < t.adet ? { tutar: yv(taksitTutari(t.toplam, t.adet, 2) * (t.adet - t.no)), adet: t.adet - t.no } : null);

/* Kayıtlı ekstrenin satırları. Bankanın özeti saklıysa oradan, yoksa (eski kayıt) işlem ve ödemelerden. */
function kayitliSatirlar(veri, h, e, bas) {
  if (e.ek?.banka?.satirlar?.length) return e.ek.banka.satirlar;
  const s = hareketSatirlari(veri, h, bas, e.kesim_tarihi);
  for (const [alan, ad, tur] of [['gercek_faiz', 'DÖNEM FAİZİ', 'faiz'], ['gercek_kkdf', 'KKDF', 'kkdf'], ['gercek_bsmv', 'BSMV', 'bsmv'], ['gercek_ucret', 'KART ÜCRETİ', 'ucret']])
    if (num(e[alan])) s.push({ islem_tarihi: e.kesim_tarihi, aciklama: ad, tutar: num(e[alan]), alacak: false, tur, taksit: null, kalan: null, puan: null });
  return s;
}
/* (bas, bit] arasında kayıtlı ödeme, iade ve harcamalar */
function hareketSatirlari(veri, h, bas, bit) {
  const ic = x => x.hesap_id === h.id && x.tarih > bas && x.tarih <= bit, sira = (a, b) => a.tarih.localeCompare(b.tarih);
  return [
    ...E.odemeKaynagi(veri).filter(ic).sort(sira).map(o => ({ islem_tarihi: o.tarih, aciklama: o.aciklama || 'ÖDEME', tutar: num(o.tutar), alacak: true, tur: 'odeme', taksit: null, kalan: null, puan: null })),
    ...(veri.islemler || []).filter(ic).sort(sira).map(x => {
      const t = taksitCoz(x.aciklama), iade = num(x.tutar) < 0;
      return { islem_tarihi: t?.islem_tarihi || x.tarih, aciklama: x.alici, tutar: Math.abs(num(x.tutar)), alacak: iade, tur: iade ? 'iade' : /^nakit çekim/i.test(x.aciklama || '') ? 'nakit' : 'harcama',
        taksit: t ? { toplam: t.toplam, no: t.no, adet: t.adet } : null, kalan: t ? taksitKalan(t) : null, puan: null };
    }),
  ];
}
const ayniTaksit = (a, b) => a.taksit && b.taksit && a.taksit.no === b.taksit.no && a.taksit.adet === b.taksit.adet && a.islem_tarihi === b.islem_tarihi
  && Math.abs(num(a.taksit.toplam) - num(b.taksit.toplam)) < 0.005 && n(a.aciklama) === n(b.aciklama);

/* Önceki ekstreden (onceki: { ekstre, satirlar, puan, nakitOran }) ym döneminin ekstresini hesaplar */
function hesapla(veri, h, ym, onceki, oranlar, ucret = null) {
  const p = onceki.ekstre, ekstreler = [...veri.ekstreler.filter(e => !(e.hesap_id === h.id && e.donem >= p.donem)), p];
  const d = E.donemBilgisi(h, ym, ekstreler, veri.tatiller), kesim = d.kesim_tarihi;
  const f = E.kartFaizi({ hesap: h, ekstre: p, sonrakiKesim: kesim, oranlar, bugun: kesim, odemeler: E.donemOdemeleri(E.odemeKaynagi(veri), h.id, p.kesim_tarihi, kesim),
    iadeler: (veri.islemler || []).filter(x => x.hesap_id === h.id && num(x.tutar) < 0 && x.tarih > p.kesim_tarihi && x.tarih <= kesim) });
  const kayitli = hareketSatirlari(veri, h, p.kesim_tarihi, kesim), satirlar = kayitli.filter(s => s.alacak);
  const yaz = (aciklama, tutar, tur) => { if (tutar > 0) satirlar.push({ islem_tarihi: kesim, aciklama, tutar: yv(tutar), alacak: false, tur, taksit: null, kalan: null, puan: null }); };
  const s = h.ayarlar || {}, katilim = h.banka_turu === 'katilim';
  // Kart ücretini banka belirler: ekstre kayıtlıysa oradaki, değilse kart şablonundaki yıllık ücret
  yaz('YILLIK KART ÜCRETİ', ucret ?? (num(s.yillik_ucret_ayi) === Number(ym.slice(5)) ? num(s.yillik_ucret) : 0), 'ucret');
  yaz(katilim ? 'DÖNEM KÂR PAYI' : 'DÖNEM FAİZİ', f.donemFaizi, 'faiz');
  yaz(katilim ? 'GECİKME CEZASI' : 'GECİKME FAİZİ', f.gecikmeFaizi, 'faiz');
  const borclu = kayitli.filter(x => !x.alacak), eslesmemis = borclu.filter(x => x.taksit);   // elle veya PDF'ten girilmiş taksit ikinci kez eklenmez
  for (const x of onceki.satirlar) {
    if (!x.taksit || x.taksit.no >= x.taksit.adet) continue;
    const t = { ...x.taksit, no: x.taksit.no + 1 };
    const y = { islem_tarihi: x.islem_tarihi, aciklama: x.aciklama, tutar: x.kalan ? yv(x.kalan.tutar / x.kalan.adet) : taksitTutari(t.toplam, t.adet, t.no), alacak: false, tur: 'harcama', taksit: t, kalan: null, puan: null };
    if (t.no < t.adet) y.kalan = x.kalan ? { tutar: yv(x.kalan.tutar - y.tutar), adet: x.kalan.adet - 1 } : taksitKalan(t);
    const i = eslesmemis.findIndex(k => ayniTaksit(k, y));
    if (i >= 0) eslesmemis.splice(i, 1); else borclu.push(y);
  }
  satirlar.push(...borclu);
  const borc = yv(num(p.donem_borcu) + topla(satirlar.filter(x => !x.alacak)) - topla(satirlar.filter(x => x.alacak)));
  const faizUcret = topla(satirlar.filter(x => ['faiz', 'kkdf', 'bsmv', 'ucret'].includes(x.tur))), limit = E.etkinLimit(h, veri.limit_gecmisi || [], kesim);
  return { satirlar, oncekiBorc: num(p.donem_borcu), faiz: f, limit, oranYok: f.oranYok,
    ekstre: { hesap_id: h.id, donem: ym, kesim_tarihi: kesim, son_odeme_tarihi: d.son_odeme_tarihi, donem_borcu: borc, asgari_tutar: E.asgariOneri(h, borc, kesim, limit, faizUcret),
      nakit_tutar: Math.min(Math.max(0, borc), topla(satirlar.filter(x => x.tur === 'nakit'))), faizsiz_tutar: Math.min(Math.max(0, borc), faizUcret), ek: {} } };
}

function kayitliOnceki(veri, h, e) {
  const once = E.donemBilgisi(h, E.ayEkle(e.donem, -1), veri.ekstreler, veri.tatiller).kesim_tarihi, b = e.ek?.banka;
  return { ekstre: e, satirlar: kayitliSatirlar(veri, h, e, once), puan: b?.puan || null, nakitOran: b?.nakit_limiti && b?.limit ? b.nakit_limiti / b.limit : null };
}

/* Seçilen dönemin ekstresi. Dönüş: { kaynak: 'banka' | 'tahmin', ... } veya { hata }.
   secenek.hesapla: banka kaydı olsa bile bir önceki dönemden hesapla (karşılaştırma için). */
export function ekstreUret(veri, h, ym, { oranlar = E.oranListesi(veri.oranlar), bugun, hesapla: zorla = false } = {}) {
  if (h?.tur !== 'kart') return { hata: 'Ekstre yalnız kredi kartı için oluşturulur.' };
  const kayitlar = veri.ekstreler.filter(e => e.hesap_id === h.id).sort((a, b) => a.donem.localeCompare(b.donem));
  const kayit = kayitlar.find(e => e.donem === ym);
  let onceki = null, son = null, tahminSayisi = 0;
  if (!kayit || zorla) {
    const temel = kayitlar.filter(e => e.donem < ym).at(-1);
    if (!temel) return { hata: kayitlar.length ? `Bu kartın ilk kayıtlı ekstresi ${kayitlar[0].donem}. Daha eski dönem için o ayın ekstre PDF'ini yükleyin.` : 'Bu kart için kayıtlı ekstre yok. Son ekstre PDF\'ini yükleyin; sonraki dönemler kendiliğinden hesaplanır.' };
    onceki = kayitliOnceki(veri, h, temel);
    for (let a = E.ayEkle(temel.donem, 1), i = 0; ; a = E.ayEkle(a, 1), i++) {
      if (i >= 24) return { hata: 'Son kayıtlı ekstreden en çok 24 ay sonrası hesaplanır.' };
      son = hesapla(veri, h, a, onceki, oranlar, a === ym && kayit ? num(kayit.gercek_ucret) : null); tahminSayisi++;
      if (a === ym) break;
      onceki = { ...onceki, ekstre: son.ekstre, satirlar: son.satirlar };
    }
  }
  const banka = kayit && !zorla, b = banka ? kayit.ek?.banka : null;
  const k = banka ? kayitliOnceki(veri, h, kayit) : null;
  const e = banka ? kayit : son.ekstre, satirlar = banka ? k.satirlar : son.satirlar, borc = num(e.donem_borcu);
  const alacak = t => satirlar.filter(x => x.alacak && x.tur === t);
  const harcamalar = b?.harcamalar ?? yv(topla(satirlar.filter(x => !x.alacak)) - topla(alacak('iade'))), odemeler = b?.odemeler ?? topla(alacak('odeme'));
  const oncekiKayit = kayitlar.find(x => x.donem === E.ayEkle(ym, -1));
  const limit = b?.limit ?? E.etkinLimit(h, veri.limit_gecmisi || [], e.kesim_tarihi), nakitOran = onceki?.nakitOran ?? 0.25;
  const al = E.uygulananOran(h, oranlar, e.kesim_tarihi, 'alisveris', borc, { akdi: e.ek?.akdi, gecikme: e.ek?.gecikme }), na = E.uygulananOran(h, oranlar, e.kesim_tarihi, 'nakit', borc);
  const sonraki = E.donemBilgisi(h, E.ayEkle(ym, 1), [...veri.ekstreler.filter(x => x.hesap_id === h.id && x.donem === ym && banka)], veri.tatiller);
  const puan = b?.puan || (onceki?.puan ? { devreden: onceki.puan.kalan, kazanilan: 0, kullanilan: 0, kalan: onceki.puan.kalan, tl: onceki.puan.tl } : null);
  return {
    kaynak: banka ? 'banka' : 'tahmin', tahminSayisi, acik: !banka && e.kesim_tarihi > bugun, donem: ym, kesim_tarihi: e.kesim_tarihi, son_odeme_tarihi: e.son_odeme_tarihi, donem_borcu: borc, asgari_tutar: num(e.asgari_tutar),
    asgari_oran: b?.asgari_oran ?? (borc > 0 ? Math.round(num(e.asgari_tutar) / borc * 100) : E.asgariOrani(e.kesim_tarihi, limit)),
    onceki_borc: b?.onceki_borc ?? (banka ? (oncekiKayit ? num(oncekiKayit.donem_borcu) : null) : son.oncekiBorc), harcamalar, odemeler,
    kalan_taksit: b?.kalan_taksit ?? topla(satirlar, x => x.kalan?.tutar), limit, nakit_limiti: b?.nakit_limiti ?? yv(limit * nakitOran),
    oranlar: b?.oranlar || { akdi: al.akdi, gecikme: al.gecikme, nakit_akdi: na.akdi, nakit_gecikme: na.gecikme }, puan, satirlar,
    sonraki_kesim: b?.sonraki_kesim || sonraki.kesim_tarihi, sonraki_son_odeme: b?.sonraki_son_odeme || sonraki.son_odeme_tarihi, oranYok: !!son?.oranYok, ekstre: e,
  };
}

/* Bankanın ekstresi ile sistemin bir önceki dönemden hesapladığı aynı mı? Fark varsa kaydı eksik olan alan görünür. */
const ALANLAR = [['kesim_tarihi', 'Kesim tarihi', 'tarih'], ['son_odeme_tarihi', 'Son ödeme tarihi', 'tarih'], ['onceki_borc', 'Önceki dönem borcu'], ['harcamalar', 'Harcama, faiz ve ücret'], ['odemeler', 'Ödemeler'],
  ['faiz', 'Faiz ve vergisi'], ['kalan_taksit', 'Kalan taksit'], ['donem_borcu', 'Dönem borcu'], ['asgari_tutar', 'Asgari tutar'], ['limit', 'Limit']];
export function ekstreKarsilastir(veri, h, ym, secenek = {}) {
  const banka = ekstreUret(veri, h, ym, secenek);
  if (banka.hata || banka.kaynak !== 'banka') return null;
  if (!veri.ekstreler.some(e => e.hesap_id === h.id && e.donem === E.ayEkle(ym, -1))) return { baslangic: true, tamam: true, satirlar: [], farklar: [] };   // zincirin ilk halkası
  const sistem = ekstreUret(veri, h, ym, { ...secenek, hesapla: true });
  const faizi = x => topla(x.satirlar.filter(s => ['faiz', 'kkdf', 'bsmv'].includes(s.tur)));
  // Limit kademesi ayrıca denetlensin diye sistem tarafında kayıtlı limit kullanılır (ekstredeki değil)
  const satirlar = ALANLAR.map(([alan, ad, tip]) => {
    const b = alan === 'faiz' ? faizi(banka) : banka[alan], s = alan === 'faiz' ? faizi(sistem) : sistem[alan];
    return { alan, ad, tip: tip || 'para', banka: b, sistem: s, ayni: b === null || s === null || (tip === 'tarih' ? b === s : Math.abs(b - s) < 0.005) };
  });
  const farklar = satirlar.filter(x => !x.ayni);
  return { baslangic: false, tamam: !farklar.length, satirlar, farklar };
}

/* Kartın dönem zinciri: ilk kayıtlı ekstreden bugünkü döneme (ve bir sonraki kesime) kadar, eskiden yeniye */
export function ekstreZinciri(veri, h, secenek = {}) {
  const donemler = veri.ekstreler.filter(e => e.hesap_id === h.id).map(e => e.donem).sort();
  if (!donemler.length) return [];
  const bitis = [donemler.at(-1), E.ayEkle(secenek.bugun.slice(0, 7), 1)].sort().at(-1), l = [];
  for (let a = donemler[0], i = 0; a <= bitis && i < 240; a = E.ayEkle(a, 1), i++) {
    const e = ekstreUret(veri, h, a, secenek);
    l.push({ donem: a, e, kontrol: e.kaynak === 'banka' ? ekstreKarsilastir(veri, h, a, secenek) : null });
  }
  return l;
}
