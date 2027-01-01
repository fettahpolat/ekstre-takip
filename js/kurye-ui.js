/* Ayarlar > Dosya kuryesi: açma/kapama, Supabase'de duranları Drive'a taşıma, bilgisayardaki klasörden eksik dosyaları yükleme. */
import { sirayla } from './kurye.js';
import { ozet as ozetAl } from './belge.js';
import { metinDosyasi } from './dosya-metin.js';

const boy = n => (n >= 2 ** 30 ? (n / 2 ** 30).toFixed(1) + ' GB' : Math.round(n / 1048576) + ' MB');

/* Klasördeki dosyalardan eksik olanları bulur: önce boyuta bakılır, yalnız boyutu tutanların özeti hesaplanır.
   dosyalar: File[]; eksik: Map(özet → { boyut }). is(dosya, özet, eksik kaydı) her eşleşen için bir kez çağrılır. */
export async function klasordenYukle(dosyalar, eksik, is, ilerleme = () => {}) {
  const boyutlar = new Set([...eksik.values()].map(e => Number(e.boyut) || 0)), boyutsuz = boyutlar.has(0), verilen = new Set();
  const aday = dosyalar.filter(f => f.size > 0 && (boyutsuz || boyutlar.has(f.size))), hatalar = []; let yuklenen = 0, bakilan = 0;
  const r = await sirayla(aday, 3, async f => {
    try {
      const o = await ozetAl(await f.arrayBuffer()), e = eksik.get(o);
      if (e && !verilen.has(o)) { verilen.add(o); await is(f, o, e); yuklenen++; }
    } finally { ilerleme(++bakilan, aday.length, yuklenen); }
  });
  r.forEach((x, i) => { if (x.hata) hatalar.push(`${aday[i].name}: ${x.hata.message}`); });
  return { aday: aday.length, yuklenen, hatalar };
}

