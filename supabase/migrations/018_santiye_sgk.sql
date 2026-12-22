-- 018: Şantiye çalışma alanı: SGK dosyası (ruhsat başına bir dosya) ve şantiye belgeleri.
-- 017'den sonra, Supabase SQL Editor'de bir kez çalıştırın. Yalnız yeni tablo ekler; mevcut verilere dokunmaz. İkinci kez çalıştırmak zararsızdır.
-- SGK sicil numarası, TC kimlik ve IBAN bilerek sütun olarak yoktur; serbest metinlere uzun numara yazılması da engellenir.

create table if not exists public.sgk_dosyalari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  ad text not null check (length(trim(ad)) between 1 and 120 and ad !~ '[0-9]{10,}'),        -- örn. "A blok ruhsatı"
  ruhsat_tarihi date,
  ise_baslama date,
  bitis date,
  alan_m2 numeric(12,2) check (alan_m2 is null or alan_m2 > 0),
  yapi_sinifi text check (yapi_sinifi is null or length(yapi_sinifi) <= 20),
  birim_maliyet numeric(14,2) check (birim_maliyet is null or birim_maliyet > 0),             -- TL/m², Resmî Gazete tebliği; elle girilir
  iscilik_orani numeric(6,3) check (iscilik_orani is null or (iscilik_orani > 0 and iscilik_orani <= 100)),   -- %25 indirimden önceki oran
  bildirilen_kazanc numeric(16,2) check (bildirilen_kazanc is null or bildirilen_kazanc >= 0), -- SGK'ya bildirilen toplam prime esas kazanç
  durum text not null default 'acik' check (durum in ('acik','bitti','iliskisiz')),
  iliskisizlik_tarihi date,
  aciklama text check (aciklama is null or (length(aciklama) <= 2000 and aciklama !~ '[0-9]{10,}')),
  check (bitis is null or ise_baslama is null or bitis >= ise_baslama),
  unique (id, santiye_id)
);

create table if not exists public.santiye_belgeleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  sgk_dosya_id uuid,
  kategori text not null check (kategori in ('isyeri_bildirgesi','yapi_ruhsati','insaat_sozlesmesi','sirket_evraki','vekaletname','alt_isveren','giris_cikis','tahakkuk','hizmet_listesi','odeme_dekontu','iliskisizlik','diger')),
  cari_id uuid references public.cariler(id) on delete set null,        -- taşeron sözleşmesiyse taşeron
  belge_id uuid references public.belgeler(id) on delete set null,      -- boşsa: belge kâğıt olarak dosyada
  donem text check (donem is null or donem ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  tarih date,
  gecerlilik date,
  aciklama text check (aciklama is null or (length(aciklama) <= 500 and aciklama !~ '[0-9]{10,}')),
  -- belge, başka şantiyenin SGK dosyasına bağlanamaz
  foreign key (sgk_dosya_id, santiye_id) references public.sgk_dosyalari(id, santiye_id) on delete restrict
);
create index if not exists sgk_dosyalari_santiye_idx on public.sgk_dosyalari (santiye_id);
create index if not exists santiye_belgeleri_santiye_idx on public.santiye_belgeleri (santiye_id);
create index if not exists santiye_belgeleri_dosya_idx on public.santiye_belgeleri (sgk_dosya_id, santiye_id);
create index if not exists santiye_belgeleri_belge_idx on public.santiye_belgeleri (belge_id);
create index if not exists santiye_belgeleri_cari_idx on public.santiye_belgeleri (cari_id);

do $$ declare t text; begin
  foreach t in array array['sgk_dosyalari','santiye_belgeleri'] loop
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
