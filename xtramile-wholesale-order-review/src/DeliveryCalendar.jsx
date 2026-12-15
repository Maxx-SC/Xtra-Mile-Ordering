import {route} from './partnerFlow.js'
import React,{useRef,useState} from 'react'
import {CalendarDays,ChevronLeft,ChevronRight} from 'lucide-react'
import './deliveryCalendar.css'

const eastern=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
const dayName=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',dateStyle:'full'})
const monthName=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',year:'numeric',month:'long'})
const iso=d=>d.toISOString().slice(0,10)
const parse=s=>new Date(s+'T00:00:00Z')

export function deliveryDay(value,today=eastern.format(new Date())){
 const d=parse(value)
 return value>=today && [3,4].includes(d.getUTCDay()) && iso(d)===value
}

export default function DeliveryCalendar({value,onChange,local=false}){
 const today=local?route().wed:eastern.format(new Date())
 const [month,setMonth]=useState(()=>(value||today).slice(0,7))
 const [weeks,extend]=useState(12)
 const choices=React.useMemo(()=>{
  const start=parse(today)
  const dates=[]
  for(let i=0;i<weeks*7;i++){
   const d=new Date(start.getTime()+i*86400000)
   if([3,4].includes(d.getUTCDay()))dates.push(iso(d))
  }
  return dates
 },[today,weeks])
 const panel=useRef(null)
 const first=parse(month+'-01')
 const day=n=>new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),n))
 const count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
 function choose(next){
  if(next&&!deliveryDay(next,today))return
  onChange(next)
  panel.current.open=false
  panel.current.querySelector('summary').focus()
 }
 return <div className="deliveryCalendar">
  <strong>Requested delivery date (optional)</strong>
  <select className="xm-date-select" aria-label="Requested delivery date (optional)" value={value}
   onChange={e=>{
    const next=e.target.value
    if(next==='later'){extend(n=>n+12);return}
    if(!next||deliveryDay(next,today))onChange(next)
   }}>
   <option value="">No date requested</option>
   {value&&!choices.includes(value)&&<option value={value} disabled={!deliveryDay(value,today)}>{dayName.format(parse(value))}{value<today?' · Closed':''}</option>}
   {choices.map(d=><option key={d} value={d}>{dayName.format(parse(d))}</option>)}
   <option value="later">Show 12 more weeks…</option>
  </select>
  <details ref={panel} onKeyDown={e=>{
   if(e.key==='Escape'){panel.current.open=false;panel.current.querySelector('summary').focus()}
  }} onToggle={e=>{if(e.currentTarget.open)setMonth((value&&value>=today?value:today).slice(0,7))}}>
   <summary aria-label={'Requested delivery date, '+(value?dayName.format(parse(value)):'Choose a date')}>
    <CalendarDays size={18}/>{value?dayName.format(parse(value)):'Choose a date'}
   </summary>
   <div className="deliveryMonth">
    <button type="button" aria-label="Previous month" disabled={month<=today.slice(0,7)} onClick={()=>setMonth(iso(day(0)).slice(0,7))}><ChevronLeft size={18}/></button>
    <strong aria-live="polite">{monthName.format(first)}</strong>
    <button type="button" aria-label="Next month" onClick={()=>setMonth(iso(day(count+1)).slice(0,7))}><ChevronRight size={18}/></button>
   </div>
   <div className="deliveryDays">
    {['Su','Mo','Tu','We','Th','Fr','Sa'].map(s=><span key={s}>{s}</span>)}
    {Array.from({length:count},(_,i)=>{
     const d=day(i+1),key=iso(d)
     return <button key={key} type="button" style={i===0?{gridColumnStart:first.getUTCDay()+1}:undefined}
      aria-label={dayName.format(d)} aria-pressed={key===value} disabled={!deliveryDay(key,today)}
      onClick={()=>choose(key)}>{i+1}</button>
    })}
   </div>
   {value&&<button type="button" onClick={()=>choose('')}>Clear date</button>}
  </details>
  <small>Choose a Wednesday or Thursday. Xtra-Mile will confirm your delivery date.</small>
 </div>
}
