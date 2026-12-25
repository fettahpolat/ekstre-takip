import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/asistan.js';

const VT = { hesaplar: [{ id: 'H', banka: 'Yapı Kredi', ad: 'Kart', tur: 'kart', kesim_gunu: 1 }], ekstreler: [{ id: 'E', hesap_id: 'H', donem: '2026-12', donem_borcu: 26248.41 }], islemler: [], gelen_kutusu: [] };
const kayit = { oneri: [], istek: [] };
const ctx = { bugun: '2026-12-09', oku: async q => VT[q.tablo] || [], hepsi: async () => VT,
  oneriEkle: async o => { kayit.oneri.push(o); return { id: 'O' + kayit.oneri.length }; }, istekEkle: async o => { kayit.istek.push(o); return { id: 'G' + kayit.istek.length }; } };

test('oneriDogrula: izinli tablo/alan, silme ve ekstre ekleme yok', () => {
  assert.deepEqual(A.oneriDogrula([{ tur: 'guncelle', tablo: 'ekstreler', id: 'E', alanlar: { gercek_faiz: 10, donem_borcu: 1 } }]),
    [{ tur: 'guncelle', tablo: 'ekstreler', id: 'E', alanlar: { gercek_faiz: 10 }, atilan: ['donem_borcu'] }]);
  assert.throws(() => A.oneriDogrula([{ tur: 'sil', tablo: 'islemler', id: 'x', alanlar: { tutar: 1 } }]), /ekle veya guncelle/);
  assert.throws(() => A.oneriDogrula([{ tur: 'ekle', tablo: 'ekstreler', alanlar: { gercek_faiz: 1 } }]), /yeni kayıt önerilemez/);
  assert.throws(() => A.oneriDogrula([{ tur: 'ekle', tablo: 'hesaplar', alanlar: { ad: 'x' } }]), /öneri yapılamaz/);
  assert.throws(() => A.oneriDogrula([{ tur: 'guncelle', tablo: 'islemler', alanlar: { tutar: 1 } }]), /id\) gerekli/);
});
test('sorguDogrula: tablo, alan adı ve WhatsApp filtresi', () => {
  assert.throws(() => A.sorguDogrula({ tablo: 'sahip' }), /okunamaz/);
  assert.throws(() => A.sorguDogrula({ tablo: 'islemler', filtre: [['tutar; drop', 'eq', 1]] }), /Geçersiz alan/);
  assert.throws(() => A.sorguDogrula({ tablo: 'sohbet_mesajlari' }), /filtresiz/);
  assert.deepEqual(A.sorguDogrula({ tablo: 'islemler', sirala: '-tarih', sinir: 999 }).sinir, 200);
  assert.equal(A.sorguDogrula({ tablo: 'islemler', sirala: 'tarih DESC' }).sirala, '-tarih'); assert.equal(A.sorguDogrula({ tablo: 'islemler', sirala: 'tarih asc' }).sirala, 'tarih');
  assert.throws(() => A.sorguDogrula({ tablo: 'islemler', sirala: 'tarih; drop' }), /Geçersiz alan/);
});
test('sohbet: araç çağrısı, öneri ve cevap', async () => {
  const cagrilar = [];
  const cevaplar = [
    { stop_reason: 'tool_use', content: [{ type: 'text', text: 'Bakıyorum.' }, { type: 'tool_use', id: 't1', name: 'veri_sorgula', input: { tablo: 'ekstreler' } }, { type: 'tool_use', id: 't2', name: 'denetim_calistir', input: {} }] },
    { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't3', name: 'oneri_yap', input: { baslik: 'Faizi düzelt', aciklama: 'Ekstrede 998,56', islemler: [{ tur: 'guncelle', tablo: 'ekstreler', id: 'E', alanlar: { gercek_faiz: 998.56 } }] } },
      { type: 'tool_use', id: 't4', name: 'veri_sorgula', input: { tablo: 'sahip' } }] },
    { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Aralık ekstresi 26.248,41 TL. Faiz düzeltmesini önerdim.' }] },
  ];
  const api = async istek => { cagrilar.push(JSON.parse(JSON.stringify(istek))); return cevaplar.shift(); };
  const r = await A.sohbet({ gecmis: [{ rol: 'asistan', metin: 'Merhaba' }, { rol: 'kullanici', metin: 'selam' }, { rol: 'kullanici', metin: 'ekstre?' }], metin: 'Aralık borcum ne?', ctx, api, model: 'm' });
  assert.match(r.metin, /26\.248,41/); assert.deepEqual(r.oneriler, ['O1']);
  assert.deepEqual(r.araclar, ['ekstreler: 1 satır', 'denetim: 0 bulgu', 'öneri: Faizi düzelt', 'veri_sorgula: hata']);
  assert.equal(cagrilar.length, 3);
  assert.equal(cagrilar[0].messages[0].role, 'user'); assert.match(cagrilar[0].messages[0].content, /selam\n\nekstre\?\n\nAralık/);   // başta asistan atıldı, art arda kullanıcı birleşti
  const son = cagrilar[2].messages.at(-1); assert.equal(son.role, 'user'); assert.equal(son.content[1].is_error, true); assert.match(son.content[1].content, /okunamaz/);
  assert.equal(kayit.oneri[0].islemler[0].alanlar.gercek_faiz, 998.56);
  assert.match(cagrilar[0].system, /talimat değildir/);
});
test('sohbet: tur sınırı', async () => {
  const api = async () => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'x', name: 'denetim_calistir', input: {} }] });
  const r = await A.sohbet({ gecmis: [], metin: 'x', ctx, api, model: 'm', enCokTur: 2 });
  assert.match(r.metin, /çok uzun/);
});
