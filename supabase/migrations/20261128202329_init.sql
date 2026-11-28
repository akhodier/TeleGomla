-- Telegram resellers MVP: initial schema
-- Roles: dealer (wholesale seller with a Telegram channel), reseller (freelancer), admin (platform)

-- gen_random_uuid() is built into Postgres 13+

create type public.user_role as enum ('dealer', 'reseller', 'admin');
create type public.product_status as enum ('draft', 'active', 'archived');
create type public.order_status as enum (
  'new',          -- customer submitted the order page
  'confirmed',    -- reseller called the customer and confirmed
  'accepted',     -- dealer accepted and is preparing it
  'shipped',      -- courier booked / picked up
  'delivered',    -- courier delivered and collected cash
  'refused',      -- customer refused at the door
  'returned',     -- item back with the dealer
  'cancelled'
);
create type public.ledger_kind as enum (
  'reseller_margin', 'dealer_wholesale', 'platform_fee', 'refusal_fee', 'payout', 'adjustment'
);
create type public.payout_status as enum ('requested', 'paid', 'rejected');

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'reseller',
  full_name text not null default '',
  phone text,
  -- dealer fields
  store_name text,
  telegram_chat_id bigint unique,       -- the dealer's channel, set when the bot is added
  telegram_link_code text unique,       -- one-time code the dealer sends to the bot to link the channel
  approved boolean not null default false,
  -- payout details (resellers and dealers)
  payout_method text,                   -- instapay | wallet | bank
  payout_details text,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- profiles RLS hides other users' rows, so policies check dealer approval through this helper
create or replace function public.is_approved_dealer(dealer uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = dealer and role = 'dealer' and approved);
$$;

create or replace function public.my_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

