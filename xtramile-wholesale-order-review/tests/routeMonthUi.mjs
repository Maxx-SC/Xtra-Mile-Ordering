import {build} from 'esbuild'
import {mkdtemp,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
import assert from 'node:assert/strict'
import {day} from '../src/insights.js'
import {shiftMonth} from '../src/routeMonth.js'
const temp=await mkdtemp('node_modules/.route-month-test-')
const fixture=temp+'/bundle.mjs'
try{
await build({entryPoints:['src/SalesWeek.jsx'],outfile:fixture,format:'esm',bundle:true,platform:'node',external:['react','react-dom','lucide-react'],loader:{'.css':'empty'},plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/\.\/main\.jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'mock'}}})}}`,loader:'js'}))}}]})
const {default:SalesWeek}=await import(pathToFileURL(fixture))
const today=day(Date.now()),month=shiftMonth(today),date=month.slice(0,8)+'02',dest=month.slice(0,8)+'03',other=month.slice(0,8)+'04'
let hit=dest
const query={matches:false,addEventListener(){},removeEventListener(){}}
globalThis.window={matchMedia:()=>query,addEventListener(){},removeEventListener(){},confirm:()=>true}
globalThis.document={elementFromPoint:()=>({closest:()=>({dataset:{routeDay:hit}})})}
globalThis.fetch=async()=>({ok:true,json:async()=>({events:[{id:'g',name:'Google read-only',date,time:'10:30',address:['1 A','Charleston','SC','12345']}]})})
let changes=[]
const initial=Array.from({length:7},(_,i)=>({item:'r'+i,name:'Stop '+i,saved:{due:date,changed:'v'+i,stage:'planned',note:'Visit Account',category:'Other'}}))
function Fixture(){const [rows,set]=React.useState(initial);return React.createElement(SalesWeek,{model:{all:[rows],addresses:new Map(),routeEvents:[],busy:false,message:'',sync:async change=>{if(change){changes.push(change);set(rs=>rs.map(r=>r.item===change.item?{...r,saved:{...r.saved,due:change.due,changed:r.saved.changed+'-saved'}}:r))}return true}},accounts:[],Outreach:()=>null})}
let ui
const targets=new Map()
await act(async()=>{ui=create(React.createElement(Fixture),{createNodeMock:el=>{
 const l={}
 if(el.props['aria-label']?.endsWith(' · Visit'))targets.set(el.props['aria-label'],l)
 return {showModal(){},close(){},scrollIntoView(){},contains:()=>true,addEventListener:(n,f)=>{l[n]=f},removeEventListener:n=>delete l[n]}
}})})
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const touch=(x,y)=>({identifier:1,clientX:x,clientY:y})
const te=(x,y,ended=false)=>({touches:ended?[]:[touch(x,y)],changedTouches:[touch(x,y)],cancelable:true,preventDefault(){this.prevented=true}})

const textButton=t=>ui.root.findAllByType('button').find(b=>b.props.children===t)
const dateButton=d=>ui.root.findAllByType('section').find(x=>x.props['data-route-day']===d).findAllByType('button')[0]
const expanded=d=>ui.root.findAllByType('section').find(x=>x.props['data-route-expanded']===d)
const click=b=>act(async()=>b.props.onClick({detail:0}))
await click(textButton('Month')); await click(dateButton(date));
assert.ok(expanded(date));assert.equal(expanded(date).findAllByType('button').filter(b=>String(b.props['aria-label']).startsWith('Stop ')).length,7)
assert.ok(expanded(date).findAllByType('strong').some(b=>b.props.children==='Google read-only'))
await click(textButton('Select Events')); await click(textButton('Select All for Day'))
assert.ok(textButton('Deselect Day')); assert.match(JSON.stringify(ui.toJSON()),/7 selected/)
const source=expanded(date).findAllByType('button').find(b=>b.props['aria-label']==='Stop 0 · Visit')
const transfer={setData(){},effectAllowed:'',dropEffect:''}
await act(async()=>source.props.onDragStart({dataTransfer:transfer,preventDefault(){}}))
const target=ui.root.findAllByType('section').find(x=>x.props['data-route-day']===dest)
await act(async()=>target.props.onDragOver({dataTransfer:transfer,preventDefault(){}}))
assert.equal(transfer.dropEffect,'move')
await act(async()=>{await target.props.onDrop({preventDefault(){}})})
assert.equal(changes.length,7);assert.ok(changes.every(c=>c.due===dest));assert.ok(expanded(date));assert.equal(expanded(dest),undefined);assert.equal(textButton('Month').props['aria-pressed'],true)
await click(dateButton(dest))
// Single native drag of a compact chip.
const card=ui.root.findAllByType('section').find(x=>x.props['data-route-day']===dest).findAllByType('button').find(b=>b.props['aria-label']==='Stop 0 · Visit')
await act(async()=>card.props.onDragStart({dataTransfer:transfer,preventDefault(){}}))
await act(async()=>ui.root.findAllByType('section').find(x=>x.props['data-route-day']===other).props.onDrop({preventDefault(){}}))
assert.equal(changes.length,8);assert.equal(changes.at(-1).due,other);assert.ok(expanded(dest));assert.equal(expanded(other),undefined)
await click(dateButton(other))
// Touch drag via the expanded card. No visible handles, press-only or canceled moves.
hit=date
assert.equal(expanded(other).findAllByType('button').some(b=>b.props.className==='route-touch-grip'),false)
let l=targets.get('Stop 0 · Visit')
await act(async()=>{l.touchstart(te(10,10));await delay(450);l.touchend(te(10,10,true))});assert.equal(changes.length,8)
await act(async()=>{l.touchstart(te(10,10));await delay(450);l.touchmove(te(10,50));l.touchcancel()});assert.equal(changes.length,8)
await act(async()=>{l.touchstart(te(10,10));await delay(450)})
await act(async()=>l.touchmove(te(10,50)))
await act(async()=>l.touchend(te(10,50,true)))
assert.equal(changes.length,9);assert.equal(changes.at(-1).due,date);assert.ok(expanded(other));assert.equal(expanded(date),undefined);
// Double-click then use a date header as a move destination.
await click(dateButton(date))
const candidate=expanded(date).findAllByType('button').find(b=>b.props['aria-label']==='Stop 0 · Visit')
await act(async()=>candidate.props.onDoubleClick())
assert.ok(ui.root.findByProps({'data-route-move-armed':true}))
await click(dateButton(other))
assert.equal(changes.length,10);assert.equal(changes.at(-1).due,other);assert.equal(textButton('Cancel Move'),undefined)
console.log('Mounted month view: expanded all 7 editable + 1 imported event, select-day, native multi-drop, single drop, touch drop, no press-only write, original expanded date retained after moves passed.')
await act(async()=>ui.unmount())

}finally{await rm(temp,{recursive:true,force:true})}
