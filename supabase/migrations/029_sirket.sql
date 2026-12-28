-- 029: Şirketler. Her şirketin defteri ayrıdır; girişte şirket seçilir. İkinci kez çalıştırılabilir.
-- Şimdiki bütün kayıtlar varsayılan şirkete (Germba İnşaat) yazılır; tutar, tarih ve başka hiçbir alan değişmez.
-- Sütun sabit varsayılan değerle eklenir: satırlar güncellenmez, tetikleyiciler ve işlem günlüğü çalışmaz.
create table if not exists public.sirketler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  ad text not null check (length(trim(ad)) between 2 and 120),
  varsayilan boolean not null default false,             -- şirketi belirtilmeden gelen kayıt (posta, sunucu işleri) buraya yazılır
  unique (user_id, ad)
);
create unique index if not exists sirketler_varsayilan on public.sirketler (user_id) where varsayilan;
alter table public.sirketler enable row level security;
drop policy if exists yalniz_sahip on public.sirketler;
create policy yalniz_sahip on public.sirketler for all to authenticated using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi());
revoke all on public.sirketler from anon, authenticated;
grant select, insert on public.sirketler to authenticated;             -- şirket silinmez
grant update (ad) on public.sirketler to authenticated;
grant all on public.sirketler to service_role;

create or replace function public.varsayilan_sirket(p_user uuid) returns uuid language plpgsql security invoker set search_path = public as $$
declare s uuid;
begin
  select id into s from public.sirketler where user_id = p_user and varsayilan;
  if s is null then insert into public.sirketler (user_id, ad, varsayilan) values (p_user, 'Germba İnşaat', true) returning id into s; end if;
  return s;
end $$;
revoke all on function public.varsayilan_sirket(uuid) from public, anon;
grant execute on function public.varsayilan_sirket(uuid) to authenticated, service_role;

-- Şirket yazılmadıysa bağlı olduğu kayıttan (şantiye, cari, kart...) alınır, o da yoksa varsayılan şirkettir. İki şirketin kaydı birbirine bağlanamaz.
create or replace function public.sirket_doldur() returns trigger language plpgsql security invoker set search_path = public as $$
declare j jsonb := to_jsonb(new); o jsonb; b record; s uuid;
begin
  if tg_op = 'UPDATE' then
    if new.sirket_id is distinct from old.sirket_id then raise exception 'Kaydın şirketi değiştirilemez.'; end if;
    o := to_jsonb(old);
  end if;
  for b in select * from (values ('santiye_id','santiyeler'),('cari_id','cariler'),('hesap_id','hesaplar'),('grup_id','limit_gruplari'),('isci_id','isciler'),('daire_id','daireler'),
      ('abonelik_id','abonelikler'),('fatura_id','faturalar'),('cek_id','cekler'),('sgk_dosya_id','sgk_dosyalari'),('alt_cari_id','cariler'),('ust_cari_id','cariler'),
      ('ciro_cari_id','cariler'),('ciro_santiye_id','santiyeler'),('varsayilan_santiye_id','santiyeler')) v(alan, tablo) where j ->> alan is not null loop
    if tg_op = 'UPDATE' and j ->> b.alan is not distinct from o ->> b.alan then continue; end if;
    execute format('select sirket_id from public.%I where id = $1', b.tablo) into s using (j ->> b.alan)::uuid;
    if s is null then continue; end if;                                -- kayıt yoksa yabancı anahtar kuralı reddeder
    if new.sirket_id is null then new.sirket_id := s;
    elsif new.sirket_id <> s then raise exception 'Bu kayıt başka bir şirketin kaydına bağlanamaz.'; end if;
  end loop;
  if new.sirket_id is null then new.sirket_id := public.varsayilan_sirket(new.user_id); end if;
  return new;
end $$;
revoke all on function public.sirket_doldur() from public, anon;

do $$ declare t text; sahip uuid; s uuid; begin
  select user_id into sahip from public.sahip limit 1;
  if sahip is not null then s := public.varsayilan_sirket(sahip); end if;
  -- Ortak kalanlar: oranlar (resmi faiz oranları), ayarlar (anahtarı şirkete göre site ayırır), gelistirme_istekleri
  foreach t in array array['limit_gruplari','limit_gecmisi','hesaplar','santiyeler','cariler','belgeler','postalar','faturalar','cari_hareketleri','ekstreler','odemeler','islemler','kmh_hareketleri',
    'para_hareketleri','gelen_kutusu','isciler','puantaj','yemek_kayitlari','hakedisler','bordro','cekler','daireler','taksitler','vergi_odemeleri','tesellum','yapi_denetim','ortaklik','sozlesmeler',
    'abonelikler','abonelik_odemeleri','sgk_dosyalari','santiye_belgeleri','asistan_mesajlari','asistan_onerileri','butce_kalemleri','santiye_gunlugu','ay_kapanislari','sohbet_mesajlari'] loop
    if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'sirket_id') then
      execute format('alter table public.%I add column sirket_id uuid not null %s references public.sirketler(id)', t, case when s is null then '' else format('default %L', s) end);
      execute format('alter table public.%I alter column sirket_id drop default', t);
    end if;
    execute format('create index if not exists %I on public.%I (sirket_id)', t || '_sirket', t);
    execute format('drop trigger if exists sirket_doldur on public.%I', t);
    execute format('create trigger sirket_doldur before insert or update on public.%I for each row execute function public.sirket_doldur()', t);
  end loop;
end $$;

