-- Yalnızca yerel test: 029 (şirketler)
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(n text) returns text[] language sql immutable as $$ select (string_to_array(n,'/'))[1:cardinality(string_to_array(n,'/'))-1] $$;
grant usage on schema auth, public, storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
grant execute on function auth.uid() to anon, authenticated;
\i supabase/schema.sql
insert into auth.users values ('11111111-1111-1111-1111-111111111111','SIZIN_EPOSTANIZ@ornek.com'),('22222222-2222-2222-2222-222222222222','yabanci@x.com');
\i supabase/sahip.sql
\i supabase/migrations/002_cekirdek.sql
\i supabase/migrations/002_cekirdek.sql
\i supabase/migrations/003_sohbet.sql
\i supabase/migrations/004_santiye.sql
\i supabase/migrations/005_santiye_kart.sql
\i supabase/migrations/006_posta.sql
\i supabase/migrations/007_asistan.sql
\i supabase/migrations/008_faturalar.sql
\i supabase/migrations/009_puantaj_yemek.sql
\i supabase/migrations/010_posta_gmail.sql
\i supabase/migrations/011_asama1.sql
\i supabase/migrations/012_asama2.sql
\i supabase/migrations/013_asama3.sql
\i supabase/migrations/014_arsiv.sql
\i supabase/migrations/015_cari_kart.sql
\i supabase/migrations/016_cari_defter.sql
\i supabase/migrations/017_posta_kutu.sql
\i supabase/migrations/018_santiye_sgk.sql
\i supabase/migrations/019_yonetim.sql
\i supabase/migrations/020_fatura_derin.sql
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/020_fatura_derin.sql
\i supabase/migrations/022_fatura_tek.sql
\i supabase/migrations/022_fatura_tek.sql
\i supabase/migrations/023_yedek.sql
\i supabase/migrations/023_yedek.sql
\i supabase/migrations/024_irsaliye.sql
\i supabase/migrations/024_irsaliye.sql
\i supabase/migrations/025_silinenler.sql
\i supabase/migrations/025_silinenler.sql
\i supabase/migrations/026_is_belgesi.sql
\i supabase/migrations/026_is_belgesi.sql
\i supabase/migrations/027_personel.sql
\i supabase/migrations/027_personel.sql
\i supabase/migrations/028_alt_taseron.sql
\i supabase/migrations/028_alt_taseron.sql
\echo '--- 029 öncesi kayıtlar (bir kez işlenmiş, ayı kapanmış)'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into santiyeler(id,ad) values ('a0000000-0000-0000-0000-000000000001','Deneme');
insert into cariler(id,ad,tur) values ('c0000000-0000-0000-0000-000000000001','Taşeron','taseron');
insert into hakedisler(santiye_id,cari_id,tarih,kalem,metraj,birim,birim_fiyat) values ('a0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','2025-12-02','Kaba sıva',100,'m2',150);
insert into ay_kapanislari(santiye_id,ay) values ('a0000000-0000-0000-0000-000000000001','2025-12');
reset role;
create temp table once as select (select count(*) from islem_gunlugu) g, (select md5(string_agg(h::text,'|' order by id)) from cari_hareketleri h) c;
\i supabase/migrations/029_sirket.sql
\i supabase/migrations/029_sirket.sql
do $$ declare s uuid; b uuid := 'b0000000-0000-0000-0000-000000000002'; n int; y jsonb; begin
  select id into strict s from sirketler where varsayilan and ad = 'Germba İnşaat';
  assert (select count(*) from islem_gunlugu) = (select g from once), 'göç işlem günlüğüne satır yazdı';
  assert (select bool_and(sirket_id = s) from cari_hareketleri), 'eski kayıt varsayılan şirkete yazılmadı';
  assert (select md5(string_agg((to_jsonb(h) - 'sirket_id')::text,'|' order by id)) from cari_hareketleri h) is not null;
  perform set_config('role', 'authenticated', true); perform set_config('test.uid', '11111111-1111-1111-1111-111111111111', true);
  insert into sirketler(id, ad) values (b, 'İkinci Şirket');
  -- aynı ad iki şirkette olur, aynı şirkette olmaz
  insert into santiyeler(id, ad, sirket_id) values ('a0000000-0000-0000-0000-000000000002', 'Deneme', b);
  insert into cariler(id, ad, tur, sirket_id) values ('c0000000-0000-0000-0000-000000000002', 'Taşeron', 'taseron', b);
  begin insert into cariler(ad, sirket_id) values ('Taşeron', b); raise exception 'olmadi'; exception when unique_violation then null; end;
  -- hakedişin cariye yazdığı satır kendi şirketine gider
  insert into hakedisler(santiye_id, cari_id, tarih, kalem, metraj, birim, birim_fiyat) values ('a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', '2026-01-02', 'Alçı', 10, 'm2', 20);
  assert (select sum(tutar) from cari_hareketleri where sirket_id = b) = 200, 'tetikleyici satırı yanlış şirkette';
  assert (select sum(tutar) from cari_hareketleri where sirket_id = s) = 15000, 'ilk şirketin toplamı değişti';
  -- iki şirket karışmaz
  begin insert into cari_hareketleri(santiye_id, cari_id, tarih, tur, tutar) values ('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', '2026-01-03', 'odeme', 1); raise exception 'olmadi';
    exception when raise_exception then assert sqlerrm like '%başka bir şirketin%', sqlerrm; end;
  begin update cari_hareketleri set sirket_id = b where sirket_id = s; raise exception 'olmadi'; exception when raise_exception then assert sqlerrm like '%şirketi değiştirilemez%', sqlerrm; end;
  begin update cari_hareketleri set cari_id = 'c0000000-0000-0000-0000-000000000001' where sirket_id = b; raise exception 'olmadi'; exception when raise_exception then assert sqlerrm like '%başka bir şirketin%', sqlerrm; end;
  -- şirketi yazılmadan gelen kayıt varsayılana
  insert into postalar(hesap, klasor, ozet) values ('deneme', 'INBOX', 'x1');
  assert (select sirket_id from postalar where ozet = 'x1') = s, 'posta varsayılan şirkete yazılmadı';
  -- silinen kayıt kendi şirketinin günlüğünde, geri gelince yine kendi şirketinde
  delete from hakedisler where sirket_id = b;
  assert (select count(*) from islem_gunlugu where islem = 'sil' and tablo = 'hakedisler' and sirket_id = b) = 1, 'günlükte şirket yok';
  perform silineni_getir((select id from islem_gunlugu where islem = 'sil' and tablo = 'hakedisler' and sirket_id = b));
  assert (select sum(tutar) from cari_hareketleri where sirket_id = b) = 200, 'geri getirilen satır yanlış';
  -- şirket silinemez, varsayılan yapılamaz
  begin delete from sirketler where id = b; raise exception 'olmadi'; exception when insufficient_privilege then null; end;
  begin update sirketler set varsayilan = true where id = b; raise exception 'olmadi'; exception when insufficient_privilege then null; end;
  update sirketler set ad = 'İkinci Şirket Ltd.' where id = b;
  -- başka hesaptan alınmış yedek: varsayılan şirketin kimliği farklı, yine de buradaki şirkete yazılır
  y := jsonb_build_object('sirketler', jsonb_build_array(jsonb_build_object('id','d0000000-0000-0000-0000-000000000009','ad','Germba İnşaat','varsayilan',true)),
    'cariler', jsonb_build_array(jsonb_build_object('id','c0000000-0000-0000-0000-000000000077','ad','Yedekten','sirket_id','d0000000-0000-0000-0000-000000000009')));
  perform yedek_geri_yukle(y);
  assert (select sirket_id from cariler where ad = 'Yedekten') = s, 'yedek yanlış şirkete';
  -- 029 öncesi yedekte şirket yazmaz
  perform yedek_geri_yukle(jsonb_build_object('cariler', jsonb_build_array(jsonb_build_object('id','c0000000-0000-0000-0000-000000000078','ad','Eski yedekten'))));
  assert (select sirket_id from cariler where ad = 'Eski yedekten') = s, 'eski yedek varsayılana gitmedi';
  perform set_config('test.uid', '22222222-2222-2222-2222-222222222222', true);
  assert (select count(*) from sirketler) = 0 and (select count(*) from cari_hareketleri) = 0, 'yabancı görüyor';
  begin insert into sirketler(ad) values ('Yabancı'); raise exception 'olmadi'; exception when insufficient_privilege then null; end;
  raise notice '029 TAMAM';
end $$;
