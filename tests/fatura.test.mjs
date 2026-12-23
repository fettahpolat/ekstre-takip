import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import * as F from '../js/fatura.js';

// Uydurma UBL-TR faturası (gerçek firma/kişi değil)
const ubl = ({ no, ettn, tarih = '2026-11-14', satici, alici, matrah, kdv, toplam, odenecek = toplam, tip = 'SATIS', para = 'TRY', pdf = null, kisi = false }) => `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2">
<ext:UBLExtensions><ext:UBLExtension><ext:ExtensionContent><ds:Signature xmlns:ds="x"><cbc:ID>IMZA-KIMLIGI</cbc:ID></ds:Signature></ext:ExtensionContent></ext:UBLExtension></ext:UBLExtensions>
<cbc:UBLVersionID>2.1</cbc:UBLVersionID><cbc:CustomizationID>TR1.2</cbc:CustomizationID><cbc:ProfileID>TICARIFATURA</cbc:ProfileID>
<cbc:ID>${no}</cbc:ID><cbc:CopyIndicator>false</cbc:CopyIndicator><cbc:UUID>${ettn}</cbc:UUID><cbc:IssueDate>${tarih}</cbc:IssueDate>
<cbc:InvoiceTypeCode>${tip}</cbc:InvoiceTypeCode><cbc:DocumentCurrencyCode>${para}</cbc:DocumentCurrencyCode>
${pdf ? `<cac:AdditionalDocumentReference><cbc:ID>1</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="application/pdf" filename="${no}.pdf" encodingCode="Base64">${Buffer.from(pdf).toString('base64')}</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>` : ''}
<cac:AdditionalDocumentReference><cbc:ID>2</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="application/xml" filename="g.xslt">PHhzbC8+</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>
<cac:AccountingSupplierParty><cac:Party><cac:PartyIdentification><cbc:ID schemeID="MERSISNO">0000</cbc:ID></cac:PartyIdentification><cac:PartyIdentification><cbc:ID schemeID="${satici.vkn.length === 11 ? 'TCKN' : 'VKN'}">${satici.vkn}</cbc:ID></cac:PartyIdentification>
${kisi ? `<cac:Person><cbc:FirstName>Ali</cbc:FirstName><cbc:FamilyName>Örnekoğlu</cbc:FamilyName></cac:Person>` : `<cac:PartyName><cbc:Name>${satici.ad}</cbc:Name></cac:PartyName>`}</cac:Party></cac:AccountingSupplierParty>
<cac:AccountingCustomerParty><cac:Party><cac:PartyIdentification><cbc:ID schemeID="VKN">${alici.vkn}</cbc:ID></cac:PartyIdentification><cac:PartyName><cbc:Name>${alici.ad}</cbc:Name></cac:PartyName></cac:Party></cac:AccountingCustomerParty>
<cac:TaxTotal><cbc:TaxAmount currencyID="TRY">${kdv}</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxAmount currencyID="TRY">${kdv}</cbc:TaxAmount></cac:TaxSubtotal></cac:TaxTotal>
<cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="TRY">${matrah}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="TRY">${matrah}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="TRY">${toplam}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="TRY">${odenecek}</cbc:PayableAmount></cac:LegalMonetaryTotal>
<cac:InvoiceLine><cbc:ID>1</cbc:ID><cac:TaxTotal><cbc:TaxAmount currencyID="TRY">1.00</cbc:TaxAmount></cac:TaxTotal></cac:InvoiceLine>
</Invoice>`;

const BIZ = { vkn: '1111111111', ad: 'ÖRNEK İNŞAAT LTD. ŞTİ.' };
const BETON = { vkn: '2222222222', ad: 'DENEME BETON A.Ş.' };
const ELEKTRIK = { vkn: '3333333333', ad: 'ÖRNEK ELEKTRİK &amp; ENERJİ A.Ş.' };

