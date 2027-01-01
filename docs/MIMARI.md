# Muhasebe Otomasyon: mimari

Bu belge, sisteme yeni bir modül ekleyecek kişinin (yazılımcı veya yapay zekâ aracı) uyması gereken düzeni anlatır.

## Seçilen mimari ve nedeni
**Katmanlı, modüler monolit + "saf çekirdek, ince kabuk" (hexagonal / ports & adapters yaklaşımı).**

- Uygulama tek bir statik site (derleme yok, çerçeve yok) ve Supabase (PostgreSQL + RLS + Edge Function). Tek kullanıcılı bir ön muhasebe için mikroservis veya ağır çerçeve gereksiz karmaşa olur; ama hesap kurallarının test edilebilir ve tek yerde olması şarttır.
- Bu yüzden her modül üç katmana ayrılır:

| Katman | Görev | Kural | Örnek |
|---|---|---|---|
| **Çekirdek (domain)** | Hesap, doğrulama, metin çözme, özet, uyarı | Saf fonksiyon: ağ, DOM, saat okuması yok; kuruşla (tam sayı) hesap; `npm test` ile test edilir | `js/defter.js`, `js/posta-kutu.js`, `js/santiye-hesap.js`, `js/cari.js`, `js/denetim.js` |
| **Kayıt (adaptör)** | Veriyi okumak/yazmak | Supabase veya deneme modu (localStorage) aynı arayüzle: `ekle`, `guncelle`, `sil`, `hepsiniOku`, `tabloOku`, `gunlukOku` | `js/store.js` |
| **Arayüz (kabuk)** | Ekran, olaylar | Hesap yapmaz, çekirdeği çağırır; veri hiçbir yerde `innerHTML` ile basılmaz | `js/defter-ui.js`, `js/izgara.js`, `js/posta-ui.js`, `js/ui.js` |

- **Veritabanı** kuralların son savunma hattıdır: CHECK kısıtları, RLS (`yalniz_sahip`), türetilen satırları yazan tetikleyiciler ve değiştirilemez işlem günlüğü.

