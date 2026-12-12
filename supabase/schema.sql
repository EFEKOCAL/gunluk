-- Günlük uygulaması veritabanı şeması.
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir.
-- weights: kullanıcının günlük kilo kayıtları (günde en fazla bir kayıt).
-- RLS açık: her kullanıcı yalnızca kendi satırlarını görebilir ve değiştirebilir.

create table if not exists public.weights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  kg numeric(5,2) not null check (kg > 20 and kg < 400),
  note text,
  created_at timestamptz default now(),
  unique (user_id, date)
);

-- Proje "yeni tablolara API erişimi otomatik verilsin" kapalı açıldığı için erişim açıkça verilir.
-- Yalnızca giriş yapmış kullanıcılara; hangi satırları görecekleri aşağıdaki RLS politikasıyla sınırlı.
grant select, insert, update, delete on public.weights to authenticated;

alter table public.weights enable row level security;

drop policy if exists "weights_kendi_satirlari" on public.weights;
create policy "weights_kendi_satirlari" on public.weights
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- profiles: kullanıcı başına tek satır; boy, doğum tarihi, cinsiyet, hedef kilo, ölçüm günü.
-- measure_weekday: 1 = Pazartesi … 7 = Pazar.
create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  height_cm numeric(4,1) check (height_cm between 100 and 250),
  birth_date date,
  sex text check (sex in ('erkek','kadin')),
  goal_kg numeric(5,2) check (goal_kg > 20 and goal_kg < 400),
  measure_weekday smallint not null default 1 check (measure_weekday between 1 and 7),
  updated_at timestamptz default now()
);

-- measurements: vücut ölçüleri (cm); günde en fazla bir kayıt.
create table if not exists public.measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  waist_cm numeric(4,1) check (waist_cm between 10 and 250),
  neck_cm numeric(4,1) check (neck_cm between 10 and 250),
  hip_cm numeric(4,1) check (hip_cm between 10 and 250),
  chest_cm numeric(4,1) check (chest_cm between 10 and 250),
  arm_cm numeric(4,1) check (arm_cm between 10 and 250),
  thigh_cm numeric(4,1) check (thigh_cm between 10 and 250),
  note text,
  created_at timestamptz default now(),
  unique (user_id, date)
);

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.measurements to authenticated;

alter table public.profiles enable row level security;
alter table public.measurements enable row level security;

drop policy if exists "profiles_kendi_satiri" on public.profiles;
create policy "profiles_kendi_satiri" on public.profiles
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "measurements_kendi_satirlari" on public.measurements;
create policy "measurements_kendi_satirlari" on public.measurements
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
