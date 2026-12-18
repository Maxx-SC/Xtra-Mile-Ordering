import React,{useEffect,useId,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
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

const monthLabel=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'})

function DateCalendar({id,label,today,selected,choose,close}){
 const dialog=useRef(null)
 const [month,setMonth]=useState(()=>utcDate((selected||today).slice(0,7)+'-01'))
 const shift=n=>new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+n,1))
 const count=new Date(shift(1).getTime()-86400000).getUTCDate()
 useEffect(()=>{
  const el=dialog.current
  el.showModal()
  el.querySelector('[aria-pressed=true], [aria-current=date]')?.focus()
  return ()=>el.close()
 },[])
 return createPortal(<dialog ref={dialog} id={id} className="follow-month" aria-label={label}
  onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}>
  <div>
   <b>{label}</b>
   <div className="month-nav">
    <button type="button" aria-label="Previous month" onClick={()=>setMonth(shift(-1))}>‹</button>
    <strong aria-live="polite">{monthLabel.format(month)}</strong>
    <button type="button" aria-label="Next month" onClick={()=>setMonth(shift(1))}>›</button>
   </div>
   <div className="month-days">
    {['Su','Mo','Tu','We','Th','Fr','Sa'].map(day=><span key={day}>{day}</span>)}
    {Array.from({length:count},(_,i)=>{
     const day=new Date(month)
     day.setUTCDate(i+1)
     const iso=isoDate(day)
     return <button type="button" key={iso} style={i===0?{gridColumnStart:month.getUTCDay()+1}:undefined}
      aria-label={fullDate.format(day)} aria-current={iso===today?'date':undefined}
      aria-pressed={iso===selected} onClick={()=>choose(iso)}>{i+1}</button>
    })}
   </div>
   <div className="month-actions">
    {selected&&<button type="button" onClick={()=>choose('')}>Clear date</button>}
    <button type="button" onClick={close}>Cancel</button>
   </div>
  </div>
 </dialog>,document.body)
}

export default function FollowUpDate({value,onChange,fieldLabel='Follow-Up Date',disabled=false}){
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
 return <div className="follow-up-date">
  <div className="follow-up-quick">
   <div className="follow-up-date-head"><div><b>{fieldLabel}</b>
    <small aria-live="polite">{selectedDate?'Selected: '+shortDate.format(utcDate(selectedDate)):value?'Choose a valid date':''}</small>
   </div><button type="button" className="outline" disabled={disabled} aria-haspopup="dialog" aria-controls={calendar?calendarId:undefined} aria-expanded={calendar} onClick={()=>showCalendar(true)}>Calendar</button></div>
   <div ref={rail} className="follow-up-date-strip" role="group" aria-label="Quick follow-up dates">
    {days.map(({dt,iso,label})=><button type="button" className="outline follow-up-date-chip" key={iso} disabled={disabled} aria-pressed={selectedDate===iso} aria-label={(label==='Today'||label==='Tomorrow'?label+', ':'')+fullDate.format(dt)} onClick={()=>onChange(iso)}>
     <small>{label}</small><b>{dt.getUTCMonth()+1}/{dt.getUTCDate()}</b>
    </button>)}
   </div>
  </div>
  {calendar&&!disabled&&<DateCalendar id={calendarId} label={fieldLabel} today={today} selected={selectedDate}
   close={()=>showCalendar(false)} choose={date=>{showCalendar(false);onChange(date)}}/>}
  <div className="follow-up-date-native">
   <label htmlFor={inputId}>{fieldLabel}</label><input id={inputId} type="date" disabled={disabled} value={selectedDate} onChange={e=>onChange(e.target.value)}/>
  </div>
 </div>
}
