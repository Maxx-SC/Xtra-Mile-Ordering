import React,{useState} from 'react'
import {day} from './insights.js'
import {Action} from './Priorities.jsx'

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
export default function SalesWeek({model,accounts,Outreach}){
 const [offset,move]=useState(0),[selected,pick]=useState('')
 const today=day(Date.now()),days=week(today,offset),items=plans(model.all)
 const late=items.filter(r=>r.saved.due<today&&r.saved.due<days[0])
 const current=items.filter(r=>days.includes(r.saved.due))
 const active=items.find(r=>r.item===selected)
 function jump(n){move(n);pick('')}
 function entry(r){
  return <button type="button" key={r.item} aria-pressed={selected===r.item} onClick={()=>pick(r.item)} style={{width:'100%',display:'block',textAlign:'left',overflowWrap:'anywhere',whiteSpace:'normal',padding:10,borderRadius:8,background:'var(--paper)',color:'inherit',border:'1px solid var(--edge)',borderLeft:'4px solid '+(r.saved.due<today?'#d97722':'#4285df'),boxShadow:selected===r.item?'0 0 0 2px #4285df':'none',marginTop:10}}>
  <strong>{r.name}</strong><small style={{display:'block',marginTop:6}}>{r.saved.due<today?'Overdue · '+label(r.saved.due)+' · ':''}{r.saved.note.split('\n')[0]}</small></button>
 }
 return <><article className="card">
 <div className="row" style={{flexWrap:'wrap'}}><h3>{label(days[0])} – {label(days[6])}, {days[6].slice(0,4)} · {current.length} Follow-Ups</h3>
 <div className="tools" style={{flexWrap:'wrap'}}><button onClick={()=>jump(offset-1)}>← Previous</button><button onClick={()=>jump(0)}>This Week</button><button onClick={()=>jump(offset+1)}>Next →</button><button disabled={model.busy} onClick={()=>model.sync()}>Refresh</button></div></div>
 <p role="status">{model.busy?'Loading follow-ups…':model.message}</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(136px,100%),1fr))',gap:8}}>
 {days.map((d,i)=><section key={d} style={{padding:10,border:'1px solid var(--edge)',borderTop:'3px solid '+(d===today?'#4285df':'var(--edge)'),borderRadius:10,minHeight:110}}>
 <b>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]} · {label(d)}</b>{d===today&&<small style={{display:'block'}}>Today</small>}
 {current.filter(r=>r.saved.due===d).map(entry)}{!current.some(r=>r.saved.due===d)&&<p>—</p>}</section>)}
 </div>
 {offset===0&&late.length>0&&<details style={{marginTop:18}}><summary>Overdue From Earlier Weeks ({late.length})</summary>{late.map(entry)}</details>}
 </article>
 {active&&<article className="card detail" style={{marginTop:16}}><h3>{active.name}</h3><p>{active.city} · {active.saved.due}</p><Action key={active.item+active.saved.changed} r={active} model={model} accounts={accounts} Outreach={Outreach} reorder={active.index===1}/></article>}</>
}