export function kuryeBolumu({ S, el, btn, kutu, uyari, calistir, acik, kaydet }) {
  const durum = el('p', { class: 'soluk', role: 'status' }), sonuc = el('div');
  let calisiyor = false;
  const tek = is => () => calistir(async () => {
    if (calisiyor) return; calisiyor = true; sonuc.replaceChildren();
    const dur = e => { e.preventDefault(); e.returnValue = ''; }; addEventListener('beforeunload', dur);
    try { await is(); } finally { calisiyor = false; removeEventListener('beforeunload', dur); }
  });
  const bitti = (yazi, hatalar) => { durum.textContent = ''; sonuc.replaceChildren(uyari(hatalar.length ? 's_' : '', yazi, hatalar.length ? ` ${hatalar.length} dosya olmadı; düğmeye yeniden basınca yalnız kalanlar denenir. İlk sorunlar: ${hatalar.slice(0, 3).join(' · ')}` : '')); };
  const dene = async () => { const d = await S.kuryeDurum(); if (!d.bagli) throw new Error(d.neden || 'Kurye Google Drive\'a bağlı değil.'); return d; };
  const ac = tek(async () => { durum.textContent = 'Kurye deneniyor…'; try { await dene(); } finally { durum.textContent = ''; } await kaydet(true); });
  const bak = tek(async () => {
    durum.textContent = 'Bakılıyor…';
    const [d, e, k] = await Promise.all([dene(), S.kuryeEksikleri(), S.depodakiKucukler()]), elde = [...e.eksik.values()].filter(x => x.elde).length;
    bitti(`Drive bağlı (${boy(d.dolu)}${d.sinir ? ' / ' + boy(d.sinir) : ''} dolu). Kuryede ${e.tasinan} dosya var. Kuryeye taşınmamış: ${elde} dosya. Supabase'de duran: ${e.depodaki.length} belge, ${k.length} küçük resim.`, []);
  });
  const tasi = tek(async () => {
    if (!confirm('Supabase\'de duran belgeler ve küçük resimler Drive\'a taşınacak. Her biri, Drive\'daki kopyası doğrulandıktan sonra Supabase\'den SİLİNİR. Devam?')) return;
    durum.textContent = 'Bakılıyor…'; await dene();
    const { depodaki } = await S.kuryeEksikleri(), kucuk = await S.depodakiKucukler(), l = [...depodaki.map(b => () => S.kuryeBelgeTasi(b)), ...kucuk.map(o => () => S.kucukTasi(o))]; let n = 0;
    const r = await sirayla(l, 4, async f => { try { await f(); } finally { durum.textContent = `Taşınıyor: ${++n} / ${l.length}. Bu sayfayı kapatmayın.`; } }), hatalar = r.filter(x => x.hata).map(x => x.hata.message);
    bitti(`${l.length - hatalar.length} dosya Drive'a taşındı.`, hatalar);
  });
  const gir = el('input', { type: 'file', multiple: true, hidden: true }); gir.setAttribute('webkitdirectory', '');
  gir.addEventListener('change', tek(async () => {
    const dosyalar = [...gir.files]; gir.value = ''; if (!dosyalar.length) return;
    const m = dosyalar.find(f => f.name === 'metinler.jsonl');   // hazır okunmuş yazılar: önce bunlar, arama hemen açılır
    if (m) {
      const l = metinDosyasi(await m.text()); await S.metinleriYaz(l, (n, t) => { durum.textContent = `${n} / ${t} dosyanın yazısı kaydedildi. Bu sayfayı kapatmayın.`; });
      if (dosyalar.length === 1) return bitti(`${l.length} dosyanın yazısı kaydedildi; sohbette içinde arama yapılabilir.`, []);
    }
    durum.textContent = 'Bakılıyor…'; await dene();
    const { eksik } = await S.kuryeEksikleri();
    const r = await klasordenYukle(dosyalar, eksik, async (f, o, e) => {
      const id = await S.kuryeKoy({ blob: f, ad: e.ad || f.name, tur: e.tur || f.type || 'application/octet-stream', ozet: o, klasor: e.klasor });
      await S.kuryeMesajYaz(e.mesajlar, id);
    }, (n, t, y) => { durum.textContent = `${n} / ${t} dosyaya bakıldı, ${y} dosya yüklendi. Bu sayfayı kapatmayın.`; });
    bitti(`${r.yuklenen} dosya Drive'a yüklendi. Klasördeki ${dosyalar.length - r.aday} dosya zaten yüklü ya da sitedeki hiçbir kayda ait değil.`, r.hatalar);
  }));
  /* Yeni gelen belge ve resimlerin yazısı bu tarayıcıda okunur; yarıda kalırsa düğme kaldığı yerden sürer */
  const oku = tek(async () => {
    durum.textContent = 'Okunmamış dosyalara bakılıyor…'; await dene();
    const l = [...(await S.metniOkunmamis()).values()], hatalar = []; let n = 0;
    if (!l.length) return bitti('Bütün belge ve resimlerin yazısı okunmuş.', []);
    const { dosyadanMetin, ocrKapat } = await import('./okuma.js');
    try {
      for (const d of l) {
        durum.textContent = `${n} / ${l.length} dosya okundu. Bu sayfayı kapatmayın.`;
        try {
          const b = await S.kuryeOku(d); if (!b) throw new Error('Drive\'da bulunamadı');
          const { metin } = await dosyadanMetin(await b.arrayBuffer(), d.tur === 'application/pdf' ? 'x.pdf' : 'x.jpg');
          await S.metinleriYaz([{ ozet: d.ozet, metin }]); n++;
        } catch (e) { hatalar.push(`${d.ad || 'Dosya'}: ${e.message}`); if (hatalar.length > 20 && !n) break; }
      }
    } finally { await ocrKapat(); }
    bitti(`${n} dosyanın yazısı okundu; sohbette içinde arama yapılabilir.`, hatalar);
  });
  return [el('h2', {}, 'Dosya kuryesi'), kutu(
    el('p', {}, acik ? 'Açık: dosyalar Google Drive\'da durur. Siz açınca kurye anında getirir; yeni dosya doğrudan Drive\'a gider, Supabase\'de yer kaplamaz.' : 'Kapalı: dosyalar Supabase\'de durur.'),
    el('p', { class: 'soluk' }, 'Dosyalar Drive\'daki "Muhasebe Dosyaları" klasöründedir. Oradan dosya silmeyin; silerseniz sitede açılmaz.'),
    el('div', { class: 'satir' }, acik ? btn('Durumu göster', bak) : btn('Kuryeyi aç', ac, 'ana'),
      acik ? btn('Klasörden yükle', () => { if (!calisiyor) gir.click(); }) : null, acik ? btn('Yeni dosyaların yazısını oku', oku) : null, acik ? btn('Supabase\'dekileri Drive\'a taşı', tasi) : null,
      acik ? btn('Kapat', () => calistir(async () => { if (confirm('Yeni dosyalar yine Supabase\'e kaydedilir. Kuryedeki dosyalar Drive\'da durur ama sitede sayfanın içinde açılmaz. Kapatılsın mı?')) await kaydet(false); })) : null),
    gir, durum, sonuc)];
}