## Temel ilkeler
1. **Tek asıl kayıt.** Para hareketinin asıl kaydı bir yerde tutulur. Cari borcu için asıl kayıt `cari_hareketleri`'dir. Hakediş, asgari bordro, çek, banka dağıtımı gibi kaynaklar cariye **tetikleyiciyle** satır yazar (`kaynak = <tür>:<id>`); bu satırlar arayüzde kilitlidir, kaynağından düzenlenir.
2. **Hesaplanan değer saklanmaz.** Kalan borç, kümülatif, özet her açılışta satırlardan hesaplanır (Excel'deki `=SUM`, `=E6*F6` formüllerinin karşılığı).
3. **Kuruşla hesap.** Tutarlar `Math.round(x * 100)` ile tam sayıya çevrilip toplanır; kuruş kaybı olmaz.
4. **Her değişiklik günlüğe.** `islem_gunlugu` (016): `cari_hareketleri`, `bordro`, `hakedisler`, `cariler`, `sgk_dosyalari`, `santiye_belgeleri`, `butce_kalemleri`, `ay_kapanislari`, `santiye_gunlugu` tablolarındaki ekle/değiştir/sil, eski ve yeni değerle, tetikleyiciyle yazılır. Kullanıcı yalnız okuyabilir. Geri alma da yeni bir işlem olarak günlüğe düşer.
5. **Gizlilik.** IBAN, TC kimlik, kart, vergi/SGK sicil numarası hiçbir sütuna, nota, teste veya belgeye yazılmaz. Testler yalnız uydurma veriyle yazılır.
6. **Geriye uyum.** Her geçiş (`supabase/migrations/NNN_*.sql`) ikinci kez çalıştırılabilir, mevcut veriye dokunmaz. Geçiş çalıştırılmadıysa arayüz çökmez: `store.js` `vNNYok` bayrağı koyar, sayfa uyarı gösterip salt okunur kalır.
7. **Gayri resmi kayıt** kümülatife girer, resmi rapor ve listelere (masraf listesi, fatura) asla girmez.

## Cari defteri (016) akışı
```
Kullanıcı hücreye yazar ─► izgara.js (klavye, yapıştırma, odak)
                           │ yaz(satırId, alan, metin)
                           ▼
                     defter-ui.js  ─► defter.js: hucreCoz (metin → değer, hata)
                           │                     kayitHazirla (satır + tutar = miktar × birim fiyat, eksikler)
                           ▼
                       store.js  ─► Supabase (RLS, CHECK, tetikleyiciler, islem_gunlugu)
                           │
                           ▼  veri yerelde güncellenir (bütün veri yeniden okunmaz; bordro sonrası iki tablo okunur)
                       ciz()  ─► defter.js: defter → ozet → uyarilar ─► ekran
```
- Bölümler: `odeme` (tur odeme), `is` (tur borc; Yevmiye/Maaş/Metraj/Diğer iş), `harcama` (tur borc, kategori "Harcama"), `asgari` (bordro tablosu).
- Yeni satır, zorunlu alanlar dolana kadar tarayıcıda **taslak** kalır; dolunca kaydedilir.
- Satır sırası: varsayılan tarih/ay; elle sıralanırsa `ayarlar` tablosunda `defter_sira:<cari>:<şantiye>:<bölüm>` listesi (`elleSirala`, `siraTasi`). Kayıtlara sıra sütunu eklenmez.
- Excel'den yapıştırma `yapistirCoz`: başlık satırı varsa sütun adına göre eşler (eş anlamlılar `BASLIK` tablosunda).

## Cari ekstresi, kişi kartı ve dekont akışı (038)
```
Dekont (PDF/resim) ─► okuma.js metin ─► dekont-esle.js dekontCoz (tutar, tarih, IBAN'lar)
   └► oner: ibanlar tablosu → kişi/cari; yoksa ad ─► kayıtlı ödeme? bekleyen bordro? ─► kullanıcı onayı ─► dekont-ui.js yazar
Kişi: isciler (kart) ─ cari_id ─► cariler      bordro.isci_id ─► isciler      puantaj.isci_id ─► isciler
```
- Asıl para kaydı yine yalnız `cari_hareketleri`'dir. Ekstre onu Borç / Alacak / Bakiye olarak gösterir (`js/cari-ekstre.js`); ayrı bakiye saklanmaz. Azaltan türler (ödeme) Borç, artıran türler (iş, mal) Alacak sütunundadır.
- Kişinin tek kartı `isciler` satırıdır. Bize bağlı personelin carisi kendisidir; taşeronun işçisinin carisi taşerondur, ödemesi taşerondan düşer.
- `js/karsilik.js` belge karşılığını her açılışta hesaplar, kaydetmez. Fatura ödemeye elle bağlanmaz; tarih sırasıyla dağıtılır.
- `kisi_bilgileri`, `is_donemleri`, `ibanlar` `js/store.js`'te `GIZLI_TABLOLAR`'dadır, `TABLOLAR`'da değildir: yedek, asistan ve günlük `TABLOLAR`'ı ya da kendi listesini kullanır. Yeni bir yere tablo listesi verilirken bu üçü eklenmez (test: `tests/kisi-cari.test.mjs`).
- `cari_hareketleri.dekont_ozet` dosyanın SHA-256 özetidir: aynı dekont ikinci kez işlenmez, dosya önce belgelerde sonra WhatsApp arşivinde aranır.

## Cariler sayfası (ön muhasebe masası) akışı
- `js/on-muhasebe.js` saftır: cari satırları (`cariTablosu`), durum (`durumu`), tutmayan yerler (`kontroller`), şantiye özeti. Borç artıran ve azaltan türler `js/cari.js`'ten, ödeme sınıfı `js/defter.js`'ten gelir. Borç ile fazla ödeme birbirinden düşülmez.
- `js/cari-paket.js` paketi denetler (yalnız izinli sütunlar, kayıt anahtarı, IBAN / kimlik / kart numarası yok), her kaydın durumunu bulur (`yeni`, `sor`, `benzer`, `aktarilmis`) ve yazılacak satırları hazırlar. Yalnız `yeni` seçili gelir. Kayıt anahtarı `arsiv_anahtar` sütunudur (014); `yapi_denetim`'de bu sütun olmadığı için şantiye, tarih, tutar ve açıklamaya bakılır.
- Ödenmiş bordro ve yapı denetim ödemesi cariye veritabanı tetikleyicisiyle düşer; paket ayrıca cari satırı yazmaz.
- Cevap bekleyen sorular `ayarlar` tablosunda `on_muhasebe_sorular` anahtarındadır. Yeni tablo veya sütun yoktur.

## Hareketler tablosu akışı
- `js/hareket-tablo.js` saf kurallardır (sütunlar, kilit, süzme, toplam, yapıştırma, ters işlem); hücre okuma ve kilit nedeni `js/defter.js`'ten, toplam `js/cari.js`'ten, kapalı ay `js/ay-kapanis.js`'ten gelir. Yeni tablo veya sütun yoktur.
- `js/hareket-tablo-ui.js` yazmayı önce ekranda gösterir, sonra sırayla `store.js`'e verir. Yazma ve geri alma aynı fonksiyondan (`tersi`) çıkar: yalnız değişen sütunlar yazılır, aynı değişiklik tek istekte toplanır, satır bu arada başka yerde değiştiyse dokunulmaz.
- Yazma hatasında geri alma listesi boşalır, veri yeniden okunur. Pencereli görünümde yazma bitince veri bir kez okunur ki öbür pencereler de görsün.
- Saklanan görünümler `ayarlar` tablosunda `hareket_gorunumleri` anahtarındadır.

## Şantiye çalışma alanı (018)
- `sayfa = ['santiye', id, sekme]` iken `ciz()` → `kilitUygula()` `kilit` değişkenini o şantiyeye kurar ve sayfa durumlarındaki `santiyeId`'leri eşitler. Sekme düzeni `js/santiye-isler.js` `SEKMELER`'dedir; anahtarlar `SAYFA` ile aynıdır.
- `git('bordro')` şantiye içindeyken o şantiyenin sekmesine gider; `menudenGit('bordro')` şantiyeden çıkıp toplu görünümü açar.
- Şantiyeyle ilgili yeni sayfa: şantiye seçicisini `kilit` varken gizleyin, listeyi `kilitUyar` ile süzün, `SEKMELER`'e ekleyin. `form()` içindeki `santiye_id` alanı kilitliyken kendiliğinden gizlenir ve doldurulur.

## Fatura ve mali müşavir ekranları (020)
`js/musavir-ui.js` ekranları çizer; hesaplar saf dosyalarda: `js/firma.js` (faturaları firmaya göre toplama, genel arama), `js/kdv.js` (aylık ve yıllık KDV, yasal günler), `js/malzeme.js` (fatura satırlarından fiyat). `faturalar.satirlar` ve `kdv_dagilim` jsonb'dir, XML'den dolar, elle yazılmaz. Firmanın gider kalemi cari hareketine kopyalanmaz (ortak gidere karışmasın diye); bütçe onu cariden okur.

## Şirket ve dönem (029)
- **Şirket:** `store.js` `sirketSec` ile seçilir; `suz` / `damgala` okuma ve eklemeye `sirket_id` koyar. Ortak tablolar `js/sirket.js` `ORTAK_TABLO`'dadır. Ayar anahtarı varsayılan olmayan şirkette `anahtar@<şirket>` diye saklanır; `ayarlariSuz` yalın adıyla verir. Yeni tabloya `sirket_id` ve `sirket_doldur` tetikleyicisi eklenir (029'daki döngüye bakın), tekillik kuralına `sirket_id` konur.
- **Dönem:** `js/donem.js` saf hesaptır. `ui.js` `sayfaIcerigi` dönemli sayfayı çizerken `veri`'yi `donemGorunumu` ile değiştirir, çizim bitince tam veriye (`tam`) döner; düğme ve formlar tam veriyle çalışır. Çizim sırasında `veri`'yi saklayıp sonra yazan kod yazılmaz; bağlamda `get veri()` kullanılır.
- Yeni sayfanın dönemle ilişkisi `js/donem.js`'te bir satırla belirtilir (`DEVIRLI`, `YILLIK`, `SUREKLI`). Formdaki varsayılan tarih `gun()`, modüllerde `ctx.donemGunu`'dur; "ödendi" gibi o an yapılan iş `bugun` kullanır.