-- "Aynısı ikinci kez girilemez" kuralları artık şirket içindedir: aynı taşeron iki şirkette de açılabilir
do $$ declare k record; begin
  for k in select c.conname, r.relname, pg_get_constraintdef(c.oid) d from pg_constraint c join pg_class r on r.oid = c.conrelid
    where c.contype = 'u' and r.relnamespace = 'public'::regnamespace and (r.relname, pg_get_constraintdef(c.oid)) in (('santiyeler','UNIQUE (user_id, ad)'), ('cariler','UNIQUE (user_id, ad)'), ('isciler','UNIQUE (user_id, ad)'),
      ('faturalar','UNIQUE (user_id, yon, fatura_no)'), ('belgeler','UNIQUE (user_id, ozet)'), ('sohbet_mesajlari','UNIQUE (user_id, sohbet, ozet)')) loop
    execute format('alter table public.%I drop constraint %I', k.relname, k.conname);
    execute format('alter table public.%I add constraint %I %s', k.relname, k.relname || '_sirket_tek', replace(k.d, '(user_id,', '(user_id, sirket_id,'));
  end loop;
  for k in select i.indexname, i.indexdef from pg_indexes i where i.schemaname = 'public' and i.indexname in ('para_hareketleri_kayit_no','faturalar_ettn','cari_hareketleri_arsiv','bordro_arsiv','vergi_odemeleri_arsiv')
    and i.indexdef not like '%sirket_id%' loop
    execute format('drop index public.%I', k.indexname);
    execute replace(k.indexdef, '(user_id,', '(user_id, sirket_id,');
  end loop;
end $$;

-- İşlem günlüğü ve Silinenler de şirkete göre süzülür. 029'dan önceki satırda şirket yazmaz (boş = varsayılan şirket).
alter table public.islem_gunlugu add column if not exists sirket_id uuid generated always as (coalesce(yeni ->> 'sirket_id', eski ->> 'sirket_id')::uuid) stored;

-- Yedekten geri yükleme (023'ün yerini alır): şirketler de yüklenir
create or replace function public.yedek_geri_yukle(yedek jsonb) returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  tablolar constant text[] := array[
    'sirketler', 'limit_gruplari', 'limit_gecmisi', 'hesaplar', 'santiyeler', 'cariler', 'oranlar', 'ayarlar', 'belgeler',
    'postalar', 'faturalar', 'cari_hareketleri', 'ekstreler', 'odemeler', 'islemler', 'kmh_hareketleri', 'para_hareketleri',
    'gelen_kutusu', 'isciler', 'puantaj', 'yemek_kayitlari', 'hakedisler', 'bordro', 'cekler', 'daireler',
    'taksitler', 'vergi_odemeleri', 'tesellum', 'yapi_denetim', 'ortaklik', 'sozlesmeler', 'abonelikler', 'abonelik_odemeleri',
    'sgk_dosyalari', 'santiye_belgeleri', 'asistan_mesajlari', 'asistan_onerileri', 'gelistirme_istekleri', 'butce_kalemleri', 'santiye_gunlugu', 'ay_kapanislari'];
  t text; e record; gelen_satirlar jsonb; sutunlar text; n int; sonuc jsonb := '{}'::jsonb; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Oturum yok.'; end if;
  -- Yeni bir hesaba yükleniyorsa yedekteki şirketin yerine buradaki aynı şirket geçer (varsayılan varsayılanla, öbürleri adıyla eşleşir)
  if jsonb_typeof(yedek -> 'sirketler') = 'array' then
    perform public.varsayilan_sirket(uid);
    for e in select y.id as eski, s.id as yeni from jsonb_populate_recordset(null::public.sirketler, yedek -> 'sirketler') y
      join public.sirketler s on s.user_id = uid and s.id <> y.id and (case when y.varsayilan then s.varsayilan else not s.varsayilan and s.ad = y.ad end)
      where not exists (select 1 from public.sirketler m where m.id = y.id) loop
      yedek := replace(yedek::text, e.eski::text, e.yeni::text)::jsonb;
    end loop;
  end if;
  foreach t in array tablolar loop
    gelen_satirlar := yedek -> t;
    if gelen_satirlar is null or jsonb_typeof(gelen_satirlar) <> 'array' or jsonb_array_length(gelen_satirlar) = 0 or to_regclass('public.' || t) is null then continue; end if;
    -- Veritabanının hesapladığı sütunlar (ör. hakediş tutarı) ve sahibi yazılmaz; yedekte olmayan sütun varsayılanını alır
    select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into sutunlar from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = t and c.is_generated = 'NEVER' and c.column_name <> 'user_id' and (gelen_satirlar -> 0) ? c.column_name;
    if t = 'faturalar' then   -- az önce eklenen EDM postalarının kendiliğinden açtığı fatura satırı yerine yedekteki asıl satır gelsin
      delete from public.faturalar f using jsonb_populate_recordset(null::public.faturalar, gelen_satirlar) y
        where f.user_id = uid and f.olusturma = now() and f.id <> y.id and f.yon = y.yon and f.fatura_no = y.fatura_no;
    end if;
    -- Var olan satır baştan elenir: yoksa kapanmış ay koruması, zaten duran satır için de hata verirdi
    execute format('insert into public.%I (user_id, %s) select $1, %s from jsonb_populate_recordset(null::public.%I, $2) y where not exists (select 1 from public.%I m where m.id = y.id) on conflict do nothing', t, sutunlar, sutunlar, t, t) using uid, gelen_satirlar;
    get diagnostics n = row_count;
    sonuc := sonuc || jsonb_build_object(t, n);
  end loop;
  return sonuc;
end $$;
revoke all on function public.yedek_geri_yukle(jsonb) from public, anon;
grant execute on function public.yedek_geri_yukle(jsonb) to authenticated;
