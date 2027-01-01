import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, realpathSync } from 'node:fs';
import { access, mkdir, mkdtemp, readdir, readFile, rm, stat, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { telefonDuzelt, telefonYaz } from '../js/sohbet.js';

const MESAJ_TURLERI = new Map([
  [0, 'metin'],
  [1, 'resim'],
  [2, 'ses'],
  [3, 'video'],
  [4, 'kisi'],
  [5, 'konum'],
  [7, 'sistem'],
  [9, 'belge'],
  [13, 'video'],
  [14, 'kisi'],
  [15, 'silindi'],
  [16, 'konum'],
  [20, 'cikartma'],
  [42, 'resim'],
  [90, 'arama'],
]);

const RESIM_UZANTILARI = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.gif', '.bmp', '.tif', '.tiff',
]);

const PDF_VIDEO_UZANTILARI = new Set([
  '.pdf', '.mp4', '.mov', '.m4v', '.3gp', '.mkv', '.webm', '.avi',
]);

const KUCUK_ES_ZAMANLI = 4;
const KOMUT_ZAMAN_ASIMI_MS = 30000;

function sha256Hex(metin) {
  return createHash('sha256').update(metin, 'utf8').digest('hex');
}

function kisaOzet(metin) {
  return sha256Hex(metin).slice(0, 32);
}

function hashHexYap(deger) {
  if (deger == null) return null;
  if (deger instanceof Uint8Array) {
    return deger.byteLength > 0 ? Buffer.from(deger).toString('hex').toLowerCase() : null;
  }
  if (typeof deger !== 'string') return null;
  const temiz = deger.trim();
  if (!temiz) return null;
  if (/^[0-9a-fA-F]{64}$/.test(temiz)) return temiz.toLowerCase();
  const tampon = Buffer.from(temiz, 'base64');
  return tampon.length > 0 ? tampon.toString('hex').toLowerCase() : null;
}

function pozitifSayi(deger) {
  if (deger == null) return null;
  const sayi = Number(deger);
  return Number.isFinite(sayi) && sayi > 0 ? sayi : null;
}

function isoZaman(ms) {
  const sayi = Number(ms);
  if (!Number.isFinite(sayi)) return new Date(0).toISOString();
  return new Date(sayi).toISOString();
}

function sureBicimle(saniye) {
  const toplam = Math.floor(Number(saniye));
  if (!Number.isFinite(toplam) || toplam <= 0) return '';
  const saat = Math.floor(toplam / 3600);
  const dakika = Math.floor((toplam % 3600) / 60);
  const kalan = toplam % 60;
  const sn = String(kalan).padStart(2, '0');
  if (saat > 0) {
    return `${saat}:${String(dakika).padStart(2, '0')}:${sn}`;
  }
  return `${dakika}:${sn}`;
}

function mesajTuruCoz(kod) {
  const sayi = Number(kod);
  if (Number.isFinite(sayi) && MESAJ_TURLERI.has(sayi)) {
    return { tur: MESAJ_TURLERI.get(sayi), bilinmeyen: false };
  }
  return { tur: 'sistem', bilinmeyen: true };
}

