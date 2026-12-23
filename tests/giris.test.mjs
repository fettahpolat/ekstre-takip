// Elle yazılan sayı, ay ve saatlerin okunması (js/excel.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { sayiOku, ayOku, saatOku } from '../js/excel.js';

test('Sayı: Türkçe ve İngilizce biçim', () => {
  for (const [y, n] of [['1.250,50', 1250.5], ['1250,5', 1250.5], ['1.250', 1250], ['12.5', 12.5], ['1,250.50', 1250.5], ['-1,234,567.89', -1234567.89], ['1.234.567,89 TL', 1234567.89], ['0,05', 0.05], ['', null], [7, 7]]) assert.equal(sayiOku(y), n, String(y));
  for (const y of ['abc', '1,2,3', '12,50,5']) assert.throws(() => sayiOku(y), /okunamadı/);
});

test('Ay ve saat: insanın yazdığı biçimler', () => {
  for (const y of ['2026-11', '11/2026', '11.2026', 'Kasım 2026', 'KASIM 2026', ' kasım  2026 ']) assert.equal(ayOku(y), '2026-11', y);
  assert.equal(ayOku('Ocak 2027'), '2027-01'); assert.equal(ayOku('ŞUBAT 2027'), '2027-02'); assert.equal(ayOku(''), null);
  for (const y of ['13.2026', '2026', 'Kasim 2026x', '00/2026']) assert.throws(() => ayOku(y), /Ay okunamadı/);
  for (const y of ['8:30', '08.30', '0830', '830']) assert.equal(saatOku(y), '08:30', y);
  assert.equal(saatOku(''), null); for (const y of ['25:00', '8:75', 'x']) assert.throws(() => saatOku(y), /Saat okunamadı/);
});
