-- Uyku kaydı (Gün sayfasındaki "Uyku" kartı ve Haftalık özet).
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir.

-- sleep_logs: uyanılan güne ait bir gecelik uyku. date = uyanılan gün; bed_time önceki akşam/gece, wake_time o sabah.
create table if not exists public.sleep_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  bed_time time not null,
  wake_time time not null,
  quality smallint null check (quality between 1 and 5),
  created_at timestamptz default now(),
  unique (user_id, date)
);
grant select, insert, update, delete on public.sleep_logs to authenticated;
alter table public.sleep_logs enable row level security;
drop policy if exists "sleep_logs_kendi_satirlari" on public.sleep_logs;
create policy "sleep_logs_kendi_satirlari" on public.sleep_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
