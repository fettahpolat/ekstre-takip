-- 007: Yapay zekâ asistanı. 006'dan sonra, Supabase SQL Editor'de bir kez çalıştırın.
-- Yalnız yeni tablo ekler; mevcut veriye dokunmaz. İkinci kez çalıştırmak zararsızdır.
-- Asistan veriyi okur ve öneri yapar; öneriler kullanıcı onaylayınca panelden yazılır. Asistan kendi başına kayıt değiştirmez.

create table if not exists public.asistan_mesajlari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  oturum text not null,                        -- sohbet oturumu
  rol text not null check (rol in ('kullanici','asistan')),
  metin text not null,
  araclar jsonb not null default '[]'::jsonb   -- asistanın kullandığı araçların kısa özeti
);
create index if not exists asistan_mesajlari_sira on public.asistan_mesajlari (user_id, oturum, olusturma);

create table if not exists public.asistan_onerileri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  baslik text not null,
  aciklama text,
  islemler jsonb not null default '[]'::jsonb, -- [{tur:'ekle'|'guncelle', tablo, id?, alanlar}]
  durum text not null default 'bekliyor' check (durum in ('bekliyor','uygulandi','reddedildi')),
  sonuc text
);

create table if not exists public.gelistirme_istekleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  baslik text not null,
  aciklama text,
  oncelik text not null default 'orta' check (oncelik in ('yuksek','orta','dusuk')),
  kaynak text not null default 'asistan' check (kaynak in ('asistan','kullanici')),
  durum text not null default 'acik' check (durum in ('acik','yapiliyor','yapildi','iptal')),
  not_ text
);

do $$ declare t text; begin
  foreach t in array array['asistan_mesajlari','asistan_onerileri','gelistirme_istekleri'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists yalniz_sahip on public.%I', t);
    execute format('create policy yalniz_sahip on public.%I for all to authenticated using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
