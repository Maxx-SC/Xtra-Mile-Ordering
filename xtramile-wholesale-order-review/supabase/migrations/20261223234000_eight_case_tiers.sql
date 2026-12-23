-- Keep checkout, assisted orders and account price previews on the same schedule.
do $migration$
declare
 r record;
 src text;
 updated_src text;
 alias_name text;
begin
 for r in select * from (values
  ('public.xm_place_wholesale_order_internal',4),
  ('public.preview_wholesale_order',4),
  ('xm_assisted.preview_wholesale_order',4),
  ('xm_assisted.xm_place_wholesale_order_internal',4),
  ('public.xm_partner_case_prices',1)
 ) t(fn,expected)
 loop
  select pg_get_functiondef(p.oid) into strict src
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname||'.'||p.proname=r.fn and p.prokind='f';
  updated_src:=src;
  foreach alias_name in array array['c','m','p'] loop
   updated_src:=replace(updated_src,
    format('case when %s.units_per_case=12 then 30 else 15 end',alias_name),
    format($fmt$case when %1$s.units_per_case=12 and %1$s.brand in ('HY.Q','Lovely Bunch') then 24 when %1$s.units_per_case=12 then 30 else 15 end$fmt$,alias_name));
  end loop;
  updated_src:=replace(updated_src,
   $old$case when (e.value ->> 'units_per_case')::integer=12 then 30 else 15 end$old$,
   $new$case when (e.value ->> 'units_per_case')::integer=12 and (e.value ->> 'brand') in ('HY.Q','Lovely Bunch') then 24 when (e.value ->> 'units_per_case')::integer=12 then 30 else 15 end$new$);
  if cardinality(string_to_array(updated_src,'then 24 when')) <> r.expected+1 or src like '%then 24 when%' then
   raise exception 'Unexpected case limits in %',r.fn;
  end if;
  execute updated_src;
 end loop;
end
$migration$;

update public.pricing_tiers t
set min_cases=8*(t.tier_number-1)+1,max_cases=8*t.tier_number
from public.products p where p.id=t.product_id and p.units_per_case=12 and p.brand in ('HY.Q','Lovely Bunch')
 and t.tier_number between 1 and 3;

-- Move only complete fixed-price schedules for 12-unit products or 12-unit-only brands.
with schedules as (
 select array_agg(c.id) as ids
 from public.customer_pricing c
 where c.active and c.pricing_type='fixed_price'
 and (select bool_and(coalesce(p.units_per_case=12 and p.brand in ('HY.Q','Lovely Bunch'),false)) from public.products p
      where p.id=c.product_id or (c.product_id is null and lower(c.brand)=lower(p.brand)))
 group by c.customer_id,c.product_id,c.brand
 having array_agg(c.min_cases::int order by c.min_cases)=array[1,11,21]
 and array_agg(c.max_cases::int order by c.min_cases)=array[10,20,30]
), bounds(old_min,lo,hi) as (values (1,1,8),(11,9,16),(21,17,24))
update public.customer_pricing c
set min_cases=b.lo,max_cases=b.hi,updated_at=now(),
 rule_name=replace(c.rule_name,c.min_cases||'–'||c.max_cases||' cases',b.lo||'–'||b.hi||' cases')
from bounds b where c.min_cases=b.old_min and c.id in (select unnest(ids) from schedules);
