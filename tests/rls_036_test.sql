-- Yalnızca yerel test: 036 (sohbet telefonu)
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users(id uuid primary key, email text);
create table auth.sessions(id uuid primary key, user_id uuid references auth.users(id), created_at timestamptz default now(), refreshed_at timestamp, not_after timestamptz, user_agent text, ip inet);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true),''),'{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n,'/'))[1:cardinality(string_to_array(n,'/'))-1] $$;
grant usage on schema auth, public, storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
grant execute on function auth.uid(), auth.jwt() to anon, authenticated;
\i supabase/schema.sql
\i supabase/schema.sql
insert into auth.users values ('11111111-1111-1111-1111-111111111111','SIZIN_EPOSTANIZ@ornek.com'),('22222222-2222-2222-2222-222222222222','yabanci@x.com');
\i supabase/sahip.sql
\i supabase/migrations/002_cekirdek.sql
\i supabase/migrations/003_sohbet.sql
\i supabase/migrations/004_santiye.sql
\i supabase/migrations/005_santiye_kart.sql
\i supabase/migrations/006_posta.sql
\i supabase/migrations/007_asistan.sql
\i supabase/migrations/008_faturalar.sql
\i supabase/migrations/009_puantaj_yemek.sql
\i supabase/migrations/010_posta_gmail.sql
\i supabase/migrations/011_asama1.sql
\i supabase/migrations/012_asama2.sql
\i supabase/migrations/013_asama3.sql
\i supabase/migrations/014_arsiv.sql
\i supabase/migrations/015_cari_kart.sql
\i supabase/migrations/016_cari_defter.sql
\i supabase/migrations/017_posta_kutu.sql
\i supabase/migrations/018_santiye_sgk.sql
\i supabase/migrations/019_yonetim.sql
\i supabase/migrations/020_fatura_derin.sql
\i supabase/migrations/022_fatura_tek.sql
\i supabase/migrations/023_yedek.sql
\i supabase/migrations/024_irsaliye.sql
\i supabase/migrations/025_silinenler.sql
\i supabase/migrations/026_is_belgesi.sql
\i supabase/migrations/027_personel.sql
\i supabase/migrations/028_alt_taseron.sql
\i supabase/migrations/029_sirket.sql
\i supabase/migrations/030_drive_yedek.sql
\i supabase/migrations/031_yalniz_drive.sql
\i supabase/migrations/031_yalniz_drive.sql
\i supabase/migrations/032_sohbetler.sql
\i supabase/migrations/032_sohbetler.sql
\i supabase/migrations/033_kurye.sql
\i supabase/migrations/033_kurye.sql
\i supabase/migrations/034_oturumlar.sql
\i supabase/migrations/034_oturumlar.sql
\i supabase/migrations/035_dosya_metinleri.sql
\i supabase/migrations/035_dosya_metinleri.sql
\echo '--- 036 öncesi kayıt durur, göç iki kez çalışır'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.sohbetler(ad,kimlik,kaynak) values ('Uydurma','wa:uydurma','whatsapp');
reset role;
\i supabase/migrations/036_sohbet_telefon.sql
\i supabase/migrations/036_sohbet_telefon.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
\echo '--- sahip: numara yazar, boşaltır (beklenen: 1 | t, sonra 1 | f)'
update public.sohbetler set telefon='+902000000001' where kimlik='wa:uydurma';
select count(*), bool_and(telefon is not null) from public.sohbetler;
update public.sohbetler set telefon=null where kimlik='wa:uydurma';
select count(*), bool_and(telefon is not null) from public.sohbetler;
\echo '--- HATA beklenir: biçimi bozuk numara (3 kez)'
update public.sohbetler set telefon='0200 000 00 01';
update public.sohbetler set telefon='+12';
update public.sohbetler set telefon='';
update public.sohbetler set telefon='+902000000001';
\echo '--- yabancı: okuyamaz, değiştiremez (beklenen: 0, UPDATE 0)'
set test.uid='22222222-2222-2222-2222-222222222222';
select count(telefon) from public.sohbetler;
update public.sohbetler set telefon='+902000000002';
reset role;
\echo '--- HATA beklenir: anon'
set role anon; select telefon from public.sohbetler; reset role;
\echo '--- numara yerinde (beklenen: +902000000001)'
select telefon from public.sohbetler;
