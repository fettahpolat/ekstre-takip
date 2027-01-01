# Sohbetler: mimari

**Amaç:** Şirket sahibiyle yapılan WhatsApp yazışmasının tamamı sitede, WhatsApp'taki görünümüyle dursun; gelen dekont ve belgeler oradan muhasebeye işlensin. Sonra diğer sohbetler aynı yoldan eklenir.

**Bu sürümde olmayanlar:** siteden mesaj yazma, ikinci kullanıcı girişi, WhatsApp'tan kendiliğinden mesaj çekme. Karşı tarafın siteye girip yazması ayrı bir güvenlik çalışmasıdır (bütün satır kuralları tek sahibe göredir).

## Yaklaşımlar
| Yol | Artısı | Eksisi |
|---|---|---|
| **Ortak paket biçimi (seçilen):** Mac'teki araç telefon yedeğini kaynaktan bağımsız pakete çevirir, site paketi yükler | Yanıt, tepki, silinen mesaj ve dosya özeti korunur; her sohbet aynı yoldan geçer; sunucu anahtarı gerekmez | Bir aktarım adımı vardır |
| WhatsApp'ın "dışa aktar" dosyası | Hazırdı | Büyük sohbette medyayla çalışmaz; yanıt, tepki ve dosya bağı yoktur |
| Veritabanına doğrudan yazan betik | En kısa | Yönetici anahtarı ister, sitenin denetimlerini atlar |

## Akış
```
msgstore.db + medya ─► tools/whatsapp-paket.mjs ─► paket klasörü (paket.json + kucuk/<özet>.jpg)
                                                     │        büyük dosyalar ─► Google Drive klasörü
                                                     ▼
                      Sohbetler sayfası "Paket yükle" ─► js/sohbet.js (saf: denetle, satıra çevir)
                                                     ▼
                      js/store.js ─► sohbetler + sohbet_mesajlari (032), küçük resim: özel kova
                                                     ▼
                      js/sohbet-ui.js ─► WhatsApp görünümü
```

## Kurallar
1. **Aynı paket yeniden yüklenebilir.** Mesajın kimliği `ozet`'tir; var olan mesaj atlanır. Yeni mesajlar için yeni paket üretilip yüklenir.
2. **Paket onay kutusuna kayıt düşürmez.** Eski belgelerin çoğu işlenmiştir; topluca düşerse çift kayıt olur. Belge tek tek "Hareket yap" ile işlenir.
3. **Dosya veritabanında durmaz.** Mesaj `ek` alanında ad, tür, boyut, SHA-256 ve varsa Drive kimliğini taşır. Dosyası bulunamayan ek "Dosya eksik" yazar.
4. **Telefon numarası yalnız `sohbetler.telefon` alanında ve kişi kartı mesajında durur** (036, site sahibinin isteği). Sohbetin kimliği yine adresin SHA-256 özetidir; ham WhatsApp adresi yazılmaz. Elle yazılan numarayı paket değiştirmez.
   **Mesaj siteden gönderilmez.** Yazı kutusu yazıyı `wa.me` bağıyla kişinin WhatsApp'ında hazır açar; gönderme orada yapılır, mesaj siteye sonraki paketle gelir. Yanıt, WhatsApp'ın `> ` alıntısıyla eklenir.
5. **Sıra** `sira` alanıdır: milisaniye × 1000 + aynı andaki sıra no. Sayfalama buna göredir; bütün sohbet bir kerede okunmaz.
6. **İşlem durumu** (`islem`): boş, `islendi`, `gereksiz`. Kullanıcı işaretler. Özeti arşivde olan dosyada ayrıca "Arşivde var" yazar; bu, muhasebeye işlendiği anlamına gelmez.

## Paket biçimi (sürüm 1)
```
{ surum: 1, kaynak: 'whatsapp', sohbet: { kimlik, ad, tur: 'kisi'|'grup', telefon?: '+90…' }, mesajlar: [ {
  kimlik, zaman: ISO (UTC), yon: 'gelen'|'giden'|'sistem', gonderen, metin,
  tur: 'metin'|'belge'|'resim'|'video'|'ses'|'cikartma'|'konum'|'kisi'|'arama'|'silindi'|'sistem',
  ek: null | { ad, tur (mime), boyut, ozet, sure, sayfa, en, boy, drive_id, var: true|false },
  yanit: null | { kimlik, gonderen, metin, tur }, tepkiler: [ { kim: 'ben'|'karsi', emoji } ],
  iletildi, duzenlendi } ] }
```

## Yeni sohbet eklemek
Araç başka bir sohbet adıyla çalıştırılır, çıkan paket aynı düğmeyle yüklenir. Başka bir kaynak (iPhone, e-posta) yalnız aynı paketi üreten yeni bir araç ister; site değişmez.
