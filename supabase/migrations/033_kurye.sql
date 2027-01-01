-- 033: Dosya kuryesi. 032'den sonra, bir kez çalıştırın. Veri silmez; ikinci kez çalıştırmak zararsızdır.
-- Dosyanın kendisi Drive'dadır; burada yalnız "bu içerik Drive'da hangi dosya" bilgisi durur.
create table if not exists public.drive_dosyalari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  ozet text not null check (ozet ~ '^[0-9a-f]{64}$'),            -- asıl dosyanın SHA-256 özeti
  cesit text not null default 'asil' check (cesit in ('asil', 'kucuk')),   -- kucuk: o dosyanın küçük resmi
  drive_id text not null check (drive_id ~ '^[A-Za-z0-9_-]{10,100}$'),
  boyut bigint not null check (boyut > 0),
  unique (user_id, ozet, cesit)
);
alter table public.drive_dosyalari enable row level security;
drop policy if exists yalniz_sahip on public.drive_dosyalari;
create policy yalniz_sahip on public.drive_dosyalari for all to authenticated
  using (user_id = auth.uid() and public.sahip_mi())
  with check (user_id = auth.uid() and public.sahip_mi());
revoke all on public.drive_dosyalari from anon;
grant select, insert, update, delete on public.drive_dosyalari to authenticated;
grant all on public.drive_dosyalari to service_role;

-- Kuryeyle kaydedilen belge: dosya hiç Supabase'e girmez, saatlik betik onu kendi klasöründe aramaz
alter table public.belgeler add column if not exists kurye boolean;
