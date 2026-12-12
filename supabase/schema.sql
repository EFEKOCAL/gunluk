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
