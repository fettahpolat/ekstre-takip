// js/engine.js değişirse: node tools/fonksiyon-uret.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const kok = new URL('..', import.meta.url);
const oku = p => readFileSync(new URL(p, kok), 'utf8');
writeFileSync(new URL('supabase/functions/bildirim/index.ts', kok),
  "// @ts-nocheck\n// OTOMATİK ÜRETİLDİ. Supabase Edge Function adı: bildirim\nimport { createClient } from 'npm:@supabase/supabase-js@2';\n\n/* ===== Hesap motoru (js/engine.js) ===== */\n" + oku('js/engine.js') + oku('tools/fonksiyon-govde.ts'));
