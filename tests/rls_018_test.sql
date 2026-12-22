-- Yalnızca yerel test: 018 (şantiye SGK dosyası ve belgeleri) geçişi, kısıtlar, günlük ve satır güvenliği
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
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/018_santiye_sgk.sql
\set ON_ERROR_STOP on
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Deneme A'),('Deneme B');
insert into public.sgk_dosyalari(santiye_id, ad, alan_m2, birim_maliyet, iscilik_orani) select id, 'A blok', 1000, 18200, 9 from public.santiyeler where ad='Deneme A';
insert into public.santiye_belgeleri(santiye_id, sgk_dosya_id, kategori, donem) select santiye_id, id, 'tahakkuk', '2026-11' from public.sgk_dosyalari;
insert into public.santiye_belgeleri(santiye_id, kategori) select id, 'diger' from public.santiyeler where ad='Deneme B';
update public.sgk_dosyalari set durum='bitti';
select tablo, islem, alanlar from public.islem_gunlugu order by id;
\set ON_ERROR_STOP off
\echo '--- altı hata beklenir: başka şantiyenin dosyası, uzun numara, dönem biçimi, tarih sırası, belgeli dosya silme, dosyalı şantiye silme'
insert into public.santiye_belgeleri(santiye_id, sgk_dosya_id, kategori) select s.id, d.id, 'diger' from public.santiyeler s, public.sgk_dosyalari d where s.ad='Deneme B';
update public.sgk_dosyalari set aciklama='sicil 12345678901234';
update public.santiye_belgeleri set donem='2026-13';
update public.sgk_dosyalari set ise_baslama='2026-05-01', bitis='2026-04-01';
delete from public.sgk_dosyalari;
delete from public.santiyeler where ad='Deneme A';
\echo '--- yabancı kullanıcı: 0 ve 0 görür, ekleyemez (hata beklenir)'
create temp table sid as select id from public.santiyeler limit 1;
set test.uid='22222222-2222-2222-2222-222222222222';
select (select count(*) from public.sgk_dosyalari) dosya, (select count(*) from public.santiye_belgeleri) belge;
insert into public.sgk_dosyalari(santiye_id, ad) select id, 'x' from sid;
reset role; set role anon;
\echo '--- girişsiz kullanıcı okuyamaz (hata beklenir)'
select count(*) from public.sgk_dosyalari;
reset role;
