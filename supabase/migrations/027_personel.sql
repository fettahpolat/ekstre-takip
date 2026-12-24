-- 027: Bize bağlı personel ile taşeron ekibini ayırma; SGK durumu ve aylık ücretten günlük yevmiye.
-- isciler.cari_id: personelde kişinin kendi carisi (cariler.tur = personel), taşeron işçisinde taşeronun carisi.
-- cariler.calisma: taşeron götürü (boş = götürü) çalışıyorsa ekibinin puantajı borç yazılmaz; iş hakediş bedelinin içindedir.
-- İkinci kez çalıştırılabilir; mevcut veriyi değiştirmez.
alter table public.isciler add column if not exists sgkli boolean;                              -- null = belirtilmedi
alter table public.isciler add column if not exists aylik_ucret numeric(14,2) check (aylik_ucret is null or aylik_ucret >= 0);
alter table public.isciler add column if not exists ay_gunu integer check (ay_gunu is null or ay_gunu between 20 and 31);   -- aylık ücret kaça bölünür (30 veya 26)
alter table public.cariler add column if not exists calisma text check (calisma is null or calisma in ('goturu','yevmiye'));
