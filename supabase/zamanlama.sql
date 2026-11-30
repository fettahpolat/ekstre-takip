-- Her gün Türkiye saatiyle 09:00'da (06:00 UTC) hatırlatma fonksiyonunu çağırır.
-- İki yeri kendi bilginizle değiştirin. Bu dosyayı doldurulmuş haliyle GitHub'a YÜKLEMEYİN.
-- CRON_SECRET yalnızca İngilizce harf (a-z, A-Z) ve rakam içermeli; ç ğ ı İ ö ş ü hata (401 yetkisiz) verir.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('ekstre-bildirim', '0 6 * * *', $$
  select net.http_post(
    url     := 'https://PROJE_KODUNUZ.supabase.co/functions/v1/bildirim',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','BURAYA_CRON_SECRET'),
    body    := '{}'::jsonb
  );
$$);

-- Hemen bir deneme mesajı göndermek için (yine iki yeri değiştirerek):
-- select net.http_post(url := 'https://PROJE_KODUNUZ.supabase.co/functions/v1/bildirim',
--   headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','BURAYA_CRON_SECRET'),
--   body := '{"test":true}'::jsonb);
-- Sonucu görmek için:  select status_code, content from net._http_response order by id desc limit 5;
