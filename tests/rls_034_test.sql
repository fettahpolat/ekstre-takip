-- Yalnızca yerel test: 034 (açık oturumlar)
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
insert into auth.sessions(id,user_id,user_agent,ip) select ('aaaaaaaa-0000-0000-0000-00000000000'||i)::uuid,'11111111-1111-1111-1111-111111111111','Uydurma '||i,'192.0.2.1' from generate_series(1,4) i;
insert into auth.sessions(id,user_id) values ('bbbbbbbb-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222');
update auth.sessions set not_after=now()-interval '1 day' where id='aaaaaaaa-0000-0000-0000-000000000004';
\echo '--- sahip: süresi geçmeyen kendi oturumları, bu cihaz başta (beklenen: 3 | t | Uydurma 2)'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111'; set test.jwt='{"session_id":"aaaaaaaa-0000-0000-0000-000000000002"}';
select count(*) as adet, (array_agg(bu))[1] as bu, (array_agg(cihaz))[1] as cihaz from public.oturumlarim();
\echo '--- HATA beklenir: auth.sessions doğrudan okunamaz'
select * from auth.sessions;
\echo '--- sahip: birini kapatır, yabancınınkini kapatamaz (beklenen: 1 | 0)'
select public.oturum_kapat('aaaaaaaa-0000-0000-0000-000000000001') as kendi;
select public.oturum_kapat('bbbbbbbb-0000-0000-0000-000000000001') as yabanci;
\echo '--- HATA beklenir: bu cihaz belli değilse toplu kapatma yapılmaz'
set test.jwt='{}'; select public.diger_oturumlari_kapat();
\echo '--- sahip: diğerlerini kapatır, bu cihaz kalır (beklenen: 2, sonra 1)'
set test.jwt='{"session_id":"aaaaaaaa-0000-0000-0000-000000000002"}';
select public.diger_oturumlari_kapat() as kapanan;
select count(*) as kalan from public.oturumlarim();
\echo '--- yabancı: liste boş (beklenen: 0)'
set test.uid='22222222-2222-2222-2222-222222222222'; select count(*) as adet from public.oturumlarim();
\echo '--- HATA beklenir: yabancı kapatamaz'
select public.oturum_kapat('bbbbbbbb-0000-0000-0000-000000000001');
reset role;
\echo '--- yabancının oturumu duruyor (beklenen: 1)'
select count(*) as adet from auth.sessions where user_id='22222222-2222-2222-2222-222222222222';
\echo '--- HATA beklenir: anon'
set role anon; select * from public.oturumlarim();
reset role;
