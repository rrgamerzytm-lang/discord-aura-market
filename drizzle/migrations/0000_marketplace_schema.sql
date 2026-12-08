
create type public.app_role as enum ('admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Users read own roles" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now()
);
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Read own profile or admin" on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id, new.email,
    coalesce(nullif(new.raw_user_meta_data->>'display_name',''), nullif(new.raw_user_meta_data->>'full_name',''), nullif(new.raw_user_meta_data->>'name',''), split_part(coalesce(new.email,'customer'), '@', 1))
  ) on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'user') on conflict do nothing;
  if lower(new.email) = 'kingascends@gmail.com' then
    insert into public.user_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- products
create table public.products (
  id text primary key,
  source text not null default 'manual' check (source in ('api','manual')),
  name text not null,
  type text not null default 'Other',
  category text not null default 'other' check (category in ('avatar-decorations','profile-effects','nameplates','bundles','other')),
  rarity_name text,
  rarity_color text,
  rarity_rank integer not null default 0,
  price_amount numeric,
  price_label text,
  price_currency text,
  price_regular numeric,
  override_price_usd numeric check (override_price_usd is null or override_price_usd >= 0),
  usd_price numeric generated always as (coalesce(override_price_usd, case when price_currency = 'USD' then price_amount end)) stored,
  image_card text,
  image_render text,
  badge text,
  section_title text,
  available_from timestamptz,
  available_until timestamptz,
  until_label text,
  sold_out boolean not null default false,
  upcoming boolean not null default false,
  bundle jsonb,
  contents jsonb not null default '[]'::jsonb,
  description text,
  hidden boolean not null default false,
  stock integer check (stock is null or stock >= 0),
  in_current_shop boolean not null default true,
  position integer not null default 0,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_category_idx on public.products (category);
create index products_usd_price_idx on public.products (usd_price);
create index products_first_seen_idx on public.products (first_seen_at desc);
create index products_name_idx on public.products (lower(name));
create index products_section_idx on public.products (section_title);
create index products_source_idx on public.products (source, last_seen_at);
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant all on public.products to service_role;
alter table public.products enable row level security;
create policy "Anyone reads visible products" on public.products for select to anon, authenticated using (hidden = false);
create policy "Admins read all products" on public.products for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "Admins insert products" on public.products for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins update products" on public.products for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins delete products" on public.products for delete to authenticated using (public.has_role(auth.uid(), 'admin') and source = 'manual');

-- orders
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null,
  email text not null,
  status text not null default 'order_received' check (status in ('order_received','payment_confirmed','awaiting_fulfillment','processing','completed','failed_refunded')),
  total_usd numeric not null check (total_usd >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status);
create index orders_created_idx on public.orders (created_at desc);
grant select, update on public.orders to authenticated;
grant all on public.orders to service_role;
alter table public.orders enable row level security;
create policy "Read own orders or admin" on public.orders for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "Admins update orders" on public.orders for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text not null,
  name text not null,
  type text,
  image text,
  unit_price_usd numeric not null check (unit_price_usd >= 0),
  quantity integer not null default 1 check (quantity between 1 and 10)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);
grant select on public.order_items to authenticated;
grant all on public.order_items to service_role;
alter table public.order_items enable row level security;
create policy "Read own order items or admin" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_role(auth.uid(), 'admin'))));

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  method text not null,
  network text,
  amount_usd numeric not null,
  crypto_amount text,
  address text,
  tx_reference text,
  status text not null default 'pending' check (status in ('pending','confirmed','expired','refunded')),
  is_test boolean not null default true,
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_status_idx on public.payments (status);
grant select, update on public.payments to authenticated;
grant all on public.payments to service_role;
alter table public.payments enable row level security;
create policy "Read own payments or admin" on public.payments for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_role(auth.uid(), 'admin'))));
create policy "Admins update payments" on public.payments for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create table public.fulfillment_records (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  stage text not null,
  note text,
  delivery_info text,
  simulated boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index fulfillment_order_idx on public.fulfillment_records (order_id, created_at);
grant select, insert on public.fulfillment_records to authenticated;
grant all on public.fulfillment_records to service_role;
alter table public.fulfillment_records enable row level security;
create policy "Read own fulfillment or admin" on public.fulfillment_records for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.has_role(auth.uid(), 'admin'))));
create policy "Admins insert fulfillment" on public.fulfillment_records for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));

-- reviews
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  order_id uuid references public.orders(id) on delete set null,
  product_id text,
  display_name text not null,
  rating integer not null check (rating between 1 and 5),
  body text not null,
  verified_purchase boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index reviews_status_idx on public.reviews (status, created_at desc);
create index reviews_user_idx on public.reviews (user_id);
create index reviews_order_idx on public.reviews (order_id);
grant select (id, product_id, display_name, rating, body, verified_purchase, status, created_at) on public.reviews to anon;
grant select, update, delete on public.reviews to authenticated;
grant all on public.reviews to service_role;
alter table public.reviews enable row level security;
create policy "Anyone reads approved reviews" on public.reviews for select to anon, authenticated using (status = 'approved');
create policy "Read own reviews or admin" on public.reviews for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "Admins update reviews" on public.reviews for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins delete reviews" on public.reviews for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- support
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null unique,
  user_id uuid,
  name text not null,
  email text not null,
  category text not null default 'general',
  order_number text,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  admin_reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tickets_user_idx on public.support_tickets (user_id, created_at desc);
create index tickets_status_idx on public.support_tickets (status, created_at desc);
grant select, update on public.support_tickets to authenticated;
grant all on public.support_tickets to service_role;
alter table public.support_tickets enable row level security;
create policy "Read own tickets or admin" on public.support_tickets for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "Admins update tickets" on public.support_tickets for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- sync
create table public.sync_state (
  id text primary key,
  etag text,
  last_checked_at timestamptz,
  last_success_at timestamptz,
  next_check_at timestamptz not null default now(),
  shop_date text,
  source_updated_at timestamptz,
  item_count integer,
  last_error text,
  attribution_url text
);
grant select on public.sync_state to anon, authenticated;
grant all on public.sync_state to service_role;
alter table public.sync_state enable row level security;
create policy "Anyone reads sync state" on public.sync_state for select to anon, authenticated using (true);
insert into public.sync_state (id, attribution_url) values ('discord-shop', 'https://itemshop.gg/discord');

create table public.api_sync_records (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null,
  outcome text not null,
  http_status integer,
  item_count integer,
  message text,
  duration_ms integer,
  created_at timestamptz not null default now()
);
create index api_sync_created_idx on public.api_sync_records (created_at desc);
grant select on public.api_sync_records to authenticated;
grant all on public.api_sync_records to service_role;
alter table public.api_sync_records enable row level security;
create policy "Admins read sync log" on public.api_sync_records for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));
