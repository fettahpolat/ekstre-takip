-- 015 yerel deneme: sütunlar var, sınırlar çalışıyor, ikinci çalıştırma zararsız
\set ON_ERROR_STOP on
\i supabase/migrations/015_cari_kart.sql
\i supabase/migrations/015_cari_kart.sql
do $$ begin
  perform 1 from information_schema.columns where table_name = 'cariler' and column_name = 'brans';
  if not found then raise exception 'brans yok'; end if;
  perform 1 from information_schema.columns where table_name = 'cariler' and column_name = 'notlar';
  if not found then raise exception 'notlar yok'; end if;
end $$;
