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

-- ---------------------------------------------------------------------------
-- Yemek modülü
-- ---------------------------------------------------------------------------

-- foods: besin tablosu. Değerler 100 g (ya da 100 ml) başınadır.
-- user_id null = herkese açık "yaklaşık" besin (SQL editöründen eklenir); dolu = kullanıcının kendi besini (lakap).
-- portions: [{"ad":"adet","g":50}] (g, ml'lik besinlerde ml demektir).
create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users on delete cascade,
  name text not null,
  unit text not null default 'g' check (unit in ('g','ml')),
  kcal numeric(6,1) not null check (kcal >= 0 and kcal <= 950),
  protein numeric(5,1) not null default 0 check (protein >= 0),
  carb numeric(5,1) not null default 0 check (carb >= 0),
  fat numeric(5,1) not null default 0 check (fat >= 0),
  portions jsonb not null default '[]' check (jsonb_typeof(portions) = 'array'),
  approx boolean not null default false,
  source text,
  created_at timestamptz default now()
);

-- on conflict do nothing ile seed eklenebilsin diye kısmi benzersiz indeksler.
create unique index if not exists foods_user_name on public.foods (user_id, lower(name)) where user_id is not null;
create unique index if not exists foods_global_name on public.foods (lower(name)) where user_id is null;

grant select, insert, update, delete on public.foods to authenticated;
-- Misafir modu (giriş yapmamış kullanıcı) yalnızca herkese açık hazır besin listesini okur; yazamaz.
grant select on public.foods to anon;

alter table public.foods enable row level security;

-- Herkes herkese açık besinleri ve kendi besinlerini görür; yazma yalnızca kendi satırlarına.
drop policy if exists "foods_select" on public.foods;
create policy "foods_select" on public.foods
  for select
  using (user_id = auth.uid() or user_id is null);

drop policy if exists "foods_insert" on public.foods;
create policy "foods_insert" on public.foods
  for insert
  with check (user_id = auth.uid());

drop policy if exists "foods_update" on public.foods;
create policy "foods_update" on public.foods
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "foods_delete" on public.foods;
create policy "foods_delete" on public.foods
  for delete
  using (user_id = auth.uid());

-- meal_entries: yemek günlüğü. Besin değerleri kayıt anında hesaplanıp kopyalanır;
-- besin sonradan düzenlense ya da silinse geçmiş değişmez.
-- amount null = elle kalori girişi. grams: hesaplamada kullanılan gram/ml.
create table if not exists public.meal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  meal smallint not null check (meal between 1 and 20), -- öğün numarası (1. öğün, 2. öğün…)
  food_id uuid references public.foods on delete set null,
  name text not null,
  amount numeric(8,2) check (amount > 0),
  unit_label text,
  grams numeric(7,1),
  kcal numeric(7,1) not null,
  protein numeric(6,1) not null default 0,
  carb numeric(6,1) not null default 0,
  fat numeric(6,1) not null default 0,
  approx boolean not null default false,
  created_at timestamptz default now()
);

create index if not exists meal_entries_user_date on public.meal_entries (user_id, date);

grant select, insert, update, delete on public.meal_entries to authenticated;

alter table public.meal_entries enable row level security;

drop policy if exists "meal_entries_kendi_satirlari" on public.meal_entries;
create policy "meal_entries_kendi_satirlari" on public.meal_entries
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Beslenme hedefi alanları (profiles).
-- activity_level: 1 Hareketsiz (1,2), 2 Hafif (1,375), 3 Orta (1,55), 4 Çok (1,725).
-- pace_pct: haftalık hız, vücut ağırlığının yüzdesi (yön hedef kilodan belirlenir); null = önerilen.
-- target_rate eski alan, artık kullanılmıyor. kcal_target/protein_target elle; null ise önerilen kullanılır.
alter table public.profiles add column if not exists activity_level smallint check (activity_level between 1 and 4);
alter table public.profiles add column if not exists target_rate numeric(3,2) check (target_rate between -1.5 and 1.0);
alter table public.profiles add column if not exists pace_pct numeric(3,2) check (pace_pct between 0.1 and 1.0);
alter table public.profiles add column if not exists kcal_target integer check (kcal_target between 800 and 6000);
alter table public.profiles add column if not exists protein_target integer check (protein_target between 20 and 400);
-- Diyet molası (2026-12-14): bu tarihe (dahil) kadar hedef koruma kalorisi.
alter table public.profiles add column if not exists break_until date;

