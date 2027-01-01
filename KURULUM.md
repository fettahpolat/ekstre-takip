# Kurulum rehberi (sıfırdan)

## Supabase nedir?
GitHub Pages yalnızca ekranı (sayfaları) yayınlar. **Supabase** ise bu sistemin kilitli kasasıdır:
- e-posta ve şifrenizi kontrol eder,
- kart, ekstre ve ödeme kayıtlarını veritabanında tutar,
- her sabah Telegram ve e-posta hatırlatmasını gönderir.

Ücretsiz planı vardır. Bu plandaki projeler 7 gün boyunca az kullanılırsa duraklatılabilir;
panelden yeniden başlatılır. Menü adları zamanla küçük farklar gösterebilir.

## İsterseniz önce deneyin
5. adımı `js/config.js` boşken yaparsanız panel **deneme modunda** açılır. Şifre yoktur,
veriler yalnızca o tarayıcıda kalır. Gerçek kayıtlarınızı Supabase'i kurduktan sonra girin.

## 1. Supabase hesabı ve proje
1. https://supabase.com adresine girin, **Start your project** > **GitHub ile giriş** yapın.
2. **New project**: ad `muhasebe-otomasyonu`; güçlü bir veritabanı şifresi belirleyip saklayın;
   bölge olarak Avrupa'dan bir yer seçin. Plan: Free.

## 2. Tabloları oluşturun
Sol menü **SQL Editor** > yeni sorgu. `supabase/schema.sql` dosyasının tamamını yapıştırıp **Run**.
"Success" yazmalı.

## 3. Kendi kullanıcınız (yalnızca siz)
1. **Authentication > Users > Add user > Create new user**. E-postanız ve en az 14 karakterlik,
   başka yerde kullanmadığınız bir şifre. **Auto Confirm User** işaretli olsun.
2. **Authentication > Sign In / Providers**: **Allow new users to sign up** seçeneğini **kapatın**.
3. SQL Editor'da `supabase/sahip.sql` içeriğini yapıştırın, `SIZIN_EPOSTANIZ@ornek.com` yerine
   e-postanızı yazıp **Run**. Sonuçta e-postanız görünmeli.

Veritabanı yalnızca bu "sahip" kullanıcısına izin verir. Başka biri hesap açabilse bile kayıtlarınızı göremez.

## 4. Bağlantı bilgileri
Supabase'de **Project Settings** içinden:
- **Project URL** (`https://xxxx.supabase.co`)
- **API Keys > Publishable key** (`sb_publishable_...`)

`js/config.js` dosyasında bu iki değeri tırnakların içine yazın.

> Publishable anahtar tarayıcıda görünmek üzere tasarlanmıştır; veriyi satır güvenliği (RLS) korur.
> **Secret key / service_role anahtarını hiçbir dosyaya yazmayın, GitHub'a yüklemeyin, kimseye göndermeyin.**

## 5. GitHub'a yükleme ve yayınlama
1. GitHub'da **New repository**: ad `muhasebe-otomasyonu`. Ücretsiz hesapta Pages için **Public** seçin.
   Depoda yalnızca program kodu durur; kayıtlarınız Supabase'dedir.
2. Zip dosyasını bilgisayarda açın. Depoda **uploading an existing file** bağlantısına tıklayın,
   `muhasebe-otomasyonu` klasörünün **içindeki** dosya ve klasörleri sürükleyin, **Commit changes**.
   (`index.html` deponun en üst düzeyinde görünmeli.)
3. **Settings > Pages > Source: Deploy from a branch**, Branch: `main`, klasör: `/ (root)`, **Save**.
4. Birkaç dakika sonra adres: `https://KULLANICIADINIZ.github.io/muhasebe-otomasyonu/`

**Depoya asla yüklemeyin:** ekstre dosyaları, Excel raporları, yedek (.json) dosyaları,
doldurulmuş `zamanlama.sql`, Telegram veya e-posta anahtarları.

## 6. Telegram ve e-posta hatırlatmaları
### Telegram
1. Telegram'da **@BotFather** > `/newbot` > size bir **token** verir.
2. Oluşan botunuzu açıp bir mesaj yazın (ör. "merhaba").
3. Tarayıcıda `https://api.telegram.org/botTOKEN/getUpdates` açın (TOKEN yerine kendi tokeniniz).
   `"chat":{"id":123456789` kısmındaki sayı **chat id**'nizdir. Bu adresi kimseyle paylaşmayın.

