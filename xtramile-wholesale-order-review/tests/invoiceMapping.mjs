import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const code=readFileSync('supabase/functions/xm-order-invoice-status/index.ts','utf8').replace(/import \{createClient\}[^\n]+\n/,'const createClient=()=>{}\n').replace(/Deno\.serve\([^\n]+\n?/,'')
const {serve}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(code)).toString('base64'))
const id='a0000000-0000-0000-0000-000000000001'
const row={id,customer_id:'portal',square_order_id:'order',square_invoice_id:'inv:a'}
const customer={id:'portal',square_customer_id:'square',business_name:"Jadoon's Park Circle Market"}
const base={id:'inv:a',order_id:'order',location_id:'location',status:'DRAFT',primary_recipient:{customer_id:'square',company_name:"Jadoon’s Park Circle Market"}}
const env=k=>({SQUARE_PRODUCTION_ACCESS_TOKEN:'token',SQUARE_PRODUCTION_LOCATION_ID:'location',SQUARE_PRODUCTION_ENVIRONMENT:'production',SQUARE_PRODUCTION_BASE_URL:'https://connect.squareup.com'})[k]||''
async function run(invoice,customers=[customer],aliases=[]){
 const client=()=>({auth:{getUser:async()=>({data:{user:{id:'admin'}}})},rpc:async()=>({data:true}),from(table){const q={select:()=>q,in:()=>q,eq:()=>q,then:r=>r({data:table==='orders'?[row]:table==='customers'?customers:aliases})};return q}})
 const req=new Request('https://edge.example/',{method:'POST',headers:{Authorization:'Bearer a'},body:JSON.stringify({ids:[id]})})
 const res=await serve(req,env,client,async()=>Response.json({invoice}))
 return res.json()
}
assert.equal((await run(base)).byOrder[id].mapping,'verified')
assert.equal((await run({...base,primary_recipient:{customer_id:'square',company_name:'Other'}})).byOrder[id].mapping,'business-name-review')
const mismatch=await run({...base,primary_recipient:{customer_id:'other'}})
assert.equal(mismatch.mappingIssues[id],'recipient-mismatch')
assert.equal(mismatch.byOrder[id],undefined)
assert.equal((await run(base,[])).mappingIssues[id],'missing-link')
assert.equal((await run({...base,order_id:'wrong'})).byOrder[id],undefined)
assert.equal((await run({...base,primary_recipient:{customer_id:'legacy',company_name:customer.business_name}},[customer],[{alias_id:'legacy',canonical_id:'square',customer_id:'portal'}])).byOrder[id].mapping,'verified')
assert.equal((await run({...base,primary_recipient:{customer_id:'legacy'}},[customer],[{alias_id:'legacy',canonical_id:'square',customer_id:'wrong-portal'}])).mappingIssues[id],'recipient-mismatch')
assert.equal((await run({...base,primary_recipient:{customer_id:'legacy'}},[customer],[{alias_id:'legacy',canonical_id:'wrong-canonical',customer_id:'portal'}])).mappingIssues[id],'recipient-mismatch')
console.log('Invoice mapping tests passed')
