# Geliştirme işlem günlüğü

Bu dosya, siteye yapılan her işi sırasıyla kaydeder. Başka bir yazılımcı veya yapay zekâ aracı işe buradan devam eder.
**Kural:** her çalışmanın sonunda en üste yeni bir kayıt eklenir (tarih, istek, yapılanlar, dosyalar, doğrulama, açık işler). Eski kayıtlar silinmez.
Sitedeki kullanıcı işlemlerinin (hücre değişikliği vb.) günlüğü ayrıdır: veritabanında `islem_gunlugu` tablosu (016).

---

## 2027-01-02 · Gerçek şantiye ön muhasebesi: cari ekstresi, kişi kartı, puantaj, dekonttan cari bulma (038)
**İstek:** Sistem gerçek bir şantiye muhasebe programı gibi çalışsın: kişilerin IBAN'ları kayıtlı olsun, dekontta IBAN'dan kime ait olduğu, resmi mi gayri resmi mi gittiği, resmiyse SGK, puantaj ya da e-fatura karşılığı görünsün; her carinin Excel gibi alacak / borç sayfası, personele göre puantajı ve kişi kartı (birden çok IBAN, telefon, TC, doğum tarihi, kimlik, SGK, meslek, giriş çıkış) olsun.
**Yapılanlar:** Cari sayfasının ilk sekmesi Hesap ekstresi (Borç, Alacak, Bakiye, belge karşılığı, dekont); eski Kümülatif ve Ödemeler sekmeleri bunun içine alındı. Personel ve puantaj sayfası: kişi kartı, aylık çizelge, ay sonu, bordro. Dekont işle sayfası. Cariler sayfasında Yeni cari ve Belge kontrolü. Sol menü: her gün kullanılanlar üstte, gerisi açılır gruplarda.
**Kurallar:** Resmi / gayri resmi tahmin edilmez. Kayıtlı ödeme ikinci kez yazılmaz. IBAN ve TC denetim hanesiyle doğrulanır, aynı IBAN iki kişiye yazılmaz. Okunamayan hücresi olan satır yapıştırmada yarım yazılmaz. Taşeron işçisinin puantajı taşeronun alacağına kendiliğinden eklenmez.
**Kim yazdı:** Claude.
**Dosyalar:** `js/cari-ekstre.js`, `js/cari-ekstre-ui.js`, `js/karsilik.js`, `js/kisi.js`, `js/kisi-ui.js`, `js/dekont-esle.js`, `js/dekont-ui.js`, `js/iban.js`, `js/izgara.js`, `js/on-muhasebe-ui.js`, `js/santiye-isler.js`, `js/store.js`, `js/ui.js`, `css/style.css`, `supabase/migrations/038_kisi_karti.sql`, `tests/kisi-cari.test.mjs`, `tests/rls_038_test.sql`, belgeler.
**Doğrulama:** `npm test` 551/551. `tests/rls_038_test.sql` yerel PostgreSQL 16'da: göç iki kez, hatalı IBAN'ın reddi, yabancı kullanıcı ve sunucu anahtarı 0 satır. Sitenin tamamı deneme modunda Node'daki DOM taklidiyle açıldı: kart açma, TC ve IBAN denetimi, gizli gösterim, çizelgeye yapıştırma, yevmiyeyi cariye işleme, ekstreye yapıştırma, dekont işleme, arşivden IBAN toplama, cari paketi yükleme. **Tarayıcıda gözle bakılmadı.**
**Canlı:** kullanıcının onayıyla önce 038 çalıştırıldı (eski kayıt sayıları ve toplamları aynı, üç tablo yalnız sahibe açık), sonra PR 64 yayınlandı.
**Açık işler:** gerçek dekontlarla ve telefonda deneme.

## 2027-01-01 · Ön muhasebe masası ve cari paketi
**İstek:** Excel'de tutulan bütün cariler ön muhasebeci gözüyle okunup yönetilebilir bir sisteme dönüşsün; Excel'ler yalnız okunsun.
**Yapılanlar:** Menüde Panel'in altında "Ön muhasebe masası": Cariler (tek tabloda iş, ödenen, kalan, durum), Kontrol (tutmayan yerler ve cevap bekleyen sorular), Şantiyeler (özet, kalemler, kim ödedi), Paket yükle (birçok Excel'den hazırlanmış kayıtları önizleyip tek seferde alma).
**Düzeltme:** Hareketler tablosunda "İş / mal" türünde yeni satır kaydedilemiyordu: ödeyen boş gönderiliyordu, oysa sütun boş olamaz (011). Artık boş ödeyen Germba olarak yazılır; ödeyen hücresi silinince de öyle olur. Eski test yanlış davranışı beklediği için düzeltildi.
**Kurallar:** Borç ile fazla ödeme birbirinden düşülmez. Farkı 50 TL'den az olan hesap kapanmış sayılır, fark yine görünür. Aynı gün aynı tutar tek başına çift kayıt sayılmaz; aynı kişi veya aynı açıklama aranır. Pakette belirsiz olan ve sitede benzeri bulunan satır işaretsiz gelir.
**Kim yazdı:** Claude.
**Dosyalar:** `js/on-muhasebe.js`, `js/on-muhasebe-ui.js`, `js/cari-paket.js`, `js/hareket-tablo.js`, `js/ui.js`, `css/style.css`, `tests/on-muhasebe.test.mjs`, `tests/hareket-tablo.test.mjs`, belgeler. Yeni göç yok.
**Doğrulama:** `npm test` 539/539. Sitenin tamamı deneme modunda Node'daki DOM taklidiyle açıldı: paket seçme, önizleme, yazma, ikinci kez yükleme, üç sekme ve soru cevaplama. Deneme modu tetikleyici çalıştırmadığı için bordronun cariye düşmesi orada görülmedi. **Tarayıcıda gözle bakılmadı.**
**Canlı:** kullanıcının onayıyla yayınlandı (PR 63); göç yok.

## 2027-01-01 · Hareketler tablosu: bütün cari hareketleri tek Excel gibi sayfada
**İstek:** Muhasebe girişi alışılan Excel düzeninde olsun; ödeme, cari ve tarih seçilince tutarlar hesaplansın, resmi ve gayri resmi ayrılsın. Önce uydurma veriyle örnek gösterildi, onaydan sonra siteye yeni sayfa olarak eklendi.
**Yapılanlar:** Menüde Panel'in altında "Hareketler tablosu". Bütün şantiye ve yılların cari hareketleri tek tabloda: her sütunda süzme ve sıralama, genel arama, yıl, hazır görünümler (Hepsi, Eksikler, Gayri resmi, Ödemeler) ve adıyla saklanan görünümler. Hücreye yazılır, en alttaki boş satırdan eklenir, Excel'den yapıştırılır, seçilen satırlar topluca doldurulur veya silinir; Ctrl+Z geri alır. Altta görünen satırların toplamı: iş, ödenen, kalan, resmi, gayri resmi, slip, asgari, belirtilmemiş. Görünen satırlar Excel'e iner. Telefonda kart listesi ve kısa form.
**Kurallar:** Resmi / gayri resmi boşsa tahmin edilmez, "Eksikler"de sayılır. Kalan borç yalnız şantiye ve cari süzülünce görünür. Başka sayfadan gelen satırlar kilitlidir; faturadan gelen satırın tutarı, kapalı ayın tarih, şantiye, cari, tür ve tutarı değişmez. Listede olmayan cari ve aynı görünen kayıt sorulmadan eklenmez. Kategori kendiliğinden dolmaz, toplu doldurmada yoktur (yazılan kategori Ortak gidere girer). Kayıt yazılamazsa liste kayıtlı hâline döner ve hata görünür.
**Kim yazdı:** Claude.
**Dosyalar:** `js/hareket-tablo.js`, `js/hareket-tablo-ui.js`, `css/hareket-tablo.css`, `js/ui.js` (menü, sayfa, bağlam), `index.html`, `tests/hareket-tablo.test.mjs`, belgeler. Yeni göç yok.
**Doğrulama:** `npm test` 531/531. Ekran kodu 1.500 uydurma satır ve sahte veritabanıyla Node'daki DOM taklidinde denendi: 1440 pikselde 47, 390 pikselde 11 kontrol (yazma, geri alma, kilit, kapalı ay, yapıştırma, kayıt hatası, başka yerde değişen satır, Excel). Sitenin tamamı deneme modunda aynı taklitle açıldı: menüden sayfaya giriş, yazma, geri alma, ekleme ve Panel'e dönüş çalışıyor. **Tarayıcıda gözle bakılmadı.**
**Canlı:** kullanıcının onayıyla yayınlandı (PR 62); göç yok.
**Açık işler:** tarayıcıda açık / koyu, 1280 ve 390 pikselde görünüş; gerçek kayıtla deneme; Safari ve iPhone.

## 2027-01-01 · Sohbetler iPhone düzeninde (037)
**İstek:** Sohbetler iOS'taki WhatsApp uygulamasının arayüzü ve işlevleriyle çalışsın.
**Yapılanlar:** Liste: büyük başlık, bütün mesajlarda arama, Tümü / Okunmamış / Favoriler / Gruplar, arşiv, sabitleme, okunmamış sayısı; altta Sohbetler, Aramalar, Yıldızlı. Basılı tutunca (bilgisayarda sağ tık) menü, yana kaydırınca arşiv, okunmadı, yanıt. Sohbet: kuyruklu balon, tarih, yanıt, yıldız, kopyala, ilet; sesli mesaj sayfada çalar (1, 1,5, 2 kat), fotoğraf tam ekran açılır ve kaydırılır. Kişi bilgisi: telefonla ara, WhatsApp'ta aç, medya / bağlantı / belge galerisi, yıldızlılar, dışa aktarma. Yazı kutusu mesajı WhatsApp'ta hazır açar. Muhasebe düğmeleri (Hareket yap, İşlendi, Gerek yok) yerinde, menüde de var.
**Yapılmayanlar:** Site WhatsApp'a bağlı olmadığı için mesaj gönderme, görüntülü arama, durum ve okundu işareti yok. WhatsApp logosu ve duvar deseni kullanılmadı.
**Kim yazdı:** Claude.
**Dosyalar:** `js/sohbet-ui.js`, `js/sohbet-parca.js`, `js/sohbet.js`, `js/store.js`, `js/ui.js`, `css/sohbet.css`, `index.html`, `supabase/migrations/037_sohbet_isaretleri.sql`, `tests/sohbet.test.mjs`, `tests/rls_037_test.sql`, belgeler.
**Doğrulama:** `npm test` 519/519; `tests/rls_037_test.sql` yerel PostgreSQL 16'da tamam. Uydurma sohbetlerle tarayıcıda 390 ve 1280 px, açık/koyu: bütün işlevler, dokunma hareketleri.
**Canlı:** göç 037 çalıştırıldı.
**Açık işler:** gerçek iPhone ve Safari.

## 2027-01-01 · Açılış ekranı ve sohbette telefon numarası (036)
**İstek:** Muhasebe açılırken site sahibinin logosu ve altında yüzde görünsün; sohbetlerdeki kişilerin telefon numarası eklensin.
**Yapılanlar:** Logo soluk başlar, yüzde kadar aşağıdan yukarı dolar. Yüzde zamanlayıcı değildir: inen dosya ve veritabanı cevabı sayılır. 20 saniye hiçbir şey inmezse "Yenile" çıkar. Sohbet listesinde ve sohbetin üstünde numara görünür, dokununca arar; "Telefon ekle" ile elle yazılır. Paket aracı numarayı adresten (gizli kimlikte `jid_map` eşlemesinden) ve paylaşılan kişi kartlarından alır; paket yeniden yüklenince eski sohbet ve kartlar tamamlanır, mesaj çoğalmaz. Eski "telefon saklanmaz" kuralı bu istekle değişti.
**Kim yazdı:** Claude.
**Dosyalar:** `js/acilis.js`, `css/acilis.css`, `index.html`, `js/ui.js` (iki çağrı), `js/sohbet.js`, `js/sohbet-ui.js`, `js/store.js`, `css/style.css`, `tools/whatsapp-paket.mjs`, `supabase/migrations/036_sohbet_telefon.sql`, `tests/acilis.test.mjs`, `tests/sohbet.test.mjs`, `tests/whatsapp-paket.test.mjs`, `tests/rls_036_test.sql`, belgeler.
**Doğrulama:** `npm test` 515/515; `tests/rls_036_test.sql` yerel PostgreSQL 16'da tamam. Uydurma veri ve sahte sunucuyla tarayıcıda: giriş, dönem açma, yenileme, pencereli görünüm, 1280 ve 390 px, açık/koyu; göç 036 çalışmadan da sohbet listesi açılıyor.
**Canlı:** göç 036 çalıştırıldı; 27 sohbetten 17'sinin numarası kendi kayıtlarından dolduruldu.
**Açık işler:** kalan 10 sohbetin numarası (yeni paketle veya elle); Safari ve iPhone.

## 2027-01-01 · Sohbette belge ve resim içinde arama (035)
**İstek:** Elde olmayan dosyanın yanında "eksik" yazsın; arama dekontun ve resmin içindeki yazıya da baksın, nerede aranacağı işaretlensin.
**Yapılanlar:** Arama kutusunun yanında "Mesajlar", "Belge içi", "Resim içi" işaretleri. Sonuçta eşleşen yazı parçası boyalı görünür; tutar her yazılışıyla bulunur (12500 = 12.500). Okunan yazı `dosya_metinleri` tablosunda, banka kartı numarası gizlenerek durur. Eksik dosya kırmızı "Eksik" rozeti taşır. Dosya kuryesine "Yeni dosyaların yazısını oku" düğmesi ve hazır `metinler.jsonl` yüklemesi eklendi.
**Kim yazdı:** arama ekranı ve stiller Antigravity; veritabanı, kart gizleme, arama kuralları, yazı okuma ve testler Claude.
**Dosyalar:** `js/dosya-metin.js`, `js/sohbet-ui.js`, `js/store.js`, `js/kurye-ui.js`, `css/style.css`, `supabase/migrations/035_dosya_metinleri.sql`, `tests/dosya-metin.test.mjs`, `tests/rls_035_test.sql`, belgeler.
**Doğrulama:** `npm test` 505/505; `tests/rls_035_test.sql` PGlite'ta tamam; 25.000 mesaj ve 5.500 yazıyla arama ölçüldü; uydurma veriyle tarayıcıda 1280 ve 390 px denendi.
**Canlı:** göç 035 çalıştırıldı.
**Açık işler:** hazır yazıların Klasörden yükle ile konması; gerçek kayıtla deneme.

## 2027-01-01 · Sohbette "henüz Drive'da değil" uyarısı ve silinen mesajların dosyaları
**İstek:** Sohbet dosyaları eksiksiz olsun, silinenlerden de bulunsun; Drive'daki dosya "henüz Drive'da değil" görünmesin.
**Neden:** Yükleme, dosyayı Drive'a koyuyor ama elde var işaretli mesaja Drive adresini yazmıyordu; aktarma da kuryedeki dosyaya bakmıyordu.
**Yapılanlar:** İki yol da adresi yazar. Canlıda adresi boş 2.667 mesaja (bütün sohbetler) `drive_dosyalari`ndaki adres yazıldı, başka alan değişmedi. Silinen mesajın dosyası bulunduysa "Bu mesaj silindi" yazısının altında görünür; WhatsApp kaydında izi duran altı belgenin bilgisi mesajlarına eklendi.
**Dosyalar:** `js/store.js`, `js/sohbet-ui.js`. Yazan: Claude (birkaç satır).
**Doğrulama:** `npm test` 501/501; uydurma veriyle tarayıcıda iki yol ve silinen mesajın görünümü denendi; canlıda adresi boş mesaj 0.
**Açık işler:** bulunan sekiz dosyadan Drive'da olmayan dördünün siteden yüklenmesi; kalan eksikler yedeklerde, telefonda ve bilgisayarda yok.

