import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import vm from 'node:vm'
const code=stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/xm-approve-retailer/index.ts',import.meta.url),'utf8').replace(/^import .*\n/,''))
async function run({mode='approve',finish='created',change={},ticket,fail=false,flag=true,initial={},squareAddress,expectedAddress}={}){
 const id='00000000-0000-0000-0000-000000000001',email='buyer@example.invalid'
 const c={id,email,user_id:null,updated_at:'old',business_name:'Demo',contact_name:'Buyer',delivery_address:'1 Road',city:'City',state:'SC',zip_code:'29401',is_test:false,approval_status:'pending',square_customer_idempotency_key:'key',...initial}
 let handler,approved=false,calls=0
 const db={auth:{getUser:()=>({data:{user:{id:'actor'}}}),admin:{inviteUserByEmail:(addr,opt)=>{
  calls++;assert.equal(addr,email);assert.equal(opt.data.xm_setup_password,true);assert.equal(opt.data.xm_activation_nonce,'nonce');assert.equal(opt.redirectTo,'https://xtra-mile-ordering.vercel.app/')
  if(fail)throw Error()
  return {data:{user:{id:'login'}}}
 }}},rpc:(name,args)=>{
 if(name==='xm_manual_order_access')return {data:{manual:flag?[id]:[]}}
 if(name==='xm_admin_buyer_finish'){approved=true;return {data:finish}}
 if(name==='xm_prepare_activation'){assert.equal(args.expected,mode==='invite'?'old':'fresh');return {data:ticket||{email,nonce:'nonce'}}}
 return {data:true}
 },from:()=>({select(fields){this.fields=fields;return this},eq(){return this},in(){return this},neq(){return this},data:[],limit(){return {data:[]}},single(){return {data:this.fields==='user_id'?{user_id:'login'}:approved?{...c,approval_status:'approved',updated_at:'fresh',square_customer_id:'square',...change}:c}}})}
 const square={id:'square',email_address:email,reference_id:id,given_name:'Buyer',family_name:'Person',company_name:'Demo',version:1,address:squareAddress||{address_line_1:'1 Road',locality:'City',administrative_district_level_1:'SC',postal_code:'29401'}}
 vm.runInNewContext(code,{Response,AbortSignal,createClient:()=>db,Deno:{serve:h=>handler=h,env:{get:k=>({SQUARE_PRODUCTION_ACCESS_TOKEN:'fake',SQUARE_PRODUCTION_ENVIRONMENT:'production',SQUARE_PRODUCTION_BASE_URL:'https://connect.squareup.com'})[k]}},fetch:async(url,opt)=>{
  if(opt.method==='PUT'||url.endsWith('/customers')){
   const payload=JSON.parse(opt.body)
   assert.equal(payload.given_name,'Demo')
   assert.equal(payload.family_name,opt.method==='PUT'?null:undefined)
   if(mode==='invoice-name')assert.deepEqual(payload,{version:1,given_name:'Demo',family_name:null})
   if(expectedAddress&&payload.address)assert.deepEqual(payload.address,expectedAddress)
   if(payload.address)square.address=payload.address
   square.given_name=payload.given_name;square.family_name=payload.family_name
  }
  return Response.json({customers:mode==='link'?[square]:[],customer:square})
 }})
 const response=await handler({method:'POST',headers:new Headers({authorization:'Bearer test'}),json:()=>({id,version:'old',mode,selected:'square',revision:1,inviteOnApproval:flag})})
 return [await response.json(),calls]
}
assert.deepEqual(await run(),[{result:'created',activation:'invited'},1])
assert.deepEqual(await run({mode:'link',finish:'linked'}),[{result:'linked',activation:'invited'},1])
const unitAddress={address_line_1:'1 Road',address_line_2:'Suite 2',locality:'City',administrative_district_level_1:'SC',postal_code:'29401',country:'US'}
assert.deepEqual(await run({mode:'link',finish:'linked',initial:{delivery_address:'1 Road Ste 2'},squareAddress:unitAddress,expectedAddress:unitAddress}),[{result:'linked',activation:'invited'},1])
assert.deepEqual(await run({mode:'link',finish:'linked',initial:{delivery_address:'1 Road Ste 3'},squareAddress:unitAddress}),[{result:'review'},0])
assert.deepEqual(await run({fail:true}),[{result:'created',activation:'unconfirmed'},1])
for(const args of [{mode:'check'},{finish:'existing'},{flag:false},{ticket:{result:'conflict'}},{change:{email:'changed@example.invalid'}},{change:{user_id:'login'}},{initial:{is_test:true}},{initial:{approval_status:'approved'}}])assert.equal((await run(args))[1],0)
console.log('Manual invitation tests passed')

for(const user_id of [null,'invited']){
 const args={mode:'invoice-name',initial:{approval_status:'approved',square_customer_id:'square',user_id}}
 assert.deepEqual(await run(args),[{result:'verified'},0])
 assert.deepEqual(await run({...args,flag:false}),[{result:'ineligible'},0])
 assert.deepEqual(await run({...args,initial:{...args.initial,business_name:'Different'}}),[{result:'review'},0])
}

const eligible={approval_status:'approved',square_customer_id:'square'}
assert.deepEqual(await run({mode:'invite',initial:eligible}),[{result:'invited'},1])
assert.deepEqual(await run({mode:'invite',initial:{...eligible,user_id:'existing'}}),[{result:'ineligible'},0])
assert.deepEqual(await run({mode:'invite',initial:{...eligible,square_customer_id:null}}),[{result:'ineligible'},0])
assert.deepEqual(await run({mode:'invite',initial:{...eligible,updated_at:'changed'}}),[{result:'refresh'},0])
assert.deepEqual(await run({mode:'invite',initial:eligible,ticket:{result:'conflict'}}),[{result:'conflict'},0])
console.log('Direct activation invitation tests passed')
