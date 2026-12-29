-- 031: Belge dosyası Google Drive'da saklanabilir. Dosyanın Drive'daki yeri ve sitenin deposundan ne zaman kaldırıldığı belge satırında durur.
-- Yalnız üç boş sütun ekler; dosya veya kayıt silmez, ikinci kez çalıştırılabilir.
alter table public.belgeler add column if not exists drive_id text;
alter table public.belgeler add column if not exists drive_tarihi timestamptz;      -- Drive'daki kopyanın içeriği doğrulandı
alter table public.belgeler add column if not exists depodan_silindi timestamptz;   -- doluysa dosya yalnız Drive'dadır
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'belgeler_drive_yeri' and conrelid = 'public.belgeler'::regclass) then
    alter table public.belgeler add constraint belgeler_drive_yeri check (depodan_silindi is null or (drive_id is not null and drive_tarihi is not null));
  end if;
end $$;
