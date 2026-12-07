
/* ===== Bildirim ===== */
const env = (a) => Deno.env.get(a) || '';
const gizliAnahtar = () => JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY');
const tr = (s) => s.split('-').reverse().join('.');
const tl = (x) => Number(x).toLocaleString('tr-TR', { minimumFractionDigits: 2 }) + ' TL';

export function mesajSatirlari(veri, bugun, gunler) {
  const L = [];
  for (const x of takvim(veri, bugun, 31)) {
    const kalan = diffDays(bugun, x.tarih), ad = `${x.hesap.banka} ${x.hesap.ad}`;
    const ne = kalan === 0 ? 'BUGÜN' : `${kalan} gün kaldı`;
    if (x.gecikmis) {
      if (-kalan <= 7) L.push(`⚠️ GECİKMİŞ görünüyor: ${ad}, son ödeme ${tr(x.tarih)}, asgari ${tl(x.asgari)}, ödenen ${tl(x.odenen)}`);
      continue;
    }
    if (!gunler.includes(kalan)) continue;
    if (x.tur === 'kesim') L.push(`✂️ Hesap kesimi (${ne}, ${tr(x.tarih)}): ${ad}`);
    else if (x.tur === 'tahakkuk') L.push(`🏦 Ek hesap faiz günü (${ne}, ${tr(x.tarih)}): ${ad}`);
    else if (!x.odendi) {
      const ayrinti = !x.girildi ? 'ekstre henüz girilmedi'
        : `borç ${tl(x.borc)}, asgari ${tl(x.asgari)}, ödenen ${tl(x.odenen)}${x.asgariTamam ? ' (asgari tamam)' : ''}`;
      L.push(`💳 SON ÖDEME (${ne}, ${tr(x.tarih)}): ${ad}\n   ${ayrinti}`);
    }
  }
  return L;
}

async function telegram(metin) {
  for (let i = 0; i < metin.length; i += 3900) {
    const r = await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env('TELEGRAM_CHAT_ID'), text: metin.slice(i, i + 3900) }) });
    if (!r.ok) throw new Error(`Telegram ${r.status}: ${await r.text()}`);
  }
}
async function eposta(metin) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env('RESEND_API_KEY')}` },
    body: JSON.stringify({ from: env('EMAIL_FROM') || 'Ekstre Takip <onboarding@resend.dev>', to: [env('EMAIL_TO')], subject: 'Ekstre Takip hatırlatması', text: metin }) });
  if (!r.ok) throw new Error(`E-posta ${r.status}: ${await r.text()}`);
}

Deno.serve(async (istek) => {
  const cevap = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  // Yalnızca parolayı bilen zamanlayıcı çağırabilir
  if (env('CRON_SECRET').length < 20 || istek.headers.get('x-cron-secret') !== env('CRON_SECRET')) return cevap({ hata: 'yetkisiz' }, 401);
  try {
    const govde = await istek.json().catch(() => ({}));
    const db = createClient(env('SUPABASE_URL'), gizliAnahtar());
    const al = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
    const sahip = al(await db.from('sahip').select('user_id').single()).user_id;
    const oku = async (t) => {
      const out = [];
      for (let i = 0; ; i += 1000) {
        const p = al(await db.from(t).select('*').eq('user_id', sahip).order('id').range(i, i + 999));
        out.push(...p); if (p.length < 1000) return out;
      }
    };
    const [hesaplar, ekstreler, odemeler, ayarlar] = await Promise.all(['hesaplar', 'ekstreler', 'odemeler', 'ayarlar'].map(oku));
    const bildirim = ayarlar.find((a) => a.anahtar === 'bildirim')?.deger || {};
    // Kart borcuna yapılan para hareketleri de ödemedir (js/engine.js: hareketOdemeleri). 002 güncellemesi yapılmadıysa tablo yoktur; o zaman yalnız eski ödemeler sayılır.
    let hareketler = [];
    try { hareketler = await oku('para_hareketleri'); } catch (e) { if (!/does not exist|schema cache|PGRST205/.test(String(e.message))) throw e; }
    const veri = { hesaplar, ekstreler, odemeler, tumOdemeler: odemeler.concat(hareketOdemeleri(hareketler)), tatiller: ayarlar.find((a) => a.anahtar === 'tatiller')?.deger || [] };
    const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
    const satirlar = govde.test ? ['✅ Deneme mesajı: bildirimler çalışıyor.'] : mesajSatirlari(veri, bugun, bildirim.gunler || [7, 3, 1, 0]);
    if (!satirlar.length) return cevap({ sonuc: 'bugün gönderilecek bir şey yok' });
    const metin = `Ekstre Takip · ${tr(bugun)}\n\n${satirlar.join('\n\n')}`;
    const sonuc = {};
    const kanallar = [
      ['telegram', bildirim.telegram !== false && env('TELEGRAM_BOT_TOKEN') && env('TELEGRAM_CHAT_ID'), telegram],
      ['email', bildirim.email !== false && env('RESEND_API_KEY') && env('EMAIL_TO'), eposta],
    ];
    for (const [ad, acik, gonder] of kanallar) {
      if (!acik) { sonuc[ad] = 'kapalı veya ayarlanmamış'; continue; }
      const anahtar = `${bugun}:${ad}`;
      try {
        if (!govde.test && al(await db.from('bildirim_kaydi').select('anahtar').eq('anahtar', anahtar)).length) { sonuc[ad] = 'bugün zaten gönderildi'; continue; }
        await gonder(metin);
        if (!govde.test) al(await db.from('bildirim_kaydi').insert({ anahtar }));
        sonuc[ad] = 'gönderildi';
      } catch (e) { sonuc[ad] = 'HATA: ' + e.message; }
    }
    const hataVar = Object.values(sonuc).some((s) => s.startsWith('HATA'));
    return cevap(sonuc, hataVar ? 502 : 200);
  } catch (e) { return cevap({ hata: e.message }, 500); }
});
