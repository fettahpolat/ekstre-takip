-- Yalnızca yerel test: 038 (kişi kartı, IBAN, dekont bağı). IBAN ve kimlik numarası uydurmadır, burada üretilir.
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users(id uuid primary key, email text);
create table auth.sessions(id uuid primary key, user_id uuid references auth.users(id), created_at timestamptz default now(), refreshed_at timestamp, not_after timestamptz, user_agent text, ip inet);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true),''),'{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n,'/'))[1:cardinality(string_to_array(n,'/'))-1] $$;
grant usage on schema auth, public, storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
grant execute on function auth.uid(), auth.jwt() to anon, authenticated;
\i supabase/schema.sql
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
\i supabase/migrations/015_cari_kart.sql
\i supabase/migrations/016_cari_defter.sql
\i supabase/migrations/017_posta_kutu.sql
\i supabase/migrations/018_santiye_sgk.sql
\i supabase/migrations/019_yonetim.sql
\i supabase/migrations/020_fatura_derin.sql
\i supabase/migrations/022_fatura_tek.sql
\i supabase/migrations/023_yedek.sql
\i supabase/migrations/024_irsaliye.sql
\i supabase/migrations/025_silinenler.sql
\i supabase/migrations/026_is_belgesi.sql
\i supabase/migrations/027_personel.sql
\i supabase/migrations/028_alt_taseron.sql
\i supabase/migrations/029_sirket.sql
\i supabase/migrations/030_drive_yedek.sql
\i supabase/migrations/031_yalniz_drive.sql
\i supabase/migrations/031_yalniz_drive.sql
\i supabase/migrations/032_sohbetler.sql
\i supabase/migrations/032_sohbetler.sql
\i supabase/migrations/033_kurye.sql
\i supabase/migrations/033_kurye.sql
\i supabase/migrations/034_oturumlar.sql
\i supabase/migrations/034_oturumlar.sql
\i supabase/migrations/035_dosya_metinleri.sql
\i supabase/migrations/035_dosya_metinleri.sql
\i supabase/migrations/036_sohbet_telefon.sql
\i supabase/migrations/037_sohbet_isaretleri.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(id,ad) values ('aaaaaaaa-0000-0000-0000-000000000001','Uydurma şantiye');
insert into public.cariler(id,ad,tur) values ('cccccccc-0000-0000-0000-000000000001','Uydurma taşeron','taseron');
insert into public.isciler(id,ad,cari_id) values ('dddddddd-0000-0000-0000-000000000001','Uydurma işçi','cccccccc-0000-0000-0000-000000000001');
insert into public.bordro(id,santiye_id,cari_id,ay,ad,asgari_tutar) values ('eeeeeeee-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','2026-01','Uydurma işçi',100);
reset role;
select count(*) as gunluk_once from public.islem_gunlugu \gset
\i supabase/migrations/038_kisi_karti.sql
\i supabase/migrations/038_kisi_karti.sql
\echo '--- göç duran kayda dokunmaz, günlüğe yazmaz (beklenen: t | 1)'
select (select count(*) from public.islem_gunlugu) = :gunluk_once as ayni, (select count(*) from public.bordro where isci_id is null) as bordro;
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.kisi_bilgileri(isci_id,tc_no,telefon) values ('dddddddd-0000-0000-0000-000000000001','1'||repeat('0',10),'0500');
insert into public.is_donemleri(isci_id,santiye_id,giris,cikis) values ('dddddddd-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','2026-01-05','2026-03-01'),('dddddddd-0000-0000-0000-000000000001',null,'2026-06-01',null);
insert into public.ibanlar(isci_id,iban) values ('dddddddd-0000-0000-0000-000000000001','TR'||repeat('1',24)),('dddddddd-0000-0000-0000-000000000001','TR'||repeat('2',24));
insert into public.ibanlar(cari_id,iban,fatura_turu) values ('cccccccc-0000-0000-0000-000000000001','TR'||repeat('3',24),'resmi');
insert into public.ibanlar(odeyen,iban) values ('Germba','TR'||repeat('4',24));
update public.bordro set isci_id='dddddddd-0000-0000-0000-000000000001';
\echo '--- sahip okur; şirket kendiliğinden dolar (beklenen: 1 | 2 | 4 | 0)'
select (select count(*) from public.kisi_bilgileri) k, (select count(*) from public.is_donemleri) d, (select count(*) from public.ibanlar) i, (select count(*) from public.ibanlar where sirket_id is null) sirketsiz;
\echo '--- kişisel bilgi günlüğe düşmez (beklenen: 0)'
select count(*) from public.islem_gunlugu where tablo in ('kisi_bilgileri','is_donemleri','ibanlar');
\echo '--- HATA beklenir: aynı IBAN ikinci kişiye yazılamaz'
insert into public.ibanlar(cari_id,iban) values ('cccccccc-0000-0000-0000-000000000001','TR'||repeat('1',24));
\echo '--- HATA beklenir: eksik IBAN'
insert into public.ibanlar(cari_id,iban) values ('cccccccc-0000-0000-0000-000000000001','TR12');
\echo '--- HATA beklenir: hem işçiye hem cariye bağlı IBAN'
insert into public.ibanlar(cari_id,isci_id,iban) values ('cccccccc-0000-0000-0000-000000000001','dddddddd-0000-0000-0000-000000000001','TR'||repeat('5',24));
\echo '--- HATA beklenir: çıkış girişten önce'
insert into public.is_donemleri(isci_id,giris,cikis) values ('dddddddd-0000-0000-0000-000000000001','2026-05-01','2026-04-01');
\echo '--- HATA beklenir: geçersiz dekont özeti'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,dekont_ozet) values ('aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','2026-01-10','odeme',5,'x');
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,dekont_ozet) values ('aaaaaaaa-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','2026-01-10','odeme',5,repeat('a',64));
\echo '--- yabancı göremez, değiştiremez, ekleyemez (beklenen: 0 | 0 | 0, UPDATE 0, DELETE 0, HATA)'
set test.uid='22222222-2222-2222-2222-222222222222';
select (select count(*) from public.kisi_bilgileri) k, (select count(*) from public.is_donemleri) d, (select count(*) from public.ibanlar) i;
update public.kisi_bilgileri set telefon='x'; delete from public.ibanlar;
insert into public.ibanlar(odeyen,iban) values ('Yabancı','TR'||repeat('9',24));
reset role;
\echo '--- HATA beklenir: anon ve sunucu işleri okuyamaz (4 hata)'
set role anon; select iban from public.ibanlar; select tc_no from public.kisi_bilgileri; reset role;
set role service_role; select iban from public.ibanlar; select tc_no from public.kisi_bilgileri; reset role;
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
\echo '--- kişi silinince kişisel bilgisi de gider, bordrosu durur (beklenen: 0 | 0 | 2 | 1)'
delete from public.isciler;
select (select count(*) from public.kisi_bilgileri) k, (select count(*) from public.is_donemleri) d, (select count(*) from public.ibanlar) i, (select count(*) from public.bordro where isci_id is null) b;
reset role;
