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
