import React,{useEffect,useId,useRef,useState} from 'react'
import {day} from './insights.js'
import './followUpDate.css'

const shortDay=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'})
const shortDate=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const fullDate=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})
const utcDate=iso=>new Date(iso+'T12:00:00Z')
const isoDate=dt=>dt.toISOString().slice(0,10)

export default function FollowUpDate({value,onChange}){
 const [calendar,showCalendar]=useState(false)
 const today=day(Date.now()), inputId=useId(), calendarId=useId()
 const rail=useRef(null)
 const days=Array.from({length:14},(_,i)=>{
  const dt=utcDate(today)
  dt.setUTCDate(dt.getUTCDate()+i)
  return {dt,iso:isoDate(dt),label:i===0?'Today':i===1?'Tomorrow':shortDay.format(dt)}
 })
 useEffect(()=>{
  const strip=rail.current
  const selected=strip?.querySelector('[aria-pressed="true"]')
  if(!selected||!strip.clientWidth)return
  const box=selected.getBoundingClientRect(),frame=strip.getBoundingClientRect()
  if(box.right>frame.right)strip.scrollLeft+=box.right-frame.right+4
  else if(box.left<frame.left)strip.scrollLeft+=box.left-frame.left-4
 },[value])
 return <div className="follow-up-date">
  <div className="follow-up-quick">
   <div className="follow-up-date-head"><div><b>Follow-Up Date</b>
    <small aria-live="polite">{value?'Selected: '+shortDate.format(utcDate(value)):'Swipe for more dates'}</small>
   </div><button type="button" className="outline" aria-controls={calendarId} aria-expanded={calendar} onClick={()=>showCalendar(open=>!open)}>{calendar?'Hide calendar':'Calendar'}</button></div>
   <div ref={rail} className="follow-up-date-strip" role="group" aria-label="Quick follow-up dates">
    {days.map(({dt,iso,label})=><button type="button" className="outline follow-up-date-chip" key={iso} aria-pressed={value===iso} aria-label={(label==='Today'||label==='Tomorrow'?label+', ':'')+fullDate.format(dt)} onClick={()=>onChange(iso)}>
     <small>{label}</small><b>{dt.getUTCMonth()+1}/{dt.getUTCDate()}</b>
    </button>)}
   </div>
  </div>
  <div className="follow-up-date-native" id={calendarId} data-calendar-open={calendar}>
   <label htmlFor={inputId}>Follow-Up Date</label><input id={inputId} type="date" value={value} onChange={e=>onChange(e.target.value)}/>
   {value&&<button type="button" className="outline follow-up-date-clear" onClick={()=>onChange('')}>Clear date</button>}
  </div>
 </div>
}
