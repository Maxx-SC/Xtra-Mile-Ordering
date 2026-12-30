import {build} from 'esbuild'
import {mkdtemp,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
import assert from 'node:assert/strict'
import {day} from '../src/insights.js'
import {shiftMonth} from '../src/routeMonth.js'

const temp=await mkdtemp('node_modules/.route-calendar-view-'),fixture=temp+'/bundle.mjs'
try{
 await build({entryPoints:['src/SalesWeek.jsx'],outfile:fixture,format:'esm',bundle:true,platform:'node',external:['react','react-dom','lucide-react'],loader:{'.css':'empty'},plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/\.\/main\.jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'mock'}}})}}`,loader:'js'}))}}]})
 const {default:SalesWeek,week}=await import(pathToFileURL(fixture))
 const today=day(Date.now()),month=shiftMonth(today),source=month.slice(0,8)+'02',destination=shiftMonth(month,1).slice(0,8)+'04'
 const addDays=(date,num)=>new Date(Date.parse(date)+num*86400000).toISOString().slice(0,10)
 let mobile=false,fail=false,changes=[],beforeWrite=()=>{}
 globalThis.window={matchMedia:()=>({matches:mobile,addEventListener(){},removeEventListener(){}}),addEventListener(){},removeEventListener(){},confirm:()=>true}
 globalThis.fetch=async()=>({ok:true,json:async()=>({events:[]})})
 const event=(name,due)=>({item:name,name,saved:{due,changed:'v1',stage:'planned',note:'Visit Account',category:'Other'}})
 function Fixture({initial}){
  const [rows,setRows]=React.useState(initial)
  return React.createElement(SalesWeek,{model:{all:[rows],addresses:new Map(),routeEvents:[],busy:false,message:'',sync:async change=>{
   if(!change)return true
   changes.push(change);if(fail)return false
   beforeWrite()
   setRows(rs=>rs.some(r=>r.item===change.item)?rs.map(r=>r.item===change.item?{...r,saved:{...r.saved,...change,changed:'v2'}}:r):[...rs,{item:change.item,name:JSON.parse(change.item)[3],saved:{...change,changed:'new'}}])
   return true
  }},accounts:[],Outreach:()=>null})
 }
 let ui
 const mock=()=>({showModal(){},close(){},scrollIntoView(){}})
 const mount=async(initial,createNodeMock=mock)=>act(async()=>{ui=create(React.createElement(Fixture,{initial}),{createNodeMock})})
 const button=text=>ui.root.findAllByType('button').find(b=>b.props.children===text)
 const dateSection=d=>ui.root.findAllByType('section').find(s=>s.props['data-route-day']===d)
 const dateButton=d=>dateSection(d).findAllByType('button')[0]
 const expanded=d=>ui.root.findAllByType('section').find(s=>s.props['data-route-expanded']===d)
 const tile=(name,scope=ui.root)=>scope.findAllByType('button').find(b=>b.props['aria-label']===name+' · Visit')
 const click=b=>act(async()=>b.props.onClick({detail:0}))
 const period=()=>ui.root.findByProps({className:'route-calendar-period'}).props.children
 const dialog=()=>ui.root.findAllByType('dialog').find(d=>d.props.className==='route-event')
 const changeDate=d=>act(async()=>dialog().findByProps({type:'date'}).props.onChange({target:{value:d}}))
 const dateInput=()=>dialog().findAllByType('input').find(i=>i.props.type==='date')
 const setDate=d=>act(async()=>dateInput().props.onChange({target:{value:d}}))
 const submit=()=>act(async()=>dialog().findByType('form').props.onSubmit({preventDefault(){}}))
 const open=name=>act(async()=>tile(name).props.onDoubleClick())

 await mount([event('Edit Me',source)])
 const instructions=ui.root.findByProps({className:'route-calendar-instructions'})
 assert.equal(instructions.type,'details');assert.ok(!instructions.props.open)
 assert.equal(instructions.findByType('summary').props.children,'Route Calendar Instructions')
 await click(button('Month'))
 if(!expanded(source))await click(dateButton(source))
 const originalPeriod=period()
 await open('Edit Me');await setDate(destination);fail=true;await submit()
 assert.ok(dialog());assert.ok(dialog().findByProps({role:'alert'}));assert.equal(period(),originalPeriod);assert.ok(expanded(source));fail=false
 await submit()
 assert.equal(dialog(),undefined);assert.equal(period(),originalPeriod);assert.ok(expanded(source));assert.equal(tile('Edit Me'),undefined)
 assert.equal(changes.at(-1).due,destination)
 await click(button('+ Add Event'))
 assert.equal(dateInput().props.value,source)
 await setDate(destination)
 await act(async()=>dialog().findByProps({role:'combobox'}).props.onChange({target:{value:'New Event'}}))
 await act(async()=>dialog().findAllByProps({role:'option'}).at(-1).props.onClick())
 await submit()
 assert.equal(dialog(),undefined);assert.equal(period(),originalPeriod);assert.ok(expanded(source));assert.equal(changes.at(-1).due,destination)
 await click(button('Next →'))
 assert.ok(tile('Edit Me'));assert.ok(tile('New Event'));assert.equal(expanded(destination),undefined)
 await act(async()=>ui.unmount())

 const future=addDays(today,7),far=addDays(today,25)
 await mount([event('Week Event',future)])
 await click(button('Next →'))
 const weekPeriod=period()
 await open('Week Event');await changeDate(far);await submit()
 assert.equal(dialog(),undefined);assert.equal(period(),weekPeriod);assert.equal(tile('Week Event'),undefined)
 // Week create dialog also retains the original displayed week when a later date is chosen.
 await act(async()=>dateButton(future).props.onClick({detail:0}))
 assert.ok(dialog());await setDate(far)
 await act(async()=>dialog().findByProps({role:'combobox'}).props.onChange({target:{value:'Week New'}}))
 await act(async()=>dialog().findAllByProps({role:'option'}).at(-1).props.onClick())
 await submit()
 assert.equal(dialog(),undefined);assert.equal(period(),weekPeriod);assert.equal(changes.at(-1).due,far)
 await act(async()=>ui.unmount())

 // Simulate mobile layout: a date above the manually selected viewport changes
 // height during a save. Its new height must not shift which date is visible.
 mobile=true
 const dates=[...week(today,-1),...week(today,0),...week(today,1)]
 const visibleDate=addDays(today,1),editedDate=today
 const heights=Object.fromEntries(dates.map(d=>[d,120]))
 const frame={scrollTop:0,clientTop:0,getBoundingClientRect:()=>({top:100})}
 const start=d=>dates.slice(0,dates.indexOf(d)).reduce((n,x)=>n+heights[x],0)
 const section=d=>({dataset:{routeDay:d},getBoundingClientRect:()=>({top:100+start(d)-frame.scrollTop,bottom:100+start(d)+heights[d]-frame.scrollTop,height:heights[d]})})
 frame.querySelectorAll=()=>dates.map(section)
 await mount([event('Mobile Event',editedDate)],el=>el.props.className==='route-calendar-week-scroll'?frame:el.props['data-route-day']?section(el.props['data-route-day']):mock())
 frame.scrollTop=start(visibleDate)+15
 await act(async()=>ui.root.findByProps({className:'route-calendar-week-scroll'}).props.onPointerDown())
 beforeWrite=()=>{heights[editedDate]+=80}
 await open('Mobile Event');await setDate(far);await submit()
 assert.equal(frame.scrollTop,start(visibleDate)+15)
 await act(async()=>ui.unmount())
 console.log('Collapsible instructions; month and week Quick Edit/create cross-boundary saves; failed save retains dialog; mobile visible date restored after changed row height passed.')
}finally{await rm(temp,{recursive:true,force:true})}
