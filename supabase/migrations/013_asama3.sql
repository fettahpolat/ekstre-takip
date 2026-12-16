-- 013: Şantiye muhasebesi 3. aşama. 012'den sonra, Supabase SQL Editor'de bir kez çalıştırın. İkinci kez çalıştırmak zararsızdır.
-- Mevcut veriye dokunmaz; yalnız tablo ve sütun ekler.
--
--  Masraf listesi  → cari_hareketleri'ne KDV oranı (%0/1/10/20), belge no, akaryakıt litre ve plaka. 10 günlük KDV masraf listesi ortak gider
--                    satırlarından hesaplanır (aynı fiş iki kez girilmez). Gayri resmi satırlar listeye hiç girmez.
--  Banka dağıtım   → para_hareketleri'ne şantiye, cari, yön (ödeme / tahsilat), ödeyen. Seçilince carisine kendiliğinden yazılır (kaynak banka:…).
--  Ek hesap        → kmh_hareketleri'ne şantiye ve "neden kullanıldı". Kart ve ek hesap faizi şantiyelere harcama payına göre dağıtılır (yalnız rapor).
--  Tesellüm        → tesellum: tedarikçiden gelen malzeme (miktar, birim, fiyat, irsaliye). İstenirse carisine borç yazar; faturası bağlıysa yazmaz.
--  Yapı denetim    → yapi_denetim: sözleşme bedeli (borç) ve ödemeler, YİBF no, zemin iyileştirme, resmi / gayri resmi.
--  Ortaklık        → ortaklik: şantiye başına ortak ve pay yüzdesi.
--  Sözleşmeler     → sozlesmeler: taşeron / tedarikçi sözleşmesi, bedel, tarih, dosya (belgeler arşivinde).
--  Sabit ödemeler  → abonelikler (elektrik, su, kira...) ve abonelik_odemeleri (aylık son ödeme ve durum). Ödenince carisine gider yazar.
-- Abone no dışında banka hesap no, IBAN, kimlik no tutulmaz.

-- Masraf listesi alanları (ortak gider satırında)
alter table public.cari_hareketleri add column if not exists kdv_orani smallint check (kdv_orani is null or kdv_orani in (0, 1, 10, 20));
alter table public.cari_hareketleri add column if not exists belge_no text check (belge_no is null or length(belge_no) <= 40);
alter table public.cari_hareketleri add column if not exists litre numeric(10,2) check (litre is null or litre > 0);
alter table public.cari_hareketleri add column if not exists plaka text check (plaka is null or length(plaka) <= 15);

-- Banka hareketi → cari
alter table public.para_hareketleri add column if not exists santiye_id uuid references public.santiyeler(id) on delete set null;
alter table public.para_hareketleri add column if not exists cari_id uuid references public.cariler(id) on delete set null;
alter table public.para_hareketleri add column if not exists cari_yon text check (cari_yon is null or cari_yon in ('odeme','tahsilat'));
alter table public.para_hareketleri add column if not exists cari_odeyen text check (cari_odeyen is null or length(trim(cari_odeyen)) between 1 and 60);
alter table public.para_hareketleri add column if not exists cari_yok boolean not null default false;   -- "cariye ait değil" (kart borcu, kişisel...)

-- Ek hesap kullanımı hangi şantiye için
alter table public.kmh_hareketleri add column if not exists santiye_id uuid references public.santiyeler(id) on delete set null;
alter table public.kmh_hareketleri add column if not exists neden text check (neden is null or length(neden) <= 120);

create table if not exists public.tesellum (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  cari_id uuid not null references public.cariler(id) on delete restrict,          -- tedarikçi
  tarih date not null,
  malzeme text not null check (length(trim(malzeme)) between 1 and 120),
  miktar numeric(14,3) not null check (miktar > 0),
  birim text not null default 'adet' check (birim in ('m2','mtul','m3','adet','kg','ton','goturu','lt','torba','paket')),
  birim_fiyat numeric(14,4) check (birim_fiyat is null or birim_fiyat >= 0),
  tutar numeric(14,2) check (tutar is null or tutar >= 0),
  irsaliye_no text check (irsaliye_no is null or length(irsaliye_no) <= 40),
  blok text check (blok is null or length(blok) <= 40),
  teslim_alan text check (teslim_alan is null or length(teslim_alan) <= 60),
  fatura_id uuid references public.faturalar(id) on delete set null,
  cariye_yaz boolean not null default false,                                        -- faturası cariye işlenmeyecekse tesellümden borç yaz
  aciklama text,
  check (not cariye_yaz or coalesce(tutar, 0) > 0)
);
create index if not exists tesellum_sira on public.tesellum (user_id, santiye_id, tarih);

