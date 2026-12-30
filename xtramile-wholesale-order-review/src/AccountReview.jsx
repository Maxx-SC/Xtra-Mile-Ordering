import React,{createContext,useContext,useEffect,useMemo,useState} from 'react'
import {ArrowLeft,ChevronRight,ClipboardList,RotateCw,TrendingUp} from 'lucide-react'
import {supabase} from './main.jsx'
import {resolveReview,accountNurture} from './accountReview.js'
import {displayDate,itemName} from './orderPresentation.js'
import {day} from './insights.js'
import './accountReview.css'

export const AccountReviewContext=createContext(null)
export function AccountReviewLink({account}){
 const open=useContext(AccountReviewContext)
 return open&&<button type="button" className="account-review-link" onClick={()=>open({kind:'portal',id:account.id,name:account.business_name})}><ClipboardList size={17}/> Review Account <ChevronRight size={16}/></button>
}
const dollars=v=>v==null?'—':(v/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
const dateLabel=v=>v?displayDate(v):'—'
const status=v=>String(v||'Unknown').toLowerCase().replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())
const asDate=v=>{if(!v||!Number.isFinite(Date.parse(v)))return '';return /^\d{4}-\d\d-\d\d$/.test(v)?v:day(v)}
const amount=v=>v==null?'—':dollars(Math.round(Number(v)*100))
function Metric({label,value,detail}){
 return <div className="account-review-metric"><small>{label}</small><strong>{value}</strong>{detail&&<small>{detail}</small>}</div>
}
function Section({title,count,children,defaultOpen=true}){
 return <details className="card account-review-section" open={defaultOpen?true:undefined}><summary><span>{title}</span>{count!=null&&<small>{count}</small>}</summary><div className="account-review-body">{children}</div></details>
}
function List({rows,render,empty,limit=8}){
 const [shown,show]=useState(limit)
 return !rows.length?<p>{empty}</p>:<><div className="account-review-list">{rows.slice(0,shown).map(render)}</div>{shown<rows.length&&<button type="button" className="outline account-review-more" onClick={()=>show(n=>n+limit)}>Show More · {rows.length-shown} Remaining</button>}</>
}
function SquareOrder({order}){
 return <details className="account-review-order">
  <summary><span><strong>{dateLabel(order.date)}</strong><small>{status(order.status)}{order.source?' · '+order.source:''}{order.refunded>0?' · Refund Recorded':''}</small></span><strong>{dollars(order.total)}</strong></summary>
  <div className="account-review-lines">
   {!!order.refunded&&<p>Recorded refund: {dollars(order.refunded)}</p>}
   {!order.refundKnown&&<p>Refund information incomplete.</p>}
   {order.lineIssues&&<p>Some line items could not be matched safely.</p>}
   {order.lines.length?order.lines.map((l,i)=><div key={i}><span>{l.name}{l.variation&&!l.name.toLowerCase().includes(l.variation.toLowerCase())&&<small>{l.variation}</small>}<small>{l.quantity==null?'Quantity unavailable':'Qty '+l.quantity}</small></span><b>{dollars(l.amount)}</b></div>):<p>No matching item details.</p>}
  </div>
 </details>
}
function PortalOrder({order,onOpen}){
 return <details className="account-review-order">
  <summary><span><strong>{dateLabel(asDate(order.created_at))}</strong><small>{status(order.order_status)}{order.channel?' · '+order.channel:''}{order.square_invoice_number?' · #'+order.square_invoice_number:''}</small></span><strong>{order.requires_quote?'Quote':amount(order.subtotal)}</strong></summary>
  <div className="account-review-lines">
   <p>{order.confirmed_delivery_date?'Delivery '+dateLabel(order.confirmed_delivery_date):'Delivery not confirmed'}{order.square_invoice_status?' · Invoice '+status(order.square_invoice_status):''}</p>
   {Array.isArray(order.order_items)&&order.order_items.length?order.order_items.map((l,i)=><div key={i}><span>{itemName(l)}<small>{l.quantity_cases} cases</small></span><b>{amount(l.line_total)}</b></div>):<p>Line details unavailable.</p>}
   {onOpen&&<button className="outline" type="button" onClick={()=>onOpen(order)}>Open Order</button>}
  </div>
 </details>
}
function Nurture({entry}){
 const when=entry.stage==='planned'&&entry.due?dateLabel(entry.due)+(entry.start?' · '+clock(entry.start):''):dateLabel(asDate(entry.changed))
 return <article className="account-review-nurture">
  <div className="account-review-record-heading"><strong>{entry.category||'Follow-Up'}</strong><span className={'account-review-stage '+entry.stage}>{entry.stage==='done'?'Completed':entry.stage==='planned'?'Scheduled':'Open'}</span></div>
  <small>{entry.stage==='planned'?'Scheduled: ':'Last Updated: '}{when}</small>
  <p>{entry.note||'No saved note'}</p>
 </article>
}
function clock(value){
 const [h,m]=String(value).split(':').map(Number);return Number.isFinite(h)&&Number.isFinite(m)?(h%12||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'AM':'PM'):''
}
export default function AccountReview({selection,accounts,orders,ordersReady,reportData,model,onClose,onOpenOrder,onEditSquare}){
 const {account,ids,warning}=useMemo(()=>resolveReview(selection,accounts),[selection,accounts])
 const identity=ids.join(',')
 const [snapshot,setSnapshot]=useState({identity:'',data:null,error:''}),[revision,refresh]=useState(0)
 useEffect(()=>{
  if(!identity)return
  const ctrl=new AbortController()
  setSnapshot({identity,data:null,error:''})
  async function load(){
   try{
    const {data:{session}}=await supabase.auth.getSession()
    if(!session?.access_token)throw Error()
    const res=await fetch('/api/account-review?ids='+encodeURIComponent(identity),{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store',redirect:'error',signal:ctrl.signal})
    if(!res.ok)throw Error()
    const data=await res.json()
    if(!data?.summary||!data.forecast||!Array.isArray(data.orders)||typeof data.generated!=='string')throw Error()
    if(!ctrl.signal.aborted)setSnapshot({identity,data,error:''})
   }catch{if(!ctrl.signal.aborted)setSnapshot({identity,data:null,error:'Could not load Square purchase history. Try refreshing.'})}
  }
  load();return ()=>ctrl.abort()
 },[identity,revision])
 const data=identity&&snapshot.identity===identity?snapshot.data:null
 const loading=!!identity&&!data&&!(snapshot.identity===identity&&snapshot.error)
 const error=snapshot.identity===identity?snapshot.error:''
 const portal=account&&account.is_test===false?orders.filter(o=>o.customer_id===account.id&&o.is_test===false&&(!o.square_environment||o.square_environment==='production')&&!o.internal).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))):[]
 const incompletePortal=account&&orders.some(o=>o.customer_id===account.id&&(o.is_test==null||o.square_environment==='sandbox'))
 const nurture=accountNurture(model.records,ids)
 // Historical case totals come from the same BI snapshot as existing reports.
 const cases=(reportData?.caseRows||[]).filter(r=>ids.includes(r.account))
 const brands=useMemo(()=>{const group=new Map();for(const r of cases){const brand=r.brand||'Other / Unmapped';if(!group.has(brand))group.set(brand,{brand,completed:0,open:0,unknown:0});const a=group.get(brand);a.completed+=r.cases;a.open+=r.open;a.unknown+=r.unknown}return [...group.values()].sort((a,b)=>b.completed-a.completed||a.brand.localeCompare(b.brand))},[cases])
 const f=data?.forecast,s=data?.summary
 const expected=f?.expected,late=expected&&expected<day(Date.now())
 const name=account?.business_name||selection.name
 return <section className="account-review" key={selection.kind+':'+selection.id} aria-label="Account Review">
  <div className="account-review-head">
   <div><button type="button" className="outline account-review-back" onClick={onClose}><ArrowLeft size={17}/> Accounts</button><h3>{name}</h3><p>{[account?.contact_name,account?.city].filter(Boolean).join(' · ')||'Account Review'}</p></div>
   <div className="account-review-actions">{onEditSquare&&<button type="button" className="outline" onClick={onEditSquare}>Edit Square</button>}{identity&&<button type="button" className="outline" disabled={loading} onClick={()=>refresh(n=>n+1)}><RotateCw size={15}/> Refresh History</button>}</div>
  </div>
  {warning&&<p role="status" className="account-review-notice">{warning}</p>}
  {account?.square_aliases_available===false&&<p role="status" className="account-review-notice">Historical Square links are unavailable. Only the current linked ID is included.</p>}
  {loading&&<p role="status">Loading Square purchase history…</p>}
  {error&&<p role="alert">{error}</p>}
  {data&&<>
   <div className="account-review-metrics">
    <Metric label="Completed Order Value" value={dollars(s.value)} detail="Before refunds and payments"/>
    <Metric label="Completed Orders" value={s.completed} detail={s.open+' open in Square'}/>
    <Metric label="Last Qualifying Order" value={dateLabel(s.last)} detail="Completed · no recorded refund"/>
    <Metric label="Expected NA Reorder" value={dateLabel(expected)} detail={expected?(late?'Past estimated date':'Estimate, not confirmed'):'Not enough purchase history'}/>
   </div>
   <section className="card account-review-reorder"><h3><TrendingUp size={18}/> Reorder Outlook</h3><div className="account-review-forecast">
     <Metric label="Typical NA Order Cycle" value={f.interval?f.interval+' days':'—'}/>
     <Metric label="Estimated Next Order" value={dollars(f.value)}/>
     <Metric label="Qualifying NA Orders" value={f.orders}/>
    </div><p>{f.interval?'Based on distinct completed NA purchase dates, median interval and up to the 3 most recent qualifying NA order line totals. Recorded refunds are excluded.':'At least two distinct completed NA purchasing dates are required to estimate cadence.'} Not a confirmed order or payment.</p>
   </section>
   {s.refunded>0&&<p>Recorded refunds: {dollars(s.refunded)}. Completed order value is shown before refunds.</p>}
   {s.refundIncomplete&&<p role="status">Payment or refund information is incomplete for some orders.</p>}
   {s.unknownOrders>0&&<p role="status">{s.unknownOrders} conflicting order references were excluded.</p>}
   <small>Square history · BI snapshot {data.generated}</small>
  </>}
  <Section title="Purchase History by Brand" count={brands.length} defaultOpen={brands.length>0}>
   {brands.length?<div className="account-review-brand-table">{brands.map(b=><div key={b.brand}><details className="account-review-brand"><summary><strong>{b.brand}</strong><span>{b.completed.toLocaleString('en-US',{maximumFractionDigits:2})} cases{b.open>0?' · '+b.open+' open':''}{b.unknown>0?' · Pack size unverified':''}</span></summary><div className="account-review-lines">{cases.filter(r=>(r.brand||'Other / Unmapped')===b.brand).map((r,i)=><div key={i}><span>{r.flavor}{r.size>0&&<small>{r.size} per case</small>}</span><b>{r.cases.toLocaleString('en-US',{maximumFractionDigits:2})} cases{r.open>0?' · '+r.open+' open':''}{r.unknown>0?' · Unverified pack':''}</b></div>)}</div></details></div>)}</div>:<p>{!identity?'No linked Square history.':Array.isArray(reportData?.caseRows)?'No recorded case quantities.':'Case history unavailable.'}</p>}
   {brands.length>0&&<small>Recorded case quantities; unknown pack sizes are excluded. Refund allocation is not verified.</small>}
  </Section>
  <Section title="Square Order History" count={data?.orders.length} defaultOpen={!!data}>
   {data?<List rows={data.orders} render={o=><SquareOrder key={o.id} order={o}/>} empty="No Square orders found for these exact customer IDs."/>:<p>{loading?'Loading orders…':error||'No verified Square history linked.'}</p>}
  </Section>
  <Section title="Order Portal History" count={account?portal.length:undefined}>
   {account?<>{(!ordersReady||incompletePortal)&&<small>Some portal order data may be unavailable or unverified; only non-test portal orders are shown.</small>}<List rows={portal} render={o=><PortalOrder key={o.id} order={o} onOpen={onOpenOrder}/>} empty="No non-test portal orders found."/><small>Portal orders may also appear in Square; these histories are not added together.</small></>:<p>No linked portal account.</p>}
  </Section>
  <Section title="Nurture & Follow-Ups" count={nurture.length}>
   {model.busy?<p>Loading saved sales actions…</p>:!model.recordsReady?<p>Sales action history unavailable. Refresh the Sales section to retry.</p>:<List rows={nurture} render={entry=><Nurture key={entry.item} entry={entry}/>} empty="No recorded sales actions linked to this account."/>}
   <small>Saved actions from linked purchase cycles and visits. Unlinked calendar entries and email are not inferred; later edits may replace earlier notes.</small>
  </Section>
 </section>
}