## 2027-01-01 · Pencereli görünüm
**İstek:** Site işletim sistemi gibi, pencereli çalışsın. Tıklanabilir taslak gösterildi, "bu hâliyle yap" denildi.
**Yapılanlar:** Görünüm seçimine "Pencereli" eklendi (bugünkü iki görünüm aynen durur, telefonda pencere yok). Taşıma, boyutlandırma, kenara yaslama, yan yana dizme, menüde arama, alt çubuk; düzen hatırlanır. Dekont kendi penceresinde, sohbetten hareket ayrı pencerede açılır. Bir pencerede kaydedilen öbürlerinde görünür; yarım yazı silinmez, kapatırken sorulur.
**Kim yazdı:** `js/pencere.js` ve pencere stilleri Antigravity; veri bağı, `js/ui.js` bağlantıları ve testler Claude.
**Dosyalar:** `js/pencere.js`, `js/pencere-bag.js`, `js/ui.js`, `js/store.js`, `js/tema.js`, `css/style.css`, `tests/pencere.test.mjs`, `docs/MIMARI.md`, `README.md`.
**Doğrulama:** `npm test` 501/501. Deneme modunda (60 cari, 1.500 hareket) tarayıcıda: pencere 0,1-0,2 saniyede açılıyor; kayıt öbür pencereye düşüyor; sahte sunucuyla giriş ve uzaktan sonlandırma.
**Açık işler:** canlı veriyle deneme, Safari.

## 2027-01-01 · Oturum süresi ve açık oturumlar (034)
**İstek:** Oturum çabuk kapanıyor; süre uzasın, nerelerde açık olduğu görünsün ve oradan sonlandırılabilsin.
**Neden kapanıyordu:** 30 dakika işlem yapılmayınca çıkılıyordu, uzun yükleme de işlem sayılmıyordu. Bir cihazda çıkış (kendiliğinden olan da) bütün cihazları kapatıyordu. Sekme kapanınca anahtar siliniyordu.
**Yapılanlar:** Süre 8 saat, cihaz başına 30 dakika ile 7 gün arası seçilir; yükleme sürerken uzar; sekmeler aynı saati paylaşır. Girişte ve Ayarlar'da "Sekme kapansa da bu cihazda açık kalsın" (varsayılan kapalı). Çıkış yalnız o cihazı kapatır. Ayarlar > Oturum ve cihazlar: açık oturumlar, tek tek veya toplu sonlandırma.
**Kim yazdı:** Claude (güvenlik kodu).
**Dosyalar:** `js/oturum.js`, `js/oturum-ui.js`, `js/store.js`, `js/ui.js`, `supabase/migrations/034_oturumlar.sql`, `tests/oturum.test.mjs`, `tests/rls_034_test.sql`, `KURULUM.md`, `docs/MIMARI.md`.
**Doğrulama:** `npm test` 493/493. `tests/rls_034_test.sql` PGlite'ta: yabancı ve anon göremez, kapatamaz; toplu kapatma bu cihazı korur. Sahte sunucuyla tarayıcıda: giriş kutusu, süre seçimi, sonlandırma, süre dolunca ve uzaktan sonlandırılınca giriş ekranına dönüş.
**Canlı:** göç 034 çalıştırıldı.
**Açık işler:** iki gerçek cihazla sonlandırma, iPhone.

## 2027-01-01 · Sohbetler: tek klasör seçimiyle birden çok paket
**İstek:** 26 sohbet tek tek seçilmeden yüklensin.
**Yapılanlar:** "Paket yükle" üst klasörü de kabul eder; altındaki her `paket.json` ayrı sohbet olarak sırayla yüklenir. Biri olmazsa diğerleri sürer, "Kalanları yükle" yalnız olmayanları dener. Paket olmayan klasör seçilince hata yazısı doğru düğmeyi söyler.
**Kim yazdı:** `js/sohbet.js` `paketleriAyir`, `js/sohbet-ui.js` ve testler Antigravity; CSS, hata yazısı, denetim Claude.
**Dosyalar:** `js/sohbet.js`, `js/sohbet-ui.js`, `css/style.css`, `tests/sohbet.test.mjs`.
**Doğrulama:** `npm test` 487/487. Deneme modunda uydurma paketlerle: üç paket birlikte, biri hata verince diğerlerinin sürmesi, "Kalanları yükle", tek paket, paket olmayan klasör. Hazırlanan 26 paketin hepsi `paketDenetle`den geçti.
**Açık işler:** canlıda yükleme, iPhone'da bakmak.

## 2027-01-01 · Kurye: WhatsApp sesleri yüklenmiyordu
**İstek:** "Klasörden yükle" 23 ses dosyasında "Dosya türü okunamadı." verdi.
**Yapılanlar:** WhatsApp sesin türünü `audio/ogg; codecs=opus` yazar; kurye noktalı virgüllü türü reddediyordu, açarken de indirmeye zorlayacaktı. `kurye/kurye.js` yükleme ve açmada noktalı virgülden sonrasını atar.
**Kim yazdı:** Claude (birkaç satırlık düzeltme ve testi).
**Dosyalar:** `kurye/kurye.js`, `tests/kurye.test.mjs`.
**Doğrulama:** `npm test`. Denenmedi: gerçek ses dosyasının canlıda açılması, iPhone.
**Açık işler:** kuryenin yeni sürümünü Cloudflare'e yükleme, sonra "Klasörden yükle"ye yeniden basma.

## 2027-01-01 · Dosya kuryesi: dosyalar Drive'da durur, açılınca getirilir (033)
**İstek:** Supabase'in ücretsiz sınırı dolmasın; bütün dosyalar Google Drive'da dursun, kurye anında götürüp getirsin.
**Yapılanlar:**
- `kurye/kurye.js`: ayrı Cloudflare Worker. Drive'a parçalı yükleme (SHA-256 denetimli), 6 saatlik şifreli biletle açma, çöp kutusuna silme, kurulum sayfası. Her istekte `sahip_mi` sorulur; Google izni yalnız `drive.file`.
- Göç 033: `drive_dosyalari` (içerik özeti → Drive dosyası) ve `belgeler.kurye`. Mesaj ve eski belge kayıtları değişmez.
- Yeni belge ve küçük resim doğrudan Drive'a gider; kurye o an çalışmazsa Supabase'e yazılır, sonra taşınır. Kurye Ayarlar'dan açılana kadar site eskisi gibi işler.
- Ayarlar > Dosya kuryesi: aç/kapat, durum, "Supabase'dekileri Drive'a taşı", "Klasörden yükle".
- Saatlik betik SURUM 4: kuryeyle gelen belgeyi kendi klasöründe aramaz. `yedek` fonksiyonu `drive_dosyalari` tablosunu da yedekler.
- `tools/drive-koy.mjs`: Drive'ın adını değiştirdiği dosyayı yeniden kopyalamaz.
**Kim yazdı:** `kurye/kurye.js`, `js/kurye.js` ve ikisinin testleri Antigravity (Claude denetledi, oturum ve ilk kurulum anahtarı kusurlarını düzeltti); göç, `js/store.js`, `js/kurye-ui.js`, bağlama ve site testleri Claude.
**Dosyalar:** yukarıdakiler, `kurye/OKU.md`, `kurye/wrangler.jsonc`, `js/aktarim.js`, `js/ui.js`, `js/sirket.js`, `js/drive-yedek.js`, `index.html`, `supabase/functions/yedek/index.ts`, `tests/kurye*.test.mjs`, `tests/rls_033_test.sql`.
**Doğrulama:** `npm test` 480/480. `tests/rls_033_test.sql` PGlite'ta beklendiği gibi. Kurye yerel Cloudflare ortamında (miniflare) sahte Drive ile: 20 MB'lık parçalı yükleme ve kopmadan sürdürme, aynı özetle indirme, video parçası, aynı anda 12 yükleme, bozuk dosya, yetkisiz erişim. Denenmedi: gerçek Google Drive, canlı veritabanı sorguları, tarayıcı ekranı, iPhone.
**Canlı:** göç 033, `yedek` fonksiyonu ve `muhasebe-kuryesi` yüklendi. `gizlilik.html` ve `sartlar.html` Google izin ekranı için eklendi.
**Açık işler:** Cloudflare gizli değerleri ve Google izni (kullanıcı), Ayarlar'dan kuryeyi açma, betikte "Kodu yenile", eski dosyaların kuryeye yüklenmesi, iPhone ve gerçek Drive ile deneme.

## 2027-01-01 · Sohbetler: WhatsApp görünümü ve paket aktarımı (032)
**İstek:** Bir WhatsApp sohbeti baştan sona, WhatsApp'taki görünümüyle siteye aktarılsın; diğer sohbetler de aynı yolla eklenebilsin.
**Yapılanlar:**
- `tools/whatsapp-paket.mjs`: çözülmüş `msgstore.db`'den kaynaktan bağımsız paket üretir (`paket.json` + `kucuk/`). Kişi adresleri pakete girmez (mesaj metninde yazılmış numara metinde kalır).
- `js/sohbet.js` (saf) paketi denetler ve akışı hazırlar; `js/sohbet-ui.js` ekranı çizer: baloncuk, yanıta gitme, tepki, önizleme, arama, tarihe gitme, işlenmemiş belgeler, paket yükleme, sohbet kaldırma.
- Göç 032: `sohbetler` tablosu, `sohbet_mesajlari` için yeni sütunlar ve tetikleyici. `yedek` fonksiyonu yeni tabloyu da yedekler.
- Paket yeniden yüklenince yalnız yeni mesajlar eklenir. Drive'daki dosya sayfanın içindeki belge penceresinde açılır (iPhone dahil; Ayarlar'daki "Belgeler sayfanın içinde açılsın" kurulu olmalı).
- Belge penceresi: İndir (gerçek indirme), Paylaş (destekleyen cihazda), video ve ses. Yalnız Drive'daki eski belgelerde de geçerli. `yedek` fonksiyonunun bileti `mesaj_id` de kabul eder (yalnız sahibin kendi mesajı).
- "Hareket yap" dekontu okuyup formu doldurur; kaydedince dekont arşive bağlanır, mesaj "İşlendi" olur.
- Dekont okuma: Enpara, Yapı Kredi, Kuveyt Türk, Garanti düzenleri ve "15,000.00" yazımı. 620 gerçek dekontluk örnekte tutarı okunan 298'den 616'ya çıktı. `js/okuma.js` okuduğu PDF'i bellekten bırakır.
- `tools/drive-koy.mjs`: paketteki dosyaları Drive Desktop'taki "Muhasebe Yedek" altına kopyalar, Drive kimliklerini `--dosya-listesi` için yazar.
**Kim yazdı:** `js/sohbet.js`, `js/sohbet-ui.js`, CSS, paket aracı, `js/belge-goster.js` ve testleri Antigravity; dekont okuma, bilet, Drive'a koyma aracı, göç, `js/store.js`, birleştirme ve düzeltmeler Claude.
**Dosyalar:** yukarıdakiler, `js/store.js`, `js/ui.js`, `css/style.css`, `supabase/migrations/032_sohbetler.sql`, `tests/sohbet.test.mjs`, `tests/whatsapp-paket.test.mjs`, `tests/rls_032_test.sql`, `docs/SOHBET_MIMARISI.md`, `README.md`, `KURULUM.md`, `docs/MIMARI.md`.
**Doğrulama:** `npm test` 438/438. Deneme modunda 24.152 mesajlık gerçek bir paketle: hepsi yüklendi, ikinci yüklemede hiçbiri çoğalmadı, sayfa sayfa okumada eksik/tekrar yok; masaüstü, telefon genişliği, açık/koyu tema bakıldı. Gerçek dekontla açma, indirme (özeti aslıyla aynı), okuma, kaydetme ve arşive bağlama denendi (dosya Drive yerine yerelden verildi). `tests/rls_032_test.sql` PGlite ile geçti; aynı veritabanına gerçek paketin bütün satırları yazıldı. **Denenmedi:** gerçek Drive dosyası açma, gerçek iPhone.
**Canlı:** göç 032 ve `yedek` fonksiyonu (sürüm 10) yüklendi. Dosyalar Drive klasörüne kopyalandı.
**Açık işler:** Drive yüklemesi bitince `drive-koy.mjs` yeniden (kimlikler), paketi `--dosya-listesi` ile üretip sitede yükleme, kullanıcının betiği web uygulaması olarak dağıtması.

