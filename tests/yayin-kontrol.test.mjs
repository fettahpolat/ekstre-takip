import test from 'node:test';
import assert from 'node:assert/strict';
import { hassasBul, gocSorunlari, mevzuatYasi } from '../tools/yayin-kontrol.mjs';

// Sayılar bu dosyada açık yazılmaz: rastgele gövdeye doğru kontrol hanesi eklenerek üretilir.
const dene = (uzunluk, govde) => Array.from({ length: 10 ** uzunluk }, (_, i) => govde(String(i).padStart(uzunluk, '0')));
const turler = s => hassasBul(s).map(b => b.tur);

test('hassas veri: geçerli numara bulunur, benzeri sayı bulunmaz', () => {
  assert.equal(dene(2, k => `TR${k} 0000 1111 2222 3333 4444 55`).filter(s => turler(s).includes('IBAN')).length, 1);
  assert.equal(dene(1, k => `5555 4444 3333 222${k}`).filter(s => turler(s).includes('kart')).length, 1);
  assert.equal(dene(2, k => `123456789${k}`).filter(s => turler(s).includes('TC kimlik')).length, 1);
  assert.equal(dene(1, k => `123456789${k}`).filter(s => turler(s).includes('vergi no')).length, 1);
  assert.deepEqual(turler('ara: 0' + '532 000 00 00'), ['telefon']); assert.deepEqual(turler('ara: +90' + '5320000000'), ['telefon']);
  assert.deepEqual(turler('x\n' + 'sk-ant-' + 'a'.repeat(20) + ' uydurma'), ['anahtar']);
  assert.deepEqual(turler('0' + '532 000 00 00 uydurma'), []);
  assert.deepEqual(hassasBul('56.000,00 TL 2026-12-24 28075.50\n3f2a5321234567ab 1798142259284 a0000000-0000-0000-0000-000000000001'), []);
  assert.deepEqual(hassasBul('bir\niki 0' + '5320000000'), [{ satir: 2, tur: 'telefon' }]);
});
test('göç denetimi ve mevzuat yaşı', () => {
  const y = (ad, sql = 'alter table x add column if not exists y int;') => ({ ad, sql });
  assert.deepEqual(gocSorunlari(['001_a.sql', '002_b.sql'], ['rls_002_test.sql'], [y('002_b.sql')]), { hata: [], dikkat: [] });
  assert.equal(gocSorunlari(['001_a.sql', '003_b.sql'], [], [y('003_b.sql')]).hata.length, 2);
  assert.equal(gocSorunlari(['001_a.sql', '001_b.sql'], ['rls_001_test.sql'], [y('001_b.sql')]).hata.length, 1);
  assert.equal(gocSorunlari(['001_a.sql'], ['rls_001_test.sql'], [y('001_a.sql', '-- delete from yok\ndrop table x;')]).dikkat.length, 1);
  assert.equal(gocSorunlari(['001_a.sql'], ['rls_001_test.sql'], [y('001_a.sql', '-- delete from yok')]).dikkat.length, 0);
  assert.match(mevzuatYasi(2026, '2027-01-02'), /2026 yılına ait/); assert.match(mevzuatYasi(2026, '2026-12-25'), /2027/); assert.equal(mevzuatYasi(2027, '2027-03-01'), null);
});
