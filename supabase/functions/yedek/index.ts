// @ts-nocheck
// Supabase Edge Function adı: yedek ("Verify JWT" kapalı; kendi anahtarını denetler)
// Kullanıcının Google hesabındaki betik (js/drive-yedek.js) çağırır. Kayıtları okur; son yedeğin tarihini ve dosyanın Drive'daki yerini yazar.
// Dosya siler: yalnız kullanıcı sitede "yalnız Drive'da sakla"yı açtıysa ve Drive'daki kopyanın içeriği daha önceki bir çalışmada doğrulandıysa (temizle).
import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (a) => Deno.env.get(a) || '';
const gizliAnahtar = () => JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY');
const SAYFA = 1000;
// js/store.js TABLOLAR ile aynı (tests/drive-yedek.test.mjs denetler): "Yedekten geri yükle" bu tabloları bekler
const TABLOLAR = ['sirketler', 'limit_gruplari', 'limit_gecmisi', 'hesaplar', 'santiyeler', 'cariler', 'oranlar', 'ayarlar', 'belgeler', 'postalar', 'faturalar', 'cari_hareketleri', 'ekstreler', 'odemeler', 'islemler', 'kmh_hareketleri', 'para_hareketleri', 'gelen_kutusu', 'isciler', 'puantaj', 'yemek_kayitlari', 'hakedisler', 'bordro', 'cekler', 'daireler', 'taksitler', 'vergi_odemeleri', 'tesellum', 'yapi_denetim', 'ortaklik', 'sozlesmeler', 'abonelikler', 'abonelik_odemeleri', 'sgk_dosyalari', 'santiye_belgeleri', 'asistan_mesajlari', 'asistan_onerileri', 'gelistirme_istekleri', 'butce_kalemleri', 'santiye_gunlugu', 'ay_kapanislari'];
const EK = ['sohbet_mesajlari', 'islem_gunlugu'];   // geri yüklenmez, yalnız saklanır

