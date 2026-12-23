create table public.xm_stock_adjustments (
  request_id uuid primary key,
  product_id uuid not null references public.products(id),
  adjusted_by uuid not null,
  adjusted_at timestamptz not null default now(),
  reason text not null check (reason in ('sample','pilot','received','count')),
  quantity integer not null check (quantity >= 0),
  before_cases bigint,
  after_cases bigint not null check (after_cases >= 0)
);
alter table public.xm_stock_adjustments enable row level security;
revoke all on public.xm_stock_adjustments from public, anon, authenticated;
grant select on public.xm_stock_adjustments to authenticated;
create policy admin_stock_history on public.xm_stock_adjustments
  for select to authenticated using ((select public.is_admin()));
create index xm_adjustment_history on public.xm_stock_adjustments(product_id, adjusted_at desc);

create function public.xm_adjust_stock(
  p_request uuid, p_product uuid, p_expected bigint, p_reason text, p_quantity integer
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  previous public.xm_stock_adjustments%rowtype;
  available bigint;
  remaining bigint;
begin
  if auth.uid() is null or public.is_admin() is not true then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if p_request is null or p_quantity is null or p_quantity < 0
    or p_reason is null or p_reason not in ('sample','pilot','received','count')
    or (p_reason <> 'count' and p_quantity = 0) then
    raise exception 'Invalid inventory adjustment';
  end if;

  perform 1 from public.products where id=p_product and active for update;
  if not found then raise exception 'Refresh the catalog to check this product'; end if;
  select * into previous from public.xm_stock_adjustments where request_id=p_request;
  if found then
    if previous.product_id=p_product and previous.adjusted_by=auth.uid()
      and previous.reason=p_reason and previous.quantity=p_quantity
      and previous.before_cases is not distinct from p_expected then
      return previous.after_cases;
    end if;
    raise exception 'Adjustment reference already used';
  end if;

  perform 1 from public.xm_stock_opening where product_id=p_product for update;
  select available_cases into available from public.xm_catalog_stock() where product_id=p_product;
  if available is distinct from p_expected or (available is null and p_reason <> 'count') then
    raise exception 'Stock changed. Reopen inventory to review the latest count.' using errcode='P0002';
  end if;
  remaining := case p_reason
    when 'count' then p_quantity
    when 'received' then available + p_quantity
    else available - p_quantity end;
  if remaining < 0 then raise exception 'Insufficient cases'; end if;
  if remaining is not distinct from available then raise exception 'Count already matches'; end if;

  -- Keep the original cutoff so existing orders and later cancellations still reconcile.
  if available is null then
    insert into public.xm_stock_opening(product_id,cases,starts_at)
      values(p_product,remaining,clock_timestamp());
  else
    update public.xm_stock_opening set cases=cases+(remaining-available) where product_id=p_product;
  end if;
  insert into public.xm_stock_adjustments
    (request_id,product_id,adjusted_by,reason,quantity,before_cases,after_cases)
    values(p_request,p_product,auth.uid(),p_reason,p_quantity,available,remaining);
  return remaining;
end;
$$;
revoke all on function public.xm_adjust_stock(uuid,uuid,bigint,text,integer) from public, anon;
grant execute on function public.xm_adjust_stock(uuid,uuid,bigint,text,integer) to authenticated;
