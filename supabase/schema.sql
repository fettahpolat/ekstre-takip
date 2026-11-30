-- Ekstre Takip - veritabanı. Supabase > SQL Editor'a yapıştırıp bir kez çalıştırın.
-- Tekrar çalıştırmak verileri silmez.

create table if not exists public.sahip (
  tek boolean primary key default true check (tek),      -- tabloda yalnızca 1 satır olabilir
  user_id uuid not null references auth.users(id) on delete cascade
);
alter table public.sahip enable row level security;
revoke all on public.sahip from anon, authenticated;

create or replace function public.sahip_mi() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.sahip where user_id = auth.uid()) $$;
revoke all on function public.sahip_mi() from public, anon;
grant execute on function public.sahip_mi() to authenticated;

create table if not exists public.hesaplar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  banka text not null,
  banka_turu text not null check (banka_turu in ('kamu','ozel','katilim')),
  tur text not null check (tur in ('kart','kmh')),
  segment text not null check (segment in ('bireysel','ticari')),
  ad text not null,
  son4 text check (son4 is null or son4 ~ '^[0-9]{4}$'),  -- tam kart numarası kaydedilemez
  limit_tutari numeric(14,2),
  kesim_gunu int check (kesim_gunu between 1 and 31),
  son_odeme_farki int check (son_odeme_farki between 1 and 40),
  baslangic_donem text,
  aktif boolean not null default true,
  ayarlar jsonb not null default '{}'::jsonb             -- kart/hesap şablonu
);

create table if not exists public.ekstreler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  hesap_id uuid not null references public.hesaplar(id) on delete cascade,
  donem text not null check (donem ~ '^[0-9]{4}-[0-9]{2}$'),
  kesim_tarihi date not null,
  son_odeme_tarihi date not null,
  donem_borcu numeric(14,2) not null,
  asgari_tutar numeric(14,2) not null default 0,
  nakit_tutar numeric(14,2) not null default 0,
  faizsiz_tutar numeric(14,2) not null default 0,
  gercek_faiz numeric(14,2),
  gercek_kkdf numeric(14,2),
  gercek_bsmv numeric(14,2),
  gercek_ucret numeric(14,2),
  ek jsonb not null default '{}'::jsonb,
  aciklama text,
  unique (hesap_id, donem)
);

create table if not exists public.odemeler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  hesap_id uuid not null references public.hesaplar(id) on delete cascade,
  tarih date not null,
  tutar numeric(14,2) not null check (tutar > 0),
  kaynak text,
  aciklama text
);

-- Ekstredeki satırlar: kime / nereye ödeme yapıldı
create table if not exists public.islemler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  hesap_id uuid not null references public.hesaplar(id) on delete cascade,
  tarih date not null,
  alici text not null,
  tutar numeric(14,2) not null,
  kategori text,
  aciklama text
);

create table if not exists public.kmh_hareketleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  hesap_id uuid not null references public.hesaplar(id) on delete cascade,
  tarih date not null,
  valor date,
  tip text not null check (tip in ('kullanim','yatan','faiz')),
  tutar numeric(14,2) not null check (tutar >= 0),   -- tip='faiz' ise vergisiz faiz
  kkdf numeric(14,2),
  bsmv numeric(14,2),
  alici text,
  aciklama text
);

create table if not exists public.oranlar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  baslangic date not null,
  sinir1 numeric not null, sinir2 numeric not null,
  a1 numeric not null, g1 numeric not null, a2 numeric not null, g2 numeric not null,
  a3 numeric not null, g3 numeric not null, na numeric not null, ng numeric not null
);

create table if not exists public.ayarlar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  anahtar text not null,
  deger jsonb not null,
  unique (user_id, anahtar)
);

create table if not exists public.bildirim_kaydi (
  anahtar text primary key,
  gonderildi timestamptz not null default now()
);
alter table public.bildirim_kaydi enable row level security;
revoke all on public.bildirim_kaydi from anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['hesaplar','ekstreler','odemeler','islemler','kmh_hareketleri','oranlar','ayarlar'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists yalniz_sahip on public.%I', t);
    execute format($p$create policy yalniz_sahip on public.%I for all to authenticated
      using (user_id = auth.uid() and public.sahip_mi())
      with check (user_id = auth.uid() and public.sahip_mi())$p$, t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant all on public.bildirim_kaydi, public.sahip to service_role;
