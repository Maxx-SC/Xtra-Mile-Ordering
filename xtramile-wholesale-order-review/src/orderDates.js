export const periods=['All dates','Today','Tomorrow','Yesterday','This week','Next week','Last week','Last 30 days','Custom range']
export function dateBounds(period,today,from='',to=''){
  if(period==='Custom range')return [from,to]
  const base=new Date(today+'T00:00:00Z')
  const monday=-((base.getUTCDay()+6)%7)
  const offset=n=>new Date(base.getTime()+86400000*n).toISOString().slice(0,10)
  const days={
    Today:[0,0],Tomorrow:[1,1],Yesterday:[-1,-1],
    'This week':[monday,monday+6],'Next week':[monday+7,monday+13],
    'Last week':[monday-7,monday-1],'Last 30 days':[-29,0]
  }[period]
  return days?days.map(offset):['','']
}
export function matchesDate(order,basis,[from,to]){
  if(!from&&!to)return true
  const date=basis==='delivery'?(order.confirmed_delivery_date||order.requested_delivery_date):order.date
  return !!date&&(!from||date>=from)&&(!to||date<=to)
}
