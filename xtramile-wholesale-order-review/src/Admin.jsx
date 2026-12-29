import ManualInvoice from './ManualInvoice.jsx'
import {reconcile} from './manualInvoice.js'
import DeliveryBoard from './DeliveryBoard.jsx'
import {Category,useCategories,names} from './DeskCategory.jsx'
import MobileFold from './MobileFold.jsx'
import {fulfillment,byDelivery} from './orderInbox.js'
import {periods,dateBounds,matchesDate} from './orderDates.js'
import {PhoneCreate,PhoneFilters,OrderRow} from './PhoneOrders.jsx'
import DraftLink from './DraftLink.jsx'
import {Manifest} from './Locations.jsx'
import LoadList from './LoadList.jsx'
import Workspace from './Workspace.jsx'
import React,{useState} from 'react'
import {day,classify,summarize} from './insights.js'
import './admin.css'
import OrderEditor,{desk} from './OrderEditor.jsx'
import './orders.css'
import EmailOrders from './EmailOrders.jsx'
import {InvoiceWatcher,publishedInvoice,invoiceLabels,realInvoice,verifiedStatus,loadInvoiceStage} from './invoiceReview.jsx'

const invoiced=o=>!!o.manual||realInvoice(o)&&publishedInvoice.has(o.square_invoice_status)
const automatic=o=>fulfillment(o,invoiced(o))
const orderStages=['Upcoming','Pending','Past','All']
function stageLabel(o,today){
 if(o.manual)return o.conflict?'Check both invoices':'Invoiced separately'
 const stage=automatic(o)
 if(stage==='Upcoming')return !o.confirmed_delivery_date?'Confirmed · Set delivery date':o.confirmed_delivery_date<today?'Past due · Check fulfillment':o.confirmed_delivery_date===today?'Due today':'Scheduled'
 if(stage==='Pending')return o.requires_quote?'Quote needed':'Pending confirmation'
 return invoiced(o)?'Invoiced':o.order_status
}