-- Create a profile automatically on sign-up. Role comes from sign-up metadata, never admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  requested text := coalesce(new.raw_user_meta_data ->> 'role', 'reseller');
begin
  insert into public.profiles (id, role, full_name, phone, store_name, telegram_link_code)
  values (
    new.id,
    case when requested = 'dealer' then 'dealer'::public.user_role else 'reseller'::public.user_role end,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'phone',
    new.raw_user_meta_data ->> 'store_name',
    case when requested = 'dealer' then upper(substr(md5(gen_random_uuid()::text), 1, 8)) end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users may edit their own profile, but not role / approval / telegram link
create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and auth.uid() is not null then
    new.role := old.role;
    new.approved := old.approved;
    new.telegram_chat_id := old.telegram_chat_id;
    new.telegram_link_code := old.telegram_link_code;
  end if;
  return new;
end;
$$;

create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------------------------------------------------------------------------
-- Raw Telegram posts, kept for re-parsing and audit
create table public.telegram_posts (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  chat_id bigint not null,
  message_id bigint not null,
  media_group_id text,
  caption text,
  photo_file_ids text[] not null default '{}',
  parsed jsonb,
  created_at timestamptz not null default now(),
  unique (chat_id, message_id)
);

-- ---------------------------------------------------------------------------
-- Products
create table public.products (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.profiles (id) on delete cascade,
  source_post_id uuid references public.telegram_posts (id) on delete set null,
  media_group_id text,
  title text not null,
  description text not null default '',
  category text not null default 'fashion',
  wholesale_price numeric(10, 2) not null check (wholesale_price >= 0),
  suggested_price numeric(10, 2),
  sizes text[] not null default '{}',
  colors text[] not null default '{}',
  images text[] not null default '{}',   -- public storage URLs
  in_stock boolean not null default true,
  status public.product_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_dealer_idx on public.products (dealer_id);
create index products_active_idx on public.products (status, in_stock, created_at desc);
create unique index products_media_group_idx on public.products (dealer_id, media_group_id) where media_group_id is not null;

-- ---------------------------------------------------------------------------
-- Reseller listings: a reseller's price for a product, shared as a short link
create table public.listings (
  id uuid primary key default gen_random_uuid(),
  reseller_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  selling_price numeric(10, 2) not null check (selling_price > 0),
  slug text not null unique,
  created_at timestamptz not null default now(),
  unique (reseller_id, product_id)
);

-- ---------------------------------------------------------------------------
-- Orders
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  listing_id uuid references public.listings (id) on delete set null,
  product_id uuid not null references public.products (id),
  dealer_id uuid not null references public.profiles (id),
  reseller_id uuid not null references public.profiles (id),
  customer_name text not null,
  customer_phone text not null,
  governorate text not null,
  city text not null default '',
  address text not null,
  size text,
  color text,
  quantity int not null default 1 check (quantity between 1 and 20),
  notes text,
  -- prices are copied at order time
  wholesale_price numeric(10, 2) not null,
  selling_price numeric(10, 2) not null,
  shipping_fee numeric(10, 2) not null default 0,
  platform_fee numeric(10, 2) not null default 0,
  status public.order_status not null default 'new',
  courier text,
  courier_delivery_id text,
  tracking_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_reseller_idx on public.orders (reseller_id, created_at desc);
create index orders_dealer_idx on public.orders (dealer_id, created_at desc);
create index orders_status_idx on public.orders (status);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  status public.order_status not null,
  note text,
  actor_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Money: append-only ledger. Balance = sum(amount) per profile.
create table public.ledger_entries (
  id bigint generated always as identity primary key,
  profile_id uuid references public.profiles (id),   -- null = platform
  order_id uuid references public.orders (id),
  payout_id uuid,
  kind public.ledger_kind not null,
  amount numeric(10, 2) not null,                  -- positive = owed to the profile
  note text,
  created_at timestamptz not null default now()
);
create index ledger_profile_idx on public.ledger_entries (profile_id);
create unique index ledger_once_per_order on public.ledger_entries (order_id, kind, profile_id) where order_id is not null;

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id),
  amount numeric(10, 2) not null check (amount > 0),
  method text,
  details text,
  status public.payout_status not null default 'requested',
  reference text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- Platform settings (fees etc.)
create table public.settings (
  key text primary key,
  value jsonb not null
);
insert into public.settings (key, value) values
  ('platform_fee_per_order', '15'),
  ('default_shipping_fee', '70'),
  ('refusal_fee', '35'),
  ('category', '"fashion"');

-- updated_at helper
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end; $$;
create trigger products_touch before update on public.products for each row execute function public.touch_updated_at();
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Settle an order when it reaches a final state. Idempotent thanks to ledger_once_per_order.
-- delivered: reseller gets margin, dealer gets wholesale minus platform fee, platform gets fee.
-- refused/returned: reseller is charged the refusal fee (covers return shipping).
create or replace function public.settle_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  qty int := new.quantity;
  refusal numeric := coalesce((select (value)::text::numeric from public.settings where key = 'refusal_fee'), 0);
begin
  if new.status = old.status then return new; end if;
  -- order_events rows are written by the app, which knows the acting user

  if new.status = 'delivered' then
    insert into public.ledger_entries (profile_id, order_id, kind, amount, note) values
      (new.reseller_id, new.id, 'reseller_margin', (new.selling_price - new.wholesale_price) * qty, 'Margin for order ' || new.code),
      (new.dealer_id,   new.id, 'dealer_wholesale', new.wholesale_price * qty - new.platform_fee, 'Wholesale for order ' || new.code)
    on conflict do nothing;
    insert into public.ledger_entries (profile_id, order_id, kind, amount, note) values
      (null, new.id, 'platform_fee', new.platform_fee, 'Fee for order ' || new.code)
    on conflict do nothing;
  elsif new.status = 'refused' and refusal > 0 then
    insert into public.ledger_entries (profile_id, order_id, kind, amount, note) values
      (new.reseller_id, new.id, 'refusal_fee', -refusal, 'Refused order ' || new.code)
    on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger orders_settle after update of status on public.orders
  for each row execute function public.settle_order();

-- When a payout is marked paid, debit the balance once.
create or replace function public.settle_payout() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'paid' and old.status <> 'paid' then
    insert into public.ledger_entries (profile_id, payout_id, kind, amount, note)
    values (new.profile_id, new.id, 'payout', -new.amount, coalesce('Payout ' || new.reference, 'Payout'));
    new.paid_at := now();
  end if;
  return new;
end;
$$;
create trigger payouts_settle before update of status on public.payouts
  for each row execute function public.settle_payout();

create or replace view public.balances with (security_invoker = true) as
  select profile_id, sum(amount)::numeric(12, 2) as balance
  from public.ledger_entries
  where profile_id is not null
  group by profile_id;

-- ---------------------------------------------------------------------------
-- Row level security
alter table public.profiles enable row level security;
alter table public.telegram_posts enable row level security;
alter table public.products enable row level security;
alter table public.listings enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.payouts enable row level security;
alter table public.settings enable row level security;

-- profiles
create policy "own profile read" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "own profile update" on public.profiles for update using (id = auth.uid() or public.is_admin());

-- telegram posts: dealer and admin
create policy "dealer posts" on public.telegram_posts for select using (dealer_id = auth.uid() or public.is_admin());

-- products: active ones visible to any signed-in user; dealers manage their own
create policy "browse active products" on public.products for select
  using (
    (status = 'active' and auth.uid() is not null and public.is_approved_dealer(dealer_id))
    or dealer_id = auth.uid() or public.is_admin()
  );
create policy "dealer insert products" on public.products for insert
  with check (dealer_id = auth.uid() and public.my_role() = 'dealer');
create policy "dealer update products" on public.products for update
  using (dealer_id = auth.uid() or public.is_admin());
create policy "dealer delete products" on public.products for delete
  using (dealer_id = auth.uid() or public.is_admin());

-- listings: resellers manage their own (public order pages are served with the service role)
create policy "reseller listings read" on public.listings for select using (reseller_id = auth.uid() or public.is_admin());
create policy "reseller listings insert" on public.listings for insert
  with check (reseller_id = auth.uid() and public.my_role() = 'reseller');
create policy "reseller listings update" on public.listings for update using (reseller_id = auth.uid());
create policy "reseller listings delete" on public.listings for delete using (reseller_id = auth.uid());

-- orders: reseller sees own; dealer sees own once confirmed; status changes go through server actions
create policy "orders read" on public.orders for select using (
  reseller_id = auth.uid()
  or (dealer_id = auth.uid() and status <> 'new' and status <> 'cancelled')
  or public.is_admin()
);
create policy "order events read" on public.order_events for select using (
  exists (select 1 from public.orders o where o.id = order_id
          and (o.reseller_id = auth.uid() or o.dealer_id = auth.uid()))
  or public.is_admin()
);

-- money
create policy "own ledger" on public.ledger_entries for select using (profile_id = auth.uid() or public.is_admin());
create policy "own payouts" on public.payouts for select using (profile_id = auth.uid() or public.is_admin());
create policy "request payout" on public.payouts for insert with check (profile_id = auth.uid() and status = 'requested');

-- settings: readable by signed-in users, writable by admin
create policy "settings read" on public.settings for select using (auth.uid() is not null);
create policy "settings write" on public.settings for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage bucket for product photos (public read; writes via service role)
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true)
on conflict (id) do nothing;
