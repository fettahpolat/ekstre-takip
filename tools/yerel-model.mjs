#!/usr/bin/env node
/* Antigravity ve yerel model (Ollama) ile görev çalıştırma. Claude orkestratördür: işi parçalara böler, her parçayı bu araçla yerel modele
   yazdırır, çıktıyı okur, testten geçirir ve birleştirir. Yerel modelin çıktısı doğrudan depoya yazılmaz; önerisi bir dosyaya düşer.

   Kullanım (Ollama açıkken, kullanıcının bilgisayarında):
     node tools/yerel-model.mjs --gorev gorev.md [--dosya js/a.js --dosya tests/a.test.mjs] [--model qwen3-coder:30b] [--cikti cevap.md]
       Önce Antigravity (agy) denenir; kotası biterse veya cevap vermezse kendiliğinden Ollama ile sürer.
     node tools/yerel-model.mjs --yerel --gorev gorev.md ...   # Antigravity'yi atlar, yalnız Ollama
     node tools/yerel-model.mjs --liste            # kurulu modelleri gösterir
   Ortam: OLLAMA_HOST (varsayılan http://127.0.0.1:11434), YEREL_MODEL (verilmezse kurulu modellerden seçilir); AGY_YOLU (agy bulunamazsa tam yolu), AGY_MODEL, AGY_SURE (saniye, varsayılan 300).
   Antigravity yalnız kendi resmî komutuyla (agy -p) çağrılır; oturum bilgisi okunmaz, izin sorularını atlayan seçenek verilmez. */
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.on('uncaughtException', e => { console.error('[yerel-model] ' + e.message); process.exit(1); });

const arg = process.argv.slice(2), al = ad => { const l = []; arg.forEach((a, i) => { if (a === ad && arg[i + 1]) l.push(arg[i + 1]); }); return l; };
const HOST = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/+$/, '').replace(/^(?!https?:)/, 'http://');
const TERCIH = ['qwen3-coder:30b', 'qwen3.8:27b-mlx', 'qwen3.5:4b'];   // model verilmezse kurulu olan ilki; hiçbiri yoksa gömme (embedding) dışındaki ilk model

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

async function modelSec() {
  const verilen = al('--model')[0] || process.env.YEREL_MODEL;
  if (verilen) return verilen;
  const kurulu = ((await istek('/api/tags')).models || []).map(m => m.name), sec = TERCIH.find(m => kurulu.includes(m)) || kurulu.find(m => !/embed/i.test(m));
  if (!sec) throw new Error('Ollama\'da kullanılabilir model yok. Kurmak için: ollama pull ' + TERCIH[0]);
  return sec;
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

const bas = Date.now(), cikti = al('--cikti')[0];
const yaz = (metin, not) => { if (cikti) writeFileSync(cikti, metin); else process.stdout.write(metin + '\n'); console.error(`[yerel-model] ${not}${cikti ? ' → ' + cikti : ''}`); };
const gecen = () => ((Date.now() - bas) / 1000).toFixed(0);

// Antigravity: boş bir klasörde çalışır, depoyu görmez; yalnız görevde verilen dosyaları metin olarak alır
const KOTA = /quota|rate.?limit|resource.?exhausted|too many requests|\b429\b/i, BEKLEME = join(tmpdir(), 'agy-kota-bitti'), BEKLEME_MS = 30 * 60e3;
const GIRIS = /waiting for authentication|paste the authorization code/i;
// agy hata çıktısına kendi günlüğünü de yazar ("I1229 12:23:04 ... quotaProject="); kota yalnız günlük dışındaki satırlarda aranır
const gunluksuz = m => m.split('\n').filter(s => !/^(ERROR: logging before \S+ )?[IWEF]\d{4} \d\d:/.test(s)).join('\n').trim();
function agyCalistir(soru) {
  const sure = (Number(process.env.AGY_SURE) || 300) * 1000, klasor = mkdtempSync(join(tmpdir(), 'agy-'));
  return new Promise(bitir => {
    const c = spawn(process.env.AGY_YOLU || 'agy', ['-p', soru, ...(process.env.AGY_MODEL ? ['--model', process.env.AGY_MODEL] : [])], { cwd: klasor, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', windowsHide: true });
    let metin = '', hata = '', son = false;
    const kapat = (neden) => { if (son) return; son = true; clearTimeout(z); try { rmSync(klasor, { recursive: true, force: true }); } catch { /* geçici klasör */ } bitir({ metin: metin.trim(), hata: gunluksuz(hata), neden }); };
    const oldur = (neden) => { // agy bazen cevap vermeden takılıyor: alt süreçleriyle kapatılır
      if (son) return;
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(c.pid), '/t', '/f']); else try { process.kill(-c.pid, 'SIGKILL'); } catch { /* bitmiş */ }
      kapat(neden);
    };
    const z = setTimeout(() => oldur(`${sure / 1000} saniyede bitmedi`), sure);
    c.stdout.setEncoding('utf8').on('data', d => { metin += d; }); c.stderr.setEncoding('utf8').on('data', d => {
      hata += d;
      if (GIRIS.test(hata)) { hata = ''; oldur('giriş yapılmamış; terminalde bir kez agy açıp girin'); }   // giriş adresi ekrana yazılmaz
    });
    c.on('error', e => kapat(e.code === 'ENOENT' ? 'agy kurulu değil veya bulunamadı' : e.message));
    c.on('close', kod => kapat(kod ? `hata kodu ${kod}` : ''));
  });
}
if (!arg.includes('--yerel')) {
  const soru = KURALLAR + '\n- Dosya yazma, komut çalıştırma; cevabı yalnız metin olarak ver.\n\n' + kullanici, sinir = process.platform === 'win32' ? 28000 : 120000;
  let neden;
  if (existsSync(BEKLEME) && Date.now() - statSync(BEKLEME).mtimeMs < BEKLEME_MS) neden = 'kotası az önce bitmişti';
  else if (Buffer.byteLength(soru) > sinir) neden = 'görev çok uzun, daha küçük parçaya bölün';
  else {
    const r = await agyCalistir(soru);
    const kota = KOTA.test(r.hata) || (r.neden || r.metin.length < 400) && KOTA.test(r.metin);
    if (kota) { writeFileSync(BEKLEME, ''); neden = 'kotası bitti'; }
    else neden = r.neden || (r.metin ? '' : 'boş cevap verdi');
    if (!neden) { yaz(r.metin, `Antigravity: ${gecen()} sn`); process.exit(0); }
    if (!kota && r.hata) neden += ': ' + r.hata.slice(-300);
  }
  console.error(`[yerel-model] Antigravity kullanılamadı (${neden}); yerel modelle devam ediliyor.`);
}
const model = await modelSec();
// think:false — düşünen modeller (qwen3 vb.) uzun iç düşünce yazmasın; YEREL_DUSUN=1 ile açılır
const j = await istek('/api/chat', { model, stream: false, think: process.env.YEREL_DUSUN === '1', options: { temperature: 0.2, num_ctx: Number(process.env.YEREL_BAGLAM || 16384) },
  messages: [{ role: 'system', content: KURALLAR }, { role: 'user', content: kullanici }] });
const metin = j.message?.content || '';
if (!metin.trim()) throw new Error(`${model} boş cevap verdi.`);
yaz(metin, `${model}: ${gecen()} sn, ${j.eval_count || '?'} jeton`);
