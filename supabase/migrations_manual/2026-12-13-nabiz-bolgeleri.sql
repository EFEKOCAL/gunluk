-- Nabız bölgeleri: Strava /activities/{id}/zones ucundaki heartrate distribution_buckets.
-- null = henüz alınmadı; [] = alındı ama nabız bölgesi verisi yok; aksi halde [{min,max,time}, ...] (5 kova, time saniye).
alter table public.activities add column if not exists hr_zones jsonb;
