const dayMs=86400000
const asTime=iso=>Date.parse(iso+'T12:00:00Z')
export function reviewWeek(today,selected){
 return selected?Math.floor((asTime(selected)-asTime(today))/(7*dayMs)):0
}
export function reviewDays(today,week){
 const start=asTime(today)+week*7*dayMs
 return Array.from({length:7},(_,i)=>new Date(start+i*dayMs).toISOString().slice(0,10))
}
