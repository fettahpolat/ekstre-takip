-- Yalnızca yerel test: 019 (bütçe, ay kapanışı, günlük, teminat) geçişi, kapalı ay kilidi, işlem günlüğü ve satır güvenliği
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
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/019_yonetim.sql
\set ON_ERROR_STOP on
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Deneme A'),('Deneme B');
insert into public.cariler(ad, tur) values ('Usta','taseron');
insert into public.hakedisler(santiye_id, cari_id, tarih, donem, kalem, birim, metraj, birim_fiyat, teminat_orani) select s.id, c.id, '2026-10-15', '2026-10', 'Sıva', 'm2', 100, 10, 10 from public.santiyeler s, public.cariler c where s.ad='Deneme A';
insert into public.cari_hareketleri(santiye_id, cari_id, tarih, tur, tutar) select s.id, c.id, '2026-10-20', 'odeme', 300 from public.santiyeler s, public.cariler c;
insert into public.butce_kalemleri(santiye_id, kalem, tutar) select id, 'Sıvacı', 5000 from public.santiyeler where ad='Deneme A';
insert into public.santiye_gunlugu(santiye_id, tarih, yapilan) select id, '2026-10-15', 'Sıva' from public.santiyeler where ad='Deneme A';
insert into public.ay_kapanislari(santiye_id, ay) select id, '2026-10' from public.santiyeler where ad='Deneme A';
\echo '--- kapalı ayda serbest: açıklama, teminat iadesi, başka şantiye, başka ay (hata beklenmez)'
update public.cari_hareketleri set aciklama='not' where tur='odeme';
update public.hakedisler set teminat_iade='2026-12-01';
update public.cari_hareketleri set tutar=301 where santiye_id=(select id from public.santiyeler where ad='Deneme B');
insert into public.cari_hareketleri(santiye_id, cari_id, tarih, tur, tutar) select s.id, c.id, '2026-11-20', 'odeme', 50 from public.santiyeler s, public.cariler c where s.ad='Deneme A';
\set ON_ERROR_STOP off
\echo '--- altı hata beklenir: kapalı ayda ekle, değiştir, sil, kapalı aya taşı, hakediş metrajı, hakediş silme'
insert into public.cari_hareketleri(santiye_id, cari_id, tarih, tur, tutar) select s.id, c.id, '2026-10-31', 'odeme', 5 from public.santiyeler s, public.cariler c where s.ad='Deneme A';
update public.cari_hareketleri set tutar=1 where tur='odeme' and tarih='2026-10-20' and santiye_id=(select id from public.santiyeler where ad='Deneme A');
delete from public.cari_hareketleri where tarih='2026-10-20' and santiye_id=(select id from public.santiyeler where ad='Deneme A');
update public.cari_hareketleri set tarih='2026-10-01' where tarih='2026-11-20';
update public.hakedisler set metraj=200;
delete from public.hakedisler;
\echo '--- altı hata beklenir: aynı ay iki kez, ay biçimi, sıfır bütçe, aynı kalem, aynı gün, bütçeli şantiye silme'
insert into public.ay_kapanislari(santiye_id, ay) select id, '2026-10' from public.santiyeler where ad='Deneme A';
insert into public.ay_kapanislari(santiye_id, ay) select id, '2026-13' from public.santiyeler where ad='Deneme A';
insert into public.butce_kalemleri(santiye_id, kalem, tutar) select id, 'x', 0 from public.santiyeler where ad='Deneme A';
insert into public.butce_kalemleri(santiye_id, kalem, tutar) select id, 'Sıvacı', 1 from public.santiyeler where ad='Deneme A';
insert into public.santiye_gunlugu(santiye_id, tarih, yapilan) select id, '2026-10-15', 'y' from public.santiyeler where ad='Deneme A';
delete from public.santiyeler where ad='Deneme A';
\echo '--- ay yeniden açılınca hakediş değişir, carisi de değişir (2000 beklenir)'
delete from public.ay_kapanislari; update public.hakedisler set metraj=200;
select tur, tutar from public.cari_hareketleri where kaynak like 'hakedis:%';
select tablo, islem, count(*) from public.islem_gunlugu where tablo in ('butce_kalemleri','ay_kapanislari','santiye_gunlugu') group by 1,2 order by 1,2;
\echo '--- yabancı kullanıcı: 0, 0, 0 görür, ekleyemez (hata beklenir)'
create temp table sid as select id from public.santiyeler limit 1;
set test.uid='22222222-2222-2222-2222-222222222222';
select (select count(*) from public.butce_kalemleri) butce, (select count(*) from public.ay_kapanislari) kapanis, (select count(*) from public.santiye_gunlugu) gunluk;
insert into public.butce_kalemleri(santiye_id, kalem, tutar) select id, 'x', 1 from sid;
reset role; set role anon;
\echo '--- girişsiz kullanıcı okuyamaz (hata beklenir)'
select count(*) from public.butce_kalemleri;
reset role;
