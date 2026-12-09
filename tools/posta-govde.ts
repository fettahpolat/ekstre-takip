
/* ===== Posta fonksiyonu (Supabase Edge Function: posta) =====
   Gizli anahtarlar (Supabase > Edge Functions > Secrets), değerlerini yalnız Fettah girer:
   POSTA_SUNUCU (mail.germbainsaat.com), POSTA_KULLANICI (info@germbainsaat.com), POSTA_SIFRE, isteğe bağlı POSTA_PORT (993),
   CRON_SECRET (bildirim ile aynı), isteğe bağlı TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID (karantina uyarısı), PANEL_ADRESI. */
const env = (a) => Deno.env.get(a) || '';
const gizliAnahtar = () => JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY');
const izinli = () => (env('PANEL_ADRESI') || 'https://fettahpolat.github.io').split(',').map(s => s.trim());
const al = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };

function cors(istek) {
  const o = istek.headers.get('origin') || '';
  return { 'Access-Control-Allow-Origin': izinli().includes(o) ? o : izinli()[0], 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info, x-cron-secret', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}

function vtBagdastir(db, kullanici) {
  return {
    postaVar: async (h, o) => (al(await db.from('postalar').select('id').eq('user_id', kullanici).eq('hesap', h).eq('ozet', o).limit(1)) || []).length > 0,
    postaEkle: async (s) => { al(await db.from('postalar').insert(s)); },
    belgeBul: async (o) => (al(await db.from('belgeler').select('id').eq('user_id', kullanici).eq('ozet', o).limit(1)) || [])[0] || null,
    belgeEkle: async (s) => al(await db.from('belgeler').insert(s).select('id').single()),
    dosyaYaz: async (yol, bayt, tur) => { const r = await db.storage.from('belgeler').upload(yol, bayt, { contentType: tur, upsert: false }); if (r.error && !/exists|Duplicate/i.test(r.error.message)) throw new Error(r.error.message); },
    kutuEkle: async (s) => { al(await db.from('gelen_kutusu').insert(s)); },
    ayarOku: async (k) => (al(await db.from('ayarlar').select('deger').eq('user_id', kullanici).eq('anahtar', k).limit(1)) || [])[0]?.deger,
    ayarYaz: async (k, v) => { al(await db.from('ayarlar').upsert({ user_id: kullanici, anahtar: k, deger: v }, { onConflict: 'user_id,anahtar' })); },
  };
}

async function telegramUyar(metin) {
  if (!env('TELEGRAM_BOT_TOKEN') || !env('TELEGRAM_CHAT_ID')) return;
  await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: env('TELEGRAM_CHAT_ID'), text: metin.slice(0, 3900) }) }).catch(() => {});
}

