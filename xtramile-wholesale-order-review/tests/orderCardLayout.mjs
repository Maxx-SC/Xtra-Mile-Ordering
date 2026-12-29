import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {casesFor,caseText,environmentLabel,locationLabel,syncAttention,itemName,displayDate} from '../src/orderPresentation.js'
const fixture={id:'order-12345678',account:'Example Market',city:'Charleston',channel:'Portal',date:'2026-12-25',confirmed_delivery_date:'2026-12-30',is_test:false,live:true,square_environment:'production',invoice_sync_status:'created',subtotal:120,order_items:[{product_id:'apple',quantity_cases:4,line_total:120,products:{brand:'Lovely Bunch',flavor:'Still Apple Juice',sku:'LB-001'}}],xm_order_stops:{stops:[{id:'branch',name:'Example Market - Market St',address:'100 Example St',city:'Charleston',state:'SC',zip:'29401',qty:{apple:4}}]}}
assert.equal(casesFor(fixture),4)
assert.equal(caseText(1),'1 case')
assert.equal(casesFor({...fixture,order_items:[{quantity_cases:0}]}),null)
assert.equal(locationLabel(fixture.xm_order_stops.stops[0],fixture.account),'Market St')
assert.equal(locationLabel({name:'Example Market'},fixture.account),'')
assert.equal(locationLabel({name:'Example Marketplace'},fixture.account),'Example Marketplace')
assert.equal(environmentLabel(fixture),'')
assert.equal(environmentLabel({...fixture,is_test:true}),'Test')
assert.equal(syncAttention(fixture),false)
assert.equal(syncAttention({...fixture,invoice_sync_status:'manual_review'}),true)
assert.equal(syncAttention({...fixture,invoice_sync_status:'failed'}),true)
assert.equal(itemName(fixture.order_items[0]),'Lovely Bunch Still Apple Juice')
assert.equal(displayDate('2026-12-30'),'Dec 30, 2026')
const temp=await mkdtemp('node_modules/.order-card-test-')
try{
 await writeFile(temp+'/entry.jsx',`export {default as DeliveryBoard} from '../../src/DeliveryBoard.jsx';export {default as OrderContents} from '../../src/OrderContents.jsx';`)
 await build({entryPoints:[temp+'/entry.jsx'],outfile:temp+'/bundle.mjs',format:'esm',bundle:true,platform:'node',external:['react','react-dom','lucide-react'],loader:{'.css':'empty'},plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/\.\/main\.jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const supabase={}',loader:'js'}))}}]})
 const {DeliveryBoard,OrderContents}=await import(pathToFileURL(temp+'/bundle.mjs'))
 const money=n=>'$'+n.toFixed(2)
 const content=o=>React.createElement(OrderContents,{o,money,tracking:true,phone:true,stage:'Scheduled'})
 const html=renderToStaticMarkup(React.createElement(DeliveryBoard,{rows:[fixture],today:'2026-12-29',categories:{values:{}},automatic:()=> 'Upcoming',addresses:new Map(),money,children:content}))
 assert.equal((html.match(/100 Example St/g)||[]).length,1)
 assert.equal((html.match(/<strong>Example Market<\/strong>/g)||[]).length,1)
 assert.equal((html.match(/#order-12/g)||[]).length,1)
 assert.match(html,/Market St · 100 Example St, Charleston, SC, 29401/)
 assert.match(html,/4 × Lovely Bunch Still Apple Juice/)
 assert.doesNotMatch(html,/LB-001/)
 assert.match(html,/Auto · Needs Delivery/)
 assert.doesNotMatch(html,/Production|Scheduled · 2026/)
 const split={...fixture,xm_order_stops:{stops:[fixture.xm_order_stops.stops[0],{id:'other',name:'West',address:'200 Example St',qty:{apple:1}}]}}
 const splitHTML=renderToStaticMarkup(React.createElement(DeliveryBoard,{rows:[split],today:'2026-12-29',categories:{values:{}},automatic:()=> 'Upcoming',addresses:new Map(),money,children:content}))
 assert.match(splitHTML,/2 delivery locations/);assert.match(splitHTML,/200 Example St/);assert.match(splitHTML,/1 × Lovely Bunch/)
 const admin=await readFile('src/Admin.jsx','utf8')
 assert.match(admin,/syncAttention\(o\)/)
 assert.match(admin,/invoice_mapping_issue&&<p role="alert"/)
 assert.match(admin,/label=\{o.square_invoice_number\?'Square #'/)
 assert.match(admin,/ManualInvoice/)
 assert.match(admin,/Approve Delivery Date/)
 assert.match(admin,/Edit Order/)
 console.log('Compact order cards: single identity/address, invoice link, line items, split orders, warnings and actions preserved.')
}finally{await rm(temp,{recursive:true,force:true})}
