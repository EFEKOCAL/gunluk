-- Takvim: saatli ya da saatsiz etkinlikler (Takvim sayfası).
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir.

-- calendar_events: etkinlik başına bir satır. Saat yoksa bütün gün sayılır.
--   kind  uygulamadaki tür anahtarı (sinav, butunleme, kisisel); yeni tür eklemek şema değişikliği istemez
--   off   girilmeyecek / iptal: takvimde soluk ve kesik çizgili durur
create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  start_time time,
  end_time time,
  title text not null check (length(btrim(title)) between 1 and 200),
  kind text not null default 'kisisel' check (length(kind) between 1 and 40),
  place text check (length(place) <= 200),
  note text check (length(note) <= 2000),
  off boolean not null default false,
  created_at timestamptz default now(),
  check (end_time is null or (start_time is not null and end_time > start_time))
);
create index if not exists calendar_events_user_date on public.calendar_events (user_id, date);
revoke all on public.calendar_events from anon;
grant select, insert, update, delete on public.calendar_events to authenticated;
alter table public.calendar_events enable row level security;
drop policy if exists "calendar_events_kendi_satirlari" on public.calendar_events;
create policy "calendar_events_kendi_satirlari" on public.calendar_events
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
