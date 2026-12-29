import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import vm from 'node:vm'
const code=stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/xm-approve-retailer/index.ts',import.meta.url),'utf8').replace(/^import .*\n/,''))
const id='00000000-0000-0000-0000-000000000001'
const c={id,user_id:'buyer',updated_at:'old',approval_status:'pending',is_test:false,business_name:"Jadoon's Park Circle Market",contact_name:'Owais',contact_email:'buyer@example.invalid',email:'login@example.invalid',delivery_address:'5137 N Rhett Ave',city:'North Charleston',state:'SC',zip_code:'29405',square_customer_id:'new'}
const primary={id:'new',company_name:c.business_name,email_address:c.contact_email,address:{address_line_1:'5137 North Rhett Avenue',postal_code:'29405-1234'}}
const legacy={id:'old',company_name:'Jadoons Park Circle Market - JD',address:{address_line_1:'5137 NORTH RHETT AVE',postal_code:'29405'}}
async function check({other=[],account=c,current=primary,paginate=false}={}){
 let handler,n=0
 const db={auth:{getUser:()=>({data:{user:{id:'admin'}}})},rpc:()=>({data:true}),from:()=>({select(){return this},eq(){return this},single(){return {data:account}}})}
 vm.runInNewContext(code,{Response,AbortSignal,createClient:()=>db,Deno:{serve:h=>handler=h,env:{get:k=>({SQUARE_PRODUCTION_ACCESS_TOKEN:'fake',SQUARE_PRODUCTION_ENVIRONMENT:'production',SQUARE_PRODUCTION_BASE_URL:'https://connect.squareup.com'})[k]}},fetch:async (url,opt)=>{
 assert.equal(opt.method,'GET');n++
 return Response.json(url.includes('/customers/new')?{customer:current}:{customers:other,...(paginate?{cursor:'repeat'}:{})})
 }})
 const response=await handler({method:'POST',headers:new Headers({authorization:'Bearer test'}),json:()=>({id,version:'old',mode:'check'})})
 return [await response.json(),n]
}
assert.deepEqual(await check({other:[legacy]}),[{result:'linked_duplicate'},2])
assert.deepEqual(await check({other:[{...legacy,address:{...legacy.address,address_line_1:'5137 N Rhett Ave Suite 20'}}]}),[{result:'verified'},2])
assert.deepEqual(await check({other:[{...legacy,company_name:'Jadoons Mount Pleasant Market'}]}),[{result:'verified'},2])
assert.deepEqual(await check({current:{...primary,address:{...primary.address,address_line_1:'5138 North Rhett Avenue'}}}),[{result:'linked_conflict'},1])
assert.deepEqual(await check({current:{...primary,email_address:'different@example.invalid'}}),[{result:'linked_contact_review'},2])
assert.deepEqual(await check({paginate:true}),[{result:'too_many'},3])
console.log('Read-only Square identity checks: Jadoon’s actual naming/address variants, branch/suite distinction, repeated pagination, wrong linkage')
