-- Yalnızca yerel test: 013 (3. aşama: masraf listesi alanları, banka → cari, tesellüm, yapı denetim, ortaklık, sözleşme, sabit ödemeler), tetikleyiciler ve satır güvenliği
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
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/014_arsiv.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Belen');
insert into public.cariler(ad) values ('Opet');
\echo '--- arşiv satırı eklenir'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,kategori,arsiv_anahtar) select s.id,c.id,'2025-01-03','pesin',1500,'Yakıt','arsiv:0123456789abcdef#1' from public.santiyeler s, public.cariler c;
insert into public.bordro(santiye_id,ay,ad,asgari_tutar,arsiv_anahtar) select id,'2025-02','Ali Deneme',20000,'arsiv:0123456789abcdef#1' from public.santiyeler;
insert into public.vergi_odemeleri(santiye_id,tur,vade,ana_tutar,odendi,odeme_tarihi,arsiv_anahtar) select id,'sgk_prim','2025-03-25',10000,true,'2025-03-25','arsiv:0123456789abcdef#1' from public.santiyeler;
select (select count(*) from public.cari_hareketleri) ch, (select count(*) from public.bordro) b, (select count(*) from public.vergi_odemeleri) v;
\set ON_ERROR_STOP off
\echo '--- aynı anahtar ikinci kez eklenemez (hata beklenir)'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,arsiv_anahtar) select s.id,c.id,'2025-01-03','pesin',1500,'arsiv:0123456789abcdef#1' from public.santiyeler s, public.cariler c;
\echo '--- bozuk anahtar reddedilir (hata beklenir)'
insert into public.bordro(santiye_id,ay,ad,asgari_tutar,arsiv_anahtar) select id,'2025-02','X',1,'TR12 0006' from public.santiyeler;
\set ON_ERROR_STOP on
\echo '--- başka kullanıcı aynı anahtarı kullanabilir ama ilk kullanıcının satırını göremez'
set test.uid='22222222-2222-2222-2222-222222222222';
select count(*) yabanci_gorur from public.cari_hareketleri;
set test.uid='11111111-1111-1111-1111-111111111111';
select count(*) sahip_gorur from public.cari_hareketleri where arsiv_anahtar is not null;
\echo '--- anahtarsız normal kayıtlar etkilenmez'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) select s.id,c.id,'2025-01-03','pesin',1500 from public.santiyeler s, public.cariler c;
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) select s.id,c.id,'2025-01-03','pesin',1500 from public.santiyeler s, public.cariler c;
select count(*) toplam from public.cari_hareketleri;
