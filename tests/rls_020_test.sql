-- Yalnızca yerel test: 020 (fatura vergi ayrımı ve satırları, firma varsayılanları) geçişi ve satır güvenliği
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
\set ON_ERROR_STOP on
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Deneme A');
insert into public.cariler(ad, tur, gider_kalemi, varsayilan_santiye_id) select 'Deneme Beton', 'tedarikci', 'Beton', id from public.santiyeler;
insert into public.faturalar(yon, fatura_no, tarih, matrah, kdv, tevkifat, diger_vergi, kdv_dagilim, satirlar, durum) values ('gelen','DEN1','2026-11-01',1000,200,80,50,'[{"oran":20,"matrah":1000,"kdv":200}]','[{"ad":"C30","miktar":10,"birim":"m³","tutar":1000}]','dosya');
select tevkifat, diger_vergi, satirlar->0->>'ad' as ad from public.faturalar;
\echo '--- şantiye silinince firma kalır, varsayılanı boşalır'
delete from public.santiyeler; select ad, varsayilan_santiye_id is null as bos from public.cariler;
\set ON_ERROR_STOP off
\echo '--- iki hata beklenir: boş gider kalemi, dizi olmayan satırlar'
update public.cariler set gider_kalemi=' ';
update public.faturalar set satirlar='{"a":1}';
\echo '--- yabancı kullanıcı: 0 satır'
set test.uid='22222222-2222-2222-2222-222222222222';
select 'yabancı' as kim, count(*) from public.faturalar;
reset role;
