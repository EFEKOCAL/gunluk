-- Gün işaretleri: kullanıcı bir günün yemek kaydını "eksik" diye işaretler; o gün ölçülen harcamaya girmez.
-- food_usage: UTC current_date yerine Europe/Istanbul günü. Tekrar çalıştırılabilir.

create table if not exists public.day_flags (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  incomplete boolean not null default false,
  primary key (user_id, date)
);

grant select, insert, update, delete on public.day_flags to authenticated;

alter table public.day_flags enable row level security;

drop policy if exists "day_flags_kendi_satirlari" on public.day_flags;
create policy "day_flags_kendi_satirlari" on public.day_flags
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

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
    and m.date >= (now() at time zone 'Europe/Istanbul')::date - p_days
  group by m.food_id;
$$;
revoke all on function public.food_usage(integer) from public, anon;
grant execute on function public.food_usage(integer) to authenticated;
