import {build} from 'esbuild'
import {mkdtemp,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
import assert from 'node:assert/strict'
import {day} from '../src/insights.js'
import {searchCalendarEvents,shiftMonth} from '../src/routeMonth.js'

const today=day(Date.now())
const addDays=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10)
const item=(id,name,due,note='Visit Account')=>({item:id,name,saved:{stage:'planned',due,changed:'v1',note,category:'Other'}})
const future=addDays(today,36),near=addDays(today,2),past=addDays(today,-4)
const rows=[item('first','Café Market',future),item('second','CAFÉ Market',near),item('third','Cafe Market East',past),item('note','Misc Stop',today,'Follow up cafe market'),{...item('hidden','Cafe Market',today),hidden:true}]
const google=[{id:'google-id',name:'Café Market',date:past,time:'15:00',address:['200 Sample St','Charleston','SC','29403']}]
assert.deepEqual(searchCalendarEvents(' cafe market ',rows,google,today).map(r=>r.id),['second','google:google-id','first','third','note'])
assert.deepEqual(searchCalendarEvents('Sample St',rows,google,today).map(r=>r.id),['google:google-id'])
assert.deepEqual(searchCalendarEvents('   ',rows,google,today),[])
assert.deepEqual(searchCalendarEvents('not found',rows,google,today),[])

const temp=await mkdtemp('node_modules/.route-search-'),fixture=temp+'/bundle.mjs'
let ui
try{
 await build({entryPoints:['src/SalesWeek.jsx'],outfile:fixture,format:'esm',bundle:true,platform:'node',external:['react','react-dom','lucide-react'],loader:{'.css':'empty'},plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/\.\/main\.jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'mock'}}})}}`,loader:'js'}))}}]})
 const {default:SalesWeek}=await import(pathToFileURL(fixture))
 globalThis.window={matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),addEventListener(){},removeEventListener(){},confirm:()=>true}
 globalThis.fetch=async()=>({ok:true,json:async()=>({events:google})})
 const changes=[],focusCalls=[],scrollCalls=[],cards=new Map()
 const model={all:[rows],routeEvents:[],addresses:new Map(),busy:false,message:'',sync:async c=>{changes.push(c);return true}}
 await act(async()=>{ui=create(React.createElement(SalesWeek,{model,accounts:[],Outreach:()=>null}),{createNodeMock:el=>{
  if(el.props.className==='card route-calendar')return {querySelectorAll:()=>Array.from(cards.values()),contains:()=>true}
  if(el.props['data-route-event-id']){
   const id=el.props['data-route-event-id'],mock={dataset:{routeEventId:id},scrollIntoView:()=>scrollCalls.push(id),focus:()=>focusCalls.push(id),closest:()=>null,addEventListener(){},removeEventListener(){}}
   cards.set(id,mock);return mock
  }
  return {scrollIntoView(){},showModal(){},close(){},addEventListener(){},removeEventListener(){}}
 }})})
 const search=()=>ui.root.findByProps({id:'route-event-search'})
 const results=()=>ui.root.findByProps({'aria-label':'Calendar search results'}).findAllByType('button')
 const enter=async value=>act(async()=>search().props.onChange({target:{value}}))
 const choose=async b=>act(async()=>b.props.onClick({detail:0}))
 const expanded=d=>ui.root.findAllByType('section').find(s=>s.props['data-route-expanded']===d)
 const daySection=d=>ui.root.findAllByType('section').find(s=>s.props['data-route-day']===d)
 await enter('cafe market')
 assert.equal(results().length,5)
 await choose(results()[2])
 assert.ok(daySection(future),'search navigates to a different week')
 assert.equal(ui.root.findAllByProps({'data-route-search-hit':true}).length,1)
 assert.equal(ui.root.findByProps({'data-route-search-hit':true}).props['data-route-event-id'],'first')
 assert.ok(focusCalls.includes('first'));assert.ok(scrollCalls.includes('first'))
 assert.equal(changes.length,0,'search never changes the event')
 await choose(ui.root.findAllByType('button').find(b=>b.props.children==='Month'))
 await enter('sample st')
 assert.equal(results().length,1)
 await choose(results()[0])
 assert.ok(expanded(past),'imported result navigates to its month and opens date')
 const dayNode=daySection(past)
 assert.ok(dayNode.findAllByProps({'data-route-expanded':past}).length===1,'month dropdown is nested inside its date cell')
 assert.equal(expanded(past).findByProps({'data-route-event-id':'google:google-id'}).props['data-route-search-hit'],true)
 assert.equal(expanded(past).findByProps({'data-route-event-id':'google:google-id'}).props.draggable,undefined,'imported event is not draggable')
 await enter('not found')
 assert.equal(results().length,0)
 assert.match(JSON.stringify(ui.toJSON()),/No matching events/)
 assert.equal(changes.length,0)
 console.log('Search ranks exact names, matches notes/addresses, jumps across weeks/months, highlights the actual result, and performs no writes.')
}finally{if(ui)await act(async()=>ui.unmount());await rm(temp,{recursive:true,force:true})}
