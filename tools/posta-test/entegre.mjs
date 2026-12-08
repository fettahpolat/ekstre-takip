import { createRequire } from 'node:module';
const require = createRequire('/tmp/posta/');
const hoodiecrow = require('hoodiecrow-imap');
const { ImapFlow } = require('imapflow');
const PostalMime = (await import(require.resolve('postal-mime'))).default;
const T = await import('/home/claude/ekstre-takip/js/posta-tarayici.js');

const b64 = s => Buffer.from(s).toString('base64');
const posta = ({ from, subject, text, ek, baslik = '' }) => `From: ${from}\r\nTo: info@germbainsaat.com\r\nSubject: ${subject}\r\nDate: Mon, 07 Dec 2026 10:00:00 +0300\r\nMessage-ID: <${Math.random()}@x>\r\n${baslik}MIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="SN"\r\n\r\n--SN\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${text}\r\n` +
  (ek ? `--SN\r\nContent-Type: ${ek.tur}; name="${ek.ad}"\r\nContent-Disposition: attachment; filename="${ek.ad}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(ek.icerik)}\r\n` : '') + `--SN--\r\n`;
const iyi = 'Authentication-Results: mx; spf=pass; dkim=pass; dmarc=pass\r\nX-Spam-Status: No, score=0.1 required=5.0\r\n';
const mesajlar = [
  posta({ from: 'Ornek Banka <ekstre@ornekbanka.com.tr>', subject: 'Hesap ozetiniz', text: 'Ekte ekstreniz.', ek: { ad: 'ekstre.pdf', tur: 'application/pdf', icerik: '%PDF-1.7 sahte' }, baslik: iyi }),
  posta({ from: 'Fatura <fatura@kotu-site.com>', subject: 'Odenmemis fatura', text: 'Ekteki faturayi acin', ek: { ad: 'fatura.pdf.exe', tur: 'application/octet-stream', icerik: 'MZ\x90\x00programi' } }),
  posta({ from: 'Tedarikci <satis@tedarikci.com>', subject: 'Bilgi', text: 'Yeni IBAN numaramiz degisti, odemeleri bu hesaba yapiniz.', baslik: iyi }),
  posta({ from: 'Reklam <x@reklam.net>', subject: '***SPAM*** kazandiniz', text: 'tikla', baslik: 'X-Spam-Status: Yes, score=9.2 required=5.0\r\n' }),
];
const sunucu = hoodiecrow({ plugins: ['MOVE', 'UIDPLUS', 'SPECIAL-USE'], storage: { INBOX: { messages: mesajlar.map(raw => ({ raw })) }, '': { separator: '.' } } });
await new Promise(r => sunucu.listen(19143, r));

// Bellek içi veritabanı
const vt = { postalar: [], belgeler: [], kutu: [], dosyalar: new Map(), ayar: {} };
const db = {
  postaVar: async (h, o) => vt.postalar.some(p => p.hesap === h && p.ozet === o),
  postaEkle: async s => { vt.postalar.push(s); },
  belgeBul: async o => vt.belgeler.find(b => b.ozet === o) || null,
  belgeEkle: async s => { const b = { id: 'B' + vt.belgeler.length, ...s }; vt.belgeler.push(b); return b; },
  dosyaYaz: async (y, b, t) => { vt.dosyalar.set(y, { boyut: b.byteLength, t }); },
  kutuEkle: async s => { vt.kutu.push(s); },
  ayarOku: async k => vt.ayar[k], ayarYaz: async (k, v) => { vt.ayar[k] = v; },
};
const yeniImap = () => new ImapFlow({ host: '127.0.0.1', port: 19143, secure: false, auth: { user: 'testuser', pass: 'testpass' }, logger: false });
const ayristir = k => PostalMime.parse(k);
const kurallar = { kendiAlanlar: ['germbainsaat.com'], engelli: [], guvenilir: [] };

let imap = yeniImap(); await imap.connect();
let r = await T.tara({ imap, ayristir, db, hesap: 'info@germbainsaat.com', kullanici: 'U1', kurallar });
console.log('1. tarama:', JSON.stringify(r));
console.log(vt.postalar.map(p => `${p.seviye.padEnd(9)} ${p.klasor.padEnd(16)} uid=${p.uid} ${p.konu} | ${p.guvenlik.nedenler.join(' ; ').slice(0, 110)}`).join('\n'));
console.log('belgeler:', vt.belgeler.map(b => b.yol), 'kutu:', vt.kutu.map(k => [k.dosya_adi, k.durum, k.neden]));
console.log('klasörler:', (await imap.list()).map(k => k.path));
const st = await imap.status('INBOX', { messages: true }); const sk = await imap.status('INBOX.Karantina', { messages: true });
console.log('INBOX:', st.messages, 'Karantina:', sk.messages);
r = await T.tara({ imap, ayristir, db, hesap: 'info@germbainsaat.com', kullanici: 'U1', kurallar });
console.log('2. tarama (yeni yok):', JSON.stringify(r));
// içerik getir ve karantinadan geri al
const k = vt.postalar.find(p => p.klasor === 'INBOX.Karantina');
const g = await T.getir({ imap, ayristir, klasor: k.klasor, uid: k.uid });
console.log('getir:', JSON.stringify(g).slice(0, 120));
const yeniUid = await T.tasi({ imap, klasor: k.klasor, uid: k.uid, hedef: 'INBOX' });
console.log('geri alındı, yeni uid:', yeniUid, 'INBOX:', (await imap.status('INBOX', { messages: true })).messages);
// geri alınan posta tekrar taramada yeniden işlenmemeli (özet aynı)
r = await T.tara({ imap, ayristir, db, hesap: 'info@germbainsaat.com', kullanici: 'U1', kurallar });
console.log('3. tarama:', JSON.stringify(r), 'posta sayısı:', vt.postalar.length);
await imap.logout(); sunucu.close(); process.exit(0);
