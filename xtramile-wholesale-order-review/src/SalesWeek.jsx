import {visits,csv,bundle,filename,download} from './visitExport.js'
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
 }).sort((a,b)=>a.saved.due.localeCompare(b.saved.due)||a.name.localeCompare(b.name))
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
function previewDetails(r,accounts,model,fixes){
 const matches=accounts.filter(c=>r.accountKey&&c.square_customer_id===r.accountKey&&c.is_test===false)
 const buyer=matches.length===1&&matches[0].approval_status==='approved'&&matches[0].user_id!==model.archiveControl?.uid?matches[0]:null
 const stop=visits([r.saved.due],[r],model.addresses,accounts,fixes)[0].stops[0]
 const address=stop?.address.filter(Boolean).join(', ')||r.city
 const contact=[buyer?.contact_name,buyer?.phone,buyer?.email].filter(Boolean).join(' · ')
 return {address,contact}
}

function AccountPreview({r,accounts,model,fixes,close}){
 const dialog=React.useRef(null)
 React.useEffect(()=>{
  const el=dialog.current
  el.showModal()
  return ()=>el.close()
 },[])
 const {address,contact}=previewDetails(r,accounts,model,fixes)
 const info=[
  ['Address',address||'Address unavailable'],
  ['Buyer',contact],
  ['Last order',r.last],
  ['Orders',Number.isFinite(r.orders)?r.orders:null],
  ['Brands',r.brands],
  ['Past due',r.overdue>0?(r.overdue/100).toLocaleString('en-US',{style:'currency',currency:'USD'}):null],
  ['Follow-up',r.saved.note],['Opportunity',r.recommendation]
 ]
 return <dialog ref={dialog} aria-labelledby="xm-account-title" onCancel={close}
  onClick={e=>{if(e.target===e.currentTarget)close()}}
  style={{width:'min(460px,92vw)',maxHeight:'82dvh',padding:0,border:'1px solid var(--edge)',background:'var(--paper)',color:'var(--ink)',borderRadius:16,boxShadow:'0 16px 70px #0004',margin:'auto',overflowY:'auto'}}>
  <div style={{padding:22,overflowWrap:'anywhere'}}>
   <div className="row"><small>Account preview · {label(r.saved.due)}</small><button type="button" className="outline" onClick={close}>Close</button></div>
   <h3 id="xm-account-title" style={{fontSize:21,margin:'16px 0'}}>{r.name}</h3>
   <dl style={{margin:0}}>{info.filter(([,v])=>v===0||Boolean(v)).map(([field,value])=>
    <div key={field} style={{display:'grid',gridTemplateColumns:'minmax(76px,27%) 1fr',gap:10,padding:'11px 0',borderTop:'1px solid var(--edge)',fontSize:14,lineHeight:1.45}}>
     <dt style={{color:'var(--muted)'}}>{field}</dt><dd style={{margin:0,whiteSpace:'pre-line'}}>{String(value)}</dd>
    </div>)}</dl>
  </div>
 </dialog>
}

