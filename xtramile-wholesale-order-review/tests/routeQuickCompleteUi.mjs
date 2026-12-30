import {build} from 'esbuild'
import {mkdtemp,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
import assert from 'node:assert/strict'
import {day} from '../src/insights.js'
const temp=await mkdtemp('node_modules/.quick-complete-test-'),fixture=temp+'/bundle.mjs'
try{
 await build({entryPoints:['src/SalesWeek.jsx'],outfile:fixture,format:'esm',bundle:true,platform:'node',external:['react','react-dom','lucide-react'],loader:{'.css':'empty'},plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/\.\/main\.jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'mock'}}})}}`,loader:'js'}))}}]})
 const {default:SalesWeek}=await import(pathToFileURL(fixture))
 const today=day(Date.now()),estimate='2027-01-12'
 const {reorderSchedule}=await import('../src/routeExpected.js')
 let confirmRemoval=true
 globalThis.window={matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),addEventListener(){},removeEventListener(){},confirm:()=>confirmRemoval}
 globalThis.fetch=async()=>({ok:true,json:async()=>({events:[]})})
 const initial=[{item:'route:event',name:'Koko’s',accountKey:'account-koko',saved:{due:today,changed:'v1',stage:'planned',note:'Send Email\nKeep this note',category:'Follow up'}}]
 let updateRows,resolveWrite,changes=[],rejectWrite=false
 function Fixture({seed=initial}){const [rows,setRows]=React.useState(seed);updateRows=setRows;return React.createElement(SalesWeek,{model:{all:[rows],reorderSchedule:reorderSchedule({sales:[{accountKey:'account-koko',expected:estimate},{accountKey:'other-id',expected:'2027-03-17'}]}),addresses:new Map(),routeEvents:[],busy:false,message:'',sync:async change=>{
  if(!change)return true
  changes.push(change)
  if(rejectWrite)throw Error('offline')
  const ok=await new Promise(resolve=>{resolveWrite=resolve})
  if(ok)setRows(rs=>rs.map(r=>r.item===change.item?{...r,saved:{...r.saved,...change,changed:'v3'}}:r))
  return ok
 }},accounts:[],Outreach:()=>null})}
 let ui;await act(async()=>{ui=create(React.createElement(Fixture),{createNodeMock:()=>({showModal(){},close(){},scrollIntoView(){}})})})
 const button=t=>ui.root.findAllByType('button').find(b=>b.props.children===t)
 const dialog=()=>ui.root.findAllByType('dialog').find(d=>d.props.className==='route-event')
 const tile=()=>ui.root.findAllByType('button').find(b=>b.props['aria-label']==='Koko’s · Email')
 const open=()=>act(async()=>tile().props.onClick({detail:0}))
 // A mouse click opens Quick Edit after distinguishing a double-click.
 await act(async()=>{tile().props.onClick({detail:1});await new Promise(r=>setTimeout(r,400))})
 assert.ok(dialog());assert.equal(button('Edit Event'),undefined)
 assert.equal(button('Remove Event').props.type,'button')
 await act(async()=>button('Cancel').props.onClick())
 // Double-click cancels the pending edit and arms move mode without a write.
 await act(async()=>{tile().props.onClick({detail:1});tile().props.onClick({detail:2});tile().props.onDoubleClick();await new Promise(r=>setTimeout(r,400))})
 assert.equal(dialog(),undefined);assert.ok(tile().props['data-route-move-armed'])
 assert.equal(changes.length,0);await act(async()=>button('Cancel Move').props.onClick())
 assert.equal(tile().props['data-route-move-armed'],undefined)
 assert.equal(ui.root.findAllByProps({'aria-label':'Move follow-up to day'}).length,0)
 // Keyboard activation remains available.
 await act(async()=>tile().props.onClick({detail:0}));assert.ok(dialog())
 await act(async()=>button('Cancel').props.onClick())
 await open();assert.ok(dialog());assert.equal(button('Task Complete').props.type,'button');assert.equal(button('Task Complete').props.disabled,false)
 assert.equal(dialog().findAllByType('button').filter(b=>b.props.children==='Task Complete').length,1)
 assert.equal(dialog().findByProps({className:'route-edit-business-name'}).props.children,'Koko’s')
 const timeToggle=()=>dialog().findByProps({className:'route-time-toggle'}).findByType('input')
 await act(async()=>timeToggle().props.onChange({target:{checked:true}}))
 const timeLabels=dialog().findByProps({className:'route-time-pair'}).findAllByType('label')
 assert.deepEqual(timeLabels.map(l=>l.props.children[0]),['Start Time','End Time'])
 assert.equal(dialog().findAllByProps({className:'route-color-preview'}).length,0)
 assert.ok(dialog().findByProps({className:'route-time-fields'}).findAllByType('select').length)
 await act(async()=>timeToggle().props.onChange({target:{checked:false}}))
 assert.equal(button('Task Complete').props.disabled,false)
 const details=dialog().findByProps({className:'route-quick-details'})
 assert.equal(details.type,'details');assert.equal(details.props.open,undefined);assert.equal(details.findByType('summary').props.children,'Details')
 const expected=details.findByProps({className:'route-expected-reorder'})
 assert.equal(expected.findByType('strong').props.children,'Expected reorder (estimate)');assert.equal(expected.findByType('span').props.children,'Tuesday, January 12, 2027')
 assert.ok(details.findAllByType('h4').some(h=>h.props.children==='Purchase History'));assert.ok(details.findAllByType('h4').some(h=>h.props.children==='New Opportunities'))
 await act(async()=>dialog().findByType('textarea').props.onChange({target:{value:'Unsaved note'}}))
 assert.equal(button('Task Complete').props.disabled,true)
 await act(async()=>button('Task Complete').props.onClick());assert.equal(changes.length,0)
 await act(async()=>dialog().findByType('textarea').props.onChange({target:{value:'Keep this note'}}))
 assert.equal(button('Task Complete').props.disabled,false)
 // A changed server-side version never completes the stale modal event.
 await act(async()=>updateRows(rs=>rs.map(r=>({...r,saved:{...r.saved,changed:'v2'}}))))
 await act(async()=>button('Task Complete').props.onClick());assert.equal(changes.length,0);assert.ok(dialog().findByProps({role:'alert'}))
 await act(async()=>button('Cancel').props.onClick());assert.equal(dialog(),undefined)
 await open();rejectWrite=true;await act(async()=>button('Task Complete').props.onClick());assert.equal(changes.length,1);assert.ok(dialog().findByProps({role:'alert'}));rejectWrite=false
 // The request is versioned and only submitted once even if activated twice before React renders.
 let first,second;await act(async()=>{const fn=button('Task Complete').props.onClick;first=fn();second=fn()})
 assert.equal(changes.length,2);assert.deepEqual(changes.at(-1),{item:'route:event',stage:'done',category:'Follow up',note:'Send Email\nKeep this note',due:null,version:'v2'})
 assert.ok(button('Completing…').props.disabled);assert.ok(button('Cancel').props.disabled)
 await act(async()=>dialog().props.onCancel({preventDefault(){}}));assert.ok(dialog())
 await act(async()=>{resolveWrite(false);await first;await second});assert.ok(dialog());assert.ok(dialog().findByProps({role:'alert'}))
 // A confirmed completion closes Quick Edit and removes the completed event from the calendar.
 await act(async()=>{first=button('Task Complete').props.onClick()});assert.equal(changes.length,3)
 await act(async()=>{resolveWrite(true);await first});assert.equal(dialog(),undefined);assert.equal(tile(),undefined)
 await act(async()=>ui.unmount())
 // Remove Event now lives only in Quick Edit; canceling doesn't write.
 await act(async()=>ui=create(React.createElement(Fixture),{createNodeMock:()=>({showModal(){},close(){},scrollIntoView(){}})}))
 await open()
 const previous=changes.length
 confirmRemoval=false;await act(async()=>button('Remove Event').props.onClick());assert.equal(changes.length,previous);assert.ok(dialog())
 confirmRemoval=true
 await act(async()=>dialog().findByType('textarea').props.onChange({target:{value:'Unsaved note'}}))
 assert.ok(button('Remove Event').props.disabled)
 await act(async()=>dialog().findByType('textarea').props.onChange({target:{value:'Keep this note'}}))
 await act(async()=>updateRows(rs=>rs.map(r=>({...r,saved:{...r.saved,changed:'v2'}}))))
 await act(async()=>button('Remove Event').props.onClick());assert.equal(changes.length,previous);assert.ok(dialog().findByProps({role:'alert'}))
 await act(async()=>button('Cancel').props.onClick());await open()
 await act(async()=>{const fn=button('Remove Event').props.onClick;first=fn();second=fn()})
 assert.equal(changes.length,previous+1)
 assert.deepEqual(changes.at(-1),{item:'route:event',stage:'open',category:'Follow up',note:'Send Email\nKeep this note',due:null,version:'v2',calendarRemoval:true})
 assert.ok(button('Removing…').props.disabled);assert.ok(button('Task Complete').props.disabled)
 await act(async()=>{resolveWrite(false);await first;await second});assert.ok(dialog())
 await act(async()=>{first=button('Remove Event').props.onClick()})
 await act(async()=>{resolveWrite(true);await first});assert.equal(dialog(),undefined);assert.equal(tile(),undefined)
 await act(async()=>ui.unmount())
 // An unlinked/manual event with the same display name cannot inherit an estimate.
 await act(async()=>{ui=create(React.createElement(Fixture,{seed:[{...initial[0],accountKey:null}]}),{createNodeMock:()=>({showModal(){},close(){},scrollIntoView(){}})})})
 await open();assert.equal(dialog().findByProps({className:'route-expected-reorder'}).findByType('span').props.children,'Unavailable')
 await act(async()=>button('Cancel').props.onClick())
 await act(async()=>ui.unmount())
 console.log('Quick Edit Task Complete: direct themed action, dirty guard, stale version, failed and uncertain writes, duplicate clicks and confirmed close passed.')
}finally{await rm(temp,{recursive:true,force:true})}
