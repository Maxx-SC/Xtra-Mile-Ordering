import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'

const db=new PGlite()
try{
 await db.exec(`
  create role authenticated;
  create role anon;
  create table public.customers(id int primary key, user_id text, email text);
  insert into public.customers values (1,'retailer','login@example.invalid'),(2,null,'pending@example.invalid');
  alter table public.customers enable row level security;
  grant select,update on public.customers to authenticated;
  create policy own_profile on public.customers for select to authenticated using (user_id=current_setting('test.user_id',true));
  create policy admin_customers on public.customers for all to authenticated using (current_setting('test.user_id',true)='admin') with check (current_setting('test.user_id',true)='admin');
 `)
 await db.exec(readFileSync(new URL('../supabase/migrations/20261216202114_customer_contact_email.sql',import.meta.url),'utf8'))
 assert.deepEqual((await db.query('select contact_email from public.customers order by id')).rows,[{contact_email:null},{contact_email:null}])
 await db.exec("set role authenticated; set test.user_id='retailer';")
 assert.equal((await db.query("update public.customers set contact_email='wrong@example.invalid' where id=1 returning id")).rows.length,0)
 await db.exec("set test.user_id='admin'")
 await assert.rejects(db.query("update public.customers set contact_email='invalid' where id=1"),/customers_contact_email_format/)
 assert.deepEqual((await db.query("update public.customers set contact_email='orders@example.invalid' where id=1 returning email,contact_email")).rows,[{email:'login@example.invalid',contact_email:'orders@example.invalid'}])
 assert.equal((await db.query("update public.customers set email='never@example.invalid' where id=1 and user_id is null returning id")).rows.length,0)
 assert.deepEqual((await db.query("update public.customers set email='invite@example.invalid' where id=2 and user_id is null returning email")).rows,[{email:'invite@example.invalid'}])
 assert.deepEqual((await db.query("update public.customers set contact_email=null where id=1 returning email,contact_email")).rows,[{email:'login@example.invalid',contact_email:null}])
 await db.exec('reset role; set role anon')
 await assert.rejects(db.query("select contact_email from public.customers"),/permission denied/)
 console.log('Contact email migration preserves existing rows, sign-in email and permissions.')
}finally{await db.close()}
