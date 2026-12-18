import assert from 'node:assert/strict'
import {test} from 'node:test'
import {eligibility,archiveAccount,squareAction,runQueue} from '../src/accountBatch.js'

const c={id:'a',user_id:null,updated_at:'version',approval_status:'pending',is_test:false,email:'buyer@example.invalid'}
test('bulk approval respects login verification, status, ownership and outstanding matches',()=>{
 const check=(patch,info,dir)=>eligibility({...c,...patch},'Approve','me',info,dir)
 assert.equal(check({}),'')
 assert.equal(check({user_id:'buyer'},{a:{verified:true}}),'')
 for(const patch of [{user_id:'me'},{user_id:'buyer'},{is_test:true},{approval_status:'approved'},{approval_status:'rejected'},{archive:{}},{updated_at:null},{email:''}])assert.ok(check(patch))
 assert.ok(check({},null,{a:{version:'version',candidates:[{}]}}))
 assert.ok(eligibility({...c,user_id:'me'},'Archive','me'))
 assert.ok(eligibility(c,'Restore','me'))
 assert.equal(eligibility({...c,archive:{}},'Restore','me'),'')
})
test('mutations pass reviewed versions and never choose a Square match automatically',async()=>{
 const calls=[]
 const client={rpc:(name,args)=>{calls.push([name,args]);return {}},functions:{invoke:(name,{body})=>{calls.push([name,body]);return {data:{result:'review'}}}}}
 await archiveAccount(client,c)
 await archiveAccount(client,{...c,archive:{}})
 await squareAction(client,c,false,null,true)
 assert.deepEqual(calls[0],['xm_portal_archive',{target:'a',operation:'archive',expected:'version'}])
 assert.equal(calls[1][1].operation,'restore')
 assert.deepEqual(calls[2],['xm-approve-retailer',{id:'a',version:'version',mode:'approve',selected:undefined,revision:undefined,inviteOnApproval:true}])
})
test('stop, rate limit and uncertain writes end the queue without blind retries',async()=>{
 for(const mode of ['stop','limited','error']){
   const seen=[]
   const results=await runQueue([1,2,3],async x=>{
     seen.push(x)
     if(x===2&&mode==='error')throw Error()
     return {ok:x===1,stop:x===2&&mode==='limited'}
   },()=>mode!=='stop'||seen.length<2,()=>{})
   assert.deepEqual(seen,[1,2])
   assert.deepEqual(results.map(r=>r.ok),[true,false])
 }
})