export default function SalesWeek({model,accounts,Outreach}){
 const [preview,setPreview]=useState(null)
 const [offset,move]=useState(0),[selected,pick]=useState('')
 const [drag,setDrag]=useState(null),[over,highlight]=useState(''),[moving,saving]=useState(false)
 const [editing,edit]=useState(false)
 const panel=React.useRef(null)
 React.useEffect(()=>{if(selected)panel.current?.scrollIntoView({block:'center',behavior:'smooth'})},[selected])
 const locked=model.busy||moving||editing
 async function update(change){
  if(await model.sync(change)){
   edit(false);pick('')
   if(change.due)move(Math.floor((Date.parse(change.due)-Date.parse(week(day(Date.now()),0)[0]))/604800000))
  }
 }
 function remove(r){
  if(window.confirm('Remove '+r.name+' from the calendar for '+full(r.saved.due)+'? The account and saved notes will be kept.'))update(clearDate(r))
 }
 function reset(){setDrag(null);highlight('')}
 async function drop(r,d){
  reset()
  const change=reschedule(r,d,[...days,...week(today,offset+1)])
  if(locked||!change)return
  saving(true)
  try{await update(change)}finally{saving(false)}
 }
 const today=day(Date.now()),days=week(today,offset),items=plans(model.all)
 const late=items.filter(r=>r.saved.due<today&&r.saved.due<days[0])
 const current=items.filter(r=>days.includes(r.saved.due))
 const [fixes,fix]=useState({}),[review,show]=useState('')
 const calendar=useCalendarEvents()
 const events=calendar.events.filter(e=>days.includes(e.date))
 const routes=appendEvents(visits(days,current,model.addresses,accounts,fixes),events)
 const ready=routes.filter(r=>r.stops.some(x=>x.ready))
 const missing=routes.flatMap(r=>r.stops.filter(x=>!x.ready))
 const route=routes.find(r=>r.date===review)
 function send(list,weekly){
  const skipped=list.flatMap(r=>r.stops.filter(x=>!x.ready))
  if(skipped.length&&!window.confirm('Skip '+skipped.length+' stops with incomplete addresses and download the remaining stops?'))return
  if(weekly)download(bundle(list),'Xtra-Mile-Zeo-Week-'+days[0]+'.zip')
  else download(new Blob([csv(list[0])],{type:'text/csv;charset=utf-8'}),filename(list[0].date))
 }
 const active=items.find(r=>r.item===selected)
 function jump(n){show('');reset();move(n);pick('')}
 function entry(r){
  return <div key={r.item} style={{marginTop:10,border:'1px solid var(--edge)',borderRadius:9,background:'var(--paper)'}}>
  <button type="button" draggable={!locked} disabled={locked}
  onDragStart={e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','Sales follow-up');setDrag(r)}}
  onDragEnd={reset} aria-pressed={selected===r.item} onClick={()=>pick(selected===r.item?'':r.item)} style={{cursor:locked?'wait':'grab',opacity:drag?.item===r.item?0.5:1,width:'100%',display:'block',textAlign:'left',overflowWrap:'anywhere',whiteSpace:'normal',padding:10,borderRadius:'8px 8px 0 0',background:'var(--paper)',color:'inherit',border:'none',borderLeft:'4px solid '+(r.saved.due<today?'#d97722':'#4285df'),boxShadow:selected===r.item?'0 0 0 2px #4285df':'none',marginTop:0}}>
  <strong>{r.name}</strong><small style={{display:'block',marginTop:6}}>{r.saved.due<today?'Overdue · '+label(r.saved.due)+' · ':''}{r.saved.note.split('\n')[0]}</small></button>
  <button type="button" aria-haspopup="dialog" aria-label={'Preview account for '+r.name} onClick={()=>setPreview(r)}
   style={{width:'100%',minHeight:34,display:'flex',alignItems:'center',justifyContent:'center',gap:6,fontSize:12,fontWeight:600,border:0,borderTop:'1px solid var(--edge)',background:'transparent',color:'var(--ink)',borderRadius:'0 0 8px 8px',padding:'7px 3px',cursor:'pointer',whiteSpace:'normal'}}>
   <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>
   Quick Preview
  </button></div>
 }
 return <>{preview&&<AccountPreview r={preview} {...{accounts,model,fixes}} close={()=>setPreview(null)}/>}<article className="card">
 <div className="row" style={{flexWrap:'wrap'}}><h3>{label(days[0])} – {label(days[6])}, {days[6].slice(0,4)} · {current.length} Follow-Ups · {events.length} Calendar Events</h3>
 <div className="tools" style={{flexWrap:'wrap'}}><button disabled={locked} onClick={()=>jump(offset-1)}>← Previous</button><button disabled={locked} onClick={()=>jump(0)}>This Week</button><button disabled={locked} onClick={()=>jump(offset+1)}>Next →</button><button disabled={locked} onClick={()=>{calendar.refresh();model.sync()}}>Refresh</button></div></div>
 <div className="tools" style={{marginTop:14,flexWrap:'wrap'}}><button disabled={locked||calendar.status.startsWith('Loading')||!ready.length} onClick={()=>send(routes,true)}>Download Zeo Week (.zip)</button><small>{ready.length} daily files · {missing.length} stops need an address</small></div>
 {calendar.status&&<p role="status">{calendar.status}</p>}
 {route&&<section style={{border:'1px solid var(--edge)',padding:16,marginTop:14,borderRadius:12}}>
 <div className="row" style={{flexWrap:'wrap'}}><h3>Zeo Stops · {full(route.date)}</h3><button onClick={()=>show('')}>Close</button></div>
 <p>Review stops and follow-up notes before importing. Address edits apply only to exports during this calendar session.</p>
 <div style={{maxHeight:340,overflowY:'auto'}}>{route.stops.map(x=><details key={x.id} style={{padding:'10px 0',borderTop:'1px solid var(--edge)'}}>
 <summary style={{cursor:'pointer'}}><b>{x.name}</b> · {x.ready?x.address.join(', '):'Address required'}</summary>
 <p>{[...x.notes].join(' · ')}</p>
 {x.calendar?<small>Address from Google Calendar</small>:<div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{['Address','City','State','ZIP Code'].map((field,i)=><label key={field} style={{flex:i===0?'2 1 200px':'1 1 110px'}}>{field}<input style={{width:'100%'}} value={(fixes[x.id]||x.address)[i]||''} onChange={e=>{const a=[...(fixes[x.id]||x.address)];a[i]=e.target.value;fix({...fixes,[x.id]:a})}}/></label>)}</div>}</details>)}</div>
 <button disabled={locked||calendar.status.startsWith('Loading')||!route.stops.some(x=>x.ready)} onClick={()=>send([route],false)}>Download Zeo CSV · {route.stops.filter(x=>x.ready).length} Stops</button>
 </section>}
 {active&&<section ref={panel} style={{marginTop:18,padding:18,border:'1px solid var(--edge)',borderRadius:14,scrollMarginTop:90}}>
 <div style={{display:'flex',gap:16,flexWrap:'wrap',alignItems:'center'}}>
 <div style={{flex:'1 1 190px',overflowWrap:'anywhere'}}><strong>{active.name}</strong><small style={{display:'block',marginTop:5}}>{full(active.saved.due)} · {active.saved.note.split('\n')[0]}</small></div>
 {!editing&&<label style={{display:'grid',gap:6,flex:'1 1 320px',minWidth:0,fontSize:13,fontWeight:600}}>Move To Day
 <select aria-label="Move follow-up to day" disabled={locked} style={{width:'100%',maxWidth:'none',height:46,padding:'0 14px',borderRadius:9,fontSize:16,border:'1px solid var(--edge)',background:'var(--paper)',color:'inherit'}} value="" onChange={e=>drop(active,e.target.value)}>
 <option value="" disabled>Choose a new date</option>
 {[0,1].map(n=><optgroup key={n} label={n?'Following Week':'Displayed Week'}>{week(today,offset+n).map(d=><option key={d} value={d} disabled={active.saved.due===d}>{full(d)}{d===active.saved.due?' (current)':''}</option>)}</optgroup>)}
 </select></label>}
 <div className="tools" style={{flexWrap:'wrap',gap:8}}>
 <button disabled={model.busy} onClick={()=>edit(!editing)}>{editing?'Cancel':'Edit Event'}</button>
 {!editing&&<><button className="outline" disabled={locked} onClick={()=>remove(active)}>Remove Event</button><button className="outline" disabled={locked} onClick={()=>pick('')}>Close</button></>}
 </div></div>
 {editing&&<Action calendar key={active.item+active.saved.changed} r={active} model={{...model,sync:update}} accounts={accounts} Outreach={Outreach} reorder={active.index===1}/>}
 </section>}
 <p role="status">{moving?'Saving new date…':model.busy?'Loading follow-ups…':model.message}</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(136px,100%),1fr))',gap:8}}>
 {days.map((d,i)=><section key={d} aria-label={label(d)}
 onDragOver={e=>{if(drag&&!locked&&drag.saved.due!==d){e.preventDefault();e.dataTransfer.dropEffect='move';highlight(d)}}}
 onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))highlight(prev=>prev===d?'':prev)}}
 onDrop={e=>{if(drag){e.preventDefault();drop(drag,d)}}}
 style={{outline:over===d?'2px dashed #4285df':'none',background:over===d?'rgba(66,133,223,.13)':'transparent',padding:10,border:'1px solid var(--edge)',borderTop:'3px solid '+(d===today?'#4285df':'var(--edge)'),borderRadius:10,minHeight:110}}>
 <b>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]} · {label(d)}</b>{d===today&&<small style={{display:'block'}}>Today</small>}
 {!!routes[i].stops.length&&<button type="button" className="outline" style={{width:'100%',padding:'8px 4px',marginTop:10,fontSize:12}} disabled={locked} onClick={()=>{show(d);pick('')}}>Zeo Export · {routes[i].stops.length}{routes[i].stops.some(x=>!x.ready)?' ⚠':''}</button>}
 {events.filter(e=>e.date===d).map(e=><div key={e.id} style={{borderLeft:'3px solid #4285df',padding:'7px 8px',marginTop:10,overflowWrap:'anywhere'}}>
 <small>Google Calendar · {e.time}</small><strong style={{display:'block',margin:'5px 0'}}>{e.name}</strong><small>{e.address.join(', ')}</small></div>)}
 {current.filter(r=>r.saved.due===d).map(entry)}{!events.some(e=>e.date===d)&&!current.some(r=>r.saved.due===d)&&<p>—</p>}</section>)}
 </div>
 {offset===0&&late.length>0&&<details style={{marginTop:18}}><summary>Overdue From Earlier Weeks ({late.length})</summary>{late.map(entry)}</details>}
 </article>
 </>
}
