/* Büyük posta yardımcıları (saf): dosya paketi (tek istekte ikili gönderim), postanın parça listesi, eklerin duracağı yerin adresi.
   Posta ekleri Supabase deposuna konmaz: belge kaydının yolu ekin posta sunucusunda olduğunu, taslak ekinin yolu sunucudaki satırını söyler. */
export const postaYolu = yol => /^[^/]+\/posta\/\d{4}\/\d{2}\/[^/]+$/.test(String(yol || ''));
export const taslakEkYolu = yol => { const m = /^imap:(\d+):(\d+)$/.exec(String(yol || '')); return m ? { uidvalidity: Number(m[1]), uid: Number(m[2]) } : null; };

const AZAMI_BASLIK = 2 * 1024 * 1024;
const BOZUK_HATA = 'Gönderilen dosya paketi bozuk.';
const kodlayici = new TextEncoder();
const cozucu = new TextDecoder('utf-8', { fatal: true });

// Bilgi ve dosyaları kopyalamadan tek istek için parça dizisine dönüştürür.
export function paketle(bilgi, dosyalar = []) {
  const boylar = dosyalar.map((d) => d.size ?? d.byteLength);   // Blob ya da Uint8Array
  const baslik = kodlayici.encode(JSON.stringify({ bilgi, boylar }));
  const uzunluk = new Uint8Array(4);
  new DataView(uzunluk.buffer).setUint32(0, baslik.byteLength, false);

  const parcalar = [uzunluk, baslik];
  for (const dosya of dosyalar) {
    parcalar.push(dosya);
  }
  return parcalar;
}

// Paketlenmiş ikili veriyi kopyalamadan (subarray) bilgi ve dosyalara ayırır.
export function paketAc(bayt) {
  if (!(bayt instanceof Uint8Array) || bayt.byteLength < 4) {
    throw new Error(BOZUK_HATA);
  }

  const gorunum = new DataView(bayt.buffer, bayt.byteOffset, bayt.byteLength);
  const baslikBoy = gorunum.getUint32(0, false);

  if (baslikBoy === 0 || baslikBoy > AZAMI_BASLIK || baslikBoy > bayt.byteLength - 4) {
    throw new Error(BOZUK_HATA);
  }

  let baslik;
  try {
    baslik = JSON.parse(cozucu.decode(bayt.subarray(4, 4 + baslikBoy)));
  } catch {
    throw new Error(BOZUK_HATA);
  }

  if (!baslik || typeof baslik !== 'object' || Array.isArray(baslik) || !Array.isArray(baslik.boylar)) {
    throw new Error(BOZUK_HATA);
  }

  const dosyalar = [];
  let konum = 4 + baslikBoy;

  for (const boy of baslik.boylar) {
    if (!Number.isSafeInteger(boy) || boy < 0 || boy > bayt.byteLength - konum) {
      throw new Error(BOZUK_HATA);
    }
    dosyalar.push(bayt.subarray(konum, konum + boy));
    konum += boy;
  }

  if (konum !== bayt.byteLength) {
    throw new Error(BOZUK_HATA);
  }

  return { bilgi: baslik.bilgi, dosyalar };
}

// Base64 kodlu parçanın satır sonları dahil çözülmüş yaklaşık bayt boyutunu hesaplar.
function boyutHesapla(dugum) {
  const ham = Number(dugum.size);
  if (!Number.isFinite(ham) || ham <= 0) return 0;
  const kodlama = typeof dugum.encoding === 'string' ? dugum.encoding.toLowerCase() : '';
  return kodlama === 'base64' ? Math.floor((ham * 57) / 78) : ham;
}

// Content-ID değerinden çevreleyen <> karakterlerini temizler.
function cidTemizle(id) {
  if (typeof id !== 'string') return null;
  const temiz = id.trim().replace(/^<|>$/g, '').trim();
  return temiz || null;
}

// ImapFlow bodyStructure ağacından metin, html ve ek listesini çıkarır.
export function parcaListesi(yapi) {
  const sonuc = { metin: null, html: null, ekler: [] };
  if (!yapi || typeof yapi !== 'object') return sonuc;

  function gez(dugum, iliskili) {
    if (!dugum || typeof dugum !== 'object') return;

    const tur = typeof dugum.type === 'string' ? dugum.type.toLowerCase() : '';

    // Alt düğümleri olan multipart kapsayıcıları kendi başına parça sayılmaz.
    if (tur.startsWith('multipart/') && Array.isArray(dugum.childNodes)) {
      const altIliskili = iliskili || tur === 'multipart/related';
      for (const cocuk of dugum.childNodes) {
        gez(cocuk, altIliskili);
      }
      return;
    }

    const part = dugum.part != null && dugum.part !== '' ? String(dugum.part) : '1';
    const yerlesim = typeof dugum.disposition === 'string' ? dugum.disposition.toLowerCase() : '';
    const dosyaAdi = dugum.dispositionParameters?.filename || dugum.parameters?.name || '';

    // Ek olmayan text/plain ve text/html yapraklarından yalnızca ilkleri alınır.
    if ((tur === 'text/plain' || tur === 'text/html') && yerlesim !== 'attachment' && !dosyaAdi) {
      if (tur === 'text/plain') {
        if (sonuc.metin === null) sonuc.metin = part;
      } else if (sonuc.html === null) {
        sonuc.html = part;
      }
      return;
    }

    // message/rfc822 düğümünün içine girilmez, tek ek olarak eklenir.
    const varsayilanAd = tur === 'message/rfc822' ? 'ileti.eml' : 'ek';
    const cid = cidTemizle(dugum.id);
    const satir_ici =
      tur.startsWith('image/') && cid !== null && (yerlesim === 'inline' || iliskili);

    sonuc.ekler.push({
      part,
      ad: dosyaAdi || varsayilanAd,
      tur,
      boyut: boyutHesapla(dugum),
      cid,
      satir_ici,
    });
  }

  gez(yapi, false);
  return sonuc;
}