create table if not exists public.yapi_denetim (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete restrict,
  cari_id uuid not null references public.cariler(id) on delete restrict,          -- yapı denetim veya zemin iyileştirme firması
  kayit_turu text not null check (kayit_turu in ('sozlesme','odeme')),
  zemin_iyilestirme boolean not null default false,
  yibf_no text check (yibf_no is null or length(yibf_no) <= 30),
  blok text check (blok is null or length(blok) <= 40),
  tutar numeric(14,2) not null check (tutar > 0),
  tarih date not null,
  odeyen text not null default 'Germba' check (length(trim(odeyen)) between 1 and 60),
  fatura_turu text check (fatura_turu is null or fatura_turu in ('resmi','gayri_resmi')),
  odeme_turu text check (odeme_turu is null or odeme_turu in ('eft','nakit','kart','cek','virman','diger')),
  aciklama text
);

create table if not exists public.ortaklik (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid not null references public.santiyeler(id) on delete cascade,
  cari_id uuid not null references public.cariler(id) on delete restrict,          -- ortak (Germba da bir ortak olarak girilebilir)
  pay numeric(5,2) not null check (pay > 0 and pay <= 100),
  aciklama text,
  unique (user_id, santiye_id, cari_id)
);

create table if not exists public.sozlesmeler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid references public.santiyeler(id) on delete set null,
  cari_id uuid references public.cariler(id) on delete restrict,
  baslik text not null check (length(trim(baslik)) between 1 and 160),
  tarih date,
  bitis date,
  bedel numeric(14,2) check (bedel is null or bedel >= 0),
  kapsam text check (kapsam is null or length(kapsam) <= 4000),                   -- iş kalemleri, birim fiyatlar, özel şartlar
  durum text not null default 'aktif' check (durum in ('aktif','bitti','iptal')),
  belge_id uuid references public.belgeler(id) on delete set null,
  aciklama text,
  check (bitis is null or tarih is null or bitis >= tarih)
);

create table if not exists public.abonelikler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  santiye_id uuid references public.santiyeler(id) on delete set null,
  cari_id uuid references public.cariler(id) on delete restrict,                   -- kurum (elektrik şirketi, ev sahibi...)
  tur text not null check (tur in ('elektrik','su','dogalgaz','internet','telefon','kira','aidat','diger')),
  ad text not null check (length(trim(ad)) between 1 and 80),                       -- örn. "Belen şantiye elektriği"
  abone_no text check (abone_no is null or length(abone_no) <= 30),
  son_odeme_gunu smallint not null default 25 check (son_odeme_gunu between 1 and 31),
  tahmini_tutar numeric(14,2) check (tahmini_tutar is null or tahmini_tutar >= 0),
  aktif boolean not null default true,
  aciklama text
);

create table if not exists public.abonelik_odemeleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  abonelik_id uuid not null references public.abonelikler(id) on delete cascade,
  donem text not null check (donem ~ '^\d{4}-\d{2}$'),
  son_odeme date not null,
  tutar numeric(14,2) check (tutar is null or tutar >= 0),
  odendi boolean not null default false,
  odeme_tarihi date,
  odeyen text not null default 'Germba' check (length(trim(odeyen)) between 1 and 60),
  odeme_turu text check (odeme_turu is null or odeme_turu in ('eft','nakit','kart','diger')),
  aciklama text,
  check (not odendi or (odeme_tarihi is not null and coalesce(tutar, 0) > 0)),
  unique (user_id, abonelik_id, donem)
);
create index if not exists abonelik_odemeleri_vade on public.abonelik_odemeleri (user_id, odendi, son_odeme);

