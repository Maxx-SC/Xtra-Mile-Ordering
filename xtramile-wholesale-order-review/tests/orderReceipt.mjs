import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {transformSync} from 'esbuild'
import vm from 'node:vm'
import * as dates from '../supabase/functions/xm-order-received/window.js'
const code=readFileSync('supabase/functions/xm-order-received/index.ts','utf8')
let handler,state,mail=[],verified=true,owned=true
const id='11111111-1111-4111-8111-111111111111'
const db={
 auth:{getUser:async()=>({data:{user:{id:'buyer',email:'buyer@example.org',email_confirmed_at:verified}}})},
 from(name){
  return {
   select(){return this},eq(){return this},or(){return this},is(){return this},gte(){return this},
   single(){return {data:({customers:{id:'c',email:'buyer@example.org'},checkout_requests:owned?{order_id:id}:null,orders:{id,created_at:'2026-12-15T23:00:00Z'},xm_order_receipts:{state}})[name]}},
   insert(){if(state)return {error:{code:'23505'}};state='reserved';return {}},
   update(o){state=o.state;return this}
  }
 }
}
vm.runInNewContext(transformSync(code,{loader:'ts',format:'cjs'}).code,{
 Deno:{serve:f=>handler=f,env:{get:()=> 'mock'}},Response,AbortSignal,
 require:name=>name==='./window.js'?dates:{createClient:()=>db},
 fetch:async(url,init)=>{mail.push(JSON.parse(init.body));return {ok:true}}
})
const invoke=()=>handler(new Request('https://example.org',{method:'POST',headers:{authorization:'Bearer mock'},body:JSON.stringify({id,to:'untrusted@example.org'})}))
verified=false
assert.equal((await invoke()).status,401)
verified=true;owned=false
assert.equal((await invoke()).status,403)
owned=true
await invoke();await invoke()
assert.equal(mail.length,1)
assert.deepEqual(mail[0].to,['buyer@example.org'])
assert.match(mail[0].text,/Wednesday, Dec 23 or Thursday, Dec 24/)
assert.match(mail[0].subject,/awaiting confirmation/)
assert.equal(state,'accepted')
