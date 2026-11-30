# Ekstre Takip
Kredi kartı ekstresi ve ek hesap (KMH) takibi: kesim / son ödeme hatırlatmaları, günlük faiz + KKDF + BSMV
tahmini, bankanın kestiği gerçek faizle karşılaştırma, kime ödeme yapıldı raporu, Excel çıktısı.

Kurulum: **KURULUM.md**

## Hesap yöntemi (sonuçlar tahmindir; ekstrenizle doğrulayın)
Günlük faiz = matrah × aylık oran / 30. KKDF ve BSMV faiz üzerinden ayrıca eklenir. Bileşik faiz yoktur.
Oran gün içinde geçerli olan satırdan alınır; ay ortasında değişirse hesap gün gün bölünür.

**Kredi kartı** (aralık: kesim → sonraki kesim)
- Son ödemeye kadar tamamı ödenirse sonradan faiz doğmaz.
- Kalan borca akdi faiz; ödenmeyen asgari kısma son ödeme tarihinden itibaren gecikme faizi.
- Ödenmeyen asgariye kesim–son ödeme arası akdi faiz uygulanması şablondan açılıp kapanır.
- Geç ödeme önce asgari açığı kapatır. Ödeme gününün faize girmesi şablon seçeneğidir.
- Borcun nakit kısmında alışveriş borcunun önce kapandığı **varsayılır**. Nakit avansın kesim öncesi faizi
  hesaplanmaz (ekstrede yazan tutarı girin).

**Ek hesap**
- Gün sonu borcuna günlük faiz. Valör (VakıfBank mesafeli ek hesap sözleşmesine göre varsayılan):
  tatilde kullanım önceki iş günü, yatan para takip eden iş günü.
- Faiz günü ayın son iş günü. Dönem aralığı [önceki faiz günü, bu faiz günü) **varsayılır**.
- Hesaplanmayanlar: ek hesapta gecikme faizi, taksitli ek hesap, limit aşımı, ücretler.

**Diğer sınırlar**
- Hazır oranlar 01.11.2024'ten başlar. 2026 satırları TCMB sayfasından; 2024–2025 satırları TCMB
  faaliyet raporu ve haber kaynaklarından derlendi. Daha eskisi elle eklenir.
- Hazır oranlar yasal **azami** oranlardır ve kendiliğinden güncellenmez. Bankanız farklı uyguluyorsa şablona yazın.
- Ticari kartta en üst dilim kullanılır. Ticari ek hesapta bankanızın oranını mutlaka girin.
- Vergi varsayılanı: bireysel KKDF %15 + BSMV %15; ticari KKDF %0 + BSMV %5. Temmuz 2023 öncesi farklıdır.
- Döviz hesapları ve borç yapılandırması desteklenmez.

## Geliştirme
`node --test tests/engine.test.mjs` · motor değişirse `node tools/fonksiyon-uret.mjs`
