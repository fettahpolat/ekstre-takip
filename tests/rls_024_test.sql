-- Yalnızca yerel test: 024 (irsaliye numaraları; tesellüm faturaya bağlanınca borç bire iner)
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
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Deneme A'); insert into public.cariler(ad,tur) values ('Deneme Beton','tedarikci');
insert into public.tesellum(santiye_id,cari_id,tarih,malzeme,miktar,tutar,cariye_yaz,irsaliye_no) select s.id,c.id,'2026-11-07','C30',10,700,true,'123' from public.santiyeler s, public.cariler c;
insert into public.faturalar(yon,fatura_no,tarih,odenecek,durum,irsaliyeler) values ('gelen','DEN1','2026-11-10',840,'dosya','{ABC2026000000123}');
insert into public.cari_hareketleri(santiye_id,cari_id,fatura_id,tarih,tur,tutar) select s.id,c.id,f.id,'2026-11-10','borc',840 from public.santiyeler s, public.cariler c, public.faturalar f;
select 'bağlanmadan' as hal, sum(tutar) as borc from public.cari_hareketleri;
update public.tesellum set fatura_id=(select id from public.faturalar);
select 'bağlanınca' as hal, sum(tutar) as borc from public.cari_hareketleri;
\echo '--- 201 irsaliye: hata beklenir'
update public.faturalar set irsaliyeler = array(select 'x'||g from generate_series(1,201) g);
reset role;
