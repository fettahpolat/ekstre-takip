-- 023: Yedekten geri yükleme tek işlemde yapılır: ya hepsi yazılır ya hiçbiri. Var olan satıra dokunmaz, silmez; yalnız eksik satırı ekler.
-- Tablo sırası js/store.js TABLOLAR ile aynıdır. İkinci kez çalıştırılabilir; mevcut veriyi değiştirmez.
create or replace function public.yedek_geri_yukle(yedek jsonb) returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  tablolar constant text[] := array[
    'limit_gruplari', 'limit_gecmisi', 'hesaplar', 'santiyeler', 'cariler', 'oranlar', 'ayarlar', 'belgeler',
    'postalar', 'faturalar', 'cari_hareketleri', 'ekstreler', 'odemeler', 'islemler', 'kmh_hareketleri', 'para_hareketleri',
    'gelen_kutusu', 'isciler', 'puantaj', 'yemek_kayitlari', 'hakedisler', 'bordro', 'cekler', 'daireler',
    'taksitler', 'vergi_odemeleri', 'tesellum', 'yapi_denetim', 'ortaklik', 'sozlesmeler', 'abonelikler', 'abonelik_odemeleri',
    'sgk_dosyalari', 'santiye_belgeleri', 'asistan_mesajlari', 'asistan_onerileri', 'gelistirme_istekleri', 'butce_kalemleri', 'santiye_gunlugu', 'ay_kapanislari'];
  t text; gelen_satirlar jsonb; sutunlar text; n int; sonuc jsonb := '{}'::jsonb; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Oturum yok.'; end if;
  foreach t in array tablolar loop
    gelen_satirlar := yedek -> t;
    if gelen_satirlar is null or jsonb_typeof(gelen_satirlar) <> 'array' or jsonb_array_length(gelen_satirlar) = 0 or to_regclass('public.' || t) is null then continue; end if;
    -- Veritabanının hesapladığı sütunlar (ör. hakediş tutarı) ve sahibi yazılmaz; yedekte olmayan sütun varsayılanını alır
    select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into sutunlar from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = t and c.is_generated = 'NEVER' and c.column_name <> 'user_id' and (gelen_satirlar -> 0) ? c.column_name;
    if t = 'faturalar' then   -- az önce eklenen EDM postalarının kendiliğinden açtığı fatura satırı yerine yedekteki asıl satır gelsin
      delete from public.faturalar f using jsonb_populate_recordset(null::public.faturalar, gelen_satirlar) y
        where f.user_id = uid and f.olusturma = now() and f.id <> y.id and f.yon = y.yon and f.fatura_no = y.fatura_no;
    end if;
    -- Var olan satır baştan elenir: yoksa kapanmış ay koruması, zaten duran satır için de hata verirdi
    execute format('insert into public.%I (user_id, %s) select $1, %s from jsonb_populate_recordset(null::public.%I, $2) y where not exists (select 1 from public.%I m where m.id = y.id) on conflict do nothing', t, sutunlar, sutunlar, t, t) using uid, gelen_satirlar;
    get diagnostics n = row_count;
    sonuc := sonuc || jsonb_build_object(t, n);
  end loop;
  return sonuc;
end $$;
revoke all on function public.yedek_geri_yukle(jsonb) from public, anon;
grant execute on function public.yedek_geri_yukle(jsonb) to authenticated;
