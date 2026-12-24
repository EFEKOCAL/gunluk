-- Sabah yoklaması (Gün sayfasındaki "Bugün" kartı).
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir.

-- day_checkins: gün başına bir yoklama. pain: 0 yok, 1 kas hamlığı, 2 keskin ya da eklemde. mode: kullanıcının seçtiği kip.
create table if not exists public.day_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  energy smallint not null check (energy between 1 and 5),
  mood smallint not null check (mood between 1 and 5),
  pain smallint not null default 0 check (pain between 0 and 2),
  mode text null check (mode in ('small','normal')),
  created_at timestamptz default now(),
  unique (user_id, date)
);
grant select, insert, update, delete on public.day_checkins to authenticated;
alter table public.day_checkins enable row level security;
drop policy if exists "day_checkins_kendi_satirlari" on public.day_checkins;
create policy "day_checkins_kendi_satirlari" on public.day_checkins
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