## 2026-12-29 · Dekont ve ekstreler sayfanın içinde açılır
**İstek:** Dekont ve ekstreler, indir dışında tıklanınca sayfanın içinde açılsın (iPhone'da da).
**Neden yeni yol:** Bütün dosyalar kullanıcının kararıyla yalnız Drive'da duruyor (031); site dosyayı Drive'dan kendisi alamıyor, iPhone Drive önizlemesine Google oturumunu vermiyor. Dosyaları siteye geri koymak kullanıcının kararına aykırı olduğu için Drive'daki betik dosyayı siteye verir.
**Yapılanlar:**
- `js/belge-goster.js` (yeni): sayfanın üstünde açılan belge penceresi; PDF pdf.js ile çizilir, resim gösterilir; "İndir" / "Drive'da aç" ve "Kapat" düğmeleri.
- Dekont, ekstre ve ek düğmeleri (`belgeBtn`) artık "Görüntüle" ve "İndir"; Arşiv'e "Görüntüle" eklendi. Kart ekstreleri sayfası, betik kuruluysa Drive'daki PDF'i de sayfada çizer.
- Betik (SURUM 3) `doGet`: web uygulaması olarak yalnız yedek klasöründeki dosyayı, `yedek` fonksiyonunun 5 dakikalık imzalı biletiyle verir. Fonksiyona oturumla çağrılan `bilet` işlemi ve CORS eklendi (yalnız sahip; kayıt okumaz).
- Ayarlar > Google Drive eşitlemesi: "Belgeler sayfanın içinde açılsın" adımları ve adres alanı. `index.html` connect-src'e script.google.com eklendi.
**Dosyalar:** `js/belge-goster.js`, `js/drive-yedek.js`, `js/ekstre-pdf.js`, `js/ui.js`, `css/style.css`, `index.html`, `supabase/functions/yedek/index.ts`, `tests/belge-goster.test.mjs`, `tests/drive-yedek.test.mjs`, `tests/yerel-model.test.mjs`, `KURULUM.md`, `docs/MIMARI.md`.
**Doğrulama:** `npm test` 402/402; bilet → betik → dosya uçtan uca sahte Google ve gerçek fonksiyon koduyla; yanlış imza, süresi geçmiş bilet, başka kullanıcı ve yedek klasörü dışındaki dosya reddedildi. Tarayıcıda ve gerçek Google'da denenmedi.
**Açık işler:** Yayın: önce `yedek` fonksiyonu, sonra site. Kullanıcı kodu yenileyip betiği web uygulaması olarak dağıtmalı ve adresi Ayarlar'a girmeli.

## 2026-12-29 · Ekstre PDF'i iPhone'da açılmıyordu
**İstek:** Kart ekstreleri sayfasında orijinal PDF iPhone'da "Google Hesabınıza erişilemiyor" diyordu.
**Neden:** Yalnız Drive'da duran PDF, sayfanın içinde Drive önizleme çerçevesiyle (iframe) gösteriliyordu. iPhone ve iPad'deki bütün tarayıcılar (hepsi WebKit), Mac'te Safari ve Firefox, başka sitenin içindeki Google'a oturum çerezini göndermez; Drive kullanıcıyı tanımaz. "Drive'da aç" düğmesi 82vh yüksekliğindeki çerçevenin altında kaldığı için telefonda görünmüyordu.
**Yapılanlar:**
- `driveGomulebilir()` tarayıcıya bakar. iPhone, iPad, Safari ve Firefox'ta çerçeve hiç açılmaz; yerine açıklama ve Drive'ı yeni sekmede açan "PDF'i Drive'da aç" bağlantısı çıkar (üst düzey sekmede Google oturumu çalışır).
- Chrome ve Edge'de çerçeve kalır; "Drive'da aç" artık çerçevenin üstünde ve gerçek bir bağlantıdır (açılır pencere engeline takılmaz).
**Dosyalar:** `js/ekstre-pdf.js`, `css/style.css`, `tests/ekstre-pdf.test.mjs`.
**Doğrulama:** `npm test` 398/398; çıktı sahte DOM ile denetlendi. Gerçek iPhone'da ve tarayıcıda denenmedi.
**Açık işler:** PDF'i sayfanın içinde göstermek için dosyanın siteye gelmesi gerekir (Drive'daki Google betiğinin dosyayı vermesi ya da PDF'in sitede de tutulması); yapılmadı.

## 2026-12-29 · Aktarım sekmeleri, masaüstü görünümü, site denetçisi
**İstek:** Aktarım'da ekstre dekont kısmına düşmesin, belgeler türüne göre ayrılsın, sayfadaki hatalar giderilsin; masaüstü teması; yerel asistan siteyi sürekli deneyip hata bulsun.
**Yapılanlar** (parçaları Antigravity yazdı, okunup düzeltildi):
- Aktarım sekmeleri: Yükle, Ekstreler, Dekontlar, Faturalar, Vergi / SGK, Diğer, Tüm kayıtlar. Tür kendiliğinden bulunur (`js/belge-sinif.js`), elle değiştirilebilir. Eski kayıtlar ad, konu ve okunan tutardan ayrılır; canlı kayıt toplu değiştirilmedi.
- Giderilen hatalar: her dosyanın dekont sayılması, tek tip başlık arayan ekstre tanıma, okuma başlayınca kaybolan yükleme mesajı, okuma sürerken kaybolan düzeltmeler, geri alınamayan "İlgisiz", koyu renkte okunmayan asistan cevabı.
- Görünüm seçimi (menünün altında): Standart / Masaüstü ve Otomatik / Açık / Koyu (`js/tema.js`). Seçim tarayıcıda saklanır.
- `tools/site-denetci.mjs`: siteyi uydurma kayıtlarla gezer, hata raporu yazar (`docs/SITE_DENETCISI.md`). Canlıya bağlanmaz, kod değiştirmez.
**Doğrulama:** `npm test` 394/394. Beş uydurma PDF doğru sekmelere düştü. Denetçi üç görünümde 0 hata buldu; kopyaya konan kasıtlı hataları yakaladı. Gerçek banka ekstresiyle ve canlıda denenmedi.
**Açık işler:** Yayın; denetçinin düzenli çalışma kaydı (`--kur`) açılmadı; 34 sayfa bölümünde etiketsiz giriş alanı var.

## 2026-12-29 · Büyük posta yayını ve canlı kontrol
**İstek:** Büyük posta değişikliği canlıya alınsın.
**Yapılanlar:**
- Site, `yedek` (sürüm 8) ve `posta` (sürüm 15) fonksiyonları yüklendi; canlı kopyalar depoyla karşılaştırıldı.
- Yetkisiz istekte gövde okunmadan cevap verilince Supabase bağlantıyı asılı bırakıyordu; gövde artık okunup atılır (`govdeyiBosalt`, Antigravity yazdı).
- Yükleme hatası: ilk denemede iki fonksiyon boş dosyayla yüklendi, yaklaşık 2-3 dakika çalışmadı (14:00 taraması kaçtı). Yüklemeden önce dosyanın boyutu ve içinde `Deno.serve` olduğu denetlenmeli; iki boş dosyayı karşılaştırmak "aynı" der.
**Dosyalar:** `tools/posta-govde.ts`, `supabase/functions/posta/index.ts` (üretildi), `tools/posta-test/buyuk-fntest.mjs`.
**Doğrulama:** `npm test` 386/386. Canlıda 14:10 taraması Gönderilmiş klasörünü 20 Aralık'tan beri ilk kez taradı. 47 MB'lık yetkisiz istek fonksiyona ulaştı (401). Gerçek büyük posta alma/gönderme, planlı gönderim ve posta ekinin Drive'a geçişi canlıda henüz görülmedi.
**Açık işler:** 35 MB üstü dosya için Drive bağlantısı.

## 2026-12-29 · Büyük ekli postalar; posta ekleri Supabase'de durmaz
**İstek:** Çok büyük postaların ekleri gelsin ve gönderilebilsin. Posta ekleri Supabase'de durmasın: posta sunucusundan tarayıcıya gelsin ya da Drive'a aktarılsın.
**Yapılanlar:**
- Gelen: 25 MB üstü posta artık atlanmaz. 10 MB üstü posta parça parça okunur (yazı ve ek listesi; toplam 15 MB'a kadar ek içeriği taranır). Büyük ek tıklanınca akarak iner. Yarıda kesilen büyük posta sonraki taramada yalnız listelenir, kuyruğu tıkamaz.
- Arşive giren posta eki depoya kopyalanmaz: `belgeler.yol` `<kullanıcı>/posta/YYYY/AA/…` biçimindedir ve dosya posta sunucusundan okunur (`belge` işlemi, SHA-256 özeti denetlenir). Drive yedeği de oradan alır; Google betiği değişmedi. Zamanlayıcı gizlisi artık `belge` işlemini de çağırabilir.
- Drive'a geçmemiş ekin tek kopyasını taşıyan posta kalıcı silinemez (telefondan silmeyi engellemez).
- Giden: sınır 20 MB'tan 35 MB'a çıktı (posta sunucusu tek postada 50 MB kabul eder; ek postada üçte bir büyür). 17 MB üstünde "alıcı geri çevirebilir" uyarısı çıkar. Dosyalar base64 yerine ikili paketle gider.
- Taslak ve planlı posta ekleri posta sunucusundaki "Taslak Ekleri" klasöründe durur; gönderilince ya da silinince kalkar.
- Zamanlanmış tarama: pg_net 5 saniyede bağlantıyı kestiği için çalışma yarıda kalıyordu (kayıtlarda EarlyDrop); Gönderilmiş klasörü 20 Aralık'tan beri taranmamıştı, planlı gönderim de aynı turdadır. Fonksiyon artık hemen 202 döner, iş arka planda biter.
**Dosyalar:** `js/posta-parca.js` (yeni; paket ve parça listesini Antigravity yazdı), `js/posta-tarayici.js`, `js/posta-kutu.js`, `js/posta-ui.js`, `js/store.js`, `js/ui.js`, `tools/posta-govde.ts`, `tools/posta-uret.mjs`, `supabase/functions/posta/index.ts` (üretildi), `supabase/functions/yedek/index.ts`, `tests/posta-parca.test.mjs`, `tools/posta-test/buyuk-fntest.mjs` (yeni).
**Doğrulama:** `npm test` 386/386; fonksiyonun tamamı sahte IMAP/SMTP ile (25 MB gelen, 34 MB giden); taslak ve gönderme penceresi deneme modunda 20 MB dosyayla. Canlı deneme sonucu üstteki kayıttadır.
**Açık işler:** 35 MB üstü dosya için Drive bağlantısı yapılmadı.

## 2026-12-29 · Gelen posta özeti ve karantina düzeltmesi
**İstek:** Gelen postalar yalnız okunup listelensin (fatura mı, borç mu), cariye yazılmasın; e-Fatura bildirimleri karantinaya düşmesin; fatura tutarının kaynağı bulunsun.
**Yapılanlar:**
- "Gelen posta özeti" sayfası (Belge ve iletişim): postaları ihtar, tebligat, borç, vergi, fatura, banka, diğer diye ayırır; tutar ve son ödeme önizlemeden okunur. Aynı hatırlatma tek satırdır. Kayıt yazmaz.
- `edmbilisim.com` EDM'nin gerçek adresi olarak tanındı; bildirimleri taklit sayılıp karantinaya alınıyordu.
- Fatura tutarı: bildirim postasında yok. EDM'nin görüntüleme sayfası denendiğinde 503 verdi. Kaynak, EDM'den toplu indirilen dosyanın Faturalar sayfasına yüklenmesidir (hazır).
**Dosyalar:** `js/posta-ozet.js`, `js/posta-ozet-ui.js`, `tests/posta-ozet.test.mjs` (yeni); `js/posta-analiz.js`, `js/ui.js`, `supabase/functions/posta/index.ts` (üretildi), `tests/posta.test.mjs`.
**Doğrulama:** `npm test` 381/381; sayfa deneme modunda uydurma postalarla masaüstü ve 390 px'te denendi. Antigravity zaman aşımına uğradı, yerel model taslağı hatalı olduğu için kullanılmadı.
**Açık işler:** Site yayınlanmadı, posta fonksiyonu canlıya yüklenmedi. Karantinadaki 5 bildirim elle geri alınmalı.

## 2026-12-29 · Önce Antigravity, sonra yerel model: otomatik
**İstek:** İş önce Antigravity'ye yaptırılsın, limiti bitince yerel modelle sürsün; her seferinde ayrıca istemek gerekmesin.
**Yapılanlar:** `tools/yerel-model.mjs` artık varsayılan olarak önce Antigravity'yi dener (`--antigravity` gerekmez, yazılırsa zararı yoktur); `--yerel` yalnız Ollama kullanır. `CLAUDE.md`'deki çalışma kuralı buna göre yazıldı.
**Dosyalar:** `tools/yerel-model.mjs`, `tests/antigravity-koprusu.test.mjs`, `CLAUDE.md`.
**Doğrulama:** `npm test` 341/341 (sahte `agy` ve Ollama ile).
**Açık işler:** Kota bitince ücret çıkıp çıkmadığı doğrulanmadı.

## 2026-12-29 · Kart ekstrelerinde orijinal PDF
**İstek:** Ekstreler kart hareketlerinde bankanın orijinal PDF'iyle görüntülensin.
**Yapılanlar:**
- Kart ekstreleri sayfası PDF varsa onu gösterir; "Sistemdeki kayıt" düğmesi eski görünümü açar. PDF yoksa yükleme uyarısı çıkar. Dönem sayfasına "Görüntüle" eklendi.
- Dosya sitedeyse sayfada çizilir; yalnız Drive'daysa Drive önizlemesi sayfanın içinde açılır (`index.html` `frame-src` yalnız drive.google.com'a izin verir; kullanıcının Google oturumu gerekir).
- Yalnız Drive'da duran ekstre yeniden yüklenince, yüklenen dosyadan okunur. "Fark yok" diye kapanan ekstrenin PDF'i de karta ve döneme bağlanır.
**Dosyalar:** `js/ekstre-pdf.js` (yeni, Antigravity yazdı), `js/ekstre-ui.js`, `js/ui.js`, `index.html`, `css`, `tests/ekstre-pdf.test.mjs` (yeni).
**Doğrulama:** `npm test` 369/369; deneme modunda uydurma PDF ile masaüstü ve 390 px'te denendi. Drive önizlemesi gerçek dosyayla denenmedi.
**Açık işler:** Site yayınlanmadı. Canlıdaki 6 ekstrenin 5'inin PDF'i sistemde yok; yeniden yüklenmeli.

## 2026-12-29 · Ekstre yeniden yüklenince karşılaştırma ve okuma logu
**İstek:** Önceden yüklenmiş kart ekstresi yeniden yüklenince eskisiyle karşılaştırılsın; aynıysa ikinci kez yazılmasın ama yine hatasız okunsun, bilgiler yerine gitsin, yeri olmayan bilgi loga yazılsın. Muhasebe sorumlusuna iki şantiyede cari açılsın.
**Yapılanlar:**
- **Karşılaştırma:** aynı dosya artık okunmadan bırakılmaz. Aynıysa "karşılaştırıldı, fark yok" diye kapanır; içeriği aynı, baytı farklı ikinci dosya saklanmaz. Farklıysa eski ve yeni değer yan yana gösterilir, yalnız eksik kayıtlar işaretli gelir. Okunamayan alan eldeki bilgiyi silmez. Kayıt yine onayla yapılır.
- **Log:** bulunamayan alan, anlaşılamayan satır, sistemde yeri olmayan başlık ve tanınmayan ekstre dosyası Asistan > Geliştirme istekleri'ne yazılır; aynı açık kayıt tekrarlanmaz.
- **Düğme:** eskiden "mükerrer" kalan ekstreler için "Ekstreyi yeniden oku".
- **Hata düzeltmesi:** aynı dosyayı kullanan ikinci satır silinince asıl ekstrenin dosyası da siliniyordu. Adı sonradan düzeltilmiş harcama yeni sanılmaz; uyarılır, işaretsiz gelir.
- **Cari (canlı):** muhasebe sorumlusunun carisi (personel, ön muhasebe) açıldı, iki şantiyenin listesine eklendi. Hareket yazılmadı.
**Dosyalar:** `js/ekstre-fark.js` (yeni), `js/ekstre.js`, `js/aktarim.js`, `js/ui.js`, `tests/ekstre-fark.test.mjs` (yeni), `tests/ekstre.test.mjs`, `tests/aktarim.test.mjs`, `CLAUDE.md`, `docs/MIMARI.md`. Parçaları Antigravity yazdı, Claude denetleyip düzeltti.
**Doğrulama:** `npm test` 361/361. Deneme modunda uydurma PDF ile tarayıcıda: ilk yükleme, aynı dosya, aynı içerik farklı dosya, farklı ekstre, güncelleme ve silme denendi. Gerçek banka PDF'iyle denenmedi.
**Açık işler:** Site yayınlanmadı. Yayından sonra canlıda "mükerrer" bekleyen 2 ekstre "Ekstreyi yeniden oku" ile denenmeli.

## 2026-12-29 · Antigravity köprüsü: yanlış kota uyarısı ve varsayılan model
**İstek:** Gerçek hesapla denemede çıkan iki hata düzeltilsin.
**Yapılanlar:**
- **Kota:** `agy` hata çıktısına kendi günlüğünü de yazıyor; oradaki `quotaProject=` gibi sözler kota hatası sanılıyor, bağlantı hatasında bile Antigravity yarım saat denenmiyordu. Kota artık günlük satırları dışında aranır; öteki hataların gerçek metni gösterilir.
- **Giriş:** `agy` giriş isterse süre dolması beklenmeden Ollama'ya geçilir; giriş adresi ekrana yazılmaz.
- **Model:** `--model` veya `YEREL_MODEL` verilmezse kurulu modellerden seçilir (sıra: `qwen3-coder:30b`, `qwen3.8:27b-mlx`, `qwen3.5:4b`, sonra gömme modeli olmayan ilk model). Önceden kurulu olmayan `qwen3.5:4b` aranıp 404 alınıyordu.
**Dosyalar:** `tools/yerel-model.mjs`, `tests/antigravity-koprusu.test.mjs`, `CLAUDE.md`.
**Doğrulama:** `npm test` komutundaki testler 339/339 (Mac'te Node olmadığı için Antigravity uygulamasının içindeki Node 24 ile). Gerçek `agy` 1.6.5 ve Ollama ile denendi: başarılı cevap, bağlantı hatası ve gerçek kota hatası (`RESOURCE_EXHAUSTED (code 429)`) doğru ayrıldı. Giriş denetimi eklendikten sonra 340/340. Mac'e bağlı bulut oturumunda Ollama'ya geçiş gerçek modelle çalıştı; `agy` orada korumalı alan yüzünden girişe ve Google'a ulaşamıyor, Antigravity işi yerel oturumda yapılır.
**Tamamlandı (2026-12-29):** Mac'e Node kuruldu, kopya güncellendi. Kullanıcının bildirdiğine göre birleşen kodla yerel oturumda cevap Antigravity'den geldi (24 sn).
**Açık işler:** Kota bitince ücret çıkıp çıkmadığı doğrulanmadı.

## 2026-12-29 · Antigravity köprüsü
**İstek:** Bilgisayardaki Antigravity hesabını Claude yönetsin; kotası bitince yerel modelle devam edilsin.
**Yapılanlar:** `tools/yerel-model.mjs`'ye `--antigravity` eklendi. İş önce resmî `agy -p` komutuna verilir; kota biterse (yarım saat yeniden denenmez), takılırsa (varsayılan 300 sn), boş cevap verirse veya kurulu değilse Ollama ile sürer. Boş bir geçici klasörde çalışır, izin sorularını atlayan seçenek verilmez, cevabı depoya yazılmaz.
**Dosyalar:** `tools/yerel-model.mjs`, `tests/antigravity-koprusu.test.mjs`, `CLAUDE.md`.
**Doğrulama:** `npm test` 337/337; sahte `agy` ve sahte Ollama ile denendi. Gerçek hesapla denenmedi.
**Açık işler:** Kullanıcının bilgisayarında `agy` kurulup denenmeli. `agy -p`'nin bazı sürümlerde cevap vermeden takıldığı bildirilmiş (antigravity-cli kayıt 318); gerçek kota hatasının metni görülmedi.

## 2026-12-29 · Dosyalar yalnız Google Drive'da (031)
**İstek:** PDF ve resimler Supabase'de durmasın, yalnız Drive'da dursun. (OneDrive da konuşuldu; Drive kurulu olduğu için seçilmedi. Tek kopya kalacağı kullanıcıya söylendi, kararı yalnız Drive.)
**Yapılanlar:**
- **Ayar:** Ayarlar > Google Drive eşitlemesi > "Yalnız Drive'da sakla". Varsayılan kapalıdır; silmeyi kullanıcı bu düğmeyle başlatır.
- **Güvenli silme:** Drive'daki kopyanın içerik özeti belgeninkiyle aynı değilse, doğrulama aynı çalışmada yapıldıysa veya dosya Aktarım'da okunmadan bekliyorsa siteden silinmez. Satır önce işaretlenir, dosya sonra silinir.
- **Site:** Drive'daki dosya "İndir" ile Drive'da açılır. Tam yedek, yalnız Drive'daki dosyaları içermez ve bunu sorar. Drive'da kaybolan dosya her eşitlemede hata olarak bildirilir.
- **Hata düzeltmesi:** kurulum kodu hazırlandıktan sonra Ayarlar'a dönülünce sayfa açılmıyordu.
**Dosyalar:** `js/drive-yedek.js`, `js/ui.js`, `js/store.js`, `js/sirket.js`, `supabase/functions/yedek/index.ts`, `supabase/migrations/031_yalniz_drive.sql`, `tests/drive-yedek.test.mjs`, `tests/rls_031_test.sql`, `KURULUM.md`, `docs/MIMARI.md`.
**Doğrulama:** `npm test` 331/331; `rls_031_test.sql` yerel PostgreSQL 16'da geçti; Ayarlar ekranı 390 px'te denendi. Gerçek Drive ile denenmedi.
**Canlı (2026-12-29):** 031 uygulandı (51 belge yerinde), `yedek` yüklendi, site yayınlandı. Ayar kapalıdır; dosya silinmedi. Yeni betik 51 dosyanın 51'ini içeriğiyle doğruladı. Kullanıcının kararıyla kural gevşetildi: Aktarım'da onay bekleyen ama okunmuş dosya (46) da siteden kalkar, okunmamış olan (3) kalır. Sonra yine kullanıcının isteğiyle bir günlük bekleme kaldırıldı: doğrulamadan sonraki ilk çalışmada silinir.
**Tamamlandı (2026-12-29):** kullanıcı ayarı açtı ve betiği çalıştırdı; 48 dosya siteden kalktı, okunmamış 3 dosya duruyor. 51 belgenin Drive'daki yeri canlı Drive listesiyle karşılaştırıldı.
**Açık işler:** Okunmamış 3 dosya Aktarım'da okununca sonraki çalışmada kalkar. Saatlik çalışmanın kendiliğinden sürdüğü ertesi gün denetlenmeli.

## 2026-12-28 · Google Drive eşitlemesi (030)
**İstek:** Siteye eklenen her şey ve yedekler Google Drive'da da olsun; ekleme, değişiklik ve silme oraya yansısın. Google E-Tablo'lu bir sistem de olabilir, hangisi iyiyse o yapılsın.
**Karar:** Asıl kayıt sitede kalır (kuruş hesabı, tekillik, kapanmış ay koruması, silinenleri geri alma orada). Drive tek yönlü kopyadır; E-Tablo okunur görünüm verir. E-Tablo asıl kayıt yapılmaz, iki yönlü eşitleme yapılmaz.
**Yapılanlar:**
- **Betik (`js/drive-yedek.js`):** kullanıcının Google hesabında saatte bir çalışır. "Muhasebe Yedek" klasörüne günlük kayıt dosyası, arşiv dosyaları ve okunur E-Tablo yazar. Sitede silinen dosya "Silinenler"e taşınır; dosyaların yarısından çoğu birden kaybolmuş görünürse hiçbir şey taşınmaz.
- **`yedek` fonksiyonu:** kayıtları yalnız okur; tek yazdığı son yedeğin tarihidir. 256 bit anahtar ister, sitede yalnız özeti durur.
- **Veritabanı (030):** `yedek_izleri`, değişiklik yoksa hiçbir şey indirilmemesini sağlar (ücretsiz veri kotası için). Yalnız sunucu çağırabilir.
- **Ekran:** Ayarlar > Google Drive eşitlemesi: kurulum kodu, son eşitleme, yenileme ve kapatma.
**Dosyalar:** `js/drive-yedek.js`, `js/ui.js`, `js/sirket.js`, `supabase/functions/yedek/index.ts`, `supabase/migrations/030_drive_yedek.sql`, `tests/drive-yedek.test.mjs`, `tests/rls_030_test.sql`, `KURULUM.md`, `docs/MIMARI.md`.
**Doğrulama:** `npm test` 329/329 (betik ve fonksiyon sahte Google ve sahte veritabanıyla uçtan uca); `rls_030_test.sql` yerel PostgreSQL 16'da geçti; Ayarlar ekranı 390 px'te denendi. Gerçek Google hesabında henüz çalıştırılmadı.
**Canlı (2026-12-29):** 030 uygulandı, `yedek` yüklendi (JWT doğrulaması kapalı). Geçici anahtarla denendi, sonra anahtar silindi: anahtarsız ve yanlış anahtarlı istek 401 alıyor, kayıtlar ve dosya bağlantıları geliyor. Bu deneme bir hatayı yakaladı: adında yan yana iki nokta olan dosyalar reddediliyordu; düzeltildi, teste eklendi.
**İlk çalışma (2026-12-29):** 1614 kayıt ve 51 dosyanın 50'si gitti. Adında boşluk ve parantez olan bir PDF'i sunucu tam gönderdiği hâlde Google eksik aldı (iki denemede de, sebebi bulunamadı). Betiğe ikinci yol eklendi: boyutu tutmayan dosya `yedek` fonksiyonundan base64 olarak alınır (`islem: 'dosya'`).
**Tamamlandı (2026-12-29):** yeni kodla ikinci yol çalıştı; 1614 kayıt ve 51 dosyanın tamamı Drive'da, klasör yalnız sahibine açık.
**Açık işler:** Saatlik çalışmanın kendiliğinden sürdüğü ertesi gün `ayarlar.drive_yedek_durum` tarihinden denetlenmeli. Betik değişirse kullanıcı kodu yeniden yapıştırır.

## 2026-12-28 · Banka düzeninde kart ekstresi ve dönem zinciri
**İstek:** Bir Yapı Kredi kartının altı aylık ekstresi dönemlerine yerleşsin, dönemler birbirine bağlansın; kart ve dönem seçilince site bankanınki gibi ekstre üretsin; limit, asgari oran ve faiz gözden geçirilsin.
**Yapılanlar:**
- **Ekstre üretimi (`js/ekstre-uret.js`, `js/ekstre-ui.js`):** "Kart ekstreleri" sayfası. Kayıtlı dönemde bankanın rakamları, kayıtsız dönemde hesaplanan ekstre; önceki/sonraki dönem geçişi, yazdırma, bankayla alan alan karşılaştırma. Banka logosu ve sicil bilgisi yoktur, altında "banka belgesi değildir" yazar.
- **Zincir:** dönem borcu = önceki borç + harcama + taksit + faiz + ücret − iade − ödeme. Yüklenen ekstrenin önceki borcu, önceki dönemin borcuyla uyuşmazsa uyarı çıkar.
- **Ekstre okuma (`js/ekstre.js`):** ekstrenin özet alanları ve satırları `ekstreler.ek.banka` içinde saklanır; ad, adres, müşteri ve kart numarası saklanmaz.
- **Hesap kuralları (`js/engine.js`), gerçek ekstrelerle kuruşu kuruşuna doğrulandı:** kesim→son ödeme ve son ödeme→sonraki kesim faizi ayrı yuvarlanır; yeni oran kendi gününde başlar; KKDF ve BSMV dönem ve gecikme faizi için ayrı hesaplanır; gecikme faizi ödenmeyen asgarinin yalnız faiz işleyen kısmına uygulanır; iade tarihinden itibaren bakiyeyi düşürür; cumartesiye gelen kesim pazara kayar (kart ayarı); nakit limiti limitin dörtte biridir. İki eski testin beklenen değeri bu yüzden değişti.
- **Asgari oran:** `ASGARI_KADEMELERI` tarihe ve limite göredir (BDDK 11581 ve 11605).
- **Kart ayarı:** cumartesi kesimi, yıllık ücret ve ayı. Harcama formunda taksit sayısı. İade satırları aktarımda seçili gelir.
**Dosyalar:** `js/ekstre-uret.js`, `js/ekstre-ui.js`, `js/ekstre.js`, `js/engine.js`, `js/ui.js`, `css/style.css`, `supabase/functions/bildirim/index.ts`, `tests/ekstre-uret.test.mjs`, `tests/engine.test.mjs`, `README.md`, beceriler (`germba-muhasebe`, `mevzuat-guncelleme`).
**Doğrulama:** `npm test` 320/320. Deneme modunda altı gerçek PDF sitenin ekranından yüklendi; ilk dönem başlangıçtır, sonraki beş dönemin hesabı bankayla kuruşu kuruşuna aynı. Yazdırma tek sayfa, 390 px'te taşma yok, JS hatası yok.
**Canlı (2026-12-28):** kullanıcının isteğiyle altı dönem, ödemeler ve harcamalar yazıldı; hiçbir kayıt silinmedi, var olan satırlar ikinci kez yazılmadı. Kartın son ödeme kaydırma, ödeme günü faizi, cumartesi kesimi ve yıllık ücret ayarı ekstreye göre düzeltildi. Geri okunan kayıtlarla zincir yeniden hesaplandı, tutuyor. Veritabanı göçü yok.
**Yayın (2026-12-28):** `main` ile birleştirildi; canlı adresteki dosyalar depoyla aynı, giriş ekranı hatasız. `bildirim` fonksiyonu yüklendi: canlı metin depoyla birebir aynı, parolasız istek 401 alıyor. Canlı kart bilgileriyle 16 günlük deneme çalıştırıldı, mesajlar eski sürümle aynı. Girişten sonraki ekranlar canlıda denenmedi.
**Açık işler:** BDDK 11605'in yürürlük günü (kodda 2026-11-20) resmî metinden doğrulanmadı; limiti 100.000 TL üstü kartların ilk ekstresiyle karşılaştırılmalı. Harcamaların bir kısmında Germba/kişisel seçimi yapılmadı. Yıllık ücret bankanın tarifesindeki üst sınırdır. Yeni kazanılacak puan hesaplanmaz. Ekstre okuma ve hesap yalnız Yapı Kredi ile doğrulandı.

## 2026-12-28 · Girişte şirket ve dönem seçimi (029)
**İstek:** Siteye girince önce şirket ve dönem seçilsin, site öyle açılsın. Kararlar: şirketlerin defterleri tamamen ayrı, dönem takvim yılı, eski yılların kalanı "devir" olarak gelsin.
**Yapılanlar:**
- **Veritabanı (029):** `sirketler` tablosu; ortak olanlar dışındaki bütün tablolara `sirket_id`. Var olan kayıtlar varsayılan şirkete yazılır; satırlar güncellenmediği için tetikleyici ve işlem günlüğü çalışmaz. `sirket_doldur` tetikleyicisi şirketi bağlı kayıttan bulur, iki şirketin kaydını birbirine bağlatmaz. Tekillik kuralları şirket içine alındı. Yedekten geri yükleme şirketleri de yükler.
- **Şirket (`js/sirket.js`, `js/store.js`):** bütün okuma ve ekleme seçili şirkete süzülür. Ayarlar şirket başınadır, tatil ve bildirim gibi birkaçı ortaktır. Yedek bütün şirketleri içerir. Posta yalnız varsayılan şirkettedir.
- **Dönem (`js/donem.js`):** cari listesi ve cari defteri seçili yılı gösterir, önceki yılların kalanı ilk satırda devirdir (kaydedilmez, her açılışta hesaplanır). Fatura, vergi, çek, tesellüm, para hareketi ve ortak gider yıla göre süzülür; kapanmamış eski kayıt yeni yılda da görünür. Ay seçilen sayfalar o yıldan başlar. Panel, nakit, borç yaşı, bütçe gibi sayfalar bütün yılları kapsar. Listelerde "Bütün yılları göster" düğmesi var.
- **Ekran (`js/ui.js`):** girişte "Şirket ve dönem"; menünün üstünde şirket · yıl ve "Değiştir". Aynı sekmede yenileyince sorulmaz. Ayarlar'da şirketin adı değişir.
- **Asistan fonksiyonu:** seçili şirketin kayıtlarına bakar; sabah denetimi her şirket için ayrı gider.
**Dosyalar:** `supabase/migrations/029_sirket.sql`, `js/donem.js`, `js/sirket.js`, `js/store.js`, `js/ui.js`, `js/defter.js`, `js/defter-ui.js`, `js/cari.js`, `js/finans-hesap.js`, `js/aktarim.js`, `js/yonetim-ui.js`, `js/musavir-ui.js`, `js/patron-ui.js`, `js/personel-ui.js`, `css/style.css`, `tools/asistan-govde.ts`, `supabase/functions/asistan/index.ts`, `tests/donem.test.mjs`, `tests/sirket.test.mjs`, `tests/rls_029_test.sql`.
**Doğrulama:** `npm test` 307/307; `rls_029_test.sql` yerel PostgreSQL 16'da geçti (göç iki kez, günlükte gürültü yok, şirketler karışmıyor, yabancı görmüyor); deneme modunda iki şirket ve iki yılla bütün menü sayfaları hatasız açıldı, 390 px'te taşma yok; sahte sunucuyla canlı yolun istekleri şirkete süzülüyor, 029 çalıştırılmamışken site eskisi gibi açılıyor.
**Yayın sırası:** tam yedek → 029 → PR birleştirme → `asistan` fonksiyonu.
**Canlı (2026-12-28):** kullanıcının onayı ve tam yedeğiyle 029 çalıştırıldı; bütün tabloların içerik özeti öncesiyle aynı, işlem günlüğüne satır yazılmadı, geri alınan denemede iki şirketin kaydı birbirine bağlanamadı.
**Açık işler:** `asistan` fonksiyonu birleştirmeden sonra yüklenir. `bildirim` fonksiyonu bütün şirketlerin kartlarını tek mesajda hatırlatır.

## 2026-12-28 · Yeni ad ve adres: muhasebe-otomasyonu, muhasebe.fettahpolat.dev
**İstek:** Proje GitHub'da ve Supabase'de "muhasebe otomasyonu" adını alsın; site alt alan adından açılsın.
**Yapılanlar:** `CNAME` eklendi (GitHub Pages özel alan adı). `asistan` fonksiyonu yeni adrese de izin verir, eski adresler durur. `posta` her adresi yansıttığı için değişmedi. Belgeler güncellendi. Tarayıcıdaki deneme kaydının adları (`ekstre-takip-deneme`, `ekstre-takip-dosyalar`) ve Supabase bağlantısı bilerek aynı kaldı.
**Geçiş sırası:** Supabase Auth yönlendirme listesi ve `asistan` izni → Cloudflare DNS `CNAME muhasebe → fettahpolat.github.io` (gri bulut) → bu değişikliğin birleştirilmesi → adres ve HTTPS'in görülmesi → GitHub deposunun adı `muhasebe-otomasyonu` → portfolyo bağlantıları. Depo adı adresten önce değişirse eski site adresi açılmaz.
**Geri dönüş:** `CNAME` silinir, depo adı geri alınır, DNS kaydı kaldırılır.
**Dosyalar:** `CNAME`, `tools/asistan-govde.ts`, `supabase/functions/asistan/index.ts`, `CLAUDE.md`, `KURULUM.md`.
**Doğrulama:** `npm test` 296/296, `node tools/yayin-kontrol.mjs` geçti. Canlıda (2026-12-28): giriş ekranı yeni adreste açılıyor, HTTPS zorunlu, eski `/ekstre-takip/` yolu yönleniyor, `asistan` yeni adrese izin veriyor (`PANEL_ADRESI`), depo ve Supabase adı değişti, portfolyo güncel. Girişten sonraki ekranlar yeni adreste denenmedi.
**Açık işler:** `asistan` fonksiyonunun kodu bir sonraki değişiklikte yüklenir (izin şimdilik `PANEL_ADRESI` ile). Asistanın yerel model ayarı tarayıcıda adrese bağlıdır, yeni adreste bir kez yeniden girilir; Mac'te `OLLAMA_ORIGINS` yeni adresle yeniden ayarlanır.

## 2026-12-28 · Toplu kart ve ek hesap durum tablosu ve PDF/Excel aktarımı
**İstek:** Bankalara göre gruplanmış toplu hesap kesimi ve kalan tablosunu (ortak limit, kalan limit, ayrı ek hesap satırı, ödenmeyen/toplam asgari, açıklama, vizyon, güncelleme tarihi) siteye ekran olarak eklemek ve PDF / Excel'den tek onayla içeri aktarabilmek; varsayılan kullanım türü bireysel.
**Yapılanlar:**
- **Saf çekirdek (`js/kart-durum.js`):** Koordinatlı PDF metin çözümleme (`durumPdfOku`, eksik sütun başlığını öğrenme ve birleşik hücreleri doğru karta/ek hesaba bağlama), Excel/TSV çözümleme (`durumTabloCoz`), mükerrer oluşturmayan aktarım planı (`durumAktarPlani`), ortak limiti tek kez toplayan durum tablosu (`kartDurumTablosu`) ve çift sayım yapmayan nakit akışı beslemesi (`durumNakitKalemleri`). `js/okuma.js` içine `pdfParcalari`, `js/ekstre.js` banka listesine `TOM Bank` eklendi.
- **Ekran ve aktarım (`js/kart-durum-ui.js`, `css/style.css`):** Para > Kartlar ve hesaplar sayfasına varsayılan `Toplu durum (kesim ve kalan)` görünümü (banka ve ortak limit gruplarına göre birleşik hücreler, ayrı ek hesap satırı, tıklayıp hücre içi düzenleme, formüllü tutar, bireysel/ticari tek tık değiştirme, `.xlsx` indirme, yazdırma) ve PDF / Excel / kopyala-yapıştır toplu aktarım önizlemesi (toplam asgari doğrulaması, toplu ve satır bazlı bireysel/ticari seçimi, isteğe bağlı ek hesap açılış hareketi).
- **Veritabanı değişikliği yok:** Durum notları mevcut `hesaplar.ayarlar` alanında, ortak kalan limitler `ayarlar` (`kart_durum_gruplari`) ve banka sırası (`kart_durum_sirasi`) içinde tutulur. `hesapForm` mevcut `ayarlar` anahtarlarını korur ve `vizyon` alanı eklendi. Panel özeti ve nakit akışı ekstresi henüz girilmemiş asgarileri ve ek hesap tahminlerini içerir. Aktarım sayfasına düşen durum listesi PDF'leri doğru ekrana yönlendirilir.
**Dosyalar:** `js/kart-durum.js`, `js/kart-durum-ui.js`, `js/okuma.js`, `js/ekstre.js`, `js/ui.js`, `css/style.css`, `tests/kart-durum.test.mjs`, `README.md`, `.claude/skills/germba-muhasebe/SKILL.md`.
**Doğrulama:** `npm test` 296/296; `node tools/yayin-kontrol.mjs` geçti (0 hata); deneme modunda (boş config kopyası) tarayıcıda gerçek durum listesi PDF aktarımı, toplam asgari eşleşmesi, kayıt sonrası birleşik tablo, hücre içi düzenleme (Esc iptal), Panel ve Nakit akışı tutarlılığı, tekrar yüklemede 0 yeni / tam güncelleme (mükerrer yok), 390 px telefon genişliğinde taşma olmaması ve konsolda JS hatası olmaması denendi, hatasız geçti. Veritabanı değişikliği yok.
**Açık işler:** Kullanıcı onayından sonra dal `main` ile birleştirilecek.

## 2026-12-26 · Alt taşeron (028)
**İstek:** Götürü çalışan taşeronun altında kendi ekibi olan ikinci bir taşeron var; site buna göre geliştirilsin.
**Yapılanlar:**
- `cariler.ust_cari_id` (kimin alt taşeronu) ve `cari_hareketleri` / `hakedisler` / `bordro.alt_cari_id` (satır kimin için). Satır her zaman ana taşeronun carisindedir; aynı tutar iki cariye yazılmaz. Tek kat: alt taşeronun alt taşeronu olmaz (tetikleyici denetler).
- Hakediş ve asgari tetikleyicileri alt taşeronu cariye taşır.
- Cari defterinde "Alt taşeron" sütunu ve "Alt taşeron dağılımı" tablosu; Excel çıktısında sütun. Alt taşeronun sayfasında ana taşeronun defterine geçiş.
- Cari bilgilerinde "Kimin alt taşeronu" alanı; cari sayfasındaki hakediş ve asgari formunda "Kimin için". Alt taşeron adına formdan girilen ödeme, hakediş ve asgari ana taşeronun carisine yönlenir.
**Dosyalar:** `supabase/migrations/028_alt_taseron.sql`, `js/defter.js`, `js/defter-ui.js`, `js/izgara.js`, `js/store.js`, `js/ui.js`, `tests/defter.test.mjs`, `tests/rls_028_test.sql`.
**Doğrulama:** `npm test` 291/291; `rls_028_test.sql` yerel PostgreSQL'de geçti; deneme modunda alt taşeron bağlama, sütuna yazma ve 390 px genişlik denendi. 028 canlı veritabanına uygulandı.
**Açık işler:** Arayüz yayınlanmadı (dal `main` ile birleşince canlıya geçer). Asistanın tablo tarifine yeni alanlar eklenmedi. Yerel model kullanılamadı: bilgisayar bağlı değildi.

## 2026-12-25 · Kredi kartı ortak limit düzeltmeleri
**İstek:** Bir banka için ortak limit grubu açılmış, ama o bankanın kartı eklenirken ortak limit gelmiyor; kredi kartı sorunlarının hepsine bakılsın.
**Bulunan sorunlar ve yapılanlar:**
- Kart formunda grup elle seçilmedikçe "Yok" kalıyordu. Artık banka yazılınca o bankanın ortak limit grubu kendiliğinden seçilir (bankada tek grup varsa). Grup seçiliyse kartın kendi limit alanı kapanır, grubun bugünkü limiti formda yazar. Başka bankanın grubu seçilirse kayıt engellenir; grupsuz kartta limit zorunlu.
- Banka adları farklı yazımlarda eşleşmiyordu ("Yapı Kredi", "YAPI KREDİ", "Yapı ve Kredi Bankası A.Ş."). `E.bankaAnahtar` / `E.grupBul` (engine.js) eklendi.
- Ekstre PDF'inden yeni kart oluşturulunca gruba bağlanmıyordu: artık bankanın grubuna bağlanır.
- Kart listesindeki Limit sütunu gruplu kartta kartın boş limitini (0) gösteriyordu: artık grubun limiti ve "(ortak)" yazar.
- `etkinLimit`: kesim tarihi grubun ilk limit satırından önceyse ve kartın kendi limiti boşsa limit 0 sayılıyordu (asgari %20 öneriliyordu). Artık grubun ilk limiti kullanılır.
- Ekstre PDF'indeki limit, gruplu kartta hiç karşılaştırılmıyordu: artık grubun kesim tarihindeki limitiyle karşılaştırılır, farklıysa gruba o tarihli limit satırı eklemek önerilir.
- Grup sayfası: bugünkü ortak limit yazılır; bankanın gruba bağlı olmayan kartları listelenir, "Gruba ekle" ile tek tıkla bağlanır (grup açılmadan önce eklenmiş kartlar için).
- Bu dal en güncel `main` ile birleştirildi (günlükteki çakışma iki taraf korunarak çözüldü). Dalın eski asistan CORS değişikliği geri alındı: `main`'deki asistan canlıda yüklü ve çalışıyor, bu PR asistanı yeniden yükletmesin.
**Dosyalar:** `js/engine.js`, `js/ekstre.js`, `js/ui.js`, `tests/v2.test.mjs`, `tests/ekstre.test.mjs`, `.claude/skills/germba-muhasebe/SKILL.md`.
**Doğrulama:** `npm test` 290/290. Deneme modunda (boş config kopyası) tarayıcıda: grup açma, limit satırı, yeni kartta grubun kendiliğinden seçilmesi, listede "250.000,00 (ortak)", eski kartın "Gruba ekle" ile bağlanması; sayfa hatası yok. Veritabanı değişikliği yok.
**Açık işler:** Canlı sitede grup açılmadan önce eklenmiş kartları grup sayfasındaki "Gruba ekle" ile bağlamak (kullanıcı). Yerel model (Ollama) bu işte kullanılamadı: bilgisayar bağlı değildi.

## 2026-12-22 · Yerel modellerle (Ollama) orkestratör çalışma düzeni
**İstek:** Claude orkestratör gibi çalışsın, projeyi geliştirmek için işleri yerel modellere (kullanıcının bilgisayarındaki Ollama) versin.

**Yapılanlar:** `tools/yerel-model.mjs`: görev dosyası ve ilgili dosyalarla Ollama'nın `/api/chat` ucuna istek atar, proje kurallarını sistem metni olarak verir, cevabı dosyaya yazar; `--liste` ile modelleri gösterir, Ollama kapalıysa sade hata verir. `CLAUDE.md`'ye çalışma kuralı eklendi.

**Doğrulama:** Sahte Ollama sunucusuyla `--liste` ve görev çalıştırma denendi; Ollama yokken hata iletisi kontrol edildi. Gerçek modelle denenmedi (bulut oturumunda kullanıcının bilgisayarı bağlı değil).

**Önceki işin durumu:** Posta fonksiyonu v10 doğru kodla yüklendi; tarayıcı istekleri 200, zamanlayıcı taraması çalışıyor (gönderilmiş klasöründen 124 posta alındı).

**İlk gerçek deneme (bilgisayar bağlandı):** Kurulu modeller `llama3` (8B) ve `qwen3.5:4b`, ekran kartı GTX 1080 Ti (11 GB). Görev: `adresGecerli` ve `boyutYaz` için test yazmak.
- qwen3.5:4b (28 sn): fonksiyon adını yanlış yazdı (`adresGerci`), import hatalı, parantez hataları, `trim()` davranışını yanlış anladı. Hatalar geri bildirimle verildi; ikinci turda "düzelttim" dedi ama düzeltmedi.
- llama3 8B (35 sn): adı ve parantezin bir kısmını düzeltti, import hâlâ hatalı; `boyutYaz(500)` için yanlış beklenti ekledi.
- Son hali Claude düzeltti: `tests/posta-yardimci.test.mjs` (2 test). `npm test` 198 geçti.
- Sonuç: bu küçük modeller ancak taslak yazabiliyor; her çıktı Claude denetiminden ve testten geçmeli. Kod için daha uygun bir model (ör. 11 GB karta sığan qwen2.5-coder:14b) önerildi; indirme kullanıcının onayına bağlı.

**Açık işler:** Asistan fonksiyonu hâlâ eski sürüm (v9); CORS düzeltmesi için güncellenmeli.

## 2026-12-19 · Posta ve asistan: "fonksiyon bulunamadı" hatası (CORS)
**İstek:** Posta fonksiyonu güncellendikten sonra "İçerik getirilemedi: posta fonksiyonu Supabase'de bulunamadı veya kurulmamış" hatası.

**Teşhis:** Fonksiyon kurulu (posta v8). Supabase kayıtlarında tarayıcıdan yalnız ön kontrol (OPTIONS, 204) istekleri var, ardından gelmesi gereken POST hiç yok (asistanda da aynı). Yani tarayıcı CORS cevabını kabul etmeyip isteği göndermiyor; `S.fonksiyon` bu "Failed to send" hatasını "bulunamadı" diye gösteriyor. `https://fettahpolat.github.io` kaynağıyla yapılan deneme (curl ve aynı adresi taklit eden Playwright) doğru cevap aldı; demek ki kullanıcının tarayıcısı farklı bir kaynak (adres) veya farklı başlık gönderiyor.

**Yapılanlar:** `tools/posta-govde.ts`, `tools/asistan-govde.ts`: CORS istek yapan kaynağı yansıtır, istenen başlıkları kabul eder, ön kontrol 10 dakika önbelleğe alınır. Yetki değişmedi: istek yine sistem sahibinin oturum anahtarı (JWT) veya zamanlayıcı gizlisi olmadan çalışmaz. `node tools/posta-uret.mjs`, `node tools/asistan-uret.mjs` ile fonksiyonlar yeniden üretildi.

**Doğrulama:** `npm test` 196 geçti; `kutu-fntest.mjs` HEPSİ GEÇTİ.

**Açık işler:** `posta` ve `asistan` fonksiyonları Supabase panelinden yeni `index.ts` ile Deploy edilmeli. Zamanlayıcının 10:00'daki posta çağrıları 503 dönmüş; deploy sonrası tarama kayıtları izlenmeli.
## 2026-12-25 · KDV tevkifatı alt sınırı ve KDV 2 günü
**İstek:** İki noktayı düzelt (12.000 TL tevkifat alt sınırı, KDV 2 günü).

**Yapılanlar:**
- Yapı denetim faturasında, firmanın o şantiyedeki KDV dahil toplamı yılın sınırını (2025: 9.900, 2026: 12.000) aşmıyorsa tevkifat uyarısı verilmez. Bölünmüş faturalar toplanır; tutarı okunmamış fatura varsa uyarı susmaz. Yapım işi kuralı (5 milyon) aynı.
- KDV 2 günü değişmedi: GİB'in tablosu da ayın 25'ini gösteriyor.
- Taslağı yerel model yazdı; toplamı yıllara böldüğü ve boş tutarı sıfır saydığı için düzeltildi.

**Dosyalar:** `js/resmi.js`, `js/resmi-ui.js`, `tests/resmi.test.mjs`, `supabase/functions/asistan/index.ts` (üretildi), `docs/SANTIYE_MUHASEBE_ARASTIRMASI.md`, `.claude/skills/mevzuat-guncelleme/SKILL.md`.

**Doğrulama:** `npm test` geçti. Alt sınır iki meslek kaynağından doğrulandı; tebliğ metni (mevzuat.gov.tr) açılamadı. Kaynaklar yapı denetimi adıyla anmıyor, genel kural uygulandı.

**Açık işler / sonraki adımlar:** Asistan fonksiyonunun yeni hali üretildi ama **canlıya yüklenmedi** (canlıda v15): sabah raporu yapı denetim faturasında eski kuralı kullanır, şu an böyle fatura yok. 2027 rakamlarıyla birlikte yüklenecek, Verify JWT kapalı. 2027 sınırı ilan edilince eklenecek; o zamana kadar 2026 sınırı kullanılır. Mali müşavire sorulacak: yapı denetimde taksitli faturalar tek iş mi sayılır?

## 2026-12-25 · Asistan: yerel model ve çevrimiçi model
**İstek:** Ücretli API yerine yerel modellerle çalışsın; altyapı hem yerel hem çevrimiçi yapıları desteklesin.

**Yapılanlar:**
- Asistan sayfasında "Cevabı kim versin?" seçimi. Varsayılan bu bilgisayardaki Ollama; tarayıcı doğrudan bağlanır.
- Çevrimiçi yolda Claude'un yanına OpenAI uyumlu servis desteği.
- Bakiye ve toplamları model değil kod hesaplar (`cari_durumu`, `tutar_toplami`).
- Dönüştürücünün taslağını yerel model yazdı; araç sonuçlarını ve sistem kurallarını düşürdüğü için yeniden yazıldı.

**Dosyalar:** `js/yerel-model.js` (yeni), `js/asistan.js`, `js/cari.js`, `js/store.js`, `js/ui.js`, `index.html`, `tools/asistan-govde.ts`, `supabase/functions/asistan/index.ts` (üretildi), `tests/yerel-model.test.mjs`, `tests/asistan.test.mjs`, `KURULUM.md`, `docs/MIMARI.md`.

**Doğrulama:** `npm test` geçti. Tarayıcıda sahte model sunucusuyla izin yok, bağlanma, soru, cevap ve telefon genişliği denendi. Gerçek üç yerel model aynı araç yapısıyla ve uydurma rakamlarla ayrıca denendi; araç ve rakamlar doğruydu, biri bir soruda boş cevap verdi. Ollama'da siteye izin verildi (yabancı site reddediliyor); canlı sitede kullanıcı "Bağlı" yazısını gördü. Canlı kayıtlarla soru-cevap henüz doğrulanmadı.

**Açık işler / sonraki adımlar:** Asistan fonksiyonu canlıya yüklendi (v15, depodakiyle aynı; girişsiz istek reddediliyor). İlk sabah raporu ve OpenAI uyumlu servis canlıda henüz denenmedi. Telefondan yerel modele erişim yok.

## 2026-12-25 · Hakediş uyarıları (denetim kuralları 35-37)
**İstek:** "Uyarıları ekle."

**Yapılanlar:** Günlük denetim üç durumu sorar: hakediş toplamı sözleşme bedelini aştı, aynı metraj iki kez yazılmış olabilir, birim fiyat değişmiş. Son ikisi yalnız son 60 günün kayıtlarına bakar. Bedeli eksik, bitmiş veya iptal sözleşmede aşım uyarısı verilmez. Yerel modelin taslağı kuruşu TL ile karşılaştırdığı ve Türkçe harfleri yanlış çevirdiği için yeniden yazıldı.

**Dosyalar:** `js/denetim.js`, `tests/denetim.test.mjs`, `supabase/functions/asistan/index.ts` (üretildi), `docs/TASARIM.md`, `.claude/skills/hakedis-kontrol/SKILL.md`.

**Doğrulama:** `npm test` 277 test geçti; deneme modunda tarayıcıda görüldü.

**Açık işler / sonraki adımlar:** Asistan fonksiyonu sonradan yüklendi (v15); 35-37. kurallar sabah raporuna da girer. Ay kapanışı listesi bankayı saymıyor. Malzeme ve ceza kesintisi için alan yok.

## 2026-12-25 · İki yeni beceri: ay kapanışı ve hakediş kontrolü
**İstek:** "Becerileri yaz."

**Yapılanlar:**
- **ay-kapanisi:** kapanış sırası, banka ile cari karşılaştırma sorgusu, mutabakat farkını bulma yolları.
- **hakedis-kontrol:** ödeme öncesi 9 kontrol; sözleşme aşımı, tekrar eden metraj ve değişen birim fiyat sorgusu.
- Konu listesi yerel modelden alındı; verdiği örnekler ve KDV oranı yanlış olduğu için metin yeniden yazıldı.

**Dosyalar:** `.claude/skills/ay-kapanisi/SKILL.md`, `.claude/skills/hakedis-kontrol/SKILL.md`, `CLAUDE.md`.

**Doğrulama:** Sorgular yerel PostgreSQL'de bilerek hatalı ve doğru uydurma kayıtlarla denendi; yalnız hatalılar çıktı. `npm test` 276 test geçti.

**Açık işler / sonraki adımlar:** Site sözleşme aşımı, tekrar eden metraj ve birim fiyat değişimi için kendiliğinden uyarmıyor; günlük denetime eklenebilir. Ay kapanışı listesi bankayı saymıyor. Malzeme ve ceza kesintisi için alan yok.

## 2026-12-25 · 2027 resmi rakamları
**İstek:** "2027'yi araştır."

**Yapılanlar:** 1 Ocak 2027 kart borcu dilimleri (40.000 / 200.000 TL) eklendi; Aralık ekstreleri eski dilimle hesaplanmaya devam eder. Nakit sınırı ve yapım tevkifatında değişiklik bulunamadı. Vergi cezası ilan edilmediği, ücret cezasında kaynaklar ayrıldığı için ikisi değiştirilmedi. Tablo ve kaynaklar `docs/SANTIYE_MUHASEBE_ARASTIRMASI.md` içinde.

**Dosyalar:** `js/engine.js`, `tests/engine.test.mjs`, `docs/SANTIYE_MUHASEBE_ARASTIRMASI.md`.

**Doğrulama:** `npm test` 276 test geçti; `tools/yayin-kontrol.mjs` geçti.

**Açık işler / sonraki adımlar:** Ocak başında ceza tutarları (VUK tebliği, Çalışma Bakanlığı tablosu), yapı denetim tevkifatı, KDV oranları ve beyan günleri kontrol edilip `MEVZUAT` güncellenecek.

## 2026-12-25 · İki yeni beceri: mevzuat güncelleme ve yayın kontrolü
**İstek:** "İki beceriyi yaz."

**Yapılanlar:**
- **mevzuat-guncelleme:** yıla bağlı rakamların koddaki yeri, kaynak sırası, sağlama ve güncelleme adımları.
- **yayin-kontrol:** hesap, ekran, veritabanı, kişisel veri ve yayın sırası listesi; önceki işlerde çıkan hatalardan derlendi.
- **`tools/yayin-kontrol.mjs`:** eklenen satırlarda IBAN, TC kimlik, kart, telefon, vergi no ve anahtar arar; göç numarasını, günlük kaydını, `config.js`'i, üretilen fonksiyonları ve mevzuat yılını denetler. Bulduğu numarayı ekrana yazmaz.
- Tarayıcının ilk taslağı yerel modele yazdırıldı; IBAN uzunluğu ve TC kimlik hesabı yanlış olduğu için yeniden yazıldı.

**Dosyalar:** `.claude/skills/mevzuat-guncelleme/SKILL.md`, `.claude/skills/yayin-kontrol/SKILL.md`, `tools/yayin-kontrol.mjs`, `tests/yayin-kontrol.test.mjs`, `CLAUDE.md`.

**Doğrulama:** `npm test` 275 test geçti; araç bu değişikliğin kendisinde ve bilerek bozulmuş bir kopyada denendi.

**Açık işler / sonraki adımlar:** `MEVZUAT` tek yıllık; nakit sınırı değişirse önce yıla göre ayrılmalı. 2027 ceza tutarları ocakta araştırılacak.

## 2026-12-24 · Ücretli pazarlar kendiliğinden eklenir
**İstek:** "30'a bölüyoruz", "Pazarı ödüyoruz".

**Yapılanlar:**
- Aylık ücreti 30'a bölünen personelde pazarlar puantaja yazılmadan hakedişe eklenir. O hafta hiç çalışmayana eklenmez; henüz gelmemiş pazar sayılmaz.
- Eksiksiz ay 28, 30 veya 31 çekse de 30 gün, yani tam aylık ücrettir (kuruş farkı da kapanır).
- Pazara yazılan satır geçerlidir: 0 yevmiye ödenmez, 2 yevmiye pazar çalışmasına fazladan ödeme demektir.
- Personel ay sonu, işlenecek yevmiyeler, ay kapanışı ve asgari bordrosu aynı hesabı kullanır. Günlük ücretli personel ve taşeron ekibinde değişiklik yok.
- Yerel modelin taslağı pazar çalışana pazarı iki kez ödediği ve yerel saat kullandığı için yeniden yazıldı.

**Dosyalar:** `js/puantaj.js`, `js/personel.js`, `js/personel-ui.js`, `js/santiye-hesap.js`, `js/ui.js`, `tests/personel.test.mjs`, docs, SKILL.md.

**Doğrulama:** `npm test` 273 test geçti; tarayıcıda uydurma veriyle denendi.

**Açık işler / sonraki adımlar:** Hafta içi eksik günü olana pazarın yine ödenmesi ve pazar çalışana ne ödendiği kullanıcıyla netleşecek.

## 2026-12-24 · Bize bağlı personel ve taşeron ekibi ayrımı, personel ay sonu (027)
**İstek:** Doğrudan bağlı personel ile taşeron ekibi ayrı izlensin; aylık ücretten günlük yevmiye ve aylık hakediş hesaplansın.

**Yapılanlar:**
- **İşçi kartı:** kime bağlı (biz / taşeronun ekibi), SGK durumu, aylık ücret ve kaça bölüneceği (30 / 26). Günlük yevmiye kendiliğinden bulunur. Bize bağlı personelin carisi kendiliğinden açılır.
- **Personel ay sonu** sayfası (şantiyede Taşeron ve işçi, menüde Tüm şantiyeler): önceki aydan + hakediş − bankadan asgari − avans = kalan. Hakedişi cariye işler, SGK'lılara asgari bordrosu hazırlar, kalanı ödendi yazar. Puantaj yoksa gün elle girilir.
- **Çift borç hatası:** götürü taşeronun işçisine puantaj girilince yevmiyesi de taşerona borç yazılıyordu. Artık yalnız "Yevmiye" ile çalışan taşeronda yazılır (varsayılan götürü).
- **Taşeron sayfası:** çalışma şekli, ekibi, SGK durumları ve ay ay ödenen asgari.
- SGK'lı kişinin asgarisi bordroda yokken kalan ödenemez (asgari iki kez ödenmesin).
- **Günlük denetim:** SGK'sız görünen personel (34). Net asgari ücret: 2026 28.075,50; 2027 36.521,10 (haber ve meslek siteleri; sayfadan değiştirilebilir).
- Hesabın ilk taslağı yerel modele yazdırıldı; yarım kaldığı, borcu iki kez saydığı ve bordro ayını yanlış aldığı için yeniden yazıldı.

**Dosyalar:** `js/personel.js`, `js/personel-ui.js`, `js/santiye-hesap.js`, `js/ay-kapanis.js`, `js/denetim.js`, `js/asistan.js`, `js/santiye-isler.js`, `js/store.js`, `js/ui.js`, `css/style.css`, `supabase/migrations/027_personel.sql`, `tests/personel.test.mjs`, `tests/rls_027_test.sql`, docs, SKILL.md.

**Doğrulama:** `npm test` 272 test geçti. Yerel PostgreSQL'de 56.000 hakediş − 28.075,50 asgari = 27.924,50 kalan; 200.000 götürü − 28.075,50 = 171.924,50 kalan. Tarayıcıda uydurma veriyle denendi.

**Açık işler / sonraki adımlar:** SGK gün önerisi mali müşavirin bordrosuyla karşılaştırılmalı.

## 2026-12-24 · Resmi ve gerçek hesap, taşeron faturasında çift borç (026)
**İstek:** "Türkiye'deki şantiye muhasebesinin gayri ve resmi işleyişini araştır, öğren, ona göre geliştir."

**Yapılanlar:**
- **Araştırma:** nakit sınırı, ücretin bankadan ödenmesi, KDV tevkifatı, stopaj, ortak hesabı, asgari işçilik, daire KDV'si. Sahadaki işleyişle yan yana tablo: `docs/SANTIYE_MUHASEBE_ARASTIRMASI.md`.
- **Çift borç hatası:** hakedişi caride yazılı taşeronun faturası da tam borç yazılıyordu. Artık toplu işlemede durur; Ayrıntı'da "yazılı işin faturası" veya "yeni iş" seçilir. Yazılı işin faturasında yalnız fark (KDV) borç olur; bağ geri alınabilir.
- **Resmi ve gerçek hesap** sayfası (Finans ve şantiye > Cariler): belgesi eksik iş, sınırı aşan nakit ve cezasız bildirim son günü, elden ücret, tevkifatı kontrol edilecek faturalar.
- **Günlük denetim:** nakit sınırı (30), çift borç şüphesi (31), tevkifat (32), eski yılın rakamları (33).
- Nakit denetiminin ilk taslağı yerel modele yazdırıldı; kuruş/TL, tekrar eden kayıt ve peşin alım hataları nedeniyle yeniden yazıldı.

**Dosyalar:** `js/resmi.js`, `js/resmi-ui.js`, `js/fatura-islem.js`, `js/denetim.js`, `js/butce.js`, `js/store.js`, `js/ui.js`, `js/santiye-isler.js`, `js/asistan.js`, `tools/asistan-uret.mjs`, `supabase/migrations/026_is_belgesi.sql`, `tests/resmi.test.mjs`, `tests/rls_026_test.sql`, docs, SKILL.md.

**Doğrulama:** `npm test` 268 test geçti. Yerel PostgreSQL'de 100.000 hakediş + 112.000 fatura = 112.000 borç; hatalı karşılık reddedildi. Tarayıcıda uydurma veriyle denendi.

**Açık işler / sonraki adımlar:** Rakamları mali müşavire onaylatmak; kat karşılığı işte stopajı ve daire satış KDV oranını sormak. Ödemelerde "Ödeme şekli" doldurulmalı, yoksa nakit denetimi göremez.

## 2026-12-24 · PDF faturada farklı etiketler
**İstek:** "Soruyu gönder" (yerel modele fatura etiketleri soruldu).

**Yapılanlar:** Yerel modelin önerdiği etiketler sınandı. Hiçbirinde yanlış tutar kabul edilmiyordu, ama bazı doğru faturalar gereksiz yere şüpheli sayılıyordu. "KDV Hariç / KDV Dahil Toplam", "Toplam Artırım", "Tevkifatlı KDV", parantez içinde matrah yazan KDV satırı ve KDV'siz (istisna) fatura artık okunur. Kısmi tahsilat düşülmüş fatura bilerek şüpheli kalır.

**Dosyalar:** `js/fatura-pdf.js`, `tests/fatura-pdf.test.mjs`.

**Doğrulama:** `npm test` 261 test geçti; tarayıcıda PDF akışı yeniden denendi. Gerçek fatura PDF'iyle denenmedi.

**Açık işler / sonraki adımlar:** Arşivdeki 8 faturanın gerçek PDF'iyle deneme (kullanıcı).

## 2026-12-24 · PDF faturadan tutar okuma, EDM bağlantısı, hızlı firma kaydı
**İstek:** "Geliştirmeye devam", 8. tur.

**Yapılanlar:**
- **PDF fatura:** XML'i olmayan e-Fatura / e-Arşiv PDF'i artık okunur (önceden alınmıyordu). Numara, tarih, taraflar, matrah, KDV, tevkifat ve ödenecek PDF metninden gelir. Hesap kuruşu kuruşuna tutmazsa yalnız dosya saklanır, tutar yazılmaz, cariye işlenmez. Malzeme satırları PDF'ten gelmez. XML varsa o esastır.
- **Arşivde PDF'i duran faturalar:** Faturalar sayfasında tek düğmeyle tutarları okunur ve onaya gelir; dosya ikinci kez saklanmaz.
- **EDM'de aç:** bildirim postasındaki görüntüleme bağlantısı fatura satırında.
- **Fatura firmaları** kaydı ve toplu şantiyeye bağlama: fatura başına bir istek yerine firma başına bir iki istek; yeni cari kartları tek seferde açılır.
- Fatura onay tablosunda şantiye kutusu okunmayacak kadar dardı, uyarı kesiliyordu; düzeltildi.

**Dosyalar:** `js/fatura-pdf.js`, `js/fatura.js`, `js/ui.js`, `js/musavir-ui.js`, `js/store.js`, `css/`, `tests/fatura-pdf.test.mjs`, `docs/MIMARI.md`.

**Doğrulama:** `npm test` 260 test geçti. Uydurma PDF'lerle tarayıcıda denendi: okuma, tutmayan toplam, cariye işleme, arşivden okuma, 80 firma / 400 fatura toplu kayıt. Gerçek fatura PDF'iyle denenmedi.

**Açık işler / sonraki adımlar:** Arşivdeki 8 giden faturanın tutarı düğmeyle okunup kontrol edilecek (kullanıcı). Okunamayan fatura biçimi çıkarsa `js/fatura-pdf.js`'e eklenecek. Gelen kutusunda 48 dekont onay bekliyor.

## 2026-12-24 · Asistana sitenin yeni adresi için izin
**İstek:** "Asistan iznini ekle".

**Yapılanlar:** Site artık `fettahpolat.dev` adresinden açılıyor; `asistan` fonksiyonu yalnız eski adrese izin verdiği için tarayıcı sohbeti engelliyordu. İki adrese de izin verildi; `PANEL_ADRESI` ile ek adres tanımlanabilir. Giriş denetimi değişmedi.

**Dosyalar:** `tools/asistan-govde.ts`, `supabase/functions/asistan/index.ts` (canlıda v12).

**Doğrulama:** `npm test` 255 test geçti. Canlıda iki adres kabul edildi, yabancı adrese izin verilmedi, girişsiz çağrı 401 aldı.

**Açık işler / sonraki adımlar:** Asistana giriş yapılmış hâlde bir soru sorulup cevabı görülecek (kullanıcı).

## 2026-12-24 · Silinenleri geri getirme (025), m² maliyeti
**İstek:** Gece boyu geliştirme, 7. tur.

**Yapılanlar:**
- **Rapor > Silinenler:** yanlışlıkla silinen çek, daire, taksit, puantaj, fatura, banka hareketi gibi kayıtlar listelenir, "Geri getir" ile döner. Daire silinirken giden taksitler ve cari borcu birlikte gelir. Önceden yalnız cari defteri, bordro ve hakediş geri alınabiliyordu.
- Bütçe sayfasında m² başına bugüne kadarki maliyet ve inşaat sonu tahmini (alan, SGK dosyasındaki ruhsat alanından).
- Silinenler listesinin ilk taslağı yerel modele yazdırıldı; sıralama, kimlik ve test beklentisi hataları düzeltildi.

**Dosyalar:** `js/silinenler.js`, `js/silinenler-ui.js`, `js/store.js`, `js/ui.js`, `js/yonetim-ui.js`, `supabase/migrations/025_silinenler.sql`, `tests/silinenler.test.mjs`, `tests/rls_025_test.sql`.

**Doğrulama:** `npm test` 255 test geçti. Yerel PostgreSQL'de daire, 3 taksit, çek ve fatura silinip getirildi; bakiye aynı çıktı, yabancı ve oturumsuz çağrı reddedildi. Tarayıcıda denendi. 025 canlıya uygulandı.

**Bilinen sınırlar:**
- 025'ten önce silinenler listede yoktur. Arşivdeki dosya ve postalar geri gelmez.
- Silinen fatura geri gelince cari bağı kurulur, tesellüm bağı elle yeniden seçilir.

## 2026-12-24 · Uzun tablolarda hız, KDV hariç maliyet
**İstek:** Gece boyu geliştirme, 6. tur.

**Yapılanlar:**
- Sistem yıllarca kullanılmış gibi denendi (20.000 cari satırı, 5.000 fatura, 15.000 puantaj). Tüm cariler, Malzeme tesellüm ve Ortak gider sayfaları 4-5 saniyede açılıyordu; 0,3 saniyenin altına indi. Uzun tablo ilk 200 satırı gösterir, devamı düğmeyle gelir, **yazdırırken hepsi çıkar**; toplamlar her zaman bütün satırları kapsar.
- Tesellümde fatura seçerken artık yalnız o firmanın faturaları listelenir (bütün firmalarınki geliyordu).
- Bütçe sayfasında maliyetin ne kadarının KDV olduğu ve KDV hariç tutarı yazar.
- `asistan` fonksiyonu 27, 28 ve 29. kurallarla yeniden yüklendi.

**Dosyalar:** `js/ui.js` (`tablo`), `js/dom.js`, `js/butce.js` (`maliyetKdv`), `js/yonetim-ui.js`, `css/style.css`, `tests/yonetim.test.mjs`.

**Doğrulama:** `npm test` 253 test geçti. Tarayıcıda süreler ölçüldü; 3.000 satırlık tablonun yazdırırken eksiksiz açıldığı görüldü.

**Açık işler / sonraki adımlar:**
- Kullanıcı: ilk tam yedek, fatura firmalarını tanıtma, EDM arşivini yükleme, daire ve bütçe girişi.

## 2026-12-24 · Fatura, irsaliye ve saha teslimi eşleştirme (024)
**İstek:** Gece boyu geliştirme, 5. tur.

**Yapılanlar:**
- **Risk giderildi:** aynı mal hem tesellümle hem faturayla cariye borç yazılabiliyordu. e-Faturanın içindeki irsaliye numarası okunur; aynı numaralı tesellüm fatura işlenirken kendiliğinden bağlanır, borç bire iner. Sahada yalnız son haneler yazılmışsa da ("123") eşleşir. Tesellüm sonradan girilirse de bağlanır.
- **Miktar karşılaştırma:** fatura ayrıntısında "Faturada 40 m³, sahada 37,5 m³" gibi fark görünür; elle bağlanabilir, ayrılabilir.
- Denetime 28. kural (çift borç şüphesi) ve 29. kural (faturadaki miktar sahadakinden %1'den fazla).
- Para akışı tetikleyicileri zorlandı (hakediş taşıma, bordro geri alma, çek cirosu ve karşılıksız, daire devri ve iptali, banka, kapalı ay): bakiyeler elle hesaplananla aynı, düzeltme gerekmedi.

**Dosyalar:** `js/irsaliye.js` (saf), `js/fatura.js`, `js/fatura-islem.js`, `js/denetim.js`, `js/asistan.js`, `js/ui.js`, `js/store.js`, `tools/asistan-uret.mjs`, `supabase/migrations/024_irsaliye.sql`, `tests/irsaliye.test.mjs`, `tests/rls_024_test.sql`.

**Doğrulama:** `npm test` 252 test geçti. Yerel PostgreSQL'de bağlanmadan 1.540, bağlanınca 840 TL borç görüldü. Tarayıcıda uydurma XML ile uçtan uca denendi. 024 canlıya uygulandı.

**Açık işler / sonraki adımlar:**
- Gerçek EDM dosyasında irsaliye alanının dolu geldiği ilk yüklemede görülecek.

## 2026-12-24 · Tam yedek ve güvenli geri yükleme (023), ödeme listesi, rahat veri girişi
**İstek:** Gece boyu geliştirme, 4. tur.

**Yapılanlar:**
- **Hata düzeltildi:** yedekten geri yükleme tablo tablo yazıyordu; ortada bir hata çıkarsa yarım kalıyordu. Hakediş gibi hesaplanan sütunlu tablolar hiç yüklenemiyor, cari satırları çakışıyordu. Artık tek işlemde yüklenir (023): ya hepsi ya hiçbiri. Duran kayda dokunmaz.
- **Tam yedek:** kayıtlar ve arşivdeki dosyalar tek ZIP. Geri yüklemede eksik dosyalar da yerine konur; yeni bir hesaba da yüklenebilir.
- Denetime 27. kural: 30 gündür (veya hiç) yedek alınmadıysa hatırlatır.
- **Ödeme listesi (Finans):** eldeki para en eski borçtan başlayarak dağıtılır, elle değiştirilir, yazdırılıp imzalatılır. Ödenen tutar cariye girilen gerçek ödemeden okunur; liste ödeme kaydı oluşturmaz, çift kayıt olmaz.
- **Hata düzeltildi:** `1,250.50` biçiminde yapıştırılan tutar 1,25 okunuyordu.
- Ay ve saat alanları insanın yazdığı biçimleri kabul eder (11.2026, Kasım 2026, 0830).
- `asistan` fonksiyonunun canlıdaki kopyası 24, 25 ve 26. kurallarla yenilendi (sürüm 10).

**Dosyalar:** `js/store.js`, `js/zip.js` (`zipYaz`), `js/excel.js` (`ayOku`, `saatOku`), `js/odeme-listesi.js` (saf), `js/patron-ui.js`, `js/denetim.js`, `js/ui.js`, `js/santiye-ui.js`, `tools/asistan-govde.ts`, `supabase/migrations/023_yedek.sql`, `tests/yedek.test.mjs`, `tests/giris.test.mjs`, `tests/odeme-listesi.test.mjs`, `tests/rls_023_test.sql`.

**Doğrulama:** `npm test` 248 test geçti. 023 yerel PostgreSQL'de: dolu sistemin yedeği boş sisteme yüklendi, 17 tablo birebir aynı çıktı; bozuk yedek hiçbir satır yazmadı. Canlıda geri alınan bir işlemle prova edildi (0 satır eklendi). Tarayıcıda yedek al, her şeyi sil, geri yükle denendi; bütün sayfalardaki formlar doldurulup gönderildi.

**Açık işler / sonraki adımlar:**
- Ayarlar sayfasından ilk tam yedek alınacak (kullanıcı).
- Gerçek EDM arşiviyle ilk yükleme kullanıcı tarafından yapılacak.

## 2026-12-23 · Faturayı şantiyelere bölme, çift kayıt önleme (022)
**İstek:** Gece boyu geliştirme, 3. tur.

**Yapılanlar:**
- Dosyası yüklenmiş fatura, dosya yeniden yüklenmeden cariye işlenir (tek tek ya da toplu).
- Bir fatura birden çok şantiyeye bölünür; payların toplamı kuruşu kuruşuna tutmalıdır.
- **Hata düzeltildi:** adı iki türlü yazılmış aynı firma (aynı vergi numarası) Fatura firmaları ekranında iki kez çıkıyor, iki cari açılabiliyordu.
- **Hata düzeltildi:** işleme yarıda kalıp yeniden denenince fatura cariye iki kez yazılabiliyordu; veritabanı da engeller (022).
- "Yalnız dosyaları kaydet" seçilen şantiyeyi artık saklar. Yeni açılan cariye tür ve gider kalemi kendiliğinden yazılır.
- Toplu işlemede ekranda ilerleme görünür.
- Denetime 26. kural: işlenmiş faturanın tutarı caridekiyle tutmuyorsa uyarır.

**Dosyalar:** `js/fatura-islem.js`, `js/fatura.js`, `js/firma.js`, `js/ui.js`, `js/store.js`, `js/denetim.js`, `css/style.css`, `supabase/migrations/022_fatura_tek.sql`, `tests/fatura-islem.test.mjs`, `tests/rls_022_test.sql`.

**Doğrulama:** `npm test` geçti; 022 yerel PostgreSQL'de denendi, canlıya uygulandı. Tarayıcıda uydurma XML ile kaydetme, toplu işleme, bölme ve hatalı bölmenin reddi denendi.

**Açık işler / sonraki adımlar:**
- Gerçek EDM arşiviyle ilk yükleme kullanıcı tarafından yapılacak.

## 2026-12-23 · Patron paneli, borç yaşları, aylık rapor, baskı düzeltmesi (021)
**İstek:** Gece boyu geliştirme, 2. tur.

**Yapılanlar:**
- **Panel** artık önce şirketin durumunu gösterir: carilere borç, alacak, 30 günde ödenecek ve gelecek, şantiyelerin maliyeti ve sonucu. Kart takibi altındadır.
- **Kullanıma hazırlık** listesi: 6 adım, veriden kendiliğinden tamamlanır, gizlenebilir.
- **Borç ve alacak yaşları:** ödeme en eski borçtan düşülür; 30, 60, 90 gün ve üstü.
- **Aylık patron raporu:** ayın özeti, tek sayfa, PDF kaydedilir. Şirket içidir, gayri resmi kayıtları da içerir.
- **Hata düzeltildi:** geniş tablolar A4 baskıda sağdan kesiliyordu; bütün sayfalarda sığar.
- **Güvenlik (021):** `rls_auto_enable()` site üzerinden çağrılamaz.

**Dosyalar:** `js/patron.js` (saf), `js/patron-ui.js`, `js/ui.js`, `css/style.css`, `supabase/migrations/021_yetki.sql`, `tests/patron.test.mjs`, `tests/rls_021_test.sql`.

**Doğrulama:** `npm test` 233 test geçti; 021 yerel PostgreSQL'de denendi, canlıya uygulandı. Tarayıcıda uydurma veriyle panel, borç yaşları ve PDF gözle incelendi; 42 sayfanın baskı genişliği ölçüldü; telefonda taşma yok.

**Açık işler / sonraki adımlar:**
- Supabase'de sızmış şifre koruması kapalı; ayardan açılması kullanıcıya bırakıldı.

## 2026-12-23 · Fatura derinliği, KDV hazırlığı, malzeme fiyatları (020)
**İstek:** Site gece boyunca kullanıcı, müteahhit ve mali müşavir gözüyle geliştirilsin; hatalar bulunup düzeltilsin.

**Yapılanlar:**
- **Hata düzeltildi:** e-Fatura okunurken bütün vergiler KDV sayılıyordu; elektrik ve telefon faturasında tüketim ve iletişim vergisi de KDV'ye giriyordu. Artık yalnız 0015 kodlu vergi KDV'dir; öteki vergiler ve tevkifat ayrı saklanır.
- **Hata düzeltildi:** yedek dosyası artık yalnız kayıt tablolarını yazar; ekran bayrakları karışmaz.
- **Hata düzeltildi:** sabah denetimi her tablodan en çok 1000 satır okuyabiliyordu; artık sayfa sayfa okur.
- **Fatura firmaları:** firma bir kez tanımlanır (tür, gider kalemi, şantiye); cari kartı açılır, bekleyen faturaları şantiyeye bağlanır, sonraki faturalarda öneri gelir. Cariye borç yazmaz.
- **KDV hazırlığı:** ayın hesaplanan, indirilecek, devreden ve KDV 2 tutarı; mali müşavir için Excel paketi. Tutarı bilinmeyen fatura varsa uyarır.
- **Malzeme fiyatları:** e-fatura satırlarından miktar, birim fiyat değişimi ve en ucuz firma. Ek giriş istemez.
- **Ara:** bütün kayıtlarda ad, numara ve tutar araması.
- Fatura yüklemede birden çok dosya, tek tek XML ve PDF seçilebilir.
- Aktarım: tutarı okunamayan ekler (reklam, proje) toplu olarak listeden çıkarılır; dosya silinmez.
- Vergi sayfasında yaklaşan beyan ve ödeme günleri.
- Faturadan gelen maliyet bütçede firmanın gider kalemine girer.

**Dosyalar:** `supabase/migrations/020_fatura_derin.sql`, `js/kdv.js`, `js/malzeme.js`, `js/firma.js` (saf), `js/musavir-ui.js`, `js/fatura.js`, `js/excel.js`, `js/ui.js`, `js/store.js`, `js/butce.js`, `js/isletme-hesap.js`, `js/santiye-isler.js`, `js/asistan.js`, `tests/musavir.test.mjs`, `tests/rls_020_test.sql`.

**Doğrulama:** `npm test` 228 test geçti. 020 yerel PostgreSQL'de iki kez çalıştı, canlıya uygulandı. Tarayıcıda uydurma XML ile uçtan uca denendi: firma tanıtma, yükleme, cariye işleme, KDV, Excel, malzeme, bütçe, arama. Bütün sayfalarda her düğmeye basan gezinti hatasız. Gerçek EDM dosyasıyla denenmedi.

**Açık işler / sonraki adımlar:**
- Gerçek bir EDM dosyası yüklenip KDV toplamı mali müşavirin beyannamesiyle karşılaştırılacak.
- Bütçede maliyet KDV dahildir; KDV hariç görünüm istenirse eklenecek.

## 2026-12-23 · Şantiye muhasebe programının tamamlanması (019)
**İstek:** Sistem gerçek bir şantiye muhasebe programı olsun; baştan sona tasarlansın ve proje bitirilsin.

**Yapılanlar:**
- Baştan sona akış ve bilerek yapılmayanlar: `docs/TASARIM.md`.
- **Bütçe ve kâr / zarar:** kalem kalem bütçe, gerçekleşen maliyet, aşım, satış geliri, inşaat sonu tahmini. Menüde şantiyeler yan yana.
- **Nakit akışı:** vadesi bilinen giriş ve çıkışlar 12 haftaya dağılır; eldeki para girilirse paranın yetmediği hafta görünür. Panelde 7 günlük ödeme toplamı.
- **Ay kapanışı:** 8 maddelik kontrol listesi; kapanan ayın cari kayıtlarını veritabanı kilitler, ay yeniden açılabilir.
- **Hakediş icmali:** teminat kesintisi, şimdi ödenebilecek tutar, imza yeri. Hakediş formlarına teminat yüzdesi eklendi.
- **Cari mutabakatı** ve **Şantiye günlüğü.**
- Denetim 25. kural (kapanmamış ay); şantiyenin bekleyen işlerine aşılan bütçe ve kapatılmamış ay eklendi.

**Dosyalar:** `supabase/migrations/019_yonetim.sql`, `js/butce.js`, `js/nakit.js`, `js/ay-kapanis.js` (saf), `js/yonetim-ui.js`, `js/ui.js`, `js/store.js`, `js/santiye-isler.js`, `js/denetim.js`, `js/asistan.js`, `tools/asistan-govde.ts` (asistan fonksiyonu yeniden üretildi), `css/style.css`, `tests/yonetim.test.mjs`, `tests/rls_019_test.sql`.

**Doğrulama:** `npm test` 218 test geçti (6 yeni). `tests/rls_019_test.sql` yerel PostgreSQL'de çalıştı: ikinci çalıştırma zararsız, kapalı ayda ekleme/değiştirme/silme reddedildi, açıklama ve teminat iadesi serbest, yabancı kullanıcı okuyamadı. Tarayıcıda deneme modunda bilgisayar ve telefon boyutunda bütün yeni ekranlar uydurma veriyle gezildi. Canlı Supabase ve gerçek veriyle denenmedi.

**Açık işler / sonraki adımlar:**
- (Kapandı, 2026-12-23) 019 kullanıcının onayıyla canlı Supabase'de çalıştırıldı; mevcut kayıt sayıları değişmedi.
- (Kapandı, 2026-12-23) PR 4 birleştirildi, site yayında.
- `asistan` fonksiyonu yeniden yüklenene kadar 24. ve 25. kural yalnız panelde görünür.
- Gerçek veri girişi: şantiyeler, Excel arşivi, faturaların bağlanması, bütçe kalemleri.
- Mali müşavire: hakedişte stopaj ve tevkifat oranları, birim maliyet yılı, prim ödeme günü.

## 2026-12-22 · Şantiye çalışma alanı ve SGK dosyası (018)
**İstek:** Şantiyeye tıklayınca şantiye listesi çıksın; seçilen şantiyede yalnız o şantiyenin bölümleri, SGK dosyası ve carileri olsun; araştırma yapılsın ve site kullanıma alınsın.

**Yapılanlar:**
- **Şantiyeler** sayfası yalnız şantiye kartlarını gösterir (kalan borç, bekleyen iş). Karta tıklayınca o şantiyenin alanı açılır: Özet, Cariler, SGK dosyası, Taşeron ve işçi, Çek ve daire, Belge ve malzeme.
- Mantık: eski sayfalar yeniden yazılmadı. `ui.js`'teki `kilit` (şantiye kimliği) açıkken aynı sayfalar o şantiyeye kilitlenir: şantiye seçicisi gizlenir, yeni kayıt o şantiyeye yazılır, şirket geneli kayıtlar gösterilmez. Menüdeki "Tüm şantiyeler" grubu eski toplu görünümleri kilitsiz açar.
- **SGK dosyası:** ruhsat başına dosya, belge kontrol listesi ve yükleme, asgari işçilik tahmini, aylık bildirge ve prim durumu, bordrodan çalışan listesi. Kurallar ve kaynaklar: `docs/SGK_ARASTIRMASI.md`.
- **Faturalar:** süzülen faturalar topluca şantiyeye bağlanabilir (cariye borç yazmaz; cariye işlenmiş olan değişmez). "Şantiyesi seçilmemiş" süzgeci eklendi.
- Denetim 24. kural: biten inşaatın ilişiksizlik belgesi ve geçerliliği dolan belge. Fazla ödenmiş cari uyarısı artık "Tüm cariler"e gider.

**Dosyalar:** `supabase/migrations/018_santiye_sgk.sql`, `js/santiye-sgk.js` ve `js/santiye-isler.js` (saf), `js/santiye-ui.js`, `js/ui.js`, `js/store.js`, `js/defter-ui.js`, `js/denetim.js`, `js/asistan.js`, `tools/asistan-govde.ts` (asistan fonksiyonu yeniden üretildi), `css/style.css`, testler.

**Doğrulama:** `npm test` 212 test geçti (10 yeni). `tests/rls_018_test.sql` yerel PostgreSQL'de: ikinci çalıştırma zararsız, hatalı kayıtlar ve yabancı kullanıcı reddedildi, günlük yazıldı. Tarayıcıda deneme modunda, bilgisayar ve telefon boyutunda, iki şantiyeyle 20 sekmenin hepsi gezildi: öteki şantiyenin kaydı hiçbirinde görünmedi. Belge yükleme, prim kaydı, fatura bağlama ve 018 yapılmamış hâl denendi. Canlı Supabase ile denenmedi.

**Açık işler / sonraki adımlar:**
- (Kapandı, 2026-12-22) 018 kullanıcının onayıyla canlı Supabase'de çalıştırıldı; mevcut kayıt sayıları değişmedi.
- Yeni ekranların canlıda görünmesi için PR birleştirilecek.
- `asistan` fonksiyonu yeniden yüklenene kadar 24. kural yalnız panelde görünür.
- Gerçek veri girişi: şantiyeler, Excel arşivi, faturaların şantiyeye bağlanması.
- Hangi yılın birim maliyetinin kullanılacağı ve prim ödeme günü mali müşavire sorulacak.

## 2026-12-22 · Canlıdaki posta düzeltmesi depoya alındı
**İstek:** Canlı `posta` fonksiyonu depodakinden yeniydi; depodan yeniden yüklenirse düzeltme kaybolurdu.

**Yapılanlar:**
- Canlı sürüm (10) ile depo satır satır karşılaştırıldı; tek fark `cors()`. Canlıdaki hâli aynen `tools/posta-govde.ts`'e alındı, `node tools/posta-uret.mjs` ile `supabase/functions/posta/index.ts` üretildi. Artık canlıyla aynı (dosya sonundaki boş satır dışında).
- Mantık: istek yapan adres yansıtılır, site başka alan adından açılınca da posta çalışır. Yetki adrese değil oturum anahtarına bağlıdır; jetonsuz istek 401 alır, çerez kullanılmaz.
- `tools/posta-test/kutu-fntest.mjs`: adres yansıtma ve jetonsuz isteğin reddi için denetim eklendi.

**Doğrulama:** `kutu-fntest.mjs` "HEPSİ GEÇTİ" (sahte IMAP/SMTP), `npm test` 202 test geçti. Canlıya yükleme yapılmadı, gerek yok.

**Açık işler / sonraki adımlar:**
- `asistan` fonksiyonu (canlı ve depo) hâlâ yalnız `PANEL_ADRESI`'ndeki adreslere izin verir; site başka adresten açılırsa asistan sohbeti çalışmaz.
- (Kapandı, 2026-12-22) Canlıdaki `swift-endpoint`, `asistan`'ın yanlış adla yüklenmiş kopyasıydı. Kod, zamanlanmış görev, veritabanı ve son 24 saatin kayıtlarında kullanan bulunmadı; kullanıcı panelden sildi. Canlıda `posta`, `asistan`, `bildirim` kaldı, silme sonrası posta taraması çalıştı.

## 2026-12-22 · Cari defterinde satırları elle sıralama
**İstek:** Açık işlerden "satır sırasını elle değiştirme (sürükle-bırak)".

**Yapılanlar:**
- Satır başındaki ⠿ tutamağı fareyle veya parmakla sürüklenir; Alt+↑ / Alt+↓ de taşır. Kilitli (🔒) satır da taşınır, içeriği değişmez. "Tarih sırasına dön" düğmesi elle sırayı siler.
- Sıra kayıtlara değil `ayarlar` tablosuna yazılır: `defter_sira:<cari>:<şantiye>:<bölüm>` → satır kimlikleri listesi. Yeni veritabanı geçişi yok; işlem günlüğüne satır düşmez, tutarlar etkilenmez.
- `js/defter.js`: `siraAnahtari`, `elleSirala` (yeni satırlar sona, silinenler yok sayılır), `siraTasi`. `js/izgara.js`: isteğe bağlı `tasi` (pointer olayları, kenarda kendiliğinden kaydırma, Esc). `js/defter-ui.js`, `css/style.css`, `js/ui.js` (`defterCtx`'e `ayarYaz`).
- Excel'e indir ve yazdırma da elle verilen sırayı kullanır.

**Doğrulama:** `npm test` 202 test geçti (1 yeni). Tarayıcıda deneme modunda masaüstü ve telefon (dokunma): taşıma, kilitli satır, Esc, klavye, listeyi kaydırarak sona taşıma, sayfa yenileme, yeni satır, tarih sırasına dönme. Sayfa hatası yok. Canlı Supabase ile denenmedi.

**Açık işler / sonraki adımlar:**
- Tetikleyicinin silip yeniden yazdığı satır (ör. asgari ödemesi değişince) yeni kimlik alırsa listede sona düşer.
- Aylık yevmiye çizelgesinde elle sıralama yok.

## 2026-12-22 · Arşivden aktarıma maaş ve harcama tabloları
**İstek:** Açık işlerden "Excel aktarımına maaş ve harcama (alacaklı) blok türleri".

**Yapılanlar:**
- `js/arsiv-aktar.js`: iki yeni blok türü. **Maaş** → `cari_hareketleri` `tur=borc`, `kategori=Maaş`, `donem`, 1 ay × tutar, tarih ay sonu ("Ad Soyad" sütunu varsa her satır kendi carisine). **Harcama** → `tur=borc`, `kategori=Harcama`, `odeyen`=kişi, `alan`=dükkân, belge boşsa `slip`; cari her zaman harcamayı yapan kişidir.
- Tanıma: "Maaş / Aylık maaş / Aylık ücret" sütunu veya "maaş" adlı sayfa (ödeme yapan sütunu yoksa); "harcama" adlı sayfa, tablonun üstündeki "Alacaklı / Harcama" başlığı veya "Alacaklı" sütunu (kategori sütunu yoksa). Kategorili gider sayfası ortak gider kalır.
- Aktarılmayanlar (nedeni listelenir): okunamayan ay, eksi tutar, tarihsiz harcama, ödemesini Germba'nın yaptığı harcama.
- Düzeltme: "EFT", "yömyeler", "Asgari ödeme" gibi genel sayfa adları artık cari adı sanılmaz; ad dosya adından gelir.
- `js/ui.js`: yeni türlerin cari ve yıl alanları, yeni kişi `personel` türüyle açılır, 016 yoksa açık hata.

**Doğrulama:** `npm test` 201 test geçti (`tests/arsiv.test.mjs`'e 5 yeni). Tarayıcıda deneme modunda uydurma .xlsx ile: 4 tablo tanındı, 6 kayıt aktarıldı, cari kalanı doğru, sayfa hatası yok. Gerçek arşiv dosyasıyla denenmedi.

**Açık işler / sonraki adımlar:**
- Gerçek bir cari dosyasıyla sütun adları kontrol edilmeli.
- 016 ve 017'nin canlı adımları tamam (2026-12-22'de bakıldı: tablolar, `asistan` ve `posta` fonksiyonları canlıda, kod `main`'de).
- Canlıdaki `posta` fonksiyonunun `cors()` bölümü depodakinden yeni (istek yapan adresi yansıtır). Depodan yeniden yüklenirse bu düzeltme kaybolur; önce `tools/posta-govde.ts`'e alınmalı.

## 2026-12-19 · 017 Gmail gibi posta kutusu (okuma, yanıt, gönderim, taslak, planlı, etiket, filtre)
**İstek:** Gmail gibi bir posta kutusu; postalar görüntülenmiyor; birebir Gmail gibi, bütün özellikleriyle.

**Teşhis:** Canlı veritabanında postalar düzenli geliyordu (tarama ve zamanlayıcı çalışıyor). Sorun ekrandaydı: içerik yalnız düz metin ve bir düğmenin arkasındaydı; HTML, satır içi resim, ek açma, yanıt ve gönderim yoktu. Ayrıca sitenin güvenlik ayarı (CSP, `index.html`) satır içi stilleri engellediği için HTML posta açılsa da stilsiz görünecekti.

**Yapılanlar:**
- `js/posta-kutu.js` (saf çekirdek): adres çözme ve kişi listesi, konu kökü (Re/Fwd/YNT/İLT), konuşmalar (Message-ID, References, In-Reply-To; yoksa konu + karşı taraf), klasör kuralları (gelen, yıldızlı, ertelenen, önemli, gönderilmiş, planlanmış, taslak, tüm postalar, spam ve karantina, çöp, etiket), Gmail arama komutları (Türkçe karşılıklarıyla, tırnak, `-`, `OR`, tarih, boyut), filtre eşleme ve uygulama, HTML temizleme (betik, form, iframe, olay öznitelikleri, `javascript:`, CSS ifadeleri; `cid:` resimler gömülür, uzak resim tespiti), güvenli çerçeve belgesi (kendi CSP'si), yanıt/tümünü yanıtla/ilet taslağı (alıntı, References), gönderim denetimi (alıcı, 20 MB, unutulan ek uyarısı), erteleme seçenekleri, tarih ve boyut yazımı, kısayol listesi.
- `supabase/migrations/017_posta_kutu.sql`: `postalar`'a `cc, yanit_kimligi, referanslar, etiketler, gonderildi, taslak (jsonb, < 1 MB), planli, ertele` ve iki dizin. İkinci kez çalıştırılabilir.
- `js/posta-tarayici.js`: Sent klasörünü bulma/açma ve tarama, satır içi ek bilgisi, 017 başlıkları, filtreler taramada uygulanır (karantinadaki postaya değil); `getir` temizlenmiş HTML + ek listesi döner; yeni `ekGetir` (tehlikeli ek ancak onayla), `kaynakGetir`, `bayrakYaz` (okundu/yıldız sunucuya), `gonder` (Message-ID, Bcc yalnız zarfta, Sent'e ekleme), iletilen postanın güvenli ekleri, `planliGonder`.
- `tools/posta-govde.ts` + `tools/posta-uret.mjs` → `supabase/functions/posta/index.ts`: nodemailer (SMTP 465), yeni işlemler `ek, kaynak, bayrak, gonder`; taramada gönderilenler ve planlı postalar; 017 çalıştırılmamışsa eski sütunlarla geriye uyum.
- `js/posta-ui.js` (arayüz): üst arama çubuğu ve gelişmiş arama (filtreye çevirme), sol menü (Oluştur, klasör sayıları, renkli etiketler), liste (toplu seçim menüsü, arşiv/spam/sil/okundu/ertele/etiket/diğer, kategori sekmeleri, sayfalama, satır üstü hızlı düğmeler, ek çipleri), konuşma okuma (kartlar, kime ayrıntısı, güvenlik şeridi, güvenli çerçeve, uzak resimleri göster / bu gönderenden hep göster, ek kartları, PDF ve resim önizleme, orijinali göster, yazdır), yazma pencereleri (en çok 3, küçült/tam ekran, Cc/Bcc, kişi önerisi, biçim araç çubuğu, temizlenmiş yapıştırma, sürükle-bırak ek, otomatik taslak, planlı gönder, gönderimi geri al, Ctrl+Enter), ayarlar (ad, imza, geri alma süresi, sayfa boyu, resimler, konuşma görünümü, sekmeler, etiket ve filtre yönetimi, engelli/güvenilir gönderenler, bağlantı testi), Gmail klavye kısayolları, bildirim (Geri al), dakikalık yenileme, deneme modu örnekleri.
- `js/ui.js`: eski posta sayfası kaldırıldı, `PK.postaSayfasi(postaCtx())` bağlandı. `js/store.js`: `v17Yok` bayrağı. `js/okuma.js`: `pdfCiz` (ek önizlemesi pdf.js ile tuvale).
- `index.html` CSP: `style-src` için `'unsafe-inline'` (posta HTML'inin stilleri; betik kuralı değişmedi, site hiçbir yerde `innerHTML` kullanmaz), `img-src` için `blob:` ve `https:` (uzak resimler yalnız izin verilince; postanın kendi çerçevesi varsayılan olarak engeller).
- `css/style.css`: `pk-*` stilleri (Gmail düzeni, karanlık tema, telefon görünümü, yazdırma).
- Belgeler: README (017), KURULUM (017 adımları), `docs/MIMARI.md`, skill, `tools/posta-test/BENIOKU.md`.

**Doğrulama:**
- `npm test`: 196 test geçti (yeni `tests/posta-kutu.test.mjs`: 10 test).
- `tests/rls_017_test.sql` yerel PostgreSQL'de: varsayılanlar, gönderilen/taslak/planlı/ertelenen/etiketli satır, büyük taslak reddi, yabancı kullanıcı göremez/ekleyemez/değiştiremez.
- `tools/posta-test/kutu-fntest.mjs` (sahte IMAP + sahte SMTP): HEPSİ GEÇTİ (9 grup). Eski `fntest.mjs` ve `entegre.mjs` de geçti.
- Tarayıcı (Playwright, deneme modu, boş config kopyası; masaüstü ve telefon): tarama, liste, konuşma açma, HTML çerçeve, izleme pikseli engeli ve resim şeridi, PDF önizleme, yanıt + geri al süresi + gönderim, Gönderilmiş, karantina, arama komutu, taslak, etiket oluşturma/uygulama/etiket klasörü, erteleme, çöp ve geri alma, planlı gönderim, ayarlar, kısayol yardımı, Esc ile pencere kapatma. Sayfa hatası yok; tek konsol uyarısı izleme pikselinin engellenmesi (beklenen).

**Açık işler / sonraki adımlar:**
- Canlıda `017_posta_kutu.sql` 2026-12-19'da uygulandı (8 sütun doğrulandı). Bekleyen: `posta` fonksiyonunun yeni `index.ts` ile Deploy edilmesi (Dashboard'a yapıştırma) ve dalın `main`'e alınması (site GitHub Pages'te `main`'den yayınlanır).
- Gmail'e özgü Google hizmetleri (Meet, Chat, yapay zekâ ile akıllı yazma) yok. Etiket ve yıldız veritabanında tutulur; sunucuda klasör olarak görünmez (okundu ve yıldız sunucuya da yazılır).
- Planlı postalar 10 dakikalık tarama aralığında gönderilir (dakikası dakikasına değil).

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
