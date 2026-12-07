-- Yalnızca yerel test: Supabase'in auth ve storage yapısının taklidi (002 geçişi)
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
\echo '--- 002 ikinci kez calisabilmeli (veri silmez)'
\i supabase/migrations/002_cekirdek.sql
\echo '--- sahip: kart, hareket, belge, gelen kutusu ekler'
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.hesaplar(id,banka,banka_turu,tur,segment,ad,kesim_gunu) values ('aaaaaaaa-0000-0000-0000-000000000001','Garanti','ozel','kart','bireysel','Bonus',5);
insert into public.belgeler(id,yol,ad,tur,boyut,ozet) values ('bbbbbbbb-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111/2026/11/abc-dekont.pdf','dekont.pdf','application/pdf',1000,'abc');
insert into public.para_hareketleri(id,kayit_no,tarih,tutar,kim,nasil,kime,ne_icin,hesap_id,belge_id) values ('cccccccc-0000-0000-0000-000000000001','W-1','2026-11-10',20000,'sahip','havale','kart','kart_borcu','aaaaaaaa-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000001');
insert into public.gelen_kutusu(yontem,tur,durum,hareket_id) values ('bilgisayar','dosya','islendi','cccccccc-0000-0000-0000-000000000001');
\echo '--- gelen kutusu: taslak (jsonb) saklanir; gecersiz durum ve tur reddedilir; ayni ozetli satirlar olabilir (mukerrer dosya)'
insert into public.gelen_kutusu(yontem,tur,durum,neden,taslak,ozet) values ('excel','satir','mukerrer','Satir 4: ayni gun ve tutar','{"tutar":20000,"kim":"sahip"}','ozet-1');
select taslak->>'tutar' as taslak_tutar from public.gelen_kutusu where ozet='ozet-1';
\echo '--- HATA beklenir: gecersiz durum'
insert into public.gelen_kutusu(yontem,tur,durum) values ('excel','satir','bilinmeyen');
\echo '--- HATA beklenir: gecersiz tur'
insert into public.gelen_kutusu(yontem,tur,durum) values ('excel','resim','islendi');
\echo '--- ayni ozet ikinci satir olarak girilebilir (mukerrer kaydi)'
insert into public.gelen_kutusu(yontem,tur,durum,ozet) values ('excel','satir','ilgisiz','ozet-1');
select count(*) as hareket from public.para_hareketleri;
\echo '--- HATA beklenir: kart borcuna ama kart yok'
insert into public.para_hareketleri(tarih,tutar,kim,nasil,kime,ne_icin) values ('2026-11-10',5,'siz','havale','kart','kart_borcu');
\echo '--- HATA beklenir: tutar 0'
insert into public.para_hareketleri(tarih,tutar,kim,nasil,kime,ne_icin) values ('2026-11-10',0,'siz','havale','satici','germba_alim');
\echo '--- HATA beklenir: ayni kayit_no'
insert into public.para_hareketleri(kayit_no,tarih,tutar,kim,nasil,kime,ne_icin) values ('W-1','2026-11-10',5,'siz','havale','satici','germba_alim');
\echo '--- HATA beklenir: kendinden kendine'
insert into public.para_hareketleri(tarih,tutar,kim,nasil,kime,ne_icin) values ('2026-11-10',5,'siz','havale','siz','kisisel');
\echo '--- HATA beklenir: gecersiz saat'
insert into public.para_hareketleri(tarih,saat,tutar,kim,nasil,kime,ne_icin) values ('2026-11-10','25:00',5,'siz','havale','satici','germba_alim');
\echo '--- HATA beklenir: hareketi olan kart silinemez'
delete from public.hesaplar where id='aaaaaaaa-0000-0000-0000-000000000001';
\echo '--- belge silinince hareket ve gelen kutusu kalir, baglanti null'
delete from public.belgeler;
select belge_id is null as belge_baglantisi_koptu from public.para_hareketleri;
\echo '--- limit grubu: kart gruba baglanir, grup silinince kartin grup_id bos kalir'
insert into public.limit_gruplari(id,banka,ad) values ('dddddddd-0000-0000-0000-000000000001','Garanti','Ortak');
insert into public.limit_gecmisi(grup_id,baslangic,limit_tutari) values ('dddddddd-0000-0000-0000-000000000001','2026-01-01',90000);
update public.hesaplar set grup_id='dddddddd-0000-0000-0000-000000000001';
\echo '--- HATA beklenir: ayni gruba ayni tarihli ikinci limit'
insert into public.limit_gecmisi(grup_id,baslangic,limit_tutari) values ('dddddddd-0000-0000-0000-000000000001','2026-01-01',1);
delete from public.limit_gruplari;
select grup_id is null as grup_bos, (select count(*) from public.limit_gecmisi) as gecmis from public.hesaplar;
\echo '--- sahip gecerli sahip degeri'
insert into public.islemler(hesap_id,tarih,alici,tutar,sahip) values ('aaaaaaaa-0000-0000-0000-000000000001','2026-11-02','Market',10,'germba');
\echo '--- HATA beklenir: gecersiz sahip degeri'
insert into public.islemler(hesap_id,tarih,alici,tutar,sahip) values ('aaaaaaaa-0000-0000-0000-000000000001','2026-11-02','Market',10,'baskasi');
\echo '--- dosya kovasi: kendi klasorune yazar, baska klasore yazamaz'
insert into storage.objects(bucket_id,name) values ('belgeler','11111111-1111-1111-1111-111111111111/2026/11/a.pdf');
insert into storage.objects(bucket_id,name) values ('belgeler','22222222-2222-2222-2222-222222222222/2026/11/a.pdf');
select count(*) as dosya from storage.objects;
\echo '--- yabanci: hicbir sey goremez ve ekleyemez'
set test.uid='22222222-2222-2222-2222-222222222222';
select (select count(*) from public.para_hareketleri) as hareket, (select count(*) from public.gelen_kutusu) as kutu, (select count(*) from public.belgeler) as belge, (select count(*) from storage.objects) as dosya;
insert into public.para_hareketleri(tarih,tutar,kim,nasil,kime,ne_icin) values ('2026-11-10',5,'siz','havale','satici','germba_alim');
insert into storage.objects(bucket_id,name) values ('belgeler','22222222-2222-2222-2222-222222222222/2026/11/x.pdf');
\echo '--- anonim erisemez'
set role anon; set test.uid='';
select count(*) from public.para_hareketleri;
select count(*) from public.gelen_kutusu;
reset role; \echo '--- bitti'
