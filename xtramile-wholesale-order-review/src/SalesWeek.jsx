import WeeklyTimeline from './WeeklyTimeline.jsx'
import {compareScheduled,nativeTime,rangeLabel,rangeFor,moveTimed,positionBefore,SLOT_PX,importedTime,timeLabel,mins} from './routeTiming.js'
import {shiftMonth,monthWeeks,monthSchedule,toggleDaySelection,searchCalendarEvents} from './routeMonth.js'
import {moveSelected} from './routeMoves.js'
import {expectedReorderDate} from './routeExpected.js'
import RouteEvent,{DateButton} from './RouteEvent.jsx'
import FollowUpDate,{isFollowUpDate} from './FollowUpDate.jsx'
import './routeCalendar.css'
import './routeSearchMonth.css'
import {visits,csv,filename,download} from './visitExport.js'
import React,{useState} from 'react'
import {day} from './insights.js'
import {Action} from './Priorities.jsx'

import {supabase} from './main.jsx'

function appendEvents(routes,events){
 const key=a=>a.join(' ').toLowerCase().replace(/\bstreet\b/g,'st').replace(/\bsuite\b/g,'ste').replace(/\bboulevard\b/g,'blvd').replace(/[^a-z0-9]/g,'')
 for(const event of events){
  const route=routes.find(r=>r.date===event.date)
  if(!route)continue
  const note='Google Calendar · '+event.time
  const existing=route.stops.find(x=>x.ready&&key(x.address)===key(event.address)&&(!x.calendar||x.notes.has(note)))
  if(existing){existing.notes.add(note);continue}
  route.stops.push({id:'calendar:'+event.id,name:event.name,address:event.address,calendar:true,ready:true,notes:new Set([note])})
 }
 return routes
}

function useCalendarEvents(){
 const [events,setEvents]=useState([]),[status,setStatus]=useState('Loading Google Calendar…')
 const [reload,refresh]=React.useReducer(n=>n+1,0)
 React.useEffect(()=>{
  const controller=new AbortController()
  setStatus('Loading Google Calendar…')
  async function read(){
   try{
    const {data:{session}}=await supabase.auth.getSession()
    const res=await fetch('/api/calendar',{signal:controller.signal,headers:{Authorization:'Bearer '+session.access_token},cache:'no-store',redirect:'error'})
    if(!res.ok)throw Error()
    const data=await res.json()
    if(!Array.isArray(data.events))throw Error()
    if(!controller.signal.aborted){setEvents(data.events);setStatus('')}
   }catch{if(!controller.signal.aborted){setEvents([]);setStatus('Calendar unavailable. Exports include only sales follow-ups.')}}
  }
  read()
  return ()=>controller.abort()
 },[reload])
 return {events,status,refresh}
}

export function week(today,offset){
 const d=new Date(today+'T12:00:00Z')
 const start=d.getTime()+(7*offset-(d.getUTCDay()+6)%7)*86400000
 return Array.from({length:7},(_,i)=>new Date(start+i*86400000).toISOString().slice(0,10))
}
export function plans(all){
 const seen=new Set()
 return all.flatMap((rows,index)=>rows.map(r=>({...r,index}))).filter(r=>{
  if(r.hidden||r.saved?.stage!=='planned'||!r.saved.due||seen.has(r.item))return false
  seen.add(r.item)
  return true
 }).sort((a,b)=>a.saved.due.localeCompare(b.saved.due)||compareScheduled(a,b))
}
const label=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
export function reschedule(r,d,days){
 if(!r||r.hidden||r.saved?.stage!=='planned'||!days.includes(d)||r.saved.due===d)return null
 const {category,note,changed}=r.saved
 return {item:r.item,stage:'planned',category,note,due:d,version:changed}
}
const full=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'})
export function clearDate(r){
 const {category,note,changed}=r.saved
 return {item:r.item,stage:'open',category,note,due:null,version:changed,calendarRemoval:true}
}
function completionChange(r){
 const {category,note,changed}=r.saved
 return {item:r.item,stage:'done',category,note,due:null,version:changed}
}
const steps=[
 ['Payment','#dc4457',/payment|past due|collect|invoice/],
 ['Sample follow-up','#be185d',/follow.*sampl|sampl.*feedback/],
 ['Sample drop','#e05295',/sampl/],
 ['Visit','#4285df',/visit|stop by/],
 ['Shelf check','#129889',/shelf|stock/],
 ['Tasting','#e28a16',/tasting|activation/],
 ['Reorder','#358c42',/reorder/],
 ['Portfolio','#aa6527',/portfolio|pricing/],
 ['Product fit','#775ed4',/product fit/],
 ['New flavor or brand','#0086aa',/flavor|brand/],
 ['Email','#4b56be',/e-?mail/],
 ['Text','#65a30d',/text|sms/],
 ['Call','#e26235',/call|phone/],
 ['Follow-up','#62758c',/.*/]
]
function stepFor(note){
 return steps.find(([, ,pattern])=>pattern.test((note||'').split('\n')[0].trim().toLowerCase()))
}
function flavorKey(s){
 return String(s||'').toLowerCase().replace(/\s*\((?:volume|tier)\s*\d+\)\s*$/,'').replace(/[^a-z0-9]/g,'').replace(/^solos(?=yerba|$)/,'sollos').replace(/hibiscusapplefizze$/,'hibiscusapplefizz')
}
function itemKey(brand,flavor){
 const b=flavorKey(brand),f=flavorKey(flavor)
 return f?(f.startsWith(b)?f:b+f):''
}
function productLabel(p){
 const f=String(p.flavor||'').trim()
 return (f&&flavorKey(f)!==flavorKey(p.brand)?f:String(p.product_name||'').trim()).replace(/Hibiscus Apple Fizze$/i,'Hibiscus Apple Fizz')
}
function activeKeys(products){
 return new Set((products||[]).filter(p=>p.active!==false&&p.brand).map(p=>itemKey(p.brand,productLabel(p))).filter(Boolean))
}
function activeDetails(r,keys){
 const offer=keys.has(flavorKey(r.offer))?r.offer:''
 const recommendation=(r.recommendation||'').split(' | ').filter(s=>keys.has(flavorKey(s.replace(/^new (brand|flavor):\s*/i,'')))).join(' | ')
 const caseRows=r.caseRows?.filter(x=>keys.has(itemKey(x.brand,x.flavor)))
 const action=r.offer&&!offer&&r.action?.includes(r.offer)?'Review current shelf space and the active catalog.':r.action
 return {...r,offer,recommendation,caseRows,action,brands:[...new Set((caseRows||[]).map(x=>x.brand).filter(Boolean))].join(', ')}
}
async function loadActiveProducts(signal){
 const {data,error}=await supabase.from('products').select('brand,product_name,flavor').eq('active',true).order('brand').order('product_name').abortSignal(signal)
 if(error||!Array.isArray(data))throw Error('Catalog unavailable')
 return data
}
function useActiveCatalog(refreshKey){
 const [state,set]=useState({keys:new Set(),status:'Loading active products…'})
 React.useEffect(()=>{
  const ctl=new AbortController()
  const load=()=>loadActiveProducts(ctl.signal).then(data=>{
   if(!ctl.signal.aborted)set({keys:activeKeys(data),status:''})
  }).catch(()=>{if(!ctl.signal.aborted)set({keys:new Set(),status:'Active catalog unavailable. Refresh to try again.'})})
  load()
  window.addEventListener('focus',load)
  return ()=>{ctl.abort();window.removeEventListener('focus',load)}
 },[refreshKey])
 return state
}
function assortments(rows,products){
 const held=new Set(),history=new Map(),missing=new Map()
 const keys=activeKeys(products)
 for(const x of rows){
  if(!(x.cases>0||x.open>0||x.unknown>0))continue
  const id=itemKey(x.brand,x.flavor)
  if(!keys.has(id))continue
  held.add(id)
  const brand=x.brand||'Other purchases'
  if(!history.has(brand))history.set(brand,new Map())
  const flavors=history.get(brand),key=flavorKey(x.flavor)
  const item=flavors.get(key)||{name:x.flavor,cases:0,open:0,unknown:0}
  for(const k of ['cases','open','unknown'])item[k]+=Number(x[k])||0
  flavors.set(key,item)
 }
 for(const p of products){
  const brand=p.brand?.trim(),label=productLabel(p),key=itemKey(brand,label)
  if(p.active===false||!brand||!key||held.has(key))continue
  if(!missing.has(brand))missing.set(brand,new Map())
  missing.get(brand).set(key,label)
 }
 return {history,missing}
}