-- ---------------------------------------------------------------------------
-- Kayıtlı öğün şablonları (2026-12-13)
-- ---------------------------------------------------------------------------
-- Kayıtlı öğün şablonları. Kalemler meal_entries ile aynı alanları (kayıt anındaki değerler kopyası) taşır;
-- besin sonradan değişse ya da silinse şablon etkilenmez. food_id null = elle kalori girişi.
create table if not exists public.meal_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  created_at timestamptz default now()
);

create unique index if not exists meal_templates_user_name on public.meal_templates (user_id, lower(name));

grant select, insert, update, delete on public.meal_templates to authenticated;
alter table public.meal_templates enable row level security;

drop policy if exists "meal_templates_kendi_satirlari" on public.meal_templates;
create policy "meal_templates_kendi_satirlari" on public.meal_templates
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create table if not exists public.meal_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.meal_templates on delete cascade,
  position smallint not null default 0,
  food_id uuid references public.foods on delete set null,
  name text not null,
  amount numeric(8,2) check (amount > 0),
  unit_label text,
  grams numeric(7,1) check (grams is null or grams >= 0),
  kcal numeric(7,1) not null check (kcal >= 0),
  protein numeric(6,1) not null default 0 check (protein >= 0),
  carb numeric(6,1) not null default 0 check (carb >= 0),
  fat numeric(6,1) not null default 0 check (fat >= 0),
  approx boolean not null default false
);

create index if not exists meal_template_items_template on public.meal_template_items (template_id);

grant select, insert, update, delete on public.meal_template_items to authenticated;
alter table public.meal_template_items enable row level security;

drop policy if exists "meal_template_items_kendi_satirlari" on public.meal_template_items;
create policy "meal_template_items_kendi_satirlari" on public.meal_template_items
  for all
  using (exists (select 1 from public.meal_templates t where t.id = template_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.meal_templates t where t.id = template_id and t.user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- Strava
-- ---------------------------------------------------------------------------

-- strava_tokens: Strava erişim/yenileme token'ları. RLS açık, politika ve grant YOK:
-- yalnızca service role (edge function'lar) erişir; tarayıcıdan okunamaz.
create table if not exists public.strava_tokens (
  user_id uuid primary key references auth.users on delete cascade,
  athlete_id bigint not null unique,
  access_token text not null,
  refresh_token text not null,
  expires_at bigint not null, -- unix saniye
  scope text,
  last_sync timestamptz,
  created_at timestamptz default now()
);

alter table public.strava_tokens enable row level security;

-- activities: Strava aktiviteleri. id = Strava aktivite id'si.
-- start_date_local Strava'nın yerel saatidir; gün eşleştirmesi bununla yapılır.
-- Yazma yalnızca service role'e açık; kullanıcı yalnızca kendi satırlarını okuyabilir.
create table if not exists public.activities (
  id bigint primary key,
  user_id uuid not null references auth.users on delete cascade,
  name text,
  sport_type text not null,
  start_date timestamptz not null,
  start_date_local timestamp not null,
  distance_m numeric,
  moving_time_s integer,
  elapsed_time_s integer,
  elevation_gain_m numeric,
  avg_speed numeric, -- m/s
  avg_hr numeric,
  max_hr numeric,
  calories numeric, -- yalnızca detay uçtan gelir, null olabilir
  kilojoules numeric,
  hr_zones jsonb, -- null: henüz alınmadı; []: alındı, nabız bölgesi verisi yok; aksi halde heartrate distribution_buckets dizisi
  raw jsonb,
  updated_at timestamptz default now()
);

create index if not exists activities_user_date on public.activities (user_id, start_date_local desc);

grant select on public.activities to authenticated;
-- Proje "yeni tablolara otomatik API erişimi" kapalı açıldığı için edge function'ların kullandığı service role'e de açıkça izin verilir.
grant select, insert, update, delete on public.strava_tokens, public.activities to service_role;

alter table public.activities enable row level security;

drop policy if exists "activities_kendi_satirlari" on public.activities;
create policy "activities_kendi_satirlari" on public.activities
  for select
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Çalışma
-- ---------------------------------------------------------------------------

-- study_sessions: Kalıcı uygulamasından gelen ders oturumları (Günlük yalnızca okur).
-- client_key kaynak uygulamanın oturum anahtarıdır; aynı oturum tekrar gönderilirse çift kayıt olmaz.
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  source text not null default 'kalici',
  client_key text not null,
  course_id text,
  course_title text,
  map text,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  minutes integer not null check (minutes >= 0),
  answers integer not null default 0,
  correct integer not null default 0,
  created_at timestamptz default now(),
  unique (user_id, client_key)
);

create index if not exists study_sessions_user_started on public.study_sessions (user_id, started_at desc);

grant select, insert, update, delete on public.study_sessions to authenticated;

alter table public.study_sessions enable row level security;

drop policy if exists "study_sessions_kendi_satirlari" on public.study_sessions;
create policy "study_sessions_kendi_satirlari" on public.study_sessions
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- books: okunan kitaplar (elle girilir).
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  author text,
  total_pages integer check (total_pages > 0),
  start_page integer not null default 0 check (start_page >= 0), -- başladığın sayfa (yarıdan devam ediyorsan o sayfa)
  status text not null default 'okunuyor' check (status in ('okunacak', 'okunuyor', 'bitti', 'birakildi')),
  started_on date,
  finished_on date,
  rating numeric(2,1) check (rating >= 0.5 and rating <= 5 and rating * 2 = floor(rating * 2)), -- yarım adımlı 5 yıldız
  liked boolean not null default false,
  review text,
  cover_url text,
  isbn text,
  created_at timestamptz default now()
);

grant select, insert, update, delete on public.books to authenticated;

alter table public.books enable row level security;

drop policy if exists "books_kendi_satirlari" on public.books;
create policy "books_kendi_satirlari" on public.books
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- reading_logs: günlük okuma kaydı. page_to = o gün gelinen sayfa; günlük sayfa sayısı
-- aynı kitabın ardışık kayıtları arasındaki farktan çıkarılır.
create table if not exists public.reading_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  book_id uuid not null references public.books on delete cascade,
  date date not null,
  page_to integer not null check (page_to >= 0),
  minutes integer check (minutes >= 0),
  note text,
  created_at timestamptz default now(),
  unique (book_id, date)
);

