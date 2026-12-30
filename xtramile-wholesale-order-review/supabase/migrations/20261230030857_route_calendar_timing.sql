-- Optional Eastern wall-clock time, calendar color and day-only manual placement.
-- Existing records did not retain a creation timestamp. Their last-change time
-- is the only historical timestamp available; retain it as the best estimate.
alter table xm_fieldwork.activities
 add column created_at timestamptz,
 add column start_time text,
 add column end_time text,
 add column color text,
 add column position numeric;
update xm_fieldwork.activities set created_at=changed;
alter table xm_fieldwork.activities
 alter column created_at set default clock_timestamp(),
 alter column created_at set not null,
 add constraint activities_route_time_check check (
  (start_time is null and end_time is null)
  or (start_time is not null and end_time is not null
      and start_time ~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$'
      and end_time ~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$'
      and end_time > start_time)
 ),
 add constraint activities_route_color_check check (
  color is null or color ~ '^#[0-9a-f]{6}$'
 ),
 add constraint activities_route_position_check check (
  position is null or (start_time is null and position between -100000000000000 and 100000000000000)
 );

-- Maintain the deployed RPC signature and access policy. Old callers omit all
-- scheduling metadata. The version check and one atomic upsert still apply.
-- Explicit JSON null is different from an omitted property.
create or replace function public.xm_sales_actions(change jsonb default null)
returns jsonb
language plpgsql security definer set search_path='' as $function$
begin
 if auth.uid() is null or public.is_admin() is not true then
  raise exception 'Admin required';
 end if;
 if change is not null then
  if jsonb_typeof(change) <> 'object'
     or (change ? 'start_time' and jsonb_typeof(change->'start_time') not in ('null','string'))
     or (change ? 'end_time' and jsonb_typeof(change->'end_time') not in ('null','string'))
     or (change ? 'color' and jsonb_typeof(change->'color') not in ('null','string'))
     or (change ? 'position' and jsonb_typeof(change->'position') not in ('null','number'))
  then raise exception 'Invalid calendar scheduling metadata'; end if;
  insert into xm_fieldwork.activities as a
   (item,stage,category,note,due,actor,start_time,end_time,color,position)
  values
   (change->>'item',change->>'stage',change->>'category',change->>'note',
    (change->>'due')::date,auth.uid(),change->>'start_time',change->>'end_time',
    lower(change->>'color'),case when change->>'start_time' is null then (change->>'position')::numeric end)
  on conflict(item) do update set
   stage=excluded.stage,category=excluded.category,note=excluded.note,due=excluded.due,
   actor=excluded.actor,changed=clock_timestamp(),
   start_time=case when change ? 'start_time' then excluded.start_time else a.start_time end,
   end_time=case when change ? 'end_time' then excluded.end_time else a.end_time end,
   color=case when change ? 'color' then excluded.color else a.color end,
   position=case
    -- A fixed time determines its own placement.
    when (case when change ? 'start_time' then excluded.start_time else a.start_time end) is not null then null
    when change ? 'position' then excluded.position
    -- A move to a different date without an explicit insertion point returns to creation order.
    when excluded.stage='planned' and excluded.due is distinct from a.due then null
    else a.position
   end
  where a.changed=(change->>'version')::timestamptz;
  if not found then raise exception 'Refresh sales to see the latest changes'; end if;
 end if;
 return (select coalesce(jsonb_object_agg(item,to_jsonb(a)-'actor'-'item'),'{}'::jsonb) from xm_fieldwork.activities a);
end $function$;
revoke all on function public.xm_sales_actions(jsonb) from public,anon;
grant execute on function public.xm_sales_actions(jsonb) to authenticated,service_role;

-- The legacy bridge has an all-day-only contract. Keep that exact output shape
-- but never lease a timed job to it, since it cannot represent a fixed appointment.
-- The v2 bridge shares the same lease table and confirm_google_route contract.
-- Only the trusted postgres automation can claim jobs in either version.
create or replace function xm_fieldwork.claim_google_routes() returns table
(ref uuid,revision timestamptz,google_id text,visit_date date,end_exclusive date,business text,details text,address text)
language sql set search_path='' as $function$
 with ready as (
 select g.item from xm_fieldwork.google_routes g join xm_fieldwork.activities a using(item)
 where a.stage='planned' and a.due is not null and a.start_time is null
 and g.synced is distinct from a.changed
 and (g.leased_until is null or g.leased_until<now())
 order by a.changed limit 25 for update of g skip locked
 ), jobs as (
 update xm_fieldwork.google_routes g set leased_until=now()+interval '20 minutes'
 from ready r where g.item=r.item returning g.*
 ), visits as (
 select g.*,a.changed,a.due,a.note,g.item::jsonb k from jobs g join xm_fieldwork.activities a using(item)
 )
 select v.ref,v.changed,v.google_id,v.due,v.due+1,
 case when k->>0='route' then k->>3 else k->>5 end,v.note,
 (select case when count(*)=1 then max(concat_ws(', ',c.delivery_address,c.city,c.state,c.zip_code)) end
  from public.customers c where c.square_customer_id=(case when k->>0='route' then k->>2 else k->>1 end)
  and c.is_test=false and nullif(trim(c.delivery_address),'') is not null and nullif(trim(c.city),'') is not null)
 from visits v;
$function$;
revoke all on function xm_fieldwork.claim_google_routes() from public,anon,authenticated,service_role;

create function xm_fieldwork.claim_google_routes_v2() returns table
(ref uuid,revision timestamptz,google_id text,visit_date date,end_exclusive date,business text,details text,address text,start_time text,end_time text)
language sql set search_path='' as $function$
 with ready as (
 select g.item from xm_fieldwork.google_routes g join xm_fieldwork.activities a using(item)
 where a.stage='planned' and a.due is not null and g.synced is distinct from a.changed
 and (g.leased_until is null or g.leased_until<now())
 order by a.changed limit 25 for update of g skip locked
 ), jobs as (
 update xm_fieldwork.google_routes g set leased_until=now()+interval '20 minutes'
 from ready r where g.item=r.item returning g.*
 ), visits as (
 select g.*,a.changed,a.due,a.note,a.start_time starts,a.end_time ends,g.item::jsonb k from jobs g join xm_fieldwork.activities a using(item)
 )
 select v.ref,v.changed,v.google_id,v.due,v.due+1,
 case when k->>0='route' then k->>3 else k->>5 end,v.note,
 (select case when count(*)=1 then max(concat_ws(', ',c.delivery_address,c.city,c.state,c.zip_code)) end
  from public.customers c where c.square_customer_id=(case when k->>0='route' then k->>2 else k->>1 end)
  and c.is_test=false and nullif(trim(c.delivery_address),'') is not null and nullif(trim(c.city),'') is not null),
 v.starts,v.ends
 from visits v;
$function$;
revoke all on function xm_fieldwork.claim_google_routes_v2() from public,anon,authenticated,service_role;
