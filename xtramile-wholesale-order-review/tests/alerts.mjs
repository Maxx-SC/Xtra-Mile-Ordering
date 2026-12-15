import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inbox} from '../src/notifications.js'
const account={user_id:'alice',approval_status:'pending',id:'1'}
const list=inbox([account,{...account,id:'2'},{...account,is_test:true},{...account,archive:{}},{...account,user_id:null},{...account,approval_status:'approved'}],{'1':{verified:true},'2':{verified:false}},[{id:'new',live:true,delivery:true},{id:'cancel',live:true,delivery:true,order_status:'cancelled'}],[{id:'1'},{id:'2',ack_at:'now'}])
assert.deepEqual(list.map(i=>i.id),['a1','onew','t1','a2'])
assert.equal(list.filter(i=>i.urgent).length,3)
console.log('Inbox filters and action count passed')
const {PGlite}=await import(process.env.PGLITE_PATH||'@electric-sql/pglite')
const db=new PGlite()
const run=async sql=>{try{return await db.exec(sql)}catch(e){console.error(e.message,e.where,sql.slice(Math.max(0,e.position-60),+e.position+100));process.exit(1)}}
const get=async sql=>(await run(sql))[0].rows
await run(`
create role anon;create role authenticated;create role service_role;
create schema xm_fieldwork;create table xm_fieldwork.portal_archive(customer uuid);
create table public.admin_users(user_id uuid);
insert into public.admin_users values('00000000-0000-0000-0000-000000000001');
create schema auth;create schema cron;create schema net;
create function cron.schedule(text,text,text) returns int language sql as 'select 1';
create table net.posts(body jsonb);
create function net.http_post(url text,body jsonb,timeout_milliseconds int) returns void language sql as 'insert into net.posts values ($2)';
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
create table public.customers(id uuid primary key default gen_random_uuid(),user_id uuid,approval_status text default 'pending',is_test boolean default false,email text,created_at timestamptz default now());
create function public.is_admin() returns boolean language sql as $$select current_setting('request.jwt.claim.sub',true)='00000000-0000-0000-0000-000000000001'$$;
create function public.xm_portal_archive() returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.xm_retailer_readiness() returns jsonb language sql as $$select jsonb_object_agg(id::text,jsonb_build_object('verified',true)) from public.customers$$;
insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-000000000001','maxx@xtra-milebeverage.com',now()),(gen_random_uuid(),'shop@example.invalid',now());
`)
const migration=readFileSync('supabase/approval-alerts.sql','utf8').replace(/^create extension.*$/gm,'')
await run(migration)
await run(migration)
await run(`select public.xm_alert_device('key',id,null,'{}','https://example.invalid') from auth.users where email like 'maxx@%';
select public.xm_alert_device('save',id,jsonb_build_object('endpoint',device),null,null) from auth.users cross join (values ('phone'),('laptop')) t(device) where email like 'maxx@%';`)
const add="insert into customers(user_id,email) select id,email from auth.users where email like 'shop@%';"
await run(add+"update customers set created_at=now()-interval '1 day';"+add+"update customers set is_test=true where created_at=now();")
await run(add+"update auth.users set email_confirmed_at=null where email like 'shop@%';select xm_alerts.tick()")
assert.equal((await get('select * from net.posts')).length,0)
await run("update auth.users set email_confirmed_at=now();select xm_alerts.tick();select xm_alerts.tick()")
const posts=await get('select * from net.posts')
assert.equal(posts.length,2)
const take=async i=>(await get("select public.xm_alert_take('"+posts[i].body.nonce+"') as job"))[0].job
const first=await take(0)
assert.ok(first.subscription)
assert.equal(await take(0),null)
await run("select public.xm_alert_result('"+first.id+"',201);update customers set approval_status='approved'")
assert.equal(await take(1),null)
await run("update xm_alerts.deliveries set next_try=now();select xm_alerts.tick()")
assert.equal((await get('select * from net.posts')).length,2)
assert.equal((await get("select has_function_privilege('authenticated','public.xm_alert_take(uuid)','execute') as ok"))[0].ok,false)
console.log('Migration, 2 devices, test and historical exclusions, verification, deduplication, nonce replay protection, approval recheck and permissions passed')
await db.close()
