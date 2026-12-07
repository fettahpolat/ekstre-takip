-- 003: WhatsApp sohbet geçmişi (sohbetin tamamı). 002'den sonra, Supabase SQL Editor'de bir kez çalıştırın.
-- Veri kaybettirmez; ikinci kez çalıştırmak zararsızdır.
create table if not exists public.sohbet_mesajlari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  sohbet text not null check (length(sohbet) between 1 and 120),   -- sohbetin adı, örn. "Alim Bey"
  tarih date not null,
  saat text check (saat is null or saat ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  gonderen text not null,
  metin text not null,
  ek_adi text,                                     -- mesajdaki ek dosyanın adı
  belge_id uuid references public.belgeler(id) on delete set null,   -- dosya arşive alındıysa
  tutar numeric(14,2),                             -- mesajda tek tutar varsa
  ara text not null default '',                    -- aksansız küçük harfli metin (arama için)
  ozet text not null,                              -- aynı mesajı ikinci kez almamak için
  unique (user_id, sohbet, ozet)
);
create index if not exists sohbet_mesajlari_sira on public.sohbet_mesajlari (user_id, sohbet, tarih, saat);

alter table public.sohbet_mesajlari enable row level security;
drop policy if exists yalniz_sahip on public.sohbet_mesajlari;
create policy yalniz_sahip on public.sohbet_mesajlari for all to authenticated
  using (user_id = auth.uid() and public.sahip_mi())
  with check (user_id = auth.uid() and public.sahip_mi());
revoke all on public.sohbet_mesajlari from anon;
grant select, insert, update, delete on public.sohbet_mesajlari to authenticated;
grant all on public.sohbet_mesajlari to service_role;
