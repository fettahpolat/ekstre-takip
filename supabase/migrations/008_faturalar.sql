-- 008: e-Fatura takibi (EDM). 007'den sonra, Supabase SQL Editor'de bir kez çalıştırın.
-- Yeni tablo ve sütun ekler, bir kuralı genişletir; mevcut veriye dokunmaz. İkinci kez çalıştırmak zararsızdır.
--
-- Akış:
--  1) EDM'den gelen "e-Faturanız var" / "e-Fatura" postası kaydedilince fatura satırı kendiliğinden açılır (durum: bildirim).
--     Postadan okunan: fatura no, karşı firma adı ve VKN/TCKN, ETTN, bildirim tarihi. Tutar postada yoktur.
--  2) Fettah aylık toplu indirdiği ZIP/RAR'ı panelde yükler; tarayıcı XML'i okur (tutar, KDV, fatura tarihi),
--     satırı tamamlar (durum: dosya). Şantiye ve cariyi Fettah seçer, onaylayınca cari hareketi yazılır (durum: islendi).
--  Gelen fatura cariye "borc" (cari alacaklı), Germba'nın kestiği fatura "satis" (cari bize borçlu) olarak yazılır.

create table if not exists public.faturalar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  yon text not null check (yon in ('gelen','giden')),          -- gelen: Germba'ya kesilen; giden: Germba'nın kestiği
  fatura_no text not null,
  ettn uuid,                                                    -- e-Fatura evrensel kimliği (UUID)
  bildirim_tarihi date,                                         -- postanın geldiği gün
  tarih date,                                                   -- fatura tarihi (XML'den)
  karsi_vkn text,                                               -- karşı tarafın VKN/TCKN'si
  karsi_unvan text,
  tip text,                                                     -- SATIS, IADE, TEVKIFAT ...
  para_birimi text not null default 'TRY',
  matrah numeric(14,2),
  kdv numeric(14,2),
  toplam numeric(14,2),                                         -- vergiler dahil
  odenecek numeric(14,2),                                       -- ödenecek tutar (tevkifat düşülmüş); cariye bu yazılır
  durum text not null default 'bildirim' check (durum in ('bildirim','dosya','islendi','yok')),
  posta_id uuid references public.postalar(id) on delete set null,
  pdf_belge_id uuid references public.belgeler(id) on delete set null,
  xml_belge_id uuid references public.belgeler(id) on delete set null,
  santiye_id uuid references public.santiyeler(id) on delete set null,
  cari_id uuid references public.cariler(id) on delete set null,
  aciklama text,
  unique (user_id, yon, fatura_no)
);
create unique index if not exists faturalar_ettn on public.faturalar (user_id, ettn) where ettn is not null;
create index if not exists faturalar_durum on public.faturalar (user_id, durum, bildirim_tarihi);

alter table public.faturalar enable row level security;
drop policy if exists yalniz_sahip on public.faturalar;
create policy yalniz_sahip on public.faturalar for all to authenticated using (user_id = auth.uid() and public.sahip_mi()) with check (user_id = auth.uid() and public.sahip_mi());
revoke all on public.faturalar from anon;
grant select, insert, update, delete on public.faturalar to authenticated;
grant all on public.faturalar to service_role;

-- Arşivde fatura belgesi türü (PDF ve XML)
alter table public.belgeler drop constraint if exists belgeler_belge_turu_check;
alter table public.belgeler add constraint belgeler_belge_turu_check check (belge_turu in ('dekont','ekstre','diger','fatura'));

-- Carinin vergi numarası: faturadaki VKN/TCKN ile cariyi eşleştirmek için
alter table public.cariler add column if not exists vkn text;
create index if not exists cariler_vkn on public.cariler (user_id, vkn) where vkn is not null;

-- Cari hareketi hangi faturadan geldi; satış faturası ve tahsilat türleri
alter table public.cari_hareketleri add column if not exists fatura_id uuid references public.faturalar(id) on delete set null;
alter table public.cari_hareketleri drop constraint if exists cari_hareketleri_tur_check;
alter table public.cari_hareketleri add constraint cari_hareketleri_tur_check check (tur in ('borc','odeme','pesin','satis','tahsilat'));

