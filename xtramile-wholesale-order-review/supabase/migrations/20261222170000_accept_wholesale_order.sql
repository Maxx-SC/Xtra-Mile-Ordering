alter table public.orders add column accepted_at timestamptz;
create function public.xm_accept_wholesale_order(p_order_id uuid)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare accepted timestamptz;
begin
 if auth.uid() is null or not exists(select 1 from public.admin_users where user_id=auth.uid()) then
   raise exception 'Administrator required' using errcode='42501';
 end if;
 update public.orders set accepted_at=now()
 where id=p_order_id and order_status='new' and accepted_at is null
 and confirmed_delivery_date is null and not requires_quote and subtotal>0
 and not is_test and (square_environment is null or square_environment='production')
 and invoice_sync_status='pending' and square_invoice_id is null
 and square_invoice_number is null and square_invoice_status is null
 and square_order_id is null and invoice_processing_token is null
 returning accepted_at into accepted;
 if not found then raise exception 'Order not eligible for confirmation. Refresh Orders.'; end if;
 return accepted;
end;
$$;
revoke all on function public.xm_accept_wholesale_order(uuid) from public,anon;
grant execute on function public.xm_accept_wholesale_order(uuid) to authenticated;
notify pgrst,'reload schema';