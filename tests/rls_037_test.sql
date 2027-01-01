-- Yalnızca yerel test: 037 (sohbet işaretleri, yıldız)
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
\i supabase/migrations/036_sohbet_telefon.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.sohbetler(ad,kimlik,kaynak) values ('Uydurma','wa:uydurma','whatsapp');
insert into public.sohbet_mesajlari(sohbet_id,sohbet,tarih,saat,gonderen,metin,ozet,sira,yon,tur) select id,'Uydurma','2026-01-01','10:00','x','m','o1',1,'gelen','metin' from public.sohbetler;
reset role;
\i supabase/migrations/037_sohbet_isaretleri.sql
\i supabase/migrations/037_sohbet_isaretleri.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
\echo '--- 037 öncesi kayıtlar durur, işaretsizdir (beklenen: f | f | 0 | f)'
select s.arsiv, s.favori, s.okunmamis, m.yildiz from public.sohbetler s join public.sohbet_mesajlari m on m.sohbet_id=s.id;
\echo '--- sahip işaretler (beklenen: t | t | -1 | t)'
update public.sohbetler set arsiv=true, favori=true, okunmamis=-1;
update public.sohbet_mesajlari set yildiz=true where ozet='o1';
select s.arsiv, s.favori, s.okunmamis, m.yildiz from public.sohbetler s join public.sohbet_mesajlari m on m.sohbet_id=s.id;
\echo '--- HATA beklenir: geçersiz sayı'
update public.sohbetler set okunmamis=-2;
\echo '--- yabancı değiştiremez (beklenen: UPDATE 0, UPDATE 0)'
set test.uid='22222222-2222-2222-2222-222222222222';
update public.sohbetler set arsiv=false;
update public.sohbet_mesajlari set yildiz=false;
reset role;
\echo '--- HATA beklenir: anon'
set role anon; select yildiz from public.sohbet_mesajlari; reset role;
