# Şantiye muhasebe programı: baştan sona tasarım

Amaç: bir inşaatın parasını, ilk bütçeden daire satışına kadar tek yerde izlemek. Her kayıt bir kez girilir; toplamlar kayıtlardan hesaplanır.

## Akış
| Adım | Soru | Nerede | Durum |
|---|---|---|---|
| 1. Bütçe | Bu inşaat kaça mal olacak? | Bütçe ve kâr / zarar | 019 |
| 2. Sözleşme | Kiminle, kaça anlaştık? | Sözleşmeler | 013 |
| 3. Günlük | Bugün sahada ne oldu? | Şantiye günlüğü, Puantaj ve yemek | 019, 009 |
| 4. İş ve mal | Kim ne yaptı, ne aldık? | Hakediş ve yevmiye, Malzeme tesellüm, Faturalar | 011, 013, 008 |
| 5. Hakediş hesabı | Taşerona şimdi ne ödenir? | Hakediş icmali (teminat) | 019 |
| 6. Ödeme | Kime, neyle ödedik? | Cari defteri, Çekler, Banka dağıtımı, Kartlar | 012, 013, 016 |
| 7. SGK ve vergi | Bildirim ve prim tamam mı? | SGK dosyası, Bordro, Vergi | 018, 011, 012 |
| 8. Satış | Hangi daire satıldı, taksit geldi mi? | Daireler ve taksitler | 012 |
| 9. Nakit | Önümüzdeki haftalarda para yetiyor mu? | Nakit akışı | 019 (tablo gerekmez) |
| 10. Mutabakat | Cariyle hesabımız tutuyor mu? | Cari mutabakatı | 019 (tablo gerekmez) |
| 11. Kapanış | Ay tamam mı, kilitlensin mi? | Ay kapanışı | 019 |
| Fatura | Hangi firma, hangi şantiye, ne kadar KDV? | Fatura firmaları, KDV hazırlığı, Malzeme fiyatları | 020 |
| Belge | İşin ne kadarı belgeli, nakit sınırı aşıldı mı? | Resmi ve gerçek hesap | 026 |
| Personel | Kime ne kadar kaldı? | Personel ay sonu | 027 |
| 12. Sonuç | Kâr mı ettik? | Bütçe ve kâr / zarar | 019 |

