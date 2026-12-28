---
name: germba-muhasebe
description: Germba İnşaat'ın ön muhasebesini muhasebe sorumlusunun yürüttüğü şekilde tutma ve otomasyona taşıma rehberi. Şantiye (proje) carileri, ortak gider, kümülatif, taşeron hakediş ve yevmiye, asgari ücret/SGK bordrosu, çek takibi, daire satışı ve yerinde dönüşüm tahsilatı, gelen/kesilen fatura, vergi-SGK yapılandırma, kredi kartı ve ek hesap faizi, masraf listesi (slip, KDV), yapı denetim (resmi/gayri resmi) ve WhatsApp'tan gelen dekontların işlenmesi konularında kullan. Kullanıcı Germba, Belen, Mustafa Kemal, Doku, Erdemli, HNM, cari, hakediş, asgari, kümülatif, ortak gider, dekont, çek, masraf listesi, muhasebe otomasyonu veya ekstre-takip/Muhasebe Otomasyon sitesinden bahsettiğinde bu skill'i yükle; tek bir Excel satırı soruluyor olsa bile.
---

# Germba İnşaat ön muhasebe iş akışı

Bu rehber, "Germba Archive/yedek muhasebe" klasöründeki Excel arşivinin (yaklaşık 5.700 dosya, 2024-2026) salt okunarak incelenmesiyle çıkarıldı. Amaç: kayıtları muhasebe sorumlusunun alıştığı mantıkla tutmak ve "Muhasebe Otomasyon" sitesine (GitHub: fettahpolat/ekstre-takip, Supabase projesi ekstre-takip) aynı mantıkla modül eklemek.

## Güvenlik kuralları (her zaman)
- IBAN, TC kimlik, kart numarası, vergi/SGK sicil numarası hiçbir özete, nota, hafızaya veya koda yazılmaz. Excel'de görülse bile çıktıda yer almaz.
- Arşiv salt okunur: dosya taşınmaz, yeniden adlandırılmaz, silinmez, paylaşılmaz.
- şirket sahibi adına tutulan şirket evrakları, tapu/ruhsat ve video klasörleri açılmaz.
- Gayri resmi ödemeler kayıtta işaretlenir ama sistem bunları resmi belgelere (fatura, beyan) asla taşımaz.

