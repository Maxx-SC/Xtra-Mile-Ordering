import React from 'react'
import {layoutDay,hhmm,timeLabel,rangeLabel,SLOT_PX} from './routeTiming.js'

export default function WeeklyTimeline({rows,events,range,locked,batch,entry,addEvent,searchHit,armed,showAllDay=false}){
 const {fixed,free,overflow,allDay}=layoutDay(rows,events,range)
 const slots=Array.from({length:Math.ceil((range.end-range.start)/60)},(_,i)=>range.start+i*60)
 const top=minute=>(minute-range.start)/60*SLOT_PX
 const height=(start,end)=>(end-start)/60*SLOT_PX
 function readOnly(e,clock){
  const id='google:'+e.id
  return <div className={'route-time-external'+(clock?' route-time-external-fixed':'')} data-route-event-id={id} data-route-search-hit={searchHit===id||undefined} tabIndex={-1}
   title={e.name+' · '+e.time+(clock?.unknown?' · End time unavailable':'')+' · Google Calendar (read only)'}
   style={clock?{background:'color-mix(in srgb,#8b98a9 60%,var(--paper))'}:undefined}>
   {clock&&<small className="route-tile-clock">{clock.unknown?timeLabel(clock.start)+' · End unknown':rangeLabel(clock)}</small>}
   <strong>{e.name}</strong>
  </div>
 }
 return <div className="route-timeline-day">
  {(showAllDay||!!allDay.length)&&<div className="route-timeline-all-day"><small>{allDay.length?'All-Day Google Calendar':' '}</small>{allDay.map(e=><React.Fragment key={e.id}>{readOnly(e)}</React.Fragment>)}</div>}
  <div className="route-clock-grid">
   <div className="route-hour-rail" aria-hidden="true">
    {slots.map(m=><span key={m} className="route-hour-label" style={{top:top(m)}}>{timeLabel(m).replace(':00','')}</span>)}
   </div>
  <div className="route-timeline" data-route-timeline="true" data-start-minute={range.start} data-end-minute={range.end}
   style={{height:height(range.start,range.end)}}>
   {slots.map(m=><button key={m} type="button" className="route-time-slot" disabled={locked||!!batch}
    style={{top:top(m),height:height(m,Math.min(m+60,range.end))}} aria-label={armed?'Move event to '+timeLabel(m):'Add event (suggested '+timeLabel(m)+')'} title={armed?'Move Event':'Add Event'} onClick={()=>addEvent(hhmm(m))}>
    <i aria-hidden="true">+</i>
   </button>)}
   <div className="route-timeline-lanes">
    {fixed.map(f=><div key={f.r?.item||'google:'+f.e.id} className="route-timeline-fixed" style={{top:top(f.start),height:height(f.start,f.end),left:(100*f.lane/f.lanes)+'%',width:(100/f.lanes)+'%'}}>
     {f.r?entry(f.r,false,true):readOnly(f.e,f)}
    </div>)}
    {free.map(f=><div key={f.r.item} data-route-flex-item={f.r.item} className="route-timeline-flex" style={{top:top(f.start),height:height(f.start,f.end)}}>{entry(f.r,false,true)}</div>)}
   </div>
  </div>
  </div>
  {!!overflow.length&&<div className="route-timeline-overflow"><small>More Flexible Stops</small>{overflow.map(r=><div key={r.item} data-route-flex-item={r.item}>{entry(r,false,false)}</div>)}</div>}
 </div>
}
