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
2. **New project**: ad `ekstre-takip`; güçlü bir veritabanı şifresi belirleyip saklayın;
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
1. GitHub'da **New repository**: ad `ekstre-takip`. Ücretsiz hesapta Pages için **Public** seçin.
   Depoda yalnızca program kodu durur; kayıtlarınız Supabase'dedir.
2. Zip dosyasını bilgisayarda açın. Depoda **uploading an existing file** bağlantısına tıklayın,
   `ekstre-takip` klasörünün **içindeki** dosya ve klasörleri sürükleyin, **Commit changes**.
   (`index.html` deponun en üst düzeyinde görünmeli.)
3. **Settings > Pages > Source: Deploy from a branch**, Branch: `main`, klasör: `/ (root)`, **Save**.
4. Birkaç dakika sonra adres: `https://KULLANICIADINIZ.github.io/ekstre-takip/`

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
- Sekme kapanınca veya 30 dakika işlem yapılmayınca yeniden şifre istenir.
- Tam kart numarası, CVV, IBAN, TC kimlik numarası ya da banka şifresi **girmeyin**; açıklama alanlarına da yazmayın.
- Ayda bir **Yedek indir** yapın.

## Güncelleme
Yeni sürümde GitHub'daki dosyaları değiştirirken kendi `js/config.js` dosyanızı koruyun.
