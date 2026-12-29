import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
import {productDisplay} from '../src/orderText.js'
import {summarize} from '../src/insights.js'
const temp=await mkdtemp('node_modules/.case-stepper-')
try{
 await build({entryPoints:['src/CaseStepper.jsx'],outfile:temp+'/step.mjs',format:'esm',bundle:true,platform:'node',external:['react'],loader:{'.css':'empty'}})
 const {default:Stepper,caseQuantity}=await import(pathToFileURL(temp+'/step.mjs'))
 assert.equal(caseQuantity(-1),0)
 assert.equal(caseQuantity(1000),999)
 assert.equal(caseQuantity(0,1),1)
 assert.equal(caseQuantity('3.2'),3)
 let ui
 const changes=[]
 function Fixture(){const [n,set]=React.useState(0);return React.createElement(Stepper,{label:'Example apple juice',value:n,onChange:v=>{changes.push(v);set(v)}})}
 await act(async()=>{ui=create(React.createElement(Fixture))})
 const plus=()=>ui.root.findByProps({'aria-label':'Add case of Example apple juice'})
 const minus=()=>ui.root.findByProps({'aria-label':'Remove case of Example apple juice'})
 const input=()=>ui.root.findByType('input')
 assert.equal(minus().props.disabled,true);assert.equal(plus().props.type,'button')
 let prevented=false;input().props.onKeyDown({key:'Enter',preventDefault(){prevented=true}});assert.ok(prevented)
 await act(async()=>plus().props.onClick());await act(async()=>plus().props.onClick())
 assert.equal(input().props.value,2)
 await act(async()=>minus().props.onClick());assert.equal(input().props.value,1)
 await act(async()=>input().props.onChange({target:{value:'999'}}));assert.equal(plus().props.disabled,true)
 await act(async()=>input().props.onChange({target:{value:'0'}}));assert.equal(minus().props.disabled,true)
 assert.deepEqual(changes,[1,2,1,999,0])
 const p={brand:'Example',flavor:'Apple',sku:'XYZ-001',units_per_case:12}
 const q={...p,sku:'XYZ-002',units_per_case:24}
 assert.equal(productDisplay(p,[p]),'Example · Apple')
 assert.equal(productDisplay(p,[p,q]),'Example · Apple · 12 per case')
 assert.match(productDisplay(p,[p,{...p,sku:'XYZ-003'}]),/XYZ-001/)
 const lines=[{product_id:'a',products:p,quantity_cases:2,line_total:60},{product_id:'b',products:q,quantity_cases:1,line_total:55}]
 const report=summarize([{id:'1',priced:true,subtotal:115,order_items:lines}],'SKU')
 assert.equal(report.cases,3);assert.equal(report.cents,11500)
 assert.equal(report.ranking.length,2);assert.equal(report.ranking[0].name,'Example · Apple · 12 per case')
 assert.doesNotMatch(report.ranking.map(r=>r.name).join(),/XYZ-/)
 const load=await readFile('src/LoadList.jsx','utf8')
 assert.match(load,/key\(flavor\),size,clean\(p.sku\)\|\|l.product_id/)
 assert.match(load,/duplicateItem\(b,l\)&&l.sku/)
 const app=await readFile('src/App.jsx','utf8')
 assert.doesNotMatch(app,/units\/case · \{p.sku\}|p.brand\} · \{p.sku\}|flavors or SKUs/)
 console.log('Case steppers and human-friendly product labels: bounds, no submit, duplicate protection, totals and loading identity passed.')
}finally{await rm(temp,{recursive:true,force:true})}
