// Local Postgres fixture mirrors the production activities table/RPC and
// private route-sync queue; no network calls or production records involved.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const db=new PGlite()
await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create schema xm_fieldwork; create schema auth;
 create function auth.uid() returns uuid language sql as $$
 select case current_setting('test.uid',true)
 when 'admin' then '00000000-0000-0000-0000-000000000001'::uuid
 when 'buyer' then '00000000-0000-0000-0000-000000000002'::uuid end $$;
 create function public.is_admin() returns boolean language sql as $$
 select current_setting('test.uid',true)='admin' $$;
 create table public.customers(square_customer_id text,delivery_address text,city text,state text,zip_code text,is_test boolean not null default false);
 create table xm_fieldwork.activities(
 item text primary key check(length(item) between 1 and 512),
 stage text not null check(stage in('open','planned','done')),
 category text not null check(length(category)<=80),
 note text not null check(length(note)<=1200),
 due date,actor uuid not null,changed timestamptz not null default now(),
 check(stage<>'planned' or (due is not null and trim(note)<>''))
 );
 alter table xm_fieldwork.activities enable row level security;
 create function public.xm_sales_actions(change jsonb default null) returns jsonb
 language plpgsql security definer set search_path='' as $$
 begin
 if auth.uid() is null or public.is_admin() is not true then raise exception 'Admin required';end if;
 if change is not null then
 insert into xm_fieldwork.activities as a(item,stage,category,note,due,actor) values(change->>'item',change->>'stage',change->>'category',change->>'note',(change->>'due')::date,auth.uid()) on conflict(item) do update set stage=excluded.stage,category=excluded.category,note=excluded.note,due=excluded.due,actor=excluded.actor,changed=clock_timestamp() where a.changed=(change->>'version')::timestamptz;
 if not found then raise exception 'Refresh sales to see the latest changes';end if;end if;
 return (select coalesce(jsonb_object_agg(item,to_jsonb(a)-'actor'-'item'),'{}'::jsonb) from xm_fieldwork.activities a);end $$;
 revoke all on function public.xm_sales_actions(jsonb) from public,anon;
 grant execute on function public.xm_sales_actions(jsonb) to authenticated,service_role;
