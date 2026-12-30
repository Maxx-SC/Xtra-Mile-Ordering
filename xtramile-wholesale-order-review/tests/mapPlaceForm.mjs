import {build} from 'esbuild'
import {mkdtemp,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
import assert from 'node:assert/strict'
const temp=await mkdtemp('node_modules/.map-form-test-'),fixture=temp+'/bundle.mjs'
try{
 await build({entryPoints:['src/RouteEvent.jsx'],outfile:fixture,format:'esm',bundle:true,platform:'node',external:['react','react-dom','lucide-react'],loader:{'.css':'empty'},plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/\.\/main\.jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'mock'}}})}}`,loader:'js'}))}}]})
 const {default:RouteEvent}=await import(pathToFileURL(fixture))
 const place={id:'map:1',key:'',source:'map',name:'New Cafe',address:['123 King Street','Charleston','SC','29401'],displayAddress:'123 King Street, Charleston, SC, 29401',complete:true}
 const calls=[],changes=[]
 globalThis.fetch=async(url,options)=>{calls.push([url,JSON.parse(options.body)]);return {ok:true,json:async()=>({places:JSON.parse(options.body).query.includes('incomplete')?[{...place,id:'map:2',name:'Incomplete business',address:['','Charleston','SC','29401'],complete:false}]:[place]})}}
 const model={all:[[]],addresses:new Map(),customPlaces:[],busy:false,sync:async change=>{changes.push(change);return true}}
 const open=async()=>{let view;await act(async()=>{view=create(React.createElement(RouteEvent,{date:'2026-12-28',model,accounts:[],close(){},saved(){}}),{createNodeMock:()=>({showModal(){},close(){}})})});return view}
 const type=async(ui,value)=>act(async()=>ui.root.findByProps({role:'combobox'}).props.onChange({target:{value}}))
 globalThis.document={getElementById:()=>({scrollIntoView(){}})}
 const key=async(ui,key,extra={})=>{let prevented=false;await act(async()=>ui.root.findByProps({role:'combobox'}).props.onKeyDown({key,preventDefault(){prevented=true},stopPropagation(){},...extra}));return prevented}
 const wait=ms=>act(async()=>new Promise(r=>setTimeout(r,ms)))
 const getfield=(ui,placeholder)=>ui.root.findAllByType('input').find(n=>n.props.placeholder===placeholder)
 const submit=ui=>act(async()=>ui.root.findByType('form').props.onSubmit({preventDefault(){}}))
 const addEnabled=ui=>!ui.root.findAllByType('button').find(b=>b.props.type==='submit').props.disabled
 let ui=await open();await type(ui,'New Cafe');
 assert.equal(calls.length,0);await wait(1050);assert.deepEqual(calls,[['/api/places',{query:'New Cafe'}]])
 await act(async()=>ui.root.findAllByProps({role:'option'}).find(x=>x.findAllByType('strong').some(el=>el.props.children==='New Cafe')).props.onClick())
 assert.equal(ui.root.findByProps({role:'combobox'}).props.value,'New Cafe')
 assert.equal(getfield(ui,'Street or paste full address').props.value,'123 King Street');assert.equal(getfield(ui,'City').props.value,'Charleston');assert.equal(getfield(ui,'SC').props.value,'SC');assert.equal(getfield(ui,'29401').props.value,'29401');assert.ok(addEnabled(ui))
 await submit(ui);assert.equal(changes.length,1);assert.deepEqual(JSON.parse(changes[0].item).slice(2),['','New Cafe','Charleston',place.address]);
 // Changing the selected name invalidates its prior geocoded fields and starts a fresh lookup.
 await type(ui,'Other Place');assert.equal(getfield(ui,'Street or paste full address').props.value,'');assert.equal(addEnabled(ui),false)
 await act(async()=>ui.unmount())
 ui=await open();await type(ui,'incomplete cafe');await wait(1050)
 await act(async()=>ui.root.findAllByProps({role:'option'})[0].props.onClick());assert.equal(getfield(ui,'Street or paste full address').props.value,'');assert.equal(addEnabled(ui),false)
 await act(async()=>getfield(ui,'Street or paste full address').props.onChange({target:{value:'44 Meeting St'}}));assert.ok(addEnabled(ui));await submit(ui);assert.equal(changes.length,2)
 await act(async()=>ui.unmount())
 ui=await open();await type(ui,'55 Main St, Charleston, SC 29403');
 assert.ok(await key(ui,'Enter'));assert.equal(getfield(ui,'29401').props.value,'29403');assert.ok(addEnabled(ui));await submit(ui)
 assert.deepEqual(JSON.parse(changes.at(-1).item).at(-1),['55 Main St','Charleston','SC','29403'])
 await act(async()=>ui.unmount())
 // Enter accepts a custom name immediately, even with unrelated search results.
 ui=await open();await type(ui,'Custom Event');await wait(1050)
 assert.ok(ui.root.findAllByProps({role:'option'}).length>1)
 const before=changes.length
 assert.equal(await key(ui,'Enter',{nativeEvent:{isComposing:true}}),false);assert.equal(addEnabled(ui),false)
 assert.ok(await key(ui,'Enter'));assert.equal(ui.root.findByProps({role:'combobox'}).props.value,'Custom Event')
 assert.equal(getfield(ui,'Street or paste full address').props.value,'');assert.ok(addEnabled(ui))
 assert.ok(await key(ui,'Enter'));assert.equal(changes.length,before)
 await submit(ui);assert.equal(changes.length,before+1);assert.deepEqual(JSON.parse(changes.at(-1).item).slice(2),['','Custom Event',''])
 await act(async()=>ui.unmount())
 // Arrow-selected result still wins, and Enter never auto-submits.
 ui=await open();await type(ui,'New Cafe');await wait(1050)
 assert.ok(await key(ui,'ArrowDown'));assert.ok(await key(ui,'Enter'))
 assert.equal(getfield(ui,'Street or paste full address').props.value,'123 King Street');assert.equal(changes.length,before+1)
 await act(async()=>ui.unmount())
 // A quick Enter cancels the pending lookup and accepts the literal name.
 ui=await open();await type(ui,'Quick custom name')
 const callsBefore=calls.length
 assert.ok(await key(ui,'Enter'));assert.ok(addEnabled(ui));await wait(1050);assert.equal(calls.length,callsBefore)
 await act(async()=>ui.unmount())
 console.log('New prospect autocomplete, full address selection, authorized form submission, changing selected name, incomplete result and manual pasted address passed.')
}finally{await rm(temp,{recursive:true,force:true})}