create index if not exists reading_logs_user_date on public.reading_logs (user_id, date);

grant select, insert, update, delete on public.reading_logs to authenticated;

alter table public.reading_logs enable row level security;

drop policy if exists "reading_logs_kendi_satirlari" on public.reading_logs;
create policy "reading_logs_kendi_satirlari" on public.reading_logs
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Kitap arşivi (kurulu books tablosunu yükseltir; tekrar çalıştırılabilir)
-- ---------------------------------------------------------------------------

alter table public.books add column if not exists start_page integer not null default 0 check (start_page >= 0);
alter table public.books add column if not exists rating numeric(2,1) check (rating >= 0.5 and rating <= 5 and rating * 2 = floor(rating * 2));
alter table public.books add column if not exists liked boolean not null default false;
alter table public.books add column if not exists review text;
alter table public.books add column if not exists cover_url text;
alter table public.books add column if not exists isbn text;

alter table public.books drop constraint if exists books_status_check;
alter table public.books add constraint books_status_check check (status in ('okunacak', 'okunuyor', 'bitti', 'birakildi'));

-- book_notes: kitaba bağlı not ve alıntılar.
create table if not exists public.book_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  book_id uuid not null references public.books on delete cascade,
  kind text not null default 'not' check (kind in ('not', 'alinti')),
  page integer check (page >= 0),
  text text not null,
  created_at timestamptz default now()
);

create index if not exists book_notes_book_created on public.book_notes (book_id, created_at);

grant select, insert, update, delete on public.book_notes to authenticated;

alter table public.book_notes enable row level security;

drop policy if exists "book_notes_kendi_satirlari" on public.book_notes;
create policy "book_notes_kendi_satirlari" on public.book_notes
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- study_sessions: Kendine Gel odak blokları için ek alanlar (source = 'kendine_gel'). Tekrar çalıştırılabilir.
alter table public.study_sessions add column if not exists net_minutes integer check (net_minutes >= 0);
alter table public.study_sessions add column if not exists focus_share numeric(3,2) check (focus_share between 0 and 1);
alter table public.study_sessions add column if not exists distractions integer not null default 0;
alter table public.study_sessions add column if not exists task text;

