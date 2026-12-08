create or replace function public.product_rarities()
returns table (rarity_name text, rarity_color text, item_count bigint)
language sql stable security invoker set search_path = public as $$
  select p.rarity_name, max(p.rarity_color), count(*)
  from public.products p
  where p.hidden = false and p.rarity_name is not null
  group by p.rarity_name
  order by max(p.rarity_rank) desc, p.rarity_name
$$;
grant execute on function public.product_rarities() to anon, authenticated, service_role;