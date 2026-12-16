-- 014: Excel arşivinden aktarım (4. aşama)
-- Arşivden gelen her satır, içeriğinden üretilen bir anahtar taşır (arsiv:<karma>#<sıra>). Aynı dosya ikinci kez
-- yüklendiğinde aynı anahtarlar oluşur ve kayıt tekrar eklenmez. Satırlar normal kayıt gibi düzenlenip silinebilir.
-- Kimlik, IBAN, kart ve hesap numarası hiçbir sütuna yazılmaz. İki kez çalıştırmak zararsızdır; mevcut verilere dokunmaz.

alter table public.cari_hareketleri add column if not exists arsiv_anahtar text check (arsiv_anahtar is null or arsiv_anahtar ~ '^arsiv:[0-9a-f]{16}#\d{1,5}$');
alter table public.bordro           add column if not exists arsiv_anahtar text check (arsiv_anahtar is null or arsiv_anahtar ~ '^arsiv:[0-9a-f]{16}#\d{1,5}$');
alter table public.vergi_odemeleri  add column if not exists arsiv_anahtar text check (arsiv_anahtar is null or arsiv_anahtar ~ '^arsiv:[0-9a-f]{16}#\d{1,5}$');

create unique index if not exists cari_hareketleri_arsiv on public.cari_hareketleri (user_id, arsiv_anahtar) where arsiv_anahtar is not null;
create unique index if not exists bordro_arsiv           on public.bordro (user_id, arsiv_anahtar) where arsiv_anahtar is not null;
create unique index if not exists vergi_odemeleri_arsiv  on public.vergi_odemeleri (user_id, arsiv_anahtar) where arsiv_anahtar is not null;
