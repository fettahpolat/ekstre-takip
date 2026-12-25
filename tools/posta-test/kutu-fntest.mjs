// 017 posta kutusu: fonksiyonun tamamı sahte IMAP (hoodiecrow) ve sahte SMTP (smtp-server) ile denenir. Veriler uydurmadır.
// Çalıştırma: tools/posta-test/BENIOKU.md
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire('/tmp/posta/');
const hoodiecrow = require('hoodiecrow-imap');
const { SMTPServer } = require('smtp-server');
const PostalMime = (await import(require.resolve('postal-mime'))).default;
const ENV = { SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'k', CRON_SECRET: 'abcdefghijklmnopqrstuvwxyz12', POSTA_SUNUCU: '127.0.0.1', POSTA_PORT: '19145', POSTA_TLS: 'kapali',
  POSTA_KULLANICI: 'testuser@ornekinsaat.com', POSTA_SIFRE: 'testpass', POSTA_SMTP_PORT: '19025' };
let isleyici; globalThis.Deno = { env: { get: k => ENV[k] }, serve: f => { isleyici = f; } };
const { VT } = await import('/tmp/posta/sb3.mjs');

// Sahte SMTP: gelen postaları saklar
const giden = [];
const smtp = new SMTPServer({ authOptional: false, disabledCommands: ['STARTTLS'], allowInsecureAuth: true, logger: false,
  onAuth: (a, s, cb) => (a.username === ENV.POSTA_KULLANICI && a.password === ENV.POSTA_SIFRE ? cb(null, { user: 1 }) : cb(new Error('535 kimlik hatası'))),
  onData: (akim, s, cb) => { const p = []; akim.on('data', c => p.push(c)); akim.on('end', () => { giden.push({ zarf: s.envelope, ham: Buffer.concat(p).toString() }); cb(); }); } });
await new Promise(r => smtp.listen(19025, '127.0.0.1', r));

const b64 = s => Buffer.from(s).toString('base64');
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4a80000000049454e44ae426082', 'hex');
const html = `From: Ali Usta <ali@ornektedarik.com>\r\nTo: testuser@ornekinsaat.com\r\nCc: Veli Bey <veli@ornektedarik.com>\r\nSubject: Teklif\r\nDate: Tue, 08 Dec 2026 10:00:00 +0300\r\nMessage-ID: <t1@ornektedarik.com>\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="KAR"\r\n\r\n` +
  `--KAR\r\nContent-Type: multipart/related; boundary="REL"\r\n\r\n--REL\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p onclick="x()">Merhaba <b>teklif</b> ektedir</p><img src="cid:logo@x"><img src="https://izle.example/p.gif"><script>alert(1)</script>\r\n` +
  `--REL\r\nContent-Type: image/png\r\nContent-ID: <logo@x>\r\nContent-Disposition: inline; filename="logo.png"\r\nContent-Transfer-Encoding: base64\r\n\r\n${PNG.toString('base64')}\r\n--REL--\r\n` +
  `--KAR\r\nContent-Type: application/pdf; name="teklif.pdf"\r\nContent-Disposition: attachment; filename="teklif.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64('%PDF-1.4 teklif')}\r\n` +
  `--KAR\r\nContent-Type: application/octet-stream; name="fatura.pdf.exe"\r\nContent-Disposition: attachment; filename="fatura.pdf.exe"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64('MZ\x90program')}\r\n--KAR--\r\n`;
const yanit = `From: Ali Usta <ali@ornektedarik.com>\r\nTo: testuser@ornekinsaat.com\r\nSubject: Re: Fiyat\r\nDate: Wed, 09 Dec 2026 10:00:00 +0300\r\nMessage-ID: <t3@ornektedarik.com>\r\nIn-Reply-To: <t2@ornekinsaat.com>\r\nReferences: <t0@ornekinsaat.com> <t2@ornekinsaat.com>\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nTamam\r\n`;
const telefondan = `From: testuser@ornekinsaat.com\r\nTo: muhasebe@ornekmusavir.com\r\nSubject: Telefondan\r\nDate: Wed, 09 Dec 2026 11:00:00 +0300\r\nMessage-ID: <tel1@ornekinsaat.com>\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nTelefondan gönderdim\r\n`;
const imap = hoodiecrow({ plugins: ['MOVE', 'UIDPLUS', 'SPECIAL-USE'], users: { [ENV.POSTA_KULLANICI]: { password: ENV.POSTA_SIFRE } }, storage: { '': { separator: '.' }, INBOX: { messages: [{ raw: html }, { raw: yanit }],
  folders: { Sent: { 'special-use': '\\Sent', messages: [{ raw: telefondan, flags: ['\\Seen'] }] } } } } });
