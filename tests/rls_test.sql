-- Yalnızca yerel test: Supabase'in auth yapısının taklidi
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated;
\i supabase/schema.sql
\i supabase/schema.sql
insert into auth.users values ('11111111-1111-1111-1111-111111111111','SIZIN_EPOSTANIZ@ornek.com'),('22222222-2222-2222-2222-222222222222','yabanci@x.com');
\i supabase/sahip.sql
\echo '--- sahip ekler ve okur (1 beklenir)'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.hesaplar(banka,banka_turu,tur,segment,ad) values ('VakıfBank','kamu','kmh','bireysel','Ek');
select count(*) from public.hesaplar;
\echo '--- tam kart numarasi reddedilmeli'
insert into public.hesaplar(banka,banka_turu,tur,segment,ad,son4) values ('x','kamu','kart','bireysel','k','4111111111111111');
\echo '--- yabanci kullanici 0 gormeli ve ekleyememeli'
set test.uid='22222222-2222-2222-2222-222222222222';
select count(*) from public.hesaplar;
insert into public.hesaplar(banka,banka_turu,tur,segment,ad) values ('x','kamu','kmh','bireysel','y');
insert into public.hesaplar(user_id,banka,banka_turu,tur,segment,ad) values ('11111111-1111-1111-1111-111111111111','x','kamu','kmh','bireysel','y');
delete from public.hesaplar;
\echo '--- yabanci kendini sahip yapamamali'
update public.sahip set user_id=auth.uid();
\echo '--- anonim erisemez'
set role anon; set test.uid=''; select count(*) from public.hesaplar; select public.sahip_mi();
reset role; \echo '--- kayit hala 1'
select count(*) from public.hesaplar;
