-- 009: Puantaj ve yemek takibi. 008'den sonra, Supabase SQL Editor'de bir kez çalıştırın.
-- Yalnız yeni tablo ekler; mevcut veriye dokunmaz. İkinci kez çalıştırmak zararsızdır.
--
-- Kâğıt formların karşılığı:
--  GI-PNT-01 Puantaj formu  → isciler + puantaj (işçi başına günlük satır: giriş/çıkış, saat, fazla mesai, yevmiye, yapılan iş)
--  GRM-YMK-01 Yemek formu   → yemek_kayitlari (şantiye başına günlük öğün sayısı)
-- Aylık toplamlar ayrıca saklanmaz: satırlardan hesaplanır (gün = yevmiye toplamı, tutar = yevmiye × günlük ücret + mesai × saat ücreti).

create table if not exists public.isciler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  ad text not null check (length(trim(ad)) between 1 and 120),   -- ad soyad
  kategori text check (kategori is null or length(kategori) <= 60), -- usta, kalfa, düz işçi... (serbest yazı)
  gunluk_ucret numeric(14,2) check (gunluk_ucret is null or gunluk_ucret >= 0),   -- bir yevmiyenin ücreti
  mesai_ucret numeric(14,2) check (mesai_ucret is null or mesai_ucret >= 0),      -- fazla mesainin saat ücreti
  santiye_id uuid references public.santiyeler(id) on delete set null,            -- genelde çalıştığı şantiye (öneri için)
  aktif boolean not null default true,
  aciklama text,
  unique (user_id, ad)
);

create table if not exists public.puantaj (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,   -- puantajı olan şantiye silinemez
  isci_id uuid not null references public.isciler(id) on delete restrict,         -- puantajı olan işçi silinemez (pasif yapılır)
  tarih date not null,
  giris time,
  cikis time,
  saat numeric(5,2) check (saat is null or (saat >= 0 and saat <= 24)),            -- çalışılan saat
  fazla_mesai numeric(5,2) not null default 0 check (fazla_mesai >= 0 and fazla_mesai <= 24),
  yevmiye numeric(4,2) not null default 1 check (yevmiye >= 0 and yevmiye <= 3),  -- 1 = tam gün, 0,5 = yarım gün
  gunluk_ucret numeric(14,2) check (gunluk_ucret is null or gunluk_ucret >= 0),   -- o günkü ücret (işçinin ücreti değişse de eski ay bozulmaz)
  mesai_ucret numeric(14,2) check (mesai_ucret is null or mesai_ucret >= 0),
  yapilan_is text,
  aciklama text,
  unique (isci_id, santiye_id, tarih)
);
create index if not exists puantaj_sira on public.puantaj (user_id, santiye_id, tarih);

create table if not exists public.yemek_kayitlari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  tarih date not null,
  ogun text not null default 'ogle' check (ogun in ('kahvalti','ogle','aksam')),
  adet integer not null check (adet between 0 and 10000),
  birim_fiyat numeric(14,2) check (birim_fiyat is null or birim_fiyat >= 0),
  cari_id uuid references public.cariler(id) on delete set null,                   -- yemekçi (isteğe bağlı)
  giren text check (giren is null or length(giren) <= 120),                        -- sayıyı veren kişi (örn. formu dolduran)
  aciklama text,
  unique (santiye_id, tarih, ogun)
);
create index if not exists yemek_sira on public.yemek_kayitlari (user_id, santiye_id, tarih);

do $$ declare t text; begin
  foreach t in array array['isciler','puantaj','yemek_kayitlari'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists yalniz_sahip on public.%I', t);
    execute format('create policy yalniz_sahip on public.%I for all to authenticated using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
