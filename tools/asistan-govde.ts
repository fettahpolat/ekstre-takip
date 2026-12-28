
/* ===== Asistan fonksiyonu (Supabase Edge Function: asistan) =====
   Gizli anahtarlar (Supabase > Edge Functions > Secrets), değerleri Fettah girer:
   ANTHROPIC_API_KEY (Claude API anahtarı), isteğe bağlı ASISTAN_MODEL (varsayılan claude-sonnet-5-5), ASISTAN_GUNLUK_SINIR (varsayılan 150 soru),
   Claude yerine OpenAI uyumlu başka servis: ASISTAN_API_ADRES (.../v1 gibi, https), ASISTAN_API_ANAHTAR, ASISTAN_MODEL (üçü birlikte).
   CRON_SECRET (bildirim ile aynı; her sabah denetim raporu), TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID. */
const env = (a) => Deno.env.get(a) || '';
const gizliAnahtar = () => JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY');
const izinli = () => ['https://muhasebe.fettahpolat.dev', 'https://fettahpolat.dev', 'https://fettahpolat.github.io', ...env('PANEL_ADRESI').split(',').map(s => s.trim()).filter(Boolean)];
const al = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
const DENETIM_TABLOLARI = ['hesaplar', 'ekstreler', 'islemler', 'gelen_kutusu', 'postalar', 'santiyeler', 'cariler', 'cari_hareketleri', 'faturalar', 'para_hareketleri', 'asistan_onerileri', 'gelistirme_istekleri', 'puantaj', 'yemek_kayitlari', 'isciler', 'bordro', 'cekler', 'daireler', 'taksitler', 'vergi_odemeleri', 'tesellum', 'abonelikler', 'abonelik_odemeleri', 'sgk_dosyalari', 'santiye_belgeleri', 'ay_kapanislari', 'ayarlar'];

function cors(istek) {
  const o = istek.headers.get('origin') || '';
  return { 'Access-Control-Allow-Origin': izinli().includes(o) ? o : izinli()[0], 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info, x-cron-secret', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}
const bugunTR = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);

// Şirketler (029): her şirketin defteri ayrıdır; bu tablolar ortaktır. Tablo yoksa (029 çalıştırılmadıysa) süzgeç uygulanmaz.
const ORTAK_TABLO = ['oranlar', 'gelistirme_istekleri', 'ayarlar'];
async function sirketler(db, sahip) {
  const r = await db.from('sirketler').select('id,ad,varsayilan').eq('user_id', sahip).order('varsayilan', { ascending: false }).order('ad');
  return r.error || !r.data.length ? [null] : r.data;
}

function baglam(db, sahip, sirket) {
  const suz = (q, tablo) => (sirket && !ORTAK_TABLO.includes(tablo) ? q.eq('sirket_id', sirket.id) : q);
  const damga = sirket ? { sirket_id: sirket.id } : {};
  const oku = async (q) => {
    let s = suz(db.from(q.tablo).select(q.alanlar.length ? q.alanlar.join(',') : '*').eq('user_id', sahip), q.tablo);
    for (const [a, op, d] of q.filtre) s = op === 'is' ? s.is(a, d) : s[op](a, d);
    if (q.sirala) s = s.order(q.sirala.replace(/^-/, ''), { ascending: !q.sirala.startsWith('-') });
    const r = al(await s.limit(q.sinir)) || [];
    return r.map(({ user_id, sirket_id, ...x }) => x);
  };
  return {
    bugun: bugunTR(), oku, damga,
    hepsi: async () => Object.fromEntries(await Promise.all(DENETIM_TABLOLARI.map(async t => {
      const out = [];   // sunucu bir istekte en çok 1000 satır verir; sayfa sayfa okunur
      for (let i = 0; i < 50000; i += 1000) { const r = await suz(db.from(t).select('*').eq('user_id', sahip), t).order('id').range(i, i + 999); if (r.error) return [t, []]; out.push(...r.data); if (r.data.length < 1000) break; }
      return [t, out]; }))),
    oneriEkle: async (o) => al(await db.from('asistan_onerileri').insert({ ...o, ...damga, user_id: sahip }).select('id').single()),
    istekEkle: async (o) => al(await db.from('gelistirme_istekleri').insert({ ...o, user_id: sahip }).select('id').single()),
  };
}

async function claude(istek) {
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
    headers: { 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(istek) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = j?.error?.message || r.statusText;
    if (r.status === 401) throw new Error('Claude API anahtarı geçersiz (ANTHROPIC_API_KEY).');
    if (r.status === 429) throw new Error('Claude API kullanım sınırına ulaşıldı; biraz sonra tekrar deneyin.');
    if (/credit|balance|billing/i.test(m)) throw new Error('Claude API hesabında bakiye yok veya harcama sınırı doldu (console.anthropic.com > Billing).');
    throw new Error(`Claude API: ${m}`);
  }
  return j;
}

// OpenAI uyumlu servis (ASISTAN_API_ADRES girilmişse)
async function uyumluServis(istek) {
  const adres = env('ASISTAN_API_ADRES').replace(/\/+$/, '');
  if (!/^https:\/\//.test(adres)) throw new Error('ASISTAN_API_ADRES https:// ile başlamalı.');
  const r = await fetch(adres + '/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${env('ASISTAN_API_ANAHTAR')}`, 'content-type': 'application/json' }, body: JSON.stringify(openaiIstek(istek)) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 401 ? 'Çevrimiçi servis anahtarı geçersiz (ASISTAN_API_ANAHTAR).' : r.status === 429 ? 'Çevrimiçi servisin kullanım sınırına ulaşıldı; biraz sonra tekrar deneyin.' : `Çevrimiçi servis: ${j?.error?.message || r.status}`);
  return openaiCevap(j);
}

async function telegram(metin) {
  if (!env('TELEGRAM_BOT_TOKEN') || !env('TELEGRAM_CHAT_ID')) return false;
  for (let i = 0; i < metin.length; i += 3900) {
    const r = await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env('TELEGRAM_CHAT_ID'), text: metin.slice(i, i + 3900) }) });
    if (!r.ok) throw new Error(`Telegram ${r.status}`);
  }
  return true;
}

