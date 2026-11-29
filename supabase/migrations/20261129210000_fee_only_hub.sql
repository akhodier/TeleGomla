-- Fee-only hub. TeleGomla never holds the customer's cash: whoever has the item ships it
-- with their own courier and collects cash on delivery. The platform earns a fee per order,
-- paid from a prepaid balance the reseller tops up (InstaPay / wallet), with the first
-- N orders free.

alter type public.ledger_kind add value if not exists 'topup';

insert into public.settings (key, value) values
  ('free_orders', '10'),
  ('topup_instructions', '"حوّل المبلغ على إنستاباي واكتب رقم العملية هنا"')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Top-up requests: the reseller transfers money, then the admin approves the request
create type public.topup_status as enum ('requested', 'approved', 'rejected');
create table public.topups (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  amount numeric(10, 2) not null check (amount > 0),
  method text,
  reference text,
  status public.topup_status not null default 'requested',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.topups enable row level security;
create policy "own topups" on public.topups for select using (profile_id = auth.uid() or public.is_admin());
create policy "request topup" on public.topups for insert with check (profile_id = auth.uid() and status = 'requested');

create or replace function public.settle_topup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status = 'requested' then
    insert into public.ledger_entries (profile_id, kind, amount, note)
    values (new.profile_id, 'topup', new.amount, coalesce('شحن رصيد ' || new.reference, 'شحن رصيد'));
    new.decided_at := now();
  elsif new.status = 'rejected' and old.status = 'requested' then
    new.decided_at := now();
  end if;
  return new;
end;
$$;
create trigger topups_settle before update of status on public.topups
  for each row execute function public.settle_topup();

-- ---------------------------------------------------------------------------
-- The fee: charged once, when an order becomes confirmed (by the reseller after calling the
-- customer, or when a reseller types in a phone order). Free for the first N orders.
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
-- AFTER INSERT can't change the row, so inserts are charged in a BEFORE trigger too.
-- The ledger row references the order, so for inserts the charge runs after the row exists.
create or replace function public.charge_order_fee_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  fee numeric := coalesce((select (value)::text::numeric from public.settings where key = 'platform_fee_per_order'), 0);
  free_n int := coalesce((select (value)::text::int from public.settings where key = 'free_orders'), 0);
  used int;
  bal numeric;
begin
  if new.status <> 'confirmed' then return new; end if;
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

create trigger orders_charge_fee before update of status on public.orders
  for each row execute function public.charge_order_fee();
create trigger orders_charge_fee_insert after insert on public.orders
  for each row execute function public.charge_order_fee_after_insert();

-- No more money moving through the platform on delivery or refusal
drop trigger if exists orders_settle on public.orders;

-- The fee is only known at confirmation
alter table public.orders alter column platform_fee set default 0;

revoke execute on function public.settle_topup() from public, anon, authenticated;
revoke execute on function public.charge_order_fee() from public, anon, authenticated;
revoke execute on function public.charge_order_fee_after_insert() from public, anon, authenticated;