-- ---------------------------------------------------------------------------
-- Sağlamlık (2026-12-13)
-- Veri tutarlılığı (CHECK), kitap sahipliği için RLS sıkılaştırması ve ön yüzün kullandığı RPC'ler.
-- Tekrar çalıştırılabilir. Mevcut tablo/politika tanımları değişmez; yalnızca eklenir ya da yeniden kurulur.
--
-- ÖNCE bu doğrulama sorgusunu çalıştırın: her satır 0 dönmeli. 0'dan büyük sayı varsa
-- aşağıdaki CHECK kısıtları eklenirken hata verir; önce o satırları düzeltin.
--
--   select
--     (select count(*) from public.meal_entries
--        where grams < 0 or kcal < 0 or protein < 0 or carb < 0 or fat < 0) as meal_entries_ihlal,
--     (select count(*) from public.study_sessions
--        where ended_at < started_at or answers < 0 or correct < 0
--           or correct > answers or distractions < 0) as study_sessions_ihlal,
--     (select count(*) from public.reading_logs r
--        where not exists (select 1 from public.books b where b.id = r.book_id and b.user_id = r.user_id)) as reading_logs_sahipsiz,
--     (select count(*) from public.book_notes n
--        where not exists (select 1 from public.books b where b.id = n.book_id and b.user_id = n.user_id)) as book_notes_sahipsiz;
-- ---------------------------------------------------------------------------

-- 1. CHECK kısıtları -------------------------------------------------------

alter table public.meal_entries drop constraint if exists meal_entries_grams_check;
alter table public.meal_entries add constraint meal_entries_grams_check check (grams is null or grams >= 0);
alter table public.meal_entries drop constraint if exists meal_entries_kcal_check;
alter table public.meal_entries add constraint meal_entries_kcal_check check (kcal >= 0);
alter table public.meal_entries drop constraint if exists meal_entries_protein_check;
alter table public.meal_entries add constraint meal_entries_protein_check check (protein >= 0);
alter table public.meal_entries drop constraint if exists meal_entries_carb_check;
alter table public.meal_entries add constraint meal_entries_carb_check check (carb >= 0);
alter table public.meal_entries drop constraint if exists meal_entries_fat_check;
alter table public.meal_entries add constraint meal_entries_fat_check check (fat >= 0);

alter table public.study_sessions drop constraint if exists study_sessions_ended_after_started_check;
alter table public.study_sessions add constraint study_sessions_ended_after_started_check check (ended_at >= started_at);
alter table public.study_sessions drop constraint if exists study_sessions_answers_check;
alter table public.study_sessions add constraint study_sessions_answers_check check (answers >= 0);
alter table public.study_sessions drop constraint if exists study_sessions_correct_check;
alter table public.study_sessions add constraint study_sessions_correct_check check (correct >= 0);
alter table public.study_sessions drop constraint if exists study_sessions_correct_le_answers_check;
alter table public.study_sessions add constraint study_sessions_correct_le_answers_check check (correct <= answers);
alter table public.study_sessions drop constraint if exists study_sessions_distractions_check;
alter table public.study_sessions add constraint study_sessions_distractions_check check (distractions >= 0);

-- 2. RLS sahiplik: kayıt yalnızca kendi kitabına bağlanabilir ----------------

drop policy if exists "reading_logs_kendi_satirlari" on public.reading_logs;
create policy "reading_logs_kendi_satirlari" on public.reading_logs
  for all
  using (
    user_id = auth.uid()
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = auth.uid())
  )
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = auth.uid())
  );

drop policy if exists "book_notes_kendi_satirlari" on public.book_notes;
create policy "book_notes_kendi_satirlari" on public.book_notes
  for all
  using (
    user_id = auth.uid()
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = auth.uid())
  )
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.books b where b.id = book_id and b.user_id = auth.uid())
  );

-- Gün işaretleri: kullanıcı bir günün yemek kaydını "eksik" diye işaretler; o gün ölçülen harcamaya girmez.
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

-- 3. RPC'ler ---------------------------------------------------------------

-- Gün başına toplam alım (RLS yalnızca kendi satırlarını bırakır).
create or replace function public.daily_intake(p_from date, p_to date)
returns table(date date, kcal numeric, protein numeric, entries integer)
language sql
stable
security invoker
set search_path = public
as $$
  select m.date, sum(m.kcal)::numeric, sum(m.protein)::numeric, count(*)::integer
  from public.meal_entries m
  where m.date >= p_from and m.date <= p_to
  group by m.date
  order by m.date;
$$;
revoke all on function public.daily_intake(date, date) from public, anon;
grant execute on function public.daily_intake(date, date) to authenticated;

-- Son p_days gündeki besin kullanım sayısı ve her besin için en son miktar/birim.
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

