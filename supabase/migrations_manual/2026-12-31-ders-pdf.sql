-- ders-pdf: hocaların ders dosyaları. Özel depo; yol <kullanıcı>/<ders>/<dosya>, herkes yalnızca kendi klasörünü okur.
-- Dosyalar CLI ile yüklenir (supabase storage cp), uygulama süreli adresle açar (public/kalici/js/pdf.js).
insert into storage.buckets (id, name, public) values ('ders-pdf', 'ders-pdf', false) on conflict (id) do nothing;
drop policy if exists "ders_pdf_kendi_klasoru" on storage.objects;
create policy "ders_pdf_kendi_klasoru" on storage.objects
  for select to authenticated
  using (bucket_id = 'ders-pdf' and (storage.foldername(name))[1] = auth.uid()::text);
