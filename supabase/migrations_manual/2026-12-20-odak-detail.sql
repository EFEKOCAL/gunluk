-- Odak (Kendine Gel) blok ve kronometre kayıtları doğrudan veritabanında (2026-12-20).
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir.

-- detail: Odak kaydının tamamı (seviye, ortam, duraklatmalar, dağılmalar, geri bildirim...).
-- Odak açılışta kayıtlarını buradan geri yükler; böylece her cihazda aynı kayıtlar görünür.
-- Günlük'ün diğer sayfaları bu sütunu okumaz; yalnızca source = 'kendine_gel' satırlarında dolu olur.
alter table public.study_sessions add column if not exists detail jsonb;
