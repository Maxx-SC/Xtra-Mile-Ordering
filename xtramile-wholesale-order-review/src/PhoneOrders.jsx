import React from 'react'
import {ChevronDown,SlidersHorizontal,Plus,Search,CalendarDays} from 'lucide-react'
import {AssistedOrder} from './AccountTools.jsx'

import {casesFor,caseText,orderValue,environmentLabel,displayDate as date} from './orderPresentation.js'
export function PhoneCreate({customers,products,money,refresh}){
 const [started,start]=React.useState(false)
 return <details className="phone-create" onToggle={e=>{if(e.currentTarget.open)start(true)}}>
  <summary><Plus size={19}/> New order</summary>
  {started&&<AssistedOrder customers={customers.filter(c=>!c.archive)} {...{products,money,refresh}} compact/>}
 </details>
}

export function PhoneFilters({query,search,filter,choose,visible,archived,archive,filters,city,dates,children}){
 const [expanded,toggle]=React.useState(false)
 const count=city?1:0
 return <div className="phone-filters">
  <label><Search size={18}/><input type="search" aria-label="Find order" placeholder="Business, city, order or invoice" value={query} onChange={e=>search(e.target.value)}/></label>
  <select aria-label="Order status" value={filter} onChange={e=>choose(e.target.value)}>
   {Object.entries(filters).map(([name,test])=><option key={name} value={name}>{name==='All Orders'?'All statuses':name} ({visible.filter(test).length})</option>)}
   <option value="Archived" disabled={!archive}>Archived ({archived.length})</option>
  </select>
  <button className="outline" aria-expanded={expanded} onClick={()=>toggle(!expanded)}><SlidersHorizontal size={16}/> Filters{count?' ('+count+')':''}</button>
  {dates}
  {expanded&&children}
 </div>
}

export function OrderRow({phone,o,money,stage,children}){
 if(!phone)return <article className="order-card">{children}</article>
 const cases=casesFor(o)
 const scheduled=o.confirmed_delivery_date
 const status=/cancel|void|refund|reject/i.test(o.order_status||'')?o.order_status:o.review?'Sync review':o.late?'Overdue':stage==='Scheduled'&&scheduled?'':stage
 const environment=environmentLabel(o)
 return <details className="phone-order">
  <summary>
   <span className="po-line"><strong>{o.account}</strong><b>{orderValue(o,money)}</b></span>
   <span className="po-line po-meta"><span>{o.channel} · {o.city} · #{o.id.slice(0,8)}</span>{cases!=null&&<span>{caseText(cases)}</span>}</span>
   <span className="po-date"><CalendarDays size={15}/>{scheduled?'Scheduled '+date(scheduled):o.requested_delivery_date?'Requested '+date(o.requested_delivery_date):'Ordered '+date(o.date)}</span>
   <span className="po-line po-footer"><span>{status&&<em data-alert={!!(o.review||o.late||o.delivery||o.requires_quote)}>{String(status).replaceAll('_',' ').toLowerCase()}</em>} {environment}</span><span aria-label="Order details"><ChevronDown size={16}/></span></span>
  </summary>
  <div className="order-card">{children}</div>
 </details>
}