`)
const bridge=readFileSync(new URL('../supabase/migrations/20261218053500_route_google_sync.sql',import.meta.url),'utf8')
// The historical source has a duplicate tail after the first complete bridge;
// production has the first complete definitions only.
const end='revoke all on function xm_fieldwork.confirm_google_route(uuid,timestamptz,text) from public,anon,authenticated;'
await db.exec(bridge.slice(0,bridge.indexOf(end)+end.length).replace("google_id ~ '^[a-zA-Z0-9_-]+)",()=>"google_id ~ '^[a-zA-Z0-9_-]+$')"))
const legacy=JSON.stringify(['route','legacy','','Old stop','Charleston'])
await db.query("insert into xm_fieldwork.activities(item,stage,category,note,due,actor,changed) values($1,'planned','Other','Visit','2027-01-05','00000000-0000-0000-0000-000000000001','2026-10-02 13:30:00+00')",[legacy])
const migration=readFileSync(new URL('../supabase/migrations/20261230030857_route_calendar_timing.sql',import.meta.url),'utf8')
await db.exec(migration)
const action=async(change)=> (await db.query('select public.xm_sales_actions($1::jsonb) as rows',[change===undefined?null:JSON.stringify(change)])).rows[0].rows
await db.exec("set test.uid='admin'")
let rows=await action()
assert.equal(rows[legacy].created_at,rows[legacy].changed)
assert.equal(rows[legacy].start_time,null)
assert(!('actor' in rows[legacy]))
const item=JSON.stringify(['route','fixed','','Fixed meeting','Charleston'])
const baseChange={item,stage:'planned',category:'Other',note:'Visit Account',due:'2027-01-06',version:null}
rows=await action({...baseChange,start_time:'09:15',end_time:'10:45',color:'#45AB67'})
const initial=rows[item]
assert.deepEqual([initial.start_time,initial.end_time,initial.color,initial.position],['09:15','10:45','#45ab67',null])
// Old callers remain valid: edits and date-only moves preserve time and color;
// optimistic locking still rejects stale submissions.
rows=await action({...baseChange,due:'2027-01-07',note:'Bring samples',version:initial.changed})
assert.equal(rows[item].created_at,initial.created_at)
assert.deepEqual([rows[item].start_time,rows[item].end_time,rows[item].color],['09:15','10:45','#45ab67'])
await assert.rejects(action({...baseChange,version:initial.changed}),/Refresh sales/)
await assert.rejects(action({...baseChange,version:rows[item].changed,start_time:'10:15',end_time:'09:15'}),/activities_route_time_check/)
await assert.rejects(action({...baseChange,version:rows[item].changed,start_time:'9:15',end_time:'10:15'}),/activities_route_time_check/)
await assert.rejects(action({...baseChange,version:rows[item].changed,color:'url(evil)'}),/activities_route_color_check/)
await assert.rejects(action({...baseChange,version:rows[item].changed,position:'NaN'}),/Invalid calendar scheduling/)
assert.equal((await action())[item].changed,rows[item].changed)
// Completion does not erase metadata.
rows=await action({...baseChange,stage:'done',due:null,version:rows[item].changed})
assert.equal(rows[item].start_time,'09:15')
assert.equal(rows[item].end_time,'10:45')
assert.equal(rows[item].created_at,initial.created_at)
rows=await action({...baseChange,version:rows[item].changed})
assert.equal(rows[item].start_time,'09:15')
const held=rows[item].changed
// Fixed events never get accidentally leased by the legacy all-day worker.
const oldJobs=(await db.query('select * from xm_fieldwork.claim_google_routes()')).rows
assert.equal(oldJobs.length,1)
assert.equal(oldJobs[0].business,'Old stop')
const jobs=(await db.query('select * from xm_fieldwork.claim_google_routes_v2()')).rows
assert.equal(jobs.length,1)
assert.equal(jobs[0].business,'Fixed meeting')
assert.equal(jobs[0].start_time,'09:15')
assert.equal(jobs[0].end_time,'10:45')
assert.equal(jobs[0].revision.toISOString(),new Date(held).toISOString())
assert.equal((await db.query('select * from xm_fieldwork.claim_google_routes_v2()')).rows.length,0)
// Convert to flexible, give a manual position, and retain it on same-day edits.
rows=await action({...baseChange,version:rows[item].changed,start_time:null,end_time:null,color:null,position:1790000000000.25})
assert.deepEqual([rows[item].start_time,rows[item].end_time,rows[item].color,rows[item].position],[null,null,null,1790000000000.25])
rows=await action({...baseChange,note:'Edited on same day',version:rows[item].changed})
assert.equal(rows[item].position,1790000000000.25)
await assert.rejects(action({...baseChange,version:rows[item].changed,position:1e15}),/activities_route_position_check/)
rows=await action({...baseChange,due:'2027-01-09',version:rows[item].changed})
assert.equal(rows[item].position,null)
rows=await action({...baseChange,due:'2027-01-09',position:1790000000001,version:rows[item].changed})
assert.equal(rows[item].position,1790000000001)
rows=await action({...baseChange,due:'2027-01-09',start_time:'13:00',end_time:'13:30',version:rows[item].changed})
assert.equal(rows[item].position,null)
assert.equal(rows[item].created_at,initial.created_at)
// Preserve the prior admin check and private worker access.
await db.exec("set test.uid='buyer'")
await assert.rejects(action(),/Admin required/)
await assert.rejects(action({...baseChange,version:rows[item].changed}),/Admin required/)
await db.exec("set role anon")
await assert.rejects(action(),/permission denied/)
await assert.rejects(db.query('select * from xm_fieldwork.claim_google_routes_v2()'),/permission denied/)
await db.exec("reset role")
assert.equal((await db.query("select has_function_privilege('authenticated','xm_fieldwork.claim_google_routes_v2()','EXECUTE') ok")).rows[0].ok,false)
assert.equal((await db.query("select has_function_privilege('service_role','xm_fieldwork.claim_google_routes_v2()','EXECUTE') ok")).rows[0].ok,false)
await db.close()
console.log('Route metadata migration: old-client compatibility, optimistic lock, time/color/position validation, creation order, and private Google bridge passed.')
