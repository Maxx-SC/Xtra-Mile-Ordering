import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import vm from 'node:vm'
const code=stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/xm-account-recovery/index.ts',import.meta.url),'utf8').replace(/^import .*\n/,''))
const id='00000000-0000-0000-0000-000000000001'
async function run({admin=true,confirmed=true,mode='invite',result='prepared',email='new@example.invalid',header=true}={}){
 let handler,calls=0,rpcs=0
 const actor={id}
 const db={auth:{getUser:()=>({data:{user:actor}}),admin:{inviteUserByEmail:(addr,opt)=>{calls++;assert.equal(addr,email);assert.equal(opt.data.xm_login_recovery_nonce,'private');assert.equal(opt.data.xm_setup_password,true);return {data:{user:{id:'new'}}}}}},rpc:(name,args)=>{
 if(name==='is_admin')return {data:admin}
 rpcs++;assert.equal(args.buyer_arg,id);assert.equal(args.actor_arg,id)
 return {data:mode==='complete'?{result}:{result,nonce:'private',email}}
 }}
 vm.runInNewContext(code,{Response,createClient:()=>db,Deno:{serve:h=>handler=h,env:{get:()=>''}}})
 const response=await handler({method:'POST',headers:new Headers(header?{authorization:'Bearer test'}:{}),json:()=>({id,version:'2026-12-29T00:00:00Z',mode,email,request:id,identityConfirmed:confirmed})})
 return [response.status,await response.json(),calls,rpcs]
}
assert.deepEqual(await run(),[200,{result:'invited'},1,1])
assert.deepEqual(await run({admin:false}),[403,{result:'forbidden'},0,0])
assert.deepEqual(await run({confirmed:false}),[400,{result:'invalid'},0,0])
assert.deepEqual(await run({header:false}),[401,{result:'login'},0,0])
assert.deepEqual(await run({result:'conflict'}),[200,{result:'conflict'},0,1])
assert.deepEqual(await run({mode:'complete',result:'awaiting'}),[200,{result:'awaiting'},0,1])
assert.deepEqual(await run({mode:'complete',result:'complete'}),[200,{result:'complete'},0,1])
console.log('Admin recovery edge tests passed without sending any email')
