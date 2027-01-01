# Muhasebe dosya kuryesi

Dosyalar Google Drive'da durur, Supabase'de yalnız kayıtlar ve dosyanın Drive'daki yeri (`drive_dosyalari`, göç 033) durur. Kurye (Cloudflare Worker, `muhasebe-dosya.fettahpolat.dev`) dosyayı Drive'a koyar ve açılınca getirir. Ders Atölyesi'nin kuryesinden ayrıdır.

**Güvenlik:** her istekte oturumun sahibi Supabase'e sorulur (`sahip_mi`). Açma adresi 6 saatlik şifreli bilettir; bileti olan o dosyayı o süre içinde açabilir. Google izni `drive.file`: kurye yalnız kendi yüklediği dosyaları görür. Silinen dosya Drive çöp kutusuna gider (30 gün).

## Kurulum (bir kez)
1. Google Cloud: ayrı proje, Google Drive API açık, OAuth ekranı Harici ve **yayınlanmış** (Test'te bağlantı 7 günde kopar), izin yalnız `drive.file`. Web uygulaması istemcisi; yönlendirme adresi `https://muhasebe-dosya.fettahpolat.dev/kurulum/donus`.
2. Supabase: göç 033; `yedek` fonksiyonunu yeniden yükleyin.
3. Cloudflare: `muhasebe-kuryesi` yayınlanır. Settings > Variables and Secrets'a `GOOGLE_KIMLIK`, `GOOGLE_GIZLI`, `KURULUM_SIFRESI` (en az 12 karakter) **Secret** olarak girilir.
4. `https://muhasebe-dosya.fettahpolat.dev/kurulum`: kurulum şifresi, sonra Google izni.
5. Sitede Ayarlar > Dosya kuryesi > **Kuryeyi aç**.
6. Ayarlar > Google Drive eşitlemesi > **Kodu yenile** ve yeni kodu betiğe yapıştırın. Eski betik (4'ten küçük sürüm) kuryeyle gelen dosyaları "alınamadı" sayar; kayıt yedeği yine çalışır.
7. Eski dosyalar: **Supabase'dekileri Drive'a taşı** ve **Klasörden yükle** (Mac'te Drive'daki "Muhasebe Yedek" klasörünü seçin).

Yeniden yayında gizli değerler korunur (`keep_bindings: ['secret_text']`). Testler: `tests/kurye.test.mjs`, `tests/kurye-istemci.test.mjs`, `tests/kurye-site.test.mjs`, `tests/rls_033_test.sql`.
