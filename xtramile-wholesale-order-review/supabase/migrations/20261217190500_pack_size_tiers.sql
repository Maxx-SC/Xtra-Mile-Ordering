-- Update only quantity boundaries. Refuse to replace functions changed since review.
do $migration$
declare
 r record;
 src text;
begin
 for r in select * from (values
  ('public.xm_place_wholesale_order_internal','08ca9430a5d6856abacc5e36ba02799a'),
  ('public.preview_wholesale_order','693931e3be9c42bbfcaecf8db95fbde1'),
  ('xm_assisted.preview_wholesale_order','cdafb269bc6516bec2b53e99625c5c39'),
  ('xm_assisted.xm_place_wholesale_order_internal','99ec508b3803f7b7b19fd52ae61ad06e'),
  ('public.xm_partner_case_prices','8fbe4d9c1faa0f5e9df06c83ed37c360')
 ) t(fn,fingerprint)
 loop
  select pg_get_functiondef(p.oid) into strict src
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname||'.'||p.proname=r.fn and p.prokind='f';
  if md5(src)<>r.fingerprint then raise exception 'Definition changed for %',r.fn; end if;
  if r.fn='public.xm_partner_case_prices' then
   src:=replace(src,'generate_series(1,15)','generate_series(1,case when p.units_per_case=12 then 30 else 15 end)');
  else
   src:=regexp_replace(src,'partition by c[.]brand[)]','partition by c.brand, case when c.units_per_case=12 then 30 else 15 end)','gi');
   src:=replace(src,'m.brand_cases > 15','m.brand_cases > (case when m.units_per_case=12 then 30 else 15 end)');
   src:=replace(src,$a$(e.value ->> 'brand_cases')::bigint > 15$a$,
     $a$(e.value ->> 'brand_cases')::bigint > (case when (e.value ->> 'units_per_case')::integer=12 then 30 else 15 end)$a$);
  end if;
  if md5(src)=r.fingerprint or src like '%> 15%' then raise exception 'Unexpected case limits in %',r.fn; end if;
  execute src;
 end loop;
end
$migration$;
update public.pricing_tiers t
set min_cases=10*(t.tier_number-1)+1,max_cases=10*t.tier_number
from public.products p where p.id=t.product_id and p.units_per_case=12;

