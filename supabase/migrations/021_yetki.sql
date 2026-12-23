-- 021: Güvenlik. rls_auto_enable() yalnız veritabanının kendi olay tetikleyicisi içindir; site üzerinden çağrılamasın.
-- Yeni tabloda satır güvenliğini kendiliğinden açma davranışı değişmez. İkinci kez çalıştırılabilir; veriye dokunmaz.
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
