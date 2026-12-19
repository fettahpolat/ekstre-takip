-- 016: Cari defteri (Excel gibi hücre hücre düzenleme) ve işlem günlüğü. 015'ten sonra, Supabase SQL Editor'de bir kez çalıştırın.
-- İkinci kez çalıştırmak zararsızdır. Mevcut veriye dokunmaz; yalnız sütun, tablo ve tetikleyici ekler.
--
--  Cari defteri → cari_hareketleri'ne yevmiye / maaş / metraj satırları için:
--                 donem (YYYY-AA), kalem (kalıp, duvar, bekçi...), miktar (gün, m2...), birim, birim_fiyat (günlük ücret...),
--                 alan (ödemeyi fiilen alan kişi/kurum; cariden farklıysa, örn. "Vodafone" veya bir yakını).
--                 Tutar = miktar × birim fiyat uygulamada hesaplanır ve tutar sütununa yazılır (asıl kayıt tek yerdedir).
--                 Ücreti henüz belli olmayan yevmiye satırı girilebilsin diye tutar sıfır olabilir (denetim "ücret girilmemiş" der).
--  İşlem günlüğü → islem_gunlugu: cari_hareketleri, bordro, hakedisler ve cariler tablolarındaki her ekleme, değişiklik ve silme
--                 tetikleyiciyle kaydedilir (eski ve yeni değer). Kullanıcı yalnız okuyabilir; günlük değiştirilemez, silinemez.
-- Kimlik numarası, IBAN, kart numarası hiçbir sütuna yazılmaz.

alter table public.cari_hareketleri add column if not exists donem text check (donem is null or donem ~ '^\d{4}-\d{2}$');
alter table public.cari_hareketleri add column if not exists kalem text check (kalem is null or length(kalem) <= 80);
alter table public.cari_hareketleri add column if not exists miktar numeric(12,3) check (miktar is null or miktar >= 0);
alter table public.cari_hareketleri add column if not exists birim text check (birim is null or length(birim) <= 12);
alter table public.cari_hareketleri add column if not exists birim_fiyat numeric(14,2) check (birim_fiyat is null or birim_fiyat >= 0);
alter table public.cari_hareketleri add column if not exists alan text check (alan is null or length(alan) <= 120);

-- Tutar sıfır olabilir (ücreti bekleyen yevmiye); eksi olamaz
alter table public.cari_hareketleri drop constraint if exists cari_hareketleri_tutar_check;
alter table public.cari_hareketleri add constraint cari_hareketleri_tutar_check check (tutar >= 0);

create index if not exists cari_hareketleri_donem on public.cari_hareketleri (user_id, santiye_id, donem) where donem is not null;

create table if not exists public.islem_gunlugu (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id),
  zaman timestamptz not null default now(),
  tablo text not null,
  kayit_id uuid not null,
  islem text not null check (islem in ('ekle','guncelle','sil')),
  alanlar text[],             -- değişen sütunlar (guncelle)
  eski jsonb,                 -- değişiklikten önceki satır (guncelle, sil)
  yeni jsonb                  -- değişiklikten sonraki satır (ekle, guncelle)
);
create index if not exists islem_gunlugu_kayit on public.islem_gunlugu (user_id, tablo, kayit_id, zaman desc);
create index if not exists islem_gunlugu_zaman on public.islem_gunlugu (user_id, zaman desc);

alter table public.islem_gunlugu enable row level security;
drop policy if exists yalniz_sahip on public.islem_gunlugu;
drop policy if exists yalniz_okuma on public.islem_gunlugu;
create policy yalniz_okuma on public.islem_gunlugu for select to authenticated using (user_id = auth.uid() and public.sahip_mi());
revoke all on public.islem_gunlugu from anon;
revoke all on public.islem_gunlugu from authenticated;
grant select on public.islem_gunlugu to authenticated;
grant all on public.islem_gunlugu to service_role;

-- Günlüğe yazan tetikleyici: security definer (kullanıcının yazma izni yok, yalnız tetikleyici yazar)
create or replace function public.gunluge_yaz() returns trigger language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; degisen text[];
begin
  if tg_op = 'INSERT' then
    n := to_jsonb(new);
    insert into public.islem_gunlugu (user_id, tablo, kayit_id, islem, yeni) values (new.user_id, tg_table_name, new.id, 'ekle', n);
    return new;
  elsif tg_op = 'UPDATE' then
    o := to_jsonb(old); n := to_jsonb(new);
    select array_agg(k order by k) into degisen from jsonb_object_keys(n) k where n -> k is distinct from o -> k;
    if degisen is null then return new; end if;
    insert into public.islem_gunlugu (user_id, tablo, kayit_id, islem, alanlar, eski, yeni) values (new.user_id, tg_table_name, new.id, 'guncelle', degisen, o, n);
    return new;
  else
    insert into public.islem_gunlugu (user_id, tablo, kayit_id, islem, eski) values (old.user_id, tg_table_name, old.id, 'sil', to_jsonb(old));
    return old;
  end if;
end $$;
revoke all on function public.gunluge_yaz() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['cari_hareketleri','bordro','hakedisler','cariler'] loop
    execute format('drop trigger if exists gunluk on public.%I', t);
    execute format('create trigger gunluk after insert or update or delete on public.%I for each row execute function public.gunluge_yaz()', t);
  end loop;
end $$;
