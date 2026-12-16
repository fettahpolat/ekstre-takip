-- 015: Cari kartı. 014'ten sonra, Supabase SQL Editor'de bir kez çalıştırın. İkinci kez çalıştırmak zararsızdır.
-- Mevcut veriye dokunmaz; carilere yalnız iki sütun ekler:
--   brans : taşeronun işi (kalıpçı, demirci, duvarcı, sıvacı...). Serbest metin, en çok 60 karakter.
--   notlar: cariyle ilgili kısa not (en çok 500 karakter). Kimlik, IBAN, kart numarası buraya yazılmamalı.
alter table public.cariler add column if not exists brans text check (brans is null or length(trim(brans)) between 1 and 60);
alter table public.cariler add column if not exists notlar text check (notlar is null or length(notlar) <= 500);
