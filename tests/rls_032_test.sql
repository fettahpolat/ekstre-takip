-- Yalnızca yerel test: 032 (sohbetler)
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
\echo '--- sahip: paketten sohbet ve mesaj ekler'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.sohbetler(ad,kimlik,kaynak) values ('Deneme','wa:1','whatsapp');
insert into public.sohbet_mesajlari(sohbet_id,sohbet,tarih,saat,gonderen,metin,ozet,sira,yon,tur) select id,'Deneme','2026-11-30','10:00','X','m1','wa:a',1000,'gelen','metin' from public.sohbetler;
\echo '--- metin dosyasından gelen satır: sohbet kendiliğinden açılır, sıra dolar (beklenen: metin:Eski | t)'
insert into public.sohbet_mesajlari(sohbet,tarih,saat,gonderen,metin,ozet) values ('Eski','2026-11-30','10:00','X','m2','z1');
select s.kimlik, m.sira = (extract(epoch from timestamptz '2026-11-30 10:00+03')*1000000)::bigint as sira_dogru from public.sohbet_mesajlari m join public.sohbetler s on s.id=m.sohbet_id where m.ozet='z1';
\echo '--- HATA beklenir: aynı mesaj ikinci kez'
insert into public.sohbet_mesajlari(sohbet_id,sohbet,tarih,gonderen,metin,ozet) select id,'Deneme','2026-11-30','X','m1','wa:a' from public.sohbetler where kimlik='wa:1';
\echo '--- HATA beklenir: bilinmeyen tür'
insert into public.sohbet_mesajlari(sohbet,tarih,gonderen,metin,ozet,tur) values ('Eski','2026-11-30','X','y','z2','baska');
\echo '--- HATA beklenir: başka şirketin sohbetine mesaj'
insert into public.sirketler(ad) values ('İkinci Şirket');
insert into public.sohbet_mesajlari(sohbet_id,sirket_id,sohbet,tarih,gonderen,metin,ozet) select s.id,k.id,'Deneme','2026-11-30','X','y','z3' from public.sohbetler s, public.sirketler k where s.kimlik='wa:1' and k.ad='İkinci Şirket';
\echo '--- yabancı: okuyamaz (beklenen: 0 | 0), HATA beklenir: ekleyemez'
set test.uid='22222222-2222-2222-2222-222222222222';
select (select count(*) from public.sohbetler) as sohbet, (select count(*) from public.sohbet_mesajlari) as mesaj;
insert into public.sohbetler(ad,kimlik) values ('X','y');
reset role;
\echo '--- HATA beklenir: anon'
set role anon; select count(*) from public.sohbetler; reset role;
\echo '--- sahip: sohbeti siler, yalnız onun mesajları gider (beklenen: 1)'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
delete from public.sohbetler where kimlik='wa:1';
select count(*) as kalan from public.sohbet_mesajlari;
reset role;