export default function Admin({products,archiveControl,refresh,customers,orders,money,confirmDelivery,busy,deliveryDates,setDeliveryDates,children}){
  const [phone,setPhone]=useState(()=>window.matchMedia('(max-width: 760px)').matches)
  React.useEffect(()=>{
    const media=window.matchMedia('(max-width: 760px)')
    const update=()=>setPhone(media.matches)
    media.addEventListener('change',update)
    return ()=>media.removeEventListener('change',update)
  },[])
  const [section,view]=useState('Upcoming')
  const categories=useCategories(orders)
  const orderQueue=o=>o.manual?'Past':categories.values?.['order:'+o.id]||automatic(o)
  const [emailCounts,countMail]=useState(null)
  const [invoiceFeed,syncInvoices]=useState({byOrder:{},at:null,unverified:0})
  const [query,search]=useState('')
  const [filter,choose]=useState('All Orders')
  const [group,groupBy]=useState('Account')
  const [from,start]=useState('')
  const [to,end]=useState('')
  const [basis,setBasis]=useState('order')
  const [period,setPeriod]=useState('All dates')
  const today=day(Date.now())
  const bounds=dateBounds(period,today,from,to)
  const clearDates=()=>{setPeriod('All dates');start('');end('')}
  const resetDates=()=>{setBasis('order');clearDates()}
  const [city,selectCity]=useState(''),[archive,setArchive]=useState(null)
  const [editing,edit]=useState(null),[working,lock]=useState(false),[notice,say]=useState('')
  const [failure,fail]=useState('')
  React.useEffect(()=>{
    let live=true
    desk('list').then(ids=>{if(live){setArchive(new Set(ids));fail('')}}).catch(()=>{if(live){setArchive(null);fail('Archive unavailable. Showing all matching orders.')}})
    return ()=>{live=false}
  },[orders])
  async function toggle(o){
    if(working||!archive)return
    const remove=archive.has(o.id)
    lock(true);say('');fail('')
    try{
      await desk(remove?'restore':'archive',o.id)
      const next=new Set(archive)
      if(remove)next.delete(o.id);else next.add(o.id)
      setArchive(next);say('#'+o.id.slice(0,8)+(remove?' restored.':' archived. Restore it under Archived.'))
    }catch(e){fail(e.message)}finally{lock(false)}
  }
  const cities=new Map(customers.map(c=>[c.id,c.city?.trim()||'Unknown city']))
  const customerNames=new Map(customers.map(c=>[c.id,c.business_name]))
  const invoiceKeys=orders.filter(o=>realInvoice(o)&&!archive?.has(o.id)&&!/cancel|void|reject|refund/i.test(o.order_status||'')&&customerNames.get(o.customer_id)?.trim().toLowerCase()!=='xtra-mile internal validation'&&o.id!=='6b47047d-bcb9-4782-a7fd-92d0ffa34adf').slice(0,120).map(o=>o.id).sort().join(',')
  const all=orders.map(order=>{
   const invoice=realInvoice(order)?verifiedStatus(invoiceFeed,order.id,order.square_invoice_id):null
   const mappingIssue=invoiceFeed.mappingIssues?.[order.id]
   const o=invoice?{...order,square_invoice_status:invoice.status,invoice_method:invoice.method,invoice_verified:true,invoice_mapping:invoice.mapping}: {...order,invoice_mapping_issue:mappingIssue}
   return reconcile({...o,city:cities.get(o.customer_id)||"Unknown city",...classify({...o,internal:o.id==='6b47047d-bcb9-4782-a7fd-92d0ffa34adf'||customerNames.get(o.customer_id)?.trim().toLowerCase()==='xtra-mile internal validation'},today),date:day(o.created_at),account:customerNames.get(o.customer_id)||o.customer_id||'Unknown retailer'})
  })
  const choices=new Map(all.map(o=>[o.city.toLowerCase(),o.city]))
  const rows=all.filter(o=>(!city||o.city.toLowerCase()===city)&&matchesDate(o,basis,bounds)&&[o.account,o.city,o.id,o.square_invoice_number,o.manual?.reference].join(' ').toLowerCase().includes(query.trim().replace(/^#/,'').toLowerCase()))
  const filters={'All Orders':()=>true,'Set Delivery':o=>o.delivery,'Invoiced':invoiced,'Quotes':o=>o.requires_quote,'Sync Review':o=>o.review||o.invoice_mapping_issue||o.invoice_mapping==='business-name-review','Overdue':o=>o.late,'Drafts':o=>!o.manual&&o.square_invoice_status==='DRAFT'}
  const active=rows.filter(o=>!archive?.has(o.id)).sort((a,b)=>section==='Upcoming'?byDelivery(a,b):Date.parse(b.created_at)-Date.parse(a.created_at))
  const visible=active.filter(o=>section==='All'||orderQueue(o)===section)
  const selectSection=name=>{view(name);choose('All Orders')}
  const changeFilter=name=>{if(name==='Archived')view('All');choose(name)}
  const clearAll=()=>{resetDates();search('');selectCity('');selectSection('All')}
  const archived=rows.filter(o=>archive?.has(o.id))
  const shown=filter==='Archived'?archived:visible.filter(filters[filter])
  const tracking=section==='Upcoming'&&filter!=='Archived'
  const addresses=new Map(customers.map(c=>[c.id,c.delivery_address]))
  const report=summarize(shown,group)
  const loadCandidates=shown.filter(o=>!o.manual&&o.live&&!o.internal&&!o.requires_quote&&o.confirmed_delivery_date&&realInvoice(o)&&!/cancel|void|reject|refund/i.test(o.order_status||''))
  const loadStage=o=>o.invoice_mapping_issue?'Check Square':loadInvoiceStage(o.square_invoice_status,o.invoice_verified)
  const loading=loadCandidates.filter(o=>loadStage(o)==='Load')
  const delivered=loadCandidates.filter(o=>loadStage(o)==='Delivered')
  const unchecked=loadCandidates.filter(o=>loadStage(o)==='Check Square')
  const dates=<div className="order-date-controls">
    <select aria-label="Filter by date" value={basis} onChange={e=>setBasis(e.target.value)}>
      <option value="order">Order date</option><option value="delivery">Delivery date</option>
    </select>
    <select aria-label="Date range" value={period} onChange={e=>setPeriod(e.target.value)}>
      {periods.map(name=><option key={name}>{name}</option>)}
    </select>
    {period==='Custom range'&&<>
      <label>From<input type="date" value={from} max={to||undefined} onChange={e=>start(e.target.value)}/></label>
      <label>Through<input type="date" value={to} min={from||undefined} onChange={e=>end(e.target.value)}/></label>
    </>}
    {period!=='All dates'&&<button type="button" className="outline" onClick={clearDates}>Clear dates</button>}
  </div>
  const fields=<div className="xmbar order-filters">
      {!phone&&<label>Search<input type="search" aria-label="Find order" placeholder="Retailer, order or invoice" value={query} onChange={e=>search(e.target.value)}/></label>}
      <label>Customer city<select value={city} onChange={e=>selectCity(e.target.value)}>
       <option value="">All cities</option>{[...choices].sort(([a],[b])=>a.localeCompare(b)).map(([key,c])=><option key={key} value={key}>{c}</option>)}
      </select></label>
      <button className="outline" onClick={clearAll}>Reset</button>
    </div>
  const Report='details'
  const renderOrder=o=><OrderRow key={o.id} {...{phone:phone&&!tracking,o,money,stage:stageLabel(o,today)}}>
      <div><div className="order-heading"><strong>{o.account}</strong><span className="order-origin">{o.channel}</span></div><small>{o.city} · #{o.id.slice(0,8)} · {o.date}</small><p><b className="order-state">{stageLabel(o,today)}</b> · {o.internal?'Internal validation':o.live?'Production':o.is_test===false&&!o.square_environment?'Awaiting scheduling':o.is_test||o.square_environment==='sandbox'?'Test':'Unverified'}</p>
      {!tracking&&!o.manual&&filter!=='Archived'&&automatic(o)!=='Other'&&<Category desk={categories} id={'order:'+o.id} automatic={automatic(o)} label={o.account+' '+o.id.slice(0,8)}/>}
      <Manifest stops={o.xm_order_stops?.stops} items={o.order_items}/><details><summary>{o.requires_quote?'Custom quote':o.subtotal==null?'Unpriced':money(o.subtotal)} · View items</summary>
      {o.order_items?.map((l,i)=><p key={i}>{phone&&<b>{[l.products?.brand,l.products?.flavor||l.products?.product_name].filter(Boolean).join(' ')} </b>}{l.quantity_cases} cases · {l.products?.sku||l.product_id} · {l.line_total==null?'Quote':money(l.line_total)}</p>)}
      {!o.order_items?.length&&<p>No items available</p>}</details></div>
      <div className="order-billing">
      {(!o.manual||o.conflict)&&<b>{o.square_invoice_number&&'#'+o.square_invoice_number} {invoiceLabels[o.square_invoice_status]||o.square_invoice_status||'No invoice status'}</b>}

      {o.invoice_mapping_issue&&<p role="alert">Square recipient does not match a verified retailer link. Review in Square before issuing.</p>}
      {o.invoice_mapping==='business-name-review'&&<p>Square customer ID matches · business display name needs review.</p>}
      {!o.invoice_mapping_issue&&o.invoice_verified&&!o.manual&&o.live&&!o.internal&&o.square_invoice_status==='DRAFT'&&!/cancel|void|reject|refund/i.test(o.order_status)&&<DraftLink id={o.square_invoice_id} number={o.square_invoice_number}/>}
      
      {publishedInvoice.has(o.square_invoice_status)&&o.invoice_method&&<p>{o.invoice_method==='SHARE_MANUALLY'?'Square link · share manually':o.invoice_method==='SMS'?'Square text delivery':'Square email delivery'}</p>}
      <p>{o.manual?'Original sync':'Sync'} · {o.invoice_sync_status||'Unknown'}</p>
      {o.invoice_due_date&&<p>{o.late?'Overdue since':'Due'} {o.invoice_due_date}</p>}
      {o.confirmed_delivery_date?<p>Scheduled · {o.confirmed_delivery_date}</p>:o.requested_delivery_date&&<p>Requested · {o.requested_delivery_date}</p>}
      {filter!=='Archived'&&o.delivery&&!o.review&&!o.square_invoice_number&&!o.square_invoice_status&&<>
        {!o.accepted_at&&o.is_test===false&&(!o.square_environment||o.live)&&!o.internal&&o.subtotal>0&&o.invoice_sync_status==='pending'&&!o.square_invoice_id&&<button type="button" className="order-primary" disabled={busy||working} onClick={()=>confirmDelivery(o.id,null)}>Confirm Order</button>}

        <input aria-label={'Delivery for '+o.account} type="date" value={deliveryDates[o.id]||''} onChange={e=>setDeliveryDates(old=>({...old,[o.id]:e.target.value}))}/>
        <button className="outline" disabled={busy||working||!deliveryDates[o.id]} onClick={()=>confirmDelivery(o.id,deliveryDates[o.id])}>Approve Delivery Date</button></>}
      </div>
      <div className="order-actions">
       {filter!=='Archived'&&<ManualInvoice {...{o,refresh,lock,say,fail}} disabled={busy||working||!archive}/>}
       {filter!=='Archived'&&!o.manual&&!o.accepted_at&&!o.xm_order_stops&&o.order_status==='new'&&!o.confirmed_delivery_date&&!o.review&&!o.square_invoice_number&&!o.square_invoice_status&&
        <button className="outline" disabled={busy||working||!archive} onClick={()=>edit(o)}>Edit order</button>}
       {(o.internal||o.is_test===true||o.square_environment==='sandbox'||archive?.has(o.id))&&
        <button className="outline" disabled={busy||working||!archive} onClick={()=>toggle(o)}>{archive?.has(o.id)?'Restore':'Archive'}</button>}
      </div></OrderRow>
  return <Workspace inboxOrders={archive?all.filter(o=>!archive.has(o.id)):null}
    openOrder={o=>{search(o.id);selectSection('All');selectCity('');resetDates()}}
    archiveControl={archiveControl} orders={orders} accounts={customers} refresh={refresh}><>
    <div className="order-home">
    <InvoiceWatcher keys={invoiceKeys} onUpdate={syncInvoices}/>
    <div className="phone-create-wrap"><PhoneCreate {...{customers,products,money,refresh}}/></div>

    <div role="group" className="order-stages order-status-stages" aria-label="Order queues">
     {orderStages.map(name=>{
       const count=name==='All'?active.length:active.filter(o=>orderQueue(o)===name).length
       return <button key={name} aria-pressed={section===name} onClick={()=>selectSection(name)}>
        <span>{names[name]}{emailCounts?.[name]>0&&<small>+ {emailCounts[name]} email</small>}</span><strong>{count}</strong>
       </button>
     })}
    </div>
    {categories.message&&<p role="status">{categories.message}</p>}
    <section className="orders-board">
    {invoiceKeys&&(!invoiceFeed.at||invoiceFeed.unverified>0)&&<p role="status">{!invoiceFeed.at?'Checking Square invoice status…':invoiceFeed.unverified?'Square · '+invoiceFeed.unverified+' unverified · Check Square before issuing':''}</p>}
    <details className="desk-search"><summary>Search &amp; filters{(query||city||period!=='All dates'||filter!=='All Orders')?' · Active':''}</summary>
    {phone?<PhoneFilters {...{query,search,filter,choose:changeFilter,visible,archived,archive,filters,city,dates}}>{fields}</PhoneFilters>:<>{fields}{dates}</>}
    {period==='Custom range'&&from&&to&&from>to&&<p role="alert">Choose an end date on or after the start date.</p>}
    {!phone&&<div className="xmbar">{Object.entries(filters).map(([label,test])=><button key={label} aria-pressed={filter===label} onClick={()=>choose(label)}>{label==='All Orders'?'All statuses':label} · {visible.filter(test).length}</button>)}
      <button disabled={!archive} aria-pressed={filter==='Archived'} onClick={()=>changeFilter('Archived')}>Archived · {archived.length}</button></div>}
    </details>
    {orders.some(o=>!Array.isArray(o.xm_invoice_records))&&<p role="alert">Manual invoice records unavailable. Check Square before processing orders.</p>}
    {failure&&<p role="alert">{failure}</p>}
    {!tracking&&<h3>{filter==='Archived'?'Archived orders':names[section]} · {shown.length}</h3>}
    {notice&&<p role="status">{notice}</p>}
    {tracking?<DeliveryBoard {...{rows:shown,today,categories,automatic,addresses}}>{renderOrder}</DeliveryBoard>:<div className="order-list">{shown.map(renderOrder)}</div>}
    {!shown.length&&!emailCounts?.[section]&&<p>{tracking&&!query&&!city&&period==='All dates'&&filter==='All Orders'?'No orders need delivery.':'No matching orders.'}</p>}
    {phone&&(query||city||period!=='All dates'||filter!=='All Orders')&&<button className="outline" onClick={clearAll}>Clear all filters</button>}
    <div hidden={filter!=='All Orders'||(emailCounts?.[section]===0)}>
     <MobileFold title="Email Orders" className="no-desktop-heading" summary={emailCounts?.[section]!=null?emailCounts[section]+' in this queue':null}>
      <EmailOrders {...{customers,orders,money,refresh,section,query,city,bounds,basis,countMail,categories}}/>
     </MobileFold>
    </div>
    {filter!=='Archived'&&<Report><summary className="po-report">Order totals &amp; loading list · {report.cases} cases · {money(report.cents/100)}</summary><div className="stats">{[['Order Value',money(report.cents/100)],['Priced Orders',report.count],['Cases',report.cases]].map(([label,n])=><div key={label}><strong>{n}</strong><span>{label}</span></div>)}</div>
    <p>Production orders · Before payments and refunds</p>
    {!!report.missing&&<p role="alert">{report.missing} orders lack matching line totals and are excluded from case, brand and SKU figures.</p>}
    <LoadList userId={archiveControl?.uid} orders={loading} delivered={delivered} unchecked={unchecked}/>
    <details style={{margin:'18px 0',borderBlock:'1px solid var(--edge)'}}>
      <summary style={{cursor:'pointer',padding:'15px 0',fontWeight:650}}>Order Value by {group} ({report.ranking.length})</summary>
      <div className="xmbar"><label>Group by <select aria-label="Group by" value={group} onChange={e=>groupBy(e.target.value)}>{['Account','Brand','SKU'].map(g=><option key={g}>{g}</option>)}</select></label></div>
      {report.ranking.length?<ol aria-label="Order value ranking" style={{listStyle:'none',margin:0,padding:0,maxHeight:'min(52dvh,480px)',overflowY:'auto',overscrollBehavior:'contain'}} tabIndex={0}>
        {report.ranking.map(({name,value},i)=><li className="xmrank" key={i}><span>{i+1}. {name}</span><meter aria-label={name} min="0" max={Math.max(1,report.ranking[0].value)} value={value}/><b>{money(value/100)}</b></li>)}
      </ol>:<p>No qualifying orders in this view.</p>}
    </details>
    </Report>}
    {editing&&<OrderEditor order={editing} money={money} onClose={()=>edit(null)} onSaved={()=>{
      setDeliveryDates(prev=>({...prev,[editing.id]:''}));say('Saved #'+editing.id.slice(0,8));edit(null);refresh()
    }}/>}
    </section></div>
  </><>{children}</></Workspace>
}

