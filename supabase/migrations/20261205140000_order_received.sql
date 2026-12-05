-- When the goods for an order line reached the reseller from the dealer. With a cart from
-- several dealers, the reseller ships once everything has arrived, or each dealer ships its part.
alter table public.orders add column received_at timestamptz;