Deno.serve(async (istek) => {
  const c = cors(istek);
  const cevap = (o, durum = 200) => new Response(JSON.stringify(o), { status: durum, headers: { ...c, 'content-type': 'application/json; charset=utf-8' } });
  if (istek.method === 'OPTIONS') return new Response(null, { status: 204, headers: c });
  try {
    const db = createClient(env('SUPABASE_URL'), gizliAnahtar(), { auth: { persistSession: false } });
    const sahip = al(await db.from('sahip').select('user_id').single()).user_id;
    const govde = await istek.json().catch(() => ({}));
    const cron = env('CRON_SECRET').length >= 20 && istek.headers.get('x-cron-secret') === env('CRON_SECRET');
    if (!cron) {
      const jeton = (istek.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const u = jeton ? (await db.auth.getUser(jeton)).data?.user : null;
      if (!u || u.id !== sahip) return cevap({ hata: 'yetkisiz' }, 401);
    }
    const liste = await sirketler(db, sahip), secili = liste.find(s => s && s.id === govde.sirket) || liste[0];   // liste yalnız sahibin şirketleridir
    const ctx = baglam(db, sahip, secili);
    const islem = cron ? 'gunluk' : String(govde.islem || '');

    if (islem === 'denetim' || islem === 'gunluk') {
      if (islem === 'gunluk') {   // sabah raporu bütün şirketler için ayrı ayrı gider
        let sayi = 0, gitti = false;
        for (const s of liste) {
          const b = denetle(await baglam(db, sahip, s).hepsi(), ctx.bugun); sayi += b.length;
          gitti = await telegram((liste.length > 1 ? `${s.ad}\n` : '') + denetimMetni(b, ctx.bugun)) || gitti;
        }
        return cevap({ bulgular: sayi, telegram: gitti });
      }
      const b = denetle(await ctx.hepsi(), ctx.bugun);
      const gitti = false;
      return cevap({ bulgular: b, telegram: gitti });
    }
    if (islem === 'sohbet') {
      const uyumlu = !!env('ASISTAN_API_ADRES');
      if (uyumlu ? !(env('ASISTAN_API_ANAHTAR') && env('ASISTAN_MODEL')) : !env('ANTHROPIC_API_KEY')) return cevap({ hata: uyumlu ? 'ASISTAN_API_ADRES ile birlikte ASISTAN_API_ANAHTAR ve ASISTAN_MODEL de girilmeli.' : 'Çevrimiçi model için anahtar girilmemiş. Asistan sayfasında "Bu bilgisayardaki model"i seçin veya Supabase > Edge Functions > Secrets bölümüne ANTHROPIC_API_KEY ekleyin.' }, 400);
      const metin = String(govde.metin || '').trim().slice(0, 8000), oturum = String(govde.oturum || 'genel').slice(0, 64);
      if (!metin) return cevap({ hata: 'Boş mesaj.' }, 400);
      // Günlük soru sınırı (beklenmedik harcamaya karşı)
      const sinir = Number(env('ASISTAN_GUNLUK_SINIR') || 150);
      const kul = (al(await db.from('ayarlar').select('deger').eq('user_id', sahip).eq('anahtar', 'asistan_kullanim').limit(1)) || [])[0]?.deger || {};
      const sayi = kul.gun === ctx.bugun ? kul.sayi || 0 : 0;
      if (sayi >= sinir) return cevap({ hata: `Bugünkü soru sınırına (${sinir}) ulaşıldı. Sınırı ASISTAN_GUNLUK_SINIR ile değiştirebilirsiniz.` }, 429);
      al(await db.from('ayarlar').upsert({ user_id: sahip, anahtar: 'asistan_kullanim', deger: { gun: ctx.bugun, sayi: sayi + 1 } }, { onConflict: 'user_id,anahtar' }));
      const gecmis = (al(await (ctx.damga.sirket_id ? db.from('asistan_mesajlari').select('rol,metin').eq('sirket_id', ctx.damga.sirket_id) : db.from('asistan_mesajlari').select('rol,metin')).eq('user_id', sahip).eq('oturum', oturum).order('olusturma', { ascending: false }).limit(20)) || []).reverse();
      al(await db.from('asistan_mesajlari').insert({ user_id: sahip, ...ctx.damga, oturum, rol: 'kullanici', metin }));
      const r = await sohbet({ gecmis, metin, ctx, api: uyumlu ? uyumluServis : claude, model: env('ASISTAN_MODEL') || 'claude-sonnet-5-5' });
      al(await db.from('asistan_mesajlari').insert({ user_id: sahip, ...ctx.damga, oturum, rol: 'asistan', metin: r.metin, araclar: r.araclar }));
      return cevap(r);
    }
    return cevap({ hata: 'bilinmeyen işlem' }, 400);
  } catch (e) {
    return cevap({ hata: String(e?.message || e) }, 500);
  }
});
