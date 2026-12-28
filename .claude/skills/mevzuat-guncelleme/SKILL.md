---
name: mevzuat-guncelleme
description: Sitedeki yıla bağlı resmi rakamları (net asgari ücret, nakit ödeme sınırı ve cezası, KDV tevkifatı, KDV oranları, beyanname günleri, kart faiz oranları, SGK birim maliyeti) araştırıp güncelleme rehberi. Kullanıcı "mevzuatı güncelle", "yeni asgari ücret", "2027 rakamları", "nakit sınırı değişti mi" dediğinde, her aralık ve ocak ayında veya günlük denetim "eski yılın rakamları" uyarısı verdiğinde kullan.
---

# Mevzuat rakamlarını güncelleme

Yanlış rakam, eski rakamdan daha zararlıdır. Emin olunmayan rakam siteye yazılmaz; kullanıcıya söylenir ve mali müşavire sorulur.

## Rakamlar nerede

| Rakam | Yer | Ne zaman değişir |
|---|---|---|
| Net asgari ücret (aylık, 30 gün) | `js/personel.js` `NET_ASGARI`, yıl anahtarlı | Aralık sonunda açıklanır, 1 Ocak'ta başlar; temmuzda ara zam olabilir |
| Nakit sınırı, bildirim iş günü, nakit cezası | `js/resmi.js` `MEVZUAT` | Ceza her yıl; sınır arada bir |
| Ücretin bankadan ödenmesi: işçi eşiği, ceza | `js/resmi.js` `MEVZUAT` | Ceza her yıl |
| Yapım işi tevkifatı (pay, alt sınır), yapı denetim payı | `js/resmi.js` `MEVZUAT` | Tebliğle |
| Tevkifat alt sınırı (fatura düzenleme sınırı, KDV dahil) | `js/resmi.js` `MEVZUAT.tevkifatAltSinir`, yıl anahtarlı | Her yıl, aralık sonunda tebliğle |
| KDV oranları | `js/isletme-hesap.js` `KDV_ORANLARI` | Kararla, seyrek |
| Beyanname son günleri | `js/kdv.js` | Seyrek; ay içi uzatma koda yazılmaz |
| Yapılandırma ve tecil günleri | `js/finans-hesap.js` | Seyrek |
| Kart ve ek hesap faizi, borç dilimleri | `js/engine.js` `VARSAYILAN_ORANLAR` | TCMB duyurusuyla, yıl içinde de |
| Kart asgari ödeme oranı (limit kademesi) | `js/engine.js` `ASGARI_KADEMELERI`, tarih anahtarlı | BDDK kararıyla, yıl içinde de; bankanın geçiş günü ekstreden doğrulanır |
| Faizde KKDF ve BSMV | `js/engine.js` | Kararla, seyrek |
| SGK birim maliyeti, işçilik oranı | Kodda yok; kullanıcı SGK dosyasına elle girer | Her yıl |

Kullanıcı net asgari ücreti ve kart oranlarını siteden de değiştirebilir; `ayarlar.net_asgari` ve `oranlar` tablosu koddaki değerin önüne geçer. Yeni değer görünmüyorsa önce buraya bakılır.

## Adımlar
1. **Listele.** Tablodaki değerleri koddan oku, hangi yıla ait olduklarını yaz.
2. **Araştır.** Her rakam için sıra: Resmî Gazete, GİB, ÇSGB, SGK, TCMB. Bunlar açılmazsa en az iki bağımsız meslek sitesi. Birbirinden kopyalanmış haberler tek kaynak sayılır.
3. **Sağlamasını yap.** Örnek: net asgari = brüt − %14 SGK − %1 işsizlik. 42.966 − 6.444,90 = 36.521,10.
4. **Ayır.** "Kesin", "kaynaklar çelişiyor", "bulunamadı". Yalnız kesin olan siteye yazılır.
5. **Yaz.** Eski yılın satırı silinmez, yanına yeni yıl eklenir. `MEVZUAT` değişirse `yil` ve `kontrol` tarihi de değişir.
6. **Belgele.** Kaynak bağlantılarını `docs/SANTIYE_MUHASEBE_ARASTIRMASI.md` (SGK konusu `docs/SGK_ARASTIRMASI.md`) dosyasına işle.
7. **Test et**, sonra `yayin-kontrol` becerisini uygula. `js/resmi.js` değiştiyse asistan fonksiyonu yeniden üretilir ve canlıya yüklenir.
8. **Anlat.** Kullanıcıya eski → yeni tablosu, kaynaklar ve mali müşavire sorulacaklar listesi verilir.

## Dikkat
- `MEVZUAT` tek yıllıktır: `nakitAsimlari` bütün tarihlere aynı sınırı uygular. Sınır değişirse geçmiş yılın hareketleri yanlış uyarı verir; önce değerler yıla göre ayrılmalı, her hareket kendi yılının sınırıyla bakılmalıdır.
- `MEVZUAT.yil` yalnız bütün alanları yeni yıl için kontrol edildiyse artırılır. Artırılınca günlük denetimdeki "eski yılın rakamları" uyarısı susar.
- Yeni yıl rakamı 1 Ocak'tan önce yürürlükte değildir. Yıl anahtarı olmayan değer aralıkta değiştirilmez.
- Kaydedilmiş bordro, hakediş ve ekstreler yeni rakamla yeniden hesaplanmaz.
- Vergi kararı verilmez. "Tevkifat gerekir mi", "stopaj var mı" sorularında site yalnız uyarır, karar mali müşavirindir.