## Kişiler ve roller (adlar depoya yazılmaz; sistemde cari olarak tutulur)
- **Şirket sahibi**: ödemelerin çoğunu kendi hesabından/kartından yapar. Bunlar "şirket sahibi Germba yerine ödedi" diye **virman** olarak kaydedilir (Germba'nın ona borcu).
- **Muhasebe sorumlusu**: kayıtları tutar. Kendi kartıyla yaptığı Germba harcamaları ayrı "kredi kartı nakit akışı" tablosunda izlenir; maaşı projelere dağıtılır.
- **Ödeme yapan** sütununda: şirket sahibi, Germba (banka hesapları: Vakıf, Ziraat, Enpara vb.), muhasebe sorumlusu, şantiye sorumluları ve yakınları. Kaynak her zaman yazılır.
- Ortaklar: adi ortaklık (avans hesabı), ortak muhasebe yapılan ortaklar, Malatya ortak hesabı.

## Klasör ve dosya düzeni
Her proje (şantiye) için aynı iskelet:
```
<Proje>/
  Cari Dosyalarım (veya Cariler)/  -> her cari için bir Excel
  Dekont/<cari adı>/               -> o cariye yapılan ödemelerin PDF dekontları
  sözleşmeler/                     -> taşeron sözleşmeleri (docx/pdf)
  evraklar/                        -> malik vekaletnameleri, ruhsat vb.
  <Proje> Ortak Gider.xlsx
  <Proje> Kümülatif.xlsx
  <Proje> Asgari Ödeme.xlsx
  <Proje> Sgk Vergi Ödemeleri.xlsx
  yapı denetim ödeme tablosu.xlsx
```
Projeler: Hatay Belen (Sarımazı), Hatay Mustafa Kemal Paşa, İskenderun, Doku, Erdemli (Center Park), Malatya, Arnavutköy Öz-Mercan, Sefa Köy, Merkez Office. Bir proje içinde bloklar (A/B/C) ayrıca izlenir.

## Kayıt türleri ve sütunları
Tüm tablolar "Sıra Nu." ile başlar; tutar, tarih, açıklama hep vardır. Açıklama serbest metindir, önemli ayrıntı oradadır ("çek verilmiş, pdf ve fotosu ...").

1. **Ortak gider** (proje başına, yıl başına bir sayfa + slip sayfaları): AY, Ödeme yapan, Ödeme alan, Ödeme kategorisi, Blok, Tutar, Tarih, Fatura türü (resmi / gayri resmi / slip), Ödeme türü (EFT, nakit, kredi kartı, çek), Açıklama. Yakıt, yemek, nalbur, ulaşım, kira burada.
2. **Kümülatif** (proje özeti): Kalem adı, Ödenen tutar, Ödenmesi gereken tutar (borç), Güncelleme tarihi, Açıklama. Kalemler: SGK dönem borçları, kalıpçı avans toplamı, beton, demir, yapı denetim vb. Projenin "ne ödedik, ne borcumuz kaldı" tablosudur.
3. **Taşeron / personel cari** (kalıpçı, demirci, sıvacı, fayansçı, klimacı, mimar...). Mustafa Kemal kalıpçı dosyalarındaki düzen (2026-12 incelendi): her kişi için bir sayfa veya dosya; *EFT* (Sıra, Ödeme yapan, Ödeme alan, Tutar, Tarih, Ödeme tipi, Açıklama), *yömyeler* (Yıl, Ay, Yevmiye sayısı, Tutar = günlük ücret, Toplam alacak), *Asgari ödeme* (Ay, Tutar, Ödeme tarihi, Durum), bazen *harcama tablosu* (kişinin kendi kartıyla yaptığı, kendisine iade edilecek harcamalar, "Alacaklı") ve sabit *maaş*. Ödeme alan çoğu zaman cariden farklıdır (yakını, telefon faturası, bilet): yine o carinin hesabından düşülür. Şantiye dosyasında ayrıca aylık *yömyeler* sayfası (Branş, Personel, Gün, Ücret, Toplam, "işlendi") tutulur; aynı kişi farklı işlerde (kalıp, duvar, sıva, bekçi) ayrı satırdır; fazla mesaiyle ayda 32,5 gün olabilir.

   - Ödemeler: Gönderen, Alan, Tutar, Tarih, Biçim, Açıklama, Dekont var mı.
   - Yevmiye: Ay, yevmiye sayısı × günlük ücret = alacak.
   - Hakediş: Kalem, metraj (m2 veya mtül), birim fiyat, sonuç; blok bazında.
   - Kesilen faturalar ve özet (hakediş + yevmiye − ödenen = kalan).
   - Taşeronun kendi harcamaları (slip, kart) "Alacaklı" olarak cariye eklenir.
4. **Tedarikçi cari** (Vital Beton, AKD demir, nalbur): ödemeler + gelen faturalar + tesellüm fişleri (malzeme, miktar, birim, fiyat). Beton çoğunlukla vadeli **çek** ile ödenir.
5. **Asgari ücret bordrosu** (proje/parsel/ay başına sayfa): Giriş-çıkış tarihi, Branş, Ödeme alan, Ödeme yapan, Asgari tutar, Ödeme tarihi, Sigorta gün sayısı, Sigorta tutarı, Ödeme durumu. Mantık: taşeron ekipleri SGK'ya asgari ücretle bildirilir, asgari tutar resmi ödenir, kalan hakediş/yevmiye farkı cariden ödenir. Asgari ödeme taşeronun cari borcundan düşülür.
6. **SGK ve vergi ödemeleri**: 4017 KDV tevkifatı (GİB makbuzu), SGK prim (ana tutar, gecikme zammı, komisyon), vergi türü/dönem/ödeyen/ödeme şekli. 7440 yapılandırma ve 6183 tecilli taksitler ayın 25'inde (tecil ay sonunda) takip edilir.
7. **İnşaat işçilik hesaplama** (parsel/ruhsat başına): SGK'nın asgari işçilik tutarına karşı bildirilen işçilik. Formül notu: 1 kişinin günlük sigorta maliyeti = tahakkuk fişi tutarı / gün sayısı; kişi maliyeti = gün sayısı × günlük maliyet.
8. **Çek takibi**: Verdiğimiz çekler (düzenleyen, banka, tutar, alan, tarih/vade, dosya, açıklama) ve aldığımız çekler (daire alıcılarından). Alınan çek tedarikçiye ciro edilebilir (örnek: daire satışından gelen çek Vital Beton'a verildi).
9. **Daire satışı ve yerinde dönüşüm**: alıcıdan gelen çek/EFT, "hesaba geçti mi?"; malik (hak sahibi) taksitleri; bloktaki Germba daireleri ayrı listelenir.
10. **Gelen fatura** (aylık sayfa): Banka gönderim biçimi, GİB fatura türü (e-fatura/e-arşiv), Hangi proje, Müşteri, Mal cinsi, Fatura tarihi, Fatura no, Ödenecek tutar, Ödenme durumu.
11. **Aylık ödeme takip**: elektrik/su/internet/kira; proje ve abone bazında aylık son ödeme ve durum.
12. **Kredi kartı ve ek hesap faizi**: Banka, kullanım tipi, neden kullanıldı (örn. "AKD demir için"), faiz tutarı, tarih, durum. Faiz, kartın kullanıldığı projeye gider yazılır.
   - Sitede **ortak limit**: aynı bankanın kartları tek limiti paylaşıyorsa Kartlar → Ortak limit grupları'nda banka için grup açılır ve tarihli limit satırı girilir. Kart eklenirken banka yazılınca grup kendiliğinden seçilir (bankada tek grup varsa); kartın kendi limiti boş bırakılır. Asgari önerisi ve kart listesindeki limit grubun kesim tarihindeki limitinden gelir. Önceden eklenmiş kartlar grup sayfasındaki "Gruba ekle" ile bağlanır. Ekstre PDF'indeki limit grubunkinden farklıysa gruba tarihli satır eklenmesi önerilir.
   - Sitede **Toplu durum (kesim ve kalan)** (`js/kart-durum.js`, `js/kart-durum-ui.js`): banka bazında birleşik limit, ayrı ek hesap satırı, ödenmeyen/toplam asgari, açıklama, vizyon ve güncelleme tarihi gösterilir; PDF/Excel/yapıştırma ile tarayıcı içinde (varsayılan bireysel, tekrar yüklemede idempotent) aktarılır. Ek tablo gerekmez (`hesaplar.ayarlar` + `ayarlar['kart_durum_gruplari']`).
   - Sitede **Kart ekstreleri** (`js/ekstre-uret.js`, `js/ekstre-ui.js`): kart ve dönem seçilince banka düzeninde ekstre çıkar. Banka ekstresi yüklenmişse onun rakamları, yoksa kayıtlardan hesap gösterilir. Dönem borcu = önceki borç + harcama + taksit + faiz + ücret − iade − ödeme; her dönem bir öncekine bağlıdır. "Hesap tutmuyor" uyarısında önce o dönemin eksik harcama, ödeme veya iadesi aranır, tutar elle uydurulmaz. Taksit son taksitten sonra kendiliğinden biter; yıllık ücret kart ayarındadır.
13. **Masraf listesi** (10 günlük dönemler, 01-10 / 11-20 / 21-31): slip/fiş satırları KDV oranına göre (%1, %10, %20) matrah + KDV; akaryakıt ayrı sayfa. Muhasebeciye gönderilir.
14. **Yapı denetim cari**: Ödeme yapan, Ödeme alan, Zemin iyileştirme mi, YİBF no, Tutar, Tarih, Fatura türü (resmi/gayri resmi), Ödeme türü; zemin iyileştirme firma başına ayrı sayfa.
15. **Ortak/ortaklık hesabı**: ortak başına verilen avans ve ortak giderin payı.
16. **Banka hareketleri**: banka başına aylık hesap hareketi; her satır bir cariye "atılır". Ekstrede bulunamayan ödemeler listelenip muhasebeciden istenir.

## Bilgi nasıl geliyor
- Şirket sahibi ve şantiye sorumluları WhatsApp'tan dekont PDF'i ve fotoğraf gönderir, altına kısa not yazar ("ortağın arabasına yakıt ortak gider", "3 ayakkabı 10 baret"). Not = kategori + proje + cari ipucu.
- Muhasebe sorumlusu dekontu ilgili projenin Dekont/<cari> klasörüne koyar, satırı ilgili Excel'e girer.
- Gecikmeli bilgiler için klasörde küçük not.txt dosyaları tutulur (örn. "kredi kartı ödemelerini şirket sahibi Germba adına yaptı, virman kaydedilmeli").

## Kayıt kuralları
- Her ödeme tek yerde asıl kayıt olur; diğer tablolar (kümülatif, özet) ondan hesaplanır. Aynı dekont iki kez girilmez.
- Şirket sahibi veya bir çalışan Germba yerine ödediyse: ödeme ilgili cariye, aynı tutar Germba'nın o kişiye borcu (virman) olarak yazılır.
- Asgari ücret ödemesi hem bordroya hem taşeron carisine (ödeme olarak) gider.
- Kart faizi ve banka gideri, kartın harcandığı projelere harcama payına göre bölünür.
- Gayri resmi ödeme "Fatura türü = Gayri RESMİ" ile işaretlenir, resmi raporlara girmez ama kümülatife girer.
- Tarihi bilinmeyen satırlarda "?" kullanılmış; sistemde tarih boş bırakılıp "eksik" uyarısı verilir.

## Sitede cari defteri (016)
- Şantiyede cariye tıklayınca ilk sekme **Cari defteri (Excel gibi)**: Ödemeler · Yevmiye ve işler · Harcamalar (iade edilecek) · Asgari ücret · İşlem geçmişi. Hücre hücre düzenlenir, Excel'den Ctrl+V ile yapıştırılır (başlık satırı eşlenir), Excel'e indirilir.
- Asıl kayıt `cari_hareketleri`: ödeme `tur=odeme`; yevmiye/maaş/metraj `tur=borc` + `kategori` (Yevmiye/Maaş/Metraj/Diğer iş) + `donem` (YYYY-AA), `kalem`, `miktar`, `birim`, `birim_fiyat` (tutar = miktar × birim fiyat); harcama `tur=borc`, `kategori=Harcama`, `odeyen`=kişi; `alan` = ödemeyi fiilen alan. Asgari `bordro` tablosunda; ödendi olunca tetikleyici cariye ödeme yazar.
- Kalan = alacak − ödenen, yönüyle ("Germba'nın borcu" / "fazla ödenmiş"); Excel'deki ABS() kullanılmaz. Eksi tutar girilmez: kişi bizim yerimize başkasına ödediyse "Harcamalar"a yazılır.
- Satırlar ⠿ tutamağıyla elle sıralanabilir; sıra yalnız görünümdür (`ayarlar`), hesabı etkilemez.
- **Aylık yevmiye çizelgesi** sayfası şantiyenin "yömyeler" sayfasıdır; satır doğrudan kişinin carisine yazılır ("işlendi" işaretine gerek yok).
- Her değişiklik `islem_gunlugu`'na tetikleyiciyle yazılır (geri alınabilir, silinemez).
- Kod: `js/defter.js` (saf), `js/izgara.js` (ızgara), `js/defter-ui.js` (sayfa). Mimari: `docs/MIMARI.md`.

## Devir kuralları (başka yazılımcı veya yapay zekâ devam edecekse)
- İşe başlamadan `CLAUDE.md`, `docs/MIMARI.md` ve `docs/ISLEM_GUNLUGU.md`'nin en üst kaydını oku.
- Her çalışmanın sonunda `docs/ISLEM_GUNLUGU.md`'nin en üstüne kayıt ekle: tarih, istek, yapılanlar, dosyalar, doğrulama, açık işler. Gerekirse bu skill'i (`.claude/skills/germba-muhasebe/SKILL.md`) güncelle.
- Mimari: saf çekirdek (`js/*-hesap.js`, `js/defter.js`) + kayıt adaptörü (`js/store.js`) + arayüz (`js/*-ui.js`); yeni sayfa için `ui.js`'e yalnız SAYFA ve MENU satırı eklenir.

## Otomasyonda nasıl karşılanır
Sitede var olanlar: para hareketleri, cari, gelen kutusu (WhatsApp/dekont/Excel), sohbet arama, dekont okuma (OCR), ekstre PDF, şantiye carileri (004-005), posta (006, 010), asistan (yerel veya çevrimiçi model) ve günlük denetim (007), faturalar (008), puantaj ve yemek (009), ortak gider-hakediş-asgari-kümülatif (011), çek-daire-vergi (012), masraf-tesellüm-banka-yapı denetim (013), Excel arşivinden aktarım (014), cari kartı (015), cari defteri ve işlem günlüğü (016), Gmail gibi posta kutusu (017: okuma, yanıt, gönderim, taslak, planlı, etiket, filtre), şantiye çalışma alanı ve SGK dosyası (018), bütçe-kâr/zarar, nakit akışı, ay kapanışı, hakediş icmali, mutabakat ve şantiye günlüğü (019).

Fatura kuralları (020): KDV yalnız 0015 kodlu vergidir; elektrik ve telefon faturasındaki öteki vergiler indirilmez. Bizim kestiğimiz tevkifat KDV 2'dir. Firma bir kez tanıtılır (tür, gider kalemi, şantiye); birden çok şantiyeye mal verenin şantiyesi boş bırakılır.
Maliyet cariye yazılan iş ve maldır, ödeme değildir. Teminat borçtan düşmez, yalnız şimdi ödenmez. Kapatılan ayın cari kaydı değişmez; düzeltme gerekirse ay yeniden açılır. Mutabakat dökümü gerçek hesaptır (gayri resmi ödeme de düşülür), resmi dosyaya konmaz. Bütün akış: `docs/TASARIM.md`.
Şantiye çalışma alanı: Şantiyeler listesinden seçilen şantiyede yalnız o şantiyenin cari, bordro, taşeron, çek, daire ve belgeleri görünür. SGK dosyası yapı ruhsatı başına açılır; taşeron ayrı dosya açmaz, ana dosyada alt işveren olur. Asgari işçilik tahmini m² × birim maliyet × oranın %75'idir ve mali müşavire onaylatılır. Kurallar ve kaynaklar: `docs/SGK_ARASTIRMASI.md`.
Posta kutusunda: muhasebe ekleri (fatura, dekont, ekstre) taramada belge arşivine ve Aktarım onayına düşer; tehlikeli posta karantinada kalır, bağlantıları ve resimleri kapalıdır. Banka/IBAN değişikliği bildiren posta yanıtlanmadan önce telefonla teyit edilir. Gönderilen postaya IBAN ve kimlik numarası elle yazılır, sisteme (taslak, filtre, etiket adı) kaydedilmez.
İrsaliye ve fatura (024): mal önce irsaliyeyle gelir, faturası sonra kesilir; aynı mal iki kez borç yazılmaz. Tesellüm faturasına bağlanınca borç yalnız faturadan kalır, faturadaki miktar sahada alınanla karşılaştırılır. Silinen kayıt Rapor > Silinenler sayfasından geri gelir (025).

Taşeron faturası (026): önce iş yapılır, fatura sonra gelir. Hakedişi veya yevmiyesi caride yazılıysa fatura o işin belgesidir; yalnız farkı (genelde tevkifat düşülmüş KDV) borç yazılır. Kullanıcı Faturalar > Ayrıntı'da seçer. Eksik belge, nakit sınırı, elden ücret ve tevkifat: Finans > Resmi ve gerçek hesap. Kurallar ve kaynaklar: `docs/SANTIYE_MUHASEBE_ARASTIRMASI.md`; rakamlar her yıl `js/resmi.js` MEVZUAT içinde yenilenir.

Personel ve taşeron hesabı (027), sitedeki kayıt mantığı:
- **Doğrudan bağlı personel** (`cariler.tur=personel`, kendi carisi): aylık ücret ÷ 30 veya 26 = günlük; gün × günlük = hakediş; bordrodaki asgari ve avanslar düşülür, kalan görünür.
- Aylık ücret 30'a bölünür, pazarlar ücretlidir (kullanıcının kararı, 2026-12-24); hesap `js/puantaj.js` `personelPuantaj`.
- **Taşeron ekibi** (`isciler.cari_id` = taşeronun carisi): götürü işte ekibin puantajı borç yazılmaz, adına ödenen asgari taşeronun hakedişinden düşer.
- **Alt taşeron** (028, `cariler.ust_cari_id`): ödemesi, ekibinin asgarisi, yemeği ve metrajı ana taşeronun carisine yazılır, `alt_cari_id` kimin için olduğunu söyler. Kendi carisine satır yazılmaz, yoksa iki kez sayılır.
- **Şirket ve dönem** (029): girişte seçilir. Şirketlerin carisi, kartı ve faturası karışmaz. Cari defteri seçili yılı gösterir; önceki yılların kalanı ilk satırda "devir"dir, kaydedilmez. İnşaatın maliyeti ve kârı yıla bölünmez.
- Kayıtta SGK durumu eksik veya "yok" olan kişi denetimde uyarı verir; amaç bildirimi tamamlatmaktır.

Yeni modül eklerken:
- Supabase'de yeni migration sıradaki numarayla (020, 021...), RLS "yalniz_sahip"; para tablosuysa `gunluk` tetikleyicisi bağlanır; değilse `sil_gunluk` (025) ile silinenleri izlenir.
- Hesaplar saf JS dosyasında, kuruşla; testler `npm test`.
- Her modül günlük denetime bir kural ekler (vadesi gelen çek, ayın 25'i yapılandırma, eksik dekont vb.).
- Excel'den aktarım için yukarıdaki sütun adları eşleştirme anahtarıdır. Arşivden aktar sayfası maaş (`kategori=Maaş`) ve harcama / alacaklı (`kategori=Harcama`) tablolarını da tanır; ödemesini Germba'nın yaptığı harcama kişiye alacak yazılmaz.
