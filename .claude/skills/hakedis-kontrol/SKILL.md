---
name: hakedis-kontrol
description: Taşeron hakedişini ödemeden önce denetleme rehberi. Sözleşme, metraj, birim fiyat, önceki hakedişler, avans, ekibe ödenen asgari, teminat, fatura ve tevkifatı karşılaştırıp şimdi ne ödenebileceğini bulur. Kullanıcı "hakediş", "taşerona ne kadar ödeyeceğiz", "hakedişi kontrol et", "fazla ödedik mi", "metraj", "teminat", "taşeron faturası geldi" dediğinde kullan.
---

# Hakediş ve taşeron kontrolü

## Temel hesap
Şimdi ödenebilecek = yapılan iş − bugüne kadar ödenen − tutulan teminat

Örnek:

| | TL |
|---|---|
| Hakedişler toplamı | 200.000 |
| Avans ve ödemeler | − 90.000 |
| Taşeronun ekibine ödenen asgari | − 30.000 |
| Teminat (%10) | − 20.000 |
| **Şimdi ödenebilecek** | **60.000** |

Teminat borçtan silinmez, iş teslim edilince ödenir. Sonuç eksi çıkarsa taşerona fazla ödenmiştir. Hesap `js/butce.js` `hakedisIcmali` ile yapılır, elle yeniden yazılmaz. Sayfası: şantiye > Taşeron ve işçi > Hakediş icmali.

## Kontrol sırası
1. **Sözleşme:** Kalem ve birim fiyat sözleşmedekiyle aynı mı? Bedel KDV dahil mi, hariç mi?
2. **Metraj:** Yapılan iş yerinde ölçüldü mü, kim ölçtü? Aynı blok ve kalem daha önce yazıldı mı?
3. **Toplam:** Hakedişlerin toplamı sözleşme bedelini aşıyor mu? Aşıyorsa ek iş mi, hata mı?
4. **Ödenenler:** Avans, çek, elden ödeme ve başkasının cebinden ödenenler caride yazılı mı?
5. **Ekibin asgarisi:** Bordroda "ödendi" ve taşeronun carisine bağlı mı? Bağlı değilse borçtan düşmez.
6. **Çalışma şekli:** Taşeron götürüyse ekibinin puantajı borç yazılmaz. Hem hakediş hem yevmiye yazıldıysa aynı iş iki kez borçtur; yevmiye yalnız sözleşme dışı işse kalır.
7. **Teminat:** Yüzde her hakedişte girilmiş mi? İş bitmeden serbest bırakılan var mı?
8. **Fatura:** Hakedişi caride yazılı işin faturası ikinci kez borç yazılmaz. Faturalar > Ayrıntı'da caride yazılı iş seçilir, yalnız fark yazılır.
9. **Tevkifat ve nakit:** Uyarı varsa ödemeden önce mali müşavire sorulur. Güncel sınırlar `js/resmi.js` `MEVZUAT` içindedir.

## Kendiliğinden gelen uyarılar
Günlük denetim (`js/denetim.js` `hakedisSuphesi`) sözleşme bedelinin aşılmasını, son 60 günde aynı metrajın iki kez girilmesini ve birim fiyatın değişmesini bildirir. Bütün geçmişe bakmak için yalnız okuyan sorgu:
```sql
select 'sözleşme aşıldı' as sorun, s.santiye_id, s.cari_id, null as kalem, s.bedel as beklenen, h.yapilan as bulunan
from (select user_id, santiye_id, cari_id, sum(bedel) as bedel from sozlesmeler where durum <> 'iptal' and bedel > 0 group by 1, 2, 3) s
join (select user_id, santiye_id, cari_id, sum(tutar) as yapilan from hakedisler group by 1, 2, 3) h using (user_id, santiye_id, cari_id)
where h.yapilan > s.bedel
union all
select 'aynı metraj birden çok kez', santiye_id, cari_id, min(kalem), 1, count(*) from hakedisler
group by user_id, santiye_id, cari_id, lower(trim(kalem)), coalesce(blok, ''), birim, metraj having count(*) > 1
union all
select 'birim fiyat değişmiş', santiye_id, cari_id, min(kalem), min(birim_fiyat), max(birim_fiyat) from hakedisler
group by user_id, santiye_id, cari_id, lower(trim(kalem)), birim having count(distinct birim_fiyat) > 1;
```
Çıkan satır hata demek değildir: iki katın metrajı gerçekten aynı olabilir, fiyat zamla değişmiş olabilir. Kullanıcıya sorulur. Aynı metraj ayrı katlardaysa blok alanına kat da yazılır, uyarı kalkar. Bedeli yazılmamış sözleşme ve sözleşmesi hiç girilmemiş taşeron bu sorguda çıkmaz; ayrıca söylenir.

## Malzeme ve ceza kesintisi
Sitede kesinti için ayrı alan yoktur. "Satış" türüyle yazılmaz (şantiyenin geliri şişer). Kesinti varsa tutarı ve nedeni kullanıcıya ayrıca bildirilir, nasıl işleneceği sorulur.

## Sonuç nasıl yazılır
Yukarıdaki örnek gibi küçük bir tablo, altında bulunan sorunlar ve tek cümlelik öneri: "60.000 TL ödenebilir" ya da "Önce A blok metrajını netleştirin".

## Kurallar
- Hakediş, ödeme ve teminat kaydı kullanıcı istemeden değiştirilmez.
- Metraj ve fiyat tahmin edilmez.
- Stopaj ve tevkifat oranına karar verilmez; karar mali müşavirindir.
- Gerçek ad, tutar ve sözleşme bilgisi depoya, PR'a veya günlüğe yazılmaz.
