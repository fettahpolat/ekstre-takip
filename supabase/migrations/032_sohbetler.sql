-- 032: Sohbetler (WhatsApp görünümü). 031'den sonra, bir kez çalıştırın. Veri silmez; ikinci kez çalıştırmak zararsızdır.
create table if not exists public.sohbetler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  sirket_id uuid not null references public.sirketler(id),
  olusturma timestamptz not null default now(),
  ad text not null check (length(ad) between 1 and 120),
  kimlik text not null check (length(kimlik) between 1 and 200),   -- kaynaktaki adresin özeti; telefon numarası yazılmaz
  tur text not null default 'kisi' check (tur in ('kisi', 'grup')),
  kaynak text not null default 'metin' check (kaynak ~ '^[a-z]{2,20}$'),
  adet integer not null default 0,
  son_zaman timestamptz,
  son_metin text,
  sabit boolean not null default false,
  unique (user_id, sirket_id, kimlik),
  unique (user_id, sirket_id, ad)
);
create index if not exists sohbetler_sirket on public.sohbetler (sirket_id);
alter table public.sohbetler enable row level security;
drop policy if exists yalniz_sahip on public.sohbetler;
create policy yalniz_sahip on public.sohbetler for all to authenticated
  using (user_id = auth.uid() and public.sahip_mi())
  with check (user_id = auth.uid() and public.sahip_mi());
revoke all on public.sohbetler from anon;
grant select, insert, update, delete on public.sohbetler to authenticated;
grant all on public.sohbetler to service_role;
drop trigger if exists sirket_doldur on public.sohbetler;
create trigger sirket_doldur before insert or update on public.sohbetler for each row execute function public.sirket_doldur();

alter table public.sohbet_mesajlari add column if not exists sohbet_id uuid references public.sohbetler(id) on delete cascade;
alter table public.sohbet_mesajlari add column if not exists sira bigint;        -- milisaniye × 1000 + aynı andaki sıra no
alter table public.sohbet_mesajlari add column if not exists yon text;           -- gelen, giden, sistem; metin dosyasından gelende boş
alter table public.sohbet_mesajlari add column if not exists tur text not null default 'metin';
alter table public.sohbet_mesajlari add column if not exists ek jsonb;           -- { ad, tur, boyut, ozet, sure, sayfa, en, boy, drive_id, var }
alter table public.sohbet_mesajlari add column if not exists yanit jsonb;        -- { kimlik, gonderen, metin, tur }
alter table public.sohbet_mesajlari add column if not exists tepkiler jsonb;     -- [{ kim, emoji }]
alter table public.sohbet_mesajlari add column if not exists iletildi boolean not null default false;
alter table public.sohbet_mesajlari add column if not exists duzenlendi boolean not null default false;
alter table public.sohbet_mesajlari add column if not exists islem text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'sohbet_mesajlari_degerler' and conrelid = 'public.sohbet_mesajlari'::regclass) then
    alter table public.sohbet_mesajlari add constraint sohbet_mesajlari_degerler check (
      (yon is null or yon in ('gelen', 'giden', 'sistem'))
      and tur in ('metin', 'belge', 'resim', 'video', 'ses', 'cikartma', 'konum', 'kisi', 'arama', 'silindi', 'sistem')
      and (islem is null or islem in ('islendi', 'gereksiz')));
  end if;
end $$;

-- Sohbeti ve sırası yazılmadan gelen satır (metin dosyasından aktarım): sohbet adından bulunur, yoksa açılır.
create or replace function public.sohbet_doldur() returns trigger language plpgsql security invoker set search_path = public as $$
declare s public.sohbetler;
begin
  if new.sohbet_id is null then
    select * into s from public.sohbetler where user_id = new.user_id and sirket_id = new.sirket_id and ad = new.sohbet;
    if s.id is null then
      insert into public.sohbetler (user_id, sirket_id, ad, kimlik) values (new.user_id, new.sirket_id, new.sohbet, 'metin:' || new.sohbet) returning * into s;
    end if;
    new.sohbet_id := s.id;
  else
    select * into s from public.sohbetler where id = new.sohbet_id;
    if s.id is null or s.user_id <> new.user_id or s.sirket_id <> new.sirket_id then raise exception 'Mesaj başka bir şirketin sohbetine yazılamaz.'; end if;
  end if;
  if new.sira is null then
    new.sira := (extract(epoch from ((new.tarih::text || ' ' || coalesce(new.saat, '00:00'))::timestamp at time zone 'Europe/Istanbul')) * 1000000)::bigint;
  end if;
  return new;
end $$;
revoke all on function public.sohbet_doldur() from public, anon;
drop trigger if exists sohbet_doldur on public.sohbet_mesajlari;   -- adı sirket_doldur'dan sonra gelir: şirket önce dolar
create trigger sohbet_doldur before insert or update of sohbet_id, sira on public.sohbet_mesajlari for each row execute function public.sohbet_doldur();

-- 032'den önce saklanan mesajlar
update public.sohbet_mesajlari set sira = null where sohbet_id is null or sira is null;

create index if not exists sohbet_mesajlari_akis on public.sohbet_mesajlari (sohbet_id, sira);
create index if not exists sohbet_mesajlari_ekler on public.sohbet_mesajlari (sohbet_id, sira) where ek is not null;
