import {build} from 'esbuild'
import {mkdtemp,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
import assert from 'node:assert/strict'
import {day} from '../src/insights.js'
const temp=await mkdtemp('node_modules/.timed-route-'),fixture=temp+'/bundle.mjs'
try{
 await build({entryPoints:['src/SalesWeek.jsx'],outfile:fixture,bundle:true,platform:'node',format:'esm',external:['react','react-dom','lucide-react'],loader:{'.css':'empty'},plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/[.]\/main[.]jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'mock'}}})}} `,loader:'js'}))}}]})
 const {default:SalesWeek}=await import(pathToFileURL(fixture))
 const today=day(Date.now())
 globalThis.window={matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),addEventListener(){},removeEventListener(){},confirm:()=>true}
 globalThis.fetch=async()=>({ok:true,json:async()=>({events:[]})})
 const seed=(item,created_at,extra={})=>({item,name:item,saved:{created_at,changed:'2026-12-29T00:00:00Z',due:today,stage:'planned',note:'Visit Account',category:'Other',...extra}})
 const changes=[]
 const startRows=[seed('First','2026-12-29T12:00:00Z'),seed('Second','2026-12-29T12:01:00Z'),seed('Appointment','2026-12-29T12:02:00Z',{start_time:'09:00',end_time:'10:00',color:'#2f6fcf'})]
 function Fixture(){const [rows,set]=React.useState(startRows);return React.createElement(SalesWeek,{model:{all:[rows],routeEvents:[],addresses:new Map(),busy:false,message:'',sync:async change=>{if(change){changes.push(change);set(rs=>rs.map(r=>r.item===change.item?{...r,saved:{...r.saved,...change,changed:new Date().toISOString()}}:r))}return true}},accounts:[],Outreach:()=>null})}
 let ui
 await act(async()=>{ui=create(React.createElement(Fixture),{createNodeMock:()=>({showModal(){},close(){},scrollIntoView(){}})})})
 const toolbarGroups=['route-calendar-control-group route-calendar-view-controls','route-calendar-control-group route-calendar-nav-controls','route-calendar-control-group route-calendar-task-controls'].map(className=>ui.root.findByProps({className}).findAllByType('button').map(b=>b.props.children))
 assert.deepEqual(toolbarGroups,[['Week','Month'],['← Previous','Today','Next →'],['Select Events','Refresh']])
 const tile=id=>ui.root.findAllByType('button').find(b=>b.props['data-route-event-id']===id)
 assert.equal(tile('First').findAllByType('small').length,0)
 assert.equal(tile('Appointment').findAllByType('small').length,1)
 const dateSection=()=>ui.root.findAllByType('section').find(s=>s.props['data-route-day']===today)
 // Clock text is outside the time slot and its bordered hit area.
 assert.equal(dateSection().findByProps({className:'route-hour-rail'}).findAllByProps({className:'route-hour-label'}).length,10)
 assert.equal(dateSection().findByProps({className:'route-timeline'}).findAllByProps({className:'route-hour-label'}).length,0)
 const exportButton=()=>dateSection().findByProps({className:'outline route-week-export'})
 const children=dateSection().children.filter(x=>typeof x!=='string')
 assert.ok(children.findIndex(x=>x.props.rows&&x.props.range)>=0)
 assert.ok(children.findIndex(x=>x.props.className==='outline route-week-export')>children.findIndex(x=>x.props.rows&&x.props.range))
 await act(async()=>exportButton().props.onClick())
 assert.ok(ui.root.findAllByType('h3').some(h=>JSON.stringify(h.props.children).includes('Zeo Stops')))
 await act(async()=>ui.root.findAllByType('button').find(b=>b.props.children==='Close').props.onClick())
 const getDialog=()=>ui.root.findAllByType('dialog').find(d=>d.props.className==='route-event')
 const submit=()=>act(async()=>getDialog().findByType('form').props.onSubmit({preventDefault(){}}))
 const byText=t=>ui.root.findAllByType('button').find(b=>b.props.children===t)
 await act(async()=>tile('Appointment').props.onClick({detail:0}))
 const timeInputs=()=>getDialog().findAllByProps({type:'time'})
 assert.deepEqual(timeInputs().map(x=>x.props.value),['09:00','10:00'])
 await act(async()=>timeInputs()[0].props.onChange({target:{value:'09:30'}}))
 await act(async()=>timeInputs()[1].props.onChange({target:{value:'11:00'}}))
 assert.ok(byText('Task Complete').props.disabled)
 await submit()
 assert.equal(changes.at(-1).start_time,'09:30')
 assert.equal(changes.at(-1).end_time,'11:00')
 const transfer={setData(){},effectAllowed:'',dropEffect:''}
 const evt={dataTransfer:transfer,preventDefault(){},clientY:336}
 // Visual drop within today's time grid changes time, keeping the 90-minute duration.
 await act(async()=>tile('Appointment').props.onDragStart(evt))
 const timeline={dataset:{startMinute:'480',endMinute:'1080'},getBoundingClientRect:()=>({top:0,bottom:840})}
 await act(async()=>dateSection().props.onDrop({...evt,target:{closest:()=>timeline}}))
 assert.equal(changes.at(-1).start_time,'12:00')
 assert.equal(changes.at(-1).end_time,'13:30')
 // Double-click arms a timed move without opening Quick Edit; selecting
 // the target hour keeps the duration and performs exactly one write.
 const beforeMove=changes.length
 await act(async()=>{tile('Appointment').props.onClick({detail:1});tile('Appointment').props.onClick({detail:2});tile('Appointment').props.onDoubleClick();await new Promise(r=>setTimeout(r,380))})
 assert.equal(getDialog(),undefined);assert.ok(tile('Appointment').props['data-route-move-armed'])
 assert.equal(changes.length,beforeMove)
 await act(async()=>dateSection().findByProps({'aria-label':'Move event to 3:00 PM'}).props.onClick())
 assert.equal(changes.length,beforeMove+1);assert.equal(changes.at(-1).start_time,'15:00');assert.equal(changes.at(-1).end_time,'16:30')
 assert.equal(tile('Appointment').props['data-route-move-armed'],undefined)
 // Flexible stop moves before another one without acquiring a start time.
 await act(async()=>tile('Second').props.onDragStart(evt))
 await act(async()=>dateSection().props.onDrop({...evt,target:{closest:()=>({dataset:{routeFlexItem:'First'}})}}))
 assert.equal(changes.at(-1).item,'Second')
 assert.ok(changes.at(-1).position<Date.parse(startRows[0].saved.created_at))
 assert.equal(changes.at(-1).start_time,undefined)
 // The hour slot suggests a time, but creation is untimed until explicitly checked.
 const count=changes.length
 const slot=()=>dateSection().findByProps({'aria-label':'Add event (suggested 3:00 PM)'})
 const checkbox=()=>getDialog().findByProps({className:'route-time-toggle'}).findByType('input')
 const openSlot=()=>act(async()=>slot().props.onClick())
 const chooseName=async name=>{
  await act(async()=>getDialog().findByProps({role:'combobox'}).props.onChange({target:{value:name}}))
  await act(async()=>getDialog().findAllByProps({role:'option'}).at(-1).props.onClick())
 }
 await openSlot();assert.equal(checkbox().props.checked,false);assert.equal(timeInputs().length,0)
 await act(async()=>checkbox().props.onChange({target:{checked:true}}))
 assert.deepEqual(timeInputs().map(x=>x.props.value),['15:00','16:00'])
 await act(async()=>checkbox().props.onChange({target:{checked:false}}))
 await chooseName('Untimed from Slot');await submit()
 assert.equal(changes.length,count+1);assert.equal(changes.at(-1).start_time,undefined);assert.equal(changes.at(-1).end_time,undefined)
 await openSlot();assert.equal(checkbox().props.checked,false)
 await act(async()=>checkbox().props.onChange({target:{checked:true}}))
 await chooseName('Timed from Slot');await submit()
 assert.equal(changes.length,count+2);assert.equal(changes.at(-1).start_time,'15:00');assert.equal(changes.at(-1).end_time,'16:00')
 await act(async()=>dateSection().findAllByType('button')[0].props.onClick({detail:0}))
 assert.equal(checkbox().props.checked,false)
 await act(async()=>byText('Cancel').props.onClick());assert.equal(changes.length,count+2)
 await act(async()=>ui.unmount())
 console.log('Timed calendar UI: time edit, unsaved completion guard, same-day timed drop, flexible reorder and hour-slot create/cancel passed.')
}finally{await rm(temp,{recursive:true,force:true})}