### E-posta (Resend)
1. https://resend.com adresinde, **hatırlatma almak istediğiniz e-posta ile** ücretsiz hesap açın.
2. **API Keys** bölümünden anahtar üretin. Alan adı doğrulamadan, hazır `onboarding@resend.dev`
   göndericisiyle yalnızca kendi hesap e-postanıza gönderim yapılır; bu sistem için yeterlidir.

### Fonksiyon
1. Supabase **Edge Functions > Deploy a new function > Via Editor**. Adı tam olarak `bildirim`.
2. Örnek kodu silin, `supabase/functions/bildirim/index.ts` dosyasının tamamını yapıştırın, **Deploy**.
3. Fonksiyon ayarlarında **Verify JWT** (JWT doğrulaması) seçeneğini kapatın.
   Fonksiyon bunun yerine aşağıdaki `CRON_SECRET` parolasını kontrol eder.
4. **Edge Functions > Secrets** bölümüne ekleyin:

| Ad | Değer |
|---|---|
| `CRON_SECRET` | Kendi ürettiğiniz en az 32 karakter; yalnızca İngilizce harfler (a-z, A-Z) ve rakam. `ç ğ ı İ ö ş ü` kullanmayın |
| `TELEGRAM_BOT_TOKEN` | BotFather'ın verdiği token |
| `TELEGRAM_CHAT_ID` | chat id sayınız |
| `RESEND_API_KEY` | Resend anahtarı |
| `EMAIL_TO` | e-posta adresiniz |

5. SQL Editor'da `supabase/zamanlama.sql` içindeki iki yeri doldurup çalıştırın.
6. Aynı dosyanın altındaki **deneme** komutunu (başındaki `--` işaretlerini kaldırarak) çalıştırın.
   Telegram ve e-posta gelmeli. Gelmezse sonuç sorgusuyla hata mesajına bakın.

Hatırlatma günlerini paneldeki **Ayarlar** bölümünden değiştirirsiniz (varsayılan 7, 3, 1, 0 gün kala).
Gönderim saati 09:00'dur. Hatırlatmaya güvenip ödemeyi kaçırmamak için telefon takvimine de aktarın.

## 7. İlk kullanım
1. **Kartlar ve hesaplar > Yeni**: her kartın şablonunu girin. Benzer kartta **Bu şablonla yeni kart** kullanın.
2. Geçmiş için **Takip başlangıcı** ayını geriye alın.
3. Dönem satırına tıklayıp ekstreyi, ödemeleri ve harcamaları girin.
4. Geçmiş kayıtlar çoksa **Ayarlar > Boş Excel şablonu indir**.
5. VakıfBank ek hesap: önce hesabı ekleyin. İlk hareket olarak o günkü açık borcu "Kullanım" girin.

### Hangi tutar nereye?
- Ekstrede yazan faiz, KKDF ve BSMV'yi **göründükleri ekstreye** girin. "Toplam ödediğim faiz" bunlardan hesaplanır.
- Dönem borcunun içinde önceki dönemden kalan ödenmemiş faiz, vergi veya ücret varsa
  **Faize esas olmayan** alanına yazın (faize faiz yürütülmez). Bunu ekstrenizle karşılaştırın.
- **Asgari tutarı ekstreden aynen yazın.** Boş bırakılırsa yalnızca limit oranıyla bir öneri hesaplanır.

## 8. Güvenlik ve yedek
- GitHub, Supabase ve e-posta hesaplarınızda **iki adımlı doğrulamayı** açın.
- 8 saat işlem yapılmayınca veya sekme kapanınca yeniden şifre istenir. Süre ve "sekme kapansa da açık kalsın" her cihazda ayrı seçilir: **Ayarlar > Oturum ve cihazlar**. Hesabın açık olduğu yerler aynı bölümde görünür ve sonlandırılır (bir kez `supabase/migrations/034_oturumlar.sql` çalıştırılmalı).
- Tam kart numarası, CVV, IBAN, TC kimlik numarası ya da banka şifresi **girmeyin**; açıklama alanlarına da yazmayın.
- **Google Drive eşitlemesini** kurun (aşağıda, 030) veya ayda bir **Tam yedek indir** yapın.

## Güncelleme
Yeni sürümde GitHub'daki dosyaları değiştirirken kendi `js/config.js` dosyanızı koruyun.