## Hesap kuralları
- **Maliyet, ödeme değildir.** Maliyet = cariye yazılan iş ve mal (`borc`, `pesin`) + şantiyenin SGK primi (ödenmemiş olsa da). Ödeme yalnız borcu azaltır. Girilen işten fazla ödeme yapılan cariler ekranda uyarılır; maliyet orada eksik görünür.
- **Kalem:** taşeron işi branşına, gider kendi kategorisine gider (`maliyetKalemi`). Bütçedeki ad aynıysa eşleşir; büyük/küçük harf önemsizdir.
- **İnşaat sonu tahmini:** her kalemde bütçe ile gerçekleşenin büyüğü.
- **Satış geliri:** satış bedeli; tahsil edilen ayrıca gösterilir. Germba'nın kendi dairesi satış sayılmaz.
- **Teminat** borçtan düşmez, yalnız "şimdi ödenebilecek" tutardan düşer; serbest bırakılınca ödenebilir olur.
- **Nakit akışı** yalnız vadesi bilinen kayıtları sayar. Çekle ödenecek taksit çekten sayılır. Geciken çıkış ilk haftadan düşer, geciken giriş katılmaz.
- **Kapalı ay:** o şantiyenin cari kaydında şantiye, cari, tarih, tür ve tutar değişmez; ekleme ve silme olmaz. Kuralı veritabanı korur (`kapali_ay_koru`), arayüz değil. Kart harcamasından türeyen satırlar `islemler` tablosundadır, kilitlenmez; değişirse kapanışta "Sonradan değişti" görünür.
- **KDV hazırlığı:** yalnız 0015 kodlu vergi KDV'dir. Gelen faturanın KDV'si tam indirilir, bizim kestiğimiz tevkifat KDV 2 olarak ayrıca görünür; giden faturada kesilen tevkifat hesaplanandan düşer. Tutarı bilinmeyen ve dövizli fatura toplama girmez, uyarılır. Beyanname değildir.
- **Fatura cariye bir kez yazılır.** Şantiyelere bölünebilir; payların toplamı ödenecek tutara eşittir. Veritabanı aynı faturayı aynı şantiyeye ikinci kez almaz.
- **Taşeronun faturası**, caride yazılı hakediş veya yevmiyenin belgesiyse ikinci kez borç yazılmaz: cariye yazılan + `is_karsiligi` = ödenecek (026).
- **Bize bağlı personel:** aylık ücret ÷ 30 (veya 26) = günlük; gün × günlük = hakediş; hakediş − bankadan asgari − avans = kalan. Her personelin kendi carisi vardır (027).
- **Ücretli pazar:** aylık ücreti 30'a bölünen personelde, o hafta en az bir gün çalıştıysa pazar kendiliğinden sayılır. Eksiksiz ay 28 veya 31 çekse de 30 gündür. Pazara yazılan satır (0 veya 2 yevmiye) bu kuralı geçersiz kılar.
- **Götürü taşeron:** ekibinin puantajı borç yazılmaz. Ekibi adına ödenen asgari, hakedişinden düşer (027).
- **Alt taşeron:** hesabı ana taşeronun defterinde yürür; ödemesi, ekibinin asgarisi ve metrajı ana taşeronun carisine `alt_cari_id` ile yazılır. Kalan tektir, dağılım tablosu kimin payı olduğunu gösterir (028).
- **Hakediş uyarıları:** toplam sözleşme bedelini aşınca, aynı kalem, blok ve metraj ikinci kez yazılınca, birim fiyat değişince günlük denetim sorar; kaydı engellemez.
- **Belgesi eksik iş** = yapılan iş − faturalı − fişli − bordrolu. Bordro, faturasız işten fazla sayılmaz.
- **Borç yaşı:** ödeme en eski borçtan düşülür. Aynı carinin şantiyeleri birlikte netleşir; şantiye içinde yalnız oradaki hesap sayılır.
- **Malzeme fiyatı** = satır tutarı / miktar (KDV hariç, iskonto düşülmüş).
- **Şirket:** her şirketin defteri ayrıdır (029); hiçbir toplam iki şirketi birleştirmez. Resmi oranlar ve tatil günleri ortaktır.
- **Dönem:** kaydın yılı, işin ait olduğu aydır (`donem`), yoksa tarihidir. Örnek: 2025'ten 30.000 TL borç kaldıysa 2026 defterinin ilk satırı "2025 yılından devir 30.000 TL" olur; kalan borç bütün kayıtların kalanına eşittir. Eski yıla kayıt girilince devir kendiliğinden düzelir.
- **Dönemden etkilenmeyenler:** panel, kart hesabı, nakit akışı, borç yaşı, açık çek ve vergi toplamları, bütçe ve kâr/zarar, sözleşme, daire, ortaklık. İnşaat birkaç yıl sürer; bunlar işin başından beri hesaplanır.
- **Mutabakat** gerçek hesaptır, gayri resmi ödeme de düşülür; resmi dosyaya konmaz.

## Bilerek yapılmayanlar
| Konu | Neden | Ne zaman |
|---|---|---|
| Resmi defter, beyanname, e-Fatura kesme | Mali müşavirin yazılımında; bu site ön muhasebe | Yapılmayacak |
| Depo ve malzeme tüketimi | Her torba çıkışını yazacak depocu gerekir; eksik girilirse yanlış sonuç verir | Sahada düzenli kayıt tutulabilirse |
| Birden çok kullanıcı ve yetki | Bütün satır güvenliği tek sahibe göre kurulu; ayrı ve dikkatli bir geçiş ister | İkinci kişi kullanacağı zaman |
| Hakedişte stopaj ve KDV tevkifatı | Oranı işin türüne göre değişir | Mali müşavir oranları verince |
