-- Admin-supervised login replacement, never a direct edit of the auth email.
-- An invitation to an unused mailbox creates a new auth identity without a
-- customer record. Only a verified invitation can replace the existing login.
-- Keep the customer ID, Square mapping, orders and explicit contact email.
begin;
-- Direct authenticated/customer-table writes must not bypass the trusted
-- recovery and activation functions. Contact and pre-activation email edits
-- remain available. This uses the same privileged-role pattern as the
-- existing production Square mapping guard.
create or replace function public.xm_guard_customer_login_identity()
returns trigger language plpgsql set search_path='' as $$
begin
 if current_user<>'postgres' and (
  new.user_id is distinct from old.user_id
  or (old.user_id is not null and new.email is distinct from old.email)
 ) then raise exception 'Login changes require trusted verified recovery';end if;
 return new;
end $$;
create trigger xm_guard_customer_login_identity before update on public.customers
 for each row execute function public.xm_guard_customer_login_identity();

create table xm_fieldwork.login_recoveries (
 request_id uuid primary key default gen_random_uuid(),
 buyer uuid not null references public.customers(id),
 actor uuid not null,
 old_user uuid not null,
 old_email text not null,
 new_email text not null,
 expected_version timestamptz not null,
 nonce uuid not null unique default gen_random_uuid(),
 requested_at timestamptz not null default now(),
 invited_user uuid unique,
 invited_at timestamptz,
 completed_at timestamptz,
 completed_by uuid,
 cancelled_at timestamptz,
 cancelled_by uuid
);
create unique index xm_recovery_open_buyer on xm_fieldwork.login_recoveries(buyer) where completed_at is null and cancelled_at is null;
create unique index xm_recovery_open_email on xm_fieldwork.login_recoveries(new_email) where completed_at is null and cancelled_at is null;
alter table xm_fieldwork.login_recoveries enable row level security;
revoke all on xm_fieldwork.login_recoveries from public, anon, authenticated, service_role;

