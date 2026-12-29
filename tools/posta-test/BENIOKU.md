# Posta fonksiyonu yerel testi

Gerçek posta sunucusu yerine sahte bir IMAP sunucusu (hoodiecrow-imap) kullanır.

```
mkdir -p /tmp/posta && cd /tmp/posta && npm init -y && npm i imapflow postal-mime hoodiecrow-imap
cp <depo>/tools/posta-test/*.mjs /tmp/posta/ && mkdir -p test && mv entegre.mjs test/
node test/entegre.mjs          # tarayıcı çekirdeği: tarama, karantina, içerik, geri alma
# fonksiyonun tamamı (yetki, CORS, hata mesajları):
sed -e "s#npm:@supabase/supabase-js@2#/tmp/posta/sb.mjs#; s#npm:imapflow@2#/tmp/posta/imf.mjs#; s#npm:postal-mime@4#/tmp/posta/pm.mjs#" <depo>/supabase/functions/posta/index.ts > fn.mjs
node fntest.mjs
```

## 017: posta kutusu (gönderim, taslak, planlı, Sent klasörü)
Gerçek SMTP yerine `smtp-server`, Supabase yerine daha geniş sahte `sb3.mjs` kullanılır.
```
cd /tmp/posta && npm i nodemailer@6 smtp-server
cp <depo>/tools/posta-test/{sb3,imf,pm,kutu-fntest}.mjs /tmp/posta/
sed -e "s#npm:@supabase/supabase-js@2#/tmp/posta/sb3.mjs#; s#npm:imapflow@2#/tmp/posta/imf.mjs#; s#npm:postal-mime@4#/tmp/posta/pm.mjs#" \
    -e "s#npm:nodemailer@6/lib/mail-composer/index.js#/tmp/posta/node_modules/nodemailer/lib/mail-composer/index.js#; s#npm:nodemailer@6#/tmp/posta/node_modules/nodemailer/lib/nodemailer.js#" \
    <depo>/supabase/functions/posta/index.ts > fn.mjs
node kutu-fntest.mjs   # "HEPSİ GEÇTİ": tarama (Sent, cc, filtre etiketi, satır içi resim), getir (temizlenmiş HTML), ek ve tehlikeli ek, kaynak, bayrak, gönder (Bcc yalnız zarfta, Sent'e ekleme), ilet, taslaktan gönder, planlı gönderim, hata iletileri
```

## Büyük posta (10 MB üstü)
Yukarıdaki `fn.mjs` ile aynı derleme; ek olarak `cp <depo>/js/posta-parca.js /tmp/posta/parca.mjs` ve `buyuk-fntest.mjs`.
`node buyuk-fntest.mjs`: 25 MB postanın atlanmadan alınması, 18 MB ekin akarak inmesi, belgenin posta sunucusundan okunması, taslak eki klasörü, 34 MB gönderim, çöpteki tek kopyanın korunması, zamanlayıcıya hemen cevap.
