import {build} from 'esbuild'
import {mkdtemp,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
import assert from 'node:assert/strict'
import {day} from '../src/insights.js'
import {shiftMonth} from '../src/routeMonth.js'
const temp=await mkdtemp('node_modules/.route-touch-'),fixture=temp+'/bundle.mjs'
try{
 await build({entryPoints:['src/SalesWeek.jsx'],outfile:fixture,format:'esm',bundle:true,platform:'node',external:['react','react-dom','lucide-react'],loader:{'.css':'empty'},plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/\.\/main\.jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`export const supabase={auth:{getSession:async()=>({data:{session:{access_token:'mock'}}})}}`,loader:'js'}))}}]})
 const {default:SalesWeek,week}=await import(pathToFileURL(fixture))
 const today=day(Date.now()),dates=[...week(today,-1),...week(today,0),...week(today,1)]
 let mobile=true,frameId=0,raf=new Map(),changes=[],fail=false,ui,hit=today
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 const addDays=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)
 const frame={scrollTop:0,clientTop:0,getBoundingClientRect:()=>({top:100,bottom:400})}
 const section=d=>({dataset:{routeDay:d},getBoundingClientRect:()=>({top:100+dates.indexOf(d)*120-frame.scrollTop,bottom:220+dates.indexOf(d)*120-frame.scrollTop,height:120})})
 frame.querySelectorAll=()=>dates.map(section)
 const event=(name,due)=>({item:name,name,saved:{due,changed:'v1',stage:'planned',note:'Visit Account',category:'Other'}})
 const listeners=new Map()
 const targets=new Map()
 globalThis.window={innerHeight:720,scrollY:0,scrollBy:(x,y)=>{window.scrollY+=y},scrollTo:(x,y)=>{window.scrollY=y},matchMedia:()=>({matches:mobile,addEventListener(){},removeEventListener(){}}),addEventListener:(e,f)=>listeners.set(e,f),removeEventListener:e=>listeners.delete(e),confirm:()=>true,
 requestAnimationFrame:f=>{raf.set(++frameId,f);return frameId},cancelAnimationFrame:id=>raf.delete(id)}
 globalThis.fetch=async()=>({ok:true,json:async()=>({events:[{id:'imported',name:'Imported Google',date:today,time:'10:30',address:[]}]})})
 globalThis.document={elementFromPoint:()=>({closest:()=>({dataset:{routeDay:hit}})})}
 function Fixture({initial}){
  const [rows,setRows]=React.useState(initial)
  return React.createElement(SalesWeek,{model:{all:[rows],addresses:new Map(),routeEvents:[],busy:false,message:'',sync:async change=>{
   if(!change)return true
   changes.push(change);if(fail)return false
   setRows(rs=>rs.map(r=>r.item===change.item?{...r,saved:{...r.saved,...change,changed:'v2'}}:r))
   return true
  }},accounts:[],Outreach:()=>null})
 }
 function mock(el){
  if(el.props.className==='route-calendar-week-scroll')return frame
  if(el.props.className==='card route-calendar')return {contains:()=>true}
  if(el.props.className==='route-month-page')return {contains:()=>false,getBoundingClientRect:()=>({left:20,right:380,top:100,bottom:600})}
  if(el.props['data-route-day'])return section(el.props['data-route-day'])
  const l={}
  if(el.props['aria-label']?.endsWith(' · Visit'))targets.set(el.props['aria-label'],l)
  return {showModal(){},close(){},scrollIntoView(){},addEventListener:(n,f)=>{l[n]=f},removeEventListener:n=>delete l[n]}
 }
 const mount=async(initial)=>act(async()=>{ui=create(React.createElement(Fixture,{initial}),{createNodeMock:mock})})
 const grip=name=>ui.root.findAllByType('button').find(b=>b.props['aria-label']==='Drag '+name+' to another date')
 const button=text=>ui.root.findAllByType('button').find(b=>b.props.children===text)
 const tile=name=>ui.root.findAllByType('button').find(b=>b.props['aria-label']===name+' · Visit')
 const dateSection=d=>ui.root.findAllByType('section').find(s=>s.props['data-route-day']===d)
 const period=()=>ui.root.findByProps({className:'route-calendar-period'}).props.children
 const press={pointerType:'touch',isPrimary:true,pointerId:1,clientX:100,clientY:240,preventDefault(){},currentTarget:{setPointerCapture(){}}}
 const tick=()=>act(async()=>{const pending=[...raf.values()];raf.clear();pending.forEach(f=>f())})
 const touch=(x,y)=>({identifier:1,clientX:x,clientY:y})
 const te=(x,y,ended=false)=>({touches:ended?[]:[touch(x,y)],changedTouches:[touch(x,y)],cancelable:true,preventDefault(){this.prevented=true}})
 const click=b=>act(async()=>b.props.onClick({detail:0}))
 const before=today,after=addDays(today,2),earlier=addDays(today,-2)
 await mount([event('Touch Stop',before),event('Other Stop',before)])
 assert.equal(grip('Touch Stop'),undefined);assert.equal(grip('Imported Google'),undefined);assert.equal(tile('Imported Google'),undefined)
 frame.scrollTop=800
 const initialPeriod=period(),originalScroll=frame.scrollTop
 // Whole-card hold drag scrolls ahead even if the finger stops moving,
 // and finds the new date below it before release. No visible grip.
 let l=targets.get('Touch Stop · Visit')
 await act(async()=>{l.touchstart(te(100,240));await delay(450)})
 await act(async()=>l.touchmove(te(100,398)))
 hit=after
 await tick();await tick()
 assert.ok(frame.scrollTop>originalScroll);assert.ok(raf.size)
 await act(async()=>l.touchend(te(100,398,true)))
 assert.equal(changes.length,1);assert.equal(changes[0].due,after);assert.equal(frame.scrollTop,originalScroll);assert.equal(period(),initialPeriod);assert.equal(raf.size,0)
 // Drag upward, and cancel without writing. Ordinary swipe before the long
 // press still scrolls naturally and doesn't block the native touchmove.
 l=targets.get('Other Stop · Visit')
 await act(async()=>{l.touchstart(te(100,240));await delay(450)})
 await act(async()=>l.touchmove(te(100,102)))
 await tick();assert.ok(frame.scrollTop<originalScroll)
 await act(async()=>l.touchcancel())
 assert.equal(changes.length,1);assert.equal(frame.scrollTop,originalScroll);assert.equal(raf.size,0)
 const swipe=te(100,350)
 await act(async()=>{l.touchstart(te(100,240));l.touchmove(swipe);await delay(450);l.touchend(te(100,350,true))})
 assert.equal(swipe.prevented,undefined);assert.equal(changes.length,1);assert.ok(!ui.root.findAllByType('dialog').length)
 // Tap opens quick edit. Stationary hold + slide takes ownership and moves.
 await act(async()=>{l.touchstart(te(100,240));l.touchend(te(100,240,true))})
 assert.equal(ui.root.findAllByType('dialog').length,1)
 await click(button('Cancel'))
 l=targets.get('Other Stop · Visit')
 await act(async()=>{l.touchstart(te(100,240));await delay(450)})
 const movement=te(100,102);hit=earlier
 await act(async()=>l.touchmove(movement));assert.equal(movement.prevented,true)
 await tick();assert.ok(frame.scrollTop<originalScroll)
 await act(async()=>l.touchend(te(100,102,true)))
 assert.equal(changes.length,2);assert.equal(changes.at(-1).due,earlier);assert.equal(period(),initialPeriod)
 await act(async()=>ui.unmount())
 // Desktop native drag: hold either horizontal edge to preview adjacent weeks,
 // release to save, and return to the original period.
 mobile=false
 await mount([event('Desktop Stop',today)])
 const original=period(),baseWeek=week(today,0),transfer={setData(){},effectAllowed:'',dropEffect:''}
 const native={dataTransfer:transfer,preventDefault(){},currentTarget:{getBoundingClientRect:()=>({left:100,right:200})}}
 await act(async()=>tile('Desktop Stop').props.onDragStart(native))
 await act(async()=>{dateSection(baseWeek[0]).props.onDragOver({...native,clientX:101});await delay(700)})
 assert.notEqual(period(),original);assert.ok(dateSection(week(today,-1)[0]))
 await act(async()=>dateSection(week(today,-1)[0]).props.onDrop(native))
 assert.equal(changes.at(-1).due,week(today,-1)[0]);assert.equal(period(),original)
 await act(async()=>ui.unmount())
 await mount([event('Desktop Stop',today)])
 await act(async()=>tile('Desktop Stop').props.onDragStart(native))
 await act(async()=>{dateSection(baseWeek[6]).props.onDragOver({...native,clientX:199});await delay(700)})
 assert.ok(dateSection(week(today,1)[6]));assert.notEqual(period(),original)
 await act(async()=>dateSection(week(today,1)[6]).props.onDrop(native))
 assert.equal(changes.at(-1).due,week(today,1)[6]);assert.equal(period(),original)
 await act(async()=>ui.unmount())
 // Month swipe navigation, with no swipe on a mostly vertical gesture.
 mobile=true
 const month=shiftMonth(today),nextMonth=shiftMonth(month,1),previousMonth=shiftMonth(month,-1)
 const startDate=month.slice(0,8)+'02',nextDate=nextMonth.slice(0,8)+'04',previousDate=previousMonth.slice(0,8)+'04'
 await mount([event('Month Stop',startDate)])
 await click(button('Month'))
 const monthOrigin=period(),count=changes.length
 const swipeGrid=()=>ui.root.findByProps({className:'route-month-swipe'})
 const pointer=(x,y)=>({pointerType:'touch',isPrimary:true,pointerId:3,clientX:x,clientY:y})
 const swipeMonth=async(x,y,xx,yy)=>act(async()=>{swipeGrid().props.onPointerDown(pointer(x,y));swipeGrid().props.onPointerUp(pointer(xx,yy))})
 await swipeMonth(300,200,100,220)
 assert.ok(dateSection(nextDate));assert.notEqual(period(),monthOrigin)
 await swipeMonth(100,200,300,220)
 assert.equal(period(),monthOrigin)
 await swipeMonth(100,200,150,400)
 assert.equal(period(),monthOrigin);assert.equal(changes.length,count)
 // Touch hold and sideways edge preview retain the original drag tile.
 await click(dateSection(startDate).findAllByType('button')[0])
 l=targets.get('Month Stop · Visit')
 await act(async()=>{l.touchstart(te(150,240));await delay(450);l.touchmove(te(375,240));await delay(700)})
 assert.ok(dateSection(nextDate));assert.notEqual(period(),monthOrigin)
 assert.ok(ui.root.findAllByProps({'data-route-retained':true}).length)
 hit=nextDate
 await act(async()=>l.touchend(te(180,240,true)))
 assert.equal(changes.at(-1).due,nextDate);assert.equal(period(),monthOrigin)
 assert.equal(changes.length,count+1);assert.equal(raf.size,0)
 await act(async()=>ui.unmount())
 // Desktop edge previews in both directions; releasing off-grid or cancelling
 // leaves the event's date unchanged.
 mobile=false
 await mount([event('Month Desktop',startDate)])
 await click(button('Month'))
 const livePage=()=>ui.root.findAllByProps({className:'route-month-page'}).find(p=>!p.props['data-route-retained'])
 await act(async()=>tile('Month Desktop').props.onDragStart(native))
 await act(async()=>{livePage().props.onDragOver({...native,clientX:22,clientY:240});await delay(700)})
 assert.ok(dateSection(previousDate));assert.notEqual(period(),monthOrigin)
 await act(async()=>tile('Month Desktop').props.onDragEnd())
 assert.equal(period(),monthOrigin);assert.equal(changes.length,count+1)
 await act(async()=>tile('Month Desktop').props.onDragStart(native))
 await act(async()=>{livePage().props.onDragOver({...native,clientX:378,clientY:240});await delay(700)})
 assert.ok(dateSection(nextDate));assert.notEqual(period(),monthOrigin)
 await act(async()=>dateSection(nextDate).props.onDrop(native))
 assert.equal(changes.at(-1).due,nextDate);assert.equal(period(),monthOrigin)
 assert.equal(changes.length,count+2)
 await act(async()=>ui.unmount())
 console.log('Month horizontal swipe, vertical scroll, touch drag across months, desktop edge previews, and cancellation passed.')
 console.log('Mobile whole-card long-press touch moves, vertical edge scrolling, cancellation, tap quick edit, native swipe, read-only event, and desktop previous/next edge previews passed.')
}finally{await rm(temp,{recursive:true,force:true})}
