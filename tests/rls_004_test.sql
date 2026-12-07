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
\echo '--- 004 ikinci kez calisabilmeli'
\i supabase/migrations/004_santiye.sql
\echo '--- sahip: santiye, cari, hareket ekler'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(id,ad) values ('aaaaaaaa-0000-0000-0000-000000000001','Belen Sarımazı');
insert into public.cariler(id,ad) values ('cccccccc-0000-0000-0000-000000000001','Usta Ali');
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,aciklama,ek) values
 ('aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','2026-12-01','borc',10200,'sıva','{"Fatura no":"A1"}'),
 ('aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','2026-12-03','odeme',5000,'havale','{}');
select sum(case when tur='borc' then tutar else -tutar end) as kalan from public.cari_hareketleri;
\echo '--- HATA beklenir: eksi tutar'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) values ('aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','2026-12-03','odeme',-1);
\echo '--- HATA beklenir: hareketi olan santiye silinemez'
delete from public.santiyeler where id='aaaaaaaa-0000-0000-0000-000000000001';
\echo '--- HATA beklenir: ayni adla ikinci santiye'
insert into public.santiyeler(ad) values ('Belen Sarımazı');
\echo '--- yabanci kullanici hicbir sey gormez (0, 0, 0)'
set test.uid='22222222-2222-2222-2222-222222222222';
select (select count(*) from public.santiyeler), (select count(*) from public.cariler), (select count(*) from public.cari_hareketleri);
\echo '--- HATA beklenir: yabanci ekleyemez'
insert into public.santiyeler(ad) values ('X');
\echo '--- anon hicbir sey okuyamaz (HATA beklenir)'
reset role; set role anon;
select count(*) from public.cari_hareketleri;
