import React,{useEffect,useRef,useState} from 'react'
import {CheckCircle2,Clock3,Headphones,PackageOpen} from 'lucide-react'
import {supabase} from './main.jsx'
import './support.css'
const preview=false
const storage='xm.support.sample.v1'
const stamp=value=>new Date(value).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'})+' ET'
function localRows(){
 const stored=sessionStorage.getItem(storage)
 return stored?JSON.parse(stored):[]
}
export function supportStart(){
 if(!preview)return false
 try{return sessionStorage.getItem('xm.support.open')==='yes'}catch{return false}
}
function switchView(admin){
 sessionStorage.setItem('xm.support.open','yes')
 location.hash=admin?'retailer':'admin'
 location.reload()
}
export function useTickets(){
 const [rows,set]=useState([]),[error,warn]=useState(''),[loaded,done]=useState(false)
 const generation=useRef(0)
 async function refresh(){
  const key=++generation.current
  try{
   const result=preview?{data:localRows()}:await supabase.rpc('xm_support_inbox')
   if(result.error||!Array.isArray(result.data))throw Error()
   if(key===generation.current){set(result.data);warn('');done(true)}
  }catch{if(key===generation.current)warn('Could not refresh requests. Check your connection and try again.')}
 }
 useEffect(()=>{
  if(preview)try{sessionStorage.removeItem('xm.support.open')}catch{}
  refresh()
  const timer=setInterval(()=>{if(!document.hidden)refresh()},30000)
  window.addEventListener('focus',refresh)
  return ()=>{generation.current++;clearInterval(timer);window.removeEventListener('focus',refresh)}
 },[])
 return {rows,refresh,error,loaded,pending:rows.filter(r=>!r.ack_at).length}
}
export default function Support({admin=false,tickets,profile,products=[],orders=[]}){
 const {rows,refresh,error,loaded}=tickets
 const [sample,choose]=useState(false),[busy,lock]=useState(false),[message,say]=useState(''),[waiting,filter]=useState(false)
 const request=useRef(null),sending=useRef(false)
 async function run(action){
  if(sending.current)return
  sending.current=true;lock(true);say('')
  try{await action();await refresh()}
  catch{say('Could not verify the request. Refresh the list before retrying.')}
  finally{sending.current=false;lock(false)}
 }
 function submit(e){
  e.preventDefault()
  const form=e.currentTarget,fields=new FormData(form)
  const details=String(fields.get('details')).trim()
  if(!sample&&!details){say('Please describe how we can help.');return}
  const product=products.find(p=>p.id===fields.get('product'))
  if(sample&&!product){say('Choose a sample product.');return}
  const item=sample?[product.brand,product.product_name,product.flavor,product.sku].filter(Boolean).join(' · '):fields.get('order')
  const payload={product_id:product?.id,kind:sample?'Samples':fields.get('topic'),item,quantity:sample?Number(fields.get('quantity')):null,details}
  const signature=JSON.stringify(payload)
  if(request.current?.signature!==signature)request.current={signature,id:crypto.randomUUID()}
  const id=request.current.id
  run(async()=>{
   if(preview){
    const list=localRows()
    if(!list.some(r=>r.id===id))sessionStorage.setItem(storage,JSON.stringify([{...payload,id,account:profile.business_name,created_at:new Date().toISOString(),ack_at:null},...list]))
   }else{
    const {error}=await supabase.rpc('xm_support_submit',{ticket:id,payload})
    if(error)throw Error()
   }
   form.reset();request.current=null;say((preview?'Demo request saved. ':'Request submitted. ')+'Waiting for admin confirmation.')
  })
 }
 function confirm(id){
  run(async()=>{
   if(preview)sessionStorage.setItem(storage,JSON.stringify(localRows().map(r=>r.id===id&&!r.ack_at?{...r,ack_at:new Date().toISOString()}:r)))
   else{
    const {error}=await supabase.rpc('xm_support_ack',{ticket:id})
    if(error)throw Error()
   }
   say('Receipt confirmed. The partner can see the confirmation time.')
  })
 }
 const visible=waiting?rows.filter(r=>!r.ack_at):rows
 return <section className="support">
 {!admin&&<h1>Support &amp; Samples</h1>}
 {preview&&<div className="supportNote"><span>Demo only · Requests stay in this tab. Use sample information.</span><button type="button" onClick={()=>switchView(admin)}>{admin?'View partner requests':'View admin inbox'} ↗</button></div>}
 <div className={admin?'':'ticketGrid'}>
 {!admin&&<form className="ticketPanel" onSubmit={submit}>
 <div className="ticketChoice">{[false,true].map(v=><button key={String(v)} type="button" disabled={busy} aria-pressed={sample===v} onClick={()=>{choose(v);say('')}}>{v?<PackageOpen size={17}/>:<Headphones size={17}/>}{v?'Request Samples':'Customer Support'}</button>)}</div>
 <p><strong>{profile.business_name}</strong></p>
 <fieldset disabled={busy} key={String(sample)}>
 {sample?<><label>Product &amp; flavor<select required name="product" defaultValue=""><option disabled value="">Choose a product</option>{products.filter(p=>p.active).map(p=><option key={p.id} value={p.id}>{[p.brand,p.product_name,p.flavor,p.sku].filter(Boolean).join(' · ')}</option>)}</select></label>
 <label>Sample units requested<input required type="number" name="quantity" min="1" max="999" defaultValue="1"/></label>
 <p>Subject to availability. A request does not place an order.</p></>:<>
 <label>Topic<select name="topic">{['Order issue','Delivery','Billing','Product question','Account help','Other'].map(t=><option key={t}>{t}</option>)}</select></label>
 <label>Related order (optional)<select name="order"><option value="">No specific order</option>{orders.map(o=><option key={o.id} value={o.id}>#{o.id.slice(0,8)} · {stamp(o.created_at)}</option>)}</select></label></>}
 <label>{sample?'Preferred delivery or notes (optional)':'How can we help?'}<textarea rows={4} name="details" maxLength={1500} required={!sample} placeholder={sample?'Tell us when you would like to try it.':'Include relevant details. Leave out payment information.'}/></label>
 <button className="ticketAction" disabled={busy}>{busy?'Saving…':sample?'Submit sample request':'Submit support request'}</button>
 </fieldset></form>}
 <article className="ticketPanel">
 <div className="ticketTop"><h3>{admin?'Partner Inbox':'My Requests'}</h3><button onClick={refresh}>Refresh</button></div>
 <p>Receipt confirms an admin has seen the request. Resolution and sample approval are separate.</p>
 {admin&&<button onClick={()=>filter(!waiting)}>{waiting?'Show all requests':'Awaiting confirmation ('+tickets.pending+')'}</button>}
 <div role="status">{message}</div>{error&&<p role="alert">{error}</p>}
 {!error&&!visible.length&&<p>{!loaded?'Loading requests…':waiting?'All requests acknowledged.':'No requests yet.'}</p>}
 {visible.map(r=><article className="ticketRow" key={r.id}>
 <div className="ticketTop"><strong>{r.kind} · #{r.id.slice(0,8)}</strong><span className="ticketBadge">{r.ack_at?<CheckCircle2 size={15}/>:<Clock3 size={15}/>}{r.ack_at?'Receipt confirmed':'Awaiting confirmation'}</span></div>
 {admin&&<p><strong>{r.account}</strong>{r.contact?' · '+r.contact:''}</p>}
 {r.item&&<p>{r.quantity?r.quantity+' × '+r.item:'Order #'+r.item}</p>}
 {r.details&&<p style={{whiteSpace:'pre-wrap'}}>{r.details}</p>}
 <small>Submitted · {stamp(r.created_at)}</small>
 {r.ack_at?<small>Admin confirmed receipt · {stamp(r.ack_at)}</small>:admin&&<button className="ticketAction" disabled={busy} onClick={()=>confirm(r.id)}>Confirm receipt</button>}
 </article>)}
 </article></div></section>
}
