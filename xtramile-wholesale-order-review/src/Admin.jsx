import Workspace from './Workspace.jsx'
import React,{useState} from 'react'
import {day,classify,summarize} from './insights.js'
import './admin.css'

export default function Admin({archiveControl,refresh,customers,orders,money,confirmDelivery,busy,deliveryDates,setDeliveryDates,children}){
  const [query,search]=useState('')
  const [filter,choose]=useState('All Orders')
  const [group,groupBy]=useState('Account')
  const [from,start]=useState('')
  const [to,end]=useState('')
  const today=day(Date.now())
  const names=new Map(customers.map(c=>[c.id,c.business_name]))
  const rows=orders.map(o=>({...o,...classify({...o,internal:names.get(o.customer_id)?.trim().toLowerCase()==='xtra-mile internal validation'},today),date:day(o.created_at),account:names.get(o.customer_id)||o.customer_id||'Unknown retailer'}))
    .filter(o=>(!from||o.date>=from)&&(!to||o.date<=to)&&[o.account,o.id,o.square_invoice_number].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const filters={'All Orders':()=>true,'Set Delivery':o=>o.delivery,'Quotes':o=>o.requires_quote,'Sync Review':o=>o.review,'Overdue':o=>o.late,'Drafts':o=>o.square_invoice_status==='DRAFT'}
  const shown=rows.filter(filters[filter])
  const report=summarize(shown,group)
  return <Workspace archiveControl={archiveControl} orders={orders} accounts={customers} refresh={refresh}><>
    <div className="xmbar">
      <input type="search" aria-label="Find order" placeholder="Retailer, order or invoice" value={query} onChange={e=>search(e.target.value)}/>
      <label>From <input type="date" value={from} onChange={e=>start(e.target.value)}/></label>
      <label>Through <input type="date" value={to} min={from} onChange={e=>end(e.target.value)}/></label>
      <button className="outline" onClick={()=>{start('');end('');search('');choose('All Orders')}}>Reset</button>
    </div>
    {from&&to&&from>to&&<p role="alert">Choose an end date on or after the start date.</p>}
    <div className="xmbar">{Object.entries(filters).map(([label,test])=><button key={label} aria-pressed={filter===label} onClick={()=>choose(label)}>{label} · {rows.filter(test).length}</button>)}</div>
    <p className="muted">Latest {orders.length} wholesale orders · Created dates in Eastern time · Square status as recorded in Supabase</p>
    <div className="stats">{[['Order Value',money(report.cents/100)],['Priced Orders',report.count],['Cases',report.cases]].map(([label,n])=><div key={label}><strong>{n}</strong><span>{label}</span></div>)}</div>
    <p>Production order subtotals before payments and refunds. Quotes, canceled orders, test orders, internal validation and unverified environments excluded.</p>
    {!!report.missing&&<p role="alert">{report.missing} orders lack matching line totals and are excluded from case, brand and SKU figures.</p>}
    <div className="section-head"><h3>Top Five By Order Value</h3><select aria-label="Group by" value={group} onChange={e=>groupBy(e.target.value)}>{['Account','Brand','SKU'].map(g=><option key={g}>{g}</option>)}</select></div>
    {report.ranking.slice(0,5).map(({name,value},i)=><div className="xmrank" key={i}><span>{name}</span><meter min="0" max={Math.max(1,report.ranking[0].value)} value={value}/><b>{money(value/100)}</b></div>)}
    {!report.ranking.length&&<p>No qualifying orders in this view.</p>}
    <h3>Order Desk · {shown.length}</h3>
    <div className="stack">{shown.map(o=><article key={o.id} className="record">
      <div><strong>{o.account}</strong><p>#{o.id.slice(0,8)} · {o.date} · {o.order_status} · {o.internal?'Internal validation':o.live?'Production':'Test or unverified'}</p>
      <details><summary>{o.requires_quote?'Custom quote':o.subtotal==null?'Unpriced':money(o.subtotal)} · View items</summary>
      {o.order_items?.map((l,i)=><p key={i}>{l.quantity_cases} cases · {l.products?.sku||l.product_id} · {l.line_total==null?'Quote':money(l.line_total)}</p>)}
      {!o.order_items?.length&&<p>No items available</p>}</details></div>
      <div><b>{o.square_invoice_number&&'#'+o.square_invoice_number} {o.square_invoice_status||'No invoice status'}</b>
      {o.live&&!o.internal&&o.square_invoice_status==='DRAFT'&&<p>Unsent draft. Verify delivery, quantities and customer acceptance before issuing in Square.</p>}
      <p>Sync · {o.invoice_sync_status||'Unknown'}</p>
      {o.invoice_due_date&&<p>{o.late?'Overdue since':'Due'} {o.invoice_due_date}</p>}
      {o.confirmed_delivery_date?<p>Scheduled · {o.confirmed_delivery_date}</p>:o.requested_delivery_date&&<p>Requested · {o.requested_delivery_date}</p>}
      {o.delivery&&!o.review&&!o.square_invoice_number&&!o.square_invoice_status&&<>
        <input aria-label={'Delivery for '+o.account} type="date" value={deliveryDates[o.id]||''} onChange={e=>setDeliveryDates(old=>({...old,[o.id]:e.target.value}))}/>
        <button className="outline" disabled={busy||!deliveryDates[o.id]} onClick={()=>confirmDelivery(o.id,deliveryDates[o.id])}>Approve Delivery Date</button></>}
      </div></article>)}</div>
    {!shown.length&&<p>No matching orders.</p>}
  </><>{children}</></Workspace>
}
