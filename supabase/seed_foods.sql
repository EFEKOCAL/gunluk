-- Herkese açık yaklaşık besin tablosu (user_id null). SQL Editor'de schema.sql'den SONRA çalıştırın.
-- Değerler 100 g / 100 ml başına. Kaynak: EVREN taslağı; USDA satırları kontrol edildi, TURKOMP etiketliler doğrulanmadı.
-- Tekrar çalıştırılabilir (aynı adlı kayıt atlanır).
insert into public.foods (user_id, name, unit, kcal, protein, carb, fat, portions, approx, source) values
  (null, 'Yumurta haşlanmış', 'g', 155, 12.6, 1.1, 10.6, '[{"ad":"adet","g":50}]'::jsonb, true, 'TURKOMP'),
  (null, 'Yumurta sahanda', 'g', 196, 13.6, 0.8, 15.3, '[{"ad":"adet","g":60}]'::jsonb, true, 'TAHMIN'),
  (null, 'Beyaz peynir', 'g', 260, 17, 1.8, 20, '[{"ad":"dilim","g":30}]'::jsonb, true, 'TURKOMP'),
  (null, 'Kaşar peyniri', 'g', 350, 25, 2, 27, '[{"ad":"dilim","g":30}]'::jsonb, true, 'TURKOMP'),
  (null, 'Lor peyniri', 'g', 98, 11, 3, 4.5, '[{"ad":"porsiyon","g":50}]'::jsonb, true, 'TURKOMP'),
  (null, 'Zeytin siyah', 'g', 150, 1.2, 4, 14, '[{"ad":"adet","g":5}]'::jsonb, true, 'TURKOMP'),
  (null, 'Zeytin yeşil', 'g', 145, 1, 3.8, 15, '[{"ad":"adet","g":4}]'::jsonb, true, 'TURKOMP'),
  (null, 'Domates', 'g', 18, 0.9, 3.9, 0.2, '[{"ad":"adet","g":120}]'::jsonb, true, 'TURKOMP'),
  (null, 'Salatalık', 'g', 15, 0.7, 3.6, 0.1, '[{"ad":"adet","g":100}]'::jsonb, true, 'TURKOMP'),
  (null, 'Bal', 'g', 304, 0.3, 82.4, 0, '[{"ad":"yemek kaşığı","g":21}]'::jsonb, true, 'TURKOMP'),
  (null, 'Reçel', 'g', 250, 0.4, 65, 0.1, '[{"ad":"yemek kaşığı","g":20}]'::jsonb, true, 'TURKOMP'),
  (null, 'Tereyağı', 'g', 717, 0.9, 0.1, 81.1, '[{"ad":"yemek kaşığı","g":14}]'::jsonb, true, 'TURKOMP'),
  (null, 'Sucuk', 'g', 450, 21, 2, 40, '[{"ad":"dilim","g":10}]'::jsonb, true, 'TURKOMP'),
  (null, 'Simit', 'g', 300, 10, 55, 6, '[{"ad":"adet","g":100}]'::jsonb, true, 'TURKOMP'),
  (null, 'Poğaça', 'g', 350, 8, 45, 16, '[{"ad":"adet","g":70}]'::jsonb, true, 'TAHMIN'),
  (null, 'Menemen', 'g', 110, 5.5, 5, 7.5, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Beyaz ekmek', 'g', 265, 9, 49, 3.2, '[{"ad":"dilim","g":25}]'::jsonb, true, 'TURKOMP'),
  (null, 'Tam buğday ekmeği', 'g', 247, 13, 41, 3.3, '[{"ad":"dilim","g":25}]'::jsonb, true, 'TURKOMP'),
  (null, 'Lavaş', 'g', 275, 9, 56, 2.2, '[{"ad":"adet","g":100}]'::jsonb, true, 'TURKOMP'),
  (null, 'Bazlama', 'g', 300, 9, 59, 3.5, '[{"ad":"adet","g":150}]'::jsonb, true, 'TURKOMP'),
  (null, 'Pirinç pilavı', 'g', 160, 2.7, 28, 4.8, '[{"ad":"kase","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Bulgur pilavı', 'g', 140, 3.1, 24, 3.8, '[{"ad":"kase","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Makarna haşlanmış', 'g', 158, 5.8, 30.9, 0.9, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'USDA'),
  (null, 'Yulaf ezmesi kuru', 'g', 389, 16.9, 66.3, 6.9, '[{"ad":"porsiyon","g":40}]'::jsonb, true, 'USDA'),
  (null, 'Mısır gevreği', 'g', 357, 7.5, 84, 0.4, '[{"ad":"kase","g":30}]'::jsonb, true, 'USDA'),
  (null, 'Mercimek çorbası', 'g', 90, 4.5, 13, 2.2, '[{"ad":"kase","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Kuru fasulye yemeği', 'g', 120, 6.5, 18, 2.5, '[{"ad":"kase","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Nohut yemeği', 'g', 130, 6.8, 19, 3, '[{"ad":"kase","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Ezogelin çorbası', 'g', 80, 3.5, 12, 2, '[{"ad":"kase","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Karnıyarık', 'g', 130, 6.5, 8.5, 8, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'İmam bayıldı', 'g', 105, 1.5, 8, 7.5, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Taze fasulye zeytinyağlı', 'g', 75, 1.7, 6, 4.8, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Türlü', 'g', 95, 3.2, 8, 5.5, '[{"ad":"porsiyon","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Kıymalı patates', 'g', 160, 7, 14, 9, '[{"ad":"porsiyon","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Mantı', 'g', 210, 8, 28, 7, '[{"ad":"porsiyon","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Sarma', 'g', 180, 4, 22, 8, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Dolma', 'g', 170, 4.5, 20, 7.5, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Musakka', 'g', 160, 7, 10, 10, '[{"ad":"porsiyon","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Tavuk göğsü ızgara', 'g', 165, 31, 0, 3.6, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'USDA'),
  (null, 'Tavuk but', 'g', 209, 26, 0, 10.9, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'USDA'),
  (null, 'Köfte ızgara', 'g', 240, 17, 10, 15, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Kırmızı et haşlama', 'g', 250, 26, 0, 16, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Döner et', 'g', 280, 22, 2, 20, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Ton balığı konserve süzülmüş', 'g', 116, 25.5, 0, 0.8, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'USDA'),
  (null, 'Somon', 'g', 208, 20, 0, 13, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'USDA'),
  (null, 'Hamsi tava', 'g', 250, 20, 7, 16, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Lahmacun', 'g', 230, 10, 32, 7, '[{"ad":"adet","g":180}]'::jsonb, true, 'TAHMIN'),
  (null, 'Pide kıymalı', 'g', 260, 12, 33, 9, '[{"ad":"porsiyon","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Tost kaşarlı', 'g', 260, 13, 30, 10, '[{"ad":"adet","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Dürüm tavuk', 'g', 200, 15, 20, 7, '[{"ad":"adet","g":220}]'::jsonb, true, 'TAHMIN'),
  (null, 'Hamburger', 'g', 250, 13, 27, 10, '[{"ad":"adet","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Pizza', 'g', 266, 11, 33, 10, '[{"ad":"dilim","g":100}]'::jsonb, true, 'USDA'),
  (null, 'Elma', 'g', 52, 0.3, 13.8, 0.2, '[{"ad":"adet","g":150}]'::jsonb, true, 'USDA'),
  (null, 'Muz', 'g', 89, 1.1, 22.8, 0.3, '[{"ad":"adet","g":120}]'::jsonb, true, 'USDA'),
  (null, 'Portakal', 'g', 47, 0.9, 11.8, 0.1, '[{"ad":"adet","g":150}]'::jsonb, true, 'USDA'),
  (null, 'Mandalina', 'g', 53, 0.8, 13.3, 0.3, '[{"ad":"adet","g":70}]'::jsonb, true, 'USDA'),
  (null, 'Üzüm', 'g', 69, 0.7, 18.1, 0.2, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'USDA'),
  (null, 'Karpuz', 'g', 30, 0.6, 7.6, 0.2, '[{"ad":"dilim","g":200}]'::jsonb, true, 'USDA'),
  (null, 'Çilek', 'g', 32, 0.7, 7.7, 0.3, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'USDA'),
  (null, 'Armut', 'g', 57, 0.4, 15.2, 0.1, '[{"ad":"adet","g":150}]'::jsonb, true, 'USDA'),
  (null, 'Kayısı kuru', 'g', 241, 3.4, 62.6, 0.5, '[{"ad":"adet","g":10}]'::jsonb, true, 'USDA'),
  (null, 'Hurma', 'g', 277, 1.8, 75, 0.2, '[{"ad":"adet","g":20}]'::jsonb, true, 'USDA'),
  (null, 'Patates haşlanmış', 'g', 87, 1.9, 20.1, 0.1, '[{"ad":"adet","g":150}]'::jsonb, true, 'USDA'),
  (null, 'Patates kızartması', 'g', 312, 3.4, 41, 15, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'USDA'),
  (null, 'Salata mevsim', 'g', 25, 1, 4, 0.8, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Süt tam yağlı', 'ml', 61, 3.2, 4.8, 3.3, '[{"ad":"bardak","g":200}]'::jsonb, true, 'TURKOMP'),
  (null, 'Süt yarım yağlı', 'ml', 50, 3.3, 4.8, 1.9, '[{"ad":"bardak","g":200}]'::jsonb, true, 'TURKOMP'),
  (null, 'Yoğurt tam yağlı', 'g', 97, 3.8, 3.5, 6.1, '[{"ad":"kase","g":200}]'::jsonb, true, 'TURKOMP'),
  (null, 'Ayran', 'ml', 38, 1.7, 3.2, 1.8, '[{"ad":"bardak","g":200}]'::jsonb, true, 'TURKOMP'),
  (null, 'Kefir', 'ml', 43, 3.3, 4.5, 1, '[{"ad":"bardak","g":200}]'::jsonb, true, 'USDA'),
  (null, 'Fındık', 'g', 628, 15, 16.7, 60.8, '[{"ad":"porsiyon","g":30}]'::jsonb, true, 'USDA'),
  (null, 'Ceviz', 'g', 654, 15.2, 13.7, 65.2, '[{"ad":"porsiyon","g":30}]'::jsonb, true, 'USDA'),
  (null, 'Badem', 'g', 579, 21.2, 21.6, 49.9, '[{"ad":"porsiyon","g":30}]'::jsonb, true, 'USDA'),
  (null, 'Fıstık ezmesi', 'g', 588, 25, 20, 50, '[{"ad":"yemek kaşığı","g":16}]'::jsonb, true, 'USDA'),
  (null, 'Ay çekirdeği', 'g', 584, 20.8, 20, 51.5, '[{"ad":"porsiyon","g":30}]'::jsonb, true, 'USDA'),
  (null, 'Baklava', 'g', 430, 6, 50, 23, '[{"ad":"dilim","g":40}]'::jsonb, true, 'TAHMIN'),
  (null, 'Sütlaç', 'g', 150, 3, 24, 4.5, '[{"ad":"kase","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Künefe', 'g', 350, 7, 45, 15, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Çikolata sütlü', 'g', 535, 7.6, 59.4, 29.7, '[{"ad":"kare","g":10}]'::jsonb, true, 'USDA'),
  (null, 'Bitter çikolata', 'g', 598, 7.8, 45.9, 42.6, '[{"ad":"kare","g":10}]'::jsonb, true, 'USDA'),
  (null, 'Dondurma', 'g', 207, 3.5, 24, 11, '[{"ad":"top","g":50}]'::jsonb, true, 'USDA'),
  (null, 'Kurabiye', 'g', 450, 5.5, 65, 18, '[{"ad":"adet","g":20}]'::jsonb, true, 'TAHMIN'),
  (null, 'Çay şekersiz', 'ml', 1, 0, 0.2, 0, '[{"ad":"bardak","g":100}]'::jsonb, true, 'TURKOMP'),
  (null, 'Türk kahvesi şekersiz', 'ml', 2, 0.1, 0.2, 0, '[{"ad":"fincan","g":60}]'::jsonb, true, 'TURKOMP'),
  (null, 'Kola', 'ml', 42, 0, 10.6, 0, '[{"ad":"kutu","g":330}]'::jsonb, true, 'USDA'),
  (null, 'Meyve suyu', 'ml', 45, 0.1, 11, 0.1, '[{"ad":"bardak","g":200}]'::jsonb, true, 'USDA'),
  (null, 'Bira', 'ml', 43, 0.5, 3.6, 0, '[{"ad":"kutu","g":330}]'::jsonb, true, 'USDA'),
  (null, 'Şarap kırmızı', 'ml', 85, 0.1, 2.6, 0, '[{"ad":"kadeh","g":150}]'::jsonb, true, 'USDA'),
  (null, 'Protein tozu', 'g', 380, 75, 10, 5, '[{"ad":"ölçek","g":30}]'::jsonb, true, 'TAHMIN'),
  (null, 'Zeytinyağı', 'g', 884, 0, 0, 100, '[{"ad":"yemek kaşığı","g":14}]'::jsonb, true, 'USDA'),
  (null, 'Ayçiçek yağı', 'g', 884, 0, 0, 100, '[{"ad":"yemek kaşığı","g":14}]'::jsonb, true, 'USDA'),
  (null, 'Şeker', 'g', 400, 0, 100, 0, '[{"ad":"tatlı kaşığı","g":4}]'::jsonb, true, 'USDA'),
  (null, 'Yoğurt yarım yağlı', 'g', 60, 3.5, 4.5, 2.5, '[{"ad":"kase","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Süzme yoğurt', 'g', 97, 9, 4, 5, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'USDA'),
  (null, 'Tavuk döner', 'g', 200, 20, 2, 13, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'İskender', 'g', 210, 12, 18, 10, '[{"ad":"porsiyon","g":350}]'::jsonb, true, 'TAHMIN'),
  (null, 'Et döner dürüm', 'g', 250, 15, 25, 10, '[{"ad":"adet","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Çiğ köfte', 'g', 180, 4, 32, 4, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'TAHMIN'),
  (null, 'Kokoreç', 'g', 220, 15, 5, 15, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Midye dolma', 'g', 170, 5, 24, 6, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'TAHMIN'),
  (null, 'Balık ekmek', 'g', 220, 12, 22, 9, '[{"ad":"adet","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Gözleme peynirli', 'g', 280, 10, 35, 11, '[{"ad":"adet","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Börek su böreği', 'g', 220, 8, 25, 10, '[{"ad":"dilim","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Kumpir', 'g', 160, 3, 25, 5, '[{"ad":"porsiyon","g":400}]'::jsonb, true, 'TAHMIN'),
  (null, 'Tavuk sote', 'g', 150, 18, 3, 7, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Tavuk şiş', 'g', 165, 25, 0, 7, '[{"ad":"şiş","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Adana kebap', 'g', 250, 18, 2, 19, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Pilav üstü tavuk', 'g', 170, 8, 22, 5, '[{"ad":"porsiyon","g":350}]'::jsonb, true, 'TAHMIN'),
  (null, 'Yayla çorbası', 'g', 60, 3, 5, 3, '[{"ad":"kase","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Tarhana çorbası', 'g', 50, 2, 8, 1.5, '[{"ad":"kase","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Domates çorbası', 'g', 45, 1.5, 6, 1.8, '[{"ad":"kase","g":250}]'::jsonb, true, 'TAHMIN'),
  (null, 'Kısır', 'g', 160, 4, 28, 4, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Cacık', 'g', 40, 2, 3, 2, '[{"ad":"kase","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Humus', 'g', 170, 7, 14, 10, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'TAHMIN'),
  (null, 'Haydari', 'g', 120, 5, 4, 9, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'TAHMIN'),
  (null, 'Piyaz', 'g', 130, 5, 15, 6, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Mercimek köftesi', 'g', 150, 5, 24, 4, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'TAHMIN'),
  (null, 'Zeytinyağlı enginar', 'g', 70, 2, 8, 3.5, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Ispanak yemeği', 'g', 60, 2.5, 5, 3.5, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Bezelye yemeği', 'g', 85, 4, 12, 2.5, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Pırasa zeytinyağlı', 'g', 65, 1.5, 8, 3, '[{"ad":"porsiyon","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Karnabahar kızartması', 'g', 180, 3, 15, 12, '[{"ad":"porsiyon","g":150}]'::jsonb, true, 'TAHMIN'),
  (null, 'Tahin', 'g', 595, 17, 21, 53, '[{"ad":"yemek kaşığı","g":15}]'::jsonb, true, 'USDA'),
  (null, 'Pekmez', 'g', 290, 0.5, 70, 0, '[{"ad":"yemek kaşığı","g":20}]'::jsonb, true, 'TAHMIN'),
  (null, 'Helva tahin', 'g', 500, 11, 50, 30, '[{"ad":"porsiyon","g":30}]'::jsonb, true, 'TAHMIN'),
  (null, 'Lokum', 'g', 350, 0.2, 85, 0, '[{"ad":"adet","g":20}]'::jsonb, true, 'TAHMIN'),
  (null, 'Revani', 'g', 350, 4, 55, 12, '[{"ad":"dilim","g":100}]'::jsonb, true, 'TAHMIN'),
  (null, 'Tulumba tatlısı', 'g', 380, 4, 50, 18, '[{"ad":"adet","g":50}]'::jsonb, true, 'TAHMIN'),
  (null, 'Kazandibi', 'g', 220, 4, 35, 7, '[{"ad":"porsiyon","g":100}]'::jsonb, true, 'TAHMIN'),
  (null, 'Aşure', 'g', 180, 3, 35, 3, '[{"ad":"kase","g":200}]'::jsonb, true, 'TAHMIN'),
  (null, 'Şalgam suyu', 'ml', 20, 0.5, 4, 0, '[{"ad":"bardak","g":200}]'::jsonb, true, 'TAHMIN')
on conflict do nothing;

-- Hazır besinlerin diyet lifi (100 g/ml başına). Kaynak: Neon taslağı (USDA/TURKOMP bilgisi, hazır yemeklerde tahmin); örnekler USDA ile kontrol edildi. Tekrar çalıştırılabilir.
update public.foods set fiber = 0.0 where user_id is null and name = 'Yumurta haşlanmış' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Yumurta sahanda' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Beyaz peynir' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Kaşar peyniri' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Lor peyniri' and fiber is null;
update public.foods set fiber = 3.2 where user_id is null and name = 'Zeytin siyah' and fiber is null;
update public.foods set fiber = 3.3 where user_id is null and name = 'Zeytin yeşil' and fiber is null;
update public.foods set fiber = 1.2 where user_id is null and name = 'Domates' and fiber is null;
update public.foods set fiber = 0.5 where user_id is null and name = 'Salatalık' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Bal' and fiber is null;
update public.foods set fiber = 1.1 where user_id is null and name = 'Reçel' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Tereyağı' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Sucuk' and fiber is null;
update public.foods set fiber = 3.2 where user_id is null and name = 'Simit' and fiber is null;
update public.foods set fiber = 2.0 where user_id is null and name = 'Poğaça' and fiber is null;
update public.foods set fiber = 1.0 where user_id is null and name = 'Menemen' and fiber is null;
update public.foods set fiber = 2.7 where user_id is null and name = 'Beyaz ekmek' and fiber is null;
update public.foods set fiber = 6.8 where user_id is null and name = 'Tam buğday ekmeği' and fiber is null;
update public.foods set fiber = 2.8 where user_id is null and name = 'Lavaş' and fiber is null;
update public.foods set fiber = 2.9 where user_id is null and name = 'Bazlama' and fiber is null;
update public.foods set fiber = 0.5 where user_id is null and name = 'Pirinç pilavı' and fiber is null;
update public.foods set fiber = 4.5 where user_id is null and name = 'Bulgur pilavı' and fiber is null;
update public.foods set fiber = 1.8 where user_id is null and name = 'Makarna haşlanmış' and fiber is null;
update public.foods set fiber = 10.6 where user_id is null and name = 'Yulaf ezmesi kuru' and fiber is null;
update public.foods set fiber = 3.3 where user_id is null and name = 'Mısır gevreği' and fiber is null;
update public.foods set fiber = 2.6 where user_id is null and name = 'Mercimek çorbası' and fiber is null;
update public.foods set fiber = 5.2 where user_id is null and name = 'Kuru fasulye yemeği' and fiber is null;
update public.foods set fiber = 5.3 where user_id is null and name = 'Nohut yemeği' and fiber is null;
update public.foods set fiber = 2.2 where user_id is null and name = 'Ezogelin çorbası' and fiber is null;
update public.foods set fiber = 2.4 where user_id is null and name = 'Karnıyarık' and fiber is null;
update public.foods set fiber = 3.0 where user_id is null and name = 'İmam bayıldı' and fiber is null;
update public.foods set fiber = 2.6 where user_id is null and name = 'Taze fasulye zeytinyağlı' and fiber is null;
update public.foods set fiber = 2.5 where user_id is null and name = 'Türlü' and fiber is null;
update public.foods set fiber = 1.5 where user_id is null and name = 'Kıymalı patates' and fiber is null;
update public.foods set fiber = 1.2 where user_id is null and name = 'Mantı' and fiber is null;
update public.foods set fiber = 2.5 where user_id is null and name = 'Sarma' and fiber is null;
update public.foods set fiber = 1.8 where user_id is null and name = 'Dolma' and fiber is null;
update public.foods set fiber = 2.5 where user_id is null and name = 'Musakka' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Tavuk göğsü ızgara' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Tavuk but' and fiber is null;
update public.foods set fiber = 0.8 where user_id is null and name = 'Köfte ızgara' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Kırmızı et haşlama' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Döner et' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Ton balığı konserve süzülmüş' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Somon' and fiber is null;
update public.foods set fiber = 0.6 where user_id is null and name = 'Hamsi tava' and fiber is null;
update public.foods set fiber = 2.2 where user_id is null and name = 'Lahmacun' and fiber is null;
update public.foods set fiber = 1.8 where user_id is null and name = 'Pide kıymalı' and fiber is null;
update public.foods set fiber = 1.6 where user_id is null and name = 'Tost kaşarlı' and fiber is null;
update public.foods set fiber = 1.5 where user_id is null and name = 'Dürüm tavuk' and fiber is null;
update public.foods set fiber = 1.5 where user_id is null and name = 'Hamburger' and fiber is null;
update public.foods set fiber = 2.3 where user_id is null and name = 'Pizza' and fiber is null;
update public.foods set fiber = 2.4 where user_id is null and name = 'Elma' and fiber is null;
update public.foods set fiber = 2.6 where user_id is null and name = 'Muz' and fiber is null;
update public.foods set fiber = 2.4 where user_id is null and name = 'Portakal' and fiber is null;
update public.foods set fiber = 1.8 where user_id is null and name = 'Mandalina' and fiber is null;
update public.foods set fiber = 0.9 where user_id is null and name = 'Üzüm' and fiber is null;
update public.foods set fiber = 0.4 where user_id is null and name = 'Karpuz' and fiber is null;
update public.foods set fiber = 2.0 where user_id is null and name = 'Çilek' and fiber is null;
update public.foods set fiber = 3.1 where user_id is null and name = 'Armut' and fiber is null;
update public.foods set fiber = 7.3 where user_id is null and name = 'Kayısı kuru' and fiber is null;
update public.foods set fiber = 6.7 where user_id is null and name = 'Hurma' and fiber is null;
update public.foods set fiber = 1.8 where user_id is null and name = 'Patates haşlanmış' and fiber is null;
update public.foods set fiber = 3.8 where user_id is null and name = 'Patates kızartması' and fiber is null;
update public.foods set fiber = 1.8 where user_id is null and name = 'Salata mevsim' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Süt tam yağlı' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Süt yarım yağlı' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Yoğurt tam yağlı' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Ayran' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Kefir' and fiber is null;
update public.foods set fiber = 9.7 where user_id is null and name = 'Fındık' and fiber is null;
update public.foods set fiber = 6.7 where user_id is null and name = 'Ceviz' and fiber is null;
update public.foods set fiber = 12.5 where user_id is null and name = 'Badem' and fiber is null;
update public.foods set fiber = 6.0 where user_id is null and name = 'Fıstık ezmesi' and fiber is null;
update public.foods set fiber = 8.6 where user_id is null and name = 'Ay çekirdeği' and fiber is null;
update public.foods set fiber = 2.0 where user_id is null and name = 'Baklava' and fiber is null;
update public.foods set fiber = 0.1 where user_id is null and name = 'Sütlaç' and fiber is null;
update public.foods set fiber = 1.2 where user_id is null and name = 'Künefe' and fiber is null;
update public.foods set fiber = 3.4 where user_id is null and name = 'Çikolata sütlü' and fiber is null;
update public.foods set fiber = 10.9 where user_id is null and name = 'Bitter çikolata' and fiber is null;
update public.foods set fiber = 0.7 where user_id is null and name = 'Dondurma' and fiber is null;
update public.foods set fiber = 1.5 where user_id is null and name = 'Kurabiye' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Çay şekersiz' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Türk kahvesi şekersiz' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Kola' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Meyve suyu' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Bira' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Şarap kırmızı' and fiber is null;
update public.foods set fiber = 1.0 where user_id is null and name = 'Protein tozu' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Zeytinyağı' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Ayçiçek yağı' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Şeker' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Yoğurt yarım yağlı' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Süzme yoğurt' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Tavuk döner' and fiber is null;
update public.foods set fiber = 1.3 where user_id is null and name = 'İskender' and fiber is null;
update public.foods set fiber = 1.6 where user_id is null and name = 'Et döner dürüm' and fiber is null;
update public.foods set fiber = 5.6 where user_id is null and name = 'Çiğ köfte' and fiber is null;
update public.foods set fiber = 0.6 where user_id is null and name = 'Kokoreç' and fiber is null;
update public.foods set fiber = 0.8 where user_id is null and name = 'Midye dolma' and fiber is null;
update public.foods set fiber = 1.6 where user_id is null and name = 'Balık ekmek' and fiber is null;
update public.foods set fiber = 1.6 where user_id is null and name = 'Gözleme peynirli' and fiber is null;
update public.foods set fiber = 1.1 where user_id is null and name = 'Börek su böreği' and fiber is null;
update public.foods set fiber = 2.4 where user_id is null and name = 'Kumpir' and fiber is null;
update public.foods set fiber = 0.6 where user_id is null and name = 'Tavuk sote' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Tavuk şiş' and fiber is null;
update public.foods set fiber = 0.3 where user_id is null and name = 'Adana kebap' and fiber is null;
update public.foods set fiber = 0.5 where user_id is null and name = 'Pilav üstü tavuk' and fiber is null;
update public.foods set fiber = 0.2 where user_id is null and name = 'Yayla çorbası' and fiber is null;
update public.foods set fiber = 1.0 where user_id is null and name = 'Tarhana çorbası' and fiber is null;
update public.foods set fiber = 0.8 where user_id is null and name = 'Domates çorbası' and fiber is null;
update public.foods set fiber = 5.2 where user_id is null and name = 'Kısır' and fiber is null;
update public.foods set fiber = 0.2 where user_id is null and name = 'Cacık' and fiber is null;
update public.foods set fiber = 6.0 where user_id is null and name = 'Humus' and fiber is null;
update public.foods set fiber = 0.2 where user_id is null and name = 'Haydari' and fiber is null;
update public.foods set fiber = 4.5 where user_id is null and name = 'Piyaz' and fiber is null;
update public.foods set fiber = 5.0 where user_id is null and name = 'Mercimek köftesi' and fiber is null;
update public.foods set fiber = 4.2 where user_id is null and name = 'Zeytinyağlı enginar' and fiber is null;
update public.foods set fiber = 2.0 where user_id is null and name = 'Ispanak yemeği' and fiber is null;
update public.foods set fiber = 3.8 where user_id is null and name = 'Bezelye yemeği' and fiber is null;
update public.foods set fiber = 1.8 where user_id is null and name = 'Pırasa zeytinyağlı' and fiber is null;
update public.foods set fiber = 1.8 where user_id is null and name = 'Karnabahar kızartması' and fiber is null;
update public.foods set fiber = 9.3 where user_id is null and name = 'Tahin' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Pekmez' and fiber is null;
update public.foods set fiber = 4.7 where user_id is null and name = 'Helva tahin' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Lokum' and fiber is null;
update public.foods set fiber = 0.9 where user_id is null and name = 'Revani' and fiber is null;
update public.foods set fiber = 0.7 where user_id is null and name = 'Tulumba tatlısı' and fiber is null;
update public.foods set fiber = 0.1 where user_id is null and name = 'Kazandibi' and fiber is null;
update public.foods set fiber = 2.8 where user_id is null and name = 'Aşure' and fiber is null;
update public.foods set fiber = 0.0 where user_id is null and name = 'Şalgam suyu' and fiber is null;
