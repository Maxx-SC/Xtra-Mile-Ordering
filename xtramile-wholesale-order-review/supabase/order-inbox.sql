-- Shared admin follow-up state. No message bodies or customer email addresses.
create table public.xm_email_followup (
  message_key uuid not null,
  revision uuid not null, primary key(message_key,revision),
  outcome text not null check(outcome in ('Sent','Confirmed')),
  handled_at timestamptz not null default now(),
  handled_by uuid not null default auth.uid()
);
alter table public.xm_email_followup enable row level security;
revoke all on public.xm_email_followup from anon,authenticated,public;
grant select,delete on public.xm_email_followup to authenticated;
grant insert(message_key,revision,outcome) on public.xm_email_followup to authenticated;
create policy admin_followup on public.xm_email_followup for all to authenticated
 using ((select public.is_admin())) with check ((select public.is_admin()) and handled_by=(select auth.uid()));

create table public.xm_order_receipts(
 order_id uuid primary key references public.orders(id) on delete cascade,
 state text not null default 'reserved' check(state in ('reserved','accepted','failed')),
 created_at timestamptz not null default now()
);
alter table public.xm_order_receipts enable row level security;
revoke all on public.xm_order_receipts from anon,authenticated,public;
grant select,insert,update on public.xm_order_receipts to service_role;

-- Only disclose the channel, never the assisted order payload.
create function public.xm_order_channels() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Admin required'; end if;
 return coalesce((select jsonb_object_agg(a.order_id::text,case when a.payload->>3='Email order '||a.request_id::text then 'Email' else 'Manual' end)
 from xm_assisted.audit a where a.order_id is not null),'{}'::jsonb);
end;
$$;
revoke all on function public.xm_order_channels() from public,anon;
grant execute on function public.xm_order_channels() to authenticated;
