-- Kullanıcınızı oluşturduktan SONRA, e-postanızı yazıp çalıştırın.
insert into public.sahip (user_id)
select id from auth.users where email = 'SIZIN_EPOSTANIZ@ornek.com'
on conflict (tek) do update set user_id = excluded.user_id;

-- Sonuçta 1 satır görmelisiniz. Boşsa e-posta yanlış yazılmıştır.
select u.email from public.sahip s join auth.users u on u.id = s.user_id;
