-- Milk is a new non-alcoholic root; existing roots and Bevs keep their ids and order.
set search_path = public, extensions;

insert into public.categories (id, name, parent_id, sort_order, is_alcoholic, emoji)
values ('milk', 'Milk', null, 18, false, '🥛')
on conflict (id) do nothing;

insert into public.categories (id, name, parent_id, sort_order, is_alcoholic, emoji) values
  ('plain_milk', 'Plain milk', 'milk', 1, false, null),
  ('flavored_milk', 'Chocolate & flavoured milk', 'milk', 2, false, null),
  ('plant_milk', 'Oat, almond & soy milk', 'milk', 3, false, null)
on conflict (id) do nothing;

-- Refresh category priors after extending the taxonomy, as with earlier root additions.
select public.refresh_global_stats();
