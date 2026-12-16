-- Yalnızca yerel test: 013 (3. aşama: masraf listesi alanları, banka → cari, tesellüm, yapı denetim, ortaklık, sözleşme, sabit ödemeler), tetikleyiciler ve satır güvenliği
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
\i supabase/migrations/008_faturalar.sql
\i supabase/migrations/009_puantaj_yemek.sql
\i supabase/migrations/010_posta_gmail.sql
\i supabase/migrations/011_asama1.sql
\i supabase/migrations/012_asama2.sql
\i supabase/migrations/013_asama3.sql
\echo '--- ikinci kez çalıştırmak zararsız'
\i supabase/migrations/013_asama3.sql
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Belen'),('Doku');
insert into public.cariler(ad, tur) values ('Beton Firması','tedarikci'),('Yapı Denetim A','tedarikci'),('Elektrik Kurumu','diger'),('Ortak S','ortak');
\echo '--- masraf alanları: slip, %20, akaryakıt litre ve plaka'
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,kategori,fatura_turu,kdv_orani,litre,plaka) select s.id,c.id,'2026-12-05','pesin',1200,'Yakıt','slip',20,30.5,'31ABC123' from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Beton Firması';
select tutar, kdv_orani, litre, plaka from public.cari_hareketleri;
\echo '--- banka hareketi cari seçilince ödeme yazar, kaldırılınca siler'
insert into public.para_hareketleri(tarih,tutar,kim,nasil,kime,ne_icin,taraf) values ('2026-12-10',45000,'germba','eft','satici','germba_alim','BETON FIRMASI');
update public.para_hareketleri set santiye_id=(select id from public.santiyeler where ad='Belen'), cari_id=(select id from public.cariler where ad='Beton Firması'), cari_yon='odeme', cari_odeyen='Alim GEÇMEN';
select tur, tutar, odeme_turu, odeyen, aciklama from public.cari_hareketleri where kaynak like 'banka:%';
update public.para_hareketleri set cari_yok=true;
select count(*) banka_satiri from public.cari_hareketleri where kaynak like 'banka:%';
\echo '--- tesellüm: cariye_yaz ise borç, fatura bağlanınca kalkar'
insert into public.tesellum(santiye_id,cari_id,tarih,malzeme,miktar,birim,birim_fiyat,tutar,irsaliye_no,cariye_yaz) select s.id,c.id,'2026-12-11','C30 beton',40,'m3',2500,100000,'IRS-1',true from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Beton Firması';
select tur, tutar, kategori, aciklama from public.cari_hareketleri where kaynak like 'tesellum:%';
insert into public.faturalar(yon,fatura_no,tarih,toplam,cari_id) select 'gelen','F1','2026-12-12',100000,id from public.cariler where ad='Beton Firması';
update public.tesellum set fatura_id=(select id from public.faturalar);
select count(*) tesellum_satiri from public.cari_hareketleri where kaynak like 'tesellum:%';
\echo '--- yapı denetim: sözleşme borç, ödeme gayri resmi'
insert into public.yapi_denetim(santiye_id,cari_id,kayit_turu,yibf_no,tutar,tarih) select s.id,c.id,'sozlesme','123456',300000,'2026-09-01' from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Yapı Denetim A';
insert into public.yapi_denetim(santiye_id,cari_id,kayit_turu,tutar,tarih,odeyen,fatura_turu,odeme_turu) select s.id,c.id,'odeme',50000,'2026-10-01','Alim GEÇMEN','gayri_resmi','nakit' from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Yapı Denetim A';
select tur, tutar, kategori, odeyen, fatura_turu from public.cari_hareketleri where kaynak like 'yd:%' order by tur;
\echo '--- ortaklık: aynı ortak iki kez eklenemez (hata beklenir)'
insert into public.ortaklik(santiye_id,cari_id,pay) select s.id,c.id,40 from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Ortak S';
\set ON_ERROR_STOP off
insert into public.ortaklik(santiye_id,cari_id,pay) select s.id,c.id,10 from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Ortak S';
\set ON_ERROR_STOP on
\echo '--- sözleşme'
insert into public.sozlesmeler(santiye_id,cari_id,baslik,tarih,bedel) select s.id,c.id,'Beton tedarik','2026-08-01',2000000 from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Beton Firması';
select baslik, bedel, durum from public.sozlesmeler;
\echo '--- sabit ödeme: ödenince peşin gider (Elektrik ve su)'
insert into public.abonelikler(santiye_id,cari_id,tur,ad,son_odeme_gunu,tahmini_tutar) select s.id,c.id,'elektrik','Belen şantiye elektriği',20,4000 from public.santiyeler s, public.cariler c where s.ad='Belen' and c.ad='Elektrik Kurumu';
insert into public.abonelik_odemeleri(abonelik_id,donem,son_odeme,tutar) select id,'2026-12','2026-12-20',4210 from public.abonelikler;
select count(*) odenmeden from public.cari_hareketleri where kaynak like 'abonelik:%';
update public.abonelik_odemeleri set odendi=true, odeme_tarihi='2026-12-18', odeme_turu='eft';
select tur, tutar, kategori, fatura_turu, aciklama from public.cari_hareketleri where kaynak like 'abonelik:%';
\echo '--- ek hesap kullanımına şantiye'
insert into public.hesaplar(banka,banka_turu,tur,segment,ad) values ('Banka A','kamu','kmh','ticari','Ek hesap');
insert into public.kmh_hareketleri(hesap_id,tarih,tip,tutar,santiye_id,neden) select h.id,'2026-12-01','kullanim',80000,s.id,'Demir için' from public.hesaplar h, public.santiyeler s where s.ad='Belen';
select tip, tutar, neden from public.kmh_hareketleri;
\echo '--- hatalar beklenir: ödendi tarihsiz; KDV %18 yok; pay 0'
\set ON_ERROR_STOP off
update public.abonelik_odemeleri set odeme_tarihi=null;
update public.cari_hareketleri set kdv_orani=18 where kdv_orani=20;
update public.ortaklik set pay=0;
\echo '--- yabancı kullanıcı hiçbir şey görmez ve yazamaz'
set test.uid='22222222-2222-2222-2222-222222222222';
select (select count(*) from public.tesellum) t, (select count(*) from public.yapi_denetim) y, (select count(*) from public.ortaklik) o, (select count(*) from public.sozlesmeler) s, (select count(*) from public.abonelikler) a, (select count(*) from public.abonelik_odemeleri) ao;
insert into public.abonelikler(tur,ad) values ('su','x');
reset role;
