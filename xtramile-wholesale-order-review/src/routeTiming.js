// Route dates and times are local Eastern wall-clock values. Calendar visuals
// use minutes so DST, display locale and machine timezone cannot shift a slot.
export const COLORS=[['Blue','#2f6fcf'],['Teal','#0d8679'],['Purple','#7957c4'],['Orange','#c46c1c'],['Rose','#bf467e'],['Green','#368645'],['Slate','#64748b']]
export const DEFAULT_COLOR=COLORS[0][1]
export const MINUTES_PER_HOUR=60
export const SLOT_PX=84
export const mins=value=>typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):null
export const hhmm=minute=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')
export const validColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)
export function nativeTime(saved){
 const start=mins(saved?.start_time),end=mins(saved?.end_time)
 return start!==null&&end!==null&&end>start?{start,end,color:validColor(saved.color)?saved.color:DEFAULT_COLOR}:null
}
export function timeLabel(minute){
 const h=Math.floor(minute/60)%24,m=minute%60
 return (h%12||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'AM':'PM')
}
export const rangeLabel=t=>timeLabel(t.start)+' – '+timeLabel(t.end)
export function initialTiming(saved,slot=''){
 const native=nativeTime(saved)
 const start=mins(slot)
 return native?{timed:true,start:hhmm(native.start),end:hhmm(native.end),color:native.color}:start!==null?{timed:false,start:slot,end:hhmm(Math.min(start+60,1439)),color:DEFAULT_COLOR}:{timed:false,start:'09:00',end:'10:00',color:DEFAULT_COLOR}
}
export const validTiming=t=>!t.timed||(mins(t.start)!==null&&mins(t.end)!==null&&mins(t.end)>mins(t.start)&&validColor(t.color))
export function timingPayload(t,saved){
 // Omit fields on an existing unchanged all-day event, so other edits retain
 // the original record (including older client compatibility).
 if(!t.timed&&!nativeTime(saved))return {}
 return t.timed?{start_time:t.start,end_time:t.end,color:t.color,...(!nativeTime(saved)?{position:null}:{})}:{start_time:null,end_time:null,color:null,position:null}
}
export function timingChanged(t,saved){
 const previous=nativeTime(saved)
 return t.timed?(!previous||mins(t.start)!==previous.start||mins(t.end)!==previous.end||t.color!==previous.color):!!previous
}
// The existing imported feed contains a local time range, often "5:00–6:00 AM ET".
function parsePart(value){
 const m=value.trim().match(/^(\d{1,2}):([0-5]\d)\s*(AM|PM)?$/i)
 if(!m)return null
 const h=Number(m[1]),ap=m[3]?.toUpperCase()
 if(ap?(h<1||h>12):h>23)return null
 return {h,m:Number(m[2]),ap}
}
const partMins=(p,ap=p.ap)=>ap?(p.h%12+(ap==='PM'?12:0))*60+p.m:p.h*60+p.m
export function importedTime(value){
 if(typeof value!=='string'||/^all day$/i.test(value.trim()))return null
 const [a,b,...extra]=value.trim().replace(/\s*(?:ET|EST|EDT)$/i,'').split(/\s*[–—-]\s*/)
 if(extra.length)return null
 const first=parsePart(a||''),last=parsePart(b||'')
 if(!first)return null
 if(!last){
  const start=partMins(first)
  return start<1440?{start,end:Math.min(start+30,1440),unknown:true,color:'#8b98a9'}:null
 }
 const shared=first.ap||last.ap
 let start=partMins(first,first.ap||shared),end=partMins(last,last.ap||shared)
 if(end<=start&&shared&&(!first.ap||!last.ap)){
  const flip=shared==='AM'?'PM':'AM'
  if(!first.ap)start=partMins(first,flip)
  else end=partMins(last,flip)
 }
 if(end<=start)return {start,end:Math.min(start+30,1440),unknown:true,color:'#8b98a9'}
 return {start,end,color:'#8b98a9'}
}
export function creationRank(r){
 const pos=r.saved?.position
 if(pos!==null&&pos!==undefined&&Number.isFinite(Number(pos)))return Number(pos)
 const date=Date.parse(r.saved?.created_at||r.saved?.changed||'')
 return Number.isFinite(date)?date:0
}
export const compareFlexible=(a,b)=>creationRank(a)-creationRank(b)||String(a.saved?.created_at||'').localeCompare(String(b.saved?.created_at||''))||String(a.item).localeCompare(String(b.item))
export function compareScheduled(a,b){
 const ta=nativeTime(a.saved),tb=nativeTime(b.saved)
 if(ta&&tb)return ta.start-tb.start||ta.end-tb.end||compareFlexible(a,b)
 if(ta||tb)return ta?-1:1
 return compareFlexible(a,b)
}
export function positionBefore(rows,source,target){
 const sorted=rows.filter(r=>r.item!==source.item&&!nativeTime(r.saved)).sort(compareFlexible)
 const i=sorted.findIndex(r=>r.item===target.item)
 if(i<0)return null
 const after=creationRank(sorted[i])
 const before=i?creationRank(sorted[i-1]):after-2
 return before<after?(before+after)/2:after-.5
}
export function rangeFor(rows=[],events=[]){
 const times=[...rows.map(r=>nativeTime(r.saved)),...events.map(e=>importedTime(e.time))].filter(Boolean)
 return {start:Math.min(480,...times.map(t=>Math.floor(t.start/60)*60)),end:Math.max(1080,...times.map(t=>Math.ceil(t.end/60)*60))}
}
export function moveTimed(saved,start){
 const time=nativeTime(saved)
 if(!time||!Number.isFinite(start))return null
 const duration=time.end-time.start
 const next=Math.max(0,Math.min(Math.round(start/15)*15,1439-duration))
 return {start_time:hhmm(next),end_time:hhmm(next+duration)}
}
// Timed appointments overlap in side-by-side lanes, not on top of one another.
// Flexible stops are packed in creation order into visually free gaps; they
// never receive a saved time. Excess remains in a clearly labeled overflow list.
export function layoutDay(rows,events,range){
 const fixed=[...rows.flatMap(r=>{const t=nativeTime(r.saved);return t?[{r,...t}]:[]}),...events.flatMap(e=>{const t=importedTime(e.time);return t?[{e,...t}]:[]})].sort((a,b)=>a.start-b.start||b.end-a.end)
 let cluster=[],laneEnds=[],clusterEnd=0
 function finish(){for(const x of cluster)x.lanes=laneEnds.length;cluster=[];laneEnds=[]}
 for(const f of fixed){
  if(cluster.length&&f.start>=clusterEnd)finish()
  let lane=laneEnds.findIndex(end=>end<=f.start)
  if(lane<0)lane=laneEnds.length
  laneEnds[lane]=f.end;f.lane=lane;cluster.push(f);clusterEnd=Math.max(clusterEnd,f.end)
 }
 finish()
 const flexible=rows.filter(r=>!nativeTime(r.saved)).sort(compareFlexible)
 const free=[],overflow=[]
 const gaps=[]
 let cursor=range.start
 for(const f of fixed){if(f.start>cursor)gaps.push([cursor,f.start]);cursor=Math.max(cursor,f.end)}
 if(cursor<range.end)gaps.push([cursor,range.end])
 // 30 minutes is only a visual card footprint, not an appointment.
 let index=0
 for(const [first,last] of gaps){
  for(let t=first;t+30<=last&&index<flexible.length;t+=30)free.push({r:flexible[index++],start:t,end:t+30})
 }
 overflow.push(...flexible.slice(index))
 return {fixed,free,overflow,allDay:events.filter(e=>!importedTime(e.time))}
}