### Para hareketleri, aktarım ve arşiv (002 güncellemesi)
Bu sürümde **Para hareketleri**, **Aktarım**, **Arşiv** ve ortak limit grupları eklendi. Bunlar için veritabanına yeni tablolar gerekir; sırayla:
1. Supabase > **SQL Editor** > yeni sorgu: `supabase/migrations/002_cekirdek.sql` dosyasının tamamını yapıştırıp **Run**. Mevcut verinizi silmez; ikinci kez çalıştırmak zararsızdır.
2. **Storage** bölümünde `belgeler` adlı **özel (private)** bir kova oluştuğunu kontrol edin. Dekont ve ekstre dosyaları buraya yüklenir (dosya başına en çok 15 MB).
3. Telegram/e-posta kullanıyorsanız `supabase/functions/bildirim/index.ts` dosyasını fonksiyona yeniden yapıştırıp **Deploy** edin. Böylece kart borcuna yaptığınız para hareketleri hatırlatmalarda ödeme sayılır.
4. Adım 1 yapılmadan siteyi açarsanız eski özellikler çalışır; yeni bölümler "veritabanı güncellemesi yapılmamış" uyarısı gösterir.

**Dekont ve ekstre dosyaları JSON yedeğine girmez.** Yedek yalnız kayıtları içerir; önemli belgeleri ayrıca saklayın.

### Sohbetler ve dekont okuma (003 güncellemesi)
Bu sürümde WhatsApp sohbetinin **tamamı** saklanıp aranabilir ve PDF/resim dekontlar **tarayıcınızda** okunur.
1. Supabase > **SQL Editor** > yeni sorgu: `supabase/migrations/003_sohbet.sql` dosyasının tamamını yapıştırıp **Run** (002'den sonra). Veri silmez; ikinci kez çalıştırmak zararsızdır. Yapılmazsa Sohbetler sayfası "veritabanı güncellemesi yapılmamış" der, diğer her şey çalışır.
2. **Sohbet aktarma:** WhatsApp'ta sohbeti açın > ⋮ > Diğer > Sohbeti dışa aktar (iPhone: sohbet adı > Sohbeti dışa aktar). Dekont/resimleri de istiyorsanız "Medya ile" seçin ve **.zip** olarak kaydedin. Aktarım sayfasında "WhatsApp sohbet dışa aktarması" bölümüne yükleyin, sohbete ad verin (örn. "Alim Bey"). Tüm mesajlar **Sohbetler** sayfasında aranır; tutarı veya eki olan mesajlar ayrıca onay için gelen kutusuna düşer. Sonradan yeniden dışa aktarıp yüklerseniz yalnız yeni mesajlar eklenir.
3. **Dekont okuma:** Aktarım sayfasında dekont PDF'i veya resmi yükleyin; sistem tutarı, tarihi, gönderen/alıcıyı ve IBAN/kart son 4 hanesini okuyup bir **öneri** çıkarır. Resimler OCR ile okunur, bu yüzden hatalı olabilir; hepsi toplu tabloda sizin onayınızla hareket olur. Okuma tamamen tarayıcıda yapılır, dosya içeriği hiçbir yere gönderilmez; yalnız çıkarılan alanlar saklanır (tam IBAN saklanmaz).
4. Okumanın "kim ödedi / kime" kararı verebilmesi için **Aktarım** sayfasındaki **"Dekont okuma: kimin adı hangisi?"** bölümüne kendi adınızı, Alim Bey'i ve Germba'yı yazın (en az iki kelime; aynı kişi için birden çok adı virgülle ayırın).
5. İlk dekont okumada tarayıcı yaklaşık 17 MB'lık okuma bileşenlerini (OCR dil dosyası dahil) siteden indirir; sonraki seferlerde önbellekten gelir. `vendor/` klasörünü GitHub'a yüklemeyi unutmayın.
   **WhatsApp görünümü (032):** Supabase > SQL Editor'de `supabase/migrations/032_sohbetler.sql` dosyasını bir kez çalıştırın (031'den sonra), sonra `yedek` fonksiyonunu yeniden yükleyin. Paket üretmek için şifresi çözülmüş `msgstore.db` gerekir:
   **Belge ve resim içinde arama (035):** `supabase/migrations/035_dosya_metinleri.sql` dosyasını bir kez çalıştırın. Sonra Ayarlar > Dosya kuryesi > **Yeni dosyaların yazısını oku** düğmesine basın; sohbetteki aramada "Belge içi" ve "Resim içi" çalışır.
   **Sohbette telefon numarası (036):** `supabase/migrations/036_sohbet_telefon.sql` dosyasını bir kez çalıştırın. Numara paketle kendiliğinden gelir (aynı paketi yeni araçla üretip yeniden yükleyin, mesajlar çoğalmaz) veya sohbetin üstündeki "Telefon ekle" ile yazılır.
   **Sohbette arşiv, favori, okunmamış, yıldız (037):** `supabase/migrations/037_sohbet_isaretleri.sql` dosyasını bir kez çalıştırın.
   `node tools/whatsapp-paket.mjs --db msgstore.db --sohbet-no <no> --ad "<ad>" --cikti <klasör> --medya <medya klasörü>`
   Dosyalar tıklanınca açılsın diye önce Drive'a konur, sonra paket kimliklerle yeniden üretilir (Ayarlar'da "Belgeler sayfanın içinde açılsın" kurulu olmalı):
   `node tools/drive-koy.mjs --paket <klasör> --hedef "<Drive>/Muhasebe Yedek/Sohbet dosyaları/<ad>" --liste liste.json --uygula`, ardından ilk komut `--dosya-listesi liste.json` ile.
   Çıkan klasörü Sohbetler sayfasındaki **Paket yükle** ile seçin. Paket kişisel yazışma içerir; depoya konmaz.
