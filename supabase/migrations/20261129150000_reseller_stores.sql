-- Reseller stores and channel-link import.
-- 1) A reseller pastes a public channel link; posts come in as draft products they review,
--    price and publish. 2) Each reseller gets a store page (subdomain or /s/<slug>).
-- 3) Listings remember when they were last shared so resellers can share one by one.

-- ---------------------------------------------------------------------------
-- Store fields on the profile
alter table public.profiles
  add column store_slug text unique
    check (store_slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'),
  add column store_bio text,
  add column store_whatsapp text,
  -- set by the admin when a reseller buys the custom-domain upgrade
  add column custom_domain text unique;

create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and auth.uid() is not null then
    new.role := old.role;
    new.approved := old.approved;
    new.telegram_chat_id := old.telegram_chat_id;
    new.telegram_link_code := old.telegram_link_code;
    new.telegram_user_id := old.telegram_user_id;
    new.custom_domain := old.custom_domain;
  end if;
  return new;
end;
$$;
revoke execute on function public.protect_profile_fields() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Channels a reseller imports from by link (public channels, read from t.me/s/<name>)
create table public.reseller_channels (
  id uuid primary key default gen_random_uuid(),
  reseller_id uuid not null references public.profiles (id) on delete cascade,
  username text not null,
  title text,
  photo_url text,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reseller_id, username)
);
alter table public.reseller_channels enable row level security;
create policy "own channels" on public.reseller_channels for all
  using (reseller_id = auth.uid() or public.is_admin())
  with check (reseller_id = auth.uid());

-- A post imported by link and by forwarding is the same product
create unique index products_reseller_post_idx on public.products (reseller_id, lower(source_chat_username), source_message_id)
  where reseller_id is not null and source_chat_username is not null and source_message_id is not null;

-- ---------------------------------------------------------------------------
-- Listings: show in the store or not, and when the reseller last shared it
alter table public.listings
  add column in_store boolean not null default true,
  add column last_shared_at timestamptz,
  add column share_count int not null default 0;
