-- 024: Faturanın içinde yazan irsaliye numaraları. Malzeme tesellümü aynı numarayla kendiliğinden faturasına bağlanır; borç iki kez yazılmaz.
-- Mevcut kayıtları değiştirmez; ikinci kez çalıştırmak zararsızdır.
alter table public.faturalar add column if not exists irsaliyeler text[];
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'faturalar_irsaliye_sinir') then
    alter table public.faturalar add constraint faturalar_irsaliye_sinir check (irsaliyeler is null or cardinality(irsaliyeler) <= 200); end if;
end $$;
