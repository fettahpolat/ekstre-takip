-- Yalnızca yerel test: Supabase auth/storage taklidi + 003 (sohbet geçmişi) geçişi
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n,'/'))[1:cardinality(string_to_array(n,'/'))-1] $$;
grant usage on schema auth, public, storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
grant execute on function auth.uid() to anon, authenticated;
\i supabase/schema.sql
insert into auth.users values ('11111111-1111-1111-1111-111111111111','SIZIN_EPOSTANIZ@ornek.com'),('22222222-2222-2222-2222-222222222222','yabanci@x.com');
\i supabase/sahip.sql
\i supabase/migrations/002_cekirdek.sql
\i supabase/migrations/003_sohbet.sql
\i supabase/migrations/004_santiye.sql
\i supabase/migrations/005_santiye_kart.sql
\i supabase/migrations/006_posta.sql
\i supabase/migrations/007_asistan.sql
\i supabase/migrations/007_asistan.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.asistan_mesajlari(oturum,rol,metin) values ('o','kullanici','merhaba');
insert into public.asistan_onerileri(baslik,islemler) values ('x','[]');
insert into public.gelistirme_istekleri(baslik) values ('Garanti ekstresi');
\echo '--- HATA beklenir: gecersiz durum'
insert into public.gelistirme_istekleri(baslik,durum) values ('y','bilmem');
set test.uid='22222222-2222-2222-2222-222222222222';
\echo '--- yabanci 0 0 0'
select (select count(*) from public.asistan_mesajlari),(select count(*) from public.asistan_onerileri),(select count(*) from public.gelistirme_istekleri);
reset role; set role anon;
\echo '--- HATA beklenir: anon'
select count(*) from public.asistan_onerileri;
