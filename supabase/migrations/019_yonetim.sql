-- 019: Bütçe, ay kapanışı, şantiye günlüğü ve hakediş teminatı.
-- 018'den sonra, Supabase SQL Editor'de bir kez çalıştırın. Mevcut kayıtları değiştirmez. İkinci kez çalıştırmak zararsızdır.
-- Kapatılan ayda cari hareketinin şantiyesi, carisi, tarihi, türü ve tutarı değiştirilemez; ay yeniden açılınca değiştirilebilir.

alter table public.hakedisler add column if not exists teminat_orani numeric(5,2) check (teminat_orani is null or (teminat_orani >= 0 and teminat_orani < 100));   -- tutulan teminat yüzdesi
alter table public.hakedisler add column if not exists teminat_iade date;                                                                                      -- teminatın serbest bırakıldığı gün

create table if not exists public.butce_kalemleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  tur text not null default 'gider' check (tur in ('gider','gelir')),
  kalem text not null check (length(trim(kalem)) between 1 and 80),
  tutar numeric(16,2) not null check (tutar > 0),
  aciklama text check (aciklama is null or length(aciklama) <= 500),
  unique (user_id, santiye_id, tur, kalem)
);

create table if not exists public.ay_kapanislari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),                      -- kapatma zamanı
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  ay text not null check (ay ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  ozet jsonb not null default '{}'::jsonb,                           -- kapatıldığı andaki toplamlar
  notlar text check (notlar is null or length(notlar) <= 500),
  unique (user_id, santiye_id, ay)
);

create table if not exists public.santiye_gunlugu (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  tarih date not null,
  hava text check (hava is null or length(hava) <= 40),
  kisi integer check (kisi is null or kisi between 0 and 2000),
  yapilan text not null check (length(trim(yapilan)) between 1 and 2000),
  sorun text check (sorun is null or length(sorun) <= 1000),
  unique (user_id, santiye_id, tarih)
);
create index if not exists butce_kalemleri_santiye_idx on public.butce_kalemleri (santiye_id);
create index if not exists ay_kapanislari_santiye_idx on public.ay_kapanislari (santiye_id);
create index if not exists santiye_gunlugu_santiye_idx on public.santiye_gunlugu (santiye_id);

do $$ declare t text; begin
  foreach t in array array['butce_kalemleri','ay_kapanislari','santiye_gunlugu'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists yalniz_sahip on public.%I', t);
    execute format('create policy yalniz_sahip on public.%I for all to authenticated using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop trigger if exists gunluk on public.%I', t);
    execute format('create trigger gunluk after insert or update or delete on public.%I for each row execute function public.gunluge_yaz()', t);
  end loop;
end $$;

create or replace function public.kapali_ay_koru() returns trigger language plpgsql security invoker set search_path = public as $$
declare kapali text;
begin
  if tg_op = 'UPDATE' and (new.santiye_id, new.cari_id, new.tarih, new.tur, new.tutar) is not distinct from (old.santiye_id, old.cari_id, old.tarih, old.tur, old.tutar) then
    return new;
  end if;
  -- Kaynak kaydı (hakediş, çek...) kendi satırını "varsa güncelle" ile yazar; satır zaten varsa kararı güncelleme adımı verir
  if tg_op = 'INSERT' and new.kaynak is not null and exists (select 1 from public.cari_hareketleri h where h.user_id = new.user_id and h.kaynak = new.kaynak) then
    return new;
  end if;
  select k.ay into kapali from public.ay_kapanislari k
   where (tg_op <> 'INSERT' and k.user_id = old.user_id and k.santiye_id = old.santiye_id and k.ay = to_char(old.tarih, 'YYYY-MM'))
      or (tg_op <> 'DELETE' and k.user_id = new.user_id and k.santiye_id = new.santiye_id and k.ay = to_char(new.tarih, 'YYYY-MM'))
   limit 1;
  if kapali is not null then
    raise exception '% ayı bu şantiyede kapatılmış. Değiştirmek için önce Ay kapanışı sekmesinden ayı yeniden açın.', kapali using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists kapali_ay_koru on public.cari_hareketleri;
create trigger kapali_ay_koru before insert or update or delete on public.cari_hareketleri for each row execute function public.kapali_ay_koru();
