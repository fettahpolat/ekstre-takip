-- Yalnızca yerel test: 031 (yalnız Drive'da duran dosya)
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
\i supabase/migrations/031_yalniz_drive.sql
\i supabase/migrations/031_yalniz_drive.sql
do $$
declare u uuid := '11111111-1111-1111-1111-111111111111'; b uuid; y jsonb; hata boolean := false;
begin
  perform set_config('test.uid', u::text, true);
  insert into public.belgeler (user_id, yol, ad, tur, boyut, ozet, belge_turu) values (u, u || '/2026/12/00000000-uydurma.pdf', 'uydurma.pdf', 'application/pdf', 3, repeat('a', 64), 'dekont') returning id into b;
  begin update public.belgeler set depodan_silindi = now() where id = b; exception when check_violation then hata := true; end;
  if not hata then raise exception 'Drive kopyası olmadan depodan silindi sayılamaz'; end if;
  update public.belgeler set drive_id = 'uydurma-drive-kimligi', drive_tarihi = now() where id = b;
  update public.belgeler set depodan_silindi = now() where id = b;
  select jsonb_build_object('belgeler', jsonb_agg(to_jsonb(x))) into y from public.belgeler x where id = b;
  delete from public.belgeler where id = b;
  perform public.yedek_geri_yukle(y);
  if not exists (select 1 from public.belgeler where id = b and drive_id = 'uydurma-drive-kimligi' and depodan_silindi is not null) then raise exception 'yedekten Drive bilgisi gelmedi'; end if;
end $$;
\echo '031 TAMAM'