await new Promise(r => imap.listen(19145, r));

await import('/tmp/posta/fn.mjs');
const iste = async (govde, baslik = { authorization: 'Bearer iyi-jeton' }) => { const r = await isleyici(new Request('https://x/functions/v1/posta', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://fettahpolat.github.io', ...baslik }, body: JSON.stringify(govde) })); return [r.status, await r.json()]; };
{ // CORS: istek yapan adres yansıtılır (site başka alan adından açılınca da çalışır); yetkiyi yine jeton belirler
  const o = await isleyici(new Request('https://x', { method: 'OPTIONS', headers: { origin: 'https://ornek.com', 'access-control-request-headers': 'authorization, x-yeni' } }));
  const y = await isleyici(new Request('https://x', { method: 'POST', headers: { origin: 'https://ornek.com', 'content-type': 'application/json' }, body: '{}' }));
  if (o.status !== 204 || o.headers.get('access-control-allow-origin') !== 'https://ornek.com' || o.headers.get('access-control-allow-headers') !== 'authorization, x-yeni') throw new Error('CORS yanıtı yanlış');
  if (o.headers.get('access-control-allow-credentials') || y.status !== 401) throw new Error('jetonsuz istek reddedilmeli');
}
const ok = (ad, ...x) => console.log('✓', ad, ...x);

// Filtre: tedarikçiden gelenlere "Tedarik" etiketi
VT.ayarlar.push({ id: 'a1', user_id: 'U1', anahtar: 'posta_filtreleri', deger: [{ kimden: 'ornektedarik.com', islem: { etiket: 'Tedarik', yildiz: true } }] });
VT.ayarlar.push({ id: 'a2', user_id: 'U1', anahtar: 'posta_ayar', deger: { ad: 'Örnek İnşaat Muhasebe' } });

// 1) Zamanlanmış tarama: gelen kutusu + Gönderilmiş klasörü
let [st, r] = await iste({}, { 'x-cron-secret': ENV.CRON_SECRET });
assert.equal(st, 200, JSON.stringify(r)); assert.equal(r.yeni, 2); assert.equal(r.gonderilen, 1);
const teklif = VT.postalar.find(p => p.konu === 'Teklif'), re = VT.postalar.find(p => p.konu === 'Re: Fiyat'), tel = VT.postalar.find(p => p.konu === 'Telefondan');
assert.equal(teklif.cc, 'veli@ornektedarik.com'); assert.deepEqual(re.etiketler, ['Tedarik']); assert.equal(re.yildiz, true);
assert.equal(teklif.etiketler.length, 0);   // karantinadaki postaya filtre uygulanmaz
assert.equal(re.yanit_kimligi, '<t2@ornekinsaat.com>'); assert.match(re.referanslar, /<t0@ornekinsaat.com> <t2@ornekinsaat.com>/);
assert.equal(tel.gonderildi, true); assert.equal(tel.okundu, true); assert.equal(tel.seviye, 'temiz'); assert.match(tel.klasor, /Sent/);
assert.equal(teklif.ekler.find(e => e.ad === 'logo.png').satir_ici, true);
assert.equal(teklif.seviye, 'tehlikeli');   // program eki: karantinaya alındı
ok('tarama: cc, yanıt başlıkları, filtre etiketi, Gönderilmiş klasörü, satır içi resim', teklif.klasor);

// 2) getir: temiz HTML, gömülü resim, uzak resim bayrağı, başlıklar, ek listesi
[st, r] = await iste({ islem: 'getir', id: teklif.id });
assert.equal(st, 200, JSON.stringify(r));
assert.doesNotMatch(r.html, /script|onclick/); assert.match(r.html, /src="data:image\/png;base64,/); assert.equal(r.uzakResim, true);
assert.equal(r.kimden.adres, 'ali@ornektedarik.com'); assert.equal(r.cc[0].ad, 'Veli Bey'); assert.equal(r.mesaj_kimligi, '<t1@ornektedarik.com>');
assert.deepEqual(r.ekler.map(e => [e.no, e.ad, e.satir_ici]), [[0, 'logo.png', true], [1, 'teklif.pdf', false], [2, 'fatura.pdf.exe', false]]);
assert.equal(teklif.okundu, true);
ok('getir: HTML temiz, logo gömülü, uzak resim bekletiliyor, ekler', r.ekler.length);

// 3) ek: PDF indirilir, program eki engellenir (zorla ile verilir)
[st, r] = await iste({ islem: 'ek', id: teklif.id, no: 1 }); assert.equal(Buffer.from(r.veri, 'base64').toString(), '%PDF-1.4 teklif'); assert.equal(r.tur, 'application/pdf');
[st, r] = await iste({ islem: 'ek', id: teklif.id, no: 2 }); assert.equal(r.engellendi, true); assert.equal(r.veri, undefined);
[st, r] = await iste({ islem: 'ek', id: teklif.id, no: 2, zorla: true }); assert.ok(r.veri);
ok('ek indirme ve tehlikeli ek engeli');

// 4) kaynak ve bayrak
[st, r] = await iste({ islem: 'kaynak', id: re.id }); assert.match(r.kaynak, /In-Reply-To: <t2@ornekinsaat.com>/);
[st, r] = await iste({ islem: 'bayrak', ids: [re.id], yildiz: true, okundu: true }); assert.equal(r.tamam, 1);
ok('orijinal kaynak ve sunucuya yıldız/okundu bayrağı');

// 5) gönder: yanıt + ek + bcc; SMTP'ye gider, Gönderilmiş'e kopyalanır, satır eklenir
[st, r] = await iste({ islem: 'gonder', kime: 'Ali Usta <ali@ornektedarik.com>', cc: 'veli@ornektedarik.com', bcc: 'gizli@ornekinsaat.com', konu: 'Re: Fiyat',
  html: '<p>Merhaba, <b>ödeme</b> yapıldı.</p><div class="alinti">eski</div>', yanit_kimligi: '<t3@ornektedarik.com>', referanslar: '<t2@ornekinsaat.com> <t3@ornektedarik.com>',
  ekler: [{ ad: 'dekont.pdf', tur: 'application/pdf', veri: b64('%PDF-1.4 dekont') }] });
assert.equal(st, 200, JSON.stringify(r)); assert.equal(r.tamam, true); assert.equal(r.uyari, null);
const g = giden.at(-1);
assert.deepEqual(g.zarf.rcptTo.map(x => x.address).sort(), ['ali@ornektedarik.com', 'gizli@ornekinsaat.com', 'veli@ornektedarik.com']);
assert.doesNotMatch(g.ham, /^Bcc:/m); assert.match(g.ham, /In-Reply-To: <t3@ornektedarik.com>/);
const ayr = await PostalMime.parse(g.ham); assert.equal(ayr.attachments[0].filename, 'dekont.pdf'); assert.deepEqual(ayr.from, { name: 'Örnek İnşaat Muhasebe', address: 'testuser@ornekinsaat.com' }); assert.match(ayr.text, /ödeme yapıldı/);
const s = VT.postalar.find(p => p.id === r.id);
assert.equal(s.gonderildi, true); assert.match(s.klasor, /Sent/); assert.ok(s.uid); assert.equal(s.guvenlik.bcc, 'gizli@ornekinsaat.com'); assert.equal(s.onizleme, 'Merhaba, ödeme yapıldı.');
ok('gönder: SMTP zarfında bcc var, başlıkta yok; Gönderilmiş kopyası uid', s.uid);

// 6) iletme: orijinal eklerin güvenli olanları eklenir, program eki eklenmez
[st, r] = await iste({ islem: 'gonder', kime: 'muhasebe@ornekmusavir.com', konu: 'Fwd: Teklif', html: '<p>Bilginize</p>', iletilen_id: teklif.id });
const ilet = await PostalMime.parse(giden.at(-1).ham);
assert.deepEqual(ilet.attachments.map(a => a.filename), ['teklif.pdf']);
ok('ilet: yalnız güvenli ekler', ilet.attachments.map(a => a.filename).join(','));

// 7) taslaktan gönderme: taslak satırı ve depodaki eki silinir
VT.depo.set('U1/posta-taslak/t1/not.txt', new TextEncoder().encode('not'));
VT.postalar.push({ id: 'taslak1', user_id: 'U1', hesap: 'testuser@ornekinsaat.com', klasor: 'Taslaklar', ozet: 'taslak-1', taslak: { konu: 'x', ekler: [{ ad: 'not.txt', yol: 'U1/posta-taslak/t1/not.txt' }] } });
[st, r] = await iste({ islem: 'gonder', kime: 'a@ornek.com', konu: 'Taslaktan', html: 'x', taslak_id: 'taslak1' });
assert.equal(VT.postalar.some(p => p.id === 'taslak1'), false); assert.equal(VT.depo.has('U1/posta-taslak/t1/not.txt'), false);
ok('taslaktan gönderim taslağı ve ekini temizler');

// 8) planlı gönderim: zamanı gelen gider, gelmeyen bekler, hatalı olan Taslaklar'a notla döner
VT.depo.set('U1/posta-taslak/p1/plan.pdf', new TextEncoder().encode('%PDF plan'));
VT.postalar.push({ id: 'p1', user_id: 'U1', hesap: 'x', klasor: 'Taslaklar', ozet: 'taslak-p1', planli: '2026-01-01T00:00:00.000Z', taslak: { kime: 'plan@ornek.com', konu: 'Planlı', html: '<p>plan</p>', ekler: [{ ad: 'plan.pdf', tur: 'application/pdf', yol: 'U1/posta-taslak/p1/plan.pdf' }] } });
VT.postalar.push({ id: 'p2', user_id: 'U1', hesap: 'x', klasor: 'Taslaklar', ozet: 'taslak-p2', planli: '2099-01-01T00:00:00.000Z', taslak: { kime: 'sonra@ornek.com', konu: 'İleride' } });
VT.postalar.push({ id: 'p3', user_id: 'U1', hesap: 'x', klasor: 'Taslaklar', ozet: 'taslak-p3', planli: '2026-01-01T00:00:00.000Z', taslak: { kime: 'bozuk@', konu: 'Hatalı' } });
const once = giden.length;
[st, r] = await iste({}, { 'x-cron-secret': ENV.CRON_SECRET });
assert.equal(r.planli, 1, JSON.stringify(r)); assert.equal(giden.length, once + 1); assert.equal((await PostalMime.parse(giden.at(-1).ham)).attachments[0].filename, 'plan.pdf');
assert.equal(VT.postalar.some(p => p.id === 'p1'), false); assert.ok(VT.postalar.find(p => p.id === 'p2').planli);
const p3 = VT.postalar.find(p => p.id === 'p3'); assert.equal(p3.planli, null); assert.match(p3.taslak.hata, /geçerli bir e-posta/);
ok('planlı gönderim', r.hata.join(' | '));

// 9) zamanlanmış görev gönderemez / ek indiremez; yanlış SMTP şifresi anlaşılır hata verir
[st, r] = await iste({ islem: 'gonder', kime: 'a@b.com', konu: 'x' }, { 'x-cron-secret': ENV.CRON_SECRET }); assert.equal(st, 401);
[st, r] = await iste({ islem: 'gonder', kime: 'a@b.com' }, { authorization: 'Bearer baska' }); assert.equal(st, 401);
[st, r] = await iste({ islem: 'gonder', kime: '', konu: 'x' }); assert.equal(st, 500); assert.match(r.hata, /alıcı/);
[st, r] = await iste({ islem: 'gonder', kime: 'a@b.com', konu: 'x', ekler: [{ ad: 'virus.exe', tur: 'application/octet-stream', veri: b64('MZ\x90') }] }); assert.match(r.hata, /gönderilmez/);
ok('yetki ve doğrulama hataları');

smtp.close(); imap.close(); console.log('HEPSİ GEÇTİ'); process.exit(0);
