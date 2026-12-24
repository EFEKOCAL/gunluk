-- Özel içerik: ders kaynaklarındaki kişisel kısımlar (çalışma planları, sınav tarihleri). Depo ve site herkese açık olduğu için
-- açık dosyalarda nötr metin durur; asılları burada, yalnızca sahibine açık.
-- Supabase panelinde SQL Editor'e yapıştırıp çalıştırın. Tekrar çalıştırılabilir.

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
