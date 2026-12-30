import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
const dir=await mkdtemp('node_modules/.address-review-')
try{
 const file=dir+'/bundle.mjs'
 await build({entryPoints:['src/ConfirmDeliveryAddress.jsx'],outfile:file,bundle:true,platform:'node',format:'esm',external:['react'],loader:{'.css':'empty'},plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/[.]\/main[.]jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const supabase=null',loader:'js'}))}}]})
 const {default:Dialog,addressReviewKey,requiresAddressConfirmation}=await import(pathToFileURL(file))
 const primary={id:'primary',name:'Downtown',address:'100 Sample Street',city:'Charleston',state:'SC',zip:'29403',qty:{a:2}}
 const secondary={id:'annex',name:'Annex',address:'200 Example Avenue',city:'Mount Pleasant',state:'SC',zip:'29464',qty:{a:1}}
 assert.equal(requiresAddressConfirmation({loaded:false,all:[primary,secondary]}),false)
 assert.equal(requiresAddressConfirmation({loaded:true,all:[primary]}),false)
 assert.equal(requiresAddressConfirmation({loaded:true,all:[primary,secondary]}),true)
 const key=addressReviewKey('buyer','account',[primary,secondary],false)
 for(const next of [
  addressReviewKey('new','account',[primary,secondary],false),
  addressReviewKey('buyer','other',[primary,secondary],false),
  addressReviewKey('buyer','account',[primary],false),
  addressReviewKey('buyer','account',[primary,{...secondary,address:'changed'}],false),
  addressReviewKey('buyer','account',[primary,{...secondary,qty:{a:2}}],false),
  addressReviewKey('buyer','account',[primary,secondary],true)
 ])assert.notEqual(next,key)
 let open=0,close=0,cancel=0,confirm=0,ui
 const node={open:false,showModal(){open++;this.open=true},close(){close++;this.open=false}}
 const props={stops:[primary,secondary],items:[{id:'a',product_name:'Lemon Lime',brand:'HY.Q'}],onCancel:()=>cancel++,onConfirm:()=>confirm++}
 const rendered=()=>{const flatten=n=>typeof n==='string'?n:Array.isArray(n)?n.map(flatten).join(''):n?.children?flatten(n.children):'';return flatten(ui.toJSON())}
 const button=label=>ui.root.findAllByType('button').find(b=>b.props.children===label)
 await act(async()=>{ui=create(React.createElement(Dialog,props),{createNodeMock:e=>e.type==='dialog'?node:null})})
 assert.equal(open,1)
 assert.match(rendered(),/Please confirm these delivery addresses are correct/)
 assert.match(rendered(),/100 Sample Street/)
 assert.match(rendered(),/200 Example Avenue/)
 assert.match(rendered(),/Downtown · 2 cases/)
 assert.match(rendered(),/Annex · 1 case/)
 assert.equal(confirm,0)
 await act(async()=>button('Edit Addresses').props.onClick())
 assert.equal(cancel,1);assert.equal(confirm,0)
 await act(async()=>ui.root.findByType('dialog').props.onCancel({preventDefault(){}}))
 assert.equal(cancel,2);assert.equal(confirm,0)
 await act(async()=>button('Confirm & Submit Order').props.onClick())
 assert.equal(confirm,1)
 await act(async()=>ui.unmount());assert.equal(close,1)
 await act(async()=>{ui=create(React.createElement(Dialog,{...props,stops:[secondary],quote:true}),{createNodeMock:()=>node})})
 assert.match(rendered(),/Please confirm the delivery address is correct/)
 assert.ok(button('Confirm & Request Quote'))
 assert.doesNotMatch(rendered(),/100 Sample Street/)
 await act(async()=>ui.unmount())
 const app=await readFile('src/App.jsx','utf8')
 assert.match(app,/if\(reviewNeeded\|\|!plan\.loaded\|\|plan\.invalid\|\|plan\.busy\)return/)
 assert.match(app,/if\(requiresAddressConfirmation\(plan\)&&confirmedKey!==reviewKey\)\{setAddressReview\(reviewKey\);return\}/)
 assert.ok(app.indexOf('setAddressReview(reviewKey);return')<app.indexOf('checkoutLock.current=true;setBusy(true)'))
 console.log('Delivery confirmation: account-wide multi-location gate, immutable destination review, quote/normal actions and cancellation passed.')
}finally{await rm(dir,{recursive:true,force:true})}
