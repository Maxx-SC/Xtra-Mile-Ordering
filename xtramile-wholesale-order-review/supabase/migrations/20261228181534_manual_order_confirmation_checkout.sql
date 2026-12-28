-- Repair the pricing-version gate after the eight-case-tier update.
do $check$ begin
 if not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='xm_admin_checkout' and md5(p.prosrc)='c2d162197cd2e7b856811721f7a31fde') then
  raise exception 'Existing manual checkout changed; review before applying';
 end if;
end $check$;
CREATE OR REPLACE FUNCTION public.xm_admin_checkout(p_customer uuid, p_items jsonb, p_date date DEFAULT NULL::date, p_notes text DEFAULT NULL::text, p_request uuid DEFAULT NULL::uuid, p_expected jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare who uuid:=auth.uid(); prior xm_assisted.audit%rowtype; cart jsonb:=jsonb_build_array(p_customer,p_items,p_date,p_notes,p_expected); quote jsonb; receipt jsonb;
begin
if who is null or public.is_admin() is not true then raise exception 'Admin access required'; end if;
if p_request is not null then
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into prior from xm_assisted.audit where request_id=p_request;
 if found then if prior.actor<>who or prior.payload is distinct from cart then raise exception 'Request already used';end if;return prior.receipt;end if;
end if;
perform 1 from xm_assisted.manual_settings where singleton for share;
 perform 1 from public.customers c where c.id=p_customer and c.approval_status='approved' and exists(select 1 from xm_assisted.order_accounts a where a.id=c.id) for share;
if not found then raise exception 'Select an approved retailer';end if;
if p_date < (now() at time zone 'America/New_York')::date or length(p_notes)>500 then raise exception 'Check date and notes';end if;
if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname,p.proname,md5(p.prosrc)) in (
 ('public','preview_wholesale_order','ac7a400f0f7a556fc73583113423ad56'),
 ('public','xm_place_wholesale_order_internal','bb85f23991f4112f27937e9d6f194f32'),
 ('xm_assisted','preview_wholesale_order','b6ce6c3c34282fb1482ddeba55e713a9'),
 ('xm_assisted','xm_place_wholesale_order_internal','211446f58355494ed1966c75bf2a67a4')
))<>4 then raise exception 'Manual order pricing needs an administrator update. No order was created.';end if;
quote:=xm_assisted.preview_wholesale_order(p_customer,p_items);
if p_request is null then return quote;end if;
if quote is distinct from p_expected then raise exception 'Prices changed. Review again.';end if;
receipt:=xm_assisted.xm_place_wholesale_order_internal(p_customer,p_items,p_date,p_notes);
if receipt->'subtotal' is distinct from quote->'subtotal' or receipt->'requires_quote' is distinct from quote->'requires_quote' or not exists(select 1 from public.orders where id=(receipt->>'order_id')::uuid and customer_id=p_customer) then raise exception 'Order mismatch';end if;
insert into xm_assisted.audit(request_id,actor,customer_id,payload,order_id,receipt) values(p_request,who,p_customer,cart,(receipt->>'order_id')::uuid,receipt);
return receipt;end $function$
;
-- The administrator explicitly confirms the reviewed order.
-- Keep invoice creation on the existing delivery-confirmation queue, never publish.
create function public.xm_create_manual_order(p_customer uuid,p_items jsonb,p_date date,p_notes text,p_request uuid,p_expected jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare receipt jsonb; o public.orders%rowtype; draft_state text;
begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Admin access required' using errcode='42501';end if;
 if p_request is null or p_expected is null then raise exception 'Review pricing first';end if;
 if not exists(select 1 from public.customers c join xm_assisted.order_accounts a on a.id=c.id where c.id=p_customer and c.is_test=false and c.square_sandbox_customer_id is null) then raise exception 'Select an approved live customer';end if;
 receipt:=public.xm_admin_checkout(p_customer,p_items,p_date,p_notes,p_request,p_expected);
 select * into strict o from public.orders where id=(receipt->>'order_id')::uuid and customer_id=p_customer for update;
 if o.is_test or coalesce(o.square_environment,'production')<>'production' then raise exception 'Live orders only';end if;
 if o.requires_quote then draft_state:='quote';
 elsif o.confirmed_delivery_date is not null then draft_state:='queued';
 elsif p_date is not null then
  perform public.confirm_wholesale_delivery(o.id,p_date);
  draft_state:='queued';
 else
  if o.accepted_at is null then perform public.xm_accept_wholesale_order(o.id);end if;
  draft_state:='needs_delivery_date';
 end if;
 return receipt||jsonb_build_object('draft_state',draft_state);
end $fn$;
revoke all on function public.xm_create_manual_order(uuid,jsonb,date,text,uuid,jsonb) from public,anon;
grant execute on function public.xm_create_manual_order(uuid,jsonb,date,text,uuid,jsonb) to authenticated;

-- Only the same authenticated administrator can send the receipt for their recent assisted order.
create function public.xm_manual_order_receipt(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Admin access required' using errcode='42501';end if;
 return (select jsonb_build_object('id',o.id,'email',coalesce(nullif(btrim(c.contact_email),''),nullif(btrim(c.email),'')),
 'business_name',c.business_name,'requires_quote',o.requires_quote,'subtotal',o.subtotal,'confirmed_delivery_date',o.confirmed_delivery_date,
 'created_at',o.created_at,'items',(select jsonb_agg(jsonb_build_object('name',i.product_name_snapshot,'cases',i.quantity_cases,'total',i.line_total) order by i.brand_snapshot,i.product_name_snapshot) from public.order_items i where i.order_id=o.id))
 from xm_assisted.audit a join public.orders o on o.id=a.order_id and o.customer_id=a.customer_id
 join public.customers c on c.id=o.customer_id
 where a.actor=auth.uid() and a.order_id=p_order and a.created_at>=now()-interval '24 hours'
 and c.approval_status='approved' and c.is_test=false and not exists(select 1 from xm_fieldwork.portal_archive ar where ar.customer=c.id)
 and o.is_test=false and coalesce(o.square_environment,'production')='production'
 and (o.requires_quote or o.accepted_at is not null or o.confirmed_delivery_date is not null)
 and o.order_status in ('new','confirmed','scheduled') limit 1);
end $fn$;
revoke all on function public.xm_manual_order_receipt(uuid) from public,anon;
grant execute on function public.xm_manual_order_receipt(uuid) to authenticated;
notify pgrst,'reload schema';