-- Admin calendar bridge. Only the connected backend can claim jobs or record Google IDs.
create table xm_fieldwork.google_routes (
 item text primary key references xm_fieldwork.activities(item) on delete cascade,
 ref uuid unique not null default gen_random_uuid(),
 google_id text unique check(length(google_id) between 5 and 1024 and google_id ~ '^[a-zA-Z0-9_-]+),
 synced timestamptz, leased_until timestamptz
);
revoke all on xm_fieldwork.google_routes from public,anon,authenticated;
alter table xm_fieldwork.google_routes enable row level security;

create function xm_fieldwork.enqueue_google_route() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.stage='planned' and new.item like '[%' then
  begin
   if new.item::jsonb->>0 in ('route','review','reorder') then
    insert into xm_fieldwork.google_routes(item) values(new.item) on conflict do nothing;
   end if;
  exception when invalid_text_representation then null;
  end;
 end if;
 return new;
end $$;
revoke all on function xm_fieldwork.enqueue_google_route() from public,anon,authenticated;
create trigger enqueue_google_route after insert or update of due,note,stage on xm_fieldwork.activities
 for each row execute function xm_fieldwork.enqueue_google_route();

-- Include upcoming manually added stops. Leave earlier sales campaigns alone.
insert into xm_fieldwork.google_routes(item)
select item from xm_fieldwork.activities where stage='planned' and item like '["route",%'
and due >= (now() at time zone 'America/New_York')::date on conflict do nothing;

create function xm_fieldwork.claim_google_routes() returns table
(ref uuid,revision timestamptz,google_id text,visit_date date,end_exclusive date,business text,details text,address text)
language sql set search_path='' as $$
 with ready as (
 select g.item from xm_fieldwork.google_routes g join xm_fieldwork.activities a using(item)
 where a.stage='planned' and a.due is not null and g.synced is distinct from a.changed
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
$$;
revoke all on function xm_fieldwork.claim_google_routes() from public,anon,authenticated;
create function xm_fieldwork.confirm_google_route(job uuid, revision timestamptz, event_id text) returns boolean
language plpgsql set search_path='' as $$
begin
 update xm_fieldwork.google_routes set google_id=event_id,synced=revision,leased_until=null
 where ref=job and (google_id is null or google_id=event_id) and event_id is not null and leased_until>now();
 return found;
end $$;
revoke all on function xm_fieldwork.confirm_google_route(uuid,timestamptz,text) from public,anon,authenticated;
),
 synced timestamptz, leased_until timestamptz
);
revoke all on xm_fieldwork.google_routes from public,anon,authenticated;
alter table xm_fieldwork.google_routes enable row level security;

create function xm_fieldwork.enqueue_google_route() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.stage='planned' and new.item like '[%' then
  begin
   if new.item::jsonb->>0 in ('route','review','reorder') then
    insert into xm_fieldwork.google_routes(item) values(new.item) on conflict do nothing;
   end if;
  exception when invalid_text_representation then null;
  end;
 end if;
 return new;
end $$;
revoke all on function xm_fieldwork.enqueue_google_route() from public,anon,authenticated;
create trigger enqueue_google_route after insert or update of due,note,stage on xm_fieldwork.activities
 for each row execute function xm_fieldwork.enqueue_google_route();

-- Include upcoming manually added stops. Leave earlier sales campaigns alone.
insert into xm_fieldwork.google_routes(item)
select item from xm_fieldwork.activities where stage='planned' and item like '["route",%'
and due >= (now() at time zone 'America/New_York')::date on conflict do nothing;

create function xm_fieldwork.claim_google_routes() returns table
(ref uuid,revision timestamptz,google_id text,visit_date date,end_exclusive date,business text,details text,address text)
language sql set search_path='' as $$
 with ready as (
 select g.item from xm_fieldwork.google_routes g join xm_fieldwork.activities a using(item)
 where a.stage='planned' and a.due is not null and g.synced is distinct from a.changed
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
$$;
revoke all on function xm_fieldwork.claim_google_routes() from public,anon,authenticated;
create function xm_fieldwork.confirm_google_route(job uuid, revision timestamptz, event_id text) returns boolean
language plpgsql set search_path='' as $$
begin
 update xm_fieldwork.google_routes set google_id=event_id,synced=revision,leased_until=null
 where ref=job and (google_id is null or google_id=event_id) and event_id is not null and leased_until>now();
 return found;
end $$;
revoke all on function xm_fieldwork.confirm_google_route(uuid,timestamptz,text) from public,anon,authenticated;

