-- 021: olay tetikleyicisi fonksiyonu site rollerinden çağrılamaz, ama yeni tabloda satır güvenliğini açmaya devam eder. Boş bir yerel veritabanında çalıştırın.
\set ON_ERROR_STOP on
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end $$;
\i supabase/migrations/021_yetki.sql
create or replace function public.rls_auto_enable() returns event_trigger language plpgsql security definer as $$
declare r record; begin for r in select * from pg_event_trigger_ddl_commands() where command_tag='CREATE TABLE' loop execute format('alter table %s enable row level security', r.object_identity); end loop; end $$;
drop event trigger if exists deneme_rls; create event trigger deneme_rls on ddl_command_end execute function public.rls_auto_enable();
\i supabase/migrations/021_yetki.sql
\i supabase/migrations/021_yetki.sql
grant create on schema public to authenticated;
set role authenticated; create table public.deneme_tablo(id int); reset role;
do $$ begin
  if has_function_privilege('anon','public.rls_auto_enable()','execute') or has_function_privilege('authenticated','public.rls_auto_enable()','execute') then raise exception 'KALDI: yetki duruyor'; end if;
  if not (select relrowsecurity from pg_class where oid='public.deneme_tablo'::regclass) then raise exception 'KALDI: satır güvenliği açılmadı'; end if;
  raise notice 'GEÇTİ';
end $$;
