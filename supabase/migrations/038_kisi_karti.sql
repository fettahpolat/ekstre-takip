-- 038: Kişi kartı, IBAN'lar ve dekont bağı. 037'den sonra, bir kez çalıştırın. Veri silmez, duran satırı değiştirmez; ikinci kez çalıştırmak zararsızdır.
--   kisi_bilgileri: kimlik, iletişim ve SGK bilgisi. Personelde işçiye (isciler), öbürlerinde cariye bağlıdır.
--   is_donemleri:   işe giriş ve çıkış; bir kişi birden çok kez girip çıkabilir.
--   ibanlar:        bir kişinin veya firmanın birden çok IBAN'ı. odeyen doluysa bu hesap bizim taraftır (Germba, şirket sahibi...).
-- Bu üç tablo başkalarının kişisel bilgisini tutar: yalnız sahip okur. İşlem günlüğüne, Google Drive yedeğine ve asistana bilerek bağlanmaz.
create table if not exists public.kisi_bilgileri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  sirket_id uuid not null references public.sirketler(id),
  isci_id uuid unique references public.isciler(id) on delete cascade,
  cari_id uuid unique references public.cariler(id) on delete cascade,
  telefon text check (telefon is null or length(telefon) <= 40),
  telefon2 text check (telefon2 is null or length(telefon2) <= 40),
  eposta text check (eposta is null or length(eposta) <= 120),
  adres text check (adres is null or length(adres) <= 300),
  tc_no text check (tc_no is null or tc_no ~ '^[1-9]\d{10}$'),
  dogum_tarihi date,
  dogum_yeri text check (dogum_yeri is null or length(dogum_yeri) <= 60),
  baba_adi text check (baba_adi is null or length(baba_adi) <= 60),
  uyruk text check (uyruk is null or length(uyruk) <= 40),
  kimlik_seri text check (kimlik_seri is null or length(kimlik_seri) <= 20),
  sgk_sicil text check (sgk_sicil is null or length(sgk_sicil) <= 30),
  meslek_kodu text check (meslek_kodu is null or length(meslek_kodu) <= 20),     -- SGK meslek kodu, örn. 7112.02
  acil_kisi text check (acil_kisi is null or length(acil_kisi) <= 80),
  acil_telefon text check (acil_telefon is null or length(acil_telefon) <= 40),
  notlar text check (notlar is null or length(notlar) <= 500),
  constraint kisi_bilgileri_tek check (num_nonnulls(isci_id, cari_id) = 1)
);
create table if not exists public.is_donemleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  sirket_id uuid not null references public.sirketler(id),
  isci_id uuid not null references public.isciler(id) on delete cascade,
  santiye_id uuid references public.santiyeler(id) on delete set null,
  giris date not null,
  cikis date,
  sgk_giris date,                                                                -- işe giriş bildirgesinin verildiği gün
  sgk_cikis date,
  meslek text check (meslek is null or length(meslek) <= 60),
  aciklama text check (aciklama is null or length(aciklama) <= 300),
  check (cikis is null or cikis >= giris)
);
create index if not exists is_donemleri_isci on public.is_donemleri (isci_id, giris);
create table if not exists public.ibanlar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  sirket_id uuid not null references public.sirketler(id),
  cari_id uuid references public.cariler(id) on delete cascade,
  isci_id uuid references public.isciler(id) on delete cascade,
  odeyen text check (odeyen is null or length(trim(odeyen)) between 1 and 60),
  iban text not null check (iban ~ '^TR\d{24}$'),
  sahip_ad text check (sahip_ad is null or length(sahip_ad) <= 120),             -- hesap başkasının adınaysa (örn. bir yakını)
  fatura_turu text check (fatura_turu is null or fatura_turu in ('resmi','gayri_resmi')),   -- bu hesaba giden para genelde resmi mi; kullanıcı seçer
  aciklama text check (aciklama is null or length(aciklama) <= 120),
  constraint ibanlar_tek check (num_nonnulls(cari_id, isci_id, odeyen) = 1),
  constraint ibanlar_iban unique (user_id, sirket_id, iban)                       -- bir IBAN tek kişinindir: dekontun kime ait olduğu belli olsun
);
create index if not exists ibanlar_cari on public.ibanlar (cari_id);
create index if not exists ibanlar_isci on public.ibanlar (isci_id);

do $$ declare t text; begin
  foreach t in array array['kisi_bilgileri','is_donemleri','ibanlar'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists yalniz_sahip on public.%I', t);
    execute format('create policy yalniz_sahip on public.%I for all to authenticated using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi())', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);   -- sunucu işleri (asistan, yedek, posta) de okuyamaz
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create index if not exists %I on public.%I (sirket_id)', t || '_sirket', t);
    execute format('drop trigger if exists sirket_doldur on public.%I', t);
    execute format('create trigger sirket_doldur before insert or update on public.%I for each row execute function public.sirket_doldur()', t);
  end loop;
end $$;

-- Dekont: satırın dayandığı dosyanın özeti (belgeler.ozet ya da Drive'daki sohbet dosyası). Dosya silinse de satır durur.
alter table public.cari_hareketleri add column if not exists dekont_ozet text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cari_hareketleri_dekont_ozet' and conrelid = 'public.cari_hareketleri'::regclass) then
    alter table public.cari_hareketleri add constraint cari_hareketleri_dekont_ozet check (dekont_ozet is null or dekont_ozet ~ '^[0-9a-f]{64}$');
  end if;
end $$;
-- Bordro satırı kişinin kartına bağlanır; kart silinirse bordro durur
alter table public.bordro add column if not exists isci_id uuid references public.isciler(id) on delete set null;
create index if not exists bordro_isci on public.bordro (isci_id);
