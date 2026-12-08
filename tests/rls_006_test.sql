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
\echo '--- 006 ikinci kez calisabilmeli'
\i supabase/migrations/006_posta.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.postalar(hesap,klasor,ozet,konu,seviye) values ('info@germbainsaat.com','INBOX','a1','Ekstre','temiz');
\echo '--- HATA beklenir: ayni posta ikinci kez'
insert into public.postalar(hesap,klasor,ozet,konu) values ('info@germbainsaat.com','INBOX','a1','Ekstre');
\echo '--- HATA beklenir: gecersiz seviye'
insert into public.postalar(hesap,klasor,ozet,seviye) values ('info@germbainsaat.com','INBOX','a2','kotu');
\echo '--- yabanci kullanici 0 gormeli'
set test.uid='22222222-2222-2222-2222-222222222222';
select count(*) from public.postalar;
reset role; set role anon;
\echo '--- HATA beklenir: anon'
select count(*) from public.postalar;
