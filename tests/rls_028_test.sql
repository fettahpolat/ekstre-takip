-- Yalnızca yerel test: 028 (alt taşeron)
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
\i supabase/migrations/027_personel.sql
\i supabase/migrations/027_personel.sql
\i supabase/migrations/028_alt_taseron.sql
\i supabase/migrations/028_alt_taseron.sql
\echo '--- 028 başladı'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into santiyeler(id,ad) values ('a0000000-0000-0000-0000-000000000001','Deneme');
insert into cariler(id,ad,tur) values ('c0000000-0000-0000-0000-000000000001','Ana taşeron','taseron'),('c0000000-0000-0000-0000-000000000003','Başka taşeron','taseron');
insert into cariler(id,ad,tur,ust_cari_id) values ('c0000000-0000-0000-0000-000000000002','Alt taşeron','taseron','c0000000-0000-0000-0000-000000000001');
insert into hakedisler(santiye_id,cari_id,alt_cari_id,tarih,kalem,metraj,birim,birim_fiyat) values ('a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',null,'2026-12-02','Kaba sıva',100,'m2',150),('a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002','2026-12-02','Alçı',10,'m2',300);
insert into bordro(santiye_id,cari_id,alt_cari_id,ay,ad,asgari_tutar,durum,odeme_tarihi) values ('a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002','2026-03','Deneme işçi',2000,'odendi','2026-03-05');
insert into cari_hareketleri(santiye_id,cari_id,alt_cari_id,tarih,tur,tutar,odeyen,fatura_turu) values ('a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002','2026-03-13','odeme',500,'Germba','gayri_resmi');
\echo '--- ana taşeronun kalanı 15000+3000-2000-500 = 15500; alt taşeron payı: iş 3000, ödenen 2500'
select sum(case when tur='borc' then tutar else -tutar end) kalan from cari_hareketleri where cari_id='c0000000-0000-0000-0000-000000000001';
select coalesce(alt_cari_id::text,'kendisi') kim, sum(case when tur='borc' then tutar else 0 end) is_, sum(case when tur='odeme' then tutar else 0 end) odenen from cari_hareketleri group by 1 order by 1;
\echo '--- hiçbir satır alt taşeronun kendi carisine yazılmadı (0)'
select count(*) from cari_hareketleri where cari_id='c0000000-0000-0000-0000-000000000002';
\echo '--- reddedilir (4 hata): başka taşeronun altına satır, alt taşeronun altına alt taşeron, alt taşeronu olanı bağlama, kendine bağlama'
insert into cari_hareketleri(santiye_id,cari_id,alt_cari_id,tarih,tur,tutar,odeyen) values ('a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000003','c0000000-0000-0000-0000-000000000002','2026-03-13','odeme',1,'Germba');
insert into cariler(ad,tur,ust_cari_id) values ('İkinci kat','taseron','c0000000-0000-0000-0000-000000000002');
update cariler set ust_cari_id='c0000000-0000-0000-0000-000000000003' where id='c0000000-0000-0000-0000-000000000001';
update cariler set ust_cari_id=id where id='c0000000-0000-0000-0000-000000000003';
\echo '--- alt taşeron silinince satırlar ana taşeronda kalır (alt boş olur): 4 satır, alt dolu 0'
delete from cariler where id='c0000000-0000-0000-0000-000000000002';
select count(*), count(alt_cari_id) from cari_hareketleri where cari_id='c0000000-0000-0000-0000-000000000001';
\echo '--- yabancı göremez (0)'
set test.uid='22222222-2222-2222-2222-222222222222';
select count(*) from cari_hareketleri;