## Yedek (023, 029)
Tam yedek ZIP: `kayitlar.json` + `dosyalar/<yol>` (`js/zip.js` `zipYaz`, sıkıştırmasız). Geri yükleme canlıda `yedek_geri_yukle(jsonb)` ile tek işlemdir. Yeni tablo eklerken adı hem `js/store.js` `TABLOLAR` hem yeni göçte bu fonksiyonun listesine aynı sırayla girer; `cari_hareketleri` ona yazan tablolardan önce, `ay_kapanislari` en sonda kalır (`tests/yedek.test.mjs`).

**Google Drive eşitlemesi (030):** sitedeki kayıt asıldır, Drive tek yönlü kopyadır. `js/drive-yedek.js` kullanıcının kendi Google hesabında çalışan Apps Script'i üretir; betik saatte bir `supabase/functions/yedek`'ten okur. Google anahtarı Supabase'de tutulmaz; `ayarlar.drive_yedek` yalnız betik anahtarının SHA-256 özetini taşır. `yedek_izleri` değişen tablo yoksa indirmeyi atlatır. Fonksiyondaki `TABLOLAR`, `js/store.js` ile aynı olmalıdır (`tests/drive-yedek.test.mjs`); yeni tablo eklenince fonksiyon yeniden yüklenir. Betik değişirse kullanıcı kodu yeniden yapıştırmalıdır.

