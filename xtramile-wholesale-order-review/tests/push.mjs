import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {stripTypeScriptTypes} from 'node:module'
const handlers={},messages=[],links=[]
vm.runInNewContext(readFileSync('public/approval-sw.js','utf8'),{self:{
 addEventListener:(name,fn)=>handlers[name]=fn,
 registration:{showNotification:async(...args)=>messages.push(args)},
 clients:{openWindow:async url=>links.push(url)}
}})
const id='00000000-0000-0000-0000-000000000001'
const sub={endpoint:'https://web.push.apple.com/example',keys:{auth:'a'.repeat(22),p256dh:'b'.repeat(87)}}
const worker=readFileSync('supabase/functions/xm-approval-push/index.ts','utf8').replace(/^import .*$/gm,'')
let handle,allowed=false,results=[]
const mock={
 auth:{getUser:async()=>({data:{user:{id,email:'Maxx@xtra-milebeverage.com'}}})},
 rpc:async (name,args)=>{
 if(name==='is_admin')return {data:allowed}
 if(name==='xm_alert_device')return {data:{active:true}}
 if(name==='xm_alert_take')return {data:args.ticket===id?{id,subscription:sub,keys:{}}:null}
 if(name==='xm_alert_result'){results.push(args.code);return {}}
 throw Error(name)
 }}
vm.runInNewContext(stripTypeScriptTypes(worker),{URL,Response,createClient:()=>mock,Deno:{env:{get:()=>''},serve:f=>handle=f},push:{sendNotification:async (s,payload)=>{
 handlers.push({data:{text:()=>payload},waitUntil:()=>{}})
 return {statusCode:201}
}}})
const request=async body=>(await handle(new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic'},body:JSON.stringify(body)}))).status
assert.equal(await request({action:'save',subscription:sub}),403)
allowed=true
assert.equal(await request({action:'save',subscription:{...sub,endpoint:'https://example.invalid/x'}}),400)
assert.equal(await request({action:'save',subscription:sub}),200)
assert.equal(await request({action:'deliver',nonce:'a'.repeat(36)}),403)
assert.equal(await request({action:'deliver',nonce:id}),200)
assert.deepEqual(results,[201])
assert.equal(messages.length,1)
assert.equal(messages[0][1].tag,'approval-'+id)
handlers.notificationclick({notification:{close(){}},waitUntil:()=>{}})
assert.deepEqual(links,['/?view=notifications'])
console.log('Mocked push authorization, endpoint validation, delivery, notification and click passed')
