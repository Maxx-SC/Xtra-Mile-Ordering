-- A one-order override, never a catalog or account-pricing rule change.
create function xm_assisted.manual_price_quote(p_customer uuid,p_items jsonb,p_date date,p_notes text,p_overrides jsonb)
returns jsonb language plpgsql set search_path='' as $fn$
declare standard jsonb; adjusted jsonb; fingerprint text; c public.customers%rowtype;
begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Admin access required' using errcode='42501';end if;
 if coalesce(jsonb_typeof(p_overrides),'')<>'array' then raise exception 'Invalid custom prices';end if;
 if jsonb_array_length(p_overrides) not between 1 and 100 then raise exception 'Invalid custom prices';end if;
 if exists(select 1 from jsonb_array_elements(p_overrides) x(v) where jsonb_typeof(v)<>'object') then raise exception 'Invalid custom prices';end if;
 if exists(select 1 from jsonb_array_elements(p_overrides) x(v)
  where (select count(*) from jsonb_object_keys(v))<>2
  or coalesce(jsonb_typeof(v->'product_id'),'')<>'string'
  or coalesce(v->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  or coalesce(jsonb_typeof(v->'unit_price_cents'),'')<>'number'
  or coalesce(v->>'unit_price_cents','') !~ '^[1-9][0-9]{0,5}$')
  then raise exception 'Enter a custom case price between $0.01 and $9999.99';end if;
 if (select count(distinct (v->>'product_id')::uuid) from jsonb_array_elements(p_overrides) x(v))<>jsonb_array_length(p_overrides) then raise exception 'Duplicate custom prices';end if;
 -- Reuse the standard pricing version gate, account eligibility and cart validation.
 standard:=public.xm_admin_checkout(p_customer,p_items,p_date,p_notes);
 if standard->'requires_quote' is distinct from 'false'::jsonb or (standard->>'subtotal')::numeric<=0
  or exists(select 1 from jsonb_array_elements(standard->'items') x(v) where (v->>'effective_price')::numeric<=0)
 then raise exception 'This order requires a quote; custom case prices are only available for priced orders';end if;
 if exists(select 1 from jsonb_array_elements(p_overrides) x(v) where not exists(
   select 1 from jsonb_array_elements(standard->'items') y(i) where (i->>'product_id')::uuid=(v->>'product_id')::uuid))
 then raise exception 'Custom price must match a selected product';end if;
 select * into c from public.customers where id=p_customer for share;
 if not found or c.is_test is distinct from false or c.square_sandbox_customer_id is not null
  or nullif(btrim(c.square_customer_id),'') is null or coalesce(c.square_customer_sync_status,'') not in ('linked','created')
  or c.payment_terms is distinct from 'due_on_delivery'
  or exists(select 1 from public.customers x where x.id<>c.id and x.square_customer_id=c.square_customer_id and x.is_test=false and x.approval_status='approved' and not exists(select 1 from xm_fieldwork.portal_archive ar where ar.customer=x.id))
 then raise exception 'Verify the live Square customer mapping before using custom prices';end if;
 perform 1 from public.products p join jsonb_array_elements(standard->'items') x(v) on p.id=(v->>'product_id')::uuid order by p.id for share of p;
 if exists(select 1 from jsonb_array_elements(standard->'items') x(v) left join public.products p on p.id=(v->>'product_id')::uuid
 where p.id is null or p.active is not true or nullif(btrim(p.square_product_id),'') is null or nullif(btrim(p.square_variation_id),'') is null
 or coalesce(p.square_product_sync_status,'') not in ('linked','created') or p.square_last_synced_at is null
 or p.sku is distinct from v->>'sku' or p.units_per_case is distinct from (v->>'units_per_case')::integer
 or exists(select 1 from public.products q where q.id<>p.id and q.active=true and q.square_variation_id=p.square_variation_id))
 then raise exception 'Verify each selected product’s Square variation before using custom prices';end if;
 select md5(jsonb_build_array(jsonb_build_array(c.id,c.square_customer_id,c.business_name,c.email,c.contact_email,c.payment_terms,c.square_customer_sync_status),
 jsonb_agg(jsonb_build_array(p.id,p.sku,p.units_per_case,p.square_product_id,p.square_variation_id,p.square_product_sync_status) order by p.id))::text)
 into fingerprint from public.products p join jsonb_array_elements(standard->'items') x(v) on p.id=(v->>'product_id')::uuid;
 select jsonb_agg(case when v is null then i else i||jsonb_build_object(
  'base_effective_price',i->'effective_price','custom_unit_price_cents',(v->>'unit_price_cents')::integer,
  'effective_price',(v->>'unit_price_cents')::numeric/100,
  'line_total',(v->>'unit_price_cents')::numeric/100*(i->>'quantity_cases')::integer,
  'discount_per_case',(i->>'standard_price')::numeric-(v->>'unit_price_cents')::numeric/100,
  'pricing_source','admin_manual_override') end order by ord)
 into adjusted from jsonb_array_elements(standard->'items') with ordinality x(i,ord)
 left join jsonb_array_elements(p_overrides) y(v) on (i->>'product_id')::uuid=(v->>'product_id')::uuid;
 return standard||jsonb_build_object('items',adjusted,'subtotal',(select sum((i->>'line_total')::numeric) from jsonb_array_elements(adjusted) x(i)),
 'base_quote',standard,'mapping_fingerprint',fingerprint);
end $fn$;
revoke all on function xm_assisted.manual_price_quote(uuid,jsonb,date,text,jsonb) from public,anon,authenticated;

create function public.xm_preview_manual_order_prices(p_customer uuid,p_items jsonb,p_date date,p_notes text,p_overrides jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
begin
 return xm_assisted.manual_price_quote(p_customer,p_items,p_date,p_notes,p_overrides);
end $fn$;

create function public.xm_create_manual_order_prices(p_customer uuid,p_items jsonb,p_date date,p_notes text,p_request uuid,p_expected jsonb,p_overrides jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare who uuid:=auth.uid(); prior xm_assisted.audit%rowtype; cart jsonb:=jsonb_build_array(p_customer,p_items,p_date,p_notes,p_expected,p_overrides);
 quote jsonb; standard jsonb; receipt jsonb; o public.orders%rowtype; draft_state text;
begin
 if who is null or public.is_admin() is not true then raise exception 'Admin access required' using errcode='42501';end if;
 if p_request is null or p_expected is null then raise exception 'Review pricing first';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into prior from xm_assisted.audit where request_id=p_request;
 if found then
  if prior.actor<>who or prior.payload is distinct from cart then raise exception 'Request already used';end if;
  return prior.receipt;
 end if;
 quote:=xm_assisted.manual_price_quote(p_customer,p_items,p_date,p_notes,p_overrides);
 if quote is distinct from p_expected then raise exception 'Prices changed. Review again.';end if;
 standard:=quote->'base_quote';
 -- The core creates the ordinary order, including authoritative product/quantity snapshots.
 -- Only this freshly created order is repriced, before acceptance or invoice queueing.
 receipt:=xm_assisted.xm_place_wholesale_order_internal(p_customer,p_items,p_date,p_notes);
 select * into strict o from public.orders where id=(receipt->>'order_id')::uuid and customer_id=p_customer for update;
 if o.is_test is distinct from false or coalesce(o.square_environment,'production')<>'production'
 or o.order_status is distinct from 'new' or o.accepted_at is not null or o.confirmed_delivery_date is not null
 or o.requires_quote is distinct from false or o.subtotal is distinct from (standard->>'subtotal')::numeric
 or receipt->'subtotal' is distinct from standard->'subtotal' or receipt->'requires_quote' is distinct from 'false'::jsonb
 or (select count(*) from public.order_items i where i.order_id=o.id)<>jsonb_array_length(standard->'items')
 or exists(select 1 from jsonb_array_elements(standard->'items') x(v) left join public.order_items i on i.order_id=o.id and i.product_id=(v->>'product_id')::uuid
   where i.id is null or i.unit_price is distinct from (v->>'effective_price')::numeric or i.line_total is distinct from (v->>'line_total')::numeric
   or i.quantity_cases is distinct from (v->>'quantity_cases')::integer or i.product_name_snapshot is distinct from v->>'product_name'
   or i.sku_snapshot is distinct from v->>'sku' or i.brand_snapshot is distinct from v->>'brand'
   or i.units_per_case_snapshot is distinct from (v->>'units_per_case')::integer or i.pricing_tier_number is distinct from (v->>'tier_number')::integer
   or i.pricing_source is distinct from v->>'pricing_source' or i.standard_price_per_case is distinct from (v->>'standard_price')::numeric
   or i.discount_per_case is distinct from (v->>'discount_per_case')::numeric)
 then raise exception 'Prices changed. Review again.';end if;
 update public.order_items i set unit_price=(v->>'effective_price')::numeric,line_total=(v->>'line_total')::numeric,
  discount_per_case=(v->>'discount_per_case')::numeric,pricing_source='admin_manual_override',customer_pricing_rule_id=null
 from jsonb_array_elements(quote->'items') x(v)
 where i.order_id=o.id and i.product_id=(v->>'product_id')::uuid and v?'custom_unit_price_cents';
 update public.orders set subtotal=(quote->>'subtotal')::numeric where id=o.id;
 if (select sum(line_total) from public.order_items where order_id=o.id) is distinct from (quote->>'subtotal')::numeric
 or (select subtotal from public.orders where id=o.id) is distinct from (quote->>'subtotal')::numeric
 or exists(select 1 from jsonb_array_elements(quote->'items') x(v) left join public.order_items i on i.order_id=o.id and i.product_id=(v->>'product_id')::uuid
  where i.id is null or i.unit_price is distinct from (v->>'effective_price')::numeric or i.line_total is distinct from (v->>'line_total')::numeric
   or i.quantity_cases is distinct from (v->>'quantity_cases')::integer or i.pricing_source is distinct from v->>'pricing_source')
 then raise exception 'Order price mismatch';end if;
 if p_date is not null then
  perform public.confirm_wholesale_delivery(o.id,p_date);draft_state:='queued';
 else
  perform public.xm_accept_wholesale_order(o.id);draft_state:='needs_delivery_date';
 end if;
 receipt:=receipt||jsonb_build_object('subtotal',quote->'subtotal','draft_state',draft_state);
 insert into xm_assisted.audit(request_id,actor,customer_id,payload,order_id,receipt) values(p_request,who,p_customer,cart,o.id,receipt);
 return receipt;
end $fn$;
revoke all on function public.xm_preview_manual_order_prices(uuid,jsonb,date,text,jsonb) from public,anon;
revoke all on function public.xm_create_manual_order_prices(uuid,jsonb,date,text,uuid,jsonb,jsonb) from public,anon;
grant execute on function public.xm_preview_manual_order_prices(uuid,jsonb,date,text,jsonb) to authenticated;
grant execute on function public.xm_create_manual_order_prices(uuid,jsonb,date,text,uuid,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