-- Faturadan yazılmış cari hareketi silinirse fatura "işlendi"den "dosya"ya döner (yeniden işlenebilsin)
create or replace function public.fatura_hareket_silindi() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.fatura_id is not null and not exists (select 1 from public.cari_hareketleri where fatura_id = old.fatura_id and id <> old.id) then
    update public.faturalar set durum = 'dosya' where id = old.fatura_id and durum = 'islendi';
  end if;
  return old;
end $$;
revoke all on function public.fatura_hareket_silindi() from public, anon, authenticated;
drop trigger if exists cari_hareketleri_fatura_sil on public.cari_hareketleri;
create trigger cari_hareketleri_fatura_sil after delete on public.cari_hareketleri for each row execute function public.fatura_hareket_silindi();

-- EDM postasından fatura satırı. Yalnız EDM gönderenini ve iki konu biçimini tanır; tanımadığına dokunmaz.
-- Aynı fatura ikinci kez açılmaz. Hem tetikleyici (yeni posta) hem geçmiş postalar için aynı kural kullanılır.
create or replace function public.edm_fatura_ac(p public.postalar) returns void language plpgsql security definer set search_path = public as $$
declare
  m text[]; baglanti text[]; ek text; yon text; no text; unvan text; vkn text; ettn uuid; pdf uuid;
begin
  if coalesce(p.gonderen_adres, '') !~* '@([a-z0-9-]+\.)*edmbilisim\.com(\.tr)?$' then return; end if;
  baglanti := regexp_match(coalesce(p.onizleme, ''), 'ViewInvoice/(\d{10,11})/([0-9a-fA-F-]{36})/');
  if p.konu ~ '^e-Faturanız var - ' then          -- Germba'ya kesilen fatura: bağlantıdaki VKN satıcınındır
    m := regexp_match(p.konu, '^e-Faturanız var - (\S+) - (.+)$');
    if m is null then return; end if;
    yon := 'gelen'; no := m[1]; unvan := m[2]; vkn := baglanti[1];
  elsif p.konu ~ '^e-Fatura - ' then               -- Germba'nın kestiği fatura: alıcı "Sayın ..." satırında ve ek adının başında
    m := regexp_match(p.konu, ' - ([A-Z0-9]{3}20\d{2}\d{9})$');
    if m is null then return; end if;
    yon := 'giden'; no := m[1];
    unvan := (regexp_match(coalesce(p.onizleme, ''), 'Sayın (.+?),'))[1];
    select e->>'ad', nullif(e->>'belge_id', '')::uuid into ek, pdf from jsonb_array_elements(p.ekler) e where e->>'ad' ilike '%.pdf%' limit 1;
    vkn := (regexp_match(coalesce(ek, ''), '^(\d{10,11})_'))[1];
    -- Germba'nın kestiği faturada bağlantıdaki VKN Germba'nındır: paket eşleştirmede şirketi tanımak için bir kez saklanır
    if baglanti[1] is not null then
      insert into public.ayarlar (user_id, anahtar, deger) values (p.user_id, 'sirket_vkn', to_jsonb(baglanti[1])) on conflict (user_id, anahtar) do nothing;
    end if;
  else
    return;
  end if;
  begin ettn := baglanti[2]::uuid; exception when others then ettn := null; end;
  insert into public.faturalar (user_id, yon, fatura_no, ettn, bildirim_tarihi, karsi_vkn, karsi_unvan, posta_id, pdf_belge_id)
  values (p.user_id, yon, no, ettn, (coalesce(p.tarih, p.olusturma) at time zone 'Europe/Istanbul')::date, vkn, left(trim(unvan), 200), p.id, pdf)
  on conflict do nothing;
end $$;
revoke all on function public.edm_fatura_ac(public.postalar) from public, anon, authenticated;

create or replace function public.edm_fatura_tetik() returns trigger language plpgsql security definer set search_path = public as $$
begin perform public.edm_fatura_ac(new); return new; end $$;
revoke all on function public.edm_fatura_tetik() from public, anon, authenticated;

drop trigger if exists postalar_edm_fatura on public.postalar;
create trigger postalar_edm_fatura after insert on public.postalar for each row execute function public.edm_fatura_tetik();

-- Daha önce alınmış EDM postalarından fatura satırlarını aç
select count(*) as edm_postasi from (select public.edm_fatura_ac(p) from public.postalar p where p.gonderen_adres ~* 'edmbilisim' order by p.tarih) x;
select yon, durum, count(*) from public.faturalar group by 1, 2 order by 1, 2;