-- Strava bağlantı durumu. strava_tokens'a kullanıcı erişemediği için security definer;
-- yalnızca auth.uid()'nin satırını okur, token alanlarını asla döndürmez.
create or replace function public.strava_status()
returns table(connected boolean, athlete_id bigint, last_sync timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select t.user_id is not null, t.athlete_id, t.last_sync
  from (select 1) d
  left join public.strava_tokens t on t.user_id = auth.uid();
$$;
revoke all on function public.strava_status() from public, anon;
grant execute on function public.strava_status() to authenticated;

-- Diyet lifi (2026-12-14); NULL = bilinmiyor.
alter table public.foods add column if not exists fiber numeric(5,1) check (fiber is null or fiber >= 0);
alter table public.meal_entries add column if not exists fiber numeric(6,1) check (fiber is null or fiber >= 0);
alter table public.meal_template_items add column if not exists fiber numeric(6,1) check (fiber is null or fiber >= 0);

-- Öğün şablonunu atomik kaydet (2026-12-13).
-- Öğün şablonunu tek transaction'da kaydeder: aynı adlı (lower(name)) şablon varsa kalemleri değiştirilir
-- (şablon id'si korunur), yoksa yeni şablon açılır. Hata olursa hiçbir şey değişmez.
create or replace function public.save_meal_template(p_name text, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_name text := btrim(p_name);
  v_id uuid;
begin
  if v_name is null or length(v_name) not between 1 and 80 then
    raise exception 'Şablon adı 1 ile 80 karakter arasında olmalı.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Şablonda en az bir kalem olmalı.';
  end if;

  select t.id into v_id from public.meal_templates t
  where t.user_id = auth.uid() and lower(t.name) = lower(v_name);

  if v_id is null then
    insert into public.meal_templates (name) values (v_name) returning id into v_id;
  else
    update public.meal_templates set name = v_name where id = v_id;
    delete from public.meal_template_items where template_id = v_id;
  end if;

  insert into public.meal_template_items (template_id, position, food_id, name, amount, unit_label, grams, kcal, protein, carb, fat, fiber, approx)
  select v_id, (e.ord - 1)::smallint, (e.item->>'food_id')::uuid, e.item->>'name', (e.item->>'amount')::numeric,
         e.item->>'unit_label', (e.item->>'grams')::numeric, (e.item->>'kcal')::numeric,
         coalesce((e.item->>'protein')::numeric, 0), coalesce((e.item->>'carb')::numeric, 0),
         coalesce((e.item->>'fat')::numeric, 0), (e.item->>'fiber')::numeric, coalesce((e.item->>'approx')::boolean, false)
  from jsonb_array_elements(p_items) with ordinality as e(item, ord);
  return v_id;
end;
$$;
revoke all on function public.save_meal_template(text, jsonb) from public, anon;
grant execute on function public.save_meal_template(text, jsonb) to authenticated;


-- ---------------------------------------------------------------------------
-- Hedefler ve hatırlatmalar (reminders, habits, habit_logs)
-- ---------------------------------------------------------------------------
-- Hedefler ve hatırlatmalar (Gün sayfasındaki "Bugün" kartı, /hedefler sayfası).
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir. Aynısı schema.sql sonunda da var.

-- reminders: bir tarihe bağlı not / yapılacak (Google Takvim'deki not gibi). O gün gelince Gün sayfasında görünür;
-- yapılmayan geçmiş notlar bugünün listesinde "gecikmiş" olarak kalır.
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  text text not null check (length(btrim(text)) between 1 and 300),
  done_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists reminders_user_date on public.reminders (user_id, date);
grant select, insert, update, delete on public.reminders to authenticated;
alter table public.reminders enable row level security;
drop policy if exists "reminders_kendi_satirlari" on public.reminders;
create policy "reminders_kendi_satirlari" on public.reminders
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- habits: günlük hedef / alışkanlık.
--   kind   'check' (yapıldı / yapılmadı) ya da 'amount' (miktar: sayfa, dakika…; halka dolar)
--   source 'manual' (elle girilir), 'focus' (o günün Odak net dakikası), 'reading' (o gün okunan sayfa) — son ikisi otomatik ölçülür
--   cue    bağlam ipucu / uygulama niyeti: "Kahvaltıdan sonra" gibi; "… sonra <başlık>" diye gösterilir
--   levels hedefin geçmişi: [{"from":"YYYY-MM-DD","target":10}, …]; bir günün hedefi o güne kadarki son kayıttır
--          (hedef artınca eski günler eski hedefle değerlendirilir)
--   step   kademeli artış adımı (progressive overload); null ise artış önerilmez
--   max_target  tavan: hedef buna ulaşınca artış önerilmez ("koruma"); null ise tavan yok
--   suggest_after  artış/azaltma önerisi bu tarihten önce tekrar gösterilmez ("şimdilik kalsın")
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 80),
  kind text not null default 'amount' check (kind in ('check', 'amount')),
  unit text check (unit is null or length(unit) <= 20),
  source text not null default 'manual' check (source in ('manual', 'focus', 'reading')),
  cue text check (cue is null or length(cue) <= 120),
  weekdays smallint[] not null default '{1,2,3,4,5,6,7}', -- 1 = Pazartesi … 7 = Pazar
  levels jsonb not null default '[]'::jsonb check (jsonb_typeof(levels) = 'array'),
  step numeric check (step is null or step > 0),
  max_target numeric check (max_target is null or max_target > 0),
  start_date date not null,
  suggest_after date,
  archived_at timestamptz,
  position integer not null default 0,
  created_at timestamptz default now()
);
create index if not exists habits_user on public.habits (user_id);
grant select, insert, update, delete on public.habits to authenticated;
alter table public.habits enable row level security;
drop policy if exists "habits_kendi_satirlari" on public.habits;
create policy "habits_kendi_satirlari" on public.habits
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- habit_logs: elle girilen hedeflerin günlük değeri (check: 1 = yapıldı; amount: miktar). Otomatik hedeflerde kullanılmaz.
create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  habit_id uuid not null references public.habits on delete cascade,
  date date not null,
  value numeric not null check (value >= 0),
  created_at timestamptz default now(),
  unique (habit_id, date)
);
create index if not exists habit_logs_user_date on public.habit_logs (user_id, date);
grant select, insert, update, delete on public.habit_logs to authenticated;
alter table public.habit_logs enable row level security;
drop policy if exists "habit_logs_kendi_satirlari" on public.habit_logs;
create policy "habit_logs_kendi_satirlari" on public.habit_logs
  for all
  using (
    user_id = auth.uid()
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = auth.uid())
  )
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.habits h where h.id = habit_id and h.user_id = auth.uid())
  );


