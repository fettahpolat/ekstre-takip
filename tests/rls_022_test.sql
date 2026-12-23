-- Yalnızca yerel test: 022 (fatura aynı şantiyede cariye bir kez yazılır, şantiyelere bölünebilir)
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
\set ON_ERROR_STOP on
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Deneme A'),('Deneme B');
insert into public.cariler(ad) values ('Deneme Demir');
insert into public.faturalar(yon, fatura_no, tarih, odenecek, durum) values ('gelen','DEN1','2026-11-01',100,'islendi');
insert into public.cari_hareketleri(santiye_id,cari_id,fatura_id,tarih,tur,tutar) select s.id,c.id,f.id,'2026-11-01','borc',50 from public.santiyeler s, public.cariler c, public.faturalar f;
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) select s.id,c.id,'2026-11-01','borc',5 from public.santiyeler s, public.cariler c;
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) select s.id,c.id,'2026-11-01','borc',5 from public.santiyeler s, public.cariler c;
\set ON_ERROR_STOP off
\echo '--- bir hata beklenir: aynı fatura aynı şantiyeye ikinci kez'
insert into public.cari_hareketleri(santiye_id,cari_id,fatura_id,tarih,tur,tutar) select s.id,c.id,f.id,'2026-11-01','borc',50 from public.santiyeler s, public.cariler c, public.faturalar f where s.ad='Deneme A';
\echo '--- payın biri silinince fatura işlenmiş kalır, ikisi de silinince geri döner'
delete from public.cari_hareketleri where fatura_id is not null and santiye_id=(select id from public.santiyeler where ad='Deneme A');
select durum, 'bir pay kaldı' as hal from public.faturalar;
delete from public.cari_hareketleri where fatura_id is not null;
select durum, 'pay kalmadı' as hal from public.faturalar;
reset role;
