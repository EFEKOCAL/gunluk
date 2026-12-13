-- Kayıtlı öğün şablonları. Kalemler meal_entries ile aynı alanları (kayıt anındaki değerler kopyası) taşır;
-- besin sonradan değişse ya da silinse şablon etkilenmez. food_id null = elle kalori girişi.
create table if not exists public.meal_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  created_at timestamptz default now()
);

create unique index if not exists meal_templates_user_name on public.meal_templates (user_id, lower(name));

grant select, insert, update, delete on public.meal_templates to authenticated;
alter table public.meal_templates enable row level security;

drop policy if exists "meal_templates_kendi_satirlari" on public.meal_templates;
create policy "meal_templates_kendi_satirlari" on public.meal_templates
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create table if not exists public.meal_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.meal_templates on delete cascade,
  position smallint not null default 0,
  food_id uuid references public.foods on delete set null,
  name text not null,
  amount numeric(8,2) check (amount > 0),
  unit_label text,
  grams numeric(7,1) check (grams is null or grams >= 0),
  kcal numeric(7,1) not null check (kcal >= 0),
  protein numeric(6,1) not null default 0 check (protein >= 0),
  carb numeric(6,1) not null default 0 check (carb >= 0),
  fat numeric(6,1) not null default 0 check (fat >= 0),
  approx boolean not null default false
);

create index if not exists meal_template_items_template on public.meal_template_items (template_id);

grant select, insert, update, delete on public.meal_template_items to authenticated;
alter table public.meal_template_items enable row level security;

drop policy if exists "meal_template_items_kendi_satirlari" on public.meal_template_items;
create policy "meal_template_items_kendi_satirlari" on public.meal_template_items
  for all
  using (exists (select 1 from public.meal_templates t where t.id = template_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.meal_templates t where t.id = template_id and t.user_id = auth.uid()));
