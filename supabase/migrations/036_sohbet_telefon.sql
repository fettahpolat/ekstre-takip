-- 036: Sohbetteki kişinin telefon numarası. 035'ten sonra, bir kez çalıştırın. Veri silmez; ikinci kez çalıştırmak zararsızdır.
-- Erişim 032'deki yalniz_sahip kuralıyla sınırlıdır: numarayı yalnız site sahibi okur ve yazar.
alter table public.sohbetler add column if not exists telefon text;   -- uluslararası yazılış: + ve 8-15 rakam; grupta boş
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'sohbetler_telefon' and conrelid = 'public.sohbetler'::regclass) then
    alter table public.sohbetler add constraint sohbetler_telefon check (telefon is null or telefon ~ '^\+[1-9][0-9]{7,14}$');
  end if;
end $$;