function AccountDetails({r,reorderSchedule,accounts}){
 const expected=expectedReorderDate(r.accountKey,reorderSchedule,accounts)
 const [rows,setRows]=useState(r.caseRows),[products,setProducts]=useState(null)
 const [error,fail]=useState('')
 React.useEffect(()=>{
  const ctl=new AbortController()
  async function load(){
   try{
    if(!r.accountKey&&!r.caseRows)throw Error('No linked purchase history for this account.')
    if(!r.caseRows){
     const {data:{session}}=await supabase.auth.getSession()
     const res=await fetch('/api/history',{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store',redirect:'error',signal:ctl.signal})
     if(!res.ok)throw Error()
     const data=await res.json()
     if(!Array.isArray(data.caseRows))throw Error()
     if(ctl.signal.aborted)return
     setRows(data.caseRows.filter(x=>x.account===r.accountKey))
    }
    const data=await loadActiveProducts(ctl.signal)
    if(!ctl.signal.aborted)setProducts(data)
   }catch(e){if(!ctl.signal.aborted)fail(e.message?.startsWith('No linked')?e.message:'Could not load all account data. Close and try again.')}
  }
  load()
  return ()=>ctl.abort()
 },[r])
 const {history,missing}=assortments(rows||[],products||[])
 const comparable=rows&&(rows.length>0||(!r.brands&&!r.orders))
 const group={borderTop:'1px solid var(--edge)',padding:'10px 0',fontSize:14,lineHeight:1.5}
 const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:2})
 return <div className="route-account-details">
   {error&&<p role="status">{error}</p>}
   <div className="route-expected-reorder"><strong>Expected reorder (estimate)</strong><span>{expected?full(expected)+', '+expected.slice(0,4):'Unavailable'}</span></div>
   <h4 style={{margin:'8px 0'}}>Purchase History</h4>
   {(!rows||!products)&&!error&&<small>Loading purchases…</small>}
   {rows&&products&&!history.size&&<p>No purchases of active products.</p>}
   {[...history].map(([brand,flavors])=><div key={brand} style={group}><strong>{brand}</strong>
    {[...flavors].map(([k,x])=><div key={k} style={{display:'flex',justifyContent:'space-between',gap:10,marginTop:3}}>
     <span>{x.name}</span><span style={{textAlign:'right',fontVariantNumeric:'tabular-nums'}}>{[x.cases>0&&fmt(x.cases)+(x.cases===1?' case':' cases'),x.open>0&&fmt(x.open)+' open',x.unknown>0&&'Pack unverified'].filter(Boolean).join(' · ')}</span>
    </div>)}
   </div>)}
   <h4 style={{margin:'18px 0 4px'}}>New Opportunities</h4>

   {!products&&!error&&<p>Loading catalog…</p>}
   {products&&!comparable&&<p>Itemized history unavailable to compare.</p>}
   {products&&comparable&&!missing.size&&<p>{products.length?'All active flavors are accounted for.':'No active products.'}</p>}
   {comparable&&[...missing].map(([brand,flavors])=><div key={brand} style={group}>
    <strong>{brand}</strong><div>{[...flavors.values()].join(' · ')}</div>
   </div>)}
 </div>
}

