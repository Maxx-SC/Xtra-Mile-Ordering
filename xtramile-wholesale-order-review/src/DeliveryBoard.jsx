import React from 'react'
import {ChevronDown,Truck} from 'lucide-react'
import {Category} from './DeskCategory.jsx'

const format=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const count=n=>n+' '+(n===1?'case':'cases')
export function deliveryGroups(rows,today){
 const groups=new Map()
 for(const o of rows){
  const date=o.confirmed_delivery_date||''
  if(!groups.has(date))groups.set(date,{date,orders:[],cases:0})
  const group=groups.get(date)
  const lines=o.order_items||[]
  const cases=lines.length&&lines.every(l=>Number(l.quantity_cases)>0)?lines.reduce((n,l)=>n+Number(l.quantity_cases),0):null
  group.cases=cases==null||group.cases==null?null:group.cases+cases
  group.orders.push({o,cases})
 }
 return Array.from(groups.values()).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')).map(g=>({...g,
  title:!g.date?'Needs a date':(g.date<today?'Past due · ':g.date===today?'Today · ':'')+format.format(new Date(g.date))+(g.date.slice(0,4)!==today.slice(0,4)?', '+g.date.slice(0,4):'')
 }))
}
export default function DeliveryBoard({rows,today,categories,automatic,addresses,children}){
 return <div className="delivery-board">{deliveryGroups(rows,today).map(({date,title,orders,cases})=>
  <section key={date}>
   <h3><span><Truck size={18}/>{title}</span><small>{orders.length} {orders.length===1?'order':'orders'}{cases!=null?' · '+count(cases):''}</small></h3>
   {orders.map(({o,cases})=>{
    const stops=o.xm_order_stops?.stops||[]
    return <article key={o.id} className="delivery-stop">
     <details><summary>
      <span><strong>{o.account}</strong><small>{o.city} · #{o.id.slice(0,8)}</small></span>
      <b>{cases==null?'Check items':count(cases)}</b><ChevronDown size={18}/>
      <span className="stop-address">{stops.length?stops.map(s=><span key={s.id}>{[s.name,s.address,s.city].filter(Boolean).join(' · ')} {s.qty&&' · '+count(Object.values(s.qty).reduce((a,b)=>a+Number(b),0))}</span>):addresses.get(o.customer_id)||'Address unavailable'}</span>
      {(o.review||automatic(o)!=='Upcoming')&&<small className="stop-address">{o.review?'Check sync':o.requires_quote?'Quote needed':automatic(o)==='Past'?'Check order status':'Awaiting confirmation'}</small>}
     </summary>
     {children(o)}
     </details>
     <Category desk={categories} id={'order:'+o.id} automatic={automatic(o)} label={o.account+' '+o.id.slice(0,8)}/>
    </article>
   })}
  </section>
 )}</div>
}
