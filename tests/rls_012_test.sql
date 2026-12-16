-- Yalnızca yerel test: 012 (2. aşama: çek, daire satışı ve taksit, vergi-SGK ödemeleri, fatura alanları), tetikleyiciler ve satır güvenliği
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
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/012_asama2.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Belen'),('Doku');
insert into public.cariler(ad, tur) values ('Beton Firması','tedarikci'),('Daire Alıcısı','musteri');
\echo '--- verilen çek tedarikçiye ödeme yazar (100000)'
insert into public.cekler(yon,santiye_id,cari_id,banka,cek_no,tutar,tarih,vade) select 'verilen',s.id,c.id,'Banka A','0001',100000,'2026-12-01','2027-02-01' from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Beton Firması';
select tur, tutar, kategori, odeme_turu, aciklama from public.cari_hareketleri;
\echo '--- karşılıksız olunca ödeme satırı kalkar'
update public.cekler set durum='karsiliksiz' where yon='verilen';
select count(*) cek_satiri from public.cari_hareketleri where kaynak like 'cek:%';
\echo '--- daire satışı alıcıya satış yazar (2.500.000)'
insert into public.daireler(santiye_id,blok,daire_no,tur,cari_id,bedel,satis_tarihi) select s.id,'A','5','satis',c.id,2500000,'2026-10-01' from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Daire Alıcısı';
select tur, tutar, kategori, aciklama from public.cari_hareketleri where kaynak like 'daire:%';
\echo '--- taksit: ödenince tahsilat yazar, çekle ödenince yazmaz'
insert into public.taksitler(daire_id,vade,tutar) select id,'2026-11-01',500000 from public.daireler;
insert into public.taksitler(daire_id,vade,tutar) select id,'2026-12-01',300000 from public.daireler;
update public.taksitler set odendi=true, odeme_tarihi='2026-11-02', odeme_turu='eft' where tutar=500000;
select tur, tutar from public.cari_hareketleri where kaynak like 'taksit:%';
\echo '--- alınan çek alıcıya tahsilat, ciro edilince tedarikçiye ödeme yazar'
insert into public.cekler(yon,santiye_id,cari_id,tutar,tarih,vade) select 'alinan',s.id,c.id,300000,'2026-12-01','2027-01-15' from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Daire Alıcısı';
update public.taksitler set odendi=true, odeme_tarihi='2026-12-01', odeme_turu='cek', cek_id=(select id from public.cekler where yon='alinan') where tutar=300000;
update public.cekler set durum='ciro', ciro_cari_id=(select id from public.cariler where ad='Beton Firması'), ciro_santiye_id=(select id from public.santiyeler where ad='Doku'), ciro_tarihi='2026-12-03' where yon='alinan';
select c.ad, s.ad santiye, h.tur, h.tutar, split_part(h.kaynak,':',1) kaynak from public.cari_hareketleri h join public.cariler c on c.id=h.cari_id join public.santiyeler s on s.id=h.santiye_id order by kaynak, c.ad;
\echo '--- alıcının bakiyesi: 2.500.000 satış - 500.000 - 300.000 tahsilat = 1.700.000 alacak'
select sum(case when tur in ('satis','odeme') then -tutar else tutar end) bakiye from public.cari_hareketleri where cari_id=(select id from public.cariler where ad='Daire Alıcısı');
\echo '--- çek karşılıksız: tahsilat ve ciro satırları kalkar'
update public.cekler set durum='karsiliksiz' where yon='alinan';
select count(*) cek_ciro from public.cari_hareketleri where kaynak like 'cek:%' or kaynak like 'ciro:%';
\echo '--- daire silinince satış ve taksit satırları kalkar'
delete from public.daireler;
select count(*) kalan from public.cari_hareketleri where kaynak like 'daire:%' or kaynak like 'taksit:%';
\echo '--- vergi ödemesi ve fatura alanları'
insert into public.vergi_odemeleri(tur,donem,vade,ana_tutar,taksit_no,taksit_sayisi) values ('yapilandirma_7440','2026-12','2026-12-25',12500,3,36);
select tur, vade, ana_tutar, odendi from public.vergi_odemeleri;
\echo '--- hatalar beklenir: verilen çek ciro edilemez; ödendi tarihsiz olmaz'
\set ON_ERROR_STOP off
update public.cekler set durum='ciro' where yon='verilen';
update public.vergi_odemeleri set odendi=true;
\echo '--- yabancı kullanıcı hiçbir şey görmez ve yazamaz'
set test.uid='22222222-2222-2222-2222-222222222222';
select (select count(*) from public.cekler) c, (select count(*) from public.daireler) d, (select count(*) from public.taksitler) t, (select count(*) from public.vergi_odemeleri) v;
insert into public.vergi_odemeleri(tur,vade,ana_tutar) values ('kdv','2026-12-26',1);
reset role;
