-- 006: E-posta (Germba posta kutusu). 005'ten sonra, Supabase SQL Editor'de bir kez çalıştırın.
-- Yalnız yeni tablo ekler; mevcut veriye dokunmaz. İkinci kez çalıştırmak zararsızdır.
-- Postanın tamamı burada saklanmaz: başlık bilgisi, 300 karakterlik önizleme, güvenlik sonucu ve ek listesi tutulur.
-- İçerik okunurken sunucudan (IMAP) anlık getirilir. Muhasebe ekleri (PDF/resim/e-Fatura XML) belge arşivine girer.

create table if not exists public.postalar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  hesap text not null,                         -- posta adresi (info@germbainsaat.com)
  klasor text not null,                        -- INBOX veya INBOX.Karantina
  uidvalidity bigint,
  uid bigint,                                  -- sunucudaki sıra numarası (taşınınca değişir)
  ozet text not null,                          -- postanın SHA-256 özeti: aynı posta iki kez kaydedilmez
  mesaj_kimligi text,
  tarih timestamptz,
  gonderen_ad text,
  gonderen_adres text,
  alici text,
  konu text,
  onizleme text,
  boyut bigint,
  ekler jsonb not null default '[]'::jsonb,    -- [{ad, tur, boyut, risk, neden, belge_id}]
  seviye text not null default 'temiz' check (seviye in ('temiz','supheli','tehlikeli','engelli')),
  guvenlik jsonb not null default '{}'::jsonb, -- {puan, nedenler[], spf, dkim, dmarc, spam, karantina}
  okundu boolean not null default false,
  unique (user_id, hesap, ozet)
);
create index if not exists postalar_tarih on public.postalar (user_id, tarih desc);

alter table public.postalar enable row level security;
drop policy if exists yalniz_sahip on public.postalar;
create policy yalniz_sahip on public.postalar for all to authenticated
  using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi());
revoke all on public.postalar from anon;
grant select, insert, update, delete on public.postalar to authenticated;
grant all on public.postalar to service_role;