// En küçük ZIP yazıcı (test için): deflate ile
function zip(dosyalar) {
  const parca = [], dizin = []; let o = 0;
  for (const [ad, icerik] of dosyalar) {
    const ham = Buffer.isBuffer(icerik) ? icerik : Buffer.from(icerik), sik = deflateRawSync(ham), adB = Buffer.from(ad, 'utf8');
    const y = Buffer.alloc(30); y.writeUInt32LE(0x04034b50, 0); y.writeUInt16LE(20, 4); y.writeUInt16LE(0x800, 6); y.writeUInt16LE(8, 8); y.writeUInt32LE(0, 14); y.writeUInt32LE(sik.length, 18); y.writeUInt32LE(ham.length, 22); y.writeUInt16LE(adB.length, 26);
    const d = Buffer.alloc(46); d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 4); d.writeUInt16LE(20, 6); d.writeUInt16LE(0x800, 8); d.writeUInt16LE(8, 10); d.writeUInt32LE(sik.length, 20); d.writeUInt32LE(ham.length, 24); d.writeUInt16LE(adB.length, 28); d.writeUInt32LE(o, 42);
    parca.push(y, adB, sik); dizin.push(d, adB); o += 30 + adB.length + sik.length;
  }
  const dz = Buffer.concat(dizin), son = Buffer.alloc(22); son.writeUInt32LE(0x06054b50, 0); son.writeUInt16LE(dosyalar.length, 8); son.writeUInt16LE(dosyalar.length, 10); son.writeUInt32LE(dz.length, 12); son.writeUInt32LE(o, 16);
  const b = Buffer.concat([...parca, dz, son]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}
const PDF = '%PDF-1.7 sahte fatura';

test('ublOku: imza ve satır kimlikleri karışmaz, tutarlar ve taraflar okunur', () => {
  const u = F.ublOku(ubl({ no: 'DBE2026000000123', ettn: 'AAAAAAAA-1111-2222-3333-444444444444', satici: BETON, alici: BIZ, matrah: '10000.00', kdv: '2000.00', toplam: '12000.00', odenecek: '11600.00', tip: 'TEVKIFAT' }));
  assert.equal(u.fatura_no, 'DBE2026000000123');
  assert.equal(u.ettn, 'aaaaaaaa-1111-2222-3333-444444444444');
  assert.deepEqual([u.tarih, u.tip, u.profil, u.para_birimi], ['2026-11-14', 'TEVKIFAT', 'TICARIFATURA', 'TRY']);
  assert.deepEqual(u.satici, { vkn: '2222222222', unvan: 'DENEME BETON A.Ş.' });
  assert.deepEqual(u.alici, { vkn: '1111111111', unvan: 'ÖRNEK İNŞAAT LTD. ŞTİ.' });
  assert.deepEqual([u.matrah, u.kdv, u.toplam, u.odenecek], [10000, 2000, 12000, 11600]);
  assert.equal(u.gomulu_pdf, null, 'xslt PDF sayılmaz');
});

test('ublOku: şahıs satıcı (TCKN, ad soyad), XML varlıkları, gömülü PDF', () => {
  const u = F.ublOku(ubl({ no: 'ABC2026000000001', ettn: 'bbbbbbbb-1111-2222-3333-444444444444', satici: { vkn: '12345678901' }, alici: BIZ, matrah: '100.10', kdv: '20.02', toplam: '120.12', kisi: true, pdf: PDF }));
  assert.deepEqual(u.satici, { vkn: '12345678901', unvan: 'Ali Örnekoğlu' });
  assert.equal(new TextDecoder().decode(u.gomulu_pdf), PDF);
  const v = F.ublOku(ubl({ no: 'X', ettn: 'c', satici: ELEKTRIK, alici: BIZ, matrah: '1', kdv: '0', toplam: '1' }));
  assert.equal(v.satici.unvan, 'ÖRNEK ELEKTRİK & ENERJİ A.Ş.');
  assert.equal(F.ublOku('<ApplicationResponse/>'), null, 'fatura olmayan XML');
});

