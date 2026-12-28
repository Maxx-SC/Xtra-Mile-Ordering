import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
test('service-only link writes immutable audit, refuses direct browser update, stale snapshots and conflicting identities',async()=>{
 const db=new PGlite()
 try{
 await db.exec(`
 CREATE ROLE service_role; CREATE ROLE authenticated; CREATE ROLE anon;
 CREATE SCHEMA auth;
 CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (auth.jwt()->>'sub')::uuid $$;
 CREATE TABLE public.admin_users(user_id uuid PRIMARY KEY);
 CREATE TABLE public.products(id uuid PRIMARY KEY,sku text,active boolean,updated_at timestamptz,square_product_id text,square_variation_id text,square_product_sync_status text,square_last_synced_at timestamptz);
 CREATE TABLE public.pricing_tiers(product_id uuid,tier_number int,min_cases int,max_cases int,price_per_case numeric);
 CREATE TABLE public.product_mapping_log(id uuid DEFAULT gen_random_uuid(),product_id uuid,performed_by uuid,environment text,action text,previous_square_product_id text,new_square_product_id text,previous_square_variation_id text,new_square_variation_id text,previous_sync_status text,new_sync_status text,verification_method text,verification_details jsonb,admin_notes text);
 CREATE FUNCTION public.guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF current_user<>'postgres' AND NEW.square_product_id IS DISTINCT FROM OLD.square_product_id THEN RAISE EXCEPTION 'Production product mapping requires trusted workflow'; END IF; RETURN NEW; END; $$;
 CREATE TRIGGER guard BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.guard();
 GRANT SELECT,UPDATE ON public.products TO authenticated;
 INSERT INTO public.admin_users VALUES ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');
 INSERT INTO public.products VALUES ('11111111-1111-4111-8111-111111111111','XM-SOLLO-002',false,'2026-12-28T04:42:40Z',null,null,'pending',null),('22222222-2222-4222-8222-222222222222','OTHER',false,'2026-12-28T04:42:40Z',null,null,'pending',null);
 INSERT INTO public.pricing_tiers VALUES ('11111111-1111-4111-8111-111111111111',1,1,5,68),('11111111-1111-4111-8111-111111111111',2,6,10,64),('11111111-1111-4111-8111-111111111111',3,11,15,54);
 `)
 await db.exec(readFileSync(new URL('../supabase/verified-product-mapping.sql',import.meta.url),'utf8'))
 const id='11111111-1111-4111-8111-111111111111',actor='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',time='2026-12-28T04:42:40Z'
 const details={environment:'production',mapping_verified:true,square_product_id:'PEACH',square_variation_id:'BASE',sku:'XM-SOLLO-002',tiers:[[1,1,5,6800,'BASE'],[2,6,10,6400,'T2'],[3,11,15,5400,'T3']].map(([tier_number,min_cases,max_cases,cents,square_variation_id])=>({tier_number,min_cases,max_cases,cents,square_variation_id,sku:'XM-SOLLO-002'}))}
 const call=(other={})=>db.query('select public.xm_commit_verified_product_mapping($1,$2,$3,$4,$5,$6,$7,$8::jsonb) result',[other.id??id,other.sku??'XM-SOLLO-002',other.parent??'PEACH',other.base??'BASE',other.actor??actor,other.time??time,'link',JSON.stringify(other.details??details)])
 await db.exec("SET ROLE authenticated; SET request.jwt.claims = '{\"role\":\"authenticated\",\"sub\":\"aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa\"}'")
 await assert.rejects(call(),/permission denied/)
 await assert.rejects(db.query("update public.products set square_product_id='PEACH' where id=$1",[id]),/trusted workflow/)
 await db.exec("RESET ROLE; SET ROLE service_role; SET request.jwt.claims = '{\"role\":\"service_role\"}'")
 await assert.rejects(call({actor:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'}),/Trusted administrator/)
 await assert.rejects(call({time:'2026-12-28T04:00:00Z'}),/changed/)
 await assert.rejects(call({details:{...details,tiers:details.tiers.map((r,i)=>({...r,cents:i===0?1:r.cents}))}}),/pricing tiers changed/)
 const r=(await call()).rows[0].result
 assert.equal(r.verified,true);assert.equal(r.active,false);assert.equal(r.square_variation_id,'BASE');assert(r.audit_id)
 await db.exec('RESET ROLE')
 assert.equal(Number((await db.query('select count(*) n from public.product_mapping_log')).rows[0].n),1)
 assert.equal((await db.query('select action from public.product_mapping_log')).rows[0].action,'linked_existing')
 assert.equal((await db.query('select active from public.products where id=$1',[id])).rows[0].active,false)
 }finally{await db.close()}
})
