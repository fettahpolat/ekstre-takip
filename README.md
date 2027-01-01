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

## Şifremi unuttum
Giriş ekranında e-postayı yazıp "Şifremi unuttum"a basınca Supabase bir yenileme bağlantısı gönderir. Bağlantı siteyi açar ve "Yeni şifre belirle" ekranı gelir (en az 8 karakter, iki kez). Bağlantı yanlış adrese giderse Supabase > Authentication > URL Configuration'da Site URL ve Redirect URLs site adresini içermelidir.

## Geliştirme
`npm test` (veya `node --test tests/*.test.mjs`) · motor değişirse `node tools/fonksiyon-uret.mjs` · veritabanı kuralları için `tests/rls_*_test.sql` (yerel PostgreSQL'de, örn. `psql -f tests/rls_009_test.sql`)

## Para hareketleri, cari ve gelen kutusu (v2, 1. aşama)
- **Para hareketleri:** kim, nasıl, kime, ne için; nakit dahil. Kart borcuna yapılan hareket kartın ödemesi sayılır (faiz, asgari ve hatırlatmalar buna göre). Aynı ödeme iki kez sayılmaz.
- **Cari:** Germba'nın size borcu. Germba alımını siz ödediyseniz artar; Germba veya sahibi size ya da kartınıza para verirse azalır. Kendi paranızı karta yatırmak cariyi değiştirmez (harcama zaten ekstre satırı olarak yazıldı).
- **Gelen kutusu:** dosya, yapıştırılan metin, WhatsApp sohbet dışa aktarması ve Excel satırları önce kutuya düşer; her biri tek bir durumdadır (onay bekliyor, işlendi, işlenemedi, mükerrer şüphesi, ilgisiz). Hiçbiri kendiliğinden hareket olmaz.
- **Arşiv:** dekont ve ekstre dosyaları özel kovada durur; aynı dosya ikinci kez saklanmaz.
- Ekstre harcamaları Germba veya kişisel olarak ayrılır; ortak limitli kartlar için tarihli limit geçmişi tutulur.

## Sohbetler ve dekont okuma (v2, 2. aşama)
- **Pencereli görünüm:** Menünün altındaki Görünüm seçiminden "Pencereli" seçilince sayfalar bilgisayarda taşınabilir pencerelerde, yan yana açılır.
- **Sohbetler (032):** iPhone'daki WhatsApp düzeni: sohbetler, aramalar, yıldızlı; sabitleme, arşiv, favori, okunmamış (037), bütün mesajlarda arama, kişi bilgisi, medya galerisi, dışa aktarma, WhatsApp'ta hazır yazı açma; kişinin telefon numarası (036), baloncuklar, yanıtlar, tepkiler, belge ve fotoğraf önizlemesi; mesajlarda, belge ve resim içinde işaretlemeli arama (035), tarihe gitme ve işlenmemiş belgeler listesi. Telefon yedeğinden `tools/whatsapp-paket.mjs` ile üretilen paket "Paket yükle" ile eklenir; WhatsApp'ın kendi dışa aktarma dosyası da Aktarım sayfasından alınır. Aynı sohbet yeniden yüklenince yalnız yeni mesajlar eklenir. "Hareket yap" para hareketi önerisi açar; kayıt sizin onayınızla olur. Yapı: `docs/SOHBET_MIMARISI.md`.
- **Dekont okuma:** PDF metni ve resim (OCR) tarayıcıda okunur; tutar, tarih, taraflar ve IBAN/kart son 4 hanesi önerilir. Yapay zekâ veya dış servis kullanılmaz. Öneriler toplu tabloda onaylanır; OCR sonuçları işaretli gelmez.
- **Ekstre PDF'i:** Aktarım'a yüklediğiniz hesap özeti kendiliğinden ekstre olarak tanınır (şimdilik Yapı Kredi düzeniyle doğrulandı). Kart son 4 haneyle eşleşir (yoksa "Yeni kart oluştur"), dönem, kesim/son ödeme, borç, asgari, faiz ve taksitler okunur; alışveriş, ödeme ve iade satırları onay tablosunda gelir, satır toplamı dönem borcunu tutturmazsa uyarır. Aynı dönem ekstresi veya aynı işlem varsa mükerrer diye işaretlenir. Ad, adres ve tam kart numarası saklanmaz. Başka banka düzeni okunamazsa eksik alanlar yazılır, uydurulmaz.
- **Kart ekstreleri:** kart ve dönem seçin, site ekstreyi banka düzeninde hazırlar ve yazdırır. Yüklenen dönem bankanın rakamlarıyla, gelmeyen dönem kayıtlarınızdan tahminle gösterilir. Dönemler birbirine bağlıdır; sitenin hesabı bankanınkiyle alan alan karşılaştırılır. Çıktı banka belgesi değildir.
- Önceki ödemelerden öğrenme: aynı satıcı/gönderen adı için daha önce kaydettiğiniz "ne için / kime" seçimi öneri olarak getirilir.

## Şantiye carileri (004)
- Şantiyeler (örn. Belen Sarımazı, Mustafa Kemal), cariler (kişi/firma) ve cari hareketleri: iş/mal (borç) veya ödeme; tarih, tutar, açıklama ve kullanıcının eklediği serbest sütunlar.
- Kalan borç ve kümülatif hesap hareketlerden kuruşu kuruşuna hesaplanır; cari ve şantiye bazında süzülür, yazdırılıp PDF olarak kaydedilir.
- Hareketi olan şantiye veya cari silinemez.
- Kart harcaması şantiyedeki bir cariye bağlanabilir (ödeme veya peşin alım); ekstre faizi, gecikme faizi, KKDF/BSMV ve ücretler şantiyelere harcama payına göre kuruşu kuruşuna bölünüp "Faiz ve banka giderleri" carisinde görünür (005).

## Posta (006)
- Germba e-postası (IMAP) Supabase'deki `posta` fonksiyonu ile her 10 dakikada taranır. Güvenlik: SpamAssassin puanı, SPF/DKIM/DMARC, benzer alan adı ve kurum taklidi, IBAN değişikliği ve şifre isteyen dolandırıcılık kalıpları, tehlikeli ekler (program, çift uzantı, makrolu Office, adı PDF içi program).
- Tehlikeli/engelli posta sunucuda Karantina klasörüne taşınır (silinmez, geri alınabilir). Muhasebe ekleri belge arşivine ve gelen kutusuna (onay için) girer.
- Postanın tamamı saklanmaz: başlık, 300 karakter önizleme ve güvenlik sonucu tutulur; içerik okunurken sunucudan getirilir (017'den beri temizlenmiş HTML; betik hiçbir zaman çalışmaz).
- 010 (Gmail tarzı kutu): klasörler (Gelen, Okunmamış, Yıldızlı, Önemli, Arşiv, Karantina, Çöp kutusu), kategoriler (Birincil, Faturalar, Banka, Resmi kurum, Şantiye ve tedarikçi, Bildirim), toplu seçim, `kimden:` / `konu:` / `ek:` araması. Çöpe atılan posta sunucuda çöp klasörüne taşınır; kalıcı silme yalnız çöp kutusundan ve onayla yapılır.
- 010 güvenlik eklemeleri: ek içerik taraması (zip içinde program, şifreli zip, gizli makro, PDF içinde komut/gömülü dosya, RTF nesnesi, sahte giriş sayfası), banka/kamu alan adlarına benzeyen sahte alanlar, Kiril/punycode harfler, riskli uzantılar, yanıltıcı bağlantılar, şirket adı taklidi. İsteğe bağlı `VIRUSTOTAL_KEY` secret'ı eklenirse eklerin yalnız SHA-256 özeti virüs veritabanında sorulur.
- 017 (Gmail gibi posta kutusu, `js/posta-ui.js`): HTML posta güvenli çerçevede (betik çalışmaz, uzak resimler izinle; izleme pikseli engellenir), konuşma görünümü, ek önizleme (PDF sayfaları, resim) ve indirme, yanıtla / tümünü yanıtla / ilet, yeni posta (biçimlendirme, Cc/Bcc, sürükle bırak ek, kişi önerisi), otomatik taslak, gönderimi geri al, planlı gönderim, erteleme, etiketler, filtreler, Gmail arama komutları (`from:`, `to:`, `subject:`, `has:attachment`, `is:unread`, `label:`, `before:`, `older_than:`, `larger:`, `-` ve `OR`), klavye kısayolları (`c`, `j/k`, `e`, `#`, `r`, `a`, `f`, `g i` …). Saf çekirdek `js/posta-kutu.js`; gönderim fonksiyonda SMTP 465 ile, gönderilen posta Sent klasörüne de yazılır.
- Kod: `js/posta-analiz.js` (kurallar), `js/posta-kutu.js` (konuşma, arama, filtre, HTML temizleme, yanıt taslağı), `js/posta-tarayici.js` (IMAP/SMTP çekirdeği), `tools/posta-govde.ts` → `node tools/posta-uret.mjs` → `supabase/functions/posta/index.ts`.

## Şantiye çalışma alanı ve SGK dosyası (018)
- Şantiyeler listesinden seçilen şantiyede yalnız o şantiyenin kayıtları görünür: özet ve bekleyen işler, cariler, SGK dosyası, taşeron ve işçi, çek ve daire, belgeler. Toplu görünümler menüde "Tüm şantiyeler" altındadır.
- SGK dosyası: ruhsat başına dosya, belge kontrol listesi, asgari işçilik tahmini, aylık bildirge ve prim durumu, çalışan listesi. Sicil ve kimlik numarası tutulmaz.
- Kod: `js/santiye-isler.js`, `js/santiye-sgk.js` (saf), `js/santiye-ui.js`. Araştırma: `docs/SGK_ARASTIRMASI.md`.

## Panel, borç yaşları ve aylık rapor
Panel şirketin genel durumunu ve sıradaki hazırlık adımlarını gösterir. **Aylık patron raporu** tek sayfa PDF olarak kaydedilir.

## Fatura firmaları, KDV hazırlığı ve malzeme fiyatları (020)
Faturası gelen firma bir kez tanıtılır; faturaları şantiyeye bağlanır. Yüklenen e-faturalardan ayın KDV'si, müşavir için Excel paketi ve malzeme fiyat geçmişi çıkar. **Ara** sayfası bütün kayıtlarda ad, numara ve tutar arar.

## Bütçe, nakit akışı ve ay kapanışı (019)
- Şantiyede **Bütçe ve takip:** bütçe ile gerçekleşen maliyet, kâr / zarar, nakit akışı, ay kapanışı, şantiye günlüğü. **Taşeron ve işçi > Hakediş icmali** teminatlı hesap özeti, **Cariler > Mutabakat** imzalatılacak döküm verir. Şirket geneli nakit akışı ve şantiyelerin kâr / zararı menüde Finans altındadır.
- Kapatılan ayın cari kayıtlarını veritabanı kilitler; ay yeniden açılabilir.
- Kod: `js/butce.js`, `js/nakit.js`, `js/ay-kapanis.js` (saf), `js/yonetim-ui.js`. Bütün akış: `docs/TASARIM.md`.

## Asistan (007)
- Panelde Asistan sayfası: Claude (Anthropic API, Supabase `asistan` fonksiyonu) veriyi okuma araçlarıyla sorgular, kurallı denetimi çalıştırır, düzeltme önerisi ve geliştirme isteği yazar. Öneriler yalnız kullanıcı onayıyla panelden uygulanır; yazılabilir tablo/alanlar `js/asistan.js` içindeki YAZILIR listesindedir, silme yoktur.
- Günlük denetim `js/denetim.js`: eksik ekstre, onay bekleyenler, tehlikeli ve IBAN değişikliği postaları, mükerrer harcama, şantiyeye bağlanmamış Germba harcaması, fazla ödenmiş cari, dekontsuz hareket. Panelde ve her sabah Telegram'da.
- Kod: `js/denetim.js`, `js/asistan.js`, `tools/asistan-govde.ts` → `node tools/asistan-uret.mjs` → `supabase/functions/asistan/index.ts`.

## Faturalar (008)
- EDM'den gelen "e-Faturanız var" / "e-Fatura" postası kaydedilince veritabanı tetikleyicisi (`edm_fatura_ac`) `faturalar` tablosuna satır açar (durum `bildirim`).
- Aylık toplu indirme (ZIP/RAR) panelde açılır: `js/fatura.js` (UBL-TR okuma, PDF eşleştirme, cari/şantiye önerisi), RAR için `vendor/unrar/isci.mjs` (node-unrar-js, ayrı Web Worker). Onaylanan fatura `cari_hareketleri`ne yazılır (gelen: `borc`, giden: `satis`) ve `islendi` olur; hareket silinirse fatura `dosya` durumuna döner.
- Günlük denetim: geçen ayın dosyası yüklenmemiş fatura bildirimleri (ayın 1-5'i yüksek öncelik).

## Puantaj ve yemek (009)
- Kâğıt formların karşılığı: GI-PNT-01 puantaj → `isciler` + `puantaj` (işçi başına günlük satır: giriş/çıkış, saat, fazla mesai, yevmiye, yapılan iş); GRM-YMK-01 yemek → `yemek_kayitlari` (şantiye, gün ve öğün başına sayı).
- Panelde **Puantaj ve yemek** sayfası: günlük giriş (işaretle, kaydet), aylık çizelge (gün gün yevmiye, gün/saat/mesai/tutar toplamı, yazdır/PDF), yemek dökümü (puantajdaki işçi sayısıyla yan yana), işçi listesi.
- Hesaplar `js/puantaj.js` (saf, kuruşla). Tutar = yevmiye × günlük ücret + mesai saati × saat ücreti; ücret gün girilirken satıra kopyalanır, sonradan değişse eski aylar bozulmaz.
- Günlük denetim: son 7 günde işçi çalışmış ama yemek sayısı girilmemiş günler; ayın 1-5'i geçen ayın döküm hatırlatması.

## Şantiye muhasebesi (011)
- Menüde Şantiye grubunda dört yeni sayfa: **Proje kümülatifi**, **Ortak gider ve virman**, **Taşeron hakediş ve yevmiye**, **Asgari ücret bordrosu**. Hesaplar `js/santiye-hesap.js` (saf, kuruşla).
- `cari_hareketleri` yeni sütunlar: `kategori`, `blok`, `odeyen` (varsayılan Germba; başkasıysa virman), `fatura_turu` (resmi / gayri_resmi / slip), `odeme_turu`, `kaynak` (otomatik satırın anahtarı, tekil). `cariler.tur` (taşeron, tedarikçi, ortak, personel, kurum, müşteri). `isciler.cari_id` işçiyi taşeron ekibine bağlar.
- `hakedisler`: metraj × birim fiyat; tetikleyici her hakedişi taşeron carisine borç olarak yazar, değişince günceller, silinince siler (`kaynak = hakedis:<id>`).
- `bordro`: aylık asgari ücret ve SGK; "ödendi" olunca tetikleyici taşeron carisine ödeme yazar, geri alınınca siler (`kaynak = bordro:<id>`). Kimlik ve banka numarası tutulmaz.
- Yevmiye: taşeron ekibinin biten aylardaki puantaj tutarı panelden tek tuşla cariye işlenir (`kaynak = yevmiye:<şantiye>:<cari>:<ay>`); puantaj sonradan değişirse "Tutarı güncelle" çıkar.
- Gayri resmi kayıtlar kümülatife girer, resmi rapor ve listelere girmez.
- Günlük denetim: ay bitiminden 10 gün sonra ödenmemiş asgari, son 30 günün virmanları, cariye işlenmemiş taşeron yevmiyesi, fatura türü seçilmemiş ortak giderler.
- Deneme modunda tetikleyici olmadığı için hakediş ve asgari cariye yansımaz; canlı veritabanında yansır.

## Çek, daire satışı, vergi-SGK (012)
- Menüde Finans grubu: **Çek takibi**, **Daire satışı ve taksitler**, **Vergi ve SGK ödemeleri**. Hesaplar `js/finans-hesap.js` (saf, kuruşla).
- `cekler`: verilen çek tedarikçinin carisine ödeme, alınan çek (daire alıcısından) alıcının carisine tahsilat yazar (`kaynak = cek:<id>`). Alınan çek ciro edilince ciro edilen carinin hesabına ödeme yazılır (`kaynak = ciro:<id>`). Karşılıksız / iptal olunca bu satırlar silinir.
- `daireler` (satış, malik, Germba'da kalan) ve `taksitler`: satış bedeli alıcı / malik carisine satış (`daire:<id>`), ödenen taksit tahsilat (`taksit:<id>`) olarak yazılır. Çekle ödenen taksiti çek kaydı yazar; çek karşılıksız çıkarsa taksit ödenmemiş sayılır. Eşit taksit planı kuruş farkını son taksite ekler.
- `vergi_odemeleri`: SGK prim, KDV tevkifatı, muhtasar, 7440 yapılandırma (ayın 25'i), 6183 tecil (ay sonu); ana tutar + gecikme zammı + komisyon. Şantiyesiz kayıt "genel" sayılır, her şantiye filtresinde görünür. Sicil numarası tutulmaz.
- `faturalar`: `mal_cinsi`, `gib_turu` (e-fatura / e-arşiv / kâğıt), `odeme_durumu` (ödenmedi / kısmen / ödendi). Faturalar sayfasında Ayrıntı ve ödeme durumu süzgeci.
- Günlük denetim: vadesi 7 gün içinde veya geçmiş verilen çek, vadesi gelip tahsil edilmeyen alınan çek, vadesine 5 gün kalan veya geçen vergi-SGK ödemesi, vadesi geçmiş daire taksiti.
- Deneme modunda tetikleyici yoktur; çek, daire ve taksit cariye canlı veritabanında yansır.

## Masraf listesi, tesellüm, banka dağıtımı, yapı denetim (013)
- Menüde Şantiye grubuna **Malzeme tesellümü**, **Yapı denetim**, **Sözleşmeler**, **Ortaklık**, **Masraf listesi**; Finans grubuna **Banka dağıtımı**, **Faiz dağılımı**, **Aylık ödemeler** eklendi. Hesaplar `js/isletme-hesap.js` (saf, kuruşla).
- Ortak gider satırına `kdv_orani` (%0/1/10/20), `belge_no`, `litre`, `plaka`. Masraf listesi 10 günlük dönemlerde (01-10, 11-20, 21-ay sonu) KDV oranına göre matrah + KDV çıkarır, akaryakıt ayrı sayfadır; Excel olarak indirilir. Gayri resmi satır listeye girmez.
- `para_hareketleri`: `santiye_id`, `cari_id`, `cari_yon`, `cari_odeyen`, `cari_yok`. Banka satırı cariye atanınca carisine yazılır (`kaynak = banka:<id>`); "Cariye ait değil" denince yazılmaz. Sayfa cari adı benzerliğinden öneri ve olası mükerrer uyarısı verir.
- `tesellum`: gelen malzeme (miktar, birim, fiyat, irsaliye). "Cariye yaz" işaretliyse ve fatura bağlanmamışsa tedarikçiye borç yazar (`tesellum:<id>`); fatura bağlanınca bu satır silinir.
- `yapi_denetim`: sözleşme (borç) ve ödeme, zemin iyileştirme ayrı kategori, ödeyen ve resmi / gayri resmi (`yd:<id>`).
- `ortaklik` (şantiye başına ortak payı), `sozlesmeler` (bedel, bitiş, PDF/foto belgesi), `abonelikler` + `abonelik_odemeleri` (elektrik, su, kira...; ödenince şantiyenin ortak giderine yazılır, `abonelik:<id>`).
- `kmh_hareketleri`: `santiye_id` ve `neden`; Faiz dağılımı kart ve ek hesap faizini harcamanın yapıldığı şantiyelere böler.
- Günlük denetim: son ödemesi 3 gün içinde veya geçmiş abonelik, dönemi biten masraf listesi ve KDV'siz slip, cariye atanmamış banka hareketi, 30 günü geçip faturası gelmeyen tesellüm.
- Otomatik satırlar (banka/tesellüm/yd/abonelik kaynaklı) cari ve ortak gider listesinde rozetle görünür; düzenleme kaynağından yapılır.

## Excel arşivinden aktarım (014)
- Menüde Belge ve iletişim grubuna **Arşivden aktar (Excel)** eklendi. Hesap `js/arsiv-aktar.js` (saf; testleri `tests/arsiv.test.mjs`, yalnız uydurma veriyle).
- Dosyalar tarayıcıda okunur, değiştirilmez. Her sayfada başlık satırı bulunur; yan yana tablolar (ör. ödemeler + yevmiye) ayrı blok olur. Blok türü tahmin edilir ve değiştirilebilir: ortak gider, cari ödemesi, yevmiye (cari borcu), maaş (cari alacağı), harcama (kişiye iade edilecek), asgari ücret bordrosu, vergi/SGK ödemesi, aktarma.
- Aktarılmayanlar: masraf listesi, mizan, banka/kart ekstresi, hakediş takip, gelen fatura listesi, tahsilat ve kümülatif tabloları (bunlar sistemde başka yerden gelir veya kayıtlardan hesaplanır).
- IBAN, TC kimlik, kart, hesap, sicil ve vergi no sütunları okunmaz; açıklamadaki bu tür numaralar `[gizli]` yapılır.
- Her satır içerikten üretilen `arsiv_anahtar` taşır (`cari_hareketleri`, `bordro`, `vergi_odemeleri`; kullanıcı başına tekil). Aynı dosya tekrar yüklenince eklenmez. Aynı şantiye, cari, tarih ve tutarla zaten kayıtlı satırlar "tekrar olabilir" diye işaretlenir ve varsayılan olarak atlanır.
- Tarihi boş veya "?" olan, eksi tutarlı ve "Toplam" satırları aktarılmaz; nedenleri satır numarasıyla listelenir. Ay yazıp yıl yazmayan yevmiye/bordro satırları için blokta yıl girilebilir; "Aralık → Ocak" geçişinde yıl kendiliğinden artar, "GERMBA İNŞ. BELEN ŞUBAT 2025" gibi ara başlıklar ay olarak kullanılır.
- Bordro satırları taşeron carisine bağlanmadan gelir (asgari ödemeler cari dosyalarında da yazılı olduğundan iki kez düşülmesin).

## Cari kartı (015)
Şantiyeler sayfasında bir cariye (veya Proje kümülatifinde bir satıra) tıklayınca carinin kartı açılır:
- **Kümülatif:** tarihli döküm, kalan borç, iş / mal veya ödeme ekleme, düzenleme, silme, yazdırma (PDF).
- **Ödemeler:** resmi, gayri resmi, slip ve asgari ayrı toplanır; ödeme şekli ve ödeyen kişi görünür.
- **Asgariler:** aylara göre kişi sayısı, asgari toplamı, ödenen, ödenecek ve ödeme tarihi; aya tıklayınca kişiler açılır.
- **Hakediş ve metraj:** iş kalemlerine göre toplam metraj ve tutar; hakediş ekleme ve düzenleme.
- **Cari bilgileri:** ad, tür, branş (kalıpçı, demirci, duvarcı, sıvacı...) ve kısa not. Kaydı olmayan cari silinebilir.

Şantiyeye cari eklerken yalnız ad, tür ve branş sorulur. `supabase/migrations/015_cari_kart.sql` carilere `brans` ve `notlar` sütunlarını ekler; çalıştırılmadıysa bu iki alan gizlenir, kart yine çalışır.

## Cari defteri: Excel gibi hücre hücre (016)
Mustafa Kemal kalıpçı carilerinin Excel düzeninden (EFT, yevmiye, asgari, harcama sayfaları) çıkarıldı. Cari sayfasında **Yevmiye, metraj, asgari defteri** sekmesindedir (ilk sekme Hesap ekstresi'dir, 038):
- **Dört bölüm:** Ödemeler (ödeme yapan, ödeme alan, tutar, şekil, resmi/gayri) · Yevmiye ve işler (ay, tür: yevmiye/maaş/metraj/diğer, iş, gün, ücret, toplam) · Harcamalar (kişinin kendi parasıyla yaptığı, kendisine iade edilecek harcamalar; Excel'deki "Alacaklı") · Asgari ücret (bordro tablosu).
- **Excel gibi:** hücreye tıklayıp yazılır, Enter kaydeder ve aşağı iner, Tab sağa geçer, Esc vazgeçer, Delete boşaltır, oklarla gezilir. `=5000-2250`, `31,5*3500` gibi dört işlem yazılabilir. Sayı `27.139,65` veya `27139.65`, tarih `14.09.2026`, ay `2026 ağustos` / `Kasım 2025` biçiminde okunur.
- **Satır sırası:** satır başındaki ⠿ sürüklenir (veya Alt+↑ / Alt+↓). Sıra `ayarlar` tablosunda durur, kayıtlar değişmez; "Tarih sırasına dön" ile kaldırılır.
- **Excel'den yapıştırma:** Excel'de satırları (başlık satırıyla veya başlıksız) seçip kopyalayın, defterde bir hücreyi seçip Ctrl+V. Başlık varsa sütunlar adına göre eşleşir ("Ödeme yapan", "Yömye Sayısı", "Toplam Alacak"...); "Toplam/Kalan" satırları ve zaten kayıtlı satırlar atlanır, eklenecekler onaya sunulur.
- **Özet:** toplam alacak (yevmiye gün sayısıyla) − toplam ödenen (resmi, gayri resmi, asgari ayrı) = kalan, yönüyle yazılır ("Germba'nın borcu" / "fazla ödenmiş"). Excel'deki `ABS()` yönü gizliyordu. Germba yerine ödeyenler (virman) ayrıca gösterilir.
- **Uyarılar:** ücreti girilmemiş yevmiye, 1900 gibi yanlış tarih, açıklamada soru ("bize mi ait?"), mükerrer olabilecek satır, ödenmemiş asgari, cariden başkasına yapılan ödeme.
- **Kilitli satırlar:** başka sayfadan gelenler (asgari, hakediş, çek, banka, kart) 🔒 ile görünür; kaynağından düzenlenir.
- **Excel'e indir:** Özet, Ödemeler, Yevmiye ve işler, Harcamalar, Asgari ücret sayfalarıyla .xlsx. Yazdır / PDF de var.
- **İşlem geçmişi:** her ekleme, değişiklik ve silme `islem_gunlugu` tablosuna veritabanı tetikleyicisiyle yazılır (eski ve yeni değer). Kullanıcı günlüğü değiştiremez veya silemez. "Geri al" işlemi tersine çevirir.
- **Aylık yevmiye çizelgesi** (Şantiye menüsü): Excel'deki "yömyeler" sayfası. Şantiye ve ay seçilir; her satır o kişinin carisine yevmiye alacağı olarak yazılır ("işlendi" işaretine gerek kalmaz). Önceki ay çalışıp bu ay satırı olmayanlar soluk taslak satır olarak gelir.
- `cari_hareketleri` yeni sütunlar: `donem`, `kalem`, `miktar`, `birim`, `birim_fiyat`, `alan`. Tutar sıfır olabilir (ücreti bekleyen yevmiye), eksi olamaz.
- Kod: `js/defter.js` (saf hesap; testleri `tests/defter.test.mjs`), `js/izgara.js` (veri bilmeyen ızgara), `js/defter-ui.js` (sayfa), `js/dom.js` (ortak DOM yardımcıları). Mimari: `docs/MIMARI.md`. Yapılan işler: `docs/ISLEM_GUNLUGU.md`.

## Şantiye ön muhasebesi: ekstre, kişi kartı, puantaj, dekont (038)
Paraşüt, Logo, Mikro gibi programlardaki cari ekstre, personel kartı ve ödeme eşleme düzeni şantiyeye uyarlandı. Günlük iş sol menünün ilk grubundadır: Cariler, Dekont işle, Personel ve puantaj, Faturalar, Hareketler tablosu, Çekler, Vergi ve SGK, Ödeme listesi.
- **Hesap ekstresi (cari sayfasının ilk sekmesi):** her cari kendi sayfasında Excel gibi: Tarih, İşlem, Açıklama, **Borç** (ödediğimiz), **Alacak** (yaptığı iş, mal, fatura), yürüyen **Bakiye**, resmi / gayri, ödeme şekli, ödeyen, parayı alan, karşılığı, dekont. Tutar hangi sütuna yazılırsa işlem ona göre ödeme ya da iş olur. Bakiyede A: cari alacaklı, B: fazla ödenmiş. Resmi giden ve gayri resmi giden ayrı süzülür, Excel'e iner.
- **Karşılığı (belge):** resmi giden her ödemenin dayandığı belge yazılır. Kişide bordro + SGK günü + puantaj, firmada e-fatura / e-arşiv ya da resmi fatura (en eski faturadan başlayarak dağıtılır). Bütün carilerin eksikleri Cariler > **Belge kontrolü**'nde. Gayri resmi ödemede belge aranmaz; resmi mi olduğu yazılmamışsa tahmin edilmez, sorulur.
- **Personel ve puantaj:** kişi kartında kimlik, iletişim, birden çok IBAN, SGK bilgisi, birden çok işe giriş ve çıkış, ücret ve ay ay puantaj / SGK günü / hakediş / resmi / gayri resmi ödeme. Bordroda ya da personel carisinde adı olup kartı olmayanlara tek düğmeyle kart açılır; aynı kişi ikinci kez açılmaz. **Puantaj** aylık çizelgedir: satır kişi, sütun gün (1, 0,5, 2, 0), Excel'den yapıştırılır; ay bitince "Yevmiyeleri cariye işle" kişinin carisine alacak yazar.
- **Dekont işle:** dekont seçilir, alıcının IBAN'ından kime ait olduğu bulunur ve hangi cariye, şantiyeye, resmi mi yazılacağı önerilir. Ödeme zaten yazılmışsa ikinci kez yazılmaz, dekont ona bağlanır; bekleyen asgariyse bordro ödendi olur. "Arşivi tara" WhatsApp'tan gelip okunmuş dekontlardan IBAN'ları toplar; yalnız işaretlediğiniz kaydedilir.
- **Gizlilik:** kimlik, telefon ve IBAN üç ayrı tablodadır (`kisi_bilgileri`, `is_donemleri`, `ibanlar`); yalnız sahip okur, sunucu anahtarı da okuyamaz. Ekranda kapalı gelir, "Göster" deyince açılır. Drive yedeğine, asistana ve işlem geçmişine girmez; elle indirilen yedeğe yalnız kutucuk işaretlenirse girer.
- Kurulum: `supabase/migrations/038_kisi_karti.sql` bir kez çalıştırılır; duran kayda dokunmaz. Çalıştırılmadan da site açılır, yeni bölümler uyarı gösterir.
- Kod: `js/cari-ekstre.js`, `js/karsilik.js`, `js/kisi.js`, `js/dekont-esle.js`, `js/iban.js` (kurallar); `js/cari-ekstre-ui.js`, `js/kisi-ui.js`, `js/dekont-ui.js` (sayfalar); testler `tests/kisi-cari.test.mjs`, `tests/rls_038_test.sql`.

## Cariler sayfası: cariler, belge kontrolü, tutmayan yerler, şantiyeler
Menüdeki "Cariler" budur (önceki adı Ön muhasebe masası). Yeni cari açma ve paket dışında veriyi değiştirmez; bütün rakamlar cari hareketlerinden hesaplanır ve cari kartıyla aynıdır.
- **Cariler:** her cari tek satır: yapılan iş, ödenen, kalan, resmi, gayri resmi, son hareket ve durum (borçluyuz, fazla ödenmiş, işi yazılmamış, kapandı, gider). Arama, şantiye, durum, sıralama; "Cariyi tek satırda topla" şantiyeleri birleştirir. Excel'e iner. Satıra dokununca cari kartı açılır.
- **Tutmayan yerler:** işi yazılmamış ödeme, fazla ödeme, resmi ödemenin eksik faturası, iki kez veya iki şantiyede yazılmış ödeme, iki kez yazılmış metraj, tekrar eden fatura numarası, resmi / gayri resmi boş ödeme. Her başlıkta ne yapılacağı yazar. Excel'lerde belirsiz kalan yerler "Cevap bekleyen sorular"da durur; cevap yazılınca listeden çıkar.
- **Şantiyeler:** borcumuz, fazla ödenen, kalem kalem nereye gitti, kim ödedi.
- **Paket yükle:** birçok Excel'den hazırlanmış kayıtları tek `.json` dosyasıyla alır. Önce cari cari ne yazılacağını gösterir; sitede aynı gün ve tutarda kaydı olan satır işaretsiz gelir. Aynı paket ikinci kez yüklenirse yazılmış kayıt tekrar eklenmez.
- Kod: `js/on-muhasebe.js` ve `js/cari-paket.js` (kurallar), `js/on-muhasebe-ui.js` (sayfa), testler `tests/on-muhasebe.test.mjs`.

## Hareketler tablosu: bütün cariler tek Excel sayfasında
Menüde Panel'in altındadır. Bütün şantiye ve yılların cari hareketleri tek tabloda durur; alttaki toplamlar o an görünen satırlarındır.
- Sütun başlığına tıklayınca süzülür ve sıralanır. Kalan borç yalnız şantiye ve cari süzülünce görünür; yıl veya başka süzgeç açıkken yanıltmasın diye gizlenir.
- Hücreye tıklayıp yazılır, en alttaki boş satırdan eklenir, Excel'den kopyalanan satırlar Ctrl+V ile yapışır. Ctrl+Z son işlemi geri alır.
- "Eksikler" görünümü resmi / gayri resmi veya ödeme şekli boş ödemeleri gösterir; satırlar seçilip birlikte doldurulur. Sistem bu bilgiyi tahmin etmez.
- Başka sayfadan gelen satırlar ve kapalı ayın hesabı burada değişmez. Kategori yazılan ödeme Ortak gider sayfasında da görünür.
- Kod: `js/hareket-tablo.js` (kurallar), `js/hareket-tablo-ui.js` (sayfa), `css/hareket-tablo.css`, testler `tests/hareket-tablo.test.mjs`.

## Toplu kart ve ek hesap durum tablosu
- **Kartlar ve hesaplar > Toplu durum (kesim ve kalan):** tüm bankaların kredi kartlarını ve ek hesaplarını tek tabloda toplar. Ortak limitli kartlarda toplam ve kalan limit banka grubunda tek kez sayılır; ek hesap kendi limiti ve tahmini tutarıyla ayrı satırda görünür.
- Hücreye tıklanarak toplam/kalan limit (`=150000-40000` gibi formülle), kesim/son ödeme tarihi, ödenmeyen asgari, açıklama, vizyon ve güncelleme tarihi düzenlenir; bireysel/ticari ayrımı tek tıkla değişir; Excel (`.xlsx`) indirilebilir ve yazdırılabilir.
- **PDF / Excel'den toplu aktar:** tarayıcı içinde (dosya dışarı gönderilmeden) durum listesi PDF'i, `.xlsx` dosyası veya kopyala-yapıştır tablo okunur; önizlemede **Toplam Asgari** kontrol edilir, yeni satırlar varsayılan **bireysel** açılır (toplu veya satır bazında değiştirilebilir) ve tekrar yüklemede mevcut kartlar/gruplar güncellenir.
- Ek bir veritabanı tablosu gerektirmez: durum alanları `hesaplar.ayarlar` ve `ayarlar` (`kart_durum_gruplari`, `kart_durum_sirasi`) altında saklanır. Kod: `js/kart-durum.js` (saf; `tests/kart-durum.test.mjs`), `js/kart-durum-ui.js`.

