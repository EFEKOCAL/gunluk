-- Sabah soruları (2027-01-01): uyku kalitesi, kas ağrısı (soreness), dinçlik (energy), stres, ruh hali ve antrenman isteği (mood).
-- soreness ve stress: yüksek = kötü. sleep_quality, energy, mood: yüksek = iyi. Ekran hepsini 5 = en iyi olarak gösterir.
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir; var olan veriye dokunmaz.
alter table public.day_checkins add column if not exists energy smallint null check (energy between 1 and 5);
alter table public.day_checkins add column if not exists mood smallint null check (mood between 1 and 5);
alter table public.day_checkins add column if not exists sleep_quality smallint null check (sleep_quality between 1 and 5);
alter table public.day_checkins add column if not exists stress smallint null check (stress between 1 and 5);
