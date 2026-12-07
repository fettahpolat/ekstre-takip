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
\echo '--- 005 ikinci kez calisabilmeli'
\i supabase/migrations/005_santiye_kart.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.hesaplar(id,banka,banka_turu,tur,segment,ad) values ('dddddddd-0000-0000-0000-000000000001','Yapı Kredi','ozel','kart','bireysel','Kart');
insert into public.santiyeler(id,ad) values ('aaaaaaaa-0000-0000-0000-000000000001','Belen Sarımazı');
insert into public.cariler(id,ad) values ('cccccccc-0000-0000-0000-000000000001','Demir Ltd');
insert into public.islemler(hesap_id,tarih,alici,tutar,santiye_id,cari_id,cari_tur) values ('dddddddd-0000-0000-0000-000000000001','2026-12-01','Demir',500,'aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','pesin');
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) values ('aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','2026-12-02','pesin',100);
select count(*) as bagli_islem from public.islemler where santiye_id is not null;
\echo '--- HATA beklenir: gecersiz cari_tur'
insert into public.islemler(hesap_id,tarih,alici,tutar,cari_tur) values ('dddddddd-0000-0000-0000-000000000001','2026-12-01','X',1,'baska');
\echo '--- HATA beklenir: gecersiz tur'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) values ('aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','2026-12-02','x',1);
