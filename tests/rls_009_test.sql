-- Yalnızca yerel test: 009 (puantaj ve yemek) geçişi ve satır güvenliği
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
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/009_puantaj_yemek.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Belen'); insert into public.cariler(ad) values ('Yemekçi Ltd');
insert into public.isciler(ad,kategori,gunluk_ucret,mesai_ucret,santiye_id) select 'Ali Usta','Usta',2000,300,id from public.santiyeler;
insert into public.puantaj(santiye_id,isci_id,tarih,giris,cikis,saat,fazla_mesai,yevmiye,gunluk_ucret,mesai_ucret,yapilan_is)
  select s.id,i.id,'2026-12-15','08:00','17:00',9,2,1,2000,300,'iç sıva' from public.santiyeler s, public.isciler i;
insert into public.yemek_kayitlari(santiye_id,tarih,ogun,adet,birim_fiyat,cari_id,giren) select s.id,'2026-12-15','ogle',14,150,c.id,'Turan' from public.santiyeler s, public.cariler c;
\echo '--- sahip görür: 1 1 1'
select (select count(*) from public.isciler), (select count(*) from public.puantaj), (select count(*) from public.yemek_kayitlari);
\echo '--- HATA beklenir: aynı işçi aynı gün aynı şantiye ikinci kez'
insert into public.puantaj(santiye_id,isci_id,tarih) select s.id,i.id,'2026-12-15' from public.santiyeler s, public.isciler i;
\echo '--- HATA beklenir: yevmiye 4'
insert into public.puantaj(santiye_id,isci_id,tarih,yevmiye) select s.id,i.id,'2026-12-16',4 from public.santiyeler s, public.isciler i;
\echo '--- HATA beklenir: gecersiz ogun'
insert into public.yemek_kayitlari(santiye_id,tarih,ogun,adet) select id,'2026-12-16','gece',3 from public.santiyeler;
\echo '--- HATA beklenir: eksi yemek'
insert into public.yemek_kayitlari(santiye_id,tarih,adet) select id,'2026-12-16',-1 from public.santiyeler;
\echo '--- HATA beklenir: puantajı olan işçi silinemez'
delete from public.isciler;
\echo '--- HATA beklenir: puantajı olan şantiye silinemez'
delete from public.santiyeler;
\echo '--- yemekçi cari silinince yemek kaydı kalır, cari boşalır: 1 t'
delete from public.cariler;
select count(*), bool_and(cari_id is null) from public.yemek_kayitlari;
set test.uid='22222222-2222-2222-2222-222222222222';
\echo '--- yabanci 0 0 0'
select (select count(*) from public.isciler), (select count(*) from public.puantaj), (select count(*) from public.yemek_kayitlari);
\echo '--- HATA beklenir: yabanci ekleyemez'
insert into public.isciler(ad) values ('X');
reset role;
\echo '--- anon erisimi yok (HATA beklenir)'
set role anon; select count(*) from public.puantaj;