-- ---------------------------------------------------------------------------
-- Su takibi (water_logs)
-- ---------------------------------------------------------------------------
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
-- Kas yorgunluğu (2026-12-24): pain, mode artık kullanılmıyor.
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
-- Sabah soruları (2027-01-01): uyku kalitesi, kas ağrısı (soreness), dinçlik (energy), stres, ruh hali ve antrenman isteği (mood).
-- soreness ve stress: yüksek = kötü. sleep_quality, energy, mood: yüksek = iyi. Ekran hepsini 5 = en iyi olarak gösterir.
alter table public.day_checkins add column if not exists energy smallint null check (energy between 1 and 5);
alter table public.day_checkins add column if not exists mood smallint null check (mood between 1 and 5);
alter table public.day_checkins add column if not exists sleep_quality smallint null check (sleep_quality between 1 and 5);
alter table public.day_checkins add column if not exists stress smallint null check (stress between 1 and 5);
grant select, insert, update, delete on public.day_checkins to authenticated;
alter table public.day_checkins enable row level security;
drop policy if exists "day_checkins_kendi_satirlari" on public.day_checkins;
create policy "day_checkins_kendi_satirlari" on public.day_checkins
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- private_content: kullanıcı başına bir satır. data: { "<dosya>": [[yol, açık metin, özel metin], ...] } (public/kalici/js/ozel.js uygular).
create table if not exists public.private_content (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
revoke all on public.private_content from anon, authenticated;
grant select on public.private_content to authenticated;
alter table public.private_content enable row level security;
drop policy if exists "private_content_kendi_satiri" on public.private_content;
create policy "private_content_kendi_satiri" on public.private_content
  for select
  using (user_id = auth.uid());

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

-- ders-pdf: hocaların ders dosyaları. Özel depo; yol <kullanıcı>/<ders>/<dosya>, herkes yalnızca kendi klasörünü okur.
-- Dosyalar CLI ile yüklenir (supabase storage cp), uygulama süreli adresle açar (public/kalici/js/pdf.js).
insert into storage.buckets (id, name, public) values ('ders-pdf', 'ders-pdf', false) on conflict (id) do nothing;
drop policy if exists "ders_pdf_kendi_klasoru" on storage.objects;
create policy "ders_pdf_kendi_klasoru" on storage.objects
  for select to authenticated
  using (bucket_id = 'ders-pdf' and (storage.foldername(name))[1] = auth.uid()::text);

-- Takvim: saatli ya da saatsiz etkinlikler (Takvim sayfası).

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
