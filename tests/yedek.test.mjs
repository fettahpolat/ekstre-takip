// Yedekten geri yükleme (023, 029): sitedeki tablo listesi ile veritabanı fonksiyonunun listesi aynı sırada olmalı, bağlı tablo bağlandığından sonra gelmeli
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const tirnakli = s => [...s.matchAll(/'(\w+)'/g)].map(m => m[1]);
const site = tirnakli(readFileSync('js/store.js', 'utf8').match(/export const TABLOLAR = \[(.*?)\];/s)[1]);
const sql = readFileSync('supabase/migrations/029_sirket.sql', 'utf8');
const sunucu = tirnakli(sql.match(/tablolar constant text\[\] := array\[(.*?)\];/s)[1]);

test('Yedek: sitedeki ve veritabanındaki tablo listesi aynı', () => {
  assert.deepEqual(sunucu, site);
  assert.equal(new Set(site).size, site.length);
  assert.equal(site.at(-1), 'ay_kapanislari');   // kapanmış ay koruması, kayıtlar yüklendikten sonra devreye girsin
});

test('Yedek: her tablo, bağlı olduğu tablodan sonra yüklenir', () => {
  const sira = new Map(site.map((t, i) => [t, i]));
  let bakilan = 0;
  for (const d of readdirSync('supabase/migrations')) {
    const s = readFileSync('supabase/migrations/' + d, 'utf8');
    for (const [, tablo, govde] of s.matchAll(/create table (?:if not exists )?public\.(\w+)\s*\((.*?)\n\);/gs))
      for (const [, hedef] of govde.matchAll(/references public\.(\w+)/g))
        if (sira.has(tablo) && sira.has(hedef) && tablo !== hedef) { bakilan++; assert.ok(sira.get(hedef) < sira.get(tablo), `${tablo}, ${hedef} tablosundan sonra gelmeli`); }
    for (const [, tablo, govde] of s.matchAll(/alter table public\.(\w+)([^;]*);/g))
      for (const [, hedef] of govde.matchAll(/references public\.(\w+)/g))
        if (sira.has(tablo) && sira.has(hedef) && tablo !== hedef) { bakilan++; assert.ok(sira.get(hedef) < sira.get(tablo), `${tablo}, ${hedef} tablosundan sonra gelmeli`); }
  }
  assert.ok(bakilan > 20, 'bağlantılar okunamadı');
});
