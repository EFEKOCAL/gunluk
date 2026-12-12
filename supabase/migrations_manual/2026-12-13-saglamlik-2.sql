-- Sağlamlık 2: RPC erişimi yalnızca giriş yapmış kullanıcıya + food_usage'da kararlı sıralama.
-- Tekrar çalıştırılabilir (create or replace, revoke/grant idempotent).

revoke all on function public.daily_intake(date, date) from public, anon;
grant execute on function public.daily_intake(date, date) to authenticated;

-- Aynı gün ve aynı created_at için id ile bağ bozulur: "en son miktar" her çalıştırmada aynı kayıttan gelir.
create or replace function public.food_usage(p_days integer)
returns table(food_id uuid, uses integer, last_amount numeric, last_unit_label text, last_used date)
language sql
stable
security invoker
set search_path = public
as $$
  select
    m.food_id,
    count(*)::integer,
    (array_agg(m.amount order by m.date desc, m.created_at desc, m.id desc))[1],
    (array_agg(m.unit_label order by m.date desc, m.created_at desc, m.id desc))[1],
    max(m.date)
  from public.meal_entries m
  where m.food_id is not null
    and m.date >= current_date - p_days
  group by m.food_id;
$$;
revoke all on function public.food_usage(integer) from public, anon;
grant execute on function public.food_usage(integer) to authenticated;

revoke all on function public.strava_status() from public, anon;
grant execute on function public.strava_status() to authenticated;
