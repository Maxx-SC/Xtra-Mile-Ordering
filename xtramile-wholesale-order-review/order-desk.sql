begin;
create table if not exists public.xm_order_archive (
 order_id uuid primary key references public.orders(id) on delete cascade,
 archived_by uuid not null, archived_at timestamptz not null default now()
);
alter table public.xm_order_archive enable row level security;
revoke all on public.xm_order_archive from public,anon,authenticated;

create or replace function public.xm_order_desk(
 operation text, target uuid default null, expected jsonb default null, changes jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 o public.orders%rowtype;
 lines jsonb;
 snapshot jsonb;
 quote jsonb;
 total numeric;
 items jsonb;
begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Admin access required'; end if;
 if operation='list' then
  return coalesce((select jsonb_agg(order_id) from public.xm_order_archive),'[]'::jsonb);
 end if;
 select * into strict o from public.orders where id=target for update;
 if operation in ('archive','restore') then
  if operation='restore' then
   delete from public.xm_order_archive where order_id=target;
  elsif o.is_test is true or o.square_environment::text='sandbox' or
        o.id='6b47047d-bcb9-4782-a7fd-92d0ffa34adf' or exists(
         select 1 from public.customers c where c.id=o.customer_id and lower(trim(c.business_name))='xtra-mile internal validation') then
   insert into public.xm_order_archive(order_id,archived_by) values(target,auth.uid()) on conflict do nothing;
  else raise exception 'Only tests and internal validation orders can be archived';
  end if;
  return jsonb_build_object('id',target);
 end if;
 if o.order_status is distinct from 'new' or o.confirmed_delivery_date is not null
 or o.square_invoice_number is not null or o.square_invoice_status is not null
 or o.square_order_id is not null or o.square_invoice_id is not null
 or o.delivery_confirmed_at is not null or o.invoice_attempt_count>0
 or o.invoice_sync_status::text in ('failed','manual_review','processing','retry')
 or exists(select 1 from public.invoice_processing_queue where order_id=target)
 or exists(select 1 from public.invoice_sync_payloads where order_id=target)
 or exists(select 1 from public.xm_order_archive where order_id=target)
 then raise exception 'Order locked. Refresh Orders to check delivery and invoice status.'; end if;
 perform 1 from public.order_items where order_id=target order by product_id for update;
 select coalesce(jsonb_agg(jsonb_build_object('id',i.product_id,'qty',i.quantity_cases,'price',i.unit_price,
 'amount',i.line_total,'sku',p.sku) order by i.product_id),'[]'::jsonb) into lines
 from public.order_items i left join public.products p on p.id=i.product_id where i.order_id=target;
 snapshot:=jsonb_build_object('id',target,'customer',o.customer_id,'date',o.requested_delivery_date,
 'notes',o.customer_notes,'subtotal',o.subtotal,'quote',o.requires_quote,'lines',lines);
 if operation='read' then return snapshot; end if;
 if operation is distinct from 'save' or expected is distinct from snapshot then raise exception 'Order changed. Close and reopen it before saving.'; end if;
 if not coalesce(changes ?& array['date','notes','qty'],false) or jsonb_typeof(changes->'qty')<>'object'
 or length(changes->>'notes')>500 or jsonb_typeof(changes->'notes')<>'string' then raise exception 'Check order fields'; end if;
 total:=o.subtotal;
 if changes->'qty'<>'{}'::jsonb then
  if o.requires_quote is not false or o.subtotal is null or exists(
   select 1 from jsonb_each_text(changes->'qty') q where q.value is null or q.value !~ '^[1-9][0-9]{0,2}$'
    or not exists(select 1 from public.order_items i where i.order_id=target and i.product_id::text=q.key))
   or exists(select 1 from public.order_items i where i.order_id=target and (i.unit_price is null or i.line_total is distinct from round(i.unit_price*i.quantity_cases,2)))
   or o.subtotal is distinct from (select sum(line_total) from public.order_items where order_id=target)
  then raise exception 'This order requires a pricing review'; end if;
  select jsonb_agg(jsonb_build_object('product_id',i.product_id,'quantity_cases',coalesce((changes->'qty'->>i.product_id::text)::int,i.quantity_cases)) order by i.product_id),
   sum(round(i.unit_price*coalesce((changes->'qty'->>i.product_id::text)::int,i.quantity_cases),2))
   into items,total from public.order_items i where i.order_id=target;
  -- Reuse the portal's read-only pricing review. Never supply a checkout request ID.
  quote:=public.xm_admin_checkout(p_customer=>o.customer_id,p_items=>items,p_date=>nullif(changes->>'date','')::date,p_notes=>nullif(changes->>'notes',''));
  if (quote->>'requires_quote')::boolean is not false or (quote->>'subtotal')::numeric is distinct from total
  then raise exception 'Pricing tier or quote changed. Review pricing before changing quantities.'; end if;
  update public.order_items i set quantity_cases=q.value::int,line_total=round(i.unit_price*q.value::int,2)
   from jsonb_each_text(changes->'qty') q where i.order_id=target and i.product_id::text=q.key;
 end if;
 update public.orders set requested_delivery_date=nullif(changes->>'date','')::date,
 customer_notes=nullif(changes->>'notes',''),subtotal=total where id=target;
 return jsonb_build_object('id',target,'subtotal',total);
end $$;
revoke all on function public.xm_order_desk(text,uuid,jsonb,jsonb) from public,anon;
grant execute on function public.xm_order_desk(text,uuid,jsonb,jsonb) to authenticated;
commit;
