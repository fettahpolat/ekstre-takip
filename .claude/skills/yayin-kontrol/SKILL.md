---
name: yayin-kontrol
description: Muhasebe sitesindeki her değişikliği yayınlamadan önce uygulanan kontrol listesi (kuruş hesabı, çift borç, veritabanı, kişisel veri, telefon görünümü, canlıya geçiş sırası). js, css, supabase veya tools altında bir şey değiştirildiğinde, PR açmadan, birleştirmeden veya canlıya yüklemeden önce; kullanıcı "yayınla", "kontrol et", "birleştir" dediğinde kullan.
---

# Yayın öncesi kontrol

## 1. Otomatik kontroller
```bash
git fetch origin main
npm test
node tools/yayin-kontrol.mjs
```
`HATA` varken yayınlanmaz. `DİKKAT` satırları tek tek okunur. Test silinerek, atlanarak veya beklenen değer sonuca uydurularak geçilmez.

## 2. Hesap (elle bakılır)
Bu sitede gerçekten çıkmış hatalardır:
- **Çift borç:** Aynı iş iki yoldan cariye yazılıyor mu? Hakediş + fatura, irsaliye + fatura, götürü iş + ekibin puantajı.
- **Çift ödeme:** Asgari hem bordrodan hem "kalan" içinden ödenebiliyor mu?
- **Kuruş:** Toplama kuruş tamsayısıyla mı? 50.000 ÷ 30 × 30 yine 50.000 etmeli.
- **Ay sınırı:** 28, 30, 31 çeken ay; ayın 1'i pazar; aralıktan ocağa geçiş. Bordro ödemesi izleyen ayda yapılır ama önceki aya aittir.
- **Saat dilimi:** Tarih hesabı UTC ile; yerel saat günü kaydırır.
- **Aynı rakam her yerde aynı mı?** Bir tutarı gösteren bütün sayfalar, günlük denetim ve asistan aynı saf fonksiyonu kullanmalı.
- **Eksik veri:** Ücret, tarih veya cari boşsa sayfa 0 yerine eksik olduğunu söylemeli.
- Yeni hesabın testi elle bulunmuş bir örnekle yazılır.

## 3. Ekran
Canlı veriye dokunmadan deneme modunda bakılır: `js`, `css`, `index.html` boş bir klasöre kopyalanır, **kopyadaki** `js/config.js` içinde `SUPABASE_URL` ve `SUPABASE_KEY` boşaltılır, klasör `python3 -m http.server` ile açılır.
- Yeni akış baştan sona uydurma veriyle yapılır; tarayıcıda JS hatası olmamalı.
- 390 px genişlikte (telefon) yana taşma olmamalı.
- Yazdırılan sayfada düğme ve form görünmemeli.
- Yazılar Türkçe, kısa ve örnekli olmalı; hata mesajı ne yapılacağını söylemeli.
- Deneme modu veritabanı tetikleyicilerini çalıştırmaz; bordro ve hakedişin cariye yazılması yerel PostgreSQL'de denenir.

## 4. Veritabanı
- Göç ikinci kez çalıştırılabilir olmalı (`if not exists`). `tests/rls_NNN_test.sql` yerel PostgreSQL'de çalıştırılır: göç iki kez, doğru toplam, hatalı değerin reddi, yabancı kullanıcının 0 satır görmesi.
- Yeni tabloda RLS açık olmalı. Sütun yoksa site eski haliyle çalışmalı (`js/store.js` `vNNYok`).
- Canlıdaki gerçek kayıtlar silinmez. Veri silen veya değiştiren göç için kullanıcının açık onayı gerekir.

## 5. Kişisel veri (depo herkese açık)
- Otomatik tarama numaraları bulur; **ad, plaka, ada/parsel, firma adı ve tutarlı kişisel kaydı bulamaz.** Eklenen belge satırları okunur.
- Kullanıcının anlattığı şirket içi düzen kendi sözleriyle belgeye yazılmaz; yalnız sitenin genel davranışı anlatılır. PR başlığı ve açıklaması da buna dahildir.
- Gayri resmi kayıt resmi listeye, SGK dosyasına veya beyana girmemeli.

## 6. Yayın sırası
1. `docs/ISLEM_GUNLUGU.md` en üste kayıt; gerekiyorsa `docs/TASARIM.md`, `docs/MIMARI.md`, `germba-muhasebe` becerisi.
2. Göç canlıda çalıştırılır (site yeni sütunu bekler, bu yüzden önce).
3. PR birleştirilir; GitHub Pages yayını bitince yeni dosyanın canlı adresten geldiği görülür.
4. Asistan veya posta fonksiyonu değiştiyse yüklenir. İkisinde de "Verify JWT" kapalıdır. Yüklenen metin depodakiyle aynı olmalı.
5. Kullanıcıya ne değiştiği bir örnekle, neyin denenmediği açıkça söylenir.

Kullanıcı istemeden PR açılmaz veya birleştirilmez; daha önce verdiği izin yalnız adını koyduğu işi kapsar.
