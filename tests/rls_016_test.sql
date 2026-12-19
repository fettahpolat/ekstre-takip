-- Yalnızca yerel test: 011 (1. aşama: ortak gider sütunları, hakediş, asgari bordro) geçişi, tetikleyiciler ve satır güvenliği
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
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/016_cari_defter.sql
\set ON_ERROR_STOP on
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Deneme'); insert into public.cariler(ad, tur, brans) values ('Örnek Usta', 'taseron', 'Kalıpçı');
\echo '--- yevmiye satırı: ay, iş, gün, ücret; ücreti belli değilse tutar 0 olabilir'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,kategori,donem,kalem,miktar,birim,birim_fiyat) select s.id,c.id,'2026-08-31','borc',110250,'Yevmiye','2026-08','Kalıp',31.5,'gün',3500 from public.santiyeler s, public.cariler c;
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,kategori,donem,miktar) select s.id,c.id,'2026-11-30','borc',0,'Yevmiye','2026-11',9 from public.santiyeler s, public.cariler c;
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,alan) select s.id,c.id,'2026-09-15','odeme',5000,'Telefon şirketi' from public.santiyeler s, public.cariler c;
select donem, kalem, miktar, birim_fiyat, tutar, alan from public.cari_hareketleri order by tarih;
\echo '--- değişiklik ve silme günlüğe yazılır (eski ve yeni değerle)'
update public.cari_hareketleri set birim_fiyat = 2000, tutar = 18000 where donem = '2026-11';
update public.cari_hareketleri set aciklama = aciklama where donem = '2026-11';
delete from public.cari_hareketleri where alan = 'Telefon şirketi';
select islem, tablo, alanlar, eski->>'tutar' eski_tutar, yeni->>'tutar' yeni_tutar from public.islem_gunlugu order by id;
\set ON_ERROR_STOP off
\echo '--- eksi tutar kabul edilmez (hata beklenir)'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) select s.id,c.id,'2026-09-15','odeme',-1 from public.santiyeler s, public.cariler c;
\echo '--- ay biçimi yanlışsa kabul edilmez (hata beklenir)'
update public.cari_hareketleri set donem = 'Ağustos' where donem = '2026-08';
\echo '--- kullanıcı günlüğe elle yazamaz, değiştiremez, silemez (üç hata beklenir)'
insert into public.islem_gunlugu(tablo, kayit_id, islem) values ('cari_hareketleri', gen_random_uuid(), 'ekle');
update public.islem_gunlugu set islem = 'sil';
delete from public.islem_gunlugu;
select count(*) gunluk_satiri from public.islem_gunlugu;
\echo '--- yabancı kullanıcı günlüğü göremez'
set test.uid='22222222-2222-2222-2222-222222222222';
select count(*) yabanci_gorur from public.islem_gunlugu;
reset role;
