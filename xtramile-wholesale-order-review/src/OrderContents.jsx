import React from 'react'
import {casesFor,caseText,orderValue,environmentLabel,displayDate,deliveryAddress,locationLabel,itemName} from './orderPresentation.js'

export default function OrderContents({o,money,tracking,phone,stage,address}){
 const stops=o.xm_order_stops?.stops||[],lines=o.order_items||[],cases=casesFor(o)
 const hasSummary=tracking||phone
 return <div className="order-contents">
  {!hasSummary?<><div className="order-heading"><strong>{o.account}</strong><b>{orderValue(o,money)}</b></div>
   <small>{[o.city,'#'+o.id.slice(0,8),o.channel,'Ordered '+displayDate(o.date)].filter(Boolean).join(' · ')}</small>
   <p><b className="order-state">{stage}</b>{environmentLabel(o)&&' · '+environmentLabel(o)}{cases!=null?' · '+caseText(cases):''}</p>
  </>:tracking?<small>{[o.channel,o.date&&'Ordered '+displayDate(o.date),environmentLabel(o)].filter(Boolean).join(' · ')}</small>:(o.confirmed_delivery_date||o.requested_delivery_date)&&o.date?<small>Ordered {displayDate(o.date)}</small>:null}
  {(!tracking||stops.length>1)&&<div className="order-destinations">
   {stops.length?stops.map(s=><div key={s.id}>
    {(locationLabel(s,o.account)||stops.length>1)&&<b>{locationLabel(s,o.account)||s.name||'Delivery location'}{stops.length>1&&s.qty?' · '+caseText(Object.values(s.qty).reduce((a,b)=>a+Number(b),0)):''}</b>}
    <span>{deliveryAddress(s)||'Address unavailable'}</span>
    {stops.length>1&&Object.entries(s.qty||{}).map(([id,n])=><small key={id}>{n} × {itemName(lines.find(l=>(l.product_id||l.id)===id)||{product_id:id})}</small>)}
   </div>):<span>{address||'Address unavailable'}</span>}
  </div>}
  {lines.length?<ul className="order-item-list" aria-label="Order items">{lines.map((l,i)=><li key={i}>
   <span>{l.quantity_cases} × {itemName(l)}<small>{l.products?.sku||l.sku_snapshot||l.product_id}</small></span>
   <b>{l.line_total==null?'Quote':money(l.line_total)}</b>
  </li>)}</ul>:<p>No items available</p>}
 </div>
}
