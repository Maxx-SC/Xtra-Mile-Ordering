-- Install once in the production Supabase project. Does not change customer data.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create schema if not exists xm_alerts;
revoke all on schema xm_alerts from public,anon,authenticated;
create table if not exists xm_alerts.config(
 singleton boolean primary key default true check(singleton),
 keys jsonb not null, worker text not null
);
create table if not exists xm_alerts.devices(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 subscription jsonb not null, endpoint text unique not null, registered timestamptz not null default now()
);
create table if not exists xm_alerts.deliveries(
 id uuid primary key default gen_random_uuid(), device uuid references xm_alerts.devices(id) on delete cascade,
 customer uuid references public.customers(id) on delete cascade, unique(device,customer),
 attempts int not null default 0, next_try timestamptz default now(), sent timestamptz,
 nonce uuid unique, expires timestamptz, last_status int
);
alter table xm_alerts.config enable row level security;
alter table xm_alerts.devices enable row level security;
alter table xm_alerts.deliveries enable row level security;
revoke all on all tables in schema xm_alerts from public,anon,authenticated;

-- Called only after the edge function checks the signed-in admin.
create or replace function public.xm_alert_device(op text, actor uuid, sub jsonb, pair jsonb, worker_url text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ep text:=sub->>'endpoint';
begin
 if not exists(select from auth.users where id=actor and lower(email)='maxx@xtra-milebeverage.com' and email_confirmed_at is not null) then raise exception 'Unauthorized'; end if;
 if op='key' then
  insert into xm_alerts.config(keys,worker) values(pair,worker_url) on conflict do nothing;
  return jsonb_build_object('key',(select keys->>'publicKey' from xm_alerts.config));
 elsif op='remove' then
  delete from xm_alerts.devices where endpoint=ep and owner_id=actor;
 elsif op='save' then
  insert into xm_alerts.devices(owner_id,subscription,endpoint) values(actor,sub,ep)
  on conflict(endpoint) do update set subscription=excluded.subscription where xm_alerts.devices.owner_id=actor;
 end if;
 return jsonb_build_object('active',exists(select from xm_alerts.devices where endpoint=ep and owner_id=actor));
end $$;

-- Match the existing Accounts checks without creating an authenticated session.
create or replace function xm_alerts.eligible() returns table(device_id uuid,customer_id uuid)
language sql stable security definer set search_path='' as $$
 select d.id,c.id from xm_alerts.devices d
 join public.admin_users a on a.user_id=d.owner_id
 join auth.users owner_user on owner_user.id=d.owner_id
 join public.customers c on c.created_at>=d.registered
 join auth.users u on u.id=c.user_id
 where lower(owner_user.email)='maxx@xtra-milebeverage.com' and owner_user.email_confirmed_at is not null
 and owner_user.deleted_at is null and (owner_user.banned_until is null or owner_user.banned_until<now())
 and c.approval_status='pending' and c.is_test is not true and c.user_id<>d.owner_id
 and u.email_confirmed_at is not null and lower(trim(c.email))=lower(trim(u.email))
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())
 and not exists(select from xm_fieldwork.portal_archive x where x.customer=c.id);
$$;
revoke all on function xm_alerts.eligible() from public,anon,authenticated;

create or replace function xm_alerts.tick() returns void language plpgsql security definer set search_path='' as $$
declare job record;
begin
 if not pg_try_advisory_xact_lock(714295106823) then return; end if;
 insert into xm_alerts.deliveries(device,customer)
 select device_id,customer_id from xm_alerts.eligible() on conflict(device,customer) do nothing;
 for job in
  update xm_alerts.deliveries set nonce=gen_random_uuid(),expires=now()+interval '90 seconds',
   attempts=attempts+1,next_try=now()+interval '3 minutes'*(attempts+1)
  where id in(select q.id from xm_alerts.deliveries q join xm_alerts.eligible() e on e.device_id=q.device and e.customer_id=q.customer
   where q.sent is null and q.attempts<5 and q.next_try<=now() order by q.next_try limit 25)
  returning nonce
 loop
  perform net.http_post(url:=(select worker from xm_alerts.config),body:=jsonb_build_object('action','deliver','nonce',job.nonce),timeout_milliseconds:=20000);
 end loop;
end $$;
revoke all on function xm_alerts.tick() from public,anon,authenticated;
create or replace function public.xm_alert_take(ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare job xm_alerts.deliveries;
begin
 update xm_alerts.deliveries set nonce=null where nonce=ticket and expires>now() and sent is null returning * into job;
 if not found then return null; end if;
 if not exists(select from xm_alerts.eligible() where device_id=job.device and customer_id=job.customer) then return null; end if;
 return jsonb_build_object('id',job.id,'keys',(select keys from xm_alerts.config),'subscription',(select subscription from xm_alerts.devices where id=job.device));
end $$;
create or replace function public.xm_alert_result(job_id uuid, code int) returns void language plpgsql security definer set search_path='' as $$
begin
 if code in (404,410) then delete from xm_alerts.devices where id=(select device from xm_alerts.deliveries where id=job_id);
 else update xm_alerts.deliveries set last_status=code,sent=case when code between 200 and 299 then now() else null end where id=job_id and sent is null; end if;
end $$;
revoke all on function public.xm_alert_device(text,uuid,jsonb,jsonb,text),public.xm_alert_take(uuid),public.xm_alert_result(uuid,int) from public,anon,authenticated;
grant execute on function public.xm_alert_device(text,uuid,jsonb,jsonb,text),public.xm_alert_take(uuid),public.xm_alert_result(uuid,int) to service_role;
select cron.schedule('xm-approval-alerts','* * * * *','select xm_alerts.tick()');
commit;
