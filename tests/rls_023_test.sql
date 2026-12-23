-- Yalnızca yerel test: 023 (yedek al → boş sisteme geri yükle → birebir aynı mı)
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
\set ON_ERROR_STOP on
set role authenticated; set test.uid='11111111-1111-1111-1111-111111111111';
insert into public.santiyeler(ad) values ('Deneme A'),('Deneme B');
insert into public.cariler(ad, tur, varsayilan_santiye_id) select 'Deneme Usta','taseron', id from public.santiyeler where ad='Deneme A';
insert into public.cariler(ad, tur) values ('Deneme Alıcı','musteri');
create temp view kim as select (select id from public.santiyeler where ad='Deneme A') s, (select id from public.cariler where ad='Deneme Usta') c, (select id from public.cariler where ad='Deneme Alıcı') m;
insert into public.hesaplar(banka,banka_turu,tur,segment,ad,kesim_gunu,baslangic_donem) values ('Deneme','ozel','kart','ticari','Kart',5,'2026-01');
insert into public.islemler(hesap_id,tarih,alici,tutar,santiye_id,cari_id,cari_tur) select h.id,'2026-11-01','Satıcı',10.1,s,c,'odeme' from public.hesaplar h, kim;
insert into public.para_hareketleri(tarih,tutar,kim,nasil,kime,ne_icin,santiye_id,cari_id,cari_yon) select '2026-11-02',250.55,'germba','havale','satici','diger',s,c,'odeme' from kim;
insert into public.hakedisler(santiye_id,cari_id,tarih,kalem,birim,metraj,birim_fiyat,teminat_orani) select s,c,'2026-11-03','Kalıp','m2',12.5,100.4,5 from kim;
insert into public.bordro(santiye_id,cari_id,ay,ad,asgari_tutar,durum,odeme_tarihi) select s,c,'2026-11','Deneme İşçi',1000,'odendi','2026-11-30' from kim;
insert into public.cekler(yon,santiye_id,cari_id,tutar,tarih,vade) select 'verilen',s,c,300,'2026-11-05','2027-01-05' from kim;
insert into public.daireler(santiye_id,daire_no,tur,cari_id,bedel,satis_tarihi) select s,'1','satis',m,5000,'2026-11-06' from kim;
insert into public.taksitler(daire_id,vade,tutar,odendi,odeme_tarihi) select id,'2026-11-20',500,true,'2026-11-20' from public.daireler;
insert into public.tesellum(santiye_id,cari_id,tarih,malzeme,miktar,tutar,cariye_yaz) select s,c,'2026-11-07','Demir',2,700,true from kim;
insert into public.postalar(hesap,klasor,ozet,gonderen_adres,konu,tarih,etiketler) values ('deneme','INBOX','oz1','bilgi@edmbilisim.com.tr','e-Faturanız var - DEN2026000000001 - DENEME BETON','2026-11-08', array['fatura']);
update public.faturalar set tarih='2026-11-08', odenecek=99.9, durum='dosya', santiye_id=(select s from kim), satirlar='[{"ad":"C30","miktar":1}]';
insert into public.cari_hareketleri(santiye_id,cari_id,fatura_id,tarih,tur,tutar) select s,c,f.id,'2026-11-08','borc',99.9 from kim, public.faturalar f;
update public.faturalar set durum='islendi';
insert into public.cari_hareketleri(santiye_id,cari_id,tarih,tur,tutar,kategori) select s,c,'2026-10-08','borc',5,'Yakıt' from kim;
insert into public.ayarlar(anahtar,deger) values ('sirket_vkn','"1111111111"');
insert into public.butce_kalemleri(santiye_id,tur,kalem,tutar) select s,'gider','Kalıp',9000 from kim;
insert into public.ay_kapanislari(santiye_id,ay) select s,'2026-11' from kim;
reset role;
-- Yedek: sitedeki gibi her tablonun bütün satırları
create temp table yedekler(ad text, y jsonb);
create function pg_temp.yedek_al() returns jsonb language plpgsql as $$ declare t text; r jsonb; s jsonb := '{}'; begin
  for t in select c.table_name from information_schema.columns c join information_schema.tables x using (table_schema, table_name) where c.table_schema='public' and c.column_name='user_id' and x.table_type='BASE TABLE' and c.table_name not in ('sahip','islem_gunlugu','sohbet_mesajlari','bildirim_kaydi') order by 1 loop
    execute format('select coalesce(jsonb_agg(to_jsonb(q) order by q.id), ''[]'') from public.%I q', t) into r; s := s || jsonb_build_object(t, r); end loop; return s; end $$;
insert into yedekler select 'once', pg_temp.yedek_al(); grant select on yedekler to authenticated;
-- Sistemi boşalt
do $$ declare t text; begin select string_agg('public.'||key, ', ') into t from yedekler, jsonb_each(y); execute 'truncate '||t||' cascade'; end $$;
set role authenticated;
\echo '--- ikinci kez: geri yükleme sonucu, sonra tekrar yükleme (0 satır eklemeli)'
select public.yedek_geri_yukle(y) - 'x' is not null as yuklendi from yedekler;
select (select sum(value::int) from jsonb_each_text(public.yedek_geri_yukle(y))) as ikinci_yukleme from yedekler;
reset role;
insert into yedekler select 'sonra', pg_temp.yedek_al();
select e.key as tablo, jsonb_array_length(e.value) as once, jsonb_array_length(s.y->e.key) as sonra, (e.value = s.y->e.key) as birebir
  from yedekler o, yedekler s, jsonb_each(o.y) e where o.ad='once' and s.ad='sonra' and (jsonb_array_length(e.value) > 0 or e.value <> s.y->e.key) order by 1;
do $$ begin if (select y from yedekler where ad='once') is distinct from (select y from yedekler where ad='sonra') then raise exception 'KALDI: geri yüklenen veri yedekle aynı değil'; end if; end $$;
\set ON_ERROR_STOP off
\echo '--- bozuk yedek: hata beklenir ve hiçbir satır yazılmaz'
delete from public.ay_kapanislari; delete from public.butce_kalemleri;
set role authenticated;
select public.yedek_geri_yukle(jsonb_set(y, '{ay_kapanislari,0,santiye_id}', '"99999999-9999-9999-9999-999999999999"')) from yedekler where ad='once';
select 'yazılmadı' as hal, count(*) as satir from public.butce_kalemleri;
set role anon;
\echo '--- oturumsuz: izin hatası beklenir'
select public.yedek_geri_yukle('{}');
reset role;
