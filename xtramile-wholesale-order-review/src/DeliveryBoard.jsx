import React from 'react'
import {ChevronDown,Truck} from 'lucide-react'
import {Category} from './DeskCategory.jsx'
import {casesFor,caseText,orderValue,deliveryAddress,locationLabel} from './orderPresentation.js'

const format=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const count=caseText
export function deliveryGroups(rows,today){
 const groups=new Map()
 for(const o of rows){
  const date=o.confirmed_delivery_date||''
  if(!groups.has(date))groups.set(date,{date,orders:[],cases:0})
  const group=groups.get(date)
  const cases=casesFor(o)
  group.cases=cases==null||group.cases==null?null:group.cases+cases
  group.orders.push({o,cases})
 }
 return Array.from(groups.values()).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')).map(g=>({...g,
  title:!g.date?'Needs a date':(g.date<today?'Past due · ':g.date===today?'Today · ':'')+format.format(new Date(g.date))+(g.date.slice(0,4)!==today.slice(0,4)?', '+g.date.slice(0,4):'')
 }))
}
export default function DeliveryBoard({rows,today,categories,automatic,addresses,money,children}){
 return <div className="delivery-board">{deliveryGroups(rows,today).map(({date,title,orders,cases})=>
  <section key={date}>
   <h3><span><Truck size={18}/>{title}</span><small>{orders.length} {orders.length===1?'order':'orders'}{cases!=null?' · '+count(cases):''}</small></h3>
   {orders.map(({o,cases})=>{
    const stops=o.xm_order_stops?.stops||[]
    return <article key={o.id} className="delivery-stop">
     <details><summary>
      <span><strong>{o.account}</strong><small>#{o.id.slice(0,8)}</small></span>
      <span className="stop-total"><b>{orderValue(o,money)}</b><small>{cases==null?'Check items':count(cases)}</small></span><ChevronDown size={18}/>
      <span className="stop-address">{stops.length>1?stops.length+' delivery locations':stops.length===1?[locationLabel(stops[0],o.account),deliveryAddress(stops[0])].filter(Boolean).join(' · ')||'Address unavailable':addresses.get(o.customer_id)||'Address unavailable'}</span>
      {(o.review||automatic(o)!=='Upcoming')&&<small className="stop-address">{o.review?'Check sync':o.requires_quote?'Quote needed':automatic(o)==='Past'?'Check order status':'Awaiting confirmation'}</small>}
     </summary>
     {children(o)}
     <Category desk={categories} id={'order:'+o.id} automatic={automatic(o)} label={o.account+' '+o.id.slice(0,8)}/>
     </details>
    </article>
   })}
  </section>
 )}</div>
}
