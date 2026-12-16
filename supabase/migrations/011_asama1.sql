-- 011: Şantiye muhasebesi 1. aşama. 010'dan sonra, Supabase SQL Editor'de bir kez çalıştırın. İkinci kez çalıştırmak zararsızdır.
-- Mevcut veriye dokunmaz; yalnız sütun ve tablo ekler.
--
--  Ortak gider   → cari_hareketleri'ne kategori, blok, ödeyen, fatura türü (resmi / gayri resmi / slip), ödeme türü sütunları.
--                  Germba yerine bir ortak veya çalışan ödediyse "odeyen" o kişidir; Germba'nın o kişiye borcu (virman) bu sütundan hesaplanır.
--  Hakediş       → hakedisler (taşeron, blok, kalem, metraj m2/mtül..., birim fiyat). Her satır cariye otomatik "borç" olarak yansır.
--  Yevmiye       → isciler.cari_id: işçi bir taşeron ekibindeyse puantajı o taşeronun alacağına sayılır (aylık, panelden cariye işlenir).
--  Asgari bordro → bordro (taşeron ekibinden SGK'ya bildirilen kişi, ay, asgari tutar, SGK gün ve prim). Ödendi olunca taşeronun
--                  carisine otomatik "ödeme" olarak yansır (asgari ödeme taşeronun cari borcundan düşer).
-- Kimlik numarası, IBAN gibi bilgiler bu tablolarda tutulmaz.

alter table public.cariler add column if not exists tur text check (tur is null or tur in ('taseron','tedarikci','ortak','personel','kurum','musteri','diger'));

alter table public.cari_hareketleri add column if not exists kategori text check (kategori is null or length(kategori) <= 60);   -- yakıt, yemek, nalbur, kira...
alter table public.cari_hareketleri add column if not exists blok text check (blok is null or length(blok) <= 40);
alter table public.cari_hareketleri add column if not exists odeyen text not null default 'Germba' check (length(trim(odeyen)) between 1 and 60);
alter table public.cari_hareketleri add column if not exists fatura_turu text check (fatura_turu is null or fatura_turu in ('resmi','gayri_resmi','slip'));
alter table public.cari_hareketleri add column if not exists odeme_turu text check (odeme_turu is null or odeme_turu in ('eft','nakit','kart','cek','virman','diger'));
alter table public.cari_hareketleri add column if not exists kaynak text check (kaynak is null or length(kaynak) <= 120);  -- otomatik satırın kaynağı: hakedis:…, bordro:…, yevmiye:…
create unique index if not exists cari_hareketleri_kaynak on public.cari_hareketleri (user_id, kaynak) where kaynak is not null;

alter table public.isciler add column if not exists cari_id uuid references public.cariler(id) on delete set null;   -- taşeron ekibi

create table if not exists public.hakedisler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  cari_id uuid not null references public.cariler(id) on delete restrict,   -- taşeron
  tarih date not null,                                                      -- hakediş tarihi
  donem text check (donem is null or donem ~ '^\d{4}-\d{2}$'),             -- hakediş ayı (YYYY-AA)
  blok text check (blok is null or length(blok) <= 40),
  kalem text not null check (length(trim(kalem)) between 1 and 200),        -- kalıp, sıva, fayans...
  birim text not null default 'm2' check (birim in ('m2','mtul','m3','adet','kg','ton','goturu')),
  metraj numeric(14,3) not null check (metraj > 0),
  birim_fiyat numeric(14,2) not null check (birim_fiyat > 0),
  tutar numeric(14,2) generated always as (round(metraj * birim_fiyat, 2)) stored,
  aciklama text
);
create index if not exists hakedisler_sira on public.hakedisler (user_id, santiye_id, cari_id, tarih);

