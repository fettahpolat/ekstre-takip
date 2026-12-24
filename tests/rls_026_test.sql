-- Yalnızca yerel test: 026 (fatura, caride yazılı işin belgesi olabilir)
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
\i supabase/migrations/019_yonetim.sql
\i supabase/migrations/020_fatura_derin.sql
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/020_fatura_derin.sql
\i supabase/migrations/022_fatura_tek.sql
\i supabase/migrations/022_fatura_tek.sql
\i supabase/migrations/023_yedek.sql
\i supabase/migrations/023_yedek.sql
\i supabase/migrations/024_irsaliye.sql
\i supabase/migrations/024_irsaliye.sql
\i supabase/migrations/025_silinenler.sql
\i supabase/migrations/025_silinenler.sql
\i supabase/migrations/026_is_belgesi.sql
\i supabase/migrations/026_is_belgesi.sql
\echo '--- 026 başladı'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into santiyeler(id,ad) values ('a0000000-0000-0000-0000-000000000001','Deneme');
insert into cariler(id,ad) values ('b0000000-0000-0000-0000-000000000001','Deneme taşeron');
insert into hakedisler(santiye_id,cari_id,tarih,kalem,metraj,birim,birim_fiyat) values ('a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','2026-11-01','Kalıp',100,'m2',1000);
insert into faturalar(id,yon,fatura_no,durum,tarih,kdv,tevkifat,odenecek,is_karsiligi,santiye_id,cari_id) values ('c0000000-0000-0000-0000-000000000001','gelen','DEN1','islendi','2026-11-20',20000,8000,112000,100000,'a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001');
insert into cari_hareketleri(id,santiye_id,cari_id,fatura_id,tarih,tur,tutar,aciklama) values ('d0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','2026-11-20','borc',12000,'KDV');
\echo '--- toplam borç 112000 olmalı'
select sum(tutar)::int as borc from cari_hareketleri where tur='borc';
\echo '--- eksi ve ödenecekten büyük karşılık reddedilir (2 hata)'
update faturalar set is_karsiligi=-1;
update faturalar set is_karsiligi=112001;
\echo '--- fark satırı silinince fatura yeniden dosya olur'
delete from cari_hareketleri where fatura_id is not null;
select durum from faturalar;
\echo '--- yabancı göremez (0)'
set test.uid='22222222-2222-2222-2222-222222222222';
select count(*) from faturalar;
