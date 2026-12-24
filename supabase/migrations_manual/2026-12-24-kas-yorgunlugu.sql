-- Kas yorgunluğu: yoklamadaki dinçlik, ruh hali ve küçük gün yerine isteğe bağlı kademe.
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir. Eski sütunlar silinmez.

alter table public.day_checkins add column if not exists soreness smallint null check (soreness between 1 and 5);
alter table public.day_checkins add column if not exists sharp boolean not null default false;

-- Yeni kayıtlar energy ve mood göndermez.
do $$
declare c text;
begin
  for c in
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'day_checkins' and column_name in ('energy', 'mood')
  loop
    execute format('alter table public.day_checkins alter column %I drop not null', c);
  end loop;
end $$;
