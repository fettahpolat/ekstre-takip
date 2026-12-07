-- Ekstre Takip, 002: çekirdek (para hareketleri, gelen kutusu, belge arşivi, ortak limit, Germba/kişisel ayrımı)
-- Supabase > SQL Editor'a yapıştırıp bir kez çalıştırın. Tekrar çalıştırmak verileri silmez.
-- ÖNCE schema.sql çalışmış olmalı. Bu dosya çalıştırılmadan yeni ekran yayınlanmaz.

-- 1) Ortak limit grupları ve tarihli limit geçmişi
create table if not exists public.limit_gruplari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  banka text not null,
  ad text not null
);
create table if not exists public.limit_gecmisi (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  grup_id uuid not null references public.limit_gruplari(id) on delete cascade,
  baslangic date not null,
  limit_tutari numeric(14,2) not null check (limit_tutari > 0),
  unique (grup_id, baslangic)
);
alter table public.hesaplar add column if not exists grup_id uuid references public.limit_gruplari(id) on delete set null;

-- 2) Ekstre harcaması: kişisel mi Germba mı (boş = ayrılmadı)
alter table public.islemler add column if not exists sahip text check (sahip is null or sahip in ('kisisel','germba'));

-- 3) Belge arşivi (dosyanın kendisi Storage'da, 'belgeler' kovasında; burada yalnız kayıt)
create table if not exists public.belgeler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  yol text not null unique,                       -- Storage yolu: <kullanıcı>/<yıl>/<ay>/<özet>-<ad>
  ad text not null,                               -- özgün dosya adı
  tur text,                                       -- dosya türü (mime)
  boyut bigint check (boyut is null or boyut >= 0),
  ozet text not null,                             -- SHA-256: aynı dosya ikinci kez saklanmaz
  belge_turu text not null default 'dekont' check (belge_turu in ('dekont','ekstre','diger')),
  donem text check (donem is null or donem ~ '^[0-9]{4}-[0-9]{2}$'),
  hesap_id uuid references public.hesaplar(id) on delete set null,   -- kart silinse de belge kalır
  olusturma timestamptz not null default now(),
  unique (user_id, ozet)
);

-- 4) Para hareketleri: kim, nasıl, kime, ne için (kart silinirken hareketi olan kart silinemez)
create table if not exists public.para_hareketleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  kayit_no text,
  tarih date not null,
  saat text check (saat is null or saat ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  tutar numeric(14,2) not null check (tutar > 0),
  kim text not null check (kim in ('siz','sahip','germba','diger')),
  nasil text not null check (nasil in ('havale','eft','fast','nakit','kart_sahip','kart_sirket','diger')),
  kime text not null check (kime in ('satici','kart','siz','diger')),
  ne_icin text not null check (ne_icin in ('germba_alim','kart_borcu','harcama_karsiligi','kisisel','maas','kisisel_borc','diger')),
  hesap_id uuid references public.hesaplar(id) on delete restrict,
  taraf text,                                     -- satıcı / gönderen / alıcı adı
  santiye text,
  aciklama text,
  referans_no text,
  belge_id uuid references public.belgeler(id) on delete set null,
  yontem text,                                    -- elle, bilgisayar, android, excel, sohbet, telegram
  dogrulandi boolean not null default false,      -- banka hareketinde veya ekstrede görülünce işaretlenir
  olusturma timestamptz not null default now(),
  check (kime <> 'kart' or hesap_id is not null),
  check (not (kim = 'siz' and kime = 'siz'))
);
create unique index if not exists para_hareketleri_kayit_no on public.para_hareketleri (user_id, kayit_no) where kayit_no is not null;
create index if not exists para_hareketleri_tarih on public.para_hareketleri (tarih);

-- 5) Gelen kutusu: gelen her satır ve dosya tam bir durumda görünür
create table if not exists public.gelen_kutusu (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  yontem text not null,
  tur text not null check (tur in ('dosya','metin','satir')),
  durum text not null default 'onay_bekliyor' check (durum in ('onay_bekliyor','islendi','islenemedi','mukerrer','ilgisiz')),
  neden text,
  dosya_adi text,
  belge_id uuid references public.belgeler(id) on delete set null,
  ozet text,                                      -- metin veya dosya özeti (tekrar gelenleri tanımak için)
  metin text,                                     -- "ilgisiz" yapılınca silinir
  gonderen text,
  mesaj_zamani text,
  tutar_ipucu numeric(14,2),
  tarih_ipucu date,
  taslak jsonb,                                   -- önceden doldurulmuş para hareketi alanları (Excel satırı gibi)
  hareket_id uuid references public.para_hareketleri(id) on delete set null
);
create index if not exists gelen_kutusu_ozet on public.gelen_kutusu (ozet);

-- 6) Satır düzeyi güvenlik: yalnız sahip
do $$
declare t text;
begin
  foreach t in array array['limit_gruplari','limit_gecmisi','belgeler','para_hareketleri','gelen_kutusu'] loop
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

-- 7) Dosya kovası: özel, en çok 15 MB, yalnız sahibin kendi klasörü
do $$
begin
  if to_regclass('storage.objects') is not null then
    insert into storage.buckets (id, name, public, file_size_limit)
      values ('belgeler', 'belgeler', false, 15728640) on conflict (id) do nothing;
    drop policy if exists belgeler_yalniz_sahip on storage.objects;
    create policy belgeler_yalniz_sahip on storage.objects for all to authenticated
      using (bucket_id = 'belgeler' and public.sahip_mi() and (storage.foldername(name))[1] = auth.uid()::text)
      with check (bucket_id = 'belgeler' and public.sahip_mi() and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;
