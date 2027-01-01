-- Yalnızca yerel test: 035 (belge ve resim içinde arama)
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
\echo '--- sahip: uydurma sohbet; yazı yazılır, sadeleşir (beklenen: 2 | deneme insaat isik)'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.dosya_metinleri(ozet,metin) values (repeat('a',64),'DENEME İNŞAAT IŞIK'),(repeat('b',64),'Fiş toplam 750,00');
insert into public.dosya_metinleri(ozet,metin) values (repeat('a',64),'Alıcı: DENEME İNŞAAT IŞIK Tutar: 12.500,00 TL') on conflict (user_id,ozet) do update set metin=excluded.metin;
select count(*) as adet, max(substr(ara,8,19)) filter (where ozet=repeat('a',64)) as ara from public.dosya_metinleri;
insert into public.sohbetler(id,ad,kimlik,tur,kaynak) values ('cccccccc-0000-0000-0000-000000000001','Uydurma','wa:uydurma','kisi','whatsapp');
insert into public.sohbet_mesajlari(sohbet_id,sohbet,tarih,saat,gonderen,metin,ozet,sirket_id,sira,yon,tur,ek,ara) select 'cccccccc-0000-0000-0000-000000000001','Uydurma','2026-01-01','10:00','x',t.m,t.o,s.sirket_id,t.n,'gelen',t.tur,t.ek::jsonb,t.a from public.sohbetler s, (values ('merhaba insaat','o1',1,'metin',null,'merhaba insaat'),('','o2',2,'belge','{"tur":"application/pdf","ozet":"'||repeat('a',64)||'"}','dekont.pdf'),('','o3',3,'resim','{"tur":"image/jpeg","ozet":"'||repeat('b',64)||'"}','')) t(m,o,n,tur,ek,a);
\echo '--- her yerde insaat (beklenen: 2, parça dekonttan)'
select count(*) as adet, max(parca) as parca from public.sohbet_icerik_ara('cccccccc-0000-0000-0000-000000000001',array['insaat'],true,true,true);
\echo '--- yalnız mesaj (1), yalnız belge (1), yalnız resim (0), resimde 750 (1)'
select (select count(*) from public.sohbet_icerik_ara('cccccccc-0000-0000-0000-000000000001',array['insaat'],true,false,false)) as mesaj, (select count(*) from public.sohbet_icerik_ara('cccccccc-0000-0000-0000-000000000001',array['insaat'],false,true,false)) as belge, (select count(*) from public.sohbet_icerik_ara('cccccccc-0000-0000-0000-000000000001',array['insaat'],false,false,true)) as resim, (select count(*) from public.sohbet_icerik_ara('cccccccc-0000-0000-0000-000000000001',array['750'],false,false,true)) as fis;
\echo '--- iki kelime ve tutarın yazılışları (1), biri yoksa (0), boş arama (0)'
select (select count(*) from public.sohbet_icerik_ara('cccccccc-0000-0000-0000-000000000001',array['isik','12500|12.500'],true,true,true)) as ikisi, (select count(*) from public.sohbet_icerik_ara('cccccccc-0000-0000-0000-000000000001',array['isik','yokboyle'],true,true,true)) as biri, (select count(*) from public.sohbet_icerik_ara('cccccccc-0000-0000-0000-000000000001','{}',true,true,true)) as bos;
\echo '--- HATA beklenir: bozuk özet'
insert into public.dosya_metinleri(ozet,metin) values ('kisa','x');
\echo '--- yabancı: okuyamaz, arayamaz (beklenen: 0 | 0)'
set test.uid='22222222-2222-2222-2222-222222222222';
select (select count(*) from public.dosya_metinleri) as yazi, (select count(*) from public.sohbet_icerik_ara('cccccccc-0000-0000-0000-000000000001',array['insaat'],true,true,true)) as arama;
\echo '--- HATA beklenir: yabancı ekleyemez'
insert into public.dosya_metinleri(ozet,metin) values (repeat('c',64),'x');
reset role;
\echo '--- HATA beklenir: anon arayamaz'
set role anon; select * from public.sohbet_icerik_ara('cccccccc-0000-0000-0000-000000000001',array['insaat'],true,true,true);
reset role;
