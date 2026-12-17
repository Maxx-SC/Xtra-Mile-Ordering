import React,{useEffect,useId,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import {reviewDays,reviewWeek} from './reviewDates.js'
import './followUpDate.css'

const easternDate=new Intl.DateTimeFormat('en-US',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/New_York'})
const shortDay=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'})
const shortDate=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const fullDate=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})
const utcDate=iso=>new Date(iso+'T12:00:00Z')
const isoDate=dt=>dt.toISOString().slice(0,10)
const businessToday=()=>{
 const parts=Object.fromEntries(easternDate.formatToParts(Date.now()).map(({type,value})=>[type,value]))
 return [parts.year,parts.month,parts.day].join('-')
}
export function isFollowUpDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false
 const date=utcDate(value)
 return Number.isFinite(date.getTime())&&isoDate(date)===value
}

const weekLabel=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
function ReviewSlider({today,selected,onChange,disabled}){
 const [week,setWeek]=useState(()=>reviewWeek(today,selected))
 useEffect(()=>setWeek(reviewWeek(today,selected)),[today,selected])
 const dates=reviewDays(today,week)
 const label=weekLabel.formatRange(utcDate(dates[0]),utcDate(dates[6]))
 return <div className="review-slider" role="group" aria-label="Follow-up date shortcuts">
  <div className="review-week-nav">
   <button type="button" className="outline" aria-label="Previous week" disabled={disabled||dates[0]<='0001-01-07'} onClick={()=>setWeek(w=>w-1)}><ChevronLeft size={17}/></button>
   <strong aria-live="polite">{label}</strong>
   <button type="button" className="outline" aria-label="Next week" disabled={disabled||dates[6]>="9999-12-25"} onClick={()=>setWeek(w=>w+1)}><ChevronRight size={17}/></button>
  </div>
  <div className="review-days" key={dates[0]}>
   {dates.map(iso=>{
    const dt=utcDate(iso)
    return <button type="button" className="outline" key={iso} aria-label={fullDate.format(dt)} aria-pressed={selected===iso} aria-current={iso===today?'date':undefined} disabled={disabled} onClick={()=>onChange(iso)}>
     <small>{shortDay.format(dt)}</small><b>{dt.getUTCDate()}</b>
    </button>
   })}
  </div>
  <button type="button" className="review-today" disabled={disabled} onClick={()=>{setWeek(0);onChange(today)}}>Today</button>
 </div>
}

export default function FollowUpDate({value,onChange,fieldLabel='Follow-Up Date',disabled=false,desktopSlider=false,mobileQuick=true}){
 const [calendar,showCalendar]=useState(false)
 const today=businessToday(), inputId=useId(), calendarId=useId()
 const selectedDate=isFollowUpDate(value)?value:''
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
 return <div className="follow-up-date" data-mobile-quick={mobileQuick}>
  {desktopSlider&&<ReviewSlider today={today} selected={selectedDate} onChange={onChange} disabled={disabled}/>}
  <div className="follow-up-quick">
   <div className="follow-up-date-head"><div><b>{fieldLabel}</b>
    <small aria-live="polite">{selectedDate?'Selected: '+shortDate.format(utcDate(selectedDate)):value?'Choose a valid date':''}</small>
   </div><button type="button" className="outline" disabled={disabled} aria-controls={calendarId} aria-expanded={calendar} onClick={()=>showCalendar(open=>!open)}>{calendar?'Hide calendar':'Calendar'}</button></div>
   <div ref={rail} className="follow-up-date-strip" role="group" aria-label="Quick follow-up dates">
    {days.map(({dt,iso,label})=><button type="button" className="outline follow-up-date-chip" key={iso} disabled={disabled} aria-pressed={selectedDate===iso} aria-label={(label==='Today'||label==='Tomorrow'?label+', ':'')+fullDate.format(dt)} onClick={()=>onChange(iso)}>
     <small>{label}</small><b>{dt.getUTCMonth()+1}/{dt.getUTCDate()}</b>
    </button>)}
   </div>
  </div>
  <div className="follow-up-date-native" id={calendarId} data-calendar-open={calendar}>
   <label htmlFor={inputId}>{fieldLabel}</label><input id={inputId} type="date" disabled={disabled} value={selectedDate} onChange={e=>onChange(e.target.value)}/>
   {value&&<button type="button" className="outline follow-up-date-clear" disabled={disabled} onClick={()=>onChange('')}>Clear date</button>}
  </div>
 </div>
}
