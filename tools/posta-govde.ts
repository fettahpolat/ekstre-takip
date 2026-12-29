
/* ===== Posta fonksiyonu (Supabase Edge Function: posta) =====
   Gizli anahtarlar (Supabase > Edge Functions > Secrets), değerlerini yalnız Fettah girer:
   POSTA_SUNUCU (mail.germbainsaat.com), POSTA_KULLANICI (info@germbainsaat.com), POSTA_SIFRE, isteğe bağlı POSTA_PORT (993),
   CRON_SECRET (bildirim ile aynı), isteğe bağlı TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID (karantina uyarısı), PANEL_ADRESI,
   isteğe bağlı VIRUSTOTAL_KEY (eklerin yalnız SHA-256 özeti sorulur; dosyanın kendisi gönderilmez).
   Posta gönderme (017): aynı kullanıcı adı ve şifreyle SMTP. Sunucu POSTA_SUNUCU, port 465 (SSL). Farklıysa isteğe bağlı POSTA_SMTP_SUNUCU, POSTA_SMTP_PORT.
   Supabase 25 ve 587 numaralı portlardan dışarı bağlantıya izin vermez; 465 kullanılır. */
const env = (a) => Deno.env.get(a) || '';
const gizliAnahtar = () => JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default || env('SUPABASE_SERVICE_ROLE_KEY');
const izinli = () => (env('PANEL_ADRESI') || 'https://fettahpolat.github.io').split(',').map(s => s.trim());
const al = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };

function cors(istek) {
  const o = istek.headers.get('origin') || '';
  // Yetki CORS'a değil oturum anahtarına (JWT, yalnız sistem sahibi) ve zamanlayıcı gizlisine bağlıdır. Bu yüzden istek yapan adres
  // yansıtılır: site PANEL_ADRESI dışında bir adresten (alan adı, www, yerel kopya) açılınca da tarayıcı isteği engellemez.
  const izin = izinli().map(x => { try { return new URL(x).origin; } catch { return x.replace(/\/+$/, ''); } });
  return { 'Access-Control-Allow-Origin': o || izin[0], 'Vary': 'Origin',
    'Access-Control-Allow-Headers': istek.headers.get('access-control-request-headers') || 'authorization, content-type, apikey, x-client-info, x-cron-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '600' };
}

function vtBagdastir(db, kullanici) {
  return {
    postaVar: async (h, o) => (al(await db.from('postalar').select('id').eq('user_id', kullanici).eq('hesap', h).eq('ozet', o).limit(1)) || []).length > 0,
    // 017 çalıştırılmamışsa yeni sütunlar (cc, yanıt başlıkları, gönderildi, etiket…) atılıp eski biçimle yazılır
    postaEkle: async (s) => {
      let r = await db.from('postalar').insert(s).select('id').single();
      if (r.error && /column|PGRST204|schema cache/i.test(`${r.error.code} ${r.error.message}`)) {
        const { cc, yanit_kimligi, referanslar, etiketler, gonderildi, taslak, planli, ertele, ...eski } = s;
        r = await db.from('postalar').insert(eski).select('id').single();
      }
      return al(r);
    },
    postaBul: async (id) => (al(await db.from('postalar').select('*').eq('user_id', kullanici).eq('id', id).limit(1)) || [])[0] || null,
    postaSil: async (id) => { al(await db.from('postalar').delete().eq('user_id', kullanici).eq('id', id)); },
    postaGuncelle: async (id, a) => { al(await db.from('postalar').update(a).eq('user_id', kullanici).eq('id', id)); },
    planlilar: async (simdi) => { const r = await db.from('postalar').select('*').eq('user_id', kullanici).not('taslak', 'is', null).lte('planli', simdi).limit(10); return r.error ? [] : r.data; },
    dosyaOku: async (yol) => { const r = await db.storage.from('belgeler').download(yol); if (r.error) throw new Error('Taslak eki okunamadı: ' + r.error.message); return new Uint8Array(await r.data.arrayBuffer()); },
    dosyaSil: async (yollar) => { await db.storage.from('belgeler').remove(yollar); },
    // Arşivdeki posta ekinin sunucudaki yerleri (aynı ek birden çok postada olabilir)
    belgeYolla: async (yol) => (al(await db.from('belgeler').select('*').eq('user_id', kullanici).eq('yol', yol).limit(1)) || [])[0] || null,
    belgePostalari: async (id) => al(await db.from('postalar').select('*').eq('user_id', kullanici).contains('ekler', JSON.stringify([{ belge_id: id }])).limit(10)) || [],
    drivesizBelgeler: async (idler) => (al(await db.from('belgeler').select('*').eq('user_id', kullanici).in('id', idler)) || []).filter(b => postaYolu(b.yol) && !b.drive_tarihi),
    belgeBul: async (o) => (al(await db.from('belgeler').select('id').eq('user_id', kullanici).eq('ozet', o).limit(1)) || [])[0] || null,
    belgeEkle: async (s) => al(await db.from('belgeler').insert(s).select('id').single()),
    kutuEkle: async (s) => { al(await db.from('gelen_kutusu').insert(s)); },
    ayarOku: async (k) => (al(await db.from('ayarlar').select('deger').eq('user_id', kullanici).eq('anahtar', k).limit(1)) || [])[0]?.deger,
    ayarYaz: async (k, v) => { al(await db.from('ayarlar').upsert({ user_id: kullanici, anahtar: k, deger: v }, { onConflict: 'user_id,anahtar' })); },
  };
}

/* Virüs veritabanı: yalnız özet (hash) sorulur. Anahtar yoksa sorgu yapılmaz, yerel içerik taraması yine çalışır. */
function virusSorgusu() {
  const k = env('VIRUSTOTAL_KEY');
  if (!k) return undefined;
  let kalan = 4;   // ücretsiz anahtar dakikada 4 sorguya izin verir
  return async (ozet) => {
    if (kalan-- <= 0) return null;
    const r = await fetch(`https://www.virustotal.com/api/v3/files/${ozet}`, { headers: { 'x-apikey': k } });
    if (r.status === 404) return { zararli: 0, toplam: 0, bilinmiyor: true };
    if (!r.ok) return null;
    const st = (await r.json())?.data?.attributes?.last_analysis_stats || {};
    return { zararli: (st.malicious || 0) + (st.suspicious || 0), toplam: Object.values(st).reduce((a, b) => a + (Number(b) || 0), 0) };
  };
}

async function telegramUyar(metin) {
  if (!env('TELEGRAM_BOT_TOKEN') || !env('TELEGRAM_CHAT_ID')) return;
  await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: env('TELEGRAM_CHAT_ID'), text: metin.slice(0, 3900) }) }).catch(() => {});
}

