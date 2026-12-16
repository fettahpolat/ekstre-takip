-- 010: Posta kutusunu Gmail gibi kullanmak için alanlar (yıldız, önemli, kategori, arşiv, çöp kutusu)
alter table public.postalar add column if not exists yildiz boolean not null default false;
alter table public.postalar add column if not exists onemli boolean not null default false;
alter table public.postalar add column if not exists kategori text;
alter table public.postalar add column if not exists kategori_elle boolean not null default false;
alter table public.postalar add column if not exists arsiv boolean not null default false;
alter table public.postalar add column if not exists cop timestamptz;
create index if not exists postalar_kutu_idx on public.postalar (user_id, cop, arsiv, tarih desc);
-- Mevcut RLS kuralı (yalniz_sahip) yeni sütunları da kapsar; yeni kural gerekmez.
