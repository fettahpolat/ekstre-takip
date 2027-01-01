-- Yalnızca yerel test: 033 (dosya kuryesi)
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
\echo '--- sahip: dosya yeri yazar, aynı içerik güncellenir (beklenen: 1 | BBBBBBBBBBBB)'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.drive_dosyalari(ozet,cesit,drive_id,boyut) values (repeat('a',64),'asil','AAAAAAAAAAAA',10);
insert into public.drive_dosyalari(ozet,cesit,drive_id,boyut) values (repeat('a',64),'asil','BBBBBBBBBBBB',10) on conflict (user_id,ozet,cesit) do update set drive_id=excluded.drive_id;
select count(*) as adet, max(drive_id) as yer from public.drive_dosyalari;
\echo '--- HATA beklenir: bozuk özet'
insert into public.drive_dosyalari(ozet,drive_id,boyut) values ('kisa','AAAAAAAAAAAA',10);
\echo '--- sahip: kuryeyle belge (beklenen: t)'
insert into public.belgeler(yol,ad,tur,boyut,ozet,belge_turu,drive_id,drive_tarihi,depodan_silindi,kurye) values ('11111111-1111-1111-1111-111111111111/2026/12/x-a.pdf','a.pdf','application/pdf',10,repeat('a',64),'dekont','BBBBBBBBBBBB',now(),now(),true) returning kurye;
\echo '--- yabancı: okuyamaz (beklenen: 0)'
set test.uid='22222222-2222-2222-2222-222222222222';
select count(*) as adet from public.drive_dosyalari;
\echo '--- HATA beklenir: yabancı ekleyemez'
insert into public.drive_dosyalari(ozet,drive_id,boyut) values (repeat('b',64),'AAAAAAAAAAAA',10);
reset role;
\echo '--- HATA beklenir: anon'
set role anon; select count(*) from public.drive_dosyalari;
reset role;
