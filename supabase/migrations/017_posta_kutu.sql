-- 017: Posta kutusu (Gmail gibi): gönderme, yanıtlama, konuşma görünümü, taslak, planlı gönderim, erteleme, etiket ve filtre.
-- 016'dan sonra, Supabase SQL Editor'de bir kez çalıştırın. Yalnız sütun ekler; mevcut postalara dokunmaz. İkinci kez çalıştırmak zararsızdır.

alter table public.postalar add column if not exists cc text;                                  -- bilgi (Cc) alıcıları
alter table public.postalar add column if not exists yanit_kimligi text;                       -- In-Reply-To: hangi postaya yanıt
alter table public.postalar add column if not exists referanslar text;                         -- References: konuşmanın önceki postaları
alter table public.postalar add column if not exists etiketler text[] not null default '{}';   -- kullanıcının etiketleri
alter table public.postalar add column if not exists gonderildi boolean not null default false; -- bizim gönderdiğimiz posta
alter table public.postalar add column if not exists taslak jsonb;                             -- taslak: {kime, cc, bcc, konu, html, ekler[{ad,tur,boyut,yol}], yanit_kimligi, referanslar, iletilen_id}
alter table public.postalar add column if not exists planli timestamptz;                       -- planlı gönderim zamanı (taslakla birlikte)
alter table public.postalar add column if not exists ertele timestamptz;                       -- ertelenen posta bu zamana kadar gelen kutusunda görünmez

-- Taslakta konu ve gövde 1 MB'ı geçmesin (ekler tabloya değil depolamaya yazılır)
alter table public.postalar drop constraint if exists postalar_taslak_boyut;
alter table public.postalar add constraint postalar_taslak_boyut check (taslak is null or pg_column_size(taslak) < 1048576);

create index if not exists postalar_planli_idx on public.postalar (planli) where planli is not null;
create index if not exists postalar_mesaj_idx on public.postalar (user_id, mesaj_kimligi);
-- Mevcut RLS kuralı (yalniz_sahip) yeni sütunları da kapsar; yeni kural gerekmez.