function FollowUpTile({r,today,locked,selected,drag,setDrag,reset,pick,quickEdit,batch,toggleEvent,touchTile,mobileWeek,compact=false,searchHit='',timeline=false}){
 const timer=React.useRef(),single=React.useRef(),origin=React.useRef(),suppress=React.useRef(false),tile=React.useRef(null)
 const [step,stepColor]=stepFor(r.saved.note)
 const timing=nativeTime(r.saved)
 const color=timing?.color||stepColor
 function cancel(){clearTimeout(timer.current);origin.current=null}
 function clear(){cancel();clearTimeout(single.current)}
 React.useEffect(()=>()=>{clearTimeout(timer.current);clearTimeout(single.current)},[])
 const checked=batch?batch.has(r.item):selected===r.item
 function open(){clear();if(!batch)quickEdit(r)}
 function start(e){
  if(!e.isPrimary||e.button!==0)return
  suppress.current=false
  if(batch||e.pointerType==='mouse'||e.pointerType==='touch')return
  clear()
  origin.current=[e.clientX,e.clientY]
  timer.current=setTimeout(()=>{suppress.current=true;open()},520)
 }
 function move(e){
  const a=origin.current
  if(a&&Math.hypot(e.clientX-a[0],e.clientY-a[1])>10)cancel()
 }
 function click(e){
  clear()
  if(suppress.current&&e.detail){suppress.current=false;return}
  if(e.detail>1)return
  if(batch){toggleEvent(r);return}
  const toggle=()=>pick(selected===r.item?'':r.item)
  if(!e.detail)toggle()
  else single.current=setTimeout(toggle,350)
 }
 // React's delegated touchmove is passive. A local, non-passive listener lets
 // a normal swipe scroll, but takes ownership after a stationary long press.
 const latestTouch=React.useRef(null)
 latestTouch.current={r,locked,batch,open,toggleEvent,touchTile,suppress}
 React.useEffect(()=>{
  const el=tile.current
  if(!el?.addEventListener)return
  let gesture=null,timer=null
  function cancel(){clearTimeout(timer);if(gesture?.active)latestTouch.current.touchTile.cancel();gesture=null}
  function start(e){
   if(gesture){cancel();return}
   const {locked,batch,r}=latestTouch.current
   if(locked||e.touches.length!==1)return
   const t=e.touches[0]
   gesture={id:t.identifier,x:t.clientX,y:t.clientY,active:false,swipe:false}
   if(batch&&!batch.has(r.item))return
   timer=setTimeout(()=>{
    if(!gesture||gesture.swipe)return
    gesture.active=latestTouch.current.touchTile.start(r,gesture.x,gesture.y)
   },400)
  }
  function move(e){
   if(!gesture)return
   const t=Array.from(e.touches).find(t=>t.identifier===gesture.id)
   if(!t||e.touches.length!==1){cancel();return}
   if(gesture.active){if(e.cancelable)e.preventDefault();latestTouch.current.touchTile.move(t.clientX,t.clientY)}
   else if(Math.hypot(t.clientX-gesture.x,t.clientY-gesture.y)>10){gesture.swipe=true;clearTimeout(timer)}
  }
  function end(e){
   if(!gesture)return
   const t=Array.from(e.changedTouches).find(t=>t.identifier===gesture.id)
   if(!t)return
   clearTimeout(timer)
   const g=gesture
   gesture=null
   if(g.swipe)return
   // Suppress the synthesized click. A brief tap edits (or selects in batch mode).
   if(e.cancelable)e.preventDefault()
   const live=latestTouch.current
   live.suppress.current=true
   if(g.active)live.touchTile.end(t.clientX,t.clientY)
   else if(!live.locked){if(live.batch)live.toggleEvent(live.r);else live.open()}
  }
  el.addEventListener('touchstart',start,{passive:true})
  el.addEventListener('touchmove',move,{passive:false})
  el.addEventListener('touchend',end,{passive:false})
  el.addEventListener('touchcancel',cancel)
  return ()=>{cancel();el.removeEventListener('touchstart',start);el.removeEventListener('touchmove',move);el.removeEventListener('touchend',end);el.removeEventListener('touchcancel',cancel)}
 },[])
 return <button ref={tile} type="button" data-route-event-id={r.item} data-route-search-hit={searchHit===r.item||undefined} data-route-flex-item={!timing&&timeline?r.item:undefined} data-short-event={timing&&timeline&&timing.end-timing.start<30||undefined} className={compact?"route-month-event":timeline?"route-timeline-event":undefined} draggable={!mobileWeek&&!locked&&(!batch||checked)} disabled={locked}
  title={r.name+' · '+(timing?rangeLabel(timing)+' ET · ':'')+(batch?step:step+' · Tap or double-click to edit; hold to drag')} aria-label={r.name+' · '+step} aria-pressed={checked} aria-keyshortcuts="Shift+Enter"
  onPointerDown={start} onPointerMove={move} onPointerCancel={cancel} onPointerUp={cancel} onPointerLeave={cancel}
  onContextMenu={e=>{if(mobileWeek||(batch&&!checked)||origin.current||suppress.current||e.nativeEvent?.pointerType==='touch')e.preventDefault()}}
  onDoubleClick={open} onClick={click} onKeyDown={e=>{if(e.shiftKey&&e.key==='Enter'){e.preventDefault();open()}}}
  onDragStart={e=>{if((batch&&!checked)||origin.current||suppress.current){e.preventDefault();return}clear();e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','Sales follow-up');setDrag(r)}}
  onDragEnd={reset}
  style={{touchAction:'manipulation',WebkitTouchCallout:'none',WebkitUserSelect:'none',userSelect:'none',cursor:locked?'wait':'grab',opacity:drag?.item===r.item?0.5:1,width:'100%',display:'block',textAlign:'left',overflowWrap:'anywhere',whiteSpace:compact?'nowrap':'normal',padding:compact?'5px 5px':timeline?'3px 5px':10,height:timeline?'100%':undefined,borderRadius:8,background:timing?'color-mix(in srgb,'+color+' 60%,var(--paper))':'var(--paper)',color:'inherit',border:'1px solid var(--edge)',borderLeft:'4px solid '+color,boxShadow:checked?'0 0 0 2px '+color:'none',marginTop:compact||timeline?0:10}}>
  {batch&&<span aria-hidden="true">{checked?'☑ ':'☐ '}</span>}{timing&&<small className="route-tile-clock">{rangeLabel(timing)}</small>}<strong>{r.name}</strong>{!compact&&<small className={timeline?'route-tile-step':undefined} style={{display:'block',marginTop:timeline?1:6}}>{!timing&&timeline?'Flexible · ':''}{r.saved.due<today?'Overdue · '+label(r.saved.due)+' · ':''}{r.saved.note.split('\n')[0]}</small>}
 </button>
}

export {activeDetails,useActiveCatalog}
function MonthGrid({month,today,items,events,expanded,expand,locked,addEvent,entry,drag,over,dragOverDay,leaveDay,drop,batch,toggleDay,openWeek,moveBatch,searchHit}){
 const schedule=monthSchedule(month,items,events)
 function external(e,compact=false){const id='google:'+e.id;return <div key={id} className={compact?'route-month-external compact-event':'route-month-external'} data-route-event-id={id} data-route-search-hit={searchHit===id||undefined} tabIndex={-1} title={e.time+' · '+e.name}>
  <strong>{e.name}</strong>{!compact&&<small>Google Calendar · {e.time}{e.address?.length?' · '+e.address.join(', '):''}</small>}
 </div>}
 function details(d){
  const rows=schedule.get(d),count=rows.items.length+rows.events.length
  const allSelected=rows.items.length>0&&rows.items.every(r=>batch?.has(r.item))
  return <section className="route-month-expanded route-day-dropdown" aria-label={'Events for '+full(d)} data-route-expanded={d}>
   <div className="route-month-expanded-head"><div><h4>{full(d)}</h4><small>{count} {count===1?'event':'events'}{rows.events.length?' · '+rows.events.length+' from Google Calendar':''}</small></div>
    <div className="route-month-day-actions">
     {batch&&rows.items.length>0&&<button type="button" className="outline" disabled={locked} onClick={()=>toggleDay(rows.items)}>{allSelected?'Deselect Day':'Select All for Day'}</button>}
     {batch&&batch.size>0&&<button type="button" disabled={locked} onClick={()=>moveBatch(d)}>Move Selected Here</button>}
     {!batch&&<><button type="button" className="outline" disabled={locked} onClick={()=>openWeek(d)}>Open Week</button><button type="button" disabled={locked} onClick={()=>addEvent(d)}>+ Add Event</button></>}
     <button type="button" className="outline" disabled={locked} onClick={()=>expand('')}>Close</button>
    </div></div>
   {!!rows.items.length&&<div className="route-month-expanded-events">{rows.items.map(r=>entry(r))}</div>}
   {!!rows.events.length&&<div className="route-month-expanded-events">{rows.events.map(e=>external(e))}<small className="route-month-readonly">Google Calendar events are read-only here.</small></div>}
   {!count&&<p>No events planned for this date.</p>}
  </section>
 }
 return <div className="route-month" aria-label="Monthly route calendar">
  <div className="route-month-week route-month-weekdays">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><b key={d}>{d}</b>)}</div>
  {monthWeeks(month).map((weekDays,i)=><div key={i} className="route-month-week">
   {weekDays.map((d,j)=>{
    if(!d)return <div key={'empty:'+j} className="route-month-empty" aria-hidden="true"/>
    const {items:rows,events:google}=schedule.get(d),count=rows.length+google.length
    const previews=[...rows.map(r=>({r})),...google.map(e=>({e}))]
    const selectedCount=batch?rows.filter(r=>batch.has(r.item)).length:0
    const isExpanded=expanded===d
    return <section key={d} className="route-month-day" data-route-day={d} data-expanded={isExpanded||undefined} data-drop={over===d||undefined} data-today={today===d||undefined} style={{'--route-day-column':j}}
     onDragOver={e=>dragOverDay(e,d)} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))leaveDay(d)}} onDrop={e=>{if(drag){e.preventDefault();drop(drag,d)}}}>
     <DateButton className="month-day route-month-date" add={()=>{if(!batch)addEvent(d)}} disabled={locked} open={()=>expand(isExpanded?'':d)}
      aria-expanded={isExpanded} aria-current={today===d?'date':undefined} aria-label={full(d)+' · '+count+' scheduled'+(selectedCount?' · '+selectedCount+' selected':'')+'. '+(isExpanded?'Collapse':'Expand')+' date'}>
      <b className="route-calendar-date">{Number(d.slice(-2))}</b><span className="route-month-count">{count||'–'}</span>{selectedCount>0&&<span className="route-month-picked">✓ {selectedCount}</span>}
     </DateButton>
     {!isExpanded&&<><div className="route-month-previews">{previews.slice(0,3).map(({r,e})=>r?entry(r,true):external(e,true))}</div>
      {count>3&&<button type="button" className="route-month-more route-month-overflow" disabled={locked} aria-expanded={false} onClick={()=>expand(d)}>+ {count-3} More</button>}
      <div className="route-month-dots" aria-hidden="true">{rows.slice(0,4).map(r=><i key={r.item} style={{background:stepFor(r.saved.note)[1]}}/>)}{google.length>0&&<i style={{background:'#8b98a9'}}/>}</div></>}
     {isExpanded&&details(d)}
    </section>
   })}
  </div>)}
 </div>
}

