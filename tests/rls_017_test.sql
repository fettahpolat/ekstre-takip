-- Yalnızca yerel test: 017 (posta kutusu: gönderilen, taslak, planlı, erteleme, etiket) geçişi ve satır güvenliği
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
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/017_posta_kutu.sql
\set ON_ERROR_STOP on
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
\echo '--- eski biçimli posta (yeni sütunlar varsayılanla dolar)'
insert into public.postalar(hesap,klasor,ozet,konu) values ('info@ornek.com','INBOX','e1','Eski posta');
select etiketler = '{}' and gonderildi = false and taslak is null as varsayilan_dogru from public.postalar where ozet='e1';
\echo '--- gönderilmiş posta, taslak, planlı, ertelenen, etiketli'
insert into public.postalar(hesap,klasor,ozet,konu,gonderildi,okundu,alici,cc,mesaj_kimligi,yanit_kimligi,referanslar) values ('info@ornek.com','INBOX.Sent','g1','Re: Teklif',true,true,'a@b.com','c@d.com','<g1@o>','<a1@b>','<a1@b>');
insert into public.postalar(hesap,klasor,ozet,taslak) values ('info@ornek.com','Taslaklar','taslak-1','{"kime":"a@b.com","konu":"Taslak","html":"<p>x</p>","ekler":[]}');
insert into public.postalar(hesap,klasor,ozet,taslak,planli) values ('info@ornek.com','Taslaklar','taslak-2','{"kime":"a@b.com","konu":"Planlı"}', now() + interval '1 day');
update public.postalar set ertele = now() + interval '3 hours', etiketler = array['Şantiye','Banka'] where ozet='e1';
select ozet, gonderildi, planli is not null as planli, ertele is not null as ertelendi, etiketler from public.postalar order by ozet;
\echo '--- çok büyük taslak reddedilir'
\set ON_ERROR_STOP off
insert into public.postalar(hesap,klasor,ozet,taslak) values ('info@ornek.com','Taslaklar','taslak-3', jsonb_build_object('html', repeat(md5(random()::text), 70000)));
\set ON_ERROR_STOP on
select count(*) as taslak3_yok from public.postalar where ozet='taslak-3';
\echo '--- yabancı kullanıcı göremez ve yazamaz'
set test.uid='22222222-2222-2222-2222-222222222222';
select count(*) as yabanci_gorur from public.postalar;
\set ON_ERROR_STOP off
insert into public.postalar(hesap,klasor,ozet,konu) values ('x','INBOX','y1','sızma');
\set ON_ERROR_STOP on
update public.postalar set etiketler = array['x'];
reset role;
select count(*) as toplam, count(*) filter (where 'x' = any(etiketler)) as yabanci_degistirdi from public.postalar;
