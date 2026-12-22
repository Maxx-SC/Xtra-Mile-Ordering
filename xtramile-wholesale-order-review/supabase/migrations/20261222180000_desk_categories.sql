create table public.xm_desk_categories (
 record_key text primary key check (length(record_key) between 1 and 140),
 category text not null check(category in ('Upcoming','Pending','Past'))
);
alter table public.xm_desk_categories enable row level security;
revoke all on public.xm_desk_categories from public,anon,authenticated;
grant select,insert,update,delete on public.xm_desk_categories to authenticated;
create policy desk_admin on public.xm_desk_categories for all to authenticated
 using ((select public.is_admin())) with check ((select public.is_admin()));
notify pgrst,'reload schema';