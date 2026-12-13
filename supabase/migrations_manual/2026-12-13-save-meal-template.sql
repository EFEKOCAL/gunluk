-- Öğün şablonunu tek transaction'da kaydeder: aynı adlı (lower(name)) şablon varsa kalemleri değiştirilir
-- (şablon id'si korunur), yoksa yeni şablon açılır. Hata olursa hiçbir şey değişmez.
create or replace function public.save_meal_template(p_name text, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_name text := btrim(p_name);
  v_id uuid;
begin
  if v_name is null or length(v_name) not between 1 and 80 then
    raise exception 'Şablon adı 1 ile 80 karakter arasında olmalı.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Şablonda en az bir kalem olmalı.';
  end if;

  select t.id into v_id from public.meal_templates t
  where t.user_id = auth.uid() and lower(t.name) = lower(v_name);

  if v_id is null then
    insert into public.meal_templates (name) values (v_name) returning id into v_id;
  else
    update public.meal_templates set name = v_name where id = v_id;
    delete from public.meal_template_items where template_id = v_id;
  end if;

  insert into public.meal_template_items (template_id, position, food_id, name, amount, unit_label, grams, kcal, protein, carb, fat, approx)
  select v_id, (e.ord - 1)::smallint, (e.item->>'food_id')::uuid, e.item->>'name', (e.item->>'amount')::numeric,
         e.item->>'unit_label', (e.item->>'grams')::numeric, (e.item->>'kcal')::numeric,
         coalesce((e.item->>'protein')::numeric, 0), coalesce((e.item->>'carb')::numeric, 0),
         coalesce((e.item->>'fat')::numeric, 0), coalesce((e.item->>'approx')::boolean, false)
  from jsonb_array_elements(p_items) with ordinality as e(item, ord);
  return v_id;
end;
$$;
revoke all on function public.save_meal_template(text, jsonb) from public, anon;
grant execute on function public.save_meal_template(text, jsonb) to authenticated;