do $$ declare t text; begin
  foreach t in array array['tesellum','yapi_denetim','ortaklik','sozlesmeler','abonelikler','abonelik_odemeleri'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists yalniz_sahip on public.%I', t);
    execute format('create policy yalniz_sahip on public.%I for all to authenticated using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Banka hareketi → cari (şantiye, cari ve yön seçilince)
create or replace function public.banka_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare k text;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak = 'banka:' || old.id;
    return old;
  end if;
  k := 'banka:' || new.id;
  if new.cari_id is not null and new.santiye_id is not null and new.cari_yon is not null and not new.cari_yok then
    perform public.cari_kaynak_yaz(new.user_id, k, new.santiye_id, new.cari_id, new.tarih, new.cari_yon, new.tutar, null,
      case when new.nasil in ('havale','eft','fast') then 'eft' when new.nasil = 'nakit' then 'nakit' when new.nasil in ('kart_sahip','kart_sirket') then 'kart' else 'diger' end,
      coalesce(nullif(trim(coalesce(new.aciklama, '')), ''), 'Banka hareketi' || coalesce(': ' || new.taraf, '')));
    update public.cari_hareketleri set odeyen = coalesce(nullif(trim(coalesce(new.cari_odeyen, '')), ''), 'Germba')
      where user_id = new.user_id and kaynak = k;
  else
    delete from public.cari_hareketleri where user_id = new.user_id and kaynak = k;
  end if;
  return new;
end $$;
drop trigger if exists banka_cariye on public.para_hareketleri;
create trigger banka_cariye after insert or update or delete on public.para_hareketleri for each row execute function public.banka_cariye();

-- Tesellüm → (istenirse) tedarikçiye borç. Faturası bağlı ise fatura işlenince yazılacağı için atlanır.
create or replace function public.tesellum_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare k text;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak = 'tesellum:' || old.id;
    return old;
  end if;
  k := 'tesellum:' || new.id;
  if new.cariye_yaz and new.fatura_id is null and coalesce(new.tutar, 0) > 0 then
    perform public.cari_kaynak_yaz(new.user_id, k, new.santiye_id, new.cari_id, new.tarih, 'borc', new.tutar, 'Malzeme', null,
      'Tesellüm: ' || new.malzeme || ' ' || trim(to_char(new.miktar, 'FM999999990.###')) || ' ' || new.birim || coalesce(', irsaliye ' || new.irsaliye_no, ''), new.blok);
  else
    delete from public.cari_hareketleri where user_id = new.user_id and kaynak = k;
  end if;
  return new;
end $$;
drop trigger if exists tesellum_cariye on public.tesellum;
create trigger tesellum_cariye after insert or update or delete on public.tesellum for each row execute function public.tesellum_cariye();

-- Yapı denetim → firmaya sözleşme bedeli (borç) veya ödeme
create or replace function public.yd_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare k text;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak = 'yd:' || old.id;
    return old;
  end if;
  k := 'yd:' || new.id;
  perform public.cari_kaynak_yaz(new.user_id, k, new.santiye_id, new.cari_id, new.tarih,
    case when new.kayit_turu = 'sozlesme' then 'borc' else 'odeme' end, new.tutar,
    case when new.zemin_iyilestirme then 'Zemin iyileştirme' else 'Yapı denetim' end,
    case when new.kayit_turu = 'odeme' then new.odeme_turu end,
    case when new.kayit_turu = 'sozlesme' then 'Sözleşme bedeli' else 'Ödeme' end || coalesce(', YİBF ' || new.yibf_no, '') || coalesce(': ' || new.aciklama, ''), new.blok);
  update public.cari_hareketleri set odeyen = new.odeyen, fatura_turu = case when new.kayit_turu = 'odeme' then new.fatura_turu end
    where user_id = new.user_id and kaynak = k;
  return new;
end $$;
drop trigger if exists yd_cariye on public.yapi_denetim;
create trigger yd_cariye after insert or update or delete on public.yapi_denetim for each row execute function public.yd_cariye();

-- Sabit aylık ödeme → ödenince kurumun carisine gider (peşin). Şantiye ve kurum seçili değilse cariye yazılmaz.
create or replace function public.abonelik_cariye() returns trigger language plpgsql security invoker set search_path = public as $$
declare k text; a public.abonelikler%rowtype;
begin
  if tg_op = 'DELETE' then
    delete from public.cari_hareketleri where user_id = old.user_id and kaynak = 'abonelik:' || old.id;
    return old;
  end if;
  k := 'abonelik:' || new.id;
  select * into a from public.abonelikler where id = new.abonelik_id;
  if new.odendi and a.santiye_id is not null and a.cari_id is not null and coalesce(new.tutar, 0) > 0 then
    perform public.cari_kaynak_yaz(new.user_id, k, a.santiye_id, a.cari_id, new.odeme_tarihi, 'pesin', new.tutar,
      case when a.tur in ('elektrik','su','dogalgaz') then 'Elektrik ve su' when a.tur = 'kira' then 'Kira' else 'Diğer' end,
      new.odeme_turu, a.ad || ' ' || to_char(to_date(new.donem || '-01', 'YYYY-MM-DD'), 'MM.YYYY'));
    update public.cari_hareketleri set odeyen = new.odeyen, fatura_turu = 'resmi' where user_id = new.user_id and kaynak = k;
  else
    delete from public.cari_hareketleri where user_id = new.user_id and kaynak = k;
  end if;
  return new;
end $$;
drop trigger if exists abonelik_cariye on public.abonelik_odemeleri;
create trigger abonelik_cariye after insert or update or delete on public.abonelik_odemeleri for each row execute function public.abonelik_cariye();
