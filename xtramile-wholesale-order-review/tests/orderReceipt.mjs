import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {transformSync} from 'esbuild'
import vm from 'node:vm'
import * as dates from '../supabase/functions/xm-order-received/window.js'
import * as pdfCode from '../supabase/functions/xm-order-received/pdf.js'
import * as pdfLib from 'pdf-lib'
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
 require:name=>name==='./window.js'?dates:name==='./pdf.js'?pdfCode:name==='npm:pdf-lib@1.17.1'?pdfLib:{createClient:()=>db},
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
assert.match(mail[0].html,/Order PDF attached/)
assert.match(mail[0].html,/Better Beverages\. Better Business\./)
assert.doesNotMatch(mail[0].html,/BEVERAGE COMPANY|Curated beverages\. Local partnership\./)
assert.equal(mail[0].attachments[0].filename,'Xtra-Mile-Order-11111111.pdf')
assert.equal(mail[0].attachments[0].content_type,'application/pdf')
assert.equal((await pdfLib.PDFDocument.load(Buffer.from(mail[0].attachments[0].content,'base64'))).getPageCount(),1)

state=undefined;quote=true
assert.equal((await invoke()).status,200)
assert.equal(mail[1].subject,'Xtra-Mile: Quote request #11111111 received')
assert.match(mail[1].text,/before pricing and delivery are confirmed/)
assert.doesNotMatch(mail[1].text,/expected delivery window|Thanks for placing order/)
console.log('Order and quote receipt branding, recipient checks, and duplicate protection passed.')

const manual=dates.orderEmail({id,business_name:'Harbor <Market>',subtotal:86,items:[{name:'HY.Q Berry Blend',cases:2,total:52},{name:'Lovely Bunch',cases:1,total:34}]},{manual:true})
assert.match(manual.subject,/confirmed/)
assert.match(manual.html,/Order Confirmation\/Delivery/)
assert.match(manual.html,/Harbor &lt;Market&gt;/)
assert.doesNotMatch(manual.html,/Harbor <Market>/)
assert.match(manual.text,/\$86\.00/)
assert.match(manual.text,/Delivery date pending/)
assert.match(manual.html,/HY.Q Berry Blend/)
const q=dates.orderEmail({id,requires_quote:true,items:[{name:'Quote case',cases:1,total:900}],subtotal:900},{manual:true})
assert.doesNotMatch(q.html,/\$900/)
const quoteDetails=dates.receiptDetails({id,requires_quote:true,subtotal:900,items:[{name:'Quote case',cases:1,total:900}]},{manual:true})
assert.equal(quoteDetails.subtotal,null)
assert.equal(quoteDetails.items[0].total,null)
const sample=await pdfCode.orderPdfAttachment({...quoteDetails,business:'Customer (North) <Cafe> — Café',items:Array.from({length:120},(_,i)=>({name:'Product '+i+' '+('extra long name '.repeat(10)),cases:2,total:null}))},pdfLib)
assert.ok((await pdfLib.PDFDocument.load(Buffer.from(sample.content,'base64'))).getPageCount()>1)
assert.equal(readFileSync('supabase/functions/xm-order-received/pdf.js','utf8'),readFileSync('supabase/functions/xm-manual-order-received/pdf.js','utf8'))
assert.equal(readFileSync('supabase/functions/xm-order-received/window.js','utf8'),readFileSync('supabase/functions/xm-manual-order-received/window.js','utf8'))
const {readOrderLink,prioritizeOrder}=await import('../src/orderLinks.js')
const deep=readOrderLink('?view=orders&order='+id+'&action=edit')
assert.deepEqual(deep,{id,action:'edit'})
assert.equal(readOrderLink('?view=orders&order=invalid&action=edit'),null)
assert.equal(readOrderLink('?view=orders&order='+id+'&action=delete').action,null)
assert.equal(prioritizeOrder([{id:'other'},{id}],id)[0].id,id)
console.log('Branded HTML, escaped content, manual/quote status and order links passed.')

// The manual route must preserve the account-approved recipient and the same
// downloadable PDF even when the order was placed before portal activation.
let manualHandler,manualState,manualMail=[],authorized=true
const manualOrder={id,email:'accounts@example.org',business_name:'Example Café',created_at:'2026-12-29T15:00:00Z',confirmed_delivery_date:'2026-12-30',subtotal:120,items:[{name:'HY.Q Lemon Lime',cases:2,total:56},{name:'Sollos Yerba Mate',cases:1,total:64}]}
const manualDb={
 auth:{getUser:async()=>({data:{user:{id:'admin',email_confirmed_at:true}}})},
 rpc:async(name,args)=>({data:authorized&&name==='xm_manual_order_receipt'&&args.p_order===id?manualOrder:null}),
 from(){return {insert(){if(manualState)return {error:{code:'23505'}};manualState='reserved';return {}},select(){return this},eq(){return this},single(){return {data:{state:manualState}}},update(o){manualState=o.state;return this}}}
}
vm.runInNewContext(transformSync(readFileSync('supabase/functions/xm-manual-order-received/index.ts','utf8'),{loader:'ts',format:'cjs'}).code,{
 Deno:{serve:f=>manualHandler=f,env:{get:()=> 'mock'}},Response,AbortSignal,
 require:name=>name==='./window.js'?dates:name==='./pdf.js'?pdfCode:name==='npm:pdf-lib@1.17.1'?pdfLib:{createClient:()=>manualDb},
 fetch:async(url,init)=>{manualMail.push(JSON.parse(init.body));return {ok:true}}
})
const manualInvoke=()=>manualHandler(new Request('https://example.org',{method:'POST',headers:{authorization:'Bearer mock'},body:JSON.stringify({id,to:'attacker@example.org'})}))
authorized=false
assert.equal((await manualInvoke()).status,403)
assert.equal(manualMail.length,0)
authorized=true
assert.equal((await manualInvoke()).status,200)
assert.equal((await manualInvoke()).status,200)
assert.equal(manualMail.length,1)
assert.deepEqual(manualMail[0].to,['accounts@example.org'])
assert.match(manualMail[0].text,/Confirmed delivery: Wednesday, December 30, 2026/)
assert.match(manualMail[0].text,/\$120\.00/)
assert.equal((await pdfLib.PDFDocument.load(Buffer.from(manualMail[0].attachments[0].content,'base64'))).getPageCount(),1)
console.log('Manual order attachment and authorized-recipient checks passed.')
