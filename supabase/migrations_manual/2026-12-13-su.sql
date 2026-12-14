-- Su takibi (Yemek sayfasındaki "Su" kartı ve Gün sayfasındaki su satırı).
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir. Aynısı schema.sql sonunda da var.

-- water_logs: o gün içilen her bir ekleme (mL). Günün toplamı = o günün satırlarının toplamı. Yalnızca içecekten gelen su.
create table if not exists public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  ml integer not null check (ml > 0 and ml <= 3000),
  created_at timestamptz default now()
);
create index if not exists water_logs_user_date on public.water_logs (user_id, date);
grant select, insert, update, delete on public.water_logs to authenticated;
alter table public.water_logs enable row level security;
drop policy if exists "water_logs_kendi_satirlari" on public.water_logs;
create policy "water_logs_kendi_satirlari" on public.water_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
