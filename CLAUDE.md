# Muhasebe Otomasyonu (eski adı ekstre-takip): devir notu

Germba İnşaat'ın ön muhasebe sitesi. Statik site (derleme yok) + Supabase. Arayüz ve belgeler Türkçedir; kullanıcıya Türkçe, kısa ve sade yazılır.

## Önce oku
1. `docs/ISLEM_GUNLUGU.md` en üst kayıt: son yapılan iş ve açık işler.
2. `docs/TASARIM.md` (baştan sona akış, hesap kuralları, bilerek yapılmayanlar) ve `docs/MIMARI.md`: katmanlar (saf çekirdek → `js/store.js` → arayüz), tek asıl kayıt, işlem günlüğü, yeni modül kontrol listesi.
3. `.claude/skills/germba-muhasebe/SKILL.md`: Germba'nın muhasebe mantığı (cari, yevmiye, asgari, virman, gayri resmi).
4. Yayından önce `.claude/skills/yayin-kontrol/SKILL.md`; yıllık resmi rakamlar için `.claude/skills/mevzuat-guncelleme/SKILL.md`.
5. Ay sonu ve mutabakat işinde `.claude/skills/ay-kapanisi/SKILL.md`; taşeron hakedişi ve ödemesinde `.claude/skills/hakedis-kontrol/SKILL.md`.
6. Canlı `gelistirme_istekleri` tablosundaki açık kayıtlar (site, okuyamadığı ekstre bilgisini buraya yazar): eksikleri tamamla, biten kaydı `yapildi` yap.

## Kurallar
- Her çalışmanın sonunda `docs/ISLEM_GUNLUGU.md`'nin en üstüne kayıt ekle (tarih, istek, yapılanlar, dosyalar, doğrulama, açık işler); gerekiyorsa skill dosyasını güncelle.
- Depo herkese açıktır (GitHub public): gerçek kişi adı, telefon, plaka, ada/parsel ve tutarlı kişisel kayıt depoya yazılmaz; roller kullanılır (şirket sahibi, muhasebe sorumlusu, taşeron).
- IBAN, TC kimlik, kart, vergi/SGK sicil numarası koda, teste, belgeye yazılmaz. Testlerde yalnız uydurma veri.
- Hesaplar saf dosyada ve kuruşla; `npm test` geçmeden iş bitmiş sayılmaz. Veritabanı değişikliği sıradaki numarayla `supabase/migrations/NNN_*.sql`, ikinci kez çalıştırılabilir; `tests/rls_NNN_test.sql` yerel PostgreSQL ile denenir.
- `js/denetim.js` veya `js/asistan.js` değişirse: `node tools/asistan-uret.mjs`.
- `js/config.js` canlı Supabase adresini taşır; tarayıcı denemesi için config'i boş bir kopyada çalıştırın (deneme modu), asıl dosyayı değiştirmeyin.

## Yerel modellerle çalışma (Ollama)
Kullanıcının kuralı: Claude orkestratördür; geliştirme işlerini parçalara böler, parçaları kullanıcının bilgisayarındaki Ollama modellerine yazdırır, çıktıyı okuyup `npm test` ve yukarıdaki kurallarla denetler, sonra birleştirir.
- Araç: `node tools/yerel-model.mjs --gorev gorev.md --dosya js/x.js --cikti cevap.md` (`--liste` kurulu modelleri gösterir; `OLLAMA_HOST`, `YEREL_MODEL`; model verilmezse kurulu olanlardan seçilir). Yerel modelin cevabı depoya doğrudan yazılmaz.
- Antigravity: aynı komuta `--antigravity` eklenince iş önce kullanıcının Antigravity hesabına resmî `agy` komutuyla verilir; kota biterse, takılırsa veya kurulu değilse Ollama ile sürer. Yalnız kod ve belge gönderilir; canlı kayıt, ekstre, dekont gönderilmez. Mac'e bağlı bulut oturumunda `agy` çalışmaz (korumalı alan), yerel oturum gerekir. Antigravity'nin oturum bilgisi başka araca taşınmaz (Google yasaklıyor).
- Yerel modele küçük ve sınırlı işler verilir (tek dosya, test, belge, çeviri); para hesabı, güvenlik, veritabanı ve RLS değişikliği Claude tarafından denetlenmeden birleştirilmez.
- Ollama yalnız kullanıcının bilgisayarında çalışır: bulut oturumunda bilgisayar bağlı değilse (Remote Control) bu araç çalışmaz.