**Orijinal ekstre:** `js/ekstre-pdf.js` kart ve döneme bağlı PDF'i Kart ekstreleri sayfasında gösterir: sitedeyse pdf.js ile çizer, yalnız Drive'daysa Drive önizlemesini çerçevede açar.

**Ekstrenin yeniden yüklenmesi:** `js/ekstre-fark.js` (saf) okunan ekstreyi kayıtlı olanla karşılaştırır. Aynı dosya `gelen_kutusu`'na `mukerrer` + `taslak.tekrar` ile düşer ve yeniden okunur; fark ve eksik yoksa kendiliğinden kapanır (ikinci dosya saklanmaz), varsa onaya düşer. Okunamayan alan, anlaşılamayan satır ve yeri olmayan başlık `gelistirme_istekleri`'ne yazılır (uzun numaralar maskeli, başlığın değeri yazılmaz).

**Dosyalar yalnız Drive'da (031):** `belgeler.depodan_silindi` doluysa dosya depoda yoktur, `drive_id` yerini gösterir. Dosya içeriği okuyan kod `ui.js` `belgeIcerigi`'ni, açan kod `belgeIndir`'i kullanır; `S.dosyaOku(b.yol)` doğrudan çağrılmaz. Silmeyi yalnız `yedek` fonksiyonunun `temizle` işlemi yapar: ayar (`dosya_yeri`) açık, Drive'daki kopyanın SHA-256'sı `belgeler.ozet` ile aynı, doğrulama daha önceki bir çalışmadan (en az 5 dakika), dosya o çalışmada Drive'da görülmüş ve Aktarım'da okunmadan beklemiyor olmalıdır. Betik değişince `js/drive-yedek.js` `SURUM` artırılır.

