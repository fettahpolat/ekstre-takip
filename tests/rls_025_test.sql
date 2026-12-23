-- Yalnızca yerel test: 025 (silinenler: günlük, birlikte geri getirme, bağların onarımı, yabancıya kapalı)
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
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Deneme A'); insert into public.cariler(ad,tur) values ('Deneme Alıcı','musteri'),('Deneme Beton','tedarikci');
create temp view ozet as select (select count(*) from public.daireler) daire,(select count(*) from public.taksitler) taksit,(select count(*) from public.cekler) cek,(select count(*) from public.faturalar) fatura,(select count(*) from public.tesellum) tesellum,
  (select count(*) from public.cari_hareketleri) cari,(select coalesce(sum(tutar),0) from public.cari_hareketleri) toplam;
insert into public.daireler(santiye_id,blok,daire_no,tur,cari_id,bedel,satis_tarihi) select s.id,'A','1','satis',c.id,1000,'2026-11-01' from public.santiyeler s, public.cariler c where c.tur='musteri';
insert into public.taksitler(daire_id,vade,tutar,odendi,odeme_tarihi) select id,('2026-11-0'||g)::date,100,g<3,case when g<3 then date '2026-11-05' end from public.daireler, generate_series(1,3) g;
insert into public.cekler(yon,cari_id,santiye_id,tutar,tarih,vade) select 'verilen',c.id,s.id,300,'2026-11-01','2026-12-01' from public.santiyeler s, public.cariler c where c.tur='tedarikci';
insert into public.faturalar(yon,fatura_no,tarih,odenecek,durum,cari_id) select 'gelen','DEN1','2026-11-10',840,'islendi',id from public.cariler where tur='tedarikci';
insert into public.cari_hareketleri(santiye_id,cari_id,fatura_id,tarih,tur,tutar) select s.id,c.id,f.id,'2026-11-10','borc',840 from public.santiyeler s, public.cariler c, public.faturalar f where c.tur='tedarikci';
select 'başta' hal, * from ozet;
delete from public.daireler; delete from public.cekler; delete from public.faturalar;
select 'silinince' hal, * from ozet;
\echo '--- yabancı getiremez: hata beklenir'
set test.uid='22222222-2222-2222-2222-222222222222';
select public.silineni_getir(1);
set test.uid='11111111-1111-1111-1111-111111111111';
select public.silineni_getir(id) from public.islem_gunlugu where islem='sil' and tablo='daireler';
select public.silineni_getir(id) from public.islem_gunlugu where islem='sil' and tablo='cekler';
select public.silineni_getir(id) from public.islem_gunlugu where islem='sil' and tablo='faturalar';
select 'geri gelince' hal, * from ozet;
select durum, (select count(*) from public.cari_hareketleri where fatura_id=f.id) bagli from public.faturalar f;
\echo '--- ikinci kez getirme: hata beklenir'
select public.silineni_getir(id) from public.islem_gunlugu where islem='sil' and tablo='cekler';
reset role; set role anon;
\echo '--- anon: izin hatası beklenir'
select public.silineni_getir(1);
reset role;