create or replace function public.xm_prepare_login_recovery(buyer_arg uuid, actor_arg uuid, expected timestamptz, next_email text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.customers%rowtype; r xm_fieldwork.login_recoveries%rowtype; addr text:=lower(trim(next_email));
begin
 if not exists(select 1 from public.admin_users where user_id=actor_arg) then raise exception 'Admin required'; end if;
 if not coalesce(length(addr) between 3 and 254 and addr ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' and addr !~ '[[:cntrl:]]',false) then return jsonb_build_object('result','invalid'); end if;
 perform pg_advisory_xact_lock(hashtext('xm_admin_create_buyer'));
 select * into strict c from public.customers where id=buyer_arg for update;
 if c.updated_at is distinct from expected then return jsonb_build_object('result','refresh'); end if;
 if c.user_id is null or c.is_test is not false or c.square_sandbox_customer_id is not null or c.approval_status='rejected' or c.user_id=actor_arg or exists(select 1 from public.admin_users where user_id=c.user_id) or exists(select 1 from xm_fieldwork.portal_archive where customer=c.id) then return jsonb_build_object('result','ineligible'); end if;
 if not exists(select 1 from auth.users where id=c.user_id and lower(trim(email))=lower(trim(c.email))) then return jsonb_build_object('result','auth_mismatch'); end if;
 if addr=lower(trim(c.email)) then return jsonb_build_object('result','invalid'); end if;
 select * into r from xm_fieldwork.login_recoveries where buyer=c.id and completed_at is null and cancelled_at is null for update;
 if found then
   if r.invited_user is not null or r.requested_at>now()-interval '2 minutes' then return jsonb_build_object('result','waiting'); end if;
   if r.old_user is distinct from c.user_id or r.old_email<>lower(trim(c.email)) then return jsonb_build_object('result','conflict'); end if;
 end if;
 if exists(select 1 from auth.users where lower(trim(email))=addr)
 or exists(select 1 from public.customers where lower(trim(email))=addr)
 or exists(select 1 from xm_fieldwork.login_recoveries where new_email=addr and completed_at is null and cancelled_at is null and buyer<>c.id)
 then return jsonb_build_object('result','conflict'); end if;
 if r.request_id is null then
 insert into xm_fieldwork.login_recoveries(buyer,actor,old_user,old_email,new_email,expected_version) values(c.id,actor_arg,c.user_id,lower(trim(c.email)),addr,c.updated_at) returning * into r;
 else
 update xm_fieldwork.login_recoveries set actor=actor_arg,new_email=addr,expected_version=c.updated_at,nonce=gen_random_uuid(),requested_at=now() where request_id=r.request_id returning * into r;
 end if;
 return jsonb_build_object('result','prepared','nonce',r.nonce,'email',r.new_email);
end $$;
revoke all on function public.xm_prepare_login_recovery(uuid,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.xm_prepare_login_recovery(uuid,uuid,timestamptz,text) to service_role;

-- Preserve the established signup and activation behavior. The recovery
-- nonce is private and one-time; ordinary signups cannot claim a customer.
create or replace function public.handle_new_customer()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_user_meta_data ? 'xm_login_recovery_nonce' then
  update xm_fieldwork.login_recoveries r set invited_user=new.id,invited_at=now()
   where r.nonce::text=new.raw_user_meta_data->>'xm_login_recovery_nonce'
     and r.invited_user is null and r.completed_at is null and r.cancelled_at is null and r.requested_at>now()-interval '5 minutes'
     and r.new_email=lower(trim(new.email));
  if not found then raise exception 'Invalid account recovery';end if;
  return new;
 end if;
 if new.raw_user_meta_data ? 'xm_activation_nonce' then
 update public.customers c set user_id=new.id from xm_fieldwork.activations a where a.buyer=c.id and a.nonce::text=new.raw_user_meta_data->>'xm_activation_nonce' and a.linked is null and a.requested>now()-interval '5 minutes' and a.email=lower(new.email) and lower(trim(c.email))=a.email and c.is_test=false and c.user_id is null and c.approval_status='approved' and c.square_customer_id is not null and public.xm_admin_buyer_check(c.id);
 if not found then raise exception 'Invalid activation';end if;
 update xm_fieldwork.activations set linked=new.id where nonce::text=new.raw_user_meta_data->>'xm_activation_nonce';
 return new;
 end if;
 insert into public.customers(user_id,business_name,contact_name,email,phone,delivery_address,city,state,zip_code,approval_status)
 values(new.id,coalesce(nullif(trim(new.raw_user_meta_data->>'business_name'),''),'Pending Business Information'),
 nullif(trim(new.raw_user_meta_data->>'contact_name'),''),new.email,
 nullif(trim(new.raw_user_meta_data->>'phone'),''),nullif(trim(new.raw_user_meta_data->>'delivery_address'),''),
 nullif(trim(new.raw_user_meta_data->>'city'),''),coalesce(nullif(trim(new.raw_user_meta_data->>'state'),''),'SC'),
 nullif(trim(new.raw_user_meta_data->>'zip_code'),''),'pending');
 return new;
end $$;

create or replace function public.xm_login_recovery_status(buyer_arg uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c public.customers%rowtype; r xm_fieldwork.login_recoveries%rowtype; verified boolean; next_verified boolean;
begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Admin required';end if;
 select * into strict c from public.customers where id=buyer_arg;
 if c.user_id=auth.uid() or exists(select 1 from public.admin_users where user_id=c.user_id) or exists(select 1 from xm_fieldwork.portal_archive where customer=c.id) then raise exception 'Ineligible';end if;
 select exists(select 1 from auth.users where id=c.user_id and lower(trim(email))=lower(trim(c.email)) and email_confirmed_at is not null) into verified;
 select * into r from xm_fieldwork.login_recoveries where buyer=c.id order by requested_at desc limit 1;
 if r.request_id is null then return jsonb_build_object('result','idle','verified',verified);end if;
 select exists(select 1 from auth.users where id=r.invited_user and lower(trim(email))=r.new_email and email_confirmed_at>r.invited_at and last_sign_in_at>=r.invited_at) into next_verified;
 return jsonb_build_object('result',case when r.cancelled_at is not null then 'cancelled' when r.completed_at is not null then 'complete' when r.old_user is distinct from c.user_id or r.old_email<>lower(trim(c.email)) then 'conflict' when next_verified then 'ready' when r.invited_user is not null then 'awaiting' else 'unconfirmed' end,
  'verified',verified,'next_email',r.new_email,'request_id',r.request_id,'requested_at',r.requested_at);
end $$;
revoke all on function public.xm_login_recovery_status(uuid) from public,anon;
grant execute on function public.xm_login_recovery_status(uuid) to authenticated;

create or replace function public.xm_complete_login_recovery(buyer_arg uuid,actor_arg uuid,expected timestamptz,request_arg uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.customers%rowtype; r xm_fieldwork.login_recoveries%rowtype;
begin
 if not exists(select 1 from public.admin_users where user_id=actor_arg) then raise exception 'Admin required';end if;
 perform pg_advisory_xact_lock(hashtext('xm_admin_create_buyer'));
 select * into strict c from public.customers where id=buyer_arg for update;
 select * into strict r from xm_fieldwork.login_recoveries where buyer=c.id and request_id=request_arg for update;
 if r.cancelled_at is not null then return jsonb_build_object('result','cancelled');end if;
 if r.completed_at is not null then return jsonb_build_object('result','complete');end if;
 if c.updated_at is distinct from expected or c.user_id is distinct from r.old_user or lower(trim(c.email)) is distinct from r.old_email then return jsonb_build_object('result','refresh');end if;
 if c.is_test is not false or c.square_sandbox_customer_id is not null or c.approval_status='rejected' or exists(select 1 from xm_fieldwork.portal_archive where customer=c.id) or exists(select 1 from public.admin_users where user_id in (r.old_user,r.invited_user)) then return jsonb_build_object('result','ineligible');end if;
 if not exists(select 1 from auth.users where id=r.old_user and lower(trim(email))=r.old_email) then return jsonb_build_object('result','auth_mismatch');end if;
 if not exists(select 1 from auth.users where id=r.invited_user and lower(trim(email))=r.new_email and email_confirmed_at>r.invited_at and last_sign_in_at>=r.invited_at) then return jsonb_build_object('result','awaiting');end if;
 if exists(select 1 from public.customers where id<>c.id and (user_id=r.invited_user or lower(trim(email))=r.new_email)) then return jsonb_build_object('result','conflict');end if;
 -- The new authenticated UID must not already own another profile. RLS
 -- links customer and order access by this UID; old tokens lose access to
 -- this customer's records even if an already-issued token has not expired.
 update public.customers set user_id=r.invited_user,email=r.new_email,contact_email=coalesce(nullif(trim(c.contact_email),''),c.email) where id=c.id;
 update xm_fieldwork.login_recoveries set completed_at=now(),completed_by=actor_arg where request_id=r.request_id;
 return jsonb_build_object('result','complete');
end $$;
revoke all on function public.xm_complete_login_recovery(uuid,uuid,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.xm_complete_login_recovery(uuid,uuid,timestamptz,uuid) to service_role;

-- Cancelling leaves any already-created Auth identity unlinked. It cannot
-- claim the account or be reused by later recovery requests. Never delete
-- an auth identity or change the existing customer's login as part of cancel.
create or replace function public.xm_cancel_login_recovery(buyer_arg uuid,actor_arg uuid,expected timestamptz,request_arg uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.customers%rowtype; r xm_fieldwork.login_recoveries%rowtype;
begin
 if not exists(select 1 from public.admin_users where user_id=actor_arg) then raise exception 'Admin required';end if;
 perform pg_advisory_xact_lock(hashtext('xm_admin_create_buyer'));
 select * into strict c from public.customers where id=buyer_arg for update;
 select * into strict r from xm_fieldwork.login_recoveries where buyer=c.id and request_id=request_arg for update;
 if r.completed_at is not null then return jsonb_build_object('result','complete');end if;
 if r.cancelled_at is not null then return jsonb_build_object('result','cancelled');end if;
 if c.updated_at is distinct from expected or c.user_id is distinct from r.old_user then return jsonb_build_object('result','refresh');end if;
 update xm_fieldwork.login_recoveries set cancelled_at=now(),cancelled_by=actor_arg where request_id=r.request_id;
 return jsonb_build_object('result','cancelled');
end $$;
revoke all on function public.xm_cancel_login_recovery(uuid,uuid,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.xm_cancel_login_recovery(uuid,uuid,timestamptz,uuid) to service_role;

-- Preserve a permanent record of reviewed archived matches. Never move or
-- clear an existing Square link; new business ownership requires a separately
-- verified mailbox, new portal ID, and an explicit Square review.
create table xm_fieldwork.archived_replacements (
 buyer uuid not null references public.customers(id),
 previous_buyer uuid not null references public.customers(id),
 previous_version timestamptz not null,
 actor uuid not null,
 reviewed_at timestamptz not null default now(),
 primary key(buyer,previous_buyer),
 check(buyer<>previous_buyer)
);
alter table xm_fieldwork.archived_replacements enable row level security;
revoke all on xm_fieldwork.archived_replacements from public,anon,authenticated,service_role;

create or replace function public.xm_admin_create_buyer(details jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.customers%rowtype; mail text:=lower(trim(details->>'email')); company text:=trim(details->>'business_name'); person text:=trim(details->>'contact_name'); street text:=trim(details->>'delivery_address'); town text:=trim(details->>'city'); region text:=upper(trim(details->>'state')); zip text:=trim(details->>'zip_code'); tel text:=regexp_replace(coalesce(details->>'phone',''),'[^0-9]','','g'); reviewed jsonb; matches jsonb;
begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Admin required';end if;
 if length(tel)=11 and left(tel,1)='1' then tel:=substr(tel,2);end if;
 if not coalesce(length(company) between 1 and 100 and company !~* '^(pending business info|incomplete retailer profile)' and length(person) between 1 and 100 and length(street) between 1 and 150 and length(town) between 1 and 80 and region ~ '^[A-Z]{2}$' and zip ~ '^[0-9]{5}(-[0-9]{4})?$' and length(mail)<=254 and mail ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' and (tel='' or tel ~ '^[2-9][0-9]{9}$') and concat(company,person,mail,street,town)!~'[[:cntrl:]]',false) then raise exception 'Invalid customer details';end if;
 perform pg_advisory_xact_lock(hashtext('xm_admin_create_buyer'));
 -- Login/email collision remains non-overridable even for archived records.
 if exists(select 1 from public.customers where lower(trim(email))=mail) or exists(select 1 from auth.users where lower(trim(email))=mail) or exists(select 1 from xm_fieldwork.login_recoveries where new_email=mail and completed_at is null and cancelled_at is null) then return jsonb_build_object('duplicate',true,'reason','email');end if;
 if exists(select 1 from public.customers c where ((lower(trim(c.business_name))=lower(company) and lower(trim(c.delivery_address))=lower(street) and c.zip_code=zip) or (tel<>'' and right(regexp_replace(c.phone,'[^0-9]','','g'),10)=tel)) and not exists(select 1 from xm_fieldwork.portal_archive a where a.customer=c.id)) then return jsonb_build_object('duplicate',true,'reason','active');end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'updated_at',c.updated_at,'business_name',c.business_name,'city',c.city,'delivery_address',c.delivery_address,'square_linked',c.square_customer_id is not null) order by c.id),'[]'::jsonb) into matches
 from public.customers c join xm_fieldwork.portal_archive a on a.customer=c.id
 where (lower(trim(c.business_name))=lower(company) and lower(trim(c.delivery_address))=lower(street) and c.zip_code=zip) or (tel<>'' and right(regexp_replace(c.phone,'[^0-9]','','g'),10)=tel);
 reviewed:=details->'archived_review';
 if matches<>'[]'::jsonb and (reviewed is distinct from matches or details->>'confirmed_separate_buyer' is distinct from 'true') then return jsonb_build_object('duplicate',true,'reason','archived','archived_matches',matches);end if;
 insert into public.customers(business_name,contact_name,email,phone,delivery_address,city,state,zip_code,approval_status,is_test) values(company,person,mail,nullif(tel,''),street,town,region,zip,'pending',false) returning * into b;
 insert into xm_fieldwork.admin_buyers(buyer_id,created_by) values(b.id,auth.uid());
 insert into xm_fieldwork.archived_replacements(buyer,previous_buyer,previous_version,actor) select b.id,(m->>'id')::uuid,(m->>'updated_at')::timestamptz,auth.uid() from jsonb_array_elements(matches) m;
 return jsonb_build_object('id',b.id,'updated_at',b.updated_at);
end $$;

create or replace function public.xm_archived_replacement_refs(buyer_arg uuid,actor_arg uuid,expected timestamptz)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when exists(select 1 from public.admin_users where user_id=actor_arg)
 and exists(select 1 from public.customers c where c.id=buyer_arg and c.updated_at=expected and c.approval_status='pending' and c.user_id is null and c.is_test=false and c.square_customer_id is null)
 and exists(select 1 from xm_fieldwork.archived_replacements where buyer=buyer_arg)
 and not exists(select 1 from xm_fieldwork.archived_replacements r left join xm_fieldwork.portal_archive a on a.customer=r.previous_buyer left join public.customers old on old.id=r.previous_buyer where r.buyer=buyer_arg and (a.customer is null or old.updated_at is distinct from r.previous_version))
 then coalesce((select jsonb_agg(c.square_customer_id) from xm_fieldwork.archived_replacements r join public.customers c on c.id=r.previous_buyer where r.buyer=buyer_arg and c.square_customer_id is not null),'[]'::jsonb) else '[]'::jsonb end;
$$;
revoke all on function public.xm_archived_replacement_refs(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.xm_archived_replacement_refs(uuid,uuid,timestamptz) to service_role;
commit;
