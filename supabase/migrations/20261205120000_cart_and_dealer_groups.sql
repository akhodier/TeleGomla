-- Cart, sources and shipping (feedback from the first resellers, 2026-12-05).
-- 1) A customer can order several products at once: each product is still one orders row,
--    and the rows of one checkout share checkout_id. The fee is charged once per checkout.
-- 2) Products remember when the post went up on the channel (source_posted_at).
-- 3) Resellers group confirmed orders by dealer / channel and mark when they ordered from
--    the dealer (orders.sourced_at), so they buy once per dealer.
-- 4) Each reseller sets their own shipping fees (Cairo & Giza, other governorates, free above).

alter table public.products add column source_posted_at timestamptz;

alter table public.orders
  add column checkout_id uuid,
  add column sourced_at timestamptz;
create index orders_checkout_idx on public.orders (checkout_id) where checkout_id is not null;

alter table public.profiles
  add column ship_fee_local numeric(10, 2) check (ship_fee_local >= 0),
  add column ship_fee_other numeric(10, 2) check (ship_fee_other >= 0),
  add column free_ship_over numeric(10, 2) check (free_ship_over > 0);

-- ---------------------------------------------------------------------------
-- The fee: once per checkout. The first confirmed line of a checkout pays it (or uses a
-- free order); the other lines of the same checkout cost nothing.
create or replace function public.checkout_already_charged(p_checkout uuid, p_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_checkout is not null and exists (
    select 1 from public.ledger_entries l
    join public.orders o on o.id = l.order_id
    where l.kind = 'platform_fee' and o.checkout_id = p_checkout and o.id <> p_order
  );
$$;

create or replace function public.charge_order_fee() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  fee numeric := coalesce((select (value)::text::numeric from public.settings where key = 'platform_fee_per_order'), 0);
  free_n int := coalesce((select (value)::text::int from public.settings where key = 'free_orders'), 0);
  used int;
  bal numeric;
begin
  if new.status <> 'confirmed' or (tg_op = 'UPDATE' and old.status <> 'new') then
    return new;
  end if;
  if exists (select 1 from public.ledger_entries where order_id = new.id and kind = 'platform_fee') then
    return new;
  end if;
  if public.checkout_already_charged(new.checkout_id, new.id) then
    new.platform_fee := 0;
    return new;
  end if;

  select count(*) into used from public.ledger_entries
    where profile_id = new.reseller_id and kind = 'platform_fee';
  if used < free_n or fee <= 0 then
    new.platform_fee := 0;
    insert into public.ledger_entries (profile_id, order_id, kind, amount, note)
    values (new.reseller_id, new.id, 'platform_fee', 0, 'طلب مجاني ' || (used + 1) || ' من ' || free_n);
    return new;
  end if;

  select coalesce(sum(amount), 0) into bal from public.ledger_entries where profile_id = new.reseller_id;
  if bal < fee then
    raise exception 'insufficient_balance' using hint = 'top up to confirm orders';
  end if;
  new.platform_fee := fee;
  insert into public.ledger_entries (profile_id, order_id, kind, amount, note)
  values (new.reseller_id, new.id, 'platform_fee', -fee, 'رسوم طلب ' || new.code);
  return new;
end;
$$;

create or replace function public.charge_order_fee_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  fee numeric := coalesce((select (value)::text::numeric from public.settings where key = 'platform_fee_per_order'), 0);
  free_n int := coalesce((select (value)::text::int from public.settings where key = 'free_orders'), 0);
  used int;
  bal numeric;
begin
  if new.status <> 'confirmed' then return new; end if;
  if public.checkout_already_charged(new.checkout_id, new.id) then return new; end if;
  select count(*) into used from public.ledger_entries where profile_id = new.reseller_id and kind = 'platform_fee';
  if used < free_n or fee <= 0 then
    insert into public.ledger_entries (profile_id, order_id, kind, amount, note)
    values (new.reseller_id, new.id, 'platform_fee', 0, 'طلب مجاني ' || (used + 1) || ' من ' || free_n);
    update public.orders set platform_fee = 0 where id = new.id;
    return new;
  end if;
  select coalesce(sum(amount), 0) into bal from public.ledger_entries where profile_id = new.reseller_id;
  if bal < fee then
    raise exception 'insufficient_balance' using hint = 'top up to confirm orders';
  end if;
  insert into public.ledger_entries (profile_id, order_id, kind, amount, note)
  values (new.reseller_id, new.id, 'platform_fee', -fee, 'رسوم طلب ' || new.code);
  update public.orders set platform_fee = fee where id = new.id;
  return new;
end;
$$;

revoke execute on function public.checkout_already_charged(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.charge_order_fee() from public, anon, authenticated;
revoke execute on function public.charge_order_fee_after_insert() from public, anon, authenticated;
