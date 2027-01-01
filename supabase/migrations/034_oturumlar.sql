-- 034: Açık oturumlar. 033'ten sonra, bir kez çalıştırın. Veri silmez; ikinci kez çalıştırmak zararsızdır.
-- auth.sessions siteye açılmaz; sahip yalnız kendi oturumlarını bu üç fonksiyonla görür ve kapatır.
create or replace function public.oturumlarim()
returns table (id uuid, giris timestamptz, son timestamptz, cihaz text, ip text, bu boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.created_at, greatest(s.created_at, s.refreshed_at at time zone 'UTC'), left(s.user_agent, 300), host(s.ip),
         coalesce(s.id::text = auth.jwt() ->> 'session_id', false)
  from auth.sessions s
  where s.user_id = auth.uid() and public.sahip_mi() and (s.not_after is null or s.not_after > now())
  order by 6 desc, 3 desc
$$;

create or replace function public.oturum_kapat(p_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if auth.uid() is null or not public.sahip_mi() then raise exception 'Yetkiniz yok.'; end if;
  delete from auth.sessions where id = p_id and user_id = auth.uid();
  get diagnostics n = row_count;
  return n;
end $$;

-- Bu cihazın oturumu belli değilse hiçbirini kapatmaz
create or replace function public.diger_oturumlari_kapat()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; v_bu text := auth.jwt() ->> 'session_id';
begin
  if auth.uid() is null or not public.sahip_mi() then raise exception 'Yetkiniz yok.'; end if;
  if v_bu is null then raise exception 'Bu cihazın oturumu okunamadı; çıkıp yeniden girin.'; end if;
  delete from auth.sessions where user_id = auth.uid() and id::text <> v_bu;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.oturumlarim(), public.oturum_kapat(uuid), public.diger_oturumlari_kapat() from public, anon;
grant execute on function public.oturumlarim(), public.oturum_kapat(uuid), public.diger_oturumlari_kapat() to authenticated;
