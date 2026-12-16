-- 012: Şantiye muhasebesi 2. aşama. 011'den sonra, Supabase SQL Editor'de bir kez çalıştırın. İkinci kez çalıştırmak zararsızdır.
-- Mevcut veriye dokunmaz; yalnız tablo ve sütun ekler.
--
--  Çek takibi     → cekler. Verilen çek (tedarikçiye) carisine "ödeme" yazar. Alınan çek (daire alıcısından) carisine "tahsilat" yazar;
--                   ciro edilince ciro edilen tedarikçinin carisine "ödeme" yazar. Karşılıksız veya iptal olunca bu satırlar kalkar.
--  Daire satışı   → daireler (blok, daire no; alıcıya satış, malik/hak sahibi, Germba'da kalan) ve taksitler.
--                   Satış bedeli alıcının carisine "satış", ödenen taksit "tahsilat" olarak yazılır. Çekle ödenen taksiti çek kaydı yazar.
--  Vergi ve SGK   → vergi_odemeleri: KDV tevkifatı, SGK prim, 7440 yapılandırma, 6183 tecil taksitleri; vade, ana tutar, gecikme, komisyon.
--  Fatura         → faturalar'a mal cinsi, GİB türü (e-fatura / e-arşiv / kağıt), ödenme durumu.
-- Çek no dışında banka hesap no, IBAN, kimlik no tutulmaz.

create table if not exists public.cekler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  yon text not null check (yon in ('verilen','alinan')),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  cari_id uuid not null references public.cariler(id) on delete restrict,       -- verilen: çeki alan; alınan: çeki veren
  duzenleyen text check (duzenleyen is null or length(duzenleyen) <= 120),      -- çeki düzenleyen (keşideci)
  banka text check (banka is null or length(banka) <= 60),
  cek_no text check (cek_no is null or length(cek_no) <= 30),
  tutar numeric(14,2) not null check (tutar > 0),
  tarih date not null,                                                          -- verildiği / alındığı gün
  vade date not null,
  durum text not null default 'portfoy' check (durum in ('portfoy','ciro','tahsil','odendi','karsiliksiz','iptal')),
  ciro_cari_id uuid references public.cariler(id) on delete restrict,          -- alınan çek kime ciro edildi
  ciro_santiye_id uuid references public.santiyeler(id) on delete restrict,
  ciro_tarihi date,
  aciklama text,
  check (yon = 'alinan' or (ciro_cari_id is null and durum <> 'ciro' and durum <> 'tahsil')),
  check (yon = 'verilen' or durum <> 'odendi'),
  check (durum <> 'ciro' or (ciro_cari_id is not null and ciro_tarihi is not null))
);
create index if not exists cekler_vade on public.cekler (user_id, durum, vade);

create table if not exists public.daireler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  blok text check (blok is null or length(blok) <= 40),
  daire_no text not null check (length(trim(daire_no)) between 1 and 20),
  tur text not null default 'germba' check (tur in ('germba','satis','malik')),   -- germba: satılmamış; satis: alıcıya satıldı; malik: hak sahibi
  cari_id uuid references public.cariler(id) on delete restrict,                 -- alıcı veya malik
  bedel numeric(14,2) check (bedel is null or bedel >= 0),                       -- satış bedeli veya malikin ödeyeceği fark
  satis_tarihi date,
  aciklama text,
  check (tur = 'germba' or cari_id is not null),
  unique (user_id, santiye_id, blok, daire_no)
);

create table if not exists public.taksitler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  daire_id uuid not null references public.daireler(id) on delete cascade,
  vade date not null,
  tutar numeric(14,2) not null check (tutar > 0),
  odendi boolean not null default false,
  odeme_tarihi date,
  odeme_turu text check (odeme_turu is null or odeme_turu in ('eft','nakit','cek','diger')),
  cek_id uuid references public.cekler(id) on delete set null,
  hesaba_gecti boolean not null default false,
  aciklama text,
  check (not odendi or odeme_tarihi is not null)
);
create index if not exists taksitler_vade on public.taksitler (user_id, odendi, vade);