test('arsivAc + paketCoz: iç içe ZIP, PDF eşleştirme, okunamayan dosya, tehlikeli yol', async () => {
  const ic = zip([['GIE2026000000002.xml', ubl({ no: 'GIE2026000000002', ettn: 'dddddddd-1111-2222-3333-444444444444', satici: BIZ, alici: BETON, matrah: '500', kdv: '100', toplam: '600' })], ['GIE2026000000002.pdf', PDF]]);
  const dis = zip([
    ['Kasim/DBE2026000000123.xml', ubl({ no: 'DBE2026000000123', ettn: 'aaaaaaaa-1111-2222-3333-444444444444', satici: BETON, alici: BIZ, matrah: '10000.00', kdv: '2000.00', toplam: '12000.00' })],
    ['Kasim/2222222222_DENEME BETON_DBE2026000000123.pdf', PDF],
    ['Kasim/ELK2026000000777.xml', ubl({ no: 'ELK2026000000777', ettn: 'eeeeeeee-1111-2222-3333-444444444444', satici: ELEKTRIK, alici: BIZ, matrah: '1000', kdv: '200', toplam: '1200', pdf: PDF })],
    ['giden.zip', Buffer.from(ic)],
    ['bozuk.xml', '<Invoice><nope'],
    ['../../kotu.xml', 'x'],
    ['baska.pdf', PDF],
  ]);
  const dosyalar = await F.arsivAc(dis);
  assert.ok(dosyalar.some(d => d.ad === 'giden.zip/GIE2026000000002.xml'), 'iç zip açıldı');
  assert.ok(!dosyalar.some(d => d.ad.includes('..')), 'tehlikeli yol alınmadı');
  const p = F.paketCoz(dosyalar);
  assert.deepEqual(p.faturalar.map(f => f.fatura_no).sort(), ['DBE2026000000123', 'ELK2026000000777', 'GIE2026000000002']);
  const beton = p.faturalar.find(f => f.fatura_no === 'DBE2026000000123');
  assert.equal(beton.pdf.ad, '2222222222_DENEME BETON_DBE2026000000123.pdf');
  assert.equal(p.faturalar.find(f => f.fatura_no === 'ELK2026000000777').pdf.ad, 'ELK2026000000777.pdf', 'gömülü PDF kullanıldı');
  assert.equal(p.faturalar.find(f => f.fatura_no === 'GIE2026000000002').pdf.ad, 'GIE2026000000002.pdf');
  assert.deepEqual(p.okunamayan, ['bozuk.xml']);
  assert.deepEqual(p.yetim_pdf, ['baska.pdf']);
  await assert.rejects(F.arsivAc(new TextEncoder().encode('düz metin').buffer), /ZIP veya RAR/);
  await assert.rejects(F.arsivAc(new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0, 0]).buffer), /RAR açıcı/);
  assert.equal(F.arsivTuru(new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 1, 0])), 'rar');
});