Deno.serve(async (istek) => {
  const c = cors(istek);
  const cevap = (o, durum = 200) => new Response(JSON.stringify(o), { status: durum, headers: { ...c, 'content-type': 'application/json; charset=utf-8' } });
  if (istek.method === 'OPTIONS') return new Response(null, { status: 204, headers: c });
  let imap = null;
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
    const islem = String(govde.islem || 'tara');
    // Zamanlanmış görev (cron) yalnız tarama ve geçmiş taraması yapabilir; içerik getirme/taşıma panelden, giriş yapmış sahiple olur.
    if (cron && !['tara', 'ara', 'gecmis'].includes(islem)) return cevap({ hata: 'yetkisiz' }, 401);
    if (!env('POSTA_SIFRE') || !env('POSTA_SUNUCU') || !env('POSTA_KULLANICI')) return cevap({ hata: 'Posta ayarları girilmemiş: Supabase > Edge Functions > Secrets bölümüne POSTA_SUNUCU, POSTA_KULLANICI ve POSTA_SIFRE ekleyin.' }, 400);
    const hesap = env('POSTA_KULLANICI').toLowerCase();
    imap = new ImapFlow({ host: env('POSTA_SUNUCU'), port: Number(env('POSTA_PORT') || 993), secure: env('POSTA_TLS') !== 'kapali',   // kapali: yalnız yerel testte
      auth: { user: hesap, pass: env('POSTA_SIFRE') }, logger: false, socketTimeout: 90000 });
    await imap.connect();
    const vt = vtBagdastir(db, sahip);
    const ayristir = (k) => PostalMime.parse(k);
    const satir = async () => { const r = al(await db.from('postalar').select('*').eq('user_id', sahip).eq('id', govde.id).single()); if (!r.uid) throw new Error('Postanın sunucudaki yeri bilinmiyor; "Şimdi tara" ile yenileyin.'); return r; };

    if (islem === 'test') return cevap({ tamam: true, hesap, klasorler: (await imap.list()).map(k => k.path) });
    if (islem === 'tara') {
      const k = (await vt.ayarOku('posta_kurallari')) || {};
      const kurallar = { engelli: k.engelli || [], guvenilir: k.guvenilir || [], kendiAlanlar: [hesap.split('@')[1], ...(k.kendiAlanlar || [])] };
      const r = await tara({ imap, ayristir, db: vt, hesap, kullanici: sahip, kurallar, enCok: Number(govde.enCok) || 30 });
      if (r.karantina) await telegramUyar(`🛡️ Posta güvenliği: ${r.karantina} tehlikeli/engelli posta karantinaya alındı (${hesap}). Muhasebe Otomasyon > Posta > Karantina bölümünden bakabilirsiniz.`);
      return cevap(r);
    }
    if (islem === 'ara') return cevap(await ara({ imap, olcut: govde.olcut || { gonderen: ['edm'] }, klasor: govde.klasor || 'INBOX' }));
    if (islem === 'gecmis') {
      const k = (await vt.ayarOku('posta_kurallari')) || {};
      const kurallar = { engelli: k.engelli || [], guvenilir: k.guvenilir || [], kendiAlanlar: [hesap.split('@')[1], ...(k.kendiAlanlar || [])] };
      const r = await gecmisTara({ imap, ayristir, db: vt, hesap, kullanici: sahip, kurallar, olcut: govde.olcut || { gonderen: ['edm'] },
        klasor: govde.klasor || 'INBOX', enCok: Math.min(Number(govde.enCok) || 25, 40), bastan: !!govde.bastan });
      if (r.karantina) await telegramUyar(`🛡️ Posta güvenliği (geçmiş taraması): ${r.karantina} posta karantinaya alındı (${hesap}).`);
      return cevap(r);
    }
    if (islem === 'getir') {
      const s = await satir();
      const g = await getir({ imap, ayristir, klasor: s.klasor, uid: s.uid });
      if (!s.okundu) await db.from('postalar').update({ okundu: true }).eq('id', s.id);
      return cevap(g);
    }
    if (islem === 'tasi') {
      const s = await satir();
      const hedef = govde.hedef === 'karantina' ? await karantinaKlasoru(imap) : 'INBOX';
      if (hedef === s.klasor) return cevap({ tamam: true });
      const yeniUid = await tasi({ imap, klasor: s.klasor, uid: s.uid, hedef });
      al(await db.from('postalar').update({ klasor: hedef, uid: yeniUid, guvenlik: { ...s.guvenlik, karantina: hedef !== 'INBOX', elle: true } }).eq('id', s.id));
      return cevap({ tamam: true, klasor: hedef, uid: yeniUid });
    }
    return cevap({ hata: 'bilinmeyen işlem' }, 400);
  } catch (e) {
    const m = String(e?.responseText || e?.message || e);
    return cevap({ hata: /auth|login|credentials|AUTHENTICATIONFAILED/i.test(m) ? 'Posta sunucusu giriş bilgilerini kabul etmedi (kullanıcı adı veya şifre).' : m }, 500);
  } finally { try { await imap?.logout(); } catch { /* bağlantı zaten kapanmış */ } }
});
