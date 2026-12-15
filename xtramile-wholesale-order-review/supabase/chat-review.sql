-- Private notification ledger. No portal roles can read or write this table.
create table xm_alerts.chat_reviews(
 review_key text primary key check(review_key ~ '^[0-9a-f]{64}$'),
 announced_at timestamptz not null default now()
);
alter table xm_alerts.chat_reviews enable row level security;
revoke all on xm_alerts.chat_reviews from public,anon,authenticated;
create view xm_alerts.pending_reviews as
 select encode(sha256(convert_to(c.id::text || ':' || floor(extract(epoch from c.updated_at)*1000)::bigint::text,'UTF8')),'hex') as review_key,
 c.business_name,c.city,c.state,split_part(c.email,'@',2) as domain,c.created_at
 from public.customers c join auth.users u on c.user_id=u.id
 where c.approval_status='pending' and c.is_test is not true and c.updated_at is not null
 and u.email_confirmed_at is not null and lower(trim(u.email))=lower(trim(c.email))
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())
 and not exists (select from public.admin_users a where a.user_id=c.user_id)
 and not exists (select from xm_fieldwork.portal_archive x where x.customer=c.id);
revoke all on xm_alerts.pending_reviews from public,anon,authenticated;
