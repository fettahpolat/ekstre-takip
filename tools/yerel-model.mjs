#!/usr/bin/env node
/* Yerel model (Ollama) ile görev çalıştırma. Claude orkestratördür: işi parçalara böler, her parçayı bu araçla yerel modele
   yazdırır, çıktıyı okur, testten geçirir ve birleştirir. Yerel modelin çıktısı doğrudan depoya yazılmaz; önerisi bir dosyaya düşer.

   Kullanım (Ollama açıkken, kullanıcının bilgisayarında):
     node tools/yerel-model.mjs --gorev gorev.md [--dosya js/a.js --dosya tests/a.test.mjs] [--model qwen3.5:4b] [--cikti cevap.md]
     node tools/yerel-model.mjs --liste            # kurulu modelleri gösterir
   Ortam: OLLAMA_HOST (varsayılan http://127.0.0.1:11434), YEREL_MODEL (varsayılan model). */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
process.on('uncaughtException', e => { console.error('[yerel-model] ' + e.message); process.exit(1); });

const arg = process.argv.slice(2), al = ad => { const l = []; arg.forEach((a, i) => { if (a === ad && arg[i + 1]) l.push(arg[i + 1]); }); return l; };
const HOST = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/+$/, '').replace(/^(?!https?:)/, 'http://');
const model = al('--model')[0] || process.env.YEREL_MODEL || 'qwen3.5:4b';

// Yerel modele her görevde verilen proje kuralları (CLAUDE.md'nin özü)
const KURALLAR = `Sen Germba İnşaat'ın ön muhasebe sitesi (ekstre-takip) için kod yazan bir yardımcısın. Kurallar:
- Statik site, derleme yok, sade JavaScript (ES modülleri). Arayüz metinleri ve açıklamalar Türkçe.
- Hesaplar saf dosyada ve kuruşla (tam sayı) yapılır; ağ, DOM, saat okuması saf dosyada olmaz.
- Veri hiçbir yerde innerHTML ile basılmaz; js/dom.js içindeki el() kullanılır.
- Depo herkese açık: gerçek kişi adı, telefon, plaka, ada/parsel, IBAN, TC kimlik, kart, vergi/SGK sicil numarası yazılmaz. Testlerde yalnız uydurma veri.
- Yalnız istenen değişikliği yap. Cevabında değişen her dosyayı şu biçimde ver:
  ### DOSYA: <yol>
  \`\`\`js
  <dosyanın yeni tam içeriği veya açıkça işaretlenmiş değişen bölüm>
  \`\`\`
  En sonda kısa bir "NOT:" ile neyi yaptığını ve emin olmadığın yerleri yaz.`;

async function istek(yol, govde) {
  let r;
  try { r = await fetch(HOST + yol, govde ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(govde) } : {}); }
  catch (e) { throw new Error(`Ollama'ya ulaşılamadı (${HOST}). Ollama açık mı? (${e.cause?.code || e.message})`); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Ollama ${r.status}: ${j.error || r.statusText}`);
  return j;
}

if (arg.includes('--liste')) {
  const j = await istek('/api/tags');
  for (const m of j.models || []) console.log(`${m.name}\t${(m.size / 1e9).toFixed(1)} GB`);
  process.exit(0);
}

const gorevYolu = al('--gorev')[0];
if (!gorevYolu || !existsSync(gorevYolu)) { console.error('Görev dosyası gerekli: --gorev gorev.md'); process.exit(2); }
const dosyalar = al('--dosya').map(y => {
  if (!existsSync(y)) throw new Error(`Dosya yok: ${y}`);
  return `### DOSYA: ${y}\n\`\`\`\n${readFileSync(y, 'utf8')}\n\`\`\``;
});
const kullanici = `${readFileSync(gorevYolu, 'utf8')}\n\n${dosyalar.length ? 'İlgili dosyalar:\n\n' + dosyalar.join('\n\n') : ''}`;

const bas = Date.now();
// think:false — düşünen modeller (qwen3 vb.) uzun iç düşünce yazmasın; YEREL_DUSUN=1 ile açılır
const j = await istek('/api/chat', { model, stream: false, think: process.env.YEREL_DUSUN === '1', options: { temperature: 0.2, num_ctx: Number(process.env.YEREL_BAGLAM || 16384) },
  messages: [{ role: 'system', content: KURALLAR }, { role: 'user', content: kullanici }] });
const metin = j.message?.content || '';
const cikti = al('--cikti')[0];
if (cikti) writeFileSync(cikti, metin); else process.stdout.write(metin + '\n');
console.error(`[yerel-model] ${model}: ${((Date.now() - bas) / 1000).toFixed(0)} sn, ${j.eval_count || '?'} jeton${cikti ? ' → ' + cikti : ''}`);
