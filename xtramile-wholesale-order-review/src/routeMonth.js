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

// Search the full loaded calendar, not only the currently displayed week or month.
// Rank title matches above note/address matches and prefer the nearest scheduled date.
const searchText=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export function searchCalendarEvents(query,items,events,today){
 const term=searchText(query)
 if(!term)return []
 const tokens=term.split(' ')
 const dateScore=date=>Math.abs(Date.parse(date+'T12:00:00Z')-Date.parse(today+'T12:00:00Z'))
 const candidates=[
  ...items.filter(r=>!r.hidden&&r.saved?.stage==='planned'&&r.saved.due).map(r=>({
   id:r.item,date:r.saved.due,name:r.name,time:r.saved.start_time||'',detail:[r.saved.note,r.city].filter(Boolean).join(' · '),imported:false
  })),
  ...events.map(e=>({id:'google:'+e.id,date:e.date,name:e.name,time:e.time||'',detail:e.address?.join(', ')||'',imported:true}))
 ]
 const seen=new Set()
 return candidates.flatMap(r=>{
  if(seen.has(r.id)||!r.date||!Number.isFinite(Date.parse(r.date+'T12:00:00Z')))return []
  seen.add(r.id)
  const name=searchText(r.name),all=searchText([r.name,r.detail,r.date,r.time].join(' '))
  if(!tokens.every(t=>all.includes(t)))return []
  const rank=name===term?0:name.startsWith(term)?1:name.includes(term)?2:tokens.every(t=>name.includes(t))?3:4
  return [{...r,rank}]
 }).sort((a,b)=>a.rank-b.rank||dateScore(a.date)-dateScore(b.date)||
  Number(a.date<today)-Number(b.date<today)||a.date.localeCompare(b.date)||
  a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
}
