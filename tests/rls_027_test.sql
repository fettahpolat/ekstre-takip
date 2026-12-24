-- Yalnızca yerel test: 027 (personel ve taşeron ekibi)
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
\echo '--- 027 başladı'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into santiyeler(id,ad) values ('a0000000-0000-0000-0000-000000000001','Deneme');
insert into cariler(id,ad,tur,calisma) values ('b0000000-0000-0000-0000-000000000001','Deneme personel','personel',null),('b0000000-0000-0000-0000-000000000002','Deneme taşeron','taseron','goturu');
insert into isciler(ad,cari_id,santiye_id,sgkli,aylik_ucret,ay_gunu,gunluk_ucret) values ('Deneme personel','b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',true,60000,30,2000);
insert into cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,kategori,donem,miktar,birim,birim_fiyat,kaynak) values ('a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','2026-11-30','borc',56000,'Yevmiye','2026-11',28,'gün',2000,'yevmiye:a:b:2026-11');
insert into hakedisler(santiye_id,cari_id,tarih,kalem,metraj,birim,birim_fiyat) values ('a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000002','2026-11-30','Kaba işçilik',1,'goturu',200000);
insert into bordro(santiye_id,cari_id,ay,ad,asgari_tutar,sgk_gun,durum,odeme_tarihi) values ('a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','2026-11','Deneme personel',28075.50,30,'odendi','2026-12-05'),('a0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000002','2026-11','Deneme işçi',28075.50,30,'odendi','2026-12-05');
\echo '--- kalan: personel 27924.50, taşeron 171924.50'
select c.ad, sum(case when h.tur='borc' then h.tutar else -h.tutar end) kalan from cari_hareketleri h join cariler c on c.id=h.cari_id group by c.ad order by c.ad;
\echo '--- geçersiz çalışma şekli ve ay günü reddedilir (2 hata)'
update cariler set calisma='baska';
update isciler set ay_gunu=12;
\echo '--- yabancı göremez (0)'
set test.uid='22222222-2222-2222-2222-222222222222';
select count(*) from isciler;
