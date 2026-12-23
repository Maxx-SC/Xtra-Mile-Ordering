import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {canRecord,reconcile} from '../src/manualInvoice.js'
const base={live:true,order_status:'confirmed',subtotal:40,requires_quote:false,is_test:false,xm_invoice_records:[],invoice_sync_status:'created',square_invoice_id:'inv:a',square_invoice_status:'DRAFT'}
assert(canRecord(base))
assert(!canRecord({...base,square_invoice_status:'PAID'}))
assert(!canRecord({...base,is_test:true}))
const manual=reconcile({...base,xm_invoice_records:[{reference:'XM-80'}]})
assert(!canRecord(manual)&&!manual.delivery&&!manual.conflict)
assert(reconcile({...manual,square_invoice_status:'UNPAID'}).conflict)
const {PGlite}=await import(process.env.PGLITE_PATH||'@electric-sql/pglite')
const db=new PGlite()
const run=s=>db.exec(s)
const id=n=>"'00000000-0000-0000-0000-00000000000"+n+"'"
await run(`create role authenticated; create role anon; create schema auth;
create function auth.uid() returns uuid language sql as $$select ${id(1)}::uuid$$;
create function public.is_admin() returns boolean language sql as $$select true$$;
create table customers(id uuid,is_test boolean,business_name text);
insert into customers values(${id(1)},false,'Cafe');
create table orders(id uuid primary key, customer_id uuid default ${id(1)}, is_test boolean default false,square_environment text default 'production',requires_quote boolean default false,subtotal numeric default 40,order_status text default 'confirmed',invoice_sync_status text default 'created',square_invoice_status text,square_invoice_id text,square_invoice_number text,invoice_processing_token uuid,accepted_at timestamptz,confirmed_delivery_date date);
create table xm_order_archive(order_id uuid);
create table invoice_processing_queue(order_id uuid,status text,processing_token uuid);
insert into orders(id,square_invoice_status,square_invoice_id,square_invoice_number) values(${id(2)},'DRAFT','inv:a','22');
insert into orders(id,invoice_sync_status) values(${id(3)},'failed');
insert into invoice_processing_queue values(${id(2)},'completed',null),(${id(3)},'processing',null);`)
await run(readFileSync('supabase/order-inbox.sql','utf8').split('create table public.xm_order_receipts')[0])
await run(readFileSync('supabase/migrations/20261223230000_order_reconciliation.sql','utf8'))
await run('set role authenticated')
const record=(n,ref)=>run(`select xm_record_invoice(${id(n)},'${ref}')`)
await assert.rejects(record(3,'44'),/locked/)
await assert.rejects(record(2,'22'),/already linked/)
const key=(await record(2,'XM-80'))[0].rows[0].xm_record_invoice
await run("reset role; update invoice_processing_queue set status='failed';")
await assert.rejects(run("update orders set invoice_sync_status='processing' where id="+id(2)),/Manual invoice/)
await assert.rejects(record(3,'xm-80'),/duplicate/)
await run(`select xm_record_invoice(${id(2)},'XM-80','${key}')`)
await record(3,'XM-80')
await run(`set role authenticated; insert into xm_email_followup(message_key,revision,outcome) values(${id(2)},${id(3)},'Sent');
select xm_complete_email(message_key,revision,handled_at) from xm_email_followup;`)
assert.equal((await run('select outcome from xm_email_followup'))[0].rows[0].outcome,'Completed')
await run(`delete from xm_email_followup; insert into xm_email_followup(message_key,revision,outcome) values(${id(2)},${id(3)},'Completed');reset role;
create or replace function public.is_admin() returns boolean language sql as $$select false$$;set role authenticated;`)
await assert.rejects(record(2,'45'),/Administrator/)
assert.equal((await run('select id from xm_invoice_records'))[0].rows.length,0)
await db.close()
