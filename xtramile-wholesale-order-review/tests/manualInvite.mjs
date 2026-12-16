import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import vm from 'node:vm'
const code=stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/xm-approve-retailer/index.ts',import.meta.url),'utf8').replace(/^import .*\n/,''))
async function run({mode='approve',finish='created',change={},ticket,fail=false,flag=true,initial={}}={}){
 const id='00000000-0000-0000-0000-000000000001',email='buyer@example.invalid'
 const c={id,email,user_id:null,updated_at:'old',business_name:'Demo',contact_name:'Buyer',delivery_address:'1 Road',city:'City',state:'SC',zip_code:'29401',is_test:false,approval_status:'pending',square_customer_idempotency_key:'key',...initial}
 let handler,approved=false,calls=0
 const db={auth:{getUser:()=>({data:{user:{id:'actor'}}}),admin:{inviteUserByEmail:(addr,opt)=>{
  calls++;assert.equal(addr,email);assert.equal(opt.data.xm_setup_password,true);assert.equal(opt.data.xm_activation_nonce,'nonce');assert.equal(opt.redirectTo,'https://xtra-mile-ordering.vercel.app/')
  if(fail)throw Error()
  return {data:{user:{id:'login'}}}
 }}},rpc:(name,args)=>{
 if(name==='xm_admin_buyer_finish'){approved=true;return {data:finish}}
 if(name==='xm_prepare_activation'){assert.equal(args.expected,'fresh');return {data:ticket||{email,nonce:'nonce'}}}
 return {data:true}
 },from:()=>({select(fields){this.fields=fields;return this},eq(){return this},in(){return this},neq(){return this},data:[],limit(){return {data:[]}},single(){return {data:this.fields==='user_id'?{user_id:'login'}:approved?{...c,approval_status:'approved',updated_at:'fresh',square_customer_id:'square',...change}:c}}})}
 const square={id:'square',email_address:email,reference_id:id,company_name:'Demo',version:1,address:{address_line_1:'1 Road'}}
 vm.runInNewContext(code,{Response,AbortSignal,createClient:()=>db,Deno:{serve:h=>handler=h,env:{get:k=>({SQUARE_PRODUCTION_ACCESS_TOKEN:'fake',SQUARE_PRODUCTION_ENVIRONMENT:'production',SQUARE_PRODUCTION_BASE_URL:'https://connect.squareup.com'})[k]}},fetch:async()=>Response.json({customers:mode==='link'?[square]:[],customer:square})})
 const response=await handler({method:'POST',headers:new Headers({authorization:'Bearer test'}),json:()=>({id,version:'old',mode,selected:'square',revision:1,inviteOnApproval:flag})})
 return [await response.json(),calls]
}
assert.deepEqual(await run(),[{result:'created',activation:'invited'},1])
assert.deepEqual(await run({mode:'link',finish:'linked'}),[{result:'linked',activation:'invited'},1])
assert.deepEqual(await run({fail:true}),[{result:'created',activation:'unconfirmed'},1])
for(const args of [{mode:'check'},{finish:'existing'},{flag:false},{ticket:{result:'conflict'}},{change:{email:'changed@example.invalid'}},{change:{user_id:'login'}},{initial:{is_test:true}},{initial:{approval_status:'approved'}}])assert.equal((await run(args))[1],0)
console.log('Manual invitation tests passed')
