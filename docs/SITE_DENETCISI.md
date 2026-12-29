# Site denetçisi

`tools/site-denetci.mjs` sitenin geçici bir kopyasını açar, uydurma kayıtlarla doldurur ve başsız Chrome'da bütün sayfaları, sekmeleri gezer. Üç görünümü dener: standart, masaüstü, telefon.

- **Canlı kayıtlara bağlanmaz.** Kopyanın `js/config.js` dosyası boştur; bilgisayar dışına giden her istek engellenir ve rapora yazılır.
- **Siteyi ve kodu değiştirmez.** Yalnız rapor yazar. Sil, gönder, indir, geri al gibi düğmelere basmaz.
- **Hata sayılanlar:** script hatası, sayfada `undefined`/`NaN`, yatay taşma, 3 saniyeden yavaş çizim, dış istek. Etiketsiz alanlar not olarak yazılır.
- `--yerel` verilirse Ollama'daki model sayfa yazılarına bakıp öneri yazar. Öneriler doğrulanmamıştır, ayrı başlıkta durur. Sayfalar altışar sorulur; süre yetmezse sonraki çalışma kaldığı yerden sürer.
- **Bakmadığı şeyler:** canlı giriş, posta, banka dosyalarının doğru okunması, tutarların doğruluğu.

```bash
node tools/site-denetci.mjs --yerel
node tools/site-denetci.mjs --kur --saat 6
node tools/site-denetci.mjs --kaldir
```

`--kur` macOS'ta düzenli çalıştırma kaydı açar (bilgisayar açıkken, 6 saatte bir); yeni hata çıkarsa bildirim gösterir. `--kaldir` kaydı siler.
Rapor: `~/Library/Application Support/muhasebe-denetci/rapor.md`. Çıkış kodu: 0 temiz, 1 hata bulundu, 2 denetçi çalışamadı.
