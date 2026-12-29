import assert from 'node:assert/strict'
import {manualPriceOverrides} from '../src/manualOrderPrices.js'
import {build} from 'esbuild'
import {mkdtemp,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
const A='10000000-0000-4000-8000-000000000001', B='10000000-0000-4000-8000-000000000002'
assert.deepEqual(manualPriceOverrides([{product_id:A},{product_id:B}],{[B]:'25.70',[A]:'0.01'}),[{product_id:A,unit_price_cents:1},{product_id:B,unit_price_cents:2570}])
for(const value of ['0','-8','1e2','2.555','10000','NaN'])assert.throws(()=>manualPriceOverrides([{product_id:A}],{[A]:value}))
assert.deepEqual(manualPriceOverrides([{product_id:A}],{[A]:''}),[])
const temp=await mkdtemp('node_modules/.manual-prices-test-'),fixture=temp+'/bundle.mjs'
try{
 await build({entryPoints:['src/AccountTools.jsx'],outfile:fixture,format:'esm',bundle:true,platform:'node',external:['react'],loader:{'.css':'empty'},plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/\.\/main\.jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const supabase=globalThis.mockManualSupabase',loader:'js'}))}}]})
 const account={id:'retailer',business_name:'Retailer',approval_status:'approved',is_test:false,email:'test@example.invalid',updated_at:'v1'}
 const product={id:A,brand:'Kirra',product_name:'Mango',sku:'XM-SAMPLE-SKU'}
 const quote={items:[{product_id:A,product_name:'Mango',brand:'Kirra',sku:'XM-SAMPLE-SKU',quantity_cases:2,standard_price:44,effective_price:40,line_total:80}],subtotal:80,requires_quote:false}
 const custom={...quote,items:[{...quote.items[0],effective_price:25.5,line_total:51,custom_unit_price_cents:2550,base_effective_price:40}],subtotal:51,base_quote:quote,mapping_fingerprint:'fixture'}
 const calls=[],email=[]
 globalThis.mockManualSupabase={rpc:async(n,args)=>{calls.push({n,args});return {data:n==='xm_manual_order_access'?{enabled:true,ids:['retailer'],manual:[]}:n==='xm_admin_checkout'?quote:n==='xm_preview_manual_order_prices'?custom:{order_id:'fixture-id',draft_state:'needs_delivery_date'}}},functions:{invoke:async(n,args)=>{email.push({n,args});return {data:{result:'accepted'}}}}}
 const {AssistedOrder}=await import(pathToFileURL(fixture))
 let ui;await act(async()=>{ui=create(React.createElement(AssistedOrder,{customers:[account],products:[product],refresh:async()=>{},money:n=>'$'+Number(n).toFixed(2)}))})
 await act(async()=>ui.root.findByProps({role:'combobox'}).props.onFocus())
 await act(async()=>ui.root.findByProps({role:'combobox'}).props.onChange({target:{value:'Retailer'}}))
 await act(async()=>ui.root.findByProps({role:'option'}).props.onClick())
 await act(async()=>ui.root.findByProps({'aria-label':'Add case of Kirra · Mango'}).props.onClick())
 await act(async()=>ui.root.findByProps({'aria-label':'Add case of Kirra · Mango'}).props.onClick())
 assert.equal(ui.root.findAllByType('input').find(i=>i.props.type==='number').props.value,2)
 assert.equal(calls.at(-1).n,'xm_manual_order_access')
 const submit=()=>act(async()=>ui.root.findByType('form').props.onSubmit({preventDefault(){}}))
 await submit();assert.equal(calls.at(-1).n,'xm_admin_checkout')
 const reviewed=()=>JSON.stringify(ui.toJSON())
 assert.doesNotMatch(reviewed(),/XM-SAMPLE-SKU|Leave a field blank|Regular account price|Confirming schedules/)
 assert.equal(ui.root.findAllByProps({role:'combobox'}).length,0)
 assert.equal(ui.root.findAllByProps({className:'compact-review-line'}).length,1)
 const toggle=()=>ui.root.findAllByType('input').filter(i=>i.props.type==='checkbox').at(-1)
 await act(async()=>toggle().props.onChange({target:{checked:true}}))
 assert.match(reviewed(),/Reviewed subtotal/)
 assert.equal(ui.root.findAllByProps({className:'compact-review-line'}).length,1)
 const price=()=>ui.root.findByProps({'aria-label':'Custom case price for Mango'})
 await act(async()=>price().props.onChange({target:{value:'25.555'}}))
 await submit();assert.equal(calls.at(-1).n,'xm_admin_checkout');assert.equal(email.length,0)
 await act(async()=>price().props.onChange({target:{value:'25.50'}}))
 await submit();assert.equal(calls.at(-1).n,'xm_preview_manual_order_prices');assert.deepEqual(calls.at(-1).args.p_overrides,[{product_id:A,unit_price_cents:2550}]);assert.equal(email.length,0)
 await submit();assert.equal(calls.at(-1).n,'xm_create_manual_order_prices');assert.deepEqual(calls.at(-1).args.p_expected,custom);assert.equal(email[0].n,'xm-manual-order-received')
 await act(async()=>ui.unmount())
 console.log('Manual pricing: exact cents, invalid inputs, explicit preview, reviewed totals, custom confirmation and receipt passed.')
}finally{await rm(temp,{recursive:true,force:true});delete globalThis.mockManualSupabase}
