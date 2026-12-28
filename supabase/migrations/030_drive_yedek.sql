-- 030: Google Drive eşitlemesi. Hangi tablonun değiştiğini satırları indirmeden söyler; yalnız "yedek" fonksiyonu çağırır.
-- Veriye dokunmaz, ikinci kez çalıştırılabilir.
create or replace function public.yedek_izleri(sahip_id uuid, tablolar text[]) returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare t text; iz text; adet bigint; sonuc jsonb := '{}'::jsonb;
begin
  foreach t in array tablolar loop
    if to_regclass('public.' || quote_ident(t)) is null then continue; end if;
    -- Kendiliğinden yenilenen ayarlar (posta taraması, bu yedeğin kendi tarihi) değişiklik sayılmaz
    execute format('select md5(coalesce(string_agg(md5(x::text), '''' order by x.id), '''')), count(*) from public.%I x where x.user_id = $1 %s', t,
      case when t = 'ayarlar' then 'and x.anahtar not like ''posta_durum%'' and x.anahtar not in (''posta_gecmis'', ''asistan_kullanim'', ''son_yedek'', ''drive_yedek_durum'')' else '' end)
      into iz, adet using sahip_id;
    sonuc := sonuc || jsonb_build_object(t, jsonb_build_object('iz', iz, 'adet', adet));
  end loop;
  return sonuc;
end $$;
revoke all on function public.yedek_izleri(uuid, text[]) from public, anon, authenticated;
grant execute on function public.yedek_izleri(uuid, text[]) to service_role;
