-- 028: Alt taşeron. Bir taşeronun altında çalışan ikinci taşeron (ve onun ekibi) kendi carisiyle tanınır,
-- ama hesabı ana taşeronun hesabından yürür: alt taşerona yapılan ödeme, onun ekibine ödenen asgari, yemek ve
-- alt taşeronun metrajı ana taşeronun carisine yazılır; satırdaki alt_cari_id işin veya ödemenin kimin için olduğunu söyler.
--   cariler.ust_cari_id       : bu cari kimin alt taşeronu (boş = doğrudan Germba'ya çalışır)
--   cari_hareketleri / hakedisler / bordro .alt_cari_id : satır ana taşeronun hangi alt taşeronu için (boş = kendisi)
-- Toplamlar değişmez: satır yine ana taşeronun carisindedir, aynı tutar iki cariye yazılmaz.
-- İkinci kez çalıştırılabilir; mevcut veriyi değiştirmez.
alter table public.cariler add column if not exists ust_cari_id uuid references public.cariler(id) on delete set null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cariler_ust_kendisi_degil') then
    alter table public.cariler add constraint cariler_ust_kendisi_degil check (ust_cari_id is null or ust_cari_id <> id);
  end if;
end $$;
alter table public.cari_hareketleri add column if not exists alt_cari_id uuid references public.cariler(id) on delete set null;
alter table public.hakedisler add column if not exists alt_cari_id uuid references public.cariler(id) on delete set null;
alter table public.bordro add column if not exists alt_cari_id uuid references public.cariler(id) on delete set null;
create index if not exists cariler_ust_cari on public.cariler (user_id, ust_cari_id) where ust_cari_id is not null;
create index if not exists cari_hareketleri_alt_cari on public.cari_hareketleri (user_id, alt_cari_id) where alt_cari_id is not null;

-- Alt taşeron, satırın carisinin alt taşeronu olmalı; alt taşeronun alt taşeronu olmaz (tek kat)
create or replace function public.alt_cari_denetle() returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if new.alt_cari_id is not null and not exists (select 1 from public.cariler c where c.id = new.alt_cari_id and c.user_id = new.user_id and c.ust_cari_id = new.cari_id) then
    raise exception 'Seçilen alt taşeron bu carinin alt taşeronu değil. Önce alt taşeronun carisinde "kimin alt taşeronu" alanını doldurun.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists alt_cari_denetle on public.cari_hareketleri;
create trigger alt_cari_denetle before insert or update of alt_cari_id, cari_id on public.cari_hareketleri for each row execute function public.alt_cari_denetle();
drop trigger if exists alt_cari_denetle on public.hakedisler;
create trigger alt_cari_denetle before insert or update of alt_cari_id, cari_id on public.hakedisler for each row execute function public.alt_cari_denetle();
drop trigger if exists alt_cari_denetle on public.bordro;
create trigger alt_cari_denetle before insert or update of alt_cari_id, cari_id on public.bordro for each row execute function public.alt_cari_denetle();

create or replace function public.ust_cari_denetle() returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if new.ust_cari_id is not null then
    if not exists (select 1 from public.cariler c where c.id = new.ust_cari_id and c.user_id = new.user_id and c.ust_cari_id is null) then
      raise exception 'Ana taşeron bulunamadı veya kendisi de bir alt taşeron.' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.cariler c where c.user_id = new.user_id and c.ust_cari_id = new.id) then
      raise exception 'Bu carinin kendi alt taşeronları var; başka bir taşeronun altına bağlanamaz.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists ust_cari_denetle on public.cariler;
create trigger ust_cari_denetle before insert or update of ust_cari_id on public.cariler for each row execute function public.ust_cari_denetle();

-- Hakediş ve asgari cariye yazılırken alt taşeron da taşınır (011'deki tetikleyicilerin aynısı + alt_cari_id)
create or replace function public.hakedis_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare anahtar text;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak = 'hakedis:' || old.id;
    return old;
  end if;
  anahtar := 'hakedis:' || new.id;
  insert into public.cari_hareketleri (user_id, santiye_id, cari_id, tarih, tur, tutar, blok, kategori, aciklama, kaynak, alt_cari_id)
  values (new.user_id, new.santiye_id, new.cari_id, new.tarih, 'borc', new.tutar, new.blok, 'Hakediş',
          'Hakediş: ' || new.kalem || ' ' || trim(to_char(new.metraj, 'FM999999990.###')) || ' ' || new.birim || ' × ' || trim(to_char(new.birim_fiyat, 'FM999999990.00')) || ' TL', anahtar, new.alt_cari_id)
  on conflict (user_id, kaynak) where kaynak is not null do update set
    santiye_id = excluded.santiye_id, cari_id = excluded.cari_id, tarih = excluded.tarih, tutar = excluded.tutar, blok = excluded.blok, aciklama = excluded.aciklama, alt_cari_id = excluded.alt_cari_id;
  return new;
end $$;

create or replace function public.bordro_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare anahtar text;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak = 'bordro:' || old.id;
    return old;
  end if;
  anahtar := 'bordro:' || new.id;
  if new.durum = 'odendi' and new.cari_id is not null and new.asgari_tutar > 0 then
    insert into public.cari_hareketleri (user_id, santiye_id, cari_id, tarih, tur, tutar, kategori, odeyen, fatura_turu, odeme_turu, aciklama, kaynak, alt_cari_id)
    values (new.user_id, new.santiye_id, new.cari_id, new.odeme_tarihi, 'odeme', new.asgari_tutar, 'Asgari ücret', new.odeyen, 'resmi', 'eft',
            'Asgari ücret ' || new.ay || ': ' || new.ad, anahtar, new.alt_cari_id)
    on conflict (user_id, kaynak) where kaynak is not null do update set
      santiye_id = excluded.santiye_id, cari_id = excluded.cari_id, tarih = excluded.tarih, tutar = excluded.tutar, odeyen = excluded.odeyen, aciklama = excluded.aciklama, alt_cari_id = excluded.alt_cari_id;
  else
    delete from public.cari_hareketleri where user_id = new.user_id and kaynak = anahtar;
  end if;
  return new;
end $$;
