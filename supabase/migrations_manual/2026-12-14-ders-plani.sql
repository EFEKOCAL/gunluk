-- Ders planı: Çalışma > Durum sekmesinde dersin sınav tarihi ve hedef saati.
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir.

-- course_plans: ders başına bir satır. course_key = course_id ya da course_title (study_sessions'taki ders anahtarı).
create table if not exists public.course_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  course_key text not null,
  exam_date date,
  target_hours numeric(5,1) check (target_hours > 0),
  updated_at timestamptz default now(),
  unique (user_id, course_key)
);
grant select, insert, update, delete on public.course_plans to authenticated;
alter table public.course_plans enable row level security;
drop policy if exists "course_plans_kendi_satirlari" on public.course_plans;
create policy "course_plans_kendi_satirlari" on public.course_plans
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
