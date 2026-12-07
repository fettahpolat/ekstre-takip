-- 005: Kart harcamalarını şantiye carisine bağlama ve peşin alım türü. 004'ten sonra, Supabase SQL Editor'de bir kez çalıştırın.
-- Yalnız sütun ekler ve bir kuralı genişletir; mevcut veriye dokunmaz. İkinci kez çalıştırmak zararsızdır.

-- Kart harcaması (islemler) hangi şantiyedeki hangi cariye yapıldı; boşsa bağlı değildir
alter table public.islemler add column if not exists santiye_id uuid references public.santiyeler(id) on delete set null;
alter table public.islemler add column if not exists cari_id uuid references public.cariler(id) on delete set null;
alter table public.islemler add column if not exists cari_tur text check (cari_tur is null or cari_tur in ('odeme','pesin'));
-- odeme: carinin borcundan düşer; pesin: iş/mal ve ödeme birlikte (kalan değişmez, maliyette görünür)

-- Elle girilen cari hareketlerinde de peşin alım seçilebilsin
alter table public.cari_hareketleri drop constraint if exists cari_hareketleri_tur_check;
alter table public.cari_hareketleri add constraint cari_hareketleri_tur_check check (tur in ('borc','odeme','pesin'));
