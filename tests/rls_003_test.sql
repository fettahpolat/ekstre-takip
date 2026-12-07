-- Yalnızca yerel test: Supabase auth/storage taklidi + 003 (sohbet geçmişi) geçişi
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
\i supabase/migrations/003_sohbet.sql
\echo '--- 003 ikinci kez calisabilmeli (veri silmez)'
\i supabase/migrations/003_sohbet.sql
\echo '--- sahip: mesaj ekler (user_id otomatik), belge baglar'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.belgeler(id,yol,ad,tur,boyut,ozet) values ('bbbbbbbb-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111/2026/11/abc-dekont.pdf','dekont.pdf','application/pdf',1000,'hash-1');
insert into public.sohbet_mesajlari(sohbet,tarih,saat,gonderen,metin,ek_adi,belge_id,tutar,ara,ozet) values
 ('Alim Bey','2026-11-30','10:05','Alim Yılmaz','Şantiye için elden 5.000 TL','dekont-1.pdf','bbbbbbbb-0000-0000-0000-000000000001',5000,'alim yilmaz santiye icin elden 5.000 tl','o1'),
 ('Alim Bey','2026-11-30','10:06','Fettah','tamam',null,null,null,'fettah tamam','o2');
select count(*) as sahip_mesaj from public.sohbet_mesajlari;
\echo '--- arama (ara sutunu, ilike) calisir'
select metin from public.sohbet_mesajlari where sohbet='Alim Bey' and ara ilike '%santiye%';
\echo '--- HATA beklenir: ayni sohbette ayni ozet'
insert into public.sohbet_mesajlari(sohbet,tarih,gonderen,metin,ozet) values ('Alim Bey','2026-11-30','Fettah','tamam','o2');
\echo '--- baska sohbette ayni ozet olabilir'
insert into public.sohbet_mesajlari(sohbet,tarih,gonderen,metin,ozet) values ('Muhasebe','2026-11-30','Fettah','tamam','o2');
\echo '--- HATA beklenir: bos sohbet adi'
insert into public.sohbet_mesajlari(sohbet,tarih,gonderen,metin,ozet) values ('','2026-11-30','Fettah','x','o9');
\echo '--- HATA beklenir: gecersiz saat'
insert into public.sohbet_mesajlari(sohbet,tarih,saat,gonderen,metin,ozet) values ('Alim Bey','2026-11-30','25:61','Fettah','x','o10');
\echo '--- HATA beklenir: baskasi adina satir (user_id farkli)'
insert into public.sohbet_mesajlari(user_id,sohbet,tarih,gonderen,metin,ozet) values ('22222222-2222-2222-2222-222222222222','Alim Bey','2026-11-30','Fettah','x','o11');
\echo '--- belge silinince mesaj kalir, belge_id bosalir'
delete from public.belgeler where id='bbbbbbbb-0000-0000-0000-000000000001';
select count(*) as mesaj_kaldi, count(belge_id) as belge_bagli from public.sohbet_mesajlari;
\echo '--- yabanci kullanici: hicbir seyi goremez, ekleyemez, silemez'
reset role; set role authenticated; set test.uid='22222222-2222-2222-2222-222222222222';
select count(*) as yabanci_gorur from public.sohbet_mesajlari;
\echo '--- HATA beklenir: yabanci ekleme'
insert into public.sohbet_mesajlari(sohbet,tarih,gonderen,metin,ozet) values ('Alim Bey','2026-11-30','X','y','z1');
delete from public.sohbet_mesajlari;
reset role; select count(*) as silinmedi from public.sohbet_mesajlari;
\echo '--- anon: erisim yok'
set role anon;
select count(*) from public.sohbet_mesajlari;
reset role;
\echo '--- sahip: sohbeti siler'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
delete from public.sohbet_mesajlari where sohbet='Alim Bey';
select count(*) as kalan from public.sohbet_mesajlari;
