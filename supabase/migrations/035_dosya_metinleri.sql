-- 035: Sohbette belge ve resim içinde arama. 034'ten sonra, bir kez çalıştırın. Veri silmez; ikinci kez çalıştırmak zararsızdır.
-- Dosyanın kendisi Drive'dadır; burada yalnız içinden okunan yazı durur. Kart numarası yazılmadan önce sitede gizlenir (js/dosya-metin.js).
create table if not exists public.dosya_metinleri (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  olusturma timestamptz not null default now(),
  ozet text not null check (ozet ~ '^[0-9a-f]{64}$'),
  metin text not null check (length(metin) <= 40000),   -- boş: okundu, yazı çıkmadı
  -- js/belge.js sadelestir ile aynı sonuç; harf sayısı değişmez, parça bu yüzden metinden aynı yerden kesilir
  ara text generated always as (lower(translate(metin, 'ÇĞIİÖŞÜÂÎÛçğıöşüâîû', 'cgiiosuaiucgiosuaiu') collate "C")) stored,
  unique (user_id, ozet)
);
alter table public.dosya_metinleri enable row level security;
drop policy if exists yalniz_sahip on public.dosya_metinleri;
create policy yalniz_sahip on public.dosya_metinleri for all to authenticated
  using (user_id = auth.uid() and public.sahip_mi())
  with check (user_id = auth.uid() and public.sahip_mi());
revoke all on public.dosya_metinleri from anon;
grant select, insert, update, delete on public.dosya_metinleri to authenticated;
grant all on public.dosya_metinleri to service_role;

-- p_kelimeler: hepsi bulunmalı; bir kelimenin yazılışları | ile ayrılır ("12500|12.500"). Yetki çağırandadır, RLS geçerlidir.
create or replace function public.sohbet_icerik_ara(p_sohbet uuid, p_kelimeler text[], p_mesaj boolean, p_belge boolean, p_resim boolean, p_adet integer default 100)
returns table (mesaj jsonb, parca text) language sql stable security invoker set search_path = public set enable_nestloop = off as $$
  with yazi as materialized (   -- önce kelimelerden biri geçen yazılar: mesajlarla eşleşecek satır azalır
    select d.id, d.user_id, d.ozet, d.ara from public.dosya_metinleri d
    where (p_belge or p_resim) and exists (select 1 from unnest(p_kelimeler) k, unnest(string_to_array(k, '|')) a where a <> '' and position(a in d.ara) > 0)
  ), bulunan as (
    select m.id, m.sira, d.id as metin_id
    from public.sohbet_mesajlari m
    left join yazi d on d.ozet = m.ek->>'ozet' and d.user_id = m.user_id and case when m.ek->>'tur' like 'image/%' then p_resim else p_belge end
    where m.sohbet_id = p_sohbet and cardinality(p_kelimeler) > 0
      and not exists (
        select 1 from unnest(p_kelimeler) k where not exists (
          select 1 from unnest(string_to_array(k, '|')) a
          where a <> '' and ((p_mesaj and position(a in coalesce(m.ara, '')) > 0) or position(a in coalesce(d.ara, '')) > 0)))
    order by m.sira desc, m.id desc limit least(greatest(coalesce(p_adet, 100), 1), 200)
  )
  select to_jsonb(m), (
    select substr(d.metin, greatest(1, min(position(a in d.ara)) - 60), 180)
    from unnest(p_kelimeler) k, unnest(string_to_array(k, '|')) a where a <> '' and position(a in d.ara) > 0)
  from bulunan b join public.sohbet_mesajlari m on m.id = b.id left join public.dosya_metinleri d on d.id = b.metin_id
  order by b.sira desc, b.id desc
$$;
revoke all on function public.sohbet_icerik_ara(uuid, text[], boolean, boolean, boolean, integer) from public, anon;
grant execute on function public.sohbet_icerik_ara(uuid, text[], boolean, boolean, boolean, integer) to authenticated;