create table if not exists public.bordro (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  cari_id uuid references public.cariler(id) on delete restrict,           -- kişinin bağlı olduğu taşeron (ödeme onun carisinden düşer)
  ay text not null check (ay ~ '^\d{4}-\d{2}$'),
  ad text not null check (length(trim(ad)) between 1 and 120),              -- SGK'ya bildirilen kişinin adı (kimlik no tutulmaz)
  brans text check (brans is null or length(brans) <= 60),
  giris date,
  cikis date,
  asgari_tutar numeric(14,2) not null check (asgari_tutar >= 0),           -- kişiye resmi ödenen net asgari ücret
  sgk_gun integer check (sgk_gun is null or sgk_gun between 0 and 31),
  sgk_tutar numeric(14,2) check (sgk_tutar is null or sgk_tutar >= 0),     -- tahakkuk fişindeki prim payı
  odeyen text not null default 'Germba' check (length(trim(odeyen)) between 1 and 60),
  odeme_tarihi date,
  durum text not null default 'bekliyor' check (durum in ('bekliyor','odendi')),
  aciklama text,
  check (cikis is null or giris is null or cikis >= giris),
  check (durum = 'bekliyor' or odeme_tarihi is not null)
);
create index if not exists bordro_sira on public.bordro (user_id, santiye_id, ay);

do $$ declare t text; begin
  foreach t in array array['hakedisler','bordro'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists yalniz_sahip on public.%I', t);
    execute format('create policy yalniz_sahip on public.%I for all to authenticated using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Hakediş → cariye borç satırı (tek asıl kayıt hakediştir; cari satırı ondan türetilir ve onunla birlikte değişir/silinir)
create or replace function public.hakedis_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare anahtar text;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak = 'hakedis:' || old.id;
    return old;
  end if;
  anahtar := 'hakedis:' || new.id;
  insert into public.cari_hareketleri (user_id, santiye_id, cari_id, tarih, tur, tutar, blok, kategori, aciklama, kaynak)
  values (new.user_id, new.santiye_id, new.cari_id, new.tarih, 'borc', new.tutar, new.blok, 'Hakediş',
          'Hakediş: ' || new.kalem || ' ' || trim(to_char(new.metraj, 'FM999999990.###')) || ' ' || new.birim || ' × ' || trim(to_char(new.birim_fiyat, 'FM999999990.00')) || ' TL', anahtar)
  on conflict (user_id, kaynak) where kaynak is not null do update set
    santiye_id = excluded.santiye_id, cari_id = excluded.cari_id, tarih = excluded.tarih, tutar = excluded.tutar, blok = excluded.blok, aciklama = excluded.aciklama;
  return new;
end $$;
drop trigger if exists hakedis_cariye on public.hakedisler;
create trigger hakedis_cariye after insert or update or delete on public.hakedisler for each row execute function public.hakedis_cariye();

-- Asgari bordro → ödendiyse taşeronun carisine ödeme satırı (ödendi kaldırılırsa veya satır silinirse cari satırı da kalkar)
create or replace function public.bordro_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare anahtar text;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak = 'bordro:' || old.id;
    return old;
  end if;
  anahtar := 'bordro:' || new.id;
  if new.durum = 'odendi' and new.cari_id is not null and new.asgari_tutar > 0 then
    insert into public.cari_hareketleri (user_id, santiye_id, cari_id, tarih, tur, tutar, kategori, odeyen, fatura_turu, odeme_turu, aciklama, kaynak)
    values (new.user_id, new.santiye_id, new.cari_id, new.odeme_tarihi, 'odeme', new.asgari_tutar, 'Asgari ücret', new.odeyen, 'resmi', 'eft',
            'Asgari ücret ' || new.ay || ': ' || new.ad, anahtar)
    on conflict (user_id, kaynak) where kaynak is not null do update set
      santiye_id = excluded.santiye_id, cari_id = excluded.cari_id, tarih = excluded.tarih, tutar = excluded.tutar, odeyen = excluded.odeyen, aciklama = excluded.aciklama;
  else
    delete from public.cari_hareketleri where user_id = new.user_id and kaynak = anahtar;
  end if;
  return new;
end $$;
drop trigger if exists bordro_cariye on public.bordro;
create trigger bordro_cariye after insert or update or delete on public.bordro for each row execute function public.bordro_cariye();
