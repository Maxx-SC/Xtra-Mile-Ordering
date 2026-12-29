import React,{useState,useRef} from 'react'
import {RotateCcw,Truck,ChartNoAxesCombined,ChevronDown} from 'lucide-react'
import {route,displayDate,deliveryLabel,canEdit,lastOrder,squareLink,isLocal} from './partnerFlow.js'
import {supabase} from './main.jsx'
import './partnerActions.css'

export function OrderHelp({o,tickets,demo,now,editOnly=false,initialAction=null}){
 const [kind,choose]=useState(()=>initialAction==='edit'&&canEdit(o,now)?'Request edit':initialAction==='support'?'Order help':''),[message,say]=useState(''),[saving,lock]=useState(false)
 const pending=useRef(null),working=useRef(false)
 const editable=canEdit(o,now)
 const edit='Request edit'
 const waiting=tickets.rows.some(t=>t.item===o.id&&!t.ack_at&&t.details?.startsWith('Request edit ·'))
 async function send(e){
  e.preventDefault()
  if(working.current||demo)return
  const details=new FormData(e.currentTarget).get('details').trim()
  if(!details)return say('Enter the details of your request.')
  if(kind===edit&&(!canEdit(o)||waiting))return say('Edit unavailable. Please contact support.')
  const payload={kind:'Order issue',item:o.id,details:kind+' · '+details,quantity:null}
  if(pending.current?.body!==payload.details)pending.current={body:payload.details,id:crypto.randomUUID()}
  working.current=true;lock(true)
  try{
   const {error}=await supabase.rpc('xm_support_submit',{ticket:pending.current.id,payload})
   if(error)throw error
   choose('');say('Request received. Your order stays unchanged until Xtra-Mile confirms.');pending.current=null;await tickets.refresh()
  }catch{say('Could not verify receipt. Retry with the same details.')}
  finally{working.current=false;lock(false)}
 }
 if(o.order_status==='cancelled')return null
 return <div className="xm-help-order"><div className="pr">
 {waiting?<small>Edit awaiting review</small>:editable&&<button disabled={saving} onClick={()=>{choose(edit);say('')}}>Request edit</button>}
 {!editOnly&&['Missing case','Order help'].map(label=><button key={label} disabled={saving} onClick={()=>{choose(label);say('')}}>{label}</button>)}</div>
 {initialAction==='edit'&&!editable&&!waiting&&<p role="status">The edit window has closed. Please contact customer support for help.</p>}
 {kind&&(kind!==edit||editable&&!waiting)&&<form onSubmit={send} key={kind}><label>{kind} · #{o.id.slice(0,8)}
 <textarea required maxLength={1450} rows={3} name="details" placeholder={kind===edit?'Which flavors or quantities should change?':kind==='Missing case'?'Which flavor and how many cases?':'How can we help?'}/></label>
 <div className="pr"><button className="action" disabled={saving||demo}>{demo?'Preview only':saving?'Sending…':'Send request'}</button><button type="button" disabled={saving} onClick={()=>choose('')}>Cancel</button></div></form>}
 {message&&<p role="status">{message}</p>}</div>
}

export function Invoice({o}){
 const status=o.square_invoice_status?.toUpperCase(),url=squareLink(o)
 if(!status&&!url&&!o.square_invoice_number)return <p className="note">Invoice not yet available</p>
 const amount=o.subtotal==null?'':' · Order subtotal $'+Number(o.subtotal).toFixed(2)
 const label=({DRAFT:'Draft · Not yet issued',PAID:'Paid in full · $0 due',PARTIALLY_PAID:'Partially paid · Check Square for balance',UNPAID:'Unpaid',PAYMENT_PENDING:'Payment pending'})[status]||status?.replaceAll('_',' ')||'Status unavailable'
 return <div className="xm-bill"><strong>Invoice {o.square_invoice_number||''}</strong><div>{label}{amount}</div>
 {o.invoice_due_date&&['UNPAID','PARTIALLY_PAID'].includes(status)&&<div>Due {displayDate(o.invoice_due_date)}</div>}
 {url&&<a href={url} target="_blank" rel="noopener noreferrer">View balance in Square ↗</a>}</div>
}

export function ReorderLast({own,loading,reorder}){
 const last=lastOrder(own)
 const n=last?.order_items.reduce((s,l)=>s+Number(l.quantity_cases),0)
 return last&&<details className="xm-reorder">
  <summary><RotateCcw size={16} aria-hidden="true"/><strong>Reorder Last Order</strong><span className="xm-reorder-count">{n} {n===1?'case':'cases'}</span><ChevronDown className="xm-reorder-chevron" size={17} aria-hidden="true"/></summary>
  <div className="xm-reorder-body"><small>Order #{last.id.slice(0,8)}</small><button type="button" className="action" disabled={loading} onClick={()=>reorder(last)}>{loading?'Checking prices…':'Review & Reorder'}</button></div>
 </details>
}

export function ReviewDelivery({local}){
 const [now,tick]=useState(()=>new Date())
 React.useEffect(()=>{
  const timer=setInterval(()=>tick(new Date()),15000)
  return ()=>clearInterval(timer)
 },[])
 const r=route(now)
 return <section className="review-delivery">
  <strong><Truck size={17} aria-hidden="true"/>Expected delivery</strong>
  {local?<div><time dateTime={r.wed}>{displayDate(r.wed)}</time><span>or</span><time dateTime={r.thu}>{displayDate(r.thu)}</time></div>:<b>Local route</b>}
  <small>Delivery date pending confirmation.</small>
 </section>
}

export function QuickStart({profile,own,go,now,tickets,demo,failed}){
 const r=route(now)
 const upcoming=own.filter(o=>['pending','new','confirmed','scheduled'].includes(o.order_status)).sort((a,b)=>(a.confirmed_delivery_date||a.requested_delivery_date||'9999').localeCompare(b.confirmed_delivery_date||b.requested_delivery_date||'9999'))
 return <>
 <div className="xm-quick">
 {failed&&<p>Order history unavailable. Refresh My Orders.</p>}
  <article className="pc xm-next"><div className="xm-next-head"><h3><Truck size={16}/> Next Delivery</h3><button onClick={()=>go('orders')}>My Orders →</button></div>
 {upcoming.slice(0,2).map(o=><div className="xm-scheduled" key={o.id}><strong>{deliveryLabel(o)}</strong> · #{o.id.slice(0,8)}<OrderHelp {...{o,tickets,demo,now}} editOnly/></div>)}
 {!upcoming.length&&(isLocal(profile)?<><p className="xm-days">{displayDate(r.wed)} or {displayDate(r.thu)}</p><small>Pending confirmation</small></>:<p>No route date available.</p>)}
 <p>{upcoming.length?"Next cutoff":"Order by"} <b>{displayDate(r.cutoff)} · 6 PM ET</b></p>

 </article>
 </div>
 <div className="pr xm-shortcuts"><button onClick={()=>go('money')}><ChartNoAxesCombined size={17}/>Sales &amp; Margins ↗</button></div>
 </>
}