**Belgeyi sayfada gösterme (SURUM 3):** `js/belge-goster.js` dekont/ekstre/resmi pencerede çizer (`belgeBtn` ve Arşiv'deki "Görüntüle"). Yalnız Drive'da duran dosya için `ui.js` `driveden`: site, oturumla `yedek` fonksiyonundan `bilet` ister (yalnız sahip; `HMAC-SHA256(drive_yedek.ozet, drive_id + '.' + son)`, 5 dakika), sonra kullanıcının betiğini web uygulaması olarak çağırır (`doGet`); betik imzayı kendi anahtarının özetiyle denetler, dosyanın "Muhasebe Yedek" altında olduğuna bakar ve base64 döner. Adres `ayarlar.drive_yedek.goruntu`; `index.html` `connect-src` yalnız script.google.com ve script.googleusercontent.com'a izin verir. Adres yoksa eski davranış: Drive yeni sekmede açılır.

## Ödeme listesi
`js/odeme-listesi.js` (saf): `dagit`, `listeDurumu`. Listeler `ayarlar` içinde `odeme_listeleri` (en yeni başta, 52 liste). Ödeme kaydı üretmez; ödenen, cari hareketlerinden okunur.

## Pencereli görünüm
Görünüm seçimindeki üçüncü seçenek (`Gorunum.duzen = 'pencereli'`), yalnız 860px'ten geniş ekranda. Dıştaki sayfa masaüstüdür (`PENCERELI`), her pencere sitenin kendisini açan bir `iframe`'dir (`KABUK`); böylece her pencerenin seçimi ve formu ayrıdır, sayfalar değişmeden çalışır.
- `js/pencere.js`: pencere yöneticisi (yer, boyut, menü, alt çubuk); siteyi bilmez. `js/pencere-bag.js`: ortak veri ve bağ. Bağlama `js/ui.js`'te `kabukCiz`, `pencereIciKur`.
- Veri bir kez okunur, pencerelere kopyası verilir. Bir pencere kaydedince (`yukle`) yeni veri öbürlerine gider; yarım yazı olan pencere kendiliğinden yenilenmez, şerit gösterir. Kayıt yapan yeni kod `yukle`/`yenile` çağırmazsa öbür pencereler eski kalır.
- Belgeler masaüstünün kendi penceresinde açılır. Panelden ve sohbetteki "Hareket yap"tan açılan sayfa ayrı penceredir; diğer geçişler aynı pencerede kalır.
- Düzen şirket başına `localStorage`'da durur (en çok 12 pencere). Oturum denetimi yalnız dış sayfadadır.

## Oturum (034)
`js/oturum.js` (saf): süre ayarı, son hareket ve anahtarın yeri. Anahtar varsayılan olarak `sessionStorage`'da, kullanıcı "açık kalsın" derse `localStorage`'da durur; ikisinin ayarı cihaza özeldir. Çıkış yalnız o cihazı kapatır (`scope: 'local'`). `js/oturum-ui.js` açık oturumları `oturumlarim()` ile gösterir, `oturum_kapat` ve `diger_oturumlari_kapat` siler. Sonlandırılan cihaz iki dakikada bir yaptığı denetimle giriş ekranına döner; elindeki erişim anahtarı Supabase'in süresi dolana kadar (en çok bir saat) geçerli kalır.

## Sohbetler (032)
`js/sohbet.js` (saf) paketi denetler, satıra çevirir ve ekran akışını hazırlar; `js/sohbet-ui.js` WhatsApp görünümünü çizer ve kendi kabını günceller (`ciz` çağırmaz). Mesajlar `hepsiniOku`'ya girmez, `sira` ile parça parça okunur. Kaynağa özel iş yalnız paketi üreten araçtadır (`tools/whatsapp-paket.mjs`). Ayrıntı: `docs/SOHBET_MIMARISI.md`.

## Sohbet ekranının düzeni (037)
`js/sohbet-ui.js` ekranı, `js/sohbet-parca.js` durum tutmayan parçaları (simge, basılı tutma menüsü, yana kaydırma, ses oynatıcı, tam ekran fotoğraf) taşır. `css/sohbet.css`, `css/style.css`'teki `sb-` kurallarının üstüne iPhone düzenini kurar. Sohbetler arası listeler (arama, yıldızlı, arama kaydı, medya) tek yoldan, `store.js` `mesajSuz` ile okunur. `okunmamis` paket yüklenince artar, sohbet açılınca sıfırlanır; `-1` elle konan işarettir.

## Açılış ekranı
`index.html` içindeki `#acilis` örtüsünü `js/acilis.js` yönetir (modül değildir, `ui.js`'ten önce çalışır). Yüzde, tarayıcının bildirdiği biten istek sayısının (dosya ve veritabanı cevabı) o açılış türünün son toplamına oranıdır; toplam `localStorage` `acilis-sayi`da durur. `ui.js` yalnız `Acilis.basla('veri')` ve `Acilis.bitir(tür)` çağırır.

## Belge ve resim içinde arama (035)
Dosyadan okunan yazı `dosya_metinleri`nde durur (özet başına bir satır, dosya Drive'da kalır). `js/dosya-metin.js` (saf): yazıyı hazırlar, banka kartı numarasını gizler, aranan tutarın yazılışlarını üretir. Arama `sohbet_icerik_ara` ile veritabanında yapılır (RLS geçerli). Yazı iki yoldan gelir: Ayarlar > Dosya kuryesi > "Yeni dosyaların yazısını oku" (tarayıcıda PDF metni ve OCR) ya da klasörden yüklenen hazır `metinler.jsonl`. Dosya kuryeden silinince yazısı da silinir.

## Silinenler (025)
Her silme `islem_gunlugu`'na düşer. `js/silinenler.js` (saf) listeyi, `js/silinenler-ui.js` sayfayı verir; `silineni_getir(no)` aynı anda silinenleri tek işlemde geri yazar (023'teki yükleyiciyi kullanır). Yeni kayıt tablosu eklenirse 025'teki dizi, `js/store.js` `SIL_GUNLUK` ve `TABLO_ADI` birlikte güncellenir.

## Uzun tablolar
`js/ui.js` `tablo()` 250 satırı geçen listeyi parça parça çizer, `beforeprint` ile hepsini açar. Uzun listelerde satırı `() => [...]` olarak verin; hücreler ancak çizilirken hazırlanır.

## İrsaliye eşleştirme (024)
`js/posta-ozet.js` (saf) gelen postaları türüne ayırır, `js/posta-ozet-ui.js` listeler; ikisi de kayıt yazmaz. Tutar önizlemede yoksa boş kalır.

`js/fatura-pdf.js` (saf): `faturaPdfOku` XML'siz PDF faturanın metninden numara, taraf ve tutarları okur; matrah + vergi = toplam ve toplam − tevkifat = ödenecek tutmazsa `tutarli: false` döner, tutar yazılmaz ve fatura cariye işlenmez. XML her zaman esastır. `edmBaglantisi` bildirim postasındaki görüntüleme adresini verir (yalnız EDM adresi). Yüzlerce kayda aynı değişiklik için `S.topluGuncelle` kullanılır.

`js/resmi.js` (saf, içe aktarma yapmaz; asistan fonksiyonuna kopyalanır): nakit sınırı, elden ücret, belge farkı, tevkifat ve çift borç denetimi. Yıllık sınır ve cezalar yalnız `MEVZUAT` nesnesindedir; kaynakları `docs/SANTIYE_MUHASEBE_ARASTIRMASI.md`. `cariyeYaz`, taşeronun yazılı işi varken karar verilmemiş faturayı reddeder; karar Faturalar > Ayrıntı'da verilir.

`js/personel.js` (saf): personelin ay sonu hesabı, SGK günü önerisi, bordro hazırlama. `isciler.cari_id` cari türüne göre okunur: `personel` ise kişi bize bağlıdır, `taseron` ise o taşeronun ekibidir. `cariler.calisma` boşsa taşeron götürü sayılır. `cariler.ust_cari_id` doluysa cari alt taşerondur; satırları ana taşeronun carisinde, `alt_cari_id` ile durur (028). Arayüz `js/personel-ui.js`.

`js/irsaliye.js` (saf, içe aktarma yapmaz; asistan fonksiyonuna kopyalanır): `irsaliyeEsle`, `miktarFarki`. `cariyeYaz` faturayı yazmadan önce aynı numaralı tesellümleri bağlar; bağlanan tesellümün borcunu veritabanı kaldırır.

## Fatura işleme (022)
Yükleme, listeden toplu işleme ve bölme aynı yoldan geçer: `js/fatura.js` `faturaHareketleri` (saf, denetler) → `js/fatura-islem.js` `cariyeYaz`. Başka yerden `fatura_id`'li cari satırı yazılmaz.

## Patron görünümü (021)
`js/patron.js` (saf): `yaslandir` (ödeme en eski borçtan düşer), `borcYaslari` (cari, şantiyeler arası netleşir), `aylikOzet`, `kurulumAdimlari`. Ekranlar `js/patron-ui.js`: panelin üst bölümü, borç yaşları, aylık rapor. Yeni tablo yoktur.

## Yönetim ekranları (019)
- Akış ve hesap kuralları `docs/TASARIM.md`'dedir. Saf hesaplar: `js/butce.js`, `js/nakit.js`, `js/ay-kapanis.js`; ekranlar `js/yonetim-ui.js`, bağlam `yonetimCtx()`.
- Bütçe, nakit ve icmal sonuçları saklanmaz; yalnız `ay_kapanislari.ozet` kapanış anının fotoğrafıdır ve sonradan değişen ayı bulmaya yarar.
- `kapali_ay_koru` tetikleyicisi `cari_hareketleri` üzerindedir; hakediş, çek gibi kaynaklar cariye yazdığı için onlar da korunur. `on conflict` ile yazan kaynaklarda kararı güncelleme adımı verir. Deneme modundaki karşılığı `store.js` `kapaliAyKoru`.

## Asistanın modeli: yerel veya çevrimiçi
- Çekirdek (`js/asistan.js` `sohbet`) tek biçimle çalışır; model dışarıdan `api(istek)` olarak verilir. Kurallar, araçlar ve öneri denetimi iki yolda da aynıdır.
- Yerel: tarayıcı → `js/yerel-model.js` → bu bilgisayardaki Ollama. Okuma `store.js` `sorguOku` ile, oturum sahibinin yetkisiyle. Sunucu, ev bilgisayarındaki modele ulaşamadığı için bağlantı tarayıcıdadır. Adres `index.html` güvenlik kuralında yalnız `127.0.0.1:11434` olarak açıktır.
- Çevrimiçi: tarayıcı → Supabase `asistan` fonksiyonu → Claude veya OpenAI uyumlu servis (`openaiIstek`, `openaiCevap`). Anahtar yalnız sunucudadır.
- Yerel yol çalışmazsa kendiliğinden çevrimiçine geçilmez; ücret ve veri aktarımı kullanıcının seçimidir.
- Hesabı model yapmaz: `cari_durumu` aracı ve `tutar_toplami` alanı sonucu kuruşla hazır verir.

## Yeni modül eklerken kontrol listesi
1. `supabase/migrations/` altında sıradaki numarayla geçiş; RLS `yalniz_sahip`; gerekiyorsa `gunluk` tetikleyicisini yeni tabloya da bağlayın (`016_cari_defter.sql` sonundaki döngü).
2. Hesapları saf bir `js/*-hesap.js` (veya modül adı) dosyasına yazın; `tests/*.test.mjs` ekleyin (uydurma veri).
3. `store.js`: yeni tablo `TABLOLAR`'a (sıra: bağlı olunan önce), gerekiyorsa `SAATLI` ve `VNN` kümelerine.
4. Arayüzü ayrı dosyada yazın (`js/<modul>-ui.js`), `ui.js`'te yalnız `SAYFA` ve `MENU` satırı ekleyin. Bağlamı `defterCtx()` gibi bir nesneyle verin.
5. `js/denetim.js`'e günlük denetim kuralı; sonra `node tools/asistan-uret.mjs`.
6. `tests/rls_NNN_test.sql` (yerel PostgreSQL ile çalıştırılır; yöntem `docs/ISLEM_GUNLUGU.md` içinde).
7. README, KURULUM ve `docs/ISLEM_GUNLUGU.md` güncellenir; `.claude/skills/germba-muhasebe/SKILL.md` gerekiyorsa güncellenir.