test('bizimVkn ve eslestir: yön, mevcut bildirim, cari ve şantiye önerisi, uyarılar', async () => {
  const p = F.paketCoz(await F.arsivAc(zip([
    ['a.xml', ubl({ no: 'DBE2026000000123', ettn: 'aaaaaaaa-1111-2222-3333-444444444444', satici: BETON, alici: BIZ, matrah: '10000', kdv: '2000', toplam: '12000', odenecek: '11600' })],
    ['b.xml', ubl({ no: 'GIE2026000000002', ettn: 'dddddddd-1111-2222-3333-444444444444', satici: BIZ, alici: BETON, matrah: '500', kdv: '100', toplam: '600' })],
    ['c.xml', ubl({ no: 'ELK2026000000777', ettn: 'eeeeeeee-1111-2222-3333-444444444444', satici: ELEKTRIK, alici: BIZ, matrah: '1000', kdv: '200', toplam: '1200', para: 'USD' })],
  ])));
  assert.equal(F.bizimVkn(p), '1111111111');
  assert.equal(F.bizimVkn({ faturalar: p.faturalar.slice(0, 1) }), null, 'tek faturada karar verilemez');
  assert.equal(F.bizimVkn({ faturalar: [] }, '9'), '9');
  const faturalar = [
    { id: 'F1', yon: 'gelen', fatura_no: 'DBE2026000000123', ettn: 'AAAAAAAA-1111-2222-3333-444444444444', durum: 'bildirim', karsi_vkn: '2222222222' },
    { id: 'F0', yon: 'gelen', fatura_no: 'DBE2026000000100', durum: 'islendi', karsi_vkn: '2222222222', santiye_id: 'S2', cari_id: 'C1', tarih: '2026-10-01' },
  ];
  const cariler = [{ id: 'C1', ad: 'Deneme Beton', vkn: '2222222222' }];
  const r = F.eslestir({ paket: p, vkn: '1111111111', faturalar, cariler });
  const [a, b, c] = ['DBE2026000000123', 'GIE2026000000002', 'ELK2026000000777'].map(n => r.find(x => x.fatura.fatura_no === n));
  assert.deepEqual([a.yon, a.kayit.id, a.cari_oneri.id, a.santiye_oneri, a.hazir], ['gelen', 'F1', 'C1', 'S2', true]);
  assert.deepEqual([b.yon, b.kayit, b.karsi.vkn, b.cari_oneri.id], ['giden', null, '2222222222', 'C1']);
  assert.equal(c.hazir, false); assert.match(c.uyarilar.join(), /USD/); assert.deepEqual(c.cari_oneri, { id: null, ad: 'ÖRNEK ELEKTRİK & ENERJİ A.Ş.' });
  const yabanci = F.eslestir({ paket: p, vkn: '9999999999', faturalar: [], cariler: [] });
  assert.ok(yabanci.every(x => !x.hazir && /vergi numarası yok/.test(x.uyarilar.join())));
  // daha önce işlenmiş fatura tekrar hazır olmaz
  const r2 = F.eslestir({ paket: p, vkn: '1111111111', faturalar: [{ ...faturalar[0], durum: 'islendi' }], cariler });
  assert.equal(r2.find(x => x.fatura.fatura_no === 'DBE2026000000123').hazir, false);

  // cariye yazılacak satır: gelen → borc (ödenecek tutar), giden → satis
  assert.deepEqual(F.cariHareketi(a, { santiye_id: 'S1', cari_id: 'C1', fatura_id: 'F1' }),
    { santiye_id: 'S1', cari_id: 'C1', fatura_id: 'F1', tarih: '2026-11-14', tur: 'borc', tutar: 11600, aciklama: 'Fatura DBE2026000000123', ek: {} });
  assert.equal(F.cariHareketi(b, { santiye_id: 'S1', cari_id: 'C1' }).tur, 'satis');
  assert.deepEqual(F.faturaAlanlari(a), { yon: 'gelen', fatura_no: 'DBE2026000000123', ettn: 'aaaaaaaa-1111-2222-3333-444444444444', tarih: '2026-11-14', karsi_vkn: '2222222222', karsi_unvan: 'DENEME BETON A.Ş.', tip: 'SATIS', para_birimi: 'TRY', matrah: 10000, kdv: 2000, toplam: 12000, odenecek: 11600, tevkifat: 0, diger_vergi: 0, kdv_dagilim: null, satirlar: [] });
  assert.ok(!('satirlar' in F.faturaAlanlari(a, { derin: false })), '020 yapılmadıysa yeni sütunlar yazılmaz');
});

test('bekleyenAylar: yalnız geçmiş aylardaki dosyası gelmemiş bildirimler', () => {
  const f = [
    { durum: 'bildirim', yon: 'gelen', bildirim_tarihi: '2026-11-03' }, { durum: 'bildirim', yon: 'giden', bildirim_tarihi: '2026-11-20' },
    { durum: 'islendi', yon: 'gelen', bildirim_tarihi: '2026-11-04' }, { durum: 'bildirim', yon: 'gelen', bildirim_tarihi: '2026-12-01' },
    { durum: 'bildirim', yon: 'gelen', bildirim_tarihi: '2026-09-09' },
  ];
  assert.deepEqual(F.bekleyenAylar(f, '2026-12-02'), [{ ay: '2026-11', adet: 2, gelen: 1, giden: 1 }, { ay: '2026-09', adet: 1, gelen: 1, giden: 0 }]);
});
