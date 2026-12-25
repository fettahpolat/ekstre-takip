// js/denetim.js, js/asistan.js veya tools/asistan-govde.ts değişirse: node tools/asistan-uret.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const kok = new URL('..', import.meta.url);
const oku = p => readFileSync(new URL(p, kok), 'utf8').replace(/^import .*$/gm, '');
mkdirSync(new URL('supabase/functions/asistan', kok), { recursive: true });
writeFileSync(new URL('supabase/functions/asistan/index.ts', kok),
  "// @ts-nocheck\n// OTOMATİK ÜRETİLDİ (node tools/asistan-uret.mjs). Supabase Edge Function adı: asistan. \"Verify JWT\" KAPALI olmalı (yetkiyi fonksiyon kendisi denetler).\n" +
  "import { createClient } from 'npm:@supabase/supabase-js@2';\n\n" +
  "/* ===== İrsaliye (js/irsaliye.js) ===== */\n" + oku('js/irsaliye.js') +
  "\n/* ===== Resmi ve gerçek hesap (js/resmi.js) ===== */\n" + oku('js/resmi.js') +
  "\n/* ===== Denetim (js/denetim.js) ===== */\n" + oku('js/denetim.js') +
  "\n/* ===== Asistan çekirdeği (js/asistan.js) ===== */\n" + oku('js/asistan.js') + oku('tools/asistan-govde.ts'));