const ozet = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join('');
const cevap = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const postaYolu = (y) => /^[^/]+\/posta\/\d{4}\/\d{2}\/[^/]+$/.test(String(y || ''));   // js/posta-parca.js ile aynı
async function postadan(yol) {   // posta fonksiyonu eki posta sunucusundan getirir ve özetini denetler
  const r = await fetch(`${env('SUPABASE_URL')}/functions/v1/posta`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-cron-secret': env('CRON_SECRET') }, body: JSON.stringify({ islem: 'belge', yol }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).hata || `posta fonksiyonu yanıt vermedi (${r.status})`);
  return new Blob([await r.arrayBuffer()]);
}
const sayi = (x) => (Number.isSafeInteger(x) && x >= 0 ? x : 0);

Deno.serve(async (istek) => {
  try {
    const anahtar = istek.headers.get('x-yedek-anahtar') || '';
    if (istek.method !== 'POST' || !/^[0-9a-f]{64}$/.test(anahtar)) return cevap({ hata: 'yetkisiz' }, 401);
    const db = createClient(env('SUPABASE_URL'), gizliAnahtar());
    const al = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
    const sahip = al(await db.from('sahip').select('user_id').single()).user_id;
    const kayitli = al(await db.from('ayarlar').select('deger').eq('user_id', sahip).eq('anahtar', 'drive_yedek').limit(1))[0]?.deger?.ozet;
    if (!kayitli || (await ozet(anahtar)) !== kayitli) return cevap({ hata: 'yetkisiz' }, 401);

    const g = await istek.json().catch(() => ({}));
    const yalnizDrive = async () => al(await db.from('ayarlar').select('deger').eq('user_id', sahip).eq('anahtar', 'dosya_yeri').limit(1))[0]?.deger?.yalniz_drive === true;
    if (g.islem === 'plan') {
      const izler = al(await db.rpc('yedek_izleri', { sahip_id: sahip, tablolar: [...TABLOLAR, ...EK] }));
      return cevap({ tablolar: TABLOLAR.filter((t) => izler[t]), ek: EK.filter((t) => izler[t]), izler, yalniz_drive: await yalnizDrive() });
    }
    if (g.islem === 'tablo') {
      if (!TABLOLAR.includes(g.ad) && !EK.includes(g.ad)) return cevap({ hata: 'bilinmeyen tablo' }, 400);
      let q = db.from(g.ad).select('*').eq('user_id', sahip);
      if (g.sonra !== null && g.sonra !== undefined) q = q.gt('id', g.sonra);
      const satirlar = al(await q.order('id').limit(SAYFA));
      return cevap({ satirlar, devam: satirlar.length < SAYFA ? null : satirlar.at(-1).id });
    }
    const kotuYol = (y) => typeof y !== 'string' || !y.startsWith(sahip + '/') || y.split('/').includes('..');
    if (g.islem === 'dosya') {   // bağlantıyla inmeyen dosya için ikinci yol; posta ekinin tek yolu (dosya depoda değil, posta sunucusunda)
      if (kotuYol(g.yol)) return cevap({ hata: 'geçersiz yol' }, 400);
      const b = postaYolu(g.yol) ? await postadan(g.yol) : al(await db.storage.from('belgeler').download(g.yol)), v = new Uint8Array(await b.arrayBuffer());
      let icerik = '';
      for (let i = 0; i < v.length; i += 24576) icerik += btoa(String.fromCharCode(...v.subarray(i, i + 24576)));   // 3'ün katı: parçalar uç uca eklenebilir
      return cevap({ icerik, tur: b.type || 'application/octet-stream' });
    }
    if (g.islem === 'baglanti') {
      const yollar = Array.isArray(g.yollar) ? g.yollar : [];
      if (!yollar.length || yollar.length > 50 || yollar.some(kotuYol)) return cevap({ hata: 'geçersiz yol' }, 400);
      const depodaki = yollar.filter((y) => !postaYolu(y)), l = depodaki.length ? al(await db.storage.from('belgeler').createSignedUrls(depodaki, 600)) : [];
      return cevap({ adresler: Object.fromEntries(l.filter((x) => x.signedUrl && !x.error).map((x) => [x.path, x.signedUrl])) });
    }
    if (g.islem === 'drivede') {   // betik, Drive'daki kopyanın içerik özetini bildirir; belgenin kendi özetiyle tutarsa yeri yazılır
      const l = Array.isArray(g.dosyalar) ? g.dosyalar : [];
      if (!l.length || l.length > 50 || l.some((x) => kotuYol(x?.yol) || !/^[\w-]{10,100}$/.test(x.drive_id) || !/^[0-9a-f]{64}$/.test(x.ozet))) return cevap({ hata: 'geçersiz dosya' }, 400);
      const uyusmayan = [];
      for (const x of l) {
        const r = al(await db.from('belgeler').update({ drive_id: x.drive_id, drive_tarihi: new Date().toISOString() }).eq('user_id', sahip).eq('yol', x.yol).eq('ozet', x.ozet).select('id'));
        if (!r.length) uyusmayan.push(x.yol);
      }
      return cevap({ uyusmayan });
    }
    if (g.islem === 'temizle') {   // yollar: betiğin şu anda Drive'da gördüğü dosyalar
      const goren = new Set((Array.isArray(g.yollar) ? g.yollar : []).filter((y) => !kotuYol(y)));
      if (!goren.size || !(await yalnizDrive())) return cevap({ silinen: 0 });
      const once = new Date(Date.now() - 5 * 60e3).toISOString();   // aynı çalışmada doğrulanan silinmez, sonrakinde Drive'da yeniden görülünce silinir
      const adaylar = al(await db.from('belgeler').select('id, yol').eq('user_id', sahip).lt('drive_tarihi', once).is('depodan_silindi', null).limit(500)).filter((b) => goren.has(b.yol)).slice(0, 100);
      // Aktarım'da bekleyen ve henüz okunmamış dosya sitede okunacağı için kalır; okunmuşsa önerisi kayıtlıdır, kalkabilir
      const bekleyen = new Set(adaylar.length ? al(await db.from('gelen_kutusu').select('belge_id, taslak').eq('user_id', sahip).eq('durum', 'onay_bekliyor').in('belge_id', adaylar.map((b) => b.id))).filter((k) => !(k.taslak?.oneri || k.taslak?.ekstre || k.taslak?.durum_listesi)).map((k) => k.belge_id) : []);
      let silinen = 0;
      for (const b of adaylar.filter((x) => !bekleyen.has(x.id))) {   // önce satır işaretlenir: yarıda kalırsa dosya fazladan durur, kaybolmaz
        al(await db.from('belgeler').update({ depodan_silindi: new Date().toISOString() }).eq('user_id', sahip).eq('id', b.id));
        const r = postaYolu(b.yol) ? {} : await db.storage.from('belgeler').remove([b.yol]);
        if (r.error) { al(await db.from('belgeler').update({ depodan_silindi: null }).eq('user_id', sahip).eq('id', b.id)); throw new Error(r.error.message); }
        silinen++;
      }
      return cevap({ silinen });
    }
    if (g.islem === 'bitti') {
      const tarih = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
      const durum = { tarih, kayit: sayi(g.kayit), dosya: sayi(g.dosya), toplam: sayi(g.toplam), eksik: sayi(g.eksik), kalan: sayi(g.kalan), surum: sayi(g.surum) };
      const satir = [{ user_id: sahip, anahtar: 'drive_yedek_durum', deger: durum }];
      if (!durum.eksik && !durum.kalan) satir.push({ user_id: sahip, anahtar: 'son_yedek', deger: { tarih, tam: true, yer: 'drive' } });
      al(await db.from('ayarlar').upsert(satir, { onConflict: 'user_id,anahtar' }));
      return cevap({ tamam: true });
    }
    return cevap({ hata: 'bilinmeyen işlem' }, 400);
  } catch (e) { console.error(e.message); return cevap({ hata: 'sunucu hatası' }, 500); }
});
