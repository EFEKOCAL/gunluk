-- Misafir modu: giriş yapmamış (anon) kullanıcı hazır besin listesini okuyabilsin.
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir.
--
-- Güvenlik: mevcut "foods_select" politikası şudur:
--   using (user_id = auth.uid() or user_id is null)
-- anon rolde auth.uid() null olduğundan "user_id = auth.uid()" hiçbir satırı geçirmez (null karşılaştırması);
-- yalnızca "user_id is null" satırları, yani herkese açık hazır besinler görünür. Kişilerin kendi besinleri anon'a görünmez.
-- Politikayı değiştirmeye gerek yok. Yazma izni (insert/update/delete) anon'a verilmez.
grant select on public.foods to anon;
