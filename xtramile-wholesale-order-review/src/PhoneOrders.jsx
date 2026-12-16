import React from 'react'
import {ChevronDown,SlidersHorizontal,Plus,Search,CalendarDays} from 'lucide-react'
import {AssistedOrder} from './AccountTools.jsx'

const format=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const date=d=>d?format.format(new Date(d+'T12:00:00Z')):''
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
  <label><Search size={18}/><input type="search" aria-label="Find order" placeholder="Retailer, city, order or invoice" value={query} onChange={e=>search(e.target.value)}/></label>
  <select aria-label="Order status" value={filter} onChange={e=>choose(e.target.value)}>
   {Object.entries(filters).map(([name,test])=><option key={name} value={name}>{name==='All Orders'?'All statuses':name} ({visible.filter(test).length})</option>)}
   <option value="Archived" disabled={!archive}>Archived ({archived.length})</option>
  </select>
  <button className="outline" aria-expanded={expanded} onClick={()=>toggle(!expanded)}><SlidersHorizontal size={16}/> Filters{count?' ('+count+')':''}</button>
  {dates}
  {expanded&&children}
 </div>
}

export function OrderRow({phone,o,money,children}){
 if(!phone)return <article className="order-card">{children}</article>
 const lines=o.order_items||[]
 const cases=lines.length&&lines.every(l=>Number(l.quantity_cases)>0)?lines.reduce((n,l)=>n+Number(l.quantity_cases),0):null
 const scheduled=o.confirmed_delivery_date
 const status=/cancel|void|refund|reject/i.test(o.order_status||'')?o.order_status:o.review?'Sync review':o.late?'Overdue':o.requires_quote?'Quote':o.delivery&&!o.square_invoice_status&&!o.square_invoice_number?'Set delivery':o.square_invoice_status||o.order_status
 const environment=o.internal?'Internal':o.live?'':o.is_test||o.square_environment==='sandbox'?'Test':'Unverified'
 return <details className="phone-order">
  <summary>
   <span className="po-line"><strong>{o.account}</strong><b>{o.requires_quote?'Quote':o.subtotal==null?'Unpriced':money(o.subtotal)}</b></span>
   <span className="po-line po-meta"><span>{o.channel} · {o.city} · #{o.id.slice(0,8)}</span>{cases!=null&&<span>{cases} {cases===1?'case':'cases'}</span>}</span>
   <span className="po-date"><CalendarDays size={15}/>{scheduled?'Scheduled '+date(scheduled):o.requested_delivery_date?'Requested '+date(o.requested_delivery_date):'Ordered '+date(o.date)}</span>
   <span className="po-line po-footer"><span><em data-alert={!!(o.review||o.late||o.delivery||o.requires_quote)}>{String(status||'Unknown').replaceAll('_',' ').toLowerCase()}</em> {environment}</span><span>Details <ChevronDown size={16}/></span></span>
  </summary>
  <div className="order-card">{children}</div>
 </details>
}
