---
name: ay-kapanisi
description: Şantiye muhasebesinde ay sonu kapanışı ve mutabakat rehberi. Banka, cari, fatura, bordro ve puantajı karşılaştırır, eksikleri listeler, ayın kapatılmaya hazır olup olmadığını söyler. Kullanıcı "ayı kapat", "ay sonu", "mutabakat", "banka ile cari tutuyor mu", "bu ay ne eksik" dediğinde kullan.
---

# Ay kapanışı ve mutabakat

Kapanış, "bu ayın hesabı tamam, artık değişmesin" demektir. Kapanan ayda cari kaydı eklenemez, silinemez; şantiyesi, carisi, tarihi, türü ve tutarı değişmez.

Kapanış şantiye şantiye yapılır. Önce hangi şantiye ve hangi ay olduğu netleşir; söylenmediyse biten son ay alınır.

## Sıra
Sıra önemlidir: her adım sonrakinin rakamını değiştirir.

| Adım | Nerede | Tamam sayılması için |
|---|---|---|
| 1. Banka | Finans > Banka hareketlerini cariye at | Her hareketin carisi var veya "cariye ait değil" denmiş |
| 2. Fatura | Şantiye > Faturalar | Ayın faturaları işlendi; taşeron faturası caride yazılı işe bağlandı |
| 3. Malzeme | Şantiye > Malzeme tesellüm | Teslim alınanın faturası veya borcu var |
| 4. Puantaj | Taşeron ve işçi > Personel ay sonu, Hakediş ve yevmiye | Yevmiyeler cariye işlendi |
| 5. Bordro ve SGK | SGK dosyası | Asgari ücretler ödendi, prim kaydı açıldı |
| 6. Çek ve sabit ödeme | Çek ve daire | Vadesi gelen çek sonuçlandı, sabit ödemeler işlendi |
| 7. Belge | Cariler > Resmi ve gerçek hesap | Fatura türü ve ödeme şekli dolu; nakit ve tevkifat uyarıları okundu |
| 8. Mutabakat | Cariler > Mutabakat | Bakiyesi büyük carilerle hesap karşılaştırıldı |
| 9. Kapat | Bütçe ve takip > Ay kapanışı | Önemli eksik kalmadı |

`js/ay-kapanis.js` `ayKontrol` 2-7. adımların çoğunu sayar. **Bankayı saymaz**; 1. adım bu yüzden ayrıca bakılır.

## Banka ile cari karşılaştırması
Yalnız okuyan sorgu; ay başı değiştirilerek çalıştırılır. Sonuçta kişi adı yerine kayıt numarası gelir.
```sql
with ay as (select date '2026-11-01' as bas)
select case when p.cari_id is null then 'carisi seçilmemiş'
            when h.id is null then 'cari var, cariye yazılmamış (şantiye veya yön eksik)'
            else 'tutar farklı' end as sorun, p.id, p.tarih, p.tutar, h.tutar as carideki
from para_hareketleri p cross join ay
left join cari_hareketleri h on h.kaynak = 'banka:' || p.id::text and h.user_id = p.user_id
where p.tarih >= ay.bas and p.tarih < ay.bas + interval '1 month' and p.cari_yok is not true
  and coalesce(p.ne_icin, '') not in ('kart_borcu', 'kisisel', 'kisisel_borc')
  and (p.cari_id is null or h.id is null or h.tutar <> p.tutar)
order by p.tarih;
```
- Sorgu yalnız siteye girilmiş banka hareketlerini görür. Bankanın dökümündeki hareket sayısı ve toplamıyla da karşılaştırılır; siteye hiç girilmemiş hareket ancak böyle bulunur.
- Maaş ödemeleri de listelenir: günlük denetim bunları atlar, ama personelin carisine yazılmazsa kişiye borcumuz fazla görünür.
- Aynı ödeme hem bankadan hem elle yazılmış olabilir: aynı cari, aynı tutar, birkaç gün ara. Şüpheli çift gösterilir, hangisinin silineceğine kullanıcı karar verir.

## Mutabakat farkı çıkarsa
Fark = bizim bakiye − carinin söylediği bakiye. Sırayla bakılır:
1. Fark tek bir kaydın tutarına eşitse o kayıt bir tarafta eksiktir.
2. Fark bir kaydın iki katıysa o kayıt ters yöne yazılmıştır. Örnek: 5.000 TL ödeme borç yazıldıysa fark 10.000 TL olur.
3. Fark 9'a tam bölünüyorsa rakamlar yer değiştirmiş olabilir. Örnek: 5.400 yerine 4.500; fark 900.
4. Ay sonu ve ay başı kayıtları: karşı taraf aynı işlemi başka aya yazmış olabilir.
5. KDV, tevkifat ve teminat: biri dahil, diğeri hariç söylüyor olabilir.

Farkı kapatmak için uydurma düzeltme kaydı açılmaz; nedeni bulunur veya açık kalır.

## Sonuç nasıl yazılır
Kullanıcıya üç liste verilir: **kapatmayı engelleyen**, **bakılması iyi olan**, **tamam**. Her eksikte tutar ve yapılacağı sayfa yazar. Sonunda tek cümle: "Kapatılabilir" ya da "Şu 2 iş bitince kapatılabilir".

## Kurallar
- Ay, kullanıcı açıkça istemeden kapatılmaz veya yeniden açılmaz.
- Eksik kayıt tahminle doldurulmaz. Dekontu, faturası veya puantajı istenir.
- Mutabakat dökümü gerçek hesaptır; içinde gayri resmi ödeme olabilir. Resmi dosyaya, beyana ve SGK dosyasına konmaz.
- Kapanış, resmi defter kapanışı değildir. Beyanname ve bordro bildirimi mali müşavirindir.
- Rakamlar sohbette kalır; depoya, PR'a veya günlüğe gerçek ad ve tutar yazılmaz.
