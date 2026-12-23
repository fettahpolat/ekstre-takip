-- 022: Bir fatura aynı şantiyede cariye iki kez yazılamaz (yarıda kalan işlem yeniden denenince çift borç olmasın).
-- Fatura birden çok şantiyeye bölünebilir. İkinci kez çalıştırılabilir; mevcut veriyi değiştirmez.
create unique index if not exists cari_hareketleri_fatura_tek on public.cari_hareketleri (user_id, fatura_id, santiye_id) where fatura_id is not null;
