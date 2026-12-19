# Geliştirme işlem günlüğü

Bu dosya, siteye yapılan her işi sırasıyla kaydeder. Başka bir yazılımcı veya yapay zekâ aracı işe buradan devam eder.
**Kural:** her çalışmanın sonunda en üste yeni bir kayıt eklenir (tarih, istek, yapılanlar, dosyalar, doğrulama, açık işler). Eski kayıtlar silinmez.
Sitedeki kullanıcı işlemlerinin (hücre değişikliği vb.) günlüğü ayrıdır: veritabanında `islem_gunlugu` tablosu (016).

---

## 2026-12-19 · 016 Cari defteri (Excel gibi), aylık yevmiye çizelgesi, işlem günlüğü
**İstek:** Mustafa Kemal şantiyesindeki personelin ve kalıpçıların Excel carileri (4 dosya) incelenip daha iyisi siteye her şantiye için eklensin; şantiye seçip cariye tıklayınca Excel'deki gibi her hücreye müdahale edilebilsin; uygun mimariyle kurulsun; her işlem kaydedilsin; skill güncellensin.

**Excel'den öğrenilenler (kişisel veri yazılmadan):**
- Her cari dosyasında: *EFT* sayfası (Sıra, Ödeme yapan, Ödeme alan, Tutar, Tarih, Ödeme tipi, Açıklama), *yömyeler* sayfası (Yıl, Ay, Yevmiye sayısı, Tutar = günlük ücret, Toplam alacak = gün × ücret), *Asgari ödeme* (Ay, Tutar, Ödeme tarihi, Durum), bazı kişilerde *harcama tablosu* ("Alacaklı": kişinin kendi kartıyla yaptığı, iade edilecek harcamalar) ve *maaş* (aylık sabit).
- Şantiye dosyasında aylık *yömyeler* sayfası: ay başlığı ("GERMBA İNŞ. Mustafa Kemal KASIM 2025 YÖMYE"), Branş, Personel, Gün, Ücret, Toplam, Tarih, Açıklama ("işlendi").
- Excel'in sorunları: `ABS()` kalanın yönünü gizliyor; "işlendi" elle işaretleniyor (iki yerde kayıt); ücret boş kalınca toplam 0 çıkıyor; tarih "?" veya 1900-01-21 (yanlış giriş); bir kişinin başkası yerine ödemesi `=-50000` gibi eksi tutarla yazılmış; ödeme alan sütununda cariden farklı kişiler (yakınları, telefon şirketi); aynı kişi farklı işlerde (kalıp, duvar, sıva, bekçi) ayrı satır; ayda 32,5 gün gibi fazla mesaili yevmiye.