/* SMTP: posta derleme (nodemailer MailComposer) ve gönderme. Bcc başlığı postaya yazılmaz, yalnız zarfa eklenir. */
const derle = (secenek) => new Promise((ok, red) => new MailComposer(secenek).compile().build((e, b) => (e ? red(e) : ok(new Uint8Array(b)))));
function smtpGonderici(hesap) {
  const port = Number(env('POSTA_SMTP_PORT') || 465);
  const t = nodemailer.createTransport({ host: env('POSTA_SMTP_SUNUCU') || env('POSTA_SUNUCU'), port, secure: port === 465, requireTLS: port !== 465 && env('POSTA_TLS') !== 'kapali',
    auth: { user: hesap, pass: env('POSTA_SIFRE') }, connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 60000,
    tls: env('POSTA_TLS') === 'kapali' ? { rejectUnauthorized: false } : undefined, ignoreTLS: env('POSTA_TLS') === 'kapali' });
  return async (ham, zarf) => {
    try { await t.sendMail({ envelope: zarf, raw: ham }); }
    catch (e) { const m = String(e?.response || e?.message || e); throw new Error(/auth|535|credentials/i.test(m) ? 'Giden posta sunucusu (SMTP) giriş bilgilerini kabul etmedi.' : /ETIMEDOUT|ECONNREFUSED|timeout/i.test(m) ? `Giden posta sunucusuna bağlanılamadı (port ${port}). Gerekirse POSTA_SMTP_SUNUCU / POSTA_SMTP_PORT ayarlayın.` : `Posta gönderilemedi: ${m}`); }
  };
}
/* Taslak ekleri posta sunucusundadır; eski taslaklarınki depoda olabilir */
function taslakEkleriniBagla(vt, imap) {
  const oku = vt.dosyaOku, sil = vt.dosyaSil;
  vt.dosyaOku = (yol) => taslakEkYolu(yol) ? taslakEkOku({ imap, yol }) : oku(yol);
  vt.dosyaSil = async (yollar) => { const depo = []; for (const yol of yollar) { if (taslakEkYolu(yol)) await taslakEkSil({ imap, yol }).catch(() => {}); else depo.push(yol); } if (depo.length) await sil(depo); };
}
/* Arşivdeki posta ekini posta sunucusundan getirir; içerik kayıttaki özetle aynı değilse verilmez */
async function belgeAl({ imap, ayristir, vt, yol }) {
  const b = postaYolu(yol) ? await vt.belgeYolla(yol) : null;
  if (!b) throw new Error('Belge bulunamadı.');
  let hata = 'Belgenin geldiği posta bulunamadı.';
  for (const s of await vt.belgePostalari(b.id)) for (const [no, e] of (s.ekler || []).entries()) {
    if (e.belge_id !== b.id || !s.uid) continue;
    try {
      const r = await ekAl({ imap, ayristir, klasor: s.klasor, uid: s.uid, no });
      if (r.icerik && await sha256(r.icerik) === b.ozet) return r;
      r.kapat?.(); hata = r.neden || 'Posta sunucusundaki ek, kayıttaki belgeyle aynı değil.';
    } catch (x) { hata = x.message; }
  }
  throw new Error(`"${b.ad}" posta sunucusundan alınamadı: ${hata}`);
}
const postaAyari = async (vt) => (await vt.ayarOku('posta_ayar')) || {};

