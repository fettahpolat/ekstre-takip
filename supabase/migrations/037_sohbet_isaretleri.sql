-- 037: Sohbet işaretleri (arşiv, favori, okunmamış) ve yıldızlı mesaj. 036'dan sonra, bir kez çalıştırın. Veri silmez; ikinci kez çalıştırmak zararsızdır.
-- Erişim 003 ve 032'deki yalniz_sahip kurallarıyla sınırlıdır.
alter table public.sohbetler add column if not exists arsiv boolean not null default false;
alter table public.sohbetler add column if not exists favori boolean not null default false;
alter table public.sohbetler add column if not exists okunmamis integer not null default 0;   -- son açılıştan sonra gelen mesaj sayısı; -1: elle "okunmadı" işaretlendi
alter table public.sohbet_mesajlari add column if not exists yildiz boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'sohbetler_okunmamis' and conrelid = 'public.sohbetler'::regclass) then
    alter table public.sohbetler add constraint sohbetler_okunmamis check (okunmamis >= -1);
  end if;
end $$;
create index if not exists sohbet_mesajlari_yildiz on public.sohbet_mesajlari (sira desc) where yildiz;
create index if not exists sohbet_mesajlari_arama_kaydi on public.sohbet_mesajlari (sira desc) where tur = 'arama';
