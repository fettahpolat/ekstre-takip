-- 025: Silinen her kayıt işlem günlüğüne yazılır ve panelden geri getirilebilir ("Silinenler" sayfası).
-- Eklenen ve değişen satırlar burada izlenmez (016, 018, 019 kendi tablolarında izler). İkinci kez çalıştırılabilir; mevcut veriye dokunmaz.
do $$ declare t text; begin
  foreach t in array array['hesaplar','santiyeler','ekstreler','odemeler','islemler','kmh_hareketleri','para_hareketleri','faturalar','isciler','puantaj','yemek_kayitlari',
    'cekler','daireler','taksitler','vergi_odemeleri','tesellum','yapi_denetim','ortaklik','sozlesmeler','abonelikler','abonelik_odemeleri'] loop
    execute format('drop trigger if exists sil_gunluk on public.%I', t);
    execute format('create trigger sil_gunluk after delete on public.%I for each row execute function public.gunluge_yaz()', t);
  end loop;
end $$;

-- Bir silme kaydını ve onunla aynı işlemde silinenleri (daire ile taksitleri gibi) birlikte geri yazar: ya hepsi ya hiçbiri.
create or replace function public.silineni_getir(gunluk_no bigint) returns jsonb language plpgsql security invoker set search_path = public as $$
declare g public.islem_gunlugu; yedek jsonb; sonuc jsonb; bag record; dolu boolean;
begin
  select * into g from public.islem_gunlugu where id = gunluk_no and islem = 'sil' and user_id = auth.uid();
  if not found then raise exception 'Silme kaydı bulunamadı.'; end if;
  create temp table if not exists geri_satir (tablo text, satir jsonb) on commit drop;
  truncate pg_temp.geri_satir;
  insert into pg_temp.geri_satir select tablo, eski from public.islem_gunlugu where user_id = g.user_id and zaman = g.zaman and islem = 'sil';
  -- Bağlı olduğu dosya, posta, çek veya fatura sonradan silinmişse yalnız o bağ boş kalır
  for bag in select distinct k.anahtar, k.hedef, s.satir ->> k.anahtar as kimlik from pg_temp.geri_satir s
    cross join (values ('belge_id','belgeler'),('pdf_belge_id','belgeler'),('xml_belge_id','belgeler'),('posta_id','postalar'),('cek_id','cekler'),('fatura_id','faturalar')) k(anahtar, hedef)
    where s.satir ->> k.anahtar is not null loop
    execute format('select exists (select 1 from public.%I where id = $1::uuid)', bag.hedef) into dolu using bag.kimlik;
    if not dolu and not exists (select 1 from pg_temp.geri_satir where tablo = bag.hedef and satir ->> 'id' = bag.kimlik) then
      update pg_temp.geri_satir set satir = satir || jsonb_build_object(bag.anahtar, null) where satir ->> bag.anahtar = bag.kimlik;
    end if;
  end loop;
  select jsonb_object_agg(tablo, satirlar) into yedek from (select tablo, jsonb_agg(satir) satirlar from pg_temp.geri_satir group by tablo) x;
  sonuc := public.yedek_geri_yukle(yedek);
  if not coalesce((sonuc ->> g.tablo)::int, 0) > 0 then raise exception 'Kayıt geri getirilemedi: zaten var ya da yerine aynısı yeniden girilmiş.'; end if;
  -- Fatura silinirken kopan cari bağları (tesellüm bağı kurulmaz; Malzeme tesellüm sayfasından yeniden seçilir)
  if g.tablo = 'faturalar' then
    update public.cari_hareketleri h set fatura_id = (l.eski ->> 'fatura_id')::uuid from public.islem_gunlugu l
      where l.user_id = g.user_id and l.zaman = g.zaman and l.islem = 'guncelle' and l.tablo = 'cari_hareketleri' and 'fatura_id' = any(l.alanlar) and l.kayit_id = h.id and h.fatura_id is null
        and exists (select 1 from public.faturalar f where f.id = (l.eski ->> 'fatura_id')::uuid);
    update public.faturalar f set durum = 'dosya' where f.id = g.kayit_id and f.durum = 'islendi' and not exists (select 1 from public.cari_hareketleri h where h.fatura_id = f.id);
  end if;
  return sonuc;
end $$;
revoke all on function public.silineni_getir(bigint) from public, anon;
grant execute on function public.silineni_getir(bigint) to authenticated;
