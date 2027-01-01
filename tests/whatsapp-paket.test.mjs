import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { paketYap } from '../tools/whatsapp-paket.mjs';

function sha256Hex(metin) {
  return createHash('sha256').update(metin, 'utf8').digest('hex');
}

function base64Ozet(icerik) {
  const tampon = createHash('sha256').update(icerik, 'utf8').digest();
  return {
    base64: tampon.toString('base64'),
    hex: tampon.toString('hex'),
  };
}

function tamSemaKur(db) {
  db.exec(`
    CREATE TABLE jid (
      _id INTEGER PRIMARY KEY,
      server TEXT,
      raw_string TEXT
    );
    CREATE TABLE chat (
      _id INTEGER PRIMARY KEY,
      jid_row_id INTEGER,
      subject TEXT
    );
    CREATE TABLE message (
      _id INTEGER PRIMARY KEY,
      chat_row_id INTEGER,
      from_me INTEGER,
      key_id TEXT,
      sender_jid_row_id INTEGER,
      timestamp INTEGER,
      message_type INTEGER,
      text_data TEXT,
      sort_id INTEGER
    );
    CREATE TABLE message_media (
      message_row_id INTEGER,
      file_size INTEGER,
      mime_type TEXT,
      media_name TEXT,
      file_hash TEXT,
      media_duration INTEGER,
      page_count INTEGER,
      width INTEGER,
      height INTEGER,
      media_caption TEXT,
      file_path TEXT
    );
    CREATE TABLE message_quoted (
      message_row_id INTEGER,
      from_me INTEGER,
      key_id TEXT,
      text_data TEXT,
      message_type INTEGER
    );
    CREATE TABLE message_quoted_media (
      message_row_id INTEGER,
      media_name TEXT,
      media_caption TEXT
    );
    CREATE TABLE message_add_on (
      _id INTEGER PRIMARY KEY,
      from_me INTEGER,
      parent_message_row_id INTEGER
    );
    CREATE TABLE message_add_on_reaction (
      message_add_on_row_id INTEGER,
      reaction TEXT
    );
    CREATE TABLE message_edit_info (
      message_row_id INTEGER
    );
    CREATE TABLE message_forwarded (
      message_row_id INTEGER
    );
    CREATE TABLE message_location (
      message_row_id INTEGER,
      latitude REAL,
      longitude REAL,
      place_name TEXT,
      place_address TEXT
    );
    CREATE TABLE message_vcard (
      message_row_id INTEGER,
      vcard TEXT
    );
    CREATE TABLE message_thumbnail (
      message_row_id INTEGER,
      thumbnail BLOB
    );
    CREATE TABLE call_log (
      _id INTEGER PRIMARY KEY,
      video_call INTEGER,
      duration INTEGER,
      call_result INTEGER
    );
    CREATE TABLE message_call_log (
      message_row_id INTEGER,
      call_log_row_id INTEGER
    );
  `);
}

