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
\i supabase/migrations/003_sohbet.sql
\i supabase/migrations/004_santiye.sql
\i supabase/migrations/005_santiye_kart.sql
\i supabase/migrations/006_posta.sql
\i supabase/migrations/007_asistan.sql
\i supabase/migrations/008_faturalar.sql
\i supabase/migrations/009_puantaj_yemek.sql
\i supabase/migrations/010_posta_gmail.sql
\i supabase/migrations/011_asama1.sql
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/011_asama1.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Belen'); insert into public.cariler(ad, tur) values ('Kalıpçı Ekip', 'taseron');
\echo '--- hakediş cariye borç yazar: 120 m2 x 450 = 54000'
insert into public.hakedisler(santiye_id,cari_id,tarih,donem,blok,kalem,birim,metraj,birim_fiyat) select s.id,c.id,'2026-11-30','2026-11','A Blok','Kalıp','m2',120,450 from public.santiyeler s, public.cariler c;
select tur, tutar, blok, kategori, aciklama from public.cari_hareketleri;
\echo '--- hakediş değişince cari satırı da değişir (metraj 130 → 58500)'
update public.hakedisler set metraj = 130;
select count(*) adet, sum(tutar) toplam from public.cari_hareketleri where kaynak like 'hakedis:%';
\echo '--- bordro: bekliyorken cariye yazmaz, ödendi olunca ödeme yazar'
insert into public.bordro(santiye_id,cari_id,ay,ad,brans,asgari_tutar,sgk_gun,sgk_tutar) select s.id,c.id,'2026-11','Örnek Kişi','Kalıp',22104.67,30,7800 from public.santiyeler s, public.cariler c;
select count(*) bordro_satiri from public.cari_hareketleri where kaynak like 'bordro:%';
update public.bordro set durum='odendi', odeme_tarihi='2026-12-05';
select tur, tutar, kategori, fatura_turu from public.cari_hareketleri where kaynak like 'bordro:%';
\echo '--- ödendi kaldırılınca ödeme satırı silinir'
update public.bordro set durum='bekliyor', odeme_tarihi=null;
select count(*) bordro_satiri from public.cari_hareketleri where kaynak like 'bordro:%';
\echo '--- ödendi ama tarihsiz kabul edilmez (hata beklenir)'
\set ON_ERROR_STOP off
update public.bordro set durum='odendi';
\echo '--- hakediş silinince cari satırı silinir'
delete from public.hakedisler;
select count(*) kalan from public.cari_hareketleri;
\echo '--- ortak gider sütunları'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,kategori,odeyen,fatura_turu,odeme_turu) select s.id,c.id,'2026-12-01','odeme',1500,'Yakıt','Alim','slip','kart' from public.santiyeler s, public.cariler c;
select kategori, odeyen, fatura_turu, odeme_turu from public.cari_hareketleri;
\echo '--- yabancı kullanıcı hiçbir şey görmez ve yazamaz'
set test.uid='22222222-2222-2222-2222-222222222222';
select (select count(*) from public.hakedisler) h, (select count(*) from public.bordro) b, (select count(*) from public.cari_hareketleri) c;
insert into public.bordro(santiye_id,ay,ad,asgari_tutar) select id,'2026-11','x',1 from public.santiyeler;
reset role;
