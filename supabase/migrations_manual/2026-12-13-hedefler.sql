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
