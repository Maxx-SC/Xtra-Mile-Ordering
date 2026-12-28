// Dates are business-day ISO strings; UTC arithmetic avoids local DST shifts.
export function shiftMonth(date,n=0){
 const d=new Date(date.slice(0,7)+'-01T12:00:00Z')
 d.setUTCMonth(d.getUTCMonth()+n)
 return d.toISOString().slice(0,10)
}
export function monthWeeks(month){
 const start=new Date(month+'T12:00:00Z')
 const count=Math.round((Date.parse(shiftMonth(month,1))-Date.parse(month))/86400000)
 const dates=[...Array((start.getUTCDay()+6)%7).fill(null),...Array.from({length:count},(_,i)=>month.slice(0,8)+String(i+1).padStart(2,'0'))]
 while(dates.length%7)dates.push(null)
 return Array.from({length:dates.length/7},(_,i)=>dates.slice(i*7,i*7+7))
}
export function monthSchedule(month,items,events){
 const schedule=new Map(monthWeeks(month).flat().filter(Boolean).map(d=>[d,{items:[],events:[]}]))
 for(const item of items)schedule.get(item.saved.due)?.items.push(item)
 for(const event of events)schedule.get(event.date)?.events.push(event)
 return schedule
}
// Preserve captured versions for earlier selections; the server verifies them before any write.
export function toggleDaySelection(selection,items){
 const next=new Map(selection)
 const all=items.length>0&&items.every(r=>next.has(r.item))
 for(const r of items){
  if(all)next.delete(r.item)
  else if(!next.has(r.item))next.set(r.item,r.saved.changed)
 }
 return next
}
