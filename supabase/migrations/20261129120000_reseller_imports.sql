-- Reseller imports: a reseller forwards a post from any Telegram channel to the bot.
-- The product belongs to the reseller (no dealer on the platform). The reseller buys
-- from the dealer and hands the item to the courier; the platform books Bosta, collects
-- cash on delivery and pays the reseller the sale price minus the platform fee.

-- 1) Link a reseller's Telegram account to their profile (/start CODE in the bot)
alter table public.profiles add column telegram_user_id bigint unique;

update public.profiles
set telegram_link_code = upper(substr(md5(gen_random_uuid()::text), 1, 8))
where telegram_link_code is null;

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
    upper(substr(md5(gen_random_uuid()::text), 1, 8))
  );
  return new;
end;
$$;

create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and auth.uid() is not null then
    new.role := old.role;
    new.approved := old.approved;
    new.telegram_chat_id := old.telegram_chat_id;
    new.telegram_link_code := old.telegram_link_code;
    new.telegram_user_id := old.telegram_user_id;
  end if;
  return new;
end;
$$;

-- 2) Products owned by a reseller instead of a dealer
alter table public.products alter column dealer_id drop not null;
alter table public.products
  add column reseller_id uuid references public.profiles (id) on delete cascade,
  add column source_chat_id bigint,
  add column source_chat_title text,
  add column source_chat_username text,
  add column source_message_id bigint,
  add constraint products_one_owner check ((dealer_id is null) <> (reseller_id is null));
create index products_reseller_idx on public.products (reseller_id) where reseller_id is not null;
create unique index products_reseller_album_idx on public.products (reseller_id, media_group_id)
  where reseller_id is not null and media_group_id is not null;
create unique index products_reseller_source_idx on public.products (reseller_id, source_chat_id, source_message_id)
  where reseller_id is not null and source_message_id is not null;

-- Reseller imports stay private to their owner (other resellers can't see them)
drop policy "browse active products" on public.products;
create policy "browse active products" on public.products for select
  using (
    (status = 'active' and auth.uid() is not null and dealer_id is not null and public.is_approved_dealer(dealer_id))
    or dealer_id = auth.uid() or reseller_id = auth.uid() or public.is_admin()
  );
drop policy "dealer update products" on public.products;
create policy "dealer update products" on public.products for update
  using (dealer_id = auth.uid() or reseller_id = auth.uid() or public.is_admin());
drop policy "dealer delete products" on public.products;
create policy "dealer delete products" on public.products for delete
  using (dealer_id = auth.uid() or reseller_id = auth.uid() or public.is_admin());

-- 3) Orders for reseller imports have no dealer; the reseller says where Bosta picks up
alter table public.orders alter column dealer_id drop not null;
alter table public.orders add column pickup_address text;

-- 4) Settlement: with no dealer, the reseller paid the dealer, so they get the whole
--    sale price minus the platform fee.
create or replace function public.settle_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  qty int := new.quantity;
  refusal numeric := coalesce((select (value)::text::numeric from public.settings where key = 'refusal_fee'), 0);
begin
  if new.status = old.status then return new; end if;

  if new.status = 'delivered' then
    if new.dealer_id is null then
      insert into public.ledger_entries (profile_id, order_id, kind, amount, note) values
        (new.reseller_id, new.id, 'reseller_margin', new.selling_price * qty - new.platform_fee, 'Sale for order ' || new.code)
      on conflict do nothing;
    else
      insert into public.ledger_entries (profile_id, order_id, kind, amount, note) values
        (new.reseller_id, new.id, 'reseller_margin', (new.selling_price - new.wholesale_price) * qty, 'Margin for order ' || new.code),
        (new.dealer_id,   new.id, 'dealer_wholesale', new.wholesale_price * qty - new.platform_fee, 'Wholesale for order ' || new.code)
      on conflict do nothing;
    end if;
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

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.protect_profile_fields() from public, anon, authenticated;
revoke execute on function public.settle_order() from public, anon, authenticated;