function addressIssue(x){
 const missing=['Street','City','State','ZIP'].filter((_,i)=>!x.address[i])
 return [missing.length?'Missing '+missing.join(', '):'',x.address[3]&&!x.ready&& !/^\d{5}(-\d{4})?$/.test(x.address[3])?'Invalid ZIP':''].filter(Boolean).join(' · ')
}
function QuickMoveDate({current,locked,onMove}){
 const [date,setDate]=useState(current)
 return <div className="route-calendar-quick-move">
  <FollowUpDate fieldLabel="Move To Day" value={date} onChange={setDate} disabled={locked}/>
  <div className="tools">
   <button type="button" className="route-calendar-move-confirm route-calendar-action" data-route-action="move" disabled={locked||date===current||!isFollowUpDate(date)} onClick={()=>onMove(date)}>Move Event</button>
  </div>
 </div>
}
export default function SalesWeek({model,accounts,Outreach,keys=new Set()}){
 const [mobileWeek,setMobileWeek]=useState(()=>window.matchMedia('(max-width:800px)').matches)
 React.useEffect(()=>{
  const query=window.matchMedia('(max-width:800px)')
  const sync=()=>setMobileWeek(query.matches)
  sync()
  query.addEventListener('change',sync)
  return ()=>query.removeEventListener('change',sync)
 },[])
 const [offset,move]=useState(0),[selected,pick]=useState('')
 const [drag,setDrag]=useState(null),[over,highlight]=useState(''),[moving,saving]=useState(false)
 const [dropClock,setDropClock]=useState('')
 const [editing,edit]=useState(false)
 const [quickEvent,quickEdit]=useState(null)
 const [batch,selectBatch]=useState(null),[destination,setDestination]=useState('')
 const [result,notify]=useState('')
 const [searchQuery,setSearchQuery]=useState(''),[searchOpen,setSearchOpen]=useState(false)
 const [searchHit,setSearchHit]=useState(''),[searchRevision,searchAgain]=React.useReducer(n=>n+1,0)
 const inFlight=React.useRef(false)
 function toggleEvent(r){
  selectBatch(prev=>{
   if(!prev)return null
   const next=new Map(prev)
   if(next.has(r.item))next.delete(r.item)
   else next.set(r.item,r.saved.changed)
   return next
  })
 }
 function selectionMode(on){
  pick('');notify('');setDestination('');selectBatch(on?new Map():null)
 }
 async function moveBatch(date){
  if(locked||inFlight.current||!batch?.size||!isFollowUpDate(date))return
  inFlight.current=true
  saving(true)
  try{
   await inCalendarView(async()=>{
    const outcome=await moveSelected(batch,items,date,model.sync)
    selectionMode(false)
    if(outcome.error){
     notify(outcome.error)
     await model.sync()
    }else notify(outcome.moved+' moved to '+full(date)+(outcome.unchanged?' · '+outcome.unchanged+' already there':''))
   })
  }finally{inFlight.current=false;saving(false)}
 }
 const panel=React.useRef(null)
 React.useEffect(()=>{if(selected)panel.current?.scrollIntoView({block:'center',behavior:'smooth'})},[selected])
 const [adding,setAdding]=useState(''),[addingTime,setAddingTime]=useState('')
 function addEvent(date,time=''){setAdding(date);setAddingTime(date?time:'')}
 const locked=model.busy||moving||editing||!!adding||!!quickEvent
 async function update(change){
  notify('')
  if(!await syncInPlace(change))return false
  edit(false);pick('')
  return true
 }
 async function complete(r,fromQuickEdit=false){
  // Only the open Quick Edit dialog may complete its own event while it locks the calendar.
  if(inFlight.current||model.busy||moving||editing||adding||
     (fromQuickEdit?quickEvent?.item!==r.item||quickEvent.saved.changed!==r.saved.changed:locked))return false
  const current=items.find(item=>item.item===r.item)
  if(!current||current.saved.changed!==r.saved.changed)return false
  inFlight.current=true
  try{return await update(completionChange(current))}finally{inFlight.current=false}
 }
 function remove(r){
  if(window.confirm('Remove '+r.name+' from the calendar for '+full(r.saved.due)+'? The account and saved notes will be kept.'))update(clearDate(r))
 }
 const [month,setMonth]=useState(''),[expandedDay,setExpandedDay]=useState('')
 // Preview the next week without committing navigation or rescheduling the event.
 const [previewWeeks,advance]=useState(0),[previewMonths,advanceMonth]=useState(0)
 const [monthSlide,setMonthSlide]=useState(0),monthGrid=React.useRef(null),monthSwipe=React.useRef(null),swipeClick=React.useRef(0)
 const edgeTimer=React.useRef(null), edgeDirection=React.useRef(0),touchSource=React.useRef(null)
 const [waiting,setWaiting]=useState(false)
 const [touchPreview,setTouchPreview]=useState(null),touchFrame=React.useRef(null),calendarRoot=React.useRef(null),touchLive=React.useRef(null)
 function stopWaiting(){
  clearTimeout(edgeTimer.current)
  edgeTimer.current=null
  setWaiting(0)
 }
 function reset(){
  touchSource.current=null
  if(touchFrame.current!==null){window.cancelAnimationFrame?.(touchFrame.current);touchFrame.current=null}
  setTouchPreview(null)
  stopWaiting()
  edgeDirection.current=0
  advance(0)
  advanceMonth(0)
  monthSwipe.current=null
  setDrag(null)
  setDropClock('')
  highlight('')
 }
 React.useEffect(()=>{
  if(!drag)return
  if(locked){cancelTouch();return}
  if(!month&&mobileWeek&&previewWeeks){reset();return}
  function escape(e){if(e.key==='Escape')cancelTouch()}
  window.addEventListener('keydown',escape)
  window.addEventListener('dragend',reset)
  window.addEventListener('blur',cancelTouch)
  return ()=>{
   clearTimeout(edgeTimer.current)
   window.removeEventListener('keydown',escape)
   window.removeEventListener('dragend',reset)
   window.removeEventListener('blur',cancelTouch)
  }
 },[drag,locked,mobileWeek,month])
 React.useEffect(()=>()=>clearTimeout(edgeTimer.current),[])
 function dragOverDay(e,d){
  if(!drag||locked)return
  const hint=month?null:dropHint(drag,e.target,e.clientY)
  setDropClock(hint?.minute!==undefined?timeLabel(mins(moveTimed(drag.saved,hint.minute)?.start_time)):'')
  const same=batch?Array.from(batch.keys()).every(item=>items.find(r=>r.item===item)?.saved.due===d):drag.saved.due===d&&!hint
  e.preventDefault()
  e.dataTransfer.dropEffect=same?'none':'move'
  highlight(same?'':d)
  if(month||mobileWeek)return
  const rect=e.currentTarget.getBoundingClientRect()
  const direction=d===days[0]&&e.clientX-rect.left<=40?-1:d===days[6]&&rect.right-e.clientX<=40?1:0
  waitAtEdge(direction,false)
 }
 function waitAtEdge(direction,monthly){
  if(!direction||edgeDirection.current!==direction){
   stopWaiting()
   edgeDirection.current=direction
  }
  if(direction&&edgeTimer.current===null){
   setWaiting(direction)
   edgeTimer.current=setTimeout(()=>{
    stopWaiting()
    highlight('')
    if(monthly){setMonthSlide(direction);advanceMonth(n=>n+direction)}
    else advance(n=>n+direction)
   },650)
  }
 }
 function monthEdge(x,y){
  const rect=monthGrid.current?.getBoundingClientRect?.()
  if(!rect||y<rect.top||y>rect.bottom||x<rect.left-12||x>rect.right+12)return 0
  const edge=Math.min(40,(rect.right-rect.left)/4)
  return x<=rect.left+edge?-1:x>=rect.right-edge?1:0
 }
 function nativeMonthOver(e){
  if(!drag||locked||touchSource.current)return
  e.preventDefault()
  waitAtEdge(monthEdge(e.clientX,e.clientY),true)
 }
 function nativeMonthLeave(e){
  if(!e.currentTarget.contains(e.relatedTarget)){stopWaiting();edgeDirection.current=0;highlight('')}
 }
 function beginMonthSwipe(e){
  if(locked||drag||e.pointerType!=='touch'||!e.isPrimary)return
  monthSwipe.current={id:e.pointerId,x:e.clientX,y:e.clientY}
 }
 function finishMonthSwipe(e){
  const start=monthSwipe.current
  monthSwipe.current=null
  if(!start||start.id!==e.pointerId||locked||drag||touchSource.current)return
  const dx=e.clientX-start.x,dy=e.clientY-start.y
  if(Math.abs(dx)<55||Math.abs(dx)<Math.abs(dy)*1.5)return
  swipeClick.current=Date.now()
  const direction=dx<0?1:-1
  openMonth(shiftMonth(month,direction),direction)
 }
 // Keep state current across animation callbacks without restarting the gesture.
 touchLive.current={locked,batch,month,mobileWeek,items:()=>plans([...model.all,model.routeEvents||[]]),drop: (r,d,hint)=>drop(r,d,true,hint)}
 function dropHint(r,element,y){
  if(!r||batch||month||!element?.closest)return null
  if(!nativeTime(r.saved)){
   const target=element.closest('[data-route-flex-item]')?.dataset?.routeFlexItem
   return target&&target!==r.item?{before:target}:null
  }
  const timeline=element.closest('[data-route-timeline]')
  const start=Number(timeline?.dataset?.startMinute),end=Number(timeline?.dataset?.endMinute),rect=timeline?.getBoundingClientRect?.()
  if(!rect||!Number.isFinite(start)||!Number.isFinite(end)||!Number.isFinite(y)||y<rect.top||y>rect.bottom)return null
  return {minute:Math.max(start,Math.min(end-1,start+(y-rect.top)/SLOT_PX*60))}
 }
 function touchTarget(x,y){
  const target=document.elementFromPoint(x,y)?.closest('[data-route-day]')
  if(!target||target.hidden||target.dataset.routeRetained||target.closest?.('[data-route-retained=true]')||calendarRoot.current&&!calendarRoot.current.contains(target))return ''
  return target.dataset.routeDay||''
 }
 function touchHighlight(source){
  const d=source.moved?touchTarget(source.x,source.y):''
  const {batch}=touchLive.current
  const hint=d&&!touchLive.current.month?dropHint(source.r,document.elementFromPoint(source.x,source.y),source.y):null
  setDropClock(hint?.minute!==undefined?timeLabel(mins(moveTimed(source.r.saved,hint.minute)?.start_time)):'')
  highlight(d&&(batch||d!==source.r.saved.due||hint)?d:'')
  return d
 }
 function restoreTouchOrigin(source){
  if(source?.originFrame){source.originFrame.scrollTop=source.originTop;manualScroll.current=true}
  if(source?.originPage!==undefined&&window.scrollTo)window.scrollTo(0,source.originPage)
 }
 function cancelTouch(){const source=touchSource.current;reset();restoreTouchOrigin(source)}
 function dragTick(){
  touchFrame.current=null
  const source=touchSource.current
  if(!source)return
  if(touchLive.current.locked){cancelTouch();return}
  if(source.moved){
   const direction=touchLive.current.month?monthEdge(source.x,source.y):0
   if(touchLive.current.month)waitAtEdge(direction,true)
   const frame=source.originFrame
   const viewport=window.visualViewport?.height||window.innerHeight||0
   const rect=frame?.getBoundingClientRect()
   // Use the scrollable calendar's *visible* bounds on mobile week; month
   // dates scroll with the page. The speed rises as the finger nears an edge.
   const top=frame?Math.max(0,rect.top):0
   const bottom=frame?Math.min(viewport||rect.bottom,rect.bottom):viewport
   const threshold=Math.min(72,(bottom-top)/3)
   if(threshold>0){
    const up=source.y<top+threshold,down=source.y>bottom-threshold
    const speed=up?-Math.min(24,Math.max(2,24*(top+threshold-source.y)/threshold)):down?Math.min(24,Math.max(2,24*(source.y-bottom+threshold)/threshold)):0
    if(speed&&!direction){
     if(frame)frame.scrollTop+=speed
     else window.scrollBy?.(0,speed)
    }
   }
   touchHighlight(source)
  }
  if(window.requestAnimationFrame)touchFrame.current=window.requestAnimationFrame(dragTick)
 }
 function startTouch(r,x,y){
  const {locked,batch,month,mobileWeek}=touchLive.current
  if(locked||touchSource.current||(batch&&!batch.has(r.item)))return false
  monthSwipe.current=null
  const frame=!month&&mobileWeek?weekScroller.current:null
  touchSource.current={r,x,y,startX:x,startY:y,moved:false,originFrame:frame,originTop:frame?.scrollTop,originPage:window.scrollY}
  manualScroll.current=true
  setDrag(r)
  setTouchPreview({x,y,name:batch?batch.size+' selected events':r.name})
  if(window.requestAnimationFrame)touchFrame.current=window.requestAnimationFrame(dragTick)
  return true
 }
 function moveTouch(x,y){
  const source=touchSource.current
  if(!source)return
  source.x=x;source.y=y
  source.moved||=Math.hypot(x-source.startX,y-source.startY)>10
  setTouchPreview(prev=>prev?{...prev,x,y}:null)
  if(touchLive.current.month)waitAtEdge(source.moved?monthEdge(x,y):0,true)
  touchHighlight(source)
 }
 function endTouch(x,y){
  const source=touchSource.current
  if(!source)return
  source.x=x;source.y=y
  const d=touchHighlight(source)
  const hint=d&&!touchLive.current.month?dropHint(source.r,document.elementFromPoint(x,y),y):null
  cancelTouch()
  if(d)return touchLive.current.drop(source.r,d,hint)
 }
 const touchTile={start:startTouch,move:moveTouch,end:endTouch,cancel:cancelTouch}
 React.useEffect(()=>()=>{if(touchFrame.current!==null)window.cancelAnimationFrame?.(touchFrame.current)},[])
 async function drop(r,d,quick=false,hint=null){
  reset()
  if(locked||inFlight.current||!isFollowUpDate(d))return
  if(batch){
   if(batch.has(r.item))await moveBatch(d)
   return
  }
  const currentItem=items.find(item=>item.item===r.item)
  if(!currentItem||currentItem.saved.changed!==r.saved.changed){notify('Event changed. Refresh and retry.');return}
  let change=reschedule(currentItem,d,quick||month?[d]:[today,...visibleDays,...week(today,offset+1)])
  if(hint&&!month){
   const slot=nativeTime(currentItem.saved)
   const timing=slot&&hint.minute!==undefined?moveTimed(currentItem.saved,hint.minute):null
   const target=hint.before&&items.find(x=>x.item===hint.before&&x.saved.due===d&&!nativeTime(x.saved))
   const order=!slot&&target?positionBefore(items.filter(x=>x.saved.due===d),currentItem,target):null
   const changed=timing&&(timing.start_time!==currentItem.saved.start_time||timing.end_time!==currentItem.saved.end_time)
   if(changed||order!==null){
    change=change||{item:currentItem.item,stage:'planned',category:currentItem.saved.category,note:currentItem.saved.note,due:d,version:currentItem.saved.changed}
    if(changed)Object.assign(change,timing)
    if(order!==null)change.position=order
   }
  }
  if(!change)return
  inFlight.current=true
  saving(true)
  try{if(!await update(change))notify('Move unconfirmed. Refresh the calendar and review this event before retrying.')}finally{inFlight.current=false;saving(false)}
 }
 const today=day(Date.now()),days=week(today,offset+previewWeeks),items=plans([...model.all,model.routeEvents||[]])
 const displayedMonth=month?shiftMonth(month,previewMonths):''
 const visibleDays=mobileWeek?[...week(today,offset-1),...days,...week(today,offset+1)]:days
 // Keep the native drag source mounted. Removing it can terminate a browser drag.
 const originalDays=previewWeeks?week(today,offset):[]
 const renderedDays=originalDays.includes(drag?.saved.due)?[...visibleDays,drag.saved.due]:visibleDays
 const late=items.filter(r=>r.saved.due<today&&r.saved.due<(originalDays[0]||visibleDays[0]))
 const current=items.filter(r=>visibleDays.includes(r.saved.due))
 const [fixes,fix]=useState({}),[review,show]=useState('')
 const calendar=useCalendarEvents()
 const searchMatches=searchCalendarEvents(searchQuery,items,calendar.events,today)
 const events=calendar.events.filter(e=>visibleDays.includes(e.date))
 const routes=appendEvents(visits(visibleDays,current,model.addresses,accounts,fixes),events)
 const weekRange=rangeFor(current,events)
 const [focus,setFocus]=useState('')
 const [focusRevision,recenter]=React.useReducer(n=>n+1,0)
 const target=React.useRef(null), weekScroller=React.useRef(null), manualScroll=React.useRef(false)
 const weekPosition=React.useRef(null),[positionRevision,restorePosition]=React.useReducer(n=>n+1,0)
 // The mobile week is an independently scrollable list. If an event is moved
 // or inserted above the viewport, keep the same visible date, not the same
 // pixel offset in an altered list. Month expansion and week offset stay intact.
 function weekSections(frame){return Array.from(frame?.querySelectorAll?.('[data-route-day]:not([hidden])')||[])}
 function rememberWeekPosition(){
  if(month||!mobileWeek)return
  const frame=weekScroller.current
  if(!frame)return
  const top=frame.getBoundingClientRect().top+frame.clientTop
  const section=weekSections(frame).find(el=>el.getBoundingClientRect().bottom>top)
  if(section)weekPosition.current={date:section.dataset.routeDay,within:Math.max(0,top-section.getBoundingClientRect().top),finished:false}
  manualScroll.current=true
 }
 async function inCalendarView(operation){
  rememberWeekPosition()
  try{return await operation()}finally{
   if(weekPosition.current){weekPosition.current.finished=true;restorePosition()}
  }
 }
 const syncInPlace=change=>inCalendarView(()=>model.sync(change))
 const anchorDate=focus||(!offset?today:originalDays[0]||days[0])
 function alignMobileDay(){
  const frame=weekScroller.current, section=target.current
  if(!frame||!section)return
  frame.scrollTop+=section.getBoundingClientRect().top-frame.getBoundingClientRect().top-frame.clientTop
 }
 React.useLayoutEffect(()=>{
  if(month)return
  manualScroll.current=false
  if(mobileWeek)alignMobileDay()
  else if(focus)target.current?.scrollIntoView({block:'center'})
 },[month,mobileWeek,anchorDate,focus,focusRevision])
 React.useLayoutEffect(()=>{
  if(mobileWeek&&!month&&!manualScroll.current)alignMobileDay()
 },[calendar.events,model.all])
 React.useLayoutEffect(()=>{
  const saved=weekPosition.current,frame=weekScroller.current
  if(!saved)return
  if(month||!mobileWeek||!frame){weekPosition.current=null;return}
  const section=weekSections(frame).find(el=>el.dataset.routeDay===saved.date)
  if(section){
   const rect=section.getBoundingClientRect(),within=Math.min(saved.within,Math.max(0,rect.height-1))
   frame.scrollTop+=rect.top-frame.getBoundingClientRect().top-frame.clientTop+within
  }
  if(saved.finished)weekPosition.current=null
 },[month,mobileWeek,model.all,model.routeEvents,calendar.events,positionRevision])
 React.useLayoutEffect(()=>{
  if(!searchHit||!searchRevision)return
  const card=Array.from(calendarRoot.current?.querySelectorAll?.('[data-route-event-id]')||[]).find(el=>el.dataset.routeEventId===searchHit&&!el.closest?.('[data-route-retained=true]'))
  if(!card)return
  manualScroll.current=true
  card.scrollIntoView?.({block:'nearest',inline:'nearest'})
  card.focus?.({preventScroll:true})
 },[searchRevision])
 const keepScroll=()=>{manualScroll.current=true}
 function openWeek(date){
  const next=Math.floor((Date.parse(date)-Date.parse(week(today,0)[0]))/604800000)
  if(!month&&offset===next&&focus===date){
   recenter()
   return
  }
  jump(next)
  setFocus(date)
 }
 function openMonth(date,direction=0){reset();pick('');show('');setSearchHit('');setMonthSlide(direction);setMonth(shiftMonth(date));setExpandedDay(shiftMonth(date)===shiftMonth(today)?today:'')}
 function expandDay(date){setExpandedDay(date);if(batch&&date)setDestination(date)}
 const route=routes.find(r=>r.date===review)
 function send(list){
  const skipped=list.flatMap(r=>r.stops.filter(x=>!x.ready))
  if(skipped.length&&!window.confirm('Skip '+skipped.length+' stops with incomplete addresses and download the remaining stops?'))return
  download(new Blob([csv(list[0])],{type:'text/csv;charset=utf-8'}),filename(list[0].date))
 }
 const active=items.find(r=>r.item===selected)
 function jump(n){setSearchHit('');setMonth('');setExpandedDay('');setFocus('');show('');reset();move(n);pick('')}
 function chooseSearch(match){
  if(!match||locked||batch)return
  setSearchOpen(false);pick('');show('')
  if(month){openMonth(match.date);setExpandedDay(match.date)}
  else openWeek(match.date)
  setSearchHit(match.id);searchAgain()
 }
 function entry(r,compact=false,timeline=false){
  return <FollowUpTile key={r.item} compact={compact} timeline={timeline} searchHit={searchHit} {...{r,today,locked,selected,drag,setDrag,reset,pick,batch,toggleEvent,touchTile,mobileWeek}} quickEdit={event=>{pick('');notify('');quickEdit(event)}}/>
 }
 return <><article ref={calendarRoot} className="card route-calendar" data-route-dragging={!!drag||undefined}>
 <div className="row" style={{flexWrap:'wrap'}}><div><h3>Route Calendar</h3><p className="route-calendar-period" aria-live="polite">{month?new Date(displayedMonth).toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'}):label(days[0])+' – '+label(days[6])+', '+days[6].slice(0,4)}</p></div>
 <div className="tools" style={{flexWrap:'wrap'}}>
 <button aria-pressed={!month} disabled={locked||!month} onClick={()=>openWeek(expandedDay||month)}>Week</button>
 <button aria-pressed={!!month} disabled={locked||!!month} onClick={()=>openMonth(offset?days[3]:today)}>Month</button>
 <button disabled={locked} onClick={()=>month?openMonth(shiftMonth(month,-1),-1):jump(offset-1)}>← Previous</button>
 <button disabled={locked} onClick={()=>month?openMonth(today):openWeek(today)}>{month?'This Month':'Today'}</button>
 <button disabled={locked} onClick={()=>month?openMonth(shiftMonth(month,1),1):jump(offset+1)}>Next →</button>
 {!batch&&<button disabled={locked} onClick={()=>selectionMode(true)}>Select Events</button>}
 <button disabled={locked||!!batch} onClick={()=>{notify('');calendar.refresh();model.sync()}}>Refresh</button></div></div>
 <div className="route-calendar-search">
  <label htmlFor="route-event-search">Search Calendar Events</label>
  <div className="route-search-input">
   <input id="route-event-search" type="search" value={searchQuery} placeholder="Type to search" autoComplete="off" disabled={locked||!!batch}
    onFocus={()=>setSearchOpen(true)} onChange={e=>{setSearchQuery(e.target.value);setSearchOpen(true);setSearchHit('')}}
    onKeyDown={e=>{if(e.key==='Escape'){setSearchOpen(false);e.stopPropagation()}else if(e.key==='Enter'&&searchMatches.length){e.preventDefault();chooseSearch(searchMatches[0])}}}/>
   {searchQuery&&<button type="button" className="outline" disabled={locked||!!batch} onClick={()=>{setSearchQuery('');setSearchOpen(false);setSearchHit('')}}>Clear</button>}
  </div>
  {searchOpen&&searchQuery.trim()&&<div className="route-search-results" role="region" aria-label="Calendar search results">
   <small role="status">{searchMatches.length?searchMatches.length+' '+(searchMatches.length===1?'matching event':'matching events'):'No matching events'}</small>
   {searchMatches.map(match=><button type="button" key={match.id} disabled={locked||!!batch} onClick={()=>chooseSearch(match)}>
    <strong>{match.name}</strong><small>{full(match.date)}, {match.date.slice(0,4)}{match.time?' · '+match.time:''}{match.imported?' · Google Calendar':''}</small>
   </button>)}
  </div>}
 </div>
 {quickEvent&&<RouteEvent date={quickEvent.saved.due} event={quickEvent} model={{...model,sync:syncInPlace}} accounts={accounts}
  close={()=>quickEdit(null)} complete={r=>complete(r,true)} details={<AccountDetails r={quickEvent} reorderSchedule={model.reorderSchedule} accounts={accounts}/>} saved={()=>quickEdit(null)}/>}
 {batch&&<div className="route-batch">
  <strong aria-live="polite">{batch.size} selected</strong>
  <label>Move to <input type="date" disabled={locked} value={destination} onChange={e=>setDestination(e.target.value)}/></label>
  <button type="button" disabled={locked||!batch.size||!isFollowUpDate(destination)} onClick={()=>moveBatch(destination)}>Move Selected</button>
  <button type="button" className="outline" disabled={locked} onClick={()=>selectionMode(false)}>Cancel</button>
 </div>}
 {result&&<p role="status">{result}</p>}
 {adding&&<RouteEvent date={adding} initialTime={addingTime} model={{...model,sync:syncInPlace}} accounts={accounts} close={()=>addEvent('')} saved={()=>addEvent('')}/>}
 <details className="route-calendar-instructions"><summary>Route Calendar Instructions</summary>
  <p className="route-add-hint">{month?'Swipe left or right to change months. Tap a date to expand all events. Use + Add Event in the expanded date. '+(mobileWeek?'Tap an event to edit. Hold an event and slide to a date. Drag near the upper or lower edge to scroll.':'Drag route events between dates, or use Select Events to move several at once.')+' Hold at the left or right edge to switch months while dragging.':(mobileWeek?'Tap an event to quick edit. Hold an event and slide to another date. Drag near the upper or lower edge to scroll.':'Double-click an event to quick edit.')+' Hold a date to add an event.'} Tap an hour to add a specific-time event. Flexible stops appear in open space without an assigned time; drag one onto another to reorder. New stops sync to Google Calendar hourly.</p>
 </details>
 {((drag&&!touchPreview)||batch)&&<p className="route-add-hint route-calendar-active-hint" role="status">{drag&&month?'Hold at the left or right edge to switch months. Drop on a date to move.':drag&&!mobileWeek?(dropClock?'Drop to move to '+dropClock+' ET.':'Hold at the far left of Monday for earlier weeks or far right of Sunday for later weeks. Drop on a date to move.'):batch?'Select events, then choose a move date or drag a selected event. All selected events move to the same day.':'Drop on a date to move.'}</p>}
 {touchPreview&&<div className="route-drag-preview" aria-hidden="true" style={{left:touchPreview.x,top:touchPreview.y}}><strong>{touchPreview.name}</strong><small>{waiting&&month?(waiting<0?'Previous month…':'Next month…'):over?'Move to '+full(over)+(dropClock?' at '+dropClock+' ET':''):'Drag to a date'}</small></div>}
 {calendar.status&&<p role="status">{calendar.status}</p>}
 <p role="status">{moving?'Saving new date…':result?'':model.busy?'Loading follow-ups…':model.message}</p>
 {active&&<section ref={panel} style={{marginTop:18,padding:18,border:'1px solid var(--edge)',borderRadius:14,scrollMarginTop:90}}>
 <div style={{display:'flex',gap:16,flexWrap:'wrap',alignItems:'center'}}>
 <div style={{flex:'1 1 190px',overflowWrap:'anywhere'}}><strong>{active.name}</strong><small style={{display:'block',marginTop:5}}>{full(active.saved.due)} · {active.saved.note.split('\n')[0]}</small></div>
 {!editing&&<>
 <div className={month?"route-calendar-month-move":"route-calendar-week-move"}><QuickMoveDate key={JSON.stringify([active.item,active.saved.due,active.saved.changed])} current={active.saved.due} locked={locked} onMove={d=>drop(active,d,true)}/></div>
 {!month&&<label className="route-calendar-move-select">Move To Day
 <select aria-label="Move follow-up to day" disabled={locked} style={{width:'100%',maxWidth:'none',height:46,padding:'0 14px',borderRadius:9,fontSize:16,border:'1px solid var(--edge)',background:'var(--paper)',color:'inherit'}} value="" onChange={e=>drop(active,e.target.value)}>
 <option value="" disabled>Choose a New Date</option>
 <option value={today} disabled={active.saved.due===today}>Today · {full(today)}{active.saved.due===today?' (Current)':''}</option>
 {[0,1].map(n=><optgroup key={n} label={n?'Following Week':'Displayed Week'}>{week(today,offset+n).filter(d=>d!==today).map(d=><option key={d} value={d} disabled={active.saved.due===d}>{full(d)}{d===active.saved.due?' (Current)':''}</option>)}</optgroup>)}
 </select></label>}</>}
 <div className="tools" style={{flexWrap:'wrap',gap:8}}>
 <button disabled={model.busy} onClick={()=>edit(!editing)}>{editing?'Cancel':'Edit Event'}</button>
 {!editing&&<><button className="outline" disabled={locked} onClick={()=>remove(active)}>Remove Event</button><button className="outline" disabled={locked} onClick={()=>pick('')}>Close</button></>}
 </div></div>
 {editing&&<Action calendar key={active.item+active.saved.changed} r={activeDetails(active,keys)} model={{...model,sync:update}} accounts={accounts} Outreach={Outreach} reorder={active.index===1}/>}
 </section>}

 {month?<div className="route-month-swipe" onPointerDown={beginMonthSwipe} onPointerUp={finishMonthSwipe}
  onPointerCancel={()=>{monthSwipe.current=null}} onClickCapture={e=>{if(e.detail&&Date.now()-swipeClick.current<350){e.preventDefault();e.stopPropagation()}}}>
  {(previewMonths?[month,displayedMonth]:[month]).map(d=>{
   const retained=d!==displayedMonth
   return <div key={d} ref={retained?null:monthGrid} className="route-month-page" data-route-retained={retained||undefined} aria-hidden={retained||undefined}
    data-month-slide={!retained&&monthSlide?(monthSlide<0?'past':'future'):undefined}
    data-month-edge={!retained&&waiting?(waiting<0?'past':'future'):undefined}
    onDragOver={retained?undefined:nativeMonthOver} onDragLeave={retained?undefined:nativeMonthLeave}>
    <MonthGrid month={d} {...{today,items,locked}} events={calendar.events} expanded={d===month?expandedDay:''} expand={expandDay} searchHit={searchHit}
     {...{entry,drag,over,dragOverDay,drop,batch,openWeek,moveBatch}} leaveDay={date=>highlight(prev=>prev===date?'':prev)}
     addEvent={addEvent} toggleDay={rows=>selectBatch(prev=>prev?toggleDaySelection(prev,rows):null)}/>
   </div>
  })}
 </div>:<>
 <details style={{marginTop:8,fontSize:12}}><summary style={{cursor:'pointer'}}>Next-Step Colors</summary>
 <div style={{display:'flex',flexWrap:'wrap',gap:10,marginTop:10}}>
 {[...steps,['Google Calendar','#8b98a9']].map(([name,color])=><span key={name} style={{padding:'2px 8px',borderLeft:'4px solid '+color}}>{name}</span>)}
 </div></details>

 {route&&<section style={{border:'1px solid var(--edge)',padding:16,marginTop:14,borderRadius:12}}>
 <div className="row" style={{flexWrap:'wrap'}}><h3>Zeo Stops · {full(route.date)}</h3><button onClick={()=>show('')}>Close</button></div>
 <div style={{maxHeight:340,overflowY:'auto'}}>{[...route.stops].sort((a,b)=>Number(a.ready)-Number(b.ready)).map(x=><details key={x.id} style={{padding:'10px 0',borderTop:'1px solid var(--edge)'}}>
 <summary style={{cursor:'pointer'}}><b>{x.name}</b> · {x.ready?x.address.join(', '):addressIssue(x)}</summary>
 <p>{[...x.notes].join(' · ')}</p>
 {x.calendar?<small>Address from Google Calendar</small>:<div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{['Export-only address','City','State','ZIP Code'].map((field,i)=><label key={field} style={{flex:i===0?'2 1 200px':'1 1 110px'}}>{field}<input style={{width:'100%'}} value={(fixes[x.id]||x.address)[i]||''} onChange={e=>{const a=[...(fixes[x.id]||x.address)];a[i]=e.target.value;fix({...fixes,[x.id]:a})}}/></label>)}</div>}</details>)}</div>
 <button disabled={locked||calendar.status.startsWith('Loading')||!route.stops.some(x=>x.ready)} onClick={()=>send([route])}>Download Zeo CSV · {route.stops.filter(x=>x.ready).length} Stops</button>
 </section>}

 <div ref={weekScroller} className={mobileWeek?'route-calendar-week-scroll':undefined} role={mobileWeek?'region':undefined}
  aria-label={mobileWeek?'Swipeable calendar dates':undefined} tabIndex={mobileWeek?0:undefined}
  onTouchStart={mobileWeek?keepScroll:undefined} onWheel={mobileWeek?keepScroll:undefined}
  onKeyDown={mobileWeek?keepScroll:undefined} onPointerDown={mobileWeek?keepScroll:undefined}>
 <div className="week-days route-time-week" style={{display:'grid',gridTemplateColumns:'repeat(7,minmax(0,1fr))',gap:8}}>
 {renderedDays.map((d,i)=><section key={d} data-route-retained={i>=visibleDays.length||undefined} aria-hidden={i>=visibleDays.length||undefined}
 className={i>=visibleDays.length?undefined:previewWeeks?'route-week-enter':undefined}
 data-advancing={waiting===-1&&d===days[0]?'past':waiting===1&&d===days[6]?'future':undefined} ref={anchorDate===d?target:null} data-route-day={d} aria-label={full(d)}
 onDragOver={e=>dragOverDay(e,d)}
 onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget)){if(d===days[0]||d===days[6])stopWaiting();highlight(prev=>prev===d?'':prev)}}}
 onDrop={e=>{if(drag){e.preventDefault();drop(drag,d,false,dropHint(drag,e.target,e.clientY))}}}
 style={{outline:focus===d&&!drag?'2px solid var(--route-date-border)':over===d?'2px dashed #4285df':'none',background:over===d?'rgba(66,133,223,.13)':'transparent',padding:10,border:'1px solid var(--edge)',borderTop:'3px solid '+(d===today?'var(--route-date-border)':'var(--edge)'),borderRadius:10,minHeight:110}}>
 <DateButton className="route-calendar-date route-calendar-dayhead" disabled={locked||!!batch}
 add={()=>addEvent(d)} aria-label={'Add event for '+full(d)} aria-current={d===today?'date':undefined}><b>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i%7]} · {label(d)}</b>{d===today&&<small>Today</small>}<span aria-hidden="true">+</span></DateButton>
 {i<visibleDays.length&&<button type="button" className="outline route-week-export" style={{width:'100%',padding:'6px 4px',marginTop:6,fontSize:11,visibility:routes[i].stops.length?'visible':'hidden'}} disabled={locked||!routes[i].stops.length} onClick={()=>{show(d);pick('')}}>Zeo Export · {routes[i].stops.filter(x=>x.ready).length}{routes[i].stops.some(x=>!x.ready)&&<small style={{display:'block'}}>{routes[i].stops.filter(x=>!x.ready).length} need review</small>}</button>}
 <WeeklyTimeline rows={(i>=visibleDays.length?[drag]:current).filter(r=>r?.saved.due===d)} events={events.filter(e=>e.date===d)}
  range={mobileWeek?rangeFor((i>=visibleDays.length?[drag]:current).filter(r=>r?.saved.due===d),events.filter(e=>e.date===d)):weekRange}
  showAllDay={!mobileWeek&&events.some(e=>!importedTime(e.time))} {...{locked,batch,entry,searchHit}} addEvent={time=>addEvent(d,time)}/></section>)}
 </div>
 </div>
 {offset===0&&late.length>0&&<details style={{marginTop:18}}><summary>Overdue from Earlier Weeks ({late.length})</summary><div className="week-stops">{late.map(r=>entry(r))}</div></details>}
 </>}
 </article>
 </>
}