function quotedPrintableCoz(metin) {
  const tekSatir = metin.replace(/=\r?\n/g, '');
  const baytlar = [];
  for (let i = 0; i < tekSatir.length; i++) {
    if (
      tekSatir[i] === '=' &&
      i + 2 < tekSatir.length &&
      /^[0-9a-fA-F]{2}$/.test(tekSatir.slice(i + 1, i + 3))
    ) {
      baytlar.push(parseInt(tekSatir.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const parca = Buffer.from(tekSatir[i], 'utf8');
      for (const b of parca) baytlar.push(b);
    }
  }
  return Buffer.from(baytlar).toString('utf8');
}

/* Her kart için "Ad · +90 5.." (numara yoksa yalnız ad) */
function vcardAdlariniCikar(vcardlar) {
  const adlar = [];
  for (const ham of vcardlar) {
    if (!ham || typeof ham !== 'string') continue;
    const satirlar = ham.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const birlesik = [];
    for (const satir of satirlar) {
      if ((satir.startsWith(' ') || satir.startsWith('\t')) && birlesik.length > 0) {
        birlesik[birlesik.length - 1] += satir.slice(1);
      } else if (
        birlesik.length > 0 &&
        /QUOTED-PRINTABLE/i.test(birlesik[birlesik.length - 1]) &&
        birlesik[birlesik.length - 1].endsWith('=')
      ) {
        birlesik[birlesik.length - 1] = birlesik[birlesik.length - 1].slice(0, -1) + satir;
      } else {
        birlesik.push(satir);
      }
    }

    const telefonlar = new Set();
    for (const satir of birlesik) {
      const tel = /^(?:[\w-]+\.)?TEL((?:;[^:]*)?):(.*)$/i.exec(satir);
      if (!tel) continue;
      const waid = /waid=(\d{8,15})/i.exec(tel[1]);
      const no = waid ? telefonDuzelt(`+${waid[1]}`) : telefonDuzelt(tel[2].replace(/^tel:/i, ''));
      if (no) telefonlar.add(telefonYaz(no));
    }

    for (const satir of birlesik) {
      const eslesme = /^FN(?:;([^:]*))?:(.*)$/i.exec(satir);
      if (!eslesme) continue;
      const parametre = eslesme[1] || '';
      let deger = eslesme[2] || '';
      if (/QUOTED-PRINTABLE/i.test(parametre)) {
        deger = quotedPrintableCoz(deger);
      }
      deger = deger
        .replace(/\\n/gi, ' ')
        .replace(/\\([,;\\])/g, '$1')
        .trim();
      if (deger) adlar.push([deger, ...telefonlar].join(' · '));
    }
  }
  return adlar;
}

function konumMetniOlustur(konum, yedekMetin) {
  if (!konum) return yedekMetin || '';
  const parcalar = [];
  const yerAdi = typeof konum.place_name === 'string' ? konum.place_name.trim() : '';
  const yerAdresi = typeof konum.place_address === 'string' ? konum.place_address.trim() : '';
  if (yerAdi) parcalar.push(yerAdi);
  if (yerAdresi && yerAdresi !== yerAdi) parcalar.push(yerAdresi);
  if (konum.latitude != null && konum.longitude != null) {
    const enlem = Number(konum.latitude);
    const boylam = Number(konum.longitude);
    if (Number.isFinite(enlem) && Number.isFinite(boylam)) {
      parcalar.push(`https://maps.google.com/?q=${enlem},${boylam}`);
    }
  }
  return parcalar.length > 0 ? parcalar.join('\n') : (yedekMetin || '');
}

function aramaMetniOlustur(arama) {
  const goruntulu = Number(arama?.video_call) === 1;
  const baslik = goruntulu ? 'Görüntülü arama' : 'Sesli arama';
  if (!arama) return baslik;
  const sure = Number(arama.duration);
  if (Number.isFinite(sure) && sure > 0) {
    return `${baslik} · ${sureBicimle(sure)}`;
  }
  return `${baslik} · cevapsız`;
}

function dosyaAdiBul(medya, tur) {
  const medyaAdi = typeof medya.media_name === 'string' ? medya.media_name.trim() : '';
  if (medyaAdi) return medyaAdi;
  const yol = typeof medya.file_path === 'string' ? medya.file_path.trim() : '';
  if (yol) {
    const taban = path.posix.basename(yol.replace(/\\/g, '/'));
    if (taban && taban !== '.' && taban !== '/') return taban;
  }
  return tur;
}

function mevcutTablolar(db) {
  const satirlar = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all();
  return new Set(satirlar.map((s) => s.name));
}

function tabloSutunlari(db, tablo) {
  const satirlar = db.prepare(`PRAGMA table_info(${tablo})`).all();
  return new Set(satirlar.map((s) => s.name));
}

function sutunSecimi(mevcut, istenenler, onEk = '') {
  const p = onEk ? `${onEk}.` : '';
  return istenenler
    .map((ad) => (mevcut.has(ad) ? `${p}${ad}` : `NULL AS ${ad}`))
    .join(', ');
}

function dosyaHaritasiHazirla(dosyalar) {
  const harita = new Map();
  if (!(dosyalar instanceof Map)) return harita;
  for (const [anahtar, deger] of dosyalar.entries()) {
    if (typeof anahtar !== 'string' || !deger || typeof deger !== 'object') continue;
    const temiz = anahtar.trim().toLowerCase();
    if (!temiz) continue;
    harita.set(temiz, {
      yol: typeof deger.yol === 'string' && deger.yol ? deger.yol : null,
      drive_id: typeof deger.drive_id === 'string' && deger.drive_id ? deger.drive_id : null,
    });
  }
  return harita;
}

/* Kişinin numarası: adres numara taşıyorsa ondan, gizli kimlikse (lid) jid_map eşlemesinden */
function jidTelefonu(db, tablolar, jid, jidNo) {
  const coz = (a) => { const m = /^(\d{8,15})@s\.whatsapp\.net$/.exec(String(a || '')); return m ? telefonDuzelt(`+${m[1]}`) : null; };
  if (!jid) return null;
  const dogrudan = coz(jid.raw_string);
  if (dogrudan || !tablolar.has('jid_map')) return dogrudan;
  const s = tabloSutunlari(db, 'jid_map');
  if (!s.has('lid_row_id') || !s.has('jid_row_id')) return null;
  return coz(db.prepare('SELECT j.raw_string FROM jid_map m JOIN jid j ON j._id = m.jid_row_id WHERE m.lid_row_id = ?').get(jidNo)?.raw_string);
}

function sohbetCozumle(db, { sohbetNo, ad, dosyalar } = {}) {
  const tablolar = mevcutTablolar(db);
  if (!tablolar.has('chat') || !tablolar.has('message')) {
    throw new Error('Veritabanında gerekli chat veya message tablosu bulunamadı.');
  }

  const chatSutunlari = tabloSutunlari(db, 'chat');
  const sohbetSatir = db
    .prepare(
      `SELECT ${sutunSecimi(chatSutunlari, ['_id', 'jid_row_id', 'subject'])}
       FROM chat WHERE _id = ?`,
    )
    .get(sohbetNo);

  if (!sohbetSatir) {
    throw new Error(`Sohbet bulunamadı: ${sohbetNo}`);
  }

  const jidHaritasi = new Map();
  if (tablolar.has('jid')) {
    const jidSutunlari = tabloSutunlari(db, 'jid');
    const msgSutunlariJid = tabloSutunlari(db, 'message');
    const jidSorgu = msgSutunlariJid.has('sender_jid_row_id')
      ? `SELECT DISTINCT ${sutunSecimi(jidSutunlari, ['_id', 'server', 'raw_string'], 'j')}
         FROM jid j
         WHERE j._id = ?
            OR j._id IN (
              SELECT DISTINCT sender_jid_row_id
              FROM message
              WHERE chat_row_id = ? AND sender_jid_row_id IS NOT NULL
            )`
      : `SELECT ${sutunSecimi(jidSutunlari, ['_id', 'server', 'raw_string'], 'j')}
         FROM jid j WHERE j._id = ?`;
    const jidSatirlari = msgSutunlariJid.has('sender_jid_row_id')
      ? db.prepare(jidSorgu).all(sohbetSatir.jid_row_id ?? -1, sohbetNo)
      : db.prepare(jidSorgu).all(sohbetSatir.jid_row_id ?? -1);
    for (const j of jidSatirlari) {
      jidHaritasi.set(j._id, j);
    }
  }

  const sohbetJid = sohbetSatir.jid_row_id != null ? jidHaritasi.get(sohbetSatir.jid_row_id) : null;
  const hamSohbetAdresi = sohbetJid?.raw_string
    ? String(sohbetJid.raw_string)
    : `chat:${sohbetNo}`;
  const sohbetTur = sohbetJid?.server === 'g.us' ? 'grup' : 'kisi';
  const sohbetTelefon = sohbetTur === 'kisi' ? jidTelefonu(db, tablolar, sohbetJid, sohbetSatir.jid_row_id) : null;
  const sohbetAd = (typeof ad === 'string' && ad.trim())
    ? ad.trim()
    : (typeof sohbetSatir.subject === 'string' && sohbetSatir.subject.trim()
      ? sohbetSatir.subject.trim()
      : 'Sohbet');
  const sohbet = {
    kimlik: `wa:${kisaOzet(hamSohbetAdresi)}`,
    ad: sohbetAd,
    tur: sohbetTur,
    ...(sohbetTelefon ? { telefon: sohbetTelefon } : {}),
  };

  const msgSutunlari = tabloSutunlari(db, 'message');
  const siralama = msgSutunlari.has('sort_id')
    ? 'ORDER BY timestamp ASC, sort_id ASC, _id ASC'
    : 'ORDER BY timestamp ASC, _id ASC';
  const hamMesajlar = db
    .prepare(
      `SELECT ${sutunSecimi(msgSutunlari, [
        '_id', 'chat_row_id', 'from_me', 'key_id', 'sender_jid_row_id',
        'timestamp', 'message_type', 'text_data', 'sort_id',
      ])}
       FROM message
       WHERE chat_row_id = ?
       ${siralama}`,
    )
    .all(sohbetNo);

  const medyaHaritasi = new Map();
  if (tablolar.has('message_media')) {
    const s = tabloSutunlari(db, 'message_media');
    const satirlar = db
      .prepare(
        `SELECT ${sutunSecimi(s, [
          'message_row_id', 'file_size', 'mime_type', 'media_name', 'file_hash',
          'media_duration', 'page_count', 'width', 'height', 'media_caption', 'file_path', 'file_length',
        ], 'mm')}
         FROM message_media mm
         JOIN message m ON m._id = mm.message_row_id
         WHERE m.chat_row_id = ?`,
      )
      .all(sohbetNo);
    for (const r of satirlar) {
      medyaHaritasi.set(r.message_row_id, r);
    }
  }

  const alintiHaritasi = new Map();
  if (tablolar.has('message_quoted')) {
    const s = tabloSutunlari(db, 'message_quoted');
    const satirlar = db
      .prepare(
        `SELECT ${sutunSecimi(s, [
          'message_row_id', 'from_me', 'key_id', 'text_data', 'message_type',
        ], 'mq')}
         FROM message_quoted mq
         JOIN message m ON m._id = mq.message_row_id
         WHERE m.chat_row_id = ?`,
      )
      .all(sohbetNo);
    for (const r of satirlar) {
      alintiHaritasi.set(r.message_row_id, r);
    }
  }

  const alintiMedyaHaritasi = new Map();
  if (tablolar.has('message_quoted_media')) {
    const s = tabloSutunlari(db, 'message_quoted_media');
    const satirlar = db
      .prepare(
        `SELECT ${sutunSecimi(s, ['message_row_id', 'media_name', 'media_caption'], 'mqm')}
         FROM message_quoted_media mqm
         JOIN message m ON m._id = mqm.message_row_id
         WHERE m.chat_row_id = ?`,
      )
      .all(sohbetNo);
    for (const r of satirlar) {
      alintiMedyaHaritasi.set(r.message_row_id, r);
    }
  }

  const tepkiHaritasi = new Map();
  if (tablolar.has('message_add_on') && tablolar.has('message_add_on_reaction')) {
    const sAdd = tabloSutunlari(db, 'message_add_on');
    const sRea = tabloSutunlari(db, 'message_add_on_reaction');
    if (
      sAdd.has('_id') &&
      sAdd.has('parent_message_row_id') &&
      sRea.has('message_add_on_row_id') &&
      sRea.has('reaction')
    ) {
      const satirlar = db
        .prepare(
          `SELECT a.parent_message_row_id,
                  ${sAdd.has('from_me') ? 'a.from_me' : '0 AS from_me'},
                  r.reaction
           FROM message_add_on a
           JOIN message_add_on_reaction r ON r.message_add_on_row_id = a._id
           JOIN message m ON m._id = a.parent_message_row_id
           WHERE m.chat_row_id = ?
           ORDER BY a._id ASC`,
        )
        .all(sohbetNo);
      for (const r of satirlar) {
        const emoji = typeof r.reaction === 'string' ? r.reaction.trim() : '';
        if (!emoji) continue;
        const liste = tepkiHaritasi.get(r.parent_message_row_id) || [];
        liste.push({
          kim: Number(r.from_me) === 1 ? 'ben' : 'karsi',
          emoji,
        });
        tepkiHaritasi.set(r.parent_message_row_id, liste);
      }
    }
  }

  const duzenlenenler = new Set();
  if (tablolar.has('message_edit_info')) {
    const satirlar = db
      .prepare(
        `SELECT e.message_row_id
         FROM message_edit_info e
         JOIN message m ON m._id = e.message_row_id
         WHERE m.chat_row_id = ?`,
      )
      .all(sohbetNo);
    for (const r of satirlar) duzenlenenler.add(r.message_row_id);
  }

  const iletilenler = new Set();
  if (tablolar.has('message_forwarded')) {
    const s = tabloSutunlari(db, 'message_forwarded');
    const kosul = s.has('forward_score')
      ? 'AND (f.forward_score IS NULL OR f.forward_score > 0)'
      : '';
    const satirlar = db
      .prepare(
        `SELECT f.message_row_id
         FROM message_forwarded f
         JOIN message m ON m._id = f.message_row_id
         WHERE m.chat_row_id = ? ${kosul}`,
      )
      .all(sohbetNo);
    for (const r of satirlar) iletilenler.add(r.message_row_id);
  }

  const konumHaritasi = new Map();
  if (tablolar.has('message_location')) {
    const s = tabloSutunlari(db, 'message_location');
    const satirlar = db
      .prepare(
        `SELECT ${sutunSecimi(s, [
          'message_row_id', 'latitude', 'longitude', 'place_name', 'place_address',
        ], 'ml')}
         FROM message_location ml
         JOIN message m ON m._id = ml.message_row_id
         WHERE m.chat_row_id = ?`,
      )
      .all(sohbetNo);
    for (const r of satirlar) konumHaritasi.set(r.message_row_id, r);
  }

  const vcardHaritasi = new Map();
  if (tablolar.has('message_vcard')) {
    const s = tabloSutunlari(db, 'message_vcard');
    if (s.has('message_row_id') && s.has('vcard')) {
      const satirlar = db
        .prepare(
          `SELECT v.message_row_id, v.vcard
           FROM message_vcard v
           JOIN message m ON m._id = v.message_row_id
           WHERE m.chat_row_id = ?`,
        )
        .all(sohbetNo);
      for (const r of satirlar) {
        const liste = vcardHaritasi.get(r.message_row_id) || [];
        if (typeof r.vcard === 'string') liste.push(r.vcard);
        vcardHaritasi.set(r.message_row_id, liste);
      }
    }
  }

  const kucukBlobHaritasi = new Map();
  if (tablolar.has('message_thumbnail')) {
    const s = tabloSutunlari(db, 'message_thumbnail');
    if (s.has('message_row_id') && s.has('thumbnail')) {
      const satirlar = db
        .prepare(
          `SELECT t.message_row_id, t.thumbnail
           FROM message_thumbnail t
           JOIN message m ON m._id = t.message_row_id
           WHERE m.chat_row_id = ?`,
        )
        .all(sohbetNo);
      for (const r of satirlar) {
        if (r.thumbnail instanceof Uint8Array && r.thumbnail.byteLength > 0) {
          kucukBlobHaritasi.set(r.message_row_id, r.thumbnail);
        }
      }
    }
  }

  const aramaHaritasi = new Map();
  if (tablolar.has('message_call_log') && tablolar.has('call_log')) {
    const sMcl = tabloSutunlari(db, 'message_call_log');
    const sCl = tabloSutunlari(db, 'call_log');
    if (sMcl.has('message_row_id') && sMcl.has('call_log_row_id') && sCl.has('_id')) {
      const satirlar = db
        .prepare(
          `SELECT mcl.message_row_id,
                  ${sutunSecimi(sCl, ['video_call', 'duration', 'call_result'], 'cl')}
           FROM message_call_log mcl
           JOIN call_log cl ON cl._id = mcl.call_log_row_id
           JOIN message m ON m._id = mcl.message_row_id
           WHERE m.chat_row_id = ?`,
        )
        .all(sohbetNo);
      for (const r of satirlar) aramaHaritasi.set(r.message_row_id, r);
    }
  }

  const dosyaHaritasi = dosyaHaritasiHazirla(dosyalar);
  const mesajlar = [];
  const kimlikGonderen = new Map();
  const kucukAdaylari = new Map();
  const diskDosyaHaritasi = new Map();
  let bilinmeyenSayisi = 0;
  let atlananSayisi = 0;

  function gonderenBul(yon, senderJidRowId) {
    if (yon === 'sistem') return null;
    if (yon === 'giden') return 'Ben';
    if (sohbetTur === 'kisi') return sohbetAd;
    const jid = senderJidRowId != null ? jidHaritasi.get(senderJidRowId) : null;
    if (jid?.raw_string) {
      return `Üye ${sha256Hex(String(jid.raw_string)).slice(0, 6)}`;
    }
    return 'Katılımcı';
  }

  for (const satir of hamMesajlar) {
    const kod = Number(satir.message_type);
    if (kod === 99) {
      atlananSayisi++;
      continue;
    }

    const { tur, bilinmeyen } = mesajTuruCoz(kod);
    if (bilinmeyen) bilinmeyenSayisi++;

    const yon = (kod === 7 || bilinmeyen)
      ? 'sistem'
      : (Number(satir.from_me) === 1 ? 'giden' : 'gelen');

    const kimlik = (satir.key_id != null && String(satir.key_id).length > 0)
      ? kisaOzet(String(satir.key_id))
      : kisaOzet(`msg:${satir._id}`);

    const gonderen = gonderenBul(yon, satir.sender_jid_row_id);
    kimlikGonderen.set(kimlik, gonderen);

    const medya = medyaHaritasi.get(satir._id) || null;
    let metin = '';

    if (bilinmeyen) {
      metin = 'Desteklenmeyen mesaj türü';
    } else if (tur === 'silindi') {
      metin = '';
    } else if (tur === 'konum') {
      metin = konumMetniOlustur(konumHaritasi.get(satir._id), satir.text_data);
    } else if (tur === 'kisi') {
      const vcardlar = vcardHaritasi.get(satir._id) || [];
      let adlar = vcardAdlariniCikar(vcardlar);
      if (adlar.length === 0 && typeof satir.text_data === 'string' && /BEGIN:VCARD/i.test(satir.text_data)) {
        adlar = vcardAdlariniCikar([satir.text_data]);
      }
      metin = adlar.length > 0 ? adlar.map((isim) => `Kişi: ${isim}`).join('\n') : 'Kişi';
    } else if (tur === 'arama') {
      metin = aramaMetniOlustur(aramaHaritasi.get(satir._id));
    } else if (tur === 'sistem') {
      const t = typeof satir.text_data === 'string' ? satir.text_data.trim() : '';
      metin = t || 'Sistem bildirimi';
    } else {
      let ham = typeof satir.text_data === 'string' ? satir.text_data : '';
      const baslik = typeof medya?.media_caption === 'string' ? medya.media_caption : '';
      const medyaAdi = typeof medya?.media_name === 'string' ? medya.media_name : '';

      const adTekrari = (t) => tur === 'belge' && medyaAdi.trim() && [medyaAdi.trim(), medyaAdi.trim().replace(/\.[^.]+$/, '')].includes(t.trim());
      if (adTekrari(ham)) ham = '';
      if (!ham.trim() && baslik.trim()) {
        if (!adTekrari(baslik)) {
          ham = baslik;
        }
      }
      metin = ham;
    }

    let ek = null;
    if (tur !== 'silindi' && medya) {
      const ozet = hashHexYap(medya.file_hash);
      const dosyaAd = dosyaAdiBul(medya, tur);
      const dosyaKaydi = ozet ? dosyaHaritasi.get(ozet) || null : null;
      const driveId = dosyaKaydi?.drive_id ?? null;
      const diskYol = dosyaKaydi?.yol ?? null;
      const varMi = Boolean(diskYol || driveId);

      ek = {
        ad: dosyaAd,
        tur: typeof medya.mime_type === 'string' && medya.mime_type.trim() ? medya.mime_type.trim() : null,
        boyut: pozitifSayi(medya.file_size) ?? pozitifSayi(medya.file_length),   // inmemiş dosyada file_size sıfırdır
        ozet,
        sure: pozitifSayi(medya.media_duration),
        sayfa: pozitifSayi(medya.page_count),
        en: pozitifSayi(medya.width),
        boy: pozitifSayi(medya.height),
        drive_id: driveId,
        var: varMi,
      };

      if (ozet && diskYol && !diskDosyaHaritasi.has(ozet)) {
        diskDosyaHaritasi.set(ozet, { ozet, yol: diskYol, ad: dosyaAd });
      }

      if (ozet) {
        const blob = kucukBlobHaritasi.get(satir._id) || null;
        const onceki = kucukAdaylari.get(ozet);
        if (!onceki) {
          kucukAdaylari.set(ozet, {
            ozet,
            yol: diskYol,
            tur,
            mime: ek.tur,
            thumbnail: blob,
          });
        } else {
          if (!onceki.yol && diskYol) onceki.yol = diskYol;
          if (!onceki.thumbnail && blob) onceki.thumbnail = blob;
          if (!onceki.mime && ek.tur) onceki.mime = ek.tur;
        }
      }
    }

    let yanit = null;
    const alinti = tur !== 'silindi' ? alintiHaritasi.get(satir._id) || null : null;
    if (alinti) {
      const yanitKimlik = (alinti.key_id != null && String(alinti.key_id).length > 0)
        ? kisaOzet(String(alinti.key_id))
        : null;
      const yanitTur = alinti.message_type != null
        ? mesajTuruCoz(alinti.message_type).tur
        : 'metin';
      const alintiMedya = alintiMedyaHaritasi.get(satir._id) || null;

      let yanitMetin = typeof alinti.text_data === 'string' ? alinti.text_data : '';
      if (yanitTur === 'kisi' && /BEGIN:VCARD/i.test(yanitMetin)) {
        const adlar = vcardAdlariniCikar([yanitMetin]);
        yanitMetin = adlar.length > 0 ? adlar.map((isim) => `Kişi: ${isim}`).join('\n') : 'Kişi';
      }
      if (!yanitMetin.trim() && alintiMedya) {
        const baslik = typeof alintiMedya.media_caption === 'string' ? alintiMedya.media_caption.trim() : '';
        const medyaAdi = typeof alintiMedya.media_name === 'string' ? alintiMedya.media_name.trim() : '';
        yanitMetin = baslik || medyaAdi || '';
      }

      let yanitGonderen;
      if (Number(alinti.from_me) === 1) {
        yanitGonderen = 'Ben';
      } else if (yanitKimlik && kimlikGonderen.has(yanitKimlik)) {
        yanitGonderen = kimlikGonderen.get(yanitKimlik);
      } else if (sohbetTur === 'kisi') {
        yanitGonderen = sohbetAd;
      } else {
        yanitGonderen = 'Katılımcı';
      }

      yanit = {
        kimlik: yanitKimlik,
        gonderen: yanitGonderen,
        metin: yanitMetin,
        tur: yanitTur,
      };
    }

    mesajlar.push({
      kimlik,
      zaman: isoZaman(satir.timestamp),
      yon,
      gonderen,
      metin,
      tur,
      ek,
      yanit,
      tepkiler: tepkiHaritasi.get(satir._id) || [],
      iletildi: iletilenler.has(satir._id),
      duzenlendi: duzenlenenler.has(satir._id),
    });
  }

  return {
    paket: {
      surum: 1,
      kaynak: 'whatsapp',
      sohbet,
      mesajlar,
    },
    kucukAdaylari,
    diskDosyalari: Array.from(diskDosyaHaritasi.values()),
    bilinmeyenSayisi,
    atlananSayisi,
  };
}

export function paketYap(db, { sohbetNo, ad, dosyalar } = {}) {
  return sohbetCozumle(db, { sohbetNo, ad, dosyalar }).paket;
}

function gerekenMedyaBilgileriniOku(db, sohbetNo) {
  const boyutlar = new Set();
  const ozetler = new Set();
  const tablolar = mevcutTablolar(db);
  if (!tablolar.has('message_media') || !tablolar.has('message')) {
    return { boyutlar, ozetler };
  }
  const s = tabloSutunlari(db, 'message_media');
  if (!s.has('message_row_id') || !s.has('file_hash')) {
    return { boyutlar, ozetler };
  }
  const satirlar = db
    .prepare(
      `SELECT ${sutunSecimi(s, ['file_size', 'file_length'], 'mm')}, mm.file_hash
       FROM message_media mm
       JOIN message m ON m._id = mm.message_row_id
       WHERE m.chat_row_id = ? AND m.message_type != 15 AND m.message_type != 99`,
    )
    .all(sohbetNo);

  for (const r of satirlar) {
    const ozet = hashHexYap(r.file_hash);
    if (!ozet) continue;
    ozetler.add(ozet);
    for (const boyut of [pozitifSayi(r.file_size), pozitifSayi(r.file_length)]) if (boyut) boyutlar.add(boyut);
  }
  return { boyutlar, ozetler };
}

async function dosyaSha256(yol) {
  const ozetleyici = createHash('sha256');
  for await (const parca of createReadStream(yol)) {
    ozetleyici.update(parca);
  }
  return ozetleyici.digest('hex');
}

async function klasorTara(klasor, boyutlar, ozetler, dosyalar) {
  let girisler;
  try {
    girisler = await readdir(klasor, { withFileTypes: true });
  } catch {
    return;
  }

  for (const giris of girisler) {
    const tamYol = path.join(klasor, giris.name);
    if (giris.isDirectory()) {
      await klasorTara(tamYol, boyutlar, ozetler, dosyalar);
    } else if (giris.isFile()) {
      let bilgi;
      try {
        bilgi = await stat(tamYol);
      } catch {
        continue;
      }
      if (!boyutlar.has(bilgi.size)) continue;
      let ozet;
      try {
        ozet = await dosyaSha256(tamYol);
      } catch {
        continue;
      }
      if (!ozetler.has(ozet)) continue;
      const onceki = dosyalar.get(ozet) || { yol: null, drive_id: null };
      if (!onceki.yol) {
        dosyalar.set(ozet, { yol: path.resolve(tamYol), drive_id: onceki.drive_id });
      }
    }
  }
}

async function dosyaListesiOku(listeYolu, dosyalar) {
  const icerik = await readFile(listeYolu, 'utf8');
  const veri = JSON.parse(icerik);
  if (!veri || typeof veri !== 'object' || Array.isArray(veri)) {
    throw new Error('Dosya listesi geçerli bir JSON nesnesi değil.');
  }
  for (const [anahtar, deger] of Object.entries(veri)) {
    if (!deger || typeof deger !== 'object') continue;
    const ozet = anahtar.trim().toLowerCase();
    if (!ozet) continue;
    dosyalar.set(ozet, {
      yol: typeof deger.yol === 'string' && deger.yol ? path.resolve(deger.yol) : null,
      drive_id: typeof deger.drive_id === 'string' && deger.drive_id ? deger.drive_id : null,
    });
  }
}

function komutCalistir(komut, argumanlar, zamanAsimiMs = KOMUT_ZAMAN_ASIMI_MS) {
  return new Promise((coz, reddet) => {
    const cocuk = spawn(komut, argumanlar, {
      stdio: 'ignore',
      shell: false,
    });
    let bitti = false;
    const zamanlayici = setTimeout(() => {
      if (!bitti) {
        bitti = true;
        cocuk.kill('SIGKILL');
        reddet(new Error(`${komut} zaman aşımına uğradı`));
      }
    }, zamanAsimiMs);

    cocuk.once('error', (hata) => {
      if (!bitti) {
        bitti = true;
        clearTimeout(zamanlayici);
        reddet(hata);
      }
    });

    cocuk.once('close', (kod) => {
      if (!bitti) {
        bitti = true;
        clearTimeout(zamanlayici);
        if (kod === 0) coz();
        else reddet(new Error(`${komut} çıkış kodu: ${kod}`));
      }
    });
  });
}

async function dosyaVarVeDoluMu(yol) {
  try {
    const bilgi = await stat(yol);
    return bilgi.isFile() && bilgi.size > 0;
  } catch {
    return false;
  }
}

function resimMi(aday) {
  if (aday.tur === 'resim' || aday.tur === 'cikartma') return true;
  if (typeof aday.mime === 'string' && aday.mime.toLowerCase().startsWith('image/')) return true;
  if (aday.yol && RESIM_UZANTILARI.has(path.extname(aday.yol).toLowerCase())) return true;
  return false;
}

function pdfVeyaVideoMi(aday) {
  if (aday.tur === 'video') return true;
  if (typeof aday.mime === 'string') {
    const m = aday.mime.toLowerCase();
    if (m === 'application/pdf' || m.startsWith('video/')) return true;
  }
  if (aday.yol && PDF_VIDEO_UZANTILARI.has(path.extname(aday.yol).toLowerCase())) return true;
  return false;
}

async function disktenKucukResimUret(aday, hedefYol) {
  if (process.platform !== 'darwin' || !aday.yol) return false;
  try {
    await access(aday.yol);
  } catch {
    return false;
  }

  if (resimMi(aday)) {
    await komutCalistir('sips', [
      '-Z', '480',
      '-s', 'format', 'jpeg',
      '-s', 'formatOptions', '65',
      aday.yol,
      '--out', hedefYol,
    ]);
    if (await dosyaVarVeDoluMu(hedefYol)) return true;
    await unlink(hedefYol).catch(() => {});
    return false;
  }

  if (pdfVeyaVideoMi(aday)) {
    const geciciKlasor = await mkdtemp(path.join(os.tmpdir(), 'wa-kucuk-'));
    try {
      await komutCalistir('qlmanage', ['-t', '-s', '480', '-o', geciciKlasor, aday.yol]);
      const dosyalar = await readdir(geciciKlasor);
      const pngAdi = dosyalar.find((d) => d.toLowerCase().endsWith('.png'));
      if (!pngAdi) return false;
      const pngYol = path.join(geciciKlasor, pngAdi);
      await komutCalistir('sips', [
        '-Z', '480',
        '-s', 'format', 'jpeg',
        '-s', 'formatOptions', '65',
        pngYol,
        '--out', hedefYol,
      ]);
      if (await dosyaVarVeDoluMu(hedefYol)) return true;
      await unlink(hedefYol).catch(() => {});
      return false;
    } finally {
      await rm(geciciKlasor, { recursive: true, force: true }).catch(() => {});
    }
  }

  return false;
}

async function esZamanliCalistir(ogeler, sinir, islev) {
  let sira = 0;
  const isciSayisi = Math.min(sinir, ogeler.length);
  const isciler = Array.from({ length: isciSayisi }, async () => {
    while (sira < ogeler.length) {
      const mevcut = sira++;
      await islev(ogeler[mevcut]);
    }
  });
  await Promise.all(isciler);
}

async function kucukResimleriUret(kucukAdaylari, kucukKlasoru) {
  const sonuc = { yeni: 0, mevcut: 0, hata: 0 };
  const adayListesi = Array.from(kucukAdaylari.values());

  await esZamanliCalistir(adayListesi, KUCUK_ES_ZAMANLI, async (aday) => {
    const hedefYol = path.join(kucukKlasoru, `${aday.ozet}.jpg`);
    if (await dosyaVarVeDoluMu(hedefYol)) {
      sonuc.mevcut++;
      return;
    }

    let uretildi = false;
    let diskDenendi = false;
    if (aday.yol && process.platform === 'darwin' && (resimMi(aday) || pdfVeyaVideoMi(aday))) {
      diskDenendi = true;
      try {
        uretildi = await disktenKucukResimUret(aday, hedefYol);
      } catch {
        await unlink(hedefYol).catch(() => {});
        uretildi = false;
      }
    }

    if (!uretildi && aday.thumbnail instanceof Uint8Array && aday.thumbnail.byteLength > 0) {
      try {
        await writeFile(hedefYol, aday.thumbnail);
        uretildi = true;
      } catch {
        sonuc.hata++;
        return;
      }
    }

    if (uretildi) {
      sonuc.yeni++;
    } else if (diskDenendi) {
      sonuc.hata++;
    }
  });

  return sonuc;
}

function raporYazdir({ paket, bilinmeyenSayisi, atlananSayisi, kucukSonuc }) {
  const turSayilari = new Map();
  let bulunanDosya = 0;
  let eksikDosya = 0;

  for (const m of paket.mesajlar) {
    turSayilari.set(m.tur, (turSayilari.get(m.tur) || 0) + 1);
    if (m.ek) {
      if (m.ek.var) bulunanDosya++;
      else eksikDosya++;
    }
  }

  console.log(`Mesaj sayısı: ${paket.mesajlar.length}`);
  console.log('Türlere göre:');
  for (const [tur, sayi] of Array.from(turSayilari.entries()).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${tur}: ${sayi}`);
  }
  console.log(`Bilinmeyen tür: ${bilinmeyenSayisi}`);
  if (atlananSayisi > 0) {
    console.log(`Atlanan (albüm): ${atlananSayisi}`);
  }
  console.log(`Dosya: ${bulunanDosya} bulunan, ${eksikDosya} eksik`);
  console.log(
    `Küçük resim: ${kucukSonuc.yeni + kucukSonuc.mevcut} ` +
    `(${kucukSonuc.yeni} yeni, ${kucukSonuc.mevcut} mevcut, ${kucukSonuc.hata} hata)`,
  );
}

function kullanimYazdir() {
  console.error(
    'Kullanım: node tools/whatsapp-paket.mjs --db msgstore.db --sohbet-no 12 ' +
    '--ad "Sohbet adı" --cikti klasor [--medya klasor]... [--dosya-listesi liste.json]',
  );
}

async function ana() {
  let degerler;
  try {
    ({ values: degerler } = parseArgs({
      args: process.argv.slice(2),
      options: {
        db: { type: 'string' },
        'sohbet-no': { type: 'string' },
        ad: { type: 'string' },
        cikti: { type: 'string' },
        medya: { type: 'string', multiple: true, default: [] },
        'dosya-listesi': { type: 'string' },
        help: { type: 'boolean', short: 'h', default: false },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (hata) {
    console.error(`Argüman hatası: ${hata.message}`);
    kullanimYazdir();
    process.exitCode = 1;
    return;
  }

  if (degerler.help) {
    kullanimYazdir();
    return;
  }

  const sohbetNoHam = degerler['sohbet-no'];
  if (!degerler.db || !sohbetNoHam || !degerler.ad || !degerler.cikti) {
    kullanimYazdir();
    process.exitCode = 1;
    return;
  }

  if (!/^\d+$/.test(sohbetNoHam)) {
    console.error('Hata: --sohbet-no tam sayı olmalıdır.');
    process.exitCode = 1;
    return;
  }
  const sohbetNo = Number(sohbetNoHam);

  const db = new DatabaseSync(degerler.db, { readOnly: true });
  try {
    const dosyalar = new Map();
    if (degerler['dosya-listesi']) {
      await dosyaListesiOku(degerler['dosya-listesi'], dosyalar);
    }

    if (degerler.medya.length > 0) {
      const { boyutlar, ozetler } = gerekenMedyaBilgileriniOku(db, sohbetNo);
      if (boyutlar.size > 0 && ozetler.size > 0) {
        for (const medyaKlasoru of degerler.medya) {
          await klasorTara(medyaKlasoru, boyutlar, ozetler, dosyalar);
        }
      }
    }

    const { paket, kucukAdaylari, diskDosyalari, bilinmeyenSayisi, atlananSayisi } = sohbetCozumle(
      db,
      { sohbetNo, ad: degerler.ad, dosyalar },
    );

    const ciktiKlasoru = path.resolve(degerler.cikti);
    const kucukKlasoru = path.join(ciktiKlasoru, 'kucuk');
    await mkdir(kucukKlasoru, { recursive: true });

    const kucukSonuc = await kucukResimleriUret(kucukAdaylari, kucukKlasoru);

    await writeFile(
      path.join(ciktiKlasoru, 'paket.json'),
      `${JSON.stringify(paket, null, 2)}\n`,
      'utf8',
    );
    await writeFile(
      path.join(ciktiKlasoru, 'dosyalar.json'),
      `${JSON.stringify(diskDosyalari, null, 2)}\n`,
      'utf8',
    );

    raporYazdir({ paket, bilinmeyenSayisi, atlananSayisi, kucukSonuc });
  } finally {
    db.close();
  }
}

function dogrudanCalistiMi() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (dogrudanCalistiMi()) {
  ana().catch((hata) => {
    console.error(`Hata: ${hata.message}`);
    process.exitCode = 1;
  });
}
