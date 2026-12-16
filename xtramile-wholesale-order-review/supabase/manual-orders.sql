create table xm_assisted.manual_settings (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null
);
insert into xm_assisted.manual_settings(enabled) values(true);
revoke all on xm_assisted.manual_settings from public,anon,authenticated;

create view xm_assisted.order_accounts as
select c.id,b.buyer_id is not null as manual
from public.customers c
left join xm_fieldwork.admin_buyers b on b.buyer_id=c.id
left join auth.users u on u.id=c.user_id
where c.approval_status='approved'
and not exists(select 1 from xm_fieldwork.portal_archive a where a.customer=c.id)
and case when b.buyer_id is null then c.user_id is not null
else c.is_test is false and c.square_sandbox_customer_id is null
 and nullif(trim(c.square_customer_id),'') is not null
 and c.square_customer_sync_status in ('linked','created','synced')
 and not exists(select 1 from public.customers d where d.id<>c.id and d.square_customer_id=c.square_customer_id)
 and ((select enabled from xm_assisted.manual_settings where singleton)
 or (u.email_confirmed_at is not null and u.last_sign_in_at is not null
 and coalesce(u.raw_user_meta_data->>'xm_setup_password','false')='false')) end;
revoke all on xm_assisted.order_accounts from public,anon,authenticated;

create function public.xm_manual_order_access(enabled_arg boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Admin access required'; end if;
 if enabled_arg is not null then
  update xm_assisted.manual_settings set enabled=enabled_arg where singleton;
 end if;
 return (select jsonb_build_object('enabled',s.enabled,
 'ids',coalesce((select jsonb_agg(id) from xm_assisted.order_accounts),'[]'::jsonb),
 'manual',coalesce((select jsonb_agg(id) from xm_assisted.order_accounts where manual),'[]'::jsonb))
 from xm_assisted.manual_settings s where singleton);
end $$;
revoke all on function public.xm_manual_order_access(boolean) from public,anon;
grant execute on function public.xm_manual_order_access(boolean) to authenticated;

do $$
declare f text; old_guard text:='perform 1 from public.customers where id=p_customer and approval_status=''approved'' and user_id is not null for share;';
begin
 select pg_get_functiondef(oid) into strict f from pg_proc where pronamespace='public'::regnamespace and proname='xm_admin_checkout' and md5(prosrc)='33e324640e6fe710dc8830f2abb499c2';
 if strpos(f,old_guard)=0 then raise exception 'Checkout changed'; end if;
 execute replace(f,old_guard,'perform 1 from xm_assisted.manual_settings where singleton for share;
 perform 1 from public.customers c where c.id=p_customer and c.approval_status=''approved'' and exists(select 1 from xm_assisted.order_accounts a where a.id=c.id) for share;');
end $$;