test('yanıt, tepki, silinen, eksik/bulunan dosya, belge adı tekrarı ve telefon numaraları', () => {
  const db = new DatabaseSync(':memory:');
  try {
    tamSemaKur(db);

    const sahteTelJid = '900000000001@s.whatsapp.net';
    const sahteVcardTel = '+90 000 000 00 99';
    db.prepare('INSERT INTO jid (_id, server, raw_string) VALUES (?, ?, ?)').run(
      1,
      's.whatsapp.net',
      sahteTelJid,
    );
    db.prepare('INSERT INTO chat (_id, jid_row_id, subject) VALUES (?, ?, ?)').run(
      12,
      1,
      null,
    );

    const dosyaBulunan = base64Ozet('sahte-resim-icerigi');
    const dosyaDrive = base64Ozet('sahte-dekont-icerigi');
    const dosyaEksik = base64Ozet('sahte-eksik-dosya');

    const mesajEkle = db.prepare(`
      INSERT INTO message (_id, chat_row_id, from_me, key_id, sender_jid_row_id, timestamp, message_type, text_data, sort_id)
      VALUES (?, 12, ?, ?, ?, ?, ?, ?, ?)
    `);

    // 1: Normal gelen metin + tepki (biri boş/kaldırılmış) + düzenlendi
    mesajEkle.run(1, 0, 'KEY-1', 1, 1735689600000, 0, 'Günaydın, faturayı gönderiyorum.', 1);
    db.prepare('INSERT INTO message_edit_info (message_row_id) VALUES (?)').run(1);
    db.prepare('INSERT INTO message_add_on (_id, from_me, parent_message_row_id) VALUES (?, ?, ?)').run(10, 1, 1);
    db.prepare('INSERT INTO message_add_on_reaction (message_add_on_row_id, reaction) VALUES (?, ?)').run(10, '👍');
    db.prepare('INSERT INTO message_add_on (_id, from_me, parent_message_row_id) VALUES (?, ?, ?)').run(11, 0, 1);
    db.prepare('INSERT INTO message_add_on_reaction (message_add_on_row_id, reaction) VALUES (?, ?)').run(11, '✅');
    db.prepare('INSERT INTO message_add_on (_id, from_me, parent_message_row_id) VALUES (?, ?, ?)').run(12, 1, 1);
    db.prepare('INSERT INTO message_add_on_reaction (message_add_on_row_id, reaction) VALUES (?, ?)').run(12, '');

    // 2: Belge (text_data === media_name tekrarı boş bırakılmalı, Drive'da var)
    mesajEkle.run(2, 0, 'KEY-2', 1, 1735689660000, 9, 'ornek-dekont.pdf', 2);
    db.prepare(`
      INSERT INTO message_media (message_row_id, file_size, mime_type, media_name, file_hash, media_duration, page_count, width, height, media_caption, file_path)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(2, 24500, 'application/pdf', 'ornek-dekont.pdf', dosyaDrive.base64, 0, 2, 0, 0, null, null);

    // 3: Belgeye yanıt (message_quoted.text_data boş, message_quoted_media adı kullanılmalı) + iletildi
    mesajEkle.run(3, 1, 'KEY-3', null, 1735689720000, 0, 'Aldım, işliyorum.', 3);
    db.prepare(`
      INSERT INTO message_quoted (message_row_id, from_me, key_id, text_data, message_type)
      VALUES (?, ?, ?, ?, ?)
    `).run(3, 0, 'KEY-2', null, 9);
    db.prepare(`
      INSERT INTO message_quoted_media (message_row_id, media_name, media_caption)
      VALUES (?, ?, ?)
    `).run(3, 'ornek-dekont.pdf', null);
    db.prepare('INSERT INTO message_forwarded (message_row_id) VALUES (?)').run(3);

    // 4: Resim (diskte bulunan dosya, media_name boş -> file_path taban adı)
    mesajEkle.run(4, 0, 'KEY-4', 1, 1735689780000, 1, null, 4);
    db.prepare(`
      INSERT INTO message_media (message_row_id, file_size, mime_type, media_name, file_hash, media_duration, page_count, width, height, media_caption, file_path)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(4, 12000, 'image/jpeg', null, dosyaBulunan.base64, 0, 0, 800, 600, 'Şantiye girişi', 'Media/Images/IMG-0001.jpg');

    // 5: Eksik dosya (hem diskte hem Drive'da yok)
    mesajEkle.run(5, 1, 'KEY-5', null, 1735689840000, 9, 'Açıklamalı belge', 5);
    db.prepare(`
      INSERT INTO message_media (message_row_id, file_size, mime_type, media_name, file_hash, media_duration, page_count, width, height, media_caption, file_path)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(5, 9999, 'application/pdf', 'eksik.pdf', dosyaEksik.base64, 0, 1, 0, 0, null, null);

    // 6: Silinen mesaj (message_media kaydı olsa bile ek: null olmalı)
    mesajEkle.run(6, 0, 'KEY-6', 1, 1735689900000, 15, 'Silinmeden önce', 6);
    db.prepare(`
      INSERT INTO message_media (message_row_id, file_size, mime_type, media_name, file_hash, media_duration, page_count, width, height, media_caption, file_path)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(6, 123, 'image/jpeg', 'silindi.jpg', dosyaBulunan.base64, 0, 0, 100, 100, null, null);

    // 7: Kişi kartı (ad ve numara)
    mesajEkle.run(7, 0, 'KEY-7', 1, 1735689960000, 4, null, 7);
    db.prepare('INSERT INTO message_vcard (message_row_id, vcard) VALUES (?, ?)').run(
      7,
      `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Deneme Kişi\r\nTEL;waid=900000000099:${sahteVcardTel}\r\nEND:VCARD`,
    );

    // 8: Konum
    mesajEkle.run(8, 0, 'KEY-8', 1, 1735690020000, 5, null, 8);
    db.prepare(`
      INSERT INTO message_location (message_row_id, latitude, longitude, place_name, place_address)
      VALUES (?, ?, ?, ?, ?)
    `).run(8, 41.01, 28.97, 'Örnek Şantiye', 'Örnek Cad. No:1');

    // 9 ve 10: Sesli cevaplanan ve görüntülü cevapsız arama
    mesajEkle.run(9, 1, 'KEY-9', null, 1735690080000, 90, null, 9);
    db.prepare('INSERT INTO call_log (_id, video_call, duration, call_result) VALUES (?, ?, ?, ?)').run(100, 0, 65, 5);
    db.prepare('INSERT INTO message_call_log (message_row_id, call_log_row_id) VALUES (?, ?)').run(9, 100);

    mesajEkle.run(10, 0, 'KEY-10', 1, 1735690140000, 90, null, 10);
    db.prepare('INSERT INTO call_log (_id, video_call, duration, call_result) VALUES (?, ?, ?, ?)').run(101, 1, 0, 2);
    db.prepare('INSERT INTO message_call_log (message_row_id, call_log_row_id) VALUES (?, ?)').run(10, 101);

    // 11: Sistem bildirimi (metin boş)
    mesajEkle.run(11, 0, 'KEY-11', null, 1735690200000, 7, null, 11);

    // 12: Albüm başlığı (99) atlanmalı
    mesajEkle.run(12, 0, 'KEY-12', 1, 1735690260000, 99, null, 12);

    // 13: Bilinmeyen mesaj türü
    mesajEkle.run(13, 1, 'KEY-13', null, 1735690320000, 777, 'gizem', 13);

    const dosyalar = new Map([
      [dosyaBulunan.hex, { yol: '/sahte/medya/resim.jpg' }],
      [dosyaDrive.hex, { drive_id: 'drv-sahte-1' }],
    ]);

    const paket = paketYap(db, { sohbetNo: 12, ad: 'Örnek Sohbet', dosyalar });

    assert.equal(paket.surum, 1);
    assert.equal(paket.kaynak, 'whatsapp');
    assert.deepEqual(paket.sohbet, {
      kimlik: `wa:${sha256Hex(sahteTelJid).slice(0, 32)}`,
      ad: 'Örnek Sohbet',
      tur: 'kisi',
      telefon: '+900000000001',
    });

    // 13 mesaj eklendi, 99 (albüm) atlandı -> 12 mesaj
    assert.equal(paket.mesajlar.length, 12);

    // 1. mesaj: tepki + düzenlendi
    const m1 = paket.mesajlar[0];
    assert.equal(m1.kimlik, sha256Hex('KEY-1').slice(0, 32));
    assert.equal(m1.yon, 'gelen');
    assert.equal(m1.duzenlendi, true);
    assert.equal(m1.iletildi, false);
    assert.deepEqual(m1.tepkiler, [
      { kim: 'ben', emoji: '👍' },
      { kim: 'karsi', emoji: '✅' },
    ]);

    // 2. mesaj: belge adı tekrarı boş bırakılır, drive_id ile var:true
    const m2 = paket.mesajlar[1];
    assert.equal(m2.tur, 'belge');
    assert.equal(m2.metin, '');
    assert.deepEqual(m2.ek, {
      ad: 'ornek-dekont.pdf',
      tur: 'application/pdf',
      boyut: 24500,
      ozet: dosyaDrive.hex,
      sure: null,
      sayfa: 2,
      en: null,
      boy: null,
      drive_id: 'drv-sahte-1',
      var: true,
    });

    // 3. mesaj: belgeye yanıt (message_quoted_media'dan ad) + iletildi
    const m3 = paket.mesajlar[2];
    assert.equal(m3.iletildi, true);
    assert.deepEqual(m3.yanit, {
      kimlik: sha256Hex('KEY-2').slice(0, 32),
      gonderen: 'Örnek Sohbet',
      metin: 'ornek-dekont.pdf',
      tur: 'belge',
    });

    // 4. mesaj: diskte bulunan dosya + file_path taban adı + media_caption
    const m4 = paket.mesajlar[3];
    assert.equal(m4.tur, 'resim');
    assert.equal(m4.metin, 'Şantiye girişi');
    assert.equal(m4.ek.ad, 'IMG-0001.jpg');
    assert.equal(m4.ek.var, true);
    assert.equal(m4.ek.drive_id, null);
    assert.equal(m4.ek.en, 800);
    assert.equal(m4.ek.boy, 600);

    // 5. mesaj: eksik dosya + açıklamalı belge metni korunur
    const m5 = paket.mesajlar[4];
    assert.equal(m5.tur, 'belge');
    assert.equal(m5.metin, 'Açıklamalı belge');
    assert.equal(m5.ek.var, false);
    assert.equal(m5.ek.drive_id, null);

    // 6. mesaj: silindi -> ek null, metin boş
    const m6 = paket.mesajlar[5];
    assert.equal(m6.tur, 'silindi');
    assert.equal(m6.ek, null);
    assert.equal(m6.metin, '');

    // 7. mesaj: kişi kartı yalnız FN
    const m7 = paket.mesajlar[6];
    assert.equal(m7.tur, 'kisi');
    assert.equal(m7.metin, 'Kişi: Deneme Kişi · +90 000 000 00 99');

    // 8. mesaj: konum
    const m8 = paket.mesajlar[7];
    assert.equal(m8.tur, 'konum');
    assert.equal(m8.metin, 'Örnek Şantiye\nÖrnek Cad. No:1\nhttps://maps.google.com/?q=41.01,28.97');

    // 9 ve 10: aramalar
    assert.equal(paket.mesajlar[8].metin, 'Sesli arama · 1:05');
    assert.equal(paket.mesajlar[9].metin, 'Görüntülü arama · cevapsız');

    // 11: sistem
    assert.equal(paket.mesajlar[10].yon, 'sistem');
    assert.equal(paket.mesajlar[10].tur, 'sistem');
    assert.equal(paket.mesajlar[10].metin, 'Sistem bildirimi');

    // 12 (ham 13): bilinmeyen tür
    assert.equal(paket.mesajlar[11].yon, 'sistem');
    assert.equal(paket.mesajlar[11].tur, 'sistem');
    assert.equal(paket.mesajlar[11].metin, 'Desteklenmeyen mesaj türü');

    // Numara yalnız kendi yerinde durur; ham WhatsApp adresi ve kartın kalanı pakete girmez
    const paketJson = JSON.stringify(paket);
    assert.equal(paketJson.split('900000000001').length, 2);
    assert.equal(paketJson.split(sahteVcardTel).length, 2);
    assert.equal(paketJson.includes('s.whatsapp.net'), false);
    assert.equal(paketJson.includes('BEGIN:VCARD'), false);
  } finally {
    db.close();
  }
});

test('grup sohbeti ve isteğe bağlı tablolar olmadan en küçük şema', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE jid (_id INTEGER PRIMARY KEY, server TEXT, raw_string TEXT);
      CREATE TABLE chat (_id INTEGER PRIMARY KEY, jid_row_id INTEGER, subject TEXT);
      CREATE TABLE message (
        _id INTEGER PRIMARY KEY,
        chat_row_id INTEGER,
        from_me INTEGER,
        key_id TEXT,
        sender_jid_row_id INTEGER,
        timestamp INTEGER,
        message_type INTEGER,
        text_data TEXT,
        sort_id INTEGER
      );
    `);
    db.prepare('INSERT INTO jid (_id, server, raw_string) VALUES (1, ?, ?)').run(
      'g.us',
      '000000000000-111111@g.us',
    );
    db.prepare('INSERT INTO jid (_id, server, raw_string) VALUES (2, ?, ?)').run(
      's.whatsapp.net',
      '900000000002@s.whatsapp.net',
    );
    db.prepare('INSERT INTO chat (_id, jid_row_id, subject) VALUES (5, 1, ?)').run('Şantiye Grubu');
    db.prepare(`
      INSERT INTO message (_id, chat_row_id, from_me, key_id, sender_jid_row_id, timestamp, message_type, text_data, sort_id)
      VALUES (1, 5, 0, 'G-1', 2, 1735689600000, 0, 'Toplantı yarın.', 1)
    `).run();

    const paket = paketYap(db, { sohbetNo: 5, ad: 'Şantiye Ekibi' });
    assert.equal(paket.sohbet.tur, 'grup');
    assert.equal('telefon' in paket.sohbet, false);
    assert.equal(paket.mesajlar.length, 1);
    assert.match(paket.mesajlar[0].gonderen, /^Üye [0-9a-f]{6}$/);
    assert.equal(JSON.stringify(paket).includes('900000000002'), false);
    assert.equal(JSON.stringify(paket).includes('000000000000-111111'), false);
  } finally {
    db.close();
  }
});

test('numarası gizli kimlikli (lid) sohbetin telefonu eşlemeden bulunur, eşleme yoksa boş kalır', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE jid (_id INTEGER PRIMARY KEY, server TEXT, raw_string TEXT);
      CREATE TABLE chat (_id INTEGER PRIMARY KEY, jid_row_id INTEGER, subject TEXT);
      CREATE TABLE message (_id INTEGER PRIMARY KEY, chat_row_id INTEGER, from_me INTEGER, key_id TEXT, timestamp INTEGER, message_type INTEGER, text_data TEXT);
      CREATE TABLE jid_map (lid_row_id INTEGER, jid_row_id INTEGER);
      INSERT INTO jid VALUES (1, 'lid', '111111111111111@lid'), (2, 's.whatsapp.net', '900000000003@s.whatsapp.net'), (3, 'lid', '222222222222222@lid');
      INSERT INTO chat VALUES (7, 1, NULL), (8, 3, NULL);
      INSERT INTO jid_map VALUES (1, 2);
    `);
    const p = paketYap(db, { sohbetNo: 7, ad: 'Örnek' });
    assert.equal(p.sohbet.telefon, '+900000000003');
    assert.equal(p.sohbet.kimlik, `wa:${sha256Hex('111111111111111@lid').slice(0, 32)}`);   // kimlik değişmez: eski sohbet yeniden açılmaz
    assert.equal('telefon' in paketYap(db, { sohbetNo: 8, ad: 'Örnek' }).sohbet, false);
  } finally {
    db.close();
  }
});

test('inmemiş dosyanın boyutu file_length alanından gelir, uzantısız ad tekrarı boş metin olur', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE chat (_id INTEGER, jid_row_id INTEGER, subject TEXT);
    CREATE TABLE message (_id INTEGER, chat_row_id INTEGER, from_me INTEGER, key_id TEXT, timestamp INTEGER, message_type INTEGER, text_data TEXT);
    CREATE TABLE message_media (message_row_id INTEGER, file_size INTEGER, file_length INTEGER, media_name TEXT, media_caption TEXT);
    INSERT INTO chat VALUES (1, NULL, NULL);
    INSERT INTO message VALUES (1, 1, 0, 'k1', 1760000000000, 9, NULL);
    INSERT INTO message_media VALUES (1, 0, 2048, 'Belge.pdf', 'Belge');`);
  const [m] = paketYap(db, { sohbetNo: 1, ad: 'Deneme' }).mesajlar;
  assert.equal(m.ek.boyut, 2048);
  assert.equal(m.metin, '');
  db.close();
});
