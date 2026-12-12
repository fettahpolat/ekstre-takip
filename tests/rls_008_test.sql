-- Yalnızca yerel test: 008 (faturalar) geçişi, EDM postasından fatura açma tetikleyicisi ve satır güvenliği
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
\i supabase/migrations/003_sohbet.sql
\i supabase/migrations/004_santiye.sql
\i supabase/migrations/005_santiye_kart.sql
\i supabase/migrations/006_posta.sql
\i supabase/migrations/007_asistan.sql
-- 008'den ÖNCE gelmiş postalar (geçmiş): geçiş bunlardan fatura açmalı
insert into public.postalar(user_id,hesap,klasor,ozet,tarih,gonderen_adres,konu,onizleme,ekler) values
 ('11111111-1111-1111-1111-111111111111','info@x','INBOX','a1','2026-12-08 21:30+00','edmbilisim@f1.edmbilisim.com','e-Faturanız var - ABC2026000000239 - ÖRNEK AĞIR',
  'Mobil / web görüntüleme için tıklayın. [https://view.edmbilisim.com.tr/fatura/ViewInvoice/12345678901/bdcdb94a-12ba-4712-af6d-5a2d60a93705/efatura] --> e-Fatura Sayın İlgili,','[]'),
 ('11111111-1111-1111-1111-111111111111','info@x','INBOX','a2','2026-09-21 10:00+03','edmbilisim@f1.edmbilisim.com','e-Fatura - ÖRNEK İNŞAAT LTD.. - GIE2026000000002',
  'Mobil [https://view.edmbilisim.com.tr/fatura/ViewInvoice/1111111111/fef78de5-8894-4973-ba4d-e8bf25d7d387/efatura] --> e-Fatura Sayın DENEME BETON A.Ş., ÖRNEK İNŞAAT',
  '[{"ad":"2222222222_DENEME BETON A.Ş._GIE2026000000002.pdf","belge_id":null},{"ad":"2222222222_DENEME BETON A.Ş._GIE2026000000002.zip","belge_id":null}]'),
 ('11111111-1111-1111-1111-111111111111','info@x','INBOX','a3','2026-08-11 10:00+03','edmbilisim@f1.edmbilisim.com','E-Fatura Yanıtı - ÖRNEK - CIG2026000000005','x','[]'),
 ('11111111-1111-1111-1111-111111111111','info@x','INBOX','a4','2026-08-11 10:00+03','sahte@edmbilisim.com.kotu.net','e-Faturanız var - XYZ2026000000001 - SAHTE','x','[]');
\i supabase/migrations/008_faturalar.sql
\i supabase/migrations/008_faturalar.sql
\echo '--- beklenen: 2 satır (gelen ABC... 12345678901 ÖRNEK AĞIR 2026-12-09, giden GIE... 2222222222 DENEME BETON A.Ş.)'
select yon, fatura_no, karsi_vkn, karsi_unvan, bildirim_tarihi, ettn is not null as ettn_var, durum from public.faturalar order by yon;
-- tetikleyici: yeni EDM postası
insert into public.postalar(user_id,hesap,klasor,ozet,tarih,gonderen_adres,konu,onizleme) values
 ('11111111-1111-1111-1111-111111111111','info@x','INBOX','a5','2026-12-10 09:00+03','edmbilisim@f1.edmbilisim.com','e-Faturanız var - P012026006205609 - Türk Telekom A.S',
  '[https://view.edmbilisim.com.tr/fatura/ViewInvoice/1234567890/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee/efatura]');
-- aynı fatura ikinci postayla gelirse yeni satır açılmaz
insert into public.postalar(user_id,hesap,klasor,ozet,tarih,gonderen_adres,konu,onizleme) values
 ('11111111-1111-1111-1111-111111111111','info@x','INBOX','a6','2026-12-10 09:05+03','edmbilisim@f1.edmbilisim.com','e-Faturanız var - P012026006205609 - Türk Telekom A.S','');
\echo '--- sirket_vkn "1111111111"'
select deger from public.ayarlar where anahtar='sirket_vkn';
\echo '--- beklenen: 3'
select count(*) from public.faturalar;
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
\echo '--- sahip görür: 3'
select count(*) from public.faturalar;
insert into public.santiyeler(ad) values ('Ş1'); insert into public.cariler(ad,vkn) values ('Türk Telekom','1234567890');
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,fatura_id) select s.id,c.id,'2026-12-01','borc',100.50,f.id from public.santiyeler s, public.cariler c, public.faturalar f where f.fatura_no='P012026006205609';
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) select s.id,c.id,'2026-12-02','satis',50 from public.santiyeler s, public.cariler c;
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) select s.id,c.id,'2026-12-03','tahsilat',50 from public.santiyeler s, public.cariler c;
\echo '--- HATA beklenir: gecersiz tur'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar) select s.id,c.id,'2026-12-03','bilmem',5 from public.santiyeler s, public.cariler c;
update public.faturalar set durum='islendi', odenecek=100.50 where fatura_no='P012026006205609';
\echo '--- HATA beklenir: gecersiz durum'
update public.faturalar set durum='x';
\echo '--- HATA beklenir: tetikleyici fonksiyonu elle cagrilamaz'
select public.edm_fatura_ac(p) from public.postalar p limit 1;
\echo '--- hareket silinince fatura dosya durumuna döner: dosya'
delete from public.cari_hareketleri where fatura_id is not null;
select durum from public.faturalar where fatura_no='P012026006205609';
insert into public.belgeler(yol,ad,ozet,belge_turu) values ('u/2026/11/x-f.pdf','f.pdf','o1','fatura');
set test.uid='22222222-2222-2222-2222-222222222222';
\echo '--- yabanci 0'
select count(*) from public.faturalar;
reset role;
\echo '--- anon erisimi yok'
set role anon; select count(*) from public.faturalar;
