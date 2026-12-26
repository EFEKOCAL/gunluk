-- Gym defteri: salonda yazılan hareketler (Spor > Gym defteri). Strava hareket ve set verisini dışarı vermiyor.
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir.

-- gym_workouts: seans başına bir satır. exercises: [{ ad, ana: [bölge], yan: [bölge], sn?: true, setler: [{ kg, tekrar, rpe }] }]
create table if not exists public.gym_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  started_at timestamptz not null default now(),
  exercises jsonb not null default '[]'::jsonb check (jsonb_typeof(exercises) = 'array'),
  created_at timestamptz default now()
);
create index if not exists gym_workouts_user_date on public.gym_workouts (user_id, date);
revoke all on public.gym_workouts from anon;
grant select, insert, update, delete on public.gym_workouts to authenticated;
alter table public.gym_workouts enable row level security;
drop policy if exists "gym_workouts_kendi_satirlari" on public.gym_workouts;
create policy "gym_workouts_kendi_satirlari" on public.gym_workouts
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
