-- 020: faturanın vergi ayrımı ve satırları, firmanın kalıcı şantiyesi ve gider kalemi. Mevcut kayıtları değiştirmez; ikinci kez çalıştırmak zararsızdır.
alter table public.faturalar add column if not exists tevkifat numeric(14,2);        -- alıcının kestiği KDV (WithholdingTaxTotal)
alter table public.faturalar add column if not exists diger_vergi numeric(14,2);     -- KDV dışındaki vergiler (iletişim, elektrik tüketim vb.); indirilecek KDV'ye girmez
alter table public.faturalar add column if not exists kdv_dagilim jsonb;             -- [{oran, matrah, kdv}]
alter table public.faturalar add column if not exists satirlar jsonb;                -- [{ad, miktar, birim, birim_fiyat, tutar}]
alter table public.cariler add column if not exists varsayilan_santiye_id uuid references public.santiyeler(id) on delete set null;
alter table public.cariler add column if not exists gider_kalemi text;               -- bütçede hangi kaleme girer (Beton, Demir...)
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cariler_gider_kalemi_boy') then
    alter table public.cariler add constraint cariler_gider_kalemi_boy check (gider_kalemi is null or length(trim(gider_kalemi)) between 1 and 60); end if;
  if not exists (select 1 from pg_constraint where conname = 'faturalar_satirlar_dizi') then
    alter table public.faturalar add constraint faturalar_satirlar_dizi check ((satirlar is null or jsonb_typeof(satirlar) = 'array') and (kdv_dagilim is null or jsonb_typeof(kdv_dagilim) = 'array')); end if;
end $$;
create index if not exists cariler_varsayilan_santiye_idx on public.cariler (varsayilan_santiye_id);
