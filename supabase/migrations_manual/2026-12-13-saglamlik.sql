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
    and m.date >= current_date - p_days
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
