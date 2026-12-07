-- 004: Şantiye carileri. 003'ten sonra, Supabase SQL Editor'de bir kez çalıştırın.
-- Yalnız yeni tablo ekler; mevcut veriye dokunmaz. İkinci kez çalıştırmak zararsızdır.
-- Kümülatif hesap ayrıca saklanmaz: cari_hareketleri satırlarından hesaplanır (toplam iş − ödemeler = kalan).

create table if not exists public.santiyeler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  ad text not null check (length(trim(ad)) between 1 and 120),
  aktif boolean not null default true,
  unique (user_id, ad)
);

create table if not exists public.cariler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  ad text not null check (length(trim(ad)) between 1 and 120),   -- kişi veya firma adı
  unique (user_id, ad)
);

create table if not exists public.cari_hareketleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,   -- hareketi olan şantiye silinemez
  cari_id uuid not null references public.cariler(id) on delete restrict,
  tarih date not null,
  tur text not null check (tur in ('borc','odeme')),   -- borc: yapılan iş / alınan mal; odeme: cariye yapılan ödeme
  tutar numeric(14,2) not null check (tutar > 0),
  aciklama text,
  ek jsonb not null default '{}'::jsonb                -- kullanıcının sonradan eklediği sütunlar (veritabanı değişmeden)
);
create index if not exists cari_hareketleri_sira on public.cari_hareketleri (user_id, santiye_id, cari_id, tarih);

do $$ declare t text; begin
  foreach t in array array['santiyeler','cariler','cari_hareketleri'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists yalniz_sahip on public.%I', t);
    execute format('create policy yalniz_sahip on public.%I for all to authenticated using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
