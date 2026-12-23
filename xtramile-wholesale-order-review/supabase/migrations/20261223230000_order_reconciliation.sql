begin;
alter table public.xm_email_followup drop constraint xm_email_followup_outcome_check,
 add constraint xm_email_followup_outcome_check check(outcome in ('Sent','Confirmed','Completed'));

create function public.xm_complete_email(p_key uuid,p_revision uuid,p_previous timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Administrator required'; end if;
 update public.xm_email_followup set outcome='Completed',handled_at=now(),handled_by=auth.uid()
 where message_key=p_key and revision=p_revision and handled_at=p_previous and outcome in ('Sent','Confirmed');
 return found;
end $$;

-- Separate from Square status and payment data. Preserve corrections for audit.
create table public.xm_invoice_records(
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id),
 reference text not null check(reference ~ '^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$'),
 recorded_by uuid not null default auth.uid(), recorded_at timestamptz not null default now(),
 undone_by uuid, undone_at timestamptz
);
create unique index xm_active_order on public.xm_invoice_records(order_id) where undone_at is null;
create unique index xm_active_reference on public.xm_invoice_records(lower(reference)) where undone_at is null;
alter table public.xm_invoice_records enable row level security;
revoke all on public.xm_invoice_records from public,anon,authenticated;
grant select(order_id,id,reference,recorded_at,undone_at) on public.xm_invoice_records to authenticated;
create policy admin_read on public.xm_invoice_records for select to authenticated using ((select public.is_admin()));

create function public.xm_record_invoice(p_order uuid,p_reference text,p_undo uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare o public.orders%rowtype; result uuid;
begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Administrator required'; end if;
 select * into strict o from public.orders where id=p_order for update;
 if p_undo is not null then
  update public.xm_invoice_records set undone_at=now(),undone_by=auth.uid()
   where id=p_undo and order_id=p_order and undone_at is null returning id into strict result;
  return result;
 end if;
 if o.is_test is not false or coalesce(o.square_environment::text,'production')<>'production'
 or o.id='6b47047d-bcb9-4782-a7fd-92d0ffa34adf'
 or not exists(select 1 from public.customers where id=o.customer_id and is_test=false and lower(trim(business_name))<>'xtra-mile internal validation')
 or o.requires_quote is not false or coalesce(o.subtotal,0)<=0
 or o.order_status::text ~* 'cancel|reject|void|refund'
 or ((o.invoice_sync_status::text in ('pending','failed','manual_review') and o.square_invoice_id is null
 and o.square_invoice_status is null and o.square_invoice_number is null)
 or (o.invoice_sync_status::text='created' and o.square_invoice_status='DRAFT' and o.square_invoice_id is not null)) is not true
 or o.invoice_processing_token is not null
 or exists(select 1 from public.invoice_processing_queue where order_id=p_order
 and (processing_token is not null or status::text not in ('completed','cancelled','failed','manual_review')))
 or exists(select 1 from public.xm_order_archive where order_id=p_order)
 then raise exception 'Order locked or ineligible'; end if;
 if exists(select 1 from public.orders where lower(trim(square_invoice_number))=lower(p_reference))
 then raise exception 'Invoice already linked' using errcode='23505'; end if;
 insert into public.xm_invoice_records(order_id,reference) values(p_order,p_reference) returning id into result;
 return result;
end $$;

-- Reject stale confirmation and draft attempts even from an older admin session.
create function public.xm_guard_recorded_invoice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.xm_invoice_records where order_id=new.id and undone_at is null)
 then raise exception 'Manual invoice recorded. Review in Orders first.'; end if;
 return new;
end $$;
create trigger xm_recorded_invoice_lock before update of accepted_at,confirmed_delivery_date,invoice_processing_token,invoice_sync_status,subtotal,customer_id on public.orders
 for each row execute function public.xm_guard_recorded_invoice();
revoke all on function public.xm_guard_recorded_invoice() from public,anon,authenticated;
revoke all on function public.xm_record_invoice(uuid,text,uuid),public.xm_complete_email(uuid,uuid,timestamptz) from public,anon;
grant execute on function public.xm_record_invoice(uuid,text,uuid),public.xm_complete_email(uuid,uuid,timestamptz) to authenticated;
notify pgrst,'reload schema';
commit;