create table if not exists public.vergi_odemeleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid references public.santiyeler(id) on delete set null,
  tur text not null check (tur in ('kdv_tevkifat','sgk_prim','yapilandirma_7440','tecil_6183','kdv','muhtasar','gecici','diger')),
  donem text check (donem is null or donem ~ '^\d{4}-\d{2}$'),
  vade date not null,
  ana_tutar numeric(14,2) not null check (ana_tutar >= 0),
  gecikme numeric(14,2) not null default 0 check (gecikme >= 0),
  komisyon numeric(14,2) not null default 0 check (komisyon >= 0),
  taksit_no integer check (taksit_no is null or taksit_no > 0),
  taksit_sayisi integer check (taksit_sayisi is null or taksit_sayisi > 0),
  odendi boolean not null default false,
  odeme_tarihi date,
  odeyen text not null default 'Germba' check (length(trim(odeyen)) between 1 and 60),
  odeme_turu text check (odeme_turu is null or odeme_turu in ('eft','nakit','kart','diger')),
  aciklama text,
  check (not odendi or odeme_tarihi is not null)
);
create index if not exists vergi_vade on public.vergi_odemeleri (user_id, odendi, vade);

do $$ declare t text; begin
  foreach t in array array['cekler','daireler','taksitler','vergi_odemeleri'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists yalniz_sahip on public.%I', t);
    execute format('create policy yalniz_sahip on public.%I for all to authenticated using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Fatura ek alanları
alter table public.faturalar add column if not exists mal_cinsi text check (mal_cinsi is null or length(mal_cinsi) <= 120);
alter table public.faturalar add column if not exists gib_turu text check (gib_turu is null or gib_turu in ('e_fatura','e_arsiv','kagit'));
alter table public.faturalar add column if not exists odeme_durumu text not null default 'odenmedi' check (odeme_durumu in ('odenmedi','kismi','odendi'));

-- Yardımcı: kaynaklı cari satırını yaz veya güncelle
create or replace function public.cari_kaynak_yaz(p_user uuid, p_kaynak text, p_santiye uuid, p_cari uuid, p_tarih date, p_tur text, p_tutar numeric,
                                                   p_kategori text, p_odeme_turu text, p_aciklama text, p_blok text default null)
returns void language plpgsql security invoker set search_path = public as $$
begin
  insert into public.cari_hareketleri (user_id, santiye_id, cari_id, tarih, tur, tutar, kategori, odeme_turu, aciklama, blok, kaynak)
  values (p_user, p_santiye, p_cari, p_tarih, p_tur, p_tutar, p_kategori, p_odeme_turu, p_aciklama, p_blok, p_kaynak)
  on conflict (user_id, kaynak) where kaynak is not null do update set
    santiye_id = excluded.santiye_id, cari_id = excluded.cari_id, tarih = excluded.tarih, tur = excluded.tur, tutar = excluded.tutar,
    kategori = excluded.kategori, odeme_turu = excluded.odeme_turu, aciklama = excluded.aciklama, blok = excluded.blok;
end $$;
revoke all on function public.cari_kaynak_yaz(uuid, text, uuid, uuid, date, text, numeric, text, text, text, text) from public, anon;
grant execute on function public.cari_kaynak_yaz(uuid, text, uuid, uuid, date, text, numeric, text, text, text, text) to authenticated, service_role;

-- Çek → cari. Asıl kayıt çektir; cari satırları ondan türetilir.
create or replace function public.cek_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare k1 text; k2 text; gecerli boolean; etiket text;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak in ('cek:' || old.id, 'ciro:' || old.id);
    return old;
  end if;
  k1 := 'cek:' || new.id;
  k2 := 'ciro:' || new.id;
  gecerli := new.durum not in ('karsiliksiz','iptal');
  etiket := coalesce(nullif(trim(coalesce(new.banka, '') || ' ' || coalesce(new.cek_no, '')), ''), 'çek') || ', vade ' || to_char(new.vade, 'DD.MM.YYYY');
  if gecerli then
    perform public.cari_kaynak_yaz(new.user_id, k1, new.santiye_id, new.cari_id, new.tarih,
      case when new.yon = 'verilen' then 'odeme' else 'tahsilat' end, new.tutar, 'Çek', 'cek',
      case when new.yon = 'verilen' then 'Verilen çek: ' else 'Alınan çek: ' end || etiket);
  else
    delete from public.cari_hareketleri where user_id = new.user_id and kaynak = k1;
  end if;
  if gecerli and new.yon = 'alinan' and new.ciro_cari_id is not null and new.ciro_tarihi is not null then
    perform public.cari_kaynak_yaz(new.user_id, k2, coalesce(new.ciro_santiye_id, new.santiye_id), new.ciro_cari_id, new.ciro_tarihi,
      'odeme', new.tutar, 'Çek', 'cek', 'Ciro edilen çek: ' || etiket);
  else
    delete from public.cari_hareketleri where user_id = new.user_id and kaynak = k2;
  end if;
  return new;
end $$;
drop trigger if exists cek_cariye on public.cekler;
create trigger cek_cariye after insert or update or delete on public.cekler for each row execute function public.cek_cariye();

-- Daire → alıcının / malikin carisine satış bedeli
create or replace function public.daire_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare k text;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak = 'daire:' || old.id;
    return old;
  end if;
  k := 'daire:' || new.id;
  if new.tur <> 'germba' and new.cari_id is not null and coalesce(new.bedel, 0) > 0 then
    perform public.cari_kaynak_yaz(new.user_id, k, new.santiye_id, new.cari_id, coalesce(new.satis_tarihi, current_date), 'satis', new.bedel,
      case when new.tur = 'malik' then 'Malik' else 'Daire satışı' end, null,
      case when new.tur = 'malik' then 'Malik payı: ' else 'Daire satışı: ' end || coalesce(new.blok || ' blok ', '') || 'daire ' || new.daire_no, new.blok);
  else
    delete from public.cari_hareketleri where user_id = new.user_id and kaynak = k;
  end if;
  -- Alıcı veya şantiye değiştiyse ödenmiş taksit satırları da yeni cariye taşınır
  if tg_op = 'UPDATE' and new.cari_id is not null and (new.cari_id is distinct from old.cari_id or new.santiye_id <> old.santiye_id) then
    update public.cari_hareketleri h set cari_id = new.cari_id, santiye_id = new.santiye_id
      from public.taksitler t where t.daire_id = new.id and h.user_id = new.user_id and h.kaynak = 'taksit:' || t.id;
  end if;
  return new;
end $$;
drop trigger if exists daire_cariye on public.daireler;
create trigger daire_cariye after insert or update or delete on public.daireler for each row execute function public.daire_cariye();

-- Taksit → ödendiyse tahsilat (çekle ödendiyse çek kaydı zaten yazdığı için atlanır)
create or replace function public.taksit_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare k text; d public.daireler%rowtype;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak = 'taksit:' || old.id;
    return old;
  end if;
  k := 'taksit:' || new.id;
  select * into d from public.daireler where id = new.daire_id;
  if new.odendi and new.cek_id is null and d.cari_id is not null then
    perform public.cari_kaynak_yaz(new.user_id, k, d.santiye_id, d.cari_id, new.odeme_tarihi, 'tahsilat', new.tutar,
      case when d.tur = 'malik' then 'Malik' else 'Daire satışı' end, new.odeme_turu,
      'Taksit: ' || coalesce(d.blok || ' blok ', '') || 'daire ' || d.daire_no || ', vade ' || to_char(new.vade, 'DD.MM.YYYY'), d.blok);
  else
    delete from public.cari_hareketleri where user_id = new.user_id and kaynak = k;
  end if;
  return new;
end $$;
drop trigger if exists taksit_cariye on public.taksitler;
create trigger taksit_cariye after insert or update or delete on public.taksitler for each row execute function public.taksit_cariye();
