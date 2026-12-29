-- Yalnızca yerel test: 030 (Drive eşitlemesi, değişiklik izi)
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
\i supabase/migrations/030_drive_yedek.sql

do $$
declare u uuid := '11111111-1111-1111-1111-111111111111'; a jsonb; b jsonb; tl text[] := array['cariler','ayarlar','boyle_tablo_yok'];
begin
  perform set_config('test.uid', u::text, true);
  a := public.yedek_izleri(u, tl);
  if a ? 'boyle_tablo_yok' then raise exception 'olmayan tablo dönmemeli'; end if;
  insert into public.cariler (user_id, ad, tur) values (u, 'Uydurma Taşeron', 'taseron');
  b := public.yedek_izleri(u, tl);
  if (b -> 'cariler' ->> 'adet')::int <> 1 or a -> 'cariler' = b -> 'cariler' then raise exception 'ekleme görülmedi: %', b; end if;
  a := b; update public.cariler set ad = 'Uydurma Taşeron 2' where user_id = u; b := public.yedek_izleri(u, tl);
  if a -> 'cariler' = b -> 'cariler' then raise exception 'değişiklik görülmedi'; end if;
  if b <> public.yedek_izleri(u, tl) then raise exception 'iz kararlı değil'; end if;
  a := b; insert into public.ayarlar (user_id, anahtar, deger) values (u, 'posta_durum', '1'), (u, 'drive_yedek_durum', '1'); b := public.yedek_izleri(u, tl);
  if a <> b then raise exception 'kendiliğinden yenilenen ayar değişiklik sayıldı'; end if;
  insert into public.ayarlar (user_id, anahtar, deger) values (u, 'tatiller', '[]'); 
  if b = public.yedek_izleri(u, tl) then raise exception 'ayar değişikliği görülmedi'; end if;
  delete from public.cariler where user_id = u;
  if public.yedek_izleri(u, tl) -> 'cariler' ->> 'adet' <> '0' then raise exception 'silme görülmedi'; end if;
  if has_function_privilege('authenticated', 'public.yedek_izleri(uuid,text[])', 'execute') or has_function_privilege('anon', 'public.yedek_izleri(uuid,text[])', 'execute')
    or not has_function_privilege('service_role', 'public.yedek_izleri(uuid,text[])', 'execute') then raise exception 'yetki yanlış'; end if;
end $$;
set role service_role;
select jsonb_object_length_ok from (select public.yedek_izleri('11111111-1111-1111-1111-111111111111', array['cariler']) ? 'cariler' as jsonb_object_length_ok) x;
reset role;
\echo '030 TAMAM'
