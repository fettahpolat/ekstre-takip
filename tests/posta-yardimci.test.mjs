// Yerel modelle (Ollama) yazdırılıp Claude denetiminde düzeltilen ilk test. Veriler uydurmadır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adresGecerli, boyutYaz } from '../js/posta-kutu.js';

test('adresGecerli: geçerli, geçersiz ve boşluklu adresler', () => {
  assert.equal(adresGecerli('satis@ornekinsaat.com'), true);
  assert.equal(adresGecerli('test@example.org'), true);
  assert.equal(adresGecerli('user.name+tag@domain.co.uk'), true);
  assert.equal(adresGecerli('satis @ ornekinsaat.com'), false);
  assert.equal(adresGecerli('satis@ornekinsaat com'), false);
  assert.equal(adresGecerli('ornekinsaat.com'), false);
  assert.equal(adresGecerli('@ornekinsaat.com'), false);
  assert.equal(adresGecerli('satis@ornekinsaat'), false);
  assert.equal(adresGecerli('satis@x'), false);
  assert.equal(adresGecerli(''), false);
  assert.equal(adresGecerli(null), false);
  assert.equal(adresGecerli(undefined), false);
  // trim() yapıldığı için baştaki/sondaki boşluk adresi bozmaz
  assert.equal(adresGecerli(' satis@ornekinsaat.com'), true);
  assert.equal(adresGecerli('satis@ornekinsaat.com '), true);
  assert.equal(adresGecerli('  test@example.org  '), true);
});

test('boyutYaz: KB en az 1, MB bir ondalık ve virgülle', () => {
  assert.equal(boyutYaz(0), '1 KB');
  assert.equal(boyutYaz(500), '1 KB');
  assert.equal(boyutYaz(1023), '1 KB');
  assert.equal(boyutYaz(2047), '2 KB');
  assert.equal(boyutYaz(2048), '2 KB');
  assert.equal(boyutYaz(3071), '3 KB');
  assert.equal(boyutYaz(1048576), '1,0 MB');
  assert.equal(boyutYaz(1572864), '1,5 MB');
  assert.equal(boyutYaz(536870912), '512,0 MB');
  assert.equal(boyutYaz(5.5 * 1048576), '5,5 MB');
  assert.equal(boyutYaz(1.23 * 1048576), '1,2 MB');
  assert.equal(boyutYaz(undefined), '1 KB');
});