**Yapılanlar:**
- `supabase/migrations/016_cari_defter.sql`: `cari_hareketleri`'ne `donem, kalem, miktar, birim, birim_fiyat, alan`; tutar ≥ 0 (ücreti bekleyen yevmiye için); `islem_gunlugu` tablosu + `gunluge_yaz()` tetikleyicisi (cari_hareketleri, bordro, hakedisler, cariler); kullanıcı günlüğü yalnız okur.
- `js/defter.js` (saf çekirdek): sayı/tarih/ay/seçim çözme (Türkçe sayı, `=5000-2250` formülü, Excel seri tarihi, "2026 ağustos"), dört bölüm (ödeme, iş, harcama, asgari) ve sütunları, `kayitHazirla` (tutar = miktar × birim fiyat, taslak eksikleri), `ozet` (alacak − ödenen = kalan, yönüyle; resmi/gayri/asgari; virman), `uyarilar`, Excel'den yapıştırma (`yapistirCoz`, başlık eşleme), `aylikYevmiye` (önceki aydan taslak), `geriAl` ve `gunlukOzet`.
- `js/izgara.js`: veri bilmeyen Excel benzeri ızgara (oklar, Enter, Tab, Esc, Delete, Ctrl+C/V, çok satır yapıştırma, kilitli satır, taslak yeni satır, alt toplam).
- `js/defter-ui.js`: Cari defteri sekmesi (özet kutuları, uyarılar, bölüm sekmeleri, ızgara, Excel'e indir, yazdır, işlem geçmişi ve geri al) ve **Aylık yevmiye çizelgesi** sayfası.
- `js/dom.js`: `el`, `tl`, `tr` ui.js'ten ayrıldı (yeni modüller de kullanır).
- `js/store.js`: deneme modunda işlem günlüğü, `gunlukOku`, `tabloOku`, `v16Yok` bayrağı.
- `js/ui.js`: cari kartında ilk ve varsayılan sekme "Cari defteri (Excel gibi)"; menüye "Aylık yevmiye çizelgesi"; `defterCtx()` bağlamı.
- `js/denetim.js`: kural 23 (ücreti girilmemiş yevmiye/maaş, 2000 öncesi tarih) → `node tools/asistan-uret.mjs` ile `supabase/functions/asistan/index.ts` yeniden üretildi.
- `css/style.css`: ızgara stilleri (`table.hucreler`; `.izgara` sınıfı sitede özet kutuları için zaten kullanıldığından ad çakışması giderildi).
- Belgeler: README (016 bölümü), KURULUM (016 adımı), `docs/MIMARI.md`, bu dosya, `CLAUDE.md`, `.claude/skills/germba-muhasebe/SKILL.md`.
- Depo herkese açık (public) olduğundan depodaki skill kopyasında kişi adları rollerle değiştirildi (şirket sahibi, muhasebe sorumlusu, ortaklar); adlı tam sürüm kullanıcının claude.ai skill'inde tutulur.

**Doğrulama:**
- `npm test`: 186 test geçti (yeni `tests/defter.test.mjs`: 18 test).
- `tests/rls_016_test.sql` yerel PostgreSQL 16'da çalıştırıldı: sütunlar, tutar 0 kabul, eksi tutar ve yanlış ay reddi, günlüğe ekle/değiştir/sil yazımı (değişmeyen güncelleme yazılmaz), kullanıcı günlüğe yazamaz/silemez, yabancı kullanıcı göremez.
  Yöntem: `initdb` (postgres kullanıcısıyla, /var/tmp altında) → `pg_ctl start -o "-k <dizin> -p 5499"` → `psql -f tests/rls_016_test.sql`.
- Tarayıcı (Playwright, deneme modu, `js/config.js` boş kopyasıyla): şantiye ve cari ekleme, hücreye yazma, Tab ile ilerleme, formül, eksi tutar hatası, Excel'den başlıklı yapıştırma (2 satır eklendi, "Toplam" satırı atlandı), yevmiye (31,5 × 3.500 = 110.250), asgari, işlem geçmişi ve geri al, Excel'e indir (5 sayfa), aylık çizelgede önceki aydan taslak ve yeni personel ekleme. Sayfa hatası yok.

**Açık işler / sonraki adımlar:**
- Canlıda Supabase SQL Editor'de `016_cari_defter.sql` çalıştırılmalı; `asistan` fonksiyonu güncellenmeli (KURULUM, 016).
- Mevcut Excel dosyaları için: defterde bölüm seçip Excel'deki tabloyu başlığıyla kopyalayıp yapıştırmak yeterli. İstenirse `js/arsiv-aktar.js` blok türlerine "maaş" ve "harcama (alacaklı)" eklenebilir.
- Satır sırasını elle değiştirme (sürükle-bırak) yok; satırlar tarih/ay sırasıyla gösterilir.
- Deneme modunda veritabanı tetikleyicisi olmadığından asgari "ödendi" olunca cari ödemelerine yansımaz (canlıda yansır).

---

## Önceki çalışmalar (git geçmişinden özet)
| Tarih | Modül | Özet |
|---|---|---|
| 2026-12-16 | 015 Cari kartı | Ödemeler (resmi/gayri), aylık asgariler, hakediş-metraj, kümülatif; taşeron branşı |
| 2026-12-16 | 014 Arşivden aktar | Excel arşivinden aktarım: arşiv anahtarı, blok tanıma, gizli sütun ayıklama |
| 2026-12-16 | 013 Aşama 3 | Masraf listesi (KDV), tesellüm, banka dağıtımı, yapı denetim, sözleşme, ortaklık, abonelik, faiz dağılımı |
| 2026-12-16 | 012 Aşama 2 | Çek takibi (verilen, alınan, ciro), daire satışı ve taksitler, vergi-SGK ödemeleri |
| 2026-12-16 | 011 Aşama 1 | Ortak gider ve virman, taşeron hakediş ve yevmiye, asgari bordro, proje kümülatifi |
| 2026-12-16 | 010 Posta | Gmail tarzı kutu ve ek güvenlik kontrolleri; kategorili yan menü |
| 2026-12-15 | 009 Puantaj | İşçiler, günlük puantaj, aylık çizelge, yemek sayısı; şifremi unuttum |
| 2026-12-12 | 008 Faturalar | EDM e-Fatura takibi, ZIP/RAR toplu yükleme |
| 2026-12-09 | 007 Asistan | Claude ile sohbet, onaylı öneriler, günlük denetim |
| 2026-12-08 | 004-006 | Şantiye carileri, kart harcamasını şantiyeye bağlama, faiz dağıtımı, posta tarama |
| 2026-12-07 | v2 (002-003) | Para hareketleri, aktarım, arşiv, sohbetler, dekont okuma, ekstre PDF |
| 2026-11-30 | v1 | Kredi kartı ve ek hesap ekstre takibi |