/* Gövde okunmadan cevap verilirse Supabase bağlantıyı asılı bırakır ve tarayıcı hatayı göremez; okunup atılır */
async function govdeyiBosalt(istek) {
  const AZAMI_BAYT = 60 * 1024 * 1024;
  const AZAMI_SURE_MS = 60_000;

  let reader;
  let zamanlayici;
  let sureDoldu = false;

  try {
    if (!istek?.body || istek.bodyUsed) return;

    reader = istek.body.getReader();

    // Veri hiç gelmese de süre dolunca akışı iptal et
    const sureAsimi = new Promise((resolve) => {
      zamanlayici = setTimeout(() => {
        sureDoldu = true;
        try {
          Promise.resolve(reader.cancel()).catch(() => {});
        } catch {
          // İptal hatası yok sayılır
        }
        resolve();
      }, AZAMI_SURE_MS);
    });

    // Parçaları biriktirmeden okuyup at
    const oku = (async () => {
      let toplamBayt = 0;

      while (!sureDoldu) {
        const { done, value } = await reader.read();
        if (done || sureDoldu) break;

        toplamBayt += value?.byteLength ?? 0;
        if (toplamBayt > AZAMI_BAYT) {
          await reader.cancel();
          break;
        }
      }
    })();

    // Süre aşımı sonrası gecikmeli reddedilmeleri yut
    oku.catch(() => {});

    await Promise.race([oku, sureAsimi]);
  } catch {
    // Akış veya bağlantı hatalarını dışarı fırlatma
  } finally {
    if (zamanlayici !== undefined) clearTimeout(zamanlayici);
    try {
      reader?.releaseLock();
    } catch {
      // Kilit zaten bırakılmış olabilir
    }
  }
}
const zamanlanmis = (istek) => env('CRON_SECRET').length >= 20 && istek.headers.get('x-cron-secret') === env('CRON_SECRET');
const isle = async (istek) => {
  const c = cors(istek);
  const cevap = (o, durum = 200) => new Response(JSON.stringify(o), { status: durum, headers: { ...c, 'content-type': 'application/json; charset=utf-8' } });
  if (istek.method === 'OPTIONS') return new Response(null, { status: 204, headers: c });
  let imap = null, akiyor = false;
  try {
    const db = createClient(env('SUPABASE_URL'), gizliAnahtar(), { auth: { persistSession: false } });
    const sahip = al(await db.from('sahip').select('user_id').single()).user_id;
    const cron = zamanlanmis(istek);
    if (!cron) {
      const jeton = (istek.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const u = jeton ? (await db.auth.getUser(jeton)).data?.user : null;
      if (!u || u.id !== sahip) { await govdeyiBosalt(istek); return cevap({ hata: 'yetkisiz' }, 401); }
    }
    // Dosyalı istek ikili pakettir (js/posta-parca.js paketle): büyük ek base64'e çevrilmeden gelir. Gövde ancak yetkiden sonra okunur.
    let govde, dosyalar = [];
    if (/octet-stream/i.test(istek.headers.get('content-type') || '')) { const p = paketAc(new Uint8Array(await istek.arrayBuffer())); govde = p.bilgi || {}; dosyalar = p.dosyalar; }
    else govde = (await istek.json().catch(() => null)) || {};
    const islem = String(govde.islem || 'tara');
    // Zamanlanmış görev (cron) yalnız tarama ve geçmiş taraması yapabilir; içerik getirme/taşıma panelden, giriş yapmış sahiple olur.
    // 'belge': Drive yedeği (yedek fonksiyonu) arşive alınmış posta ekini ister; başka posta içeriği verilmez.
    if (cron && !['tara', 'ara', 'gecmis', 'belge'].includes(islem)) return cevap({ hata: 'yetkisiz' }, 401);
    if (!env('POSTA_SIFRE') || !env('POSTA_SUNUCU') || !env('POSTA_KULLANICI')) return cevap({ hata: 'Posta ayarları girilmemiş: Supabase > Edge Functions > Secrets bölümüne POSTA_SUNUCU, POSTA_KULLANICI ve POSTA_SIFRE ekleyin.' }, 400);
    const hesap = env('POSTA_KULLANICI').toLowerCase();
    imap = new ImapFlow({ host: env('POSTA_SUNUCU'), port: Number(env('POSTA_PORT') || 993), secure: env('POSTA_TLS') !== 'kapali',   // kapali: yalnız yerel testte
      auth: { user: hesap, pass: env('POSTA_SIFRE') }, logger: false, socketTimeout: 90000 });
    await imap.connect();
    const vt = vtBagdastir(db, sahip);
    taslakEkleriniBagla(vt, imap);
    const ayristir = (k) => PostalMime.parse(k);
    const satir = async () => { const r = al(await db.from('postalar').select('*').eq('user_id', sahip).eq('id', govde.id).single()); if (!r.uid) throw new Error('Postanın sunucudaki yeri bilinmiyor; "Şimdi tara" ile yenileyin.'); return r; };

    // Dosyayı ikili döndürür; büyük ek parça parça akar ve bağlantı akış bitince kapanır
    const dosyaCevabi = (r) => {
      const b = { ...c, 'content-type': 'application/octet-stream', 'cache-control': 'no-store' };
      if (r.icerik) return new Response(r.icerik, { headers: b });
      const it = r.akis[Symbol.asyncIterator](), i = imap; let bitti = false; akiyor = true;
      const son = async () => { if (bitti) return; bitti = true; r.kapat(); try { await i.logout(); } catch { /* kapanmış */ } };
      return new Response(new ReadableStream({
        async pull(k) { try { const x = await it.next(); if (x.done) { k.close(); await son(); } else k.enqueue(new Uint8Array(x.value)); } catch (e) { k.error(e); await son(); } },
        async cancel() { await son(); } }), { headers: b });
    };

    if (islem === 'test') return cevap({ tamam: true, hesap, klasorler: (await imap.list()).map(k => k.path) });
    if (islem === 'tara') {
      const k = (await vt.ayarOku('posta_kurallari')) || {};
      const kurallar = { engelli: k.engelli || [], guvenilir: k.guvenilir || [], kendiAlanlar: [hesap.split('@')[1], ...(k.kendiAlanlar || [])], filtreler: (await vt.ayarOku('posta_filtreleri')) || [] };
      const r = await tara({ imap, ayristir, db: vt, hesap, kullanici: sahip, kurallar, enCok: Number(govde.enCok) || 30, virusSorgu: virusSorgusu() });
      // Gönderilmiş klasörü (telefondan gönderilenler de görünsün) ve zamanı gelen planlı postalar
      try {
        const g = await gonderilenKlasoru(imap, { olustur: false });
        if (g) { const rg = await tara({ imap, ayristir, db: vt, hesap, kullanici: sahip, kurallar, enCok: 15, ilkGun: 30, klasor: g, durumAnahtari: 'posta_durum_gonderilen', gonderilen: true }); r.gonderilen = rg.yeni; if (rg.hata.length) r.hata.push(...rg.hata.map(x => 'Gönderilmiş: ' + x)); }
      } catch (e) { r.hata.push('Gönderilmiş klasörü taranamadı: ' + e.message); }
      try {
        const pg = await planliGonder({ imap, ayristir, db: vt, hesap, kullanici: sahip, adim: (await postaAyari(vt)).ad || '', derle, gonderici: smtpGonderici(hesap) });
        r.planli = pg.gonderilen; if (pg.hata.length) r.hata.push(...pg.hata.map(x => 'Planlı: ' + x));
      } catch (e) { r.hata.push('Planlı gönderim: ' + e.message); }
      if (r.karantina) await telegramUyar(`🛡️ Posta güvenliği: ${r.karantina} tehlikeli/engelli posta karantinaya alındı (${hesap}). Muhasebe Otomasyon > Posta > Karantina bölümünden bakabilirsiniz.`);
      return cevap(r);
    }
    if (islem === 'ara') return cevap(await ara({ imap, olcut: govde.olcut || { gonderen: ['edm'] }, klasor: govde.klasor || 'INBOX' }));
    if (islem === 'gecmis') {
      const k = (await vt.ayarOku('posta_kurallari')) || {};
      const kurallar = { engelli: k.engelli || [], guvenilir: k.guvenilir || [], kendiAlanlar: [hesap.split('@')[1], ...(k.kendiAlanlar || [])], filtreler: (await vt.ayarOku('posta_filtreleri')) || [] };
      const r = await gecmisTara({ imap, ayristir, db: vt, hesap, kullanici: sahip, kurallar, olcut: govde.olcut || { gonderen: ['edm'] },
        klasor: govde.klasor || 'INBOX', enCok: Math.min(Number(govde.enCok) || 25, 40), bastan: !!govde.bastan });
      if (r.karantina) await telegramUyar(`🛡️ Posta güvenliği (geçmiş taraması): ${r.karantina} posta karantinaya alındı (${hesap}).`);
      return cevap(r);
    }
    if (islem === 'getir') {
      const s = await satir();
      const g = await getir({ imap, ayristir, klasor: s.klasor, uid: s.uid });
      if (!s.okundu) { await db.from('postalar').update({ okundu: true }).eq('id', s.id); await bayrakYaz({ imap, klasor: s.klasor, uidler: [s.uid], ekle: ['\\Seen'] }).catch(() => {}); }
      // Eski postalarda konuşma başlıkları kayıtlı değilse ilk açılışta tamamlanır (017 yoksa sessizce geçer)
      if (!s.yanit_kimligi && !s.referanslar && (g.yanit_kimligi || g.referanslar || g.cc.length))
        await db.from('postalar').update({ yanit_kimligi: g.yanit_kimligi, referanslar: g.referanslar ? String(g.referanslar).slice(-2000) : null, cc: g.cc.map(adresYaz).join(', ').slice(0, 500) || null }).eq('id', s.id);
      return cevap(g);
    }
    if (islem === 'ek' && govde.ikili) { const s = await satir(); const r = await ekAl({ imap, ayristir, klasor: s.klasor, uid: s.uid, no: govde.no, zorla: !!govde.zorla }); return r.engellendi ? cevap(r) : dosyaCevabi(r); }
    if (islem === 'belge') return dosyaCevabi(await belgeAl({ imap, ayristir, vt, yol: govde.yol }));
    if (islem === 'taslak_ek') {
      if (dosyalar.length !== 1) return cevap({ hata: 'Dosya gelmedi.' }, 400);
      if (dosyalar[0].length > ENCOK_GONDERIM) return cevap({ hata: 'Dosya 35 MB sınırından büyük.' }, 400);
      return cevap(await taslakEkYaz({ imap, derle, hesap, ad: govde.ad, tur: govde.tur, icerik: dosyalar[0] }));
    }
    if (islem === 'taslak_ek_oku') return dosyaCevabi({ icerik: await taslakEkOku({ imap, yol: govde.yol }) });
    if (islem === 'taslak_ek_sil') { await taslakEkSil({ imap, yol: govde.yol }); return cevap({ tamam: true }); }
    if (islem === 'ek') { const s = await satir(); return cevap(await ekGetir({ imap, ayristir, klasor: s.klasor, uid: s.uid, no: govde.no, zorla: !!govde.zorla })); }
    if (islem === 'kaynak') { const s = await satir(); return cevap(await kaynakGetir({ imap, klasor: s.klasor, uid: s.uid })); }
    if (islem === 'bayrak') {
      // { ids, okundu?: bool, yildiz?: bool } → \Seen ve \Flagged (veritabanını panel zaten günceller)
      const satirlar = al(await db.from('postalar').select('id,klasor,uid').eq('user_id', sahip).in('id', (govde.ids || []).slice(0, 200))) || [];
      const ekle = [], cikar = [];
      if (govde.okundu === true) ekle.push('\\Seen'); if (govde.okundu === false) cikar.push('\\Seen');
      if (govde.yildiz === true) ekle.push('\\Flagged'); if (govde.yildiz === false) cikar.push('\\Flagged');
      let n = 0;
      for (const k of [...new Set(satirlar.filter(x => x.uid).map(x => x.klasor))]) n += await bayrakYaz({ imap, klasor: k, uidler: satirlar.filter(x => x.klasor === k && x.uid).map(x => x.uid), ekle, cikar });
      return cevap({ tamam: n });
    }
    if (islem === 'gonder') {
      // { kime, cc, bcc, konu, html, ekler:[{ad,tur}] (içerik pakette, aynı sırada; eski sayfada veri: base64), yanit_kimligi, referanslar, iletilen_id, ekleri_ilet, taslak_id }
      const ekler = (govde.ekler || []).map((e, i) => { const icerik = dosyalar[i] || (typeof e.veri === 'string' ? base64Coz(e.veri) : null); if (!icerik) throw new Error(`"${e.ad}" eki gelmedi; posta gönderilmedi.`); return { ad: e.ad, tur: e.tur, icerik }; });
      if (govde.iletilen_id && govde.ekleri_ilet !== false) {
        const o = await vt.postaBul(govde.iletilen_id);
        if (o?.uid) ekler.push(...await iletilenEkler({ imap, ayristir, klasor: o.klasor, uid: o.uid }));
      }
      const r = await gonder({ imap, db: vt, hesap, kullanici: sahip, adim: (await postaAyari(vt)).ad || '', derle, gonderici: smtpGonderici(hesap), posta: { ...govde, ekler } });
      if (govde.taslak_id) {
        const t = await vt.postaBul(govde.taslak_id);
        if (t?.taslak) { await vt.postaSil(t.id); const yollar = (t.taslak.ekler || []).map(e => e.yol).filter(Boolean); if (yollar.length) await vt.dosyaSil(yollar).catch(() => {}); }
      }
      return cevap(r);
    }
    if (islem === 'tasi') {
      const s = await satir();
      const hedef = govde.hedef === 'karantina' ? await karantinaKlasoru(imap) : 'INBOX';
      if (hedef === s.klasor) return cevap({ tamam: true });
      const yeniUid = await tasi({ imap, klasor: s.klasor, uid: s.uid, hedef });
      al(await db.from('postalar').update({ klasor: hedef, uid: yeniUid, guvenlik: { ...s.guvenlik, karantina: hedef !== 'INBOX', elle: true } }).eq('id', s.id));
      return cevap({ tamam: true, klasor: hedef, uid: yeniUid });
    }
    // Çöp kutusu, geri alma ve kalıcı silme: tek posta (id) ya da toplu (ids, en çok 100)
    if (['cop', 'geri', 'kalici_sil'].includes(islem)) {
      const idler = (Array.isArray(govde.ids) ? govde.ids : [govde.id]).filter(Boolean).slice(0, 100);
      const satirlar = al(await db.from('postalar').select('*').eq('user_id', sahip).in('id', idler)) || [];
      const cop = islem === 'geri' ? null : await copKlasoru(imap);
      let tamam = 0; const hatalar = [];
      for (const s of satirlar) {
        try {
          if (islem === 'cop') {
            const yeniUid = s.uid && s.klasor !== cop ? await tasi({ imap, klasor: s.klasor, uid: s.uid, hedef: cop }) : s.uid;
            al(await db.from('postalar').update({ klasor: cop, uid: yeniUid, cop: new Date().toISOString(), arsiv: false, guvenlik: { ...s.guvenlik, onceki_klasor: s.klasor } }).eq('id', s.id));
          } else if (islem === 'geri') {
            const hedef = s.guvenlik?.onceki_klasor || 'INBOX';
            const yeniUid = s.uid && s.klasor !== hedef ? await tasi({ imap, klasor: s.klasor, uid: s.uid, hedef }) : s.uid;
            al(await db.from('postalar').update({ klasor: hedef, uid: yeniUid, cop: null }).eq('id', s.id));
          } else {
            if (!s.cop) throw new Error('Kalıcı silme yalnız çöp kutusundaki posta için yapılır');
            // Arşivdeki ekin tek kopyası bu postada olabilir: Drive'a geçmeden posta silinmez
            const idl = (s.ekler || []).map(e => e.belge_id).filter(Boolean), tek = [];
            for (const b of idl.length ? await vt.drivesizBelgeler(idl) : []) if (!(await vt.belgePostalari(b.id)).some(x => x.id !== s.id && x.uid)) tek.push(b.ad);
            if (tek.length) throw new Error(`"${tek[0]}" henüz Google Drive'a aktarılmadı; aktarılınca silebilirsiniz.`);
            if (s.uid) await kaliciSil({ imap, klasor: s.klasor, uid: s.uid });
            al(await db.from('postalar').delete().eq('id', s.id));
          }
          tamam++;
        } catch (e) { hatalar.push(String(e?.message || e)); }
      }
      return cevap({ tamam, hatalar });
    }
    return cevap({ hata: 'bilinmeyen işlem' }, 400);
  } catch (e) {
    await govdeyiBosalt(istek);
    const m = String(e?.responseText || e?.message || e);
    return cevap({ hata: /auth|login|credentials|AUTHENTICATIONFAILED/i.test(m) ? 'Posta sunucusu giriş bilgilerini kabul etmedi (kullanıcı adı veya şifre).' : m }, 500);
  } finally { if (!akiyor) try { await imap?.logout(); } catch { /* bağlantı zaten kapanmış */ } }
};

/* Zamanlayıcı (pg_net) cevabı 5 saniye bekler, sonra bağlantıyı keser ve çalışma yarıda kalır: Gönderilmiş klasörü ve planlı postalar işlenmez.
   Bu yüzden zamanlanmış taramaya hemen cevap verilir, iş arka planda biter. */
Deno.serve(async (istek) => {
  const arka = globalThis.EdgeRuntime;
  if (!zamanlanmis(istek) || istek.method !== 'POST' || !arka?.waitUntil) return isle(istek);
  const govde = await istek.text(), yeni = new Request(istek.url, { method: 'POST', headers: istek.headers, body: govde });
  let islem = 'tara'; try { islem = JSON.parse(govde).islem || 'tara'; } catch { /* boş gövde: tarama */ }
  if (islem !== 'tara') return isle(yeni);
  arka.waitUntil(isle(yeni).then(async (r) => { const m = await r.text(); if (!r.ok || /"hata":\["/.test(m)) console.error('Posta taraması:', m.slice(0, 1000)); }));
  return new Response(JSON.stringify({ basladi: true }), { status: 202, headers: { 'content-type': 'application/json' } });
});
