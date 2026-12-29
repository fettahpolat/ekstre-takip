// js/posta-analiz.js, js/posta-kutu.js, js/posta-parca.js, js/posta-tarayici.js veya tools/posta-govde.ts değişirse: node tools/posta-uret.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const kok = new URL('..', import.meta.url);
const oku = p => readFileSync(new URL(p, kok), 'utf8').replace(/^import .*$/gm, '');
mkdirSync(new URL('supabase/functions/posta', kok), { recursive: true });
writeFileSync(new URL('supabase/functions/posta/index.ts', kok),
  "// @ts-nocheck\n// OTOMATİK ÜRETİLDİ (node tools/posta-uret.mjs). Supabase Edge Function adı: posta. \"Verify JWT\" KAPALI olmalı (yetkiyi fonksiyon kendisi denetler).\n" +
  "import { createClient } from 'npm:@supabase/supabase-js@2';\nimport { ImapFlow } from 'npm:imapflow@2';\nimport PostalMime from 'npm:postal-mime@4';\nimport nodemailer from 'npm:nodemailer@6';\nimport MailComposer from 'npm:nodemailer@6/lib/mail-composer/index.js';\n\n" +
  "/* ===== Güvenlik analizi (js/posta-analiz.js) ===== */\n" + oku('js/posta-analiz.js') +
  "\n/* ===== Posta kutusu çekirdeği (js/posta-kutu.js) ===== */\n" + oku('js/posta-kutu.js') +
  "\n/* ===== Büyük posta yardımcıları (js/posta-parca.js) ===== */\n" + oku('js/posta-parca.js') +
  "\n/* ===== Tarayıcı çekirdeği (js/posta-tarayici.js) ===== */\n" + oku('js/posta-tarayici.js') + oku('tools/posta-govde.ts'));
