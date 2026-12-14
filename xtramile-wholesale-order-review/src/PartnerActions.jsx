import React,{useState,useRef} from 'react'
import {RotateCcw,Truck,MapPin,ChartNoAxesCombined,ShoppingBag,ArrowRight} from 'lucide-react'
import {route,displayDate,deliveryLabel,canEdit,lastOrder,squareLink,isLocal} from './partnerFlow.js'
import {supabase} from './main.jsx'
import './partnerActions.css'

export function ShipTo({profile,change}){
 const address=[profile.delivery_address,profile.city,profile.state,profile.zip_code].filter(Boolean).join(', ')
 return <div className="xm-ship"><MapPin size={17}/><span><b>Ship to · {profile.business_name}</b><br/>{address||'Add your delivery address'}</span>
 <button type="button" onClick={change}>Account settings</button></div>
}

export function OrderHelp({o,tickets,demo,now,editOnly=false}){
 const [kind,choose]=useState(''),[message,say]=useState(''),[saving,lock]=useState(false)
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
 {kind&&<form onSubmit={send} key={kind}><label>{kind} · #{o.id.slice(0,8)}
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

export function QuickStart({profile,own,go,reorder,now,tickets,demo,loading,failed}){
 const last=lastOrder(own),r=route(now)
 const upcoming=own.filter(o=>['pending','new','confirmed','scheduled'].includes(o.order_status)).sort((a,b)=>(a.confirmed_delivery_date||a.requested_delivery_date||'9999').localeCompare(b.confirmed_delivery_date||b.requested_delivery_date||'9999'))
 const n=last?.order_items.reduce((s,l)=>s+Number(l.quantity_cases),0)
 return <>
 <div className="xm-quick">
 <article className="pc xm-repeat">
 <h3><RotateCcw size={19}/> Reorder Last Order</h3>
 <ShipTo profile={profile} change={()=>go('settings')}/>
 {last?<><p>#{last.id.slice(0,8)} · {n} {n===1?'case':'cases'} · {last.order_items.length} {last.order_items.length===1?'item':'items'}</p>
 <button className="action" disabled={loading} onClick={()=>reorder(last)}>{loading?'Checking prices…':'Review & edit cart'} <ArrowRight size={18}/></button>
 </>:<><p>{failed?'Order history unavailable. Refresh My Orders.':loading?'Checking your orders…':'Your first order will appear here for easy reordering.'}</p>
 <button className="action" onClick={()=>go('catalog')}><ShoppingBag size={18}/>Shop Beverages</button></>}
 </article>
 <article className="pc xm-next"><h3><Truck size={20}/> Next Delivery</h3>
 {upcoming.slice(0,2).map(o=><div className="xm-scheduled" key={o.id}><strong>{deliveryLabel(o)}</strong> · #{o.id.slice(0,8)}<OrderHelp {...{o,tickets,demo,now}} editOnly/></div>)}
 {isLocal(profile)?<><p className="xm-days">{displayDate(r.wed)} or {displayDate(r.thu)}</p><small>Next route for new requests · Subject to confirmation</small></>:<p>Ask Customer Support for the next route to your location.</p>}
 <p>Order by <b>{displayDate(r.cutoff)} · 6 PM ET</b></p>
 <button onClick={()=>go('orders')}>View My Orders →</button>
 </article></div>
 <div className="pr xm-shortcuts">{last&&<button onClick={()=>go('catalog')}><ShoppingBag size={17}/>Shop Beverages</button>}<button onClick={()=>go('money')}><ChartNoAxesCombined size={17}/>Sales &amp; Margins ↗</button></div>
 </>
}
