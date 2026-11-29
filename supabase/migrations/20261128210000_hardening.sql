-- Hardening after the Supabase security advisor run on the first deploy.

-- 1) Trigger functions are never called directly; triggers fire regardless of EXECUTE.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.protect_profile_fields() from public, anon, authenticated;
revoke execute on function public.settle_order() from public, anon, authenticated;
revoke execute on function public.settle_payout() from public, anon, authenticated;

-- 2) RLS helpers are needed by signed-in users only.
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.my_role() from public, anon;
revoke execute on function public.is_approved_dealer(uuid) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.my_role() to authenticated;
grant execute on function public.is_approved_dealer(uuid) to authenticated;

-- 3) Fixed search_path for the updated_at trigger.
alter function public.touch_updated_at() set search_path = public;

-- 4) Dealers must not read customer contact details through the API.
--    The dealer orders page now reads a limited column set on the server.
drop policy "orders read" on public.orders;
create policy "orders read" on public.orders for select using (
  reseller_id = auth.uid() or public.is_admin()
);
