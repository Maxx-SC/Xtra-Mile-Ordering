import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {transformSync} from 'esbuild'
import vm from 'node:vm'
import * as dates from '../supabase/functions/xm-order-received/window.js'
const code=readFileSync('supabase/functions/xm-order-received/index.ts','utf8')
let handler,state,mail=[],verified=true,owned=true,quote=false
const id='11111111-1111-4111-8111-111111111111'
const db={
 auth:{getUser:async()=>({data:{user:{id:'buyer',email:'buyer@example.org',email_confirmed_at:verified}}})},
 from(name){
  return {
   select(){return this},eq(){return this},or(){return this},is(){return this},gte(){return this},
   single(){return {data:({customers:{id:'c',email:'buyer@example.org'},checkout_requests:owned?{order_id:id}:null,orders:{id,created_at:'2026-12-15T23:00:00Z',requires_quote:quote},xm_order_receipts:{state}})[name]}},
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
assert.equal(mail[0].subject,'Xtra-Mile: Order #11111111 received')
assert.match(mail[0].text,/will confirm your delivery date separately/)
assert.equal(mail[0].reply_to,'hello@xtra-milebeverage.com')
assert.equal((mail[0].text.match(/https:\/\//g)||[]).length,3)
assert.match(mail[0].html,/Request an edit/)
assert.match(mail[0].html,/action=edit/)
assert.match(mail[0].html,/action=support/)
assert.match(mail[0].text,/unchanged until Xtra-Mile reviews and confirms/)
assert.match(mail[0].html,/mailto:hello@xtra-milebeverage.com/)
assert.equal(state,'accepted')

state=undefined;quote=true
assert.equal((await invoke()).status,200)
assert.equal(mail[1].subject,'Xtra-Mile: Quote request #11111111 received')
assert.match(mail[1].text,/before pricing and delivery are confirmed/)
assert.doesNotMatch(mail[1].text,/expected delivery window|Thanks for placing order/)
console.log('Order and quote receipt branding, recipient checks, and duplicate protection passed.')

const manual=dates.orderEmail({id,business_name:'Harbor <Market>',subtotal:86,items:[{name:'HY.Q Berry Blend',cases:2,total:52},{name:'Lovely Bunch',cases:1,total:34}]},{manual:true})
assert.match(manual.subject,/confirmed/)
assert.match(manual.html,/Harbor &lt;Market&gt;/)
assert.doesNotMatch(manual.html,/Harbor <Market>/)
assert.match(manual.text,/\$86\.00/)
assert.match(manual.text,/Delivery date pending/)
assert.match(manual.html,/HY.Q Berry Blend/)
const q=dates.orderEmail({id,requires_quote:true,items:[{name:'Quote case',cases:1,total:900}],subtotal:900},{manual:true})
assert.doesNotMatch(q.html,/\$900/)
const {readOrderLink,prioritizeOrder}=await import('../src/orderLinks.js')
const deep=readOrderLink('?view=orders&order='+id+'&action=edit')
assert.deepEqual(deep,{id,action:'edit'})
assert.equal(readOrderLink('?view=orders&order=invalid&action=edit'),null)
assert.equal(readOrderLink('?view=orders&order='+id+'&action=delete').action,null)
assert.equal(prioritizeOrder([{id:'other'},{id}],id)[0].id,id)
console.log('Branded HTML, escaped content, manual/quote status and order links passed.')