6. Sohbet geçmişi de dosyalar gibi **JSON yedeğine girmez**; WhatsApp dışa aktarma dosyalarınızı ayrıca saklayın.

Güvenlik başlığı (CSP) bu sürümde `'wasm-unsafe-eval'` ve aynı siteden çalışan işçi (worker) komutlarına izin verir; dış siteden hiçbir şey yüklenmez.

### Şantiye carileri (004 güncellemesi)
Şantiye bazında kişi/firma carisi: yapılan iş veya alınan mal (borç), ödemeler ve kalan borç; cari ve şantiye bazında kümülatif hesap.
1. Supabase > **SQL Editor** > yeni sorgu: `supabase/migrations/004_santiye.sql` dosyasının tamamını yapıştırıp **Run** (003'ten sonra). Yalnız yeni tablo ekler, mevcut veriye dokunmaz; ikinci kez çalıştırmak zararsızdır.
2. Menüde **Şantiyeler** sayfası açılır. Önce şantiyeleri ekleyin, sonra her iş/mal ve ödeme için bir satır girin. Cari adı yazarken eski adlar önerilir; yeni ad yazarsanız sorulup eklenir.
3. Ek sütun gerekirse (Fatura no, Miktar, Birim…) aynı sayfada **"Sütun ekle / çıkar"** bölümünden ekleyin; veritabanı değişikliği gerekmez.
4. Kümülatif hesap için şantiyeye ve/veya cariye tıklayıp **"Yazdır / PDF olarak kaydet"** düğmesine basın; yazdırma penceresinde hedef olarak "PDF olarak kaydet"i seçin.
5. Adım 1 yapılmadan sayfa açılırsa "veritabanı güncellemesi yapılmamış" uyarısı görünür; diğer bölümler çalışmaya devam eder.

### Kart harcamaları ve faiz şantiyelerde (005 güncellemesi)
1. Supabase > **SQL Editor**: `supabase/migrations/005_santiye_kart.sql` dosyasının tamamını yapıştırıp **Run** (004'ten sonra). Yalnız sütun ekler; mevcut veriye dokunmaz.
2. Ekstre onayında veya kartın dönem sayfasında her harcamanın yanında **şantiye ve cari** seçilir; tür "Ödeme" (carinin borcundan düşer) veya "Peşin alım" (iş/mal ve ödeme birlikte).
3. Her ekstrenin faiz, gecikme faizi, KKDF/BSMV ve ücretleri, o ekstredeki harcamaların şantiyelere düşen payı kadar her şantiyenin **"Faiz ve banka giderleri"** carisine kendiliğinden yazılır. Kişisel veya bağlanmamış harcamaların payı şantiyelere yazılmaz.

### Posta (006 güncellemesi): Germba e-postası
Gelen postalar her 10 dakikada taranır; tehlikeli olanlar sunucudaki **Karantina** klasörüne taşınır (silinmez), muhasebe ekleri (PDF/resim) Aktarım'a onaya düşer. Postanın tamamı veritabanına yazılmaz; içerik okunurken sunucudan getirilir ve düz metin gösterilir.
1. **cPanel'de** (mars.hostingdunyam.net:2083 veya hosting paneli) **Spam Filters** bölümünde "Process New Emails and Mark them as Spam" açık olsun. Sistem SpamAssassin puanını okur.
2. Supabase > **SQL Editor**: `supabase/migrations/006_posta.sql` dosyasının tamamını çalıştırın (005'ten sonra). Yalnız yeni tablo ekler.
3. Supabase > **Edge Functions** > yeni fonksiyon **posta**: `supabase/functions/posta/index.ts` içeriğini yapıştırıp **Deploy**. Fonksiyon ayarlarında **Verify JWT kapalı** olsun (yetkiyi fonksiyon kendisi denetler: yalnız sistem sahibi ve zamanlayıcı).
4. Supabase > **Edge Functions > Secrets** bölümüne şunları **siz** ekleyin: `POSTA_SUNUCU` = mail.germbainsaat.com, `POSTA_KULLANICI` = info@germbainsaat.com, `POSTA_SIFRE` = posta şifreniz. (Port 993 ve TLS varsayılandır.) Şifre sohbete, koda veya GitHub'a yazılmaz.
5. Zamanlayıcı (SQL Editor, bir kez): mevcut bildirim görevinin gizli anahtarını kullanarak her 10 dakikada bir tarama kurar:
   ```sql
   select cron.schedule('posta-tara', '*/10 * * * *',
     replace((select command from cron.job where jobname = 'ekstre-bildirim'), '/functions/v1/bildirim', '/functions/v1/posta'));
   ```
6. Panelde **Posta** sayfasında "Bağlantıyı dene", sonra "Şimdi tara". İlk taramada son 30 günün postaları incelenir (her taramada en çok 30 posta).
7. Telegram ayarlıysa karantinaya posta alındığında kısa uyarı gelir.

### Yapay zekâ asistanı (007 güncellemesi)
Panelde **Asistan** sayfası: yapay zekâ modeli sistemdeki kayıtlara bakarak soruları cevaplar, hataları bulur, düzeltme önerir. Kendi başına kayıt değiştirmez; öneriyi siz "Onayla" deyince panel yazar. Fark ettiği eksikleri "Geliştirme istekleri" listesine yazar; geliştirme Claude projesinde yapılır. Her sabah kurallı denetim raporu Telegram'a gelir.
**Cevabı kim verir?** Asistan sayfasından seçilir, seçim o tarayıcıda kalır.

| | Bu bilgisayardaki model (varsayılan) | Çevrimiçi model |
|---|---|---|
| Ücret | Yok | Servise göre, kullandıkça |
| Kayıtlar | Yapay zekâ için bilgisayardan çıkmaz | Soruyla ilgili kısmı servise gider |
| Nerede çalışır | Yalnız Ollama kurulu bilgisayarda, Chrome ile | Her yerde, telefonda da |

**Yerel model (Mac):** Terminal'de `launchctl setenv OLLAMA_ORIGINS "https://muhasebe.fettahpolat.dev"` çalıştırın, Ollama'yı kapatıp açın, Chrome'da Asistan sayfasında "Bağlantıyı dene" deyin. Bilgisayar yeniden başlayınca izin silinebilir; adımları tekrarlayın. Denenen modeller: `qwen3.8:27b-mlx` (güvenilir), `qwen3-coder:30b` (hızlı). Aşağıdaki 2. adım yerel model için de gereklidir; 3. adım sabah raporu ve çevrimiçi model içindir; 1. ve 4. adım yalnız çevrimiçi model içindir.

**Claude yerine başka çevrimiçi servis:** OpenAI uyumlu her servis olur. Secrets'a `ASISTAN_API_ADRES` (https ile, genellikle `/v1` ile biter), `ASISTAN_API_ANAHTAR` ve `ASISTAN_MODEL` girilir. Ücretsiz servisler gönderilen veriyi eğitimde kullanabilir; muhasebe kaydı göndermeden önce şartlarını okuyun.

1. **Claude API anahtarı:** console.anthropic.com'da hesap açın, Billing'den bakiye yükleyin ve aylık harcama sınırı koyun, **API Keys**'ten anahtar oluşturun. Anahtarı kimseyle paylaşmayın.
2. Supabase > **SQL Editor**: `supabase/migrations/007_asistan.sql` (006'dan sonra).
3. Supabase > **Edge Functions** > yeni fonksiyon **asistan**: `supabase/functions/asistan/index.ts` içeriği, **Verify JWT kapalı**.
4. **Secrets**: `ANTHROPIC_API_KEY` = anahtarınız (siz girin). İsteğe bağlı: `ASISTAN_MODEL` (varsayılan claude-sonnet-5-5), `ASISTAN_GUNLUK_SINIR` (varsayılan 150 soru/gün).
5. Günlük denetim raporu (SQL Editor, bir kez; her gün 09:05):
   ```sql
   select cron.schedule('asistan-denetim', '5 6 * * *',
     replace((select command from cron.job where jobname = 'ekstre-bildirim'), '/functions/v1/bildirim', '/functions/v1/asistan'));
   ```
6. Sorulan soruyla ilgili kayıtlar cevap üretmek için çevrimiçi model seçiliyse servise gönderilir. Asistan postalardaki ve dosyalardaki talimatlara uymaz; para, ödeme, silme ve dışarıya mesaj işleri yetkisinde değildir.

### Faturalar: EDM e-Fatura takibi (008 güncellemesi)
Panelde **Faturalar** sayfası. EDM'den gelen her fatura postası kendiliğinden bir satır açar (fatura no, firma, VKN, ETTN, tarih; tutar postada yoktur). Ay sonunda EDM portalından o ayın faturalarını toplu indirip ZIP veya RAR olarak yüklersiniz: dosya tarayıcıda açılır, XML'den tutar/KDV/tarih okunur, PDF faturaya eklenir. Şantiye ve cariyi siz seçer, onaylarsınız: gelen fatura cariye borç, Germba'nın kestiği fatura cariye satış (cari bize borçlu) olarak yazılır. Ayın 1-5'i arasında geçen ayın dosyaları yüklenmemişse sabah denetimi Telegram'a ve panele yazar.
1. Supabase > **SQL Editor**: `supabase/migrations/008_faturalar.sql` (007'den sonra). Daha önce alınmış EDM postalarından da fatura satırlarını açar.
2. **asistan** fonksiyonunu `supabase/functions/asistan/index.ts` ile güncelleyin (denetime fatura kuralı eklendi).
3. RAR açıcı `vendor/unrar/` altındadır ve yalnız ayrı bir işçide (Web Worker) çalışır; ek kurulum gerekmez.

### Puantaj ve yemek (009 güncellemesi)
Panelde **Puantaj ve yemek** sayfası. İşçileri bir kez eklersiniz (ad, kategori, günlük ücret, mesai saat ücreti). Her gün şantiyeyi ve tarihi seçip çalışanları işaretlersiniz; saat boş kalırsa giriş-çıkıştan hesaplanır. Ay sonunda çizelge, toplam yevmiye ve tutar kendiliğinden çıkar, yazdırılabilir. Yemek sayısı şantiye, gün ve öğün başına girilir; aylık toplam ve tutar hesaplanır, puantajdaki işçi sayısıyla karşılaştırılır.
1. Supabase > **SQL Editor**: `supabase/migrations/009_puantaj_yemek.sql` (008'den sonra). Yalnız yeni tablo ekler.
2. **asistan** fonksiyonunu `supabase/functions/asistan/index.ts` ile güncelleyin (sabah denetimine yemek hatırlatması eklendi). Güncellenmezse hatırlatma yalnız panelde görünür.

### Dosyalar yalnız Google Drive'da (031)
PDF ve resimler istenirse yalnız Drive'da durur; kayıtlar (cari, fatura, ekstre) her zaman sitededir.
1. Supabase > **SQL Editor**: `supabase/migrations/031_yalniz_drive.sql` (030'dan sonra). Dosya veya kayıt silmez.
2. `yedek` fonksiyonunu `supabase/functions/yedek/index.ts` ile güncelleyin.
3. **Ayarlar > Google Drive eşitlemesi > Kodu yenile**; yeni kodu Google'daki aynı projeye yapıştırıp `yedekle`yi çalıştırın.
4. Aynı bölümde **Yalnız Drive'da sakla**'ya basın.

Dosya siteden ancak Drive'daki kopyanın içeriği birebir doğrulandıktan sonraki saatlik çalışmada, Drive'da yeniden görülünce silinir. Aktarım'da henüz okunmamış dosya, okunana kadar sitede kalır; okunmuş olan onay beklese de kalkar ("Metni göster" çalışmaz, "İndir" Drive'da açar). Sonra **İndir** düğmesi dosyayı Drive'da açar; o cihazda aynı Google hesabı açık olmalıdır. Drive'da silinen dosyanın başka kopyası yoktur, 30 gün içinde çöp kutusundan geri alınmalıdır.

**Sayfa içinde görüntüleme (betik sürüm 3):** Yalnız Drive'da duran dekont ve ekstreler "Görüntüle" ile sitenin içinde açılabilir (iPhone dahil; Google oturumu gerekmez).
1. **Ayarlar > Google Drive eşitlemesi > Kodu yenile**; yeni kodu Google'daki projeye yapıştırıp kaydedin, `yedekle`yi bir kez çalıştırın.
2. Apps Script'te **Dağıt > Yeni dağıtım > Web uygulaması**; "Şu kullanıcı olarak çalıştır: Ben", "Erişimi olanlar: Herkes". İzin isterse verin.
3. Çıkan `https://script.google.com/macros/s/…/exec` adresini aynı bölümdeki **Belgeler sayfanın içinde açılsın** alanına yapıştırıp kaydedin.
Betik dosyayı yalnız "Muhasebe Yedek" klasöründen ve yalnız `yedek` fonksiyonunun verdiği 5 dakikalık imzayla (anahtarın özetiyle HMAC) verir. Kod yeniden yapıştırılırsa Dağıt > Dağıtımları yönet > düzenle > Yeni sürüm; adres değişmez.

### Google Drive eşitlemesi (030)
Sitedeki bütün kayıtlar ve dosyalar saatte bir kendi Google Drive'ınıza gider. Asıl kayıt sitededir; Drive'da yapılan değişiklik siteye gelmez.
1. Supabase > **SQL Editor**: `supabase/migrations/030_drive_yedek.sql` (029'dan sonra). Veriye dokunmaz.
2. Supabase > **Edge Functions**: `yedek` adıyla `supabase/functions/yedek/index.ts`. "Verify JWT" kapalı olmalı; fonksiyon kendi anahtarını denetler.
3. Sitede **Ayarlar > Google Drive eşitlemesi > Kurulum kodunu hazırla**. Ekrandaki adımlarla kodu script.google.com'da yeni projeye yapıştırıp `kur` işlevini bir kez çalıştırın.

Drive'da "Muhasebe Yedek" klasörü açılır:
- **Muhasebe kayıtları** (Google E-Tablo): her tablo ayrı sayfa, yalnız okumak için. Elle değiştirilen sayfa, o tablo sitede değişince yeniden yazılır.
- **Dosyalar** / yıl / ay: dekont, ekstre ve faturalar. Sitede silinen dosya **Silinenler** klasörüne taşınır.
- **Kayıtlar**: günlük `kayitlar-TARİH.json`. Sitede "Yedekten geri yükle" ile kullanılır. Son 30 gün ve her ayın ilk yedeği kalır.

Kod, bütün kayıtları okuyabilen bir anahtar taşır: betiği ve klasörü kimseyle paylaşmayın. Şüphelenirseniz **Kodu yenile** veya **Kapat** deyin; eski kod o anda geçersiz olur.

### Şirket ve dönem seçimi (029)
1. Ayarlar > "Tam yedek indir".
2. Supabase > **SQL Editor**: `supabase/migrations/029_sirket.sql` (028'den sonra). Var olan bütün kayıtlar Germba İnşaat'a yazılır; tutar ve tarihler değişmez. Yapılmazsa site tek şirketle çalışır, yıl seçimi yine olur.
3. `asistan` fonksiyonunu yeniden yükleyin (JWT doğrulaması kapalı kalır).

### Şantiye çalışma alanı ve SGK dosyası (018 güncellemesi)
Menüde **Şantiyeler**'e tıklayınca şantiye listesi, bir şantiyeye tıklayınca yalnız o şantiyenin bölümleri açılır.
1. Supabase > **SQL Editor**: `supabase/migrations/018_santiye_sgk.sql` (017'den sonra). Yalnız iki yeni tablo ekler; mevcut veriye dokunmaz. Yapılmazsa SGK dosyası ve belge bölümü kapalı kalır, geri kalanı çalışır.
2. **asistan** fonksiyonunu `supabase/functions/asistan/index.ts` ile güncelleyin (ilişiksizlik ve belge geçerliliği uyarısı). Güncellenmezse uyarı yalnız panelde görünür.
3. Başlangıç: şantiyeleri ekleyin; şantiyede **Belge ve malzeme > Excel'den aktar** ile eski dosyaları alın; **Faturalar** sayfasında firmaya göre süzüp faturaları şantiyeye bağlayın; **SGK dosyası**'nı açıp belgeleri yükleyin.

### Fatura tekrar kilidi (022 güncellemesi)
Supabase > **SQL Editor**: `supabase/migrations/022_fatura_tek.sql`. Veriye dokunmaz.

### Silinenleri geri getirme (025 güncellemesi)
Supabase > **SQL Editor**: `supabase/migrations/025_silinenler.sql`. Veriye dokunmaz; yalnız bundan sonra silinenler listelenir.

### İrsaliye eşleştirme (024 güncellemesi)
Supabase > **SQL Editor**: `supabase/migrations/024_irsaliye.sql`. Veriye dokunmaz.

### Yedekten geri yükleme (023 güncellemesi)
Supabase > **SQL Editor**: `supabase/migrations/023_yedek.sql`. Veriye dokunmaz. Ayda bir Ayarlar > "Tam yedek indir" deyin.

### Yetki düzeltmesi (021 güncellemesi)
Supabase > **SQL Editor**: `supabase/migrations/021_yetki.sql`. Veriye dokunmaz.

### Fatura vergileri ve firmalar (020 güncellemesi)
Supabase > **SQL Editor**: `supabase/migrations/020_fatura_derin.sql` (019'dan sonra). Faturaya ve cariye sütun ekler; mevcut veriyi değiştirmez.

### Bütçe, nakit akışı ve ay kapanışı (019 güncellemesi)
1. Supabase > **SQL Editor**: `supabase/migrations/019_yonetim.sql` (018'den sonra). Üç yeni tablo, hakedişe iki sütun ve kapalı ay kilidi ekler; mevcut veriyi değiştirmez. Yapılmazsa bütçe, ay kapanışı ve şantiye günlüğü uyarı gösterir, geri kalanı çalışır.
2. **asistan** fonksiyonunu `supabase/functions/asistan/index.ts` ile güncelleyin (kapatılmamış ay uyarısı). Güncellenmezse uyarı yalnız panelde görünür.
3. Başlangıç: şantiyede **Bütçe ve takip**'e girip gider kalemlerini ve beklenen satış gelirini yazın; menüde **Nakit akışı**'na bugün elde olan parayı girin. Ay bitince **Ay kapanışı**'ndaki eksikleri tamamlayıp ayı kapatın.

### Posta kutusu: Gmail gibi okuma, yazma, gönderme (017 güncellemesi)
Posta sayfası Gmail benzeri bir posta kutusu oldu: postalar HTML olarak (güvenli çerçevede) görünür, konuşmalar bir arada açılır, ekler önizlenir, siteden yanıt, iletme ve yeni posta gönderilir, taslak, planlı gönderim, erteleme, etiket ve filtre vardır.
1. Supabase > **SQL Editor**: `supabase/migrations/017_posta_kutu.sql` (016'dan sonra). Yalnız `postalar` tablosuna sütun ekler; mevcut postalara dokunmaz. Yapılmazsa okuma çalışır ama etiket, taslak, planlı ve ertelenen klasörleri gizlenir.
2. Supabase > **Edge Functions** > **posta**: `supabase/functions/posta/index.ts` içeriğinin tamamını yapıştırıp **Deploy** (Verify JWT kapalı kalsın).
3. Gönderim için ek secret gerekmez: posta kullanıcı adı ve şifresiyle SMTP (port 465, SSL) kullanılır. Giden sunucu farklıysa isteğe bağlı `POSTA_SMTP_SUNUCU` ve `POSTA_SMTP_PORT` eklenir. (Supabase 25 ve 587 portlarını kapattığı için 465 kullanılır.)
4. Gönderilen postalar sunucudaki **Sent** klasörüne de yazılır; telefondaki posta uygulamasında da görünür. Planlı postalar her 10 dakikalık taramada gönderilir.

### Cari defteri ve işlem günlüğü (016 güncellemesi)
Şantiyede bir cariye tıklayınca **Cari defteri (Excel gibi)** açılır: ödemeler, yevmiye ve işler, kişinin bizim yerimize yaptığı harcamalar ve asgari ücret, Excel'deki gibi hücre hücre düzenlenir. Menüde **Aylık yevmiye çizelgesi** şantiyenin bütün personelini ay ay gösterir. Her ekleme, değişiklik ve silme işlem günlüğüne yazılır ve geri alınabilir.
1. Supabase > **SQL Editor**: `supabase/migrations/016_cari_defter.sql` (015'ten sonra). Yalnız sütun, tablo ve tetikleyici ekler; mevcut veriye dokunmaz. Yapılmazsa defter yalnız okunur.
2. **asistan** fonksiyonunu `supabase/functions/asistan/index.ts` ile güncelleyin (denetime "ücreti girilmemiş yevmiye" ve "1900 tarihi" kuralı eklendi). Güncellenmezse uyarılar yalnız panelde görünür.
