begin;
create table if not exists xm_marketing.welcome (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default true,
 subject text not null check(length(trim(subject)) between 1 and 140 and subject !~ '[[:cntrl:]]'),
 message text not null check(length(trim(message)) between 1 and 4000),
 revision integer not null default 1
);
insert into xm_marketing.welcome(subject,message) values
('Your Xtra-Mile wholesale account is approved',
$letter$Hi there,

Welcome to Xtra-Mile! Your wholesale account is approved. Your dashboard is ready, and you can now see your account pricing and manage orders.

Here’s a quick guide to your account.

1. Sign in at https://xtra-mile-ordering.vercel.app/ with your approved email.
2. Open Shop Beverages. Pick a brand and flavor, then tap + for each case you want.
3. Select Review order. Check your case counts and pricing, request a delivery date and add any receiving instructions.
4. Select Submit wholesale order. If you see Request custom quote, that sends a pricing request instead. Follow your order in My Orders.

Use My Orders to review previous purchases, Sales & Margins to check financials, and Support & Samples for help or sample requests. You can change your email preferences at the bottom of the dashboard.

If you need help signing in or using your account, call me at (703) 731-1334 or email hello@xtra-milebeverage.com.

Maxx Baldino
Xtra-Mile Beverage Company$letter$) on conflict do nothing;
create table if not exists xm_marketing.new_accounts (
 customer uuid primary key references public.customers(id) on delete cascade,
 address text not null unique, enrolled uuid unique, claimed timestamptz, sent timestamptz
);
revoke all on xm_marketing.new_accounts,xm_marketing.welcome from public,anon,authenticated;

create or replace function xm_marketing.enroll_new() returns trigger
language plpgsql security definer set search_path='' as $$
declare addr text:=lower(trim(new.email)); choices text[]:=array['New releases','Specials','Discounts'];
begin
 if new.is_test is true or nullif(addr,'') is null then return new; end if;
 if tg_op='INSERT' and (select enabled from xm_marketing.welcome)
 and not exists(select from public.customers where id<>new.id and lower(trim(email))=addr)
 then
 insert into xm_marketing.new_accounts(customer,address) values(new.id,addr) on conflict do nothing;
 end if;
 if new.user_id is not null and new.approval_status='approved'
 and exists(select from xm_marketing.new_accounts where customer=new.id and address=addr and enrolled is null)
 and exists(select from auth.users where id=new.user_id and lower(trim(email))=addr and coalesce(raw_user_meta_data->>'marketing_opt_out','false')<>'true')
 and not exists(select from xm_marketing.events where uid=new.user_id or lower(trim(email))=addr)
 and not exists(select from xm_marketing.preferences where uid=new.user_id or lower(trim(email))=addr)
 then
 insert into xm_marketing.preferences(uid,email,topics) values(new.user_id,addr,choices) on conflict do nothing;
 if found then
 insert into xm_marketing.events(uid,email,topics,source) values(new.user_id,addr,choices,'new customer default');
 update xm_marketing.new_accounts set enrolled=new.user_id where customer=new.id;
 end if;
 end if;
 return new;
end $$;
revoke all on function xm_marketing.enroll_new() from public,anon,authenticated;
create or replace trigger xm_new_customer_default after insert or update of user_id,approval_status on public.customers
for each row execute function xm_marketing.enroll_new();

create or replace view xm_marketing.welcome_audience as
select n.customer,n.address,n.claimed,n.sent from xm_marketing.new_accounts n join public.customers c on c.id=n.customer and c.user_id=n.enrolled
 join auth.users u on u.id=n.enrolled join xm_marketing.preferences p on p.uid=u.id and p.email=n.address
 where u.email_confirmed_at is not null and lower(trim(u.email))=n.address and lower(trim(c.email))=n.address
 and c.approval_status='approved' and c.is_test is not true and cardinality(p.topics)=3 and p.topics @> array['New releases','Specials','Discounts'];
revoke all on xm_marketing.welcome_audience from public,anon,authenticated;
create or replace function public.xm_welcome_queue(operation text default 'read',target uuid default null, directory text[] default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if public.is_admin() is not true then raise exception 'Admin required'; end if;
 if operation='directory' then
 return (select coalesce(jsonb_agg(distinct addr),'[]') from unnest(directory) addr
 where not exists(select from auth.users where lower(trim(email))=addr)
 and not exists(select from public.customers where lower(trim(email))=addr)
 and not exists(select from xm_marketing.preferences where lower(trim(email))=addr)
 and not exists(select from xm_marketing.events where lower(trim(email))=addr));
 elsif operation='claim' then
 update xm_marketing.new_accounts n set claimed=clock_timestamp() where n.customer=target and claimed is null and sent is null
 and exists(select from xm_marketing.welcome_audience a where a.customer=target)
 and (select enabled from xm_marketing.welcome);
 if not found then raise exception 'Unavailable'; end if;
 elsif operation='sent' then
 update xm_marketing.new_accounts set sent=clock_timestamp() where customer=target and claimed is not null and sent is null;
 if not found then raise exception 'Unavailable'; end if;
 elsif operation<>'read' then raise exception 'Invalid action';
 end if;
 return (select coalesce(jsonb_agg(to_jsonb(a) order by a.address),'[]') from xm_marketing.welcome_audience a where a.sent is null);
end $$;
revoke all on function public.xm_welcome_queue(text,uuid,text[]) from public,anon;
grant execute on function public.xm_welcome_queue(text,uuid,text[]) to authenticated;

create or replace function public.xm_welcome_campaign(draft jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if public.is_admin() is not true then raise exception 'Admin required'; end if;
 if draft is not null then
 update xm_marketing.welcome set enabled=(draft->>'enabled')::boolean,subject=trim(draft->>'subject'),message=trim(draft->>'message'),revision=revision+1
 where revision=(draft->>'revision')::integer;
 if not found then raise exception 'Reload before saving'; end if;
 end if;
 return (select to_jsonb(w)-'singleton'||jsonb_build_object('eligible',(
 select count(*) from xm_marketing.welcome_audience where sent is null
 )) from xm_marketing.welcome w);
end $$;
revoke all on function public.xm_welcome_campaign(jsonb) from public,anon;
grant execute on function public.xm_welcome_campaign(jsonb) to authenticated;
commit;
