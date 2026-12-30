import React from 'react'
import {COLORS,DEFAULT_COLOR,mins,hhmm,validTiming} from './routeTiming.js'
export default function RouteTiming({value,onChange,disabled=false}){
 const update=values=>onChange({...value,...values})
 return <div className="route-time-fields">
  <label className="route-time-toggle"><input type="checkbox" checked={value.timed} disabled={disabled} onChange={e=>update({timed:e.target.checked})}/> Set Specific Time</label>
  {value.timed&&<>
   <div className="route-time-pair">
    <label>Start Time (ET)<input type="time" step="60" required disabled={disabled} value={value.start} onChange={e=>{
     const start=mins(e.target.value),end=mins(value.end),prior=mins(value.start)
     const duration=end!==null&&prior!==null&&end>prior?end-prior:60
     update({start:e.target.value,...(start!==null&&(end===null||end<=start)?{end:hhmm(Math.min(1439,start+duration))}:{})})
    }}/></label>
    <label>End Time (ET)<input type="time" step="60" required disabled={disabled} value={value.end} onChange={e=>update({end:e.target.value})}/></label>
   </div>
   <label>Event Color<select disabled={disabled} value={COLORS.some(([,color])=>color===value.color)?value.color:'custom'} onChange={e=>{if(e.target.value!=='custom')update({color:e.target.value})}}>
    {COLORS.map(([name,color])=><option key={color} value={color}>{name}</option>)}{!COLORS.some(([,color])=>color===value.color)&&<option value="custom">Custom</option>}
   </select></label>
   <div className="route-color-preview"><span style={{background: 'color-mix(in srgb, '+(value.color||DEFAULT_COLOR)+' 60%, var(--paper))'}}/> 60% Fill</div>
   {!validTiming(value)&&<small role="alert">Choose an end time after the start time on the same day.</small>}
  </>}
 </div>
}
