-- 026: Taşeronun faturası çoğu zaman caride zaten yazılı işin (hakediş, yevmiye) belgesidir; ikinci kez borç yazılmaz.
-- is_karsiligi: faturanın caride zaten yazılı işe denk gelen bölümü. İşlenmiş faturada: cariye yazılan tutar + is_karsiligi = odenecek.
-- null = karar verilmedi (eski kayıt), 0 = yeni iş olduğu söylendi. İkinci kez çalıştırılabilir; mevcut veriyi değiştirmez.
alter table public.faturalar add column if not exists is_karsiligi numeric(14,2);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'faturalar_is_karsiligi') then
    alter table public.faturalar add constraint faturalar_is_karsiligi check (is_karsiligi is null or (is_karsiligi >= 0 and is_karsiligi <= coalesce(odenecek, is_karsiligi)));
  end if;
end $$;
