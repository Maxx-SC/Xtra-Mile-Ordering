import {uiLabel} from './uiLabels.js'
import React,{useEffect,useRef,useState} from 'react'
import {CheckCircle2,Clock3} from 'lucide-react'
import {supabase} from './main.jsx'
import './support.css'
import {accountMatches} from './AccountPicker.jsx'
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
export function useTickets(preview=false){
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
// The Samples RPC path requires a specific SKU. Keep a brand request in one
// general ticket so a partner never requests an arbitrary flavor.
const samplePrefix='Sample request · Brands: '
function isBrandRequest(row){
 return row.kind==='Other'&&!row.item&&row.details?.startsWith(samplePrefix)
}
function BrandPicker({brands,selected,onChange}){
 return <div className="brandField">
 <span>Brands</span>
 <details onKeyDown={e=>{
  if(e.key==='Escape'){
   e.currentTarget.open=false
   e.currentTarget.querySelector('summary').focus()
  }
 }}>
 <summary aria-label="Choose sample brands">{selected.length?selected.join(', '):'Select One or More Brands'}</summary>
 <div className="brandList">{brands.map(brand=><label key={brand}>
 <input type="checkbox" name="brand" value={brand} checked={selected.includes(brand)}
 onChange={e=>onChange(e.target.checked?[...selected,brand]:selected.filter(b=>b!==brand))}/>
 {brand}</label>)}</div>
 </details>
 {!brands.length&&<p>No brands are currently available.</p>}
 </div>
}
export default function Support({sample=false,preview=false,admin=false,tickets,profile,products=[],orders=[]}){
 const {rows,refresh,error,loaded}=tickets
 const [selected,select]=useState([])
 const brands=[...new Map(products.filter(p=>p.active&&p.brand?.trim()).map(p=>[p.brand.trim().toLowerCase(),p.brand.trim()])).values()].sort((a,b)=>a.localeCompare(b))
 const [busy,lock]=useState(false),[message,say]=useState(''),[waiting,filter]=useState(false),[accountQuery,searchAccount]=useState('')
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
  const chosen=brands.filter(b=>selected.includes(b))
  if(sample&&(!chosen.length||chosen.length!==selected.length)){say('Select at least one available brand.');return}
  const summary=sample?samplePrefix+chosen.join(', ')+'\nUnits per brand: '+fields.get('quantity'):''
  const payload=sample
   ?{kind:'Other',item:'',quantity:null,details:[summary,details].filter(Boolean).join('\n')}
   :{kind:fields.get('topic'),item:fields.get('order'),quantity:null,details}
  if(payload.details.length>1500){say('Please shorten the notes by '+(payload.details.length-1500)+' characters.');return}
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
   form.reset();select([]);request.current=null;say((preview?'Demo request saved. ':'Request submitted. ')+'Waiting for admin confirmation.')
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
 const visible=admin?(waiting?rows.filter(r=>!r.ack_at):rows).filter(r=>accountMatches({business_name:r.account,contact_name:r.contact},accountQuery)):rows.filter(r=>r.kind==='Samples'||isBrandRequest(r))
 return <section className="support">
 {!admin&&<h1>{sample?'Request Samples':'Customer Support'}</h1>}
 {preview&&<div className="supportNote"><span>Demo only · Requests stay in this tab. Use sample information.</span></div>}
 <div className={admin?'':sample?'ticketGrid sampleGrid':'supportOnly'}>
 {!admin&&<form className="ticketPanel" onSubmit={submit}>
 {sample&&<div className="ticketTop"><h3>New Sample Request</h3></div>}
 <div role="status">{message}</div>
 <fieldset disabled={busy}>
 {sample?<><BrandPicker brands={brands} selected={selected} onChange={values=>{select(values);say('')}}/>
 <label>Sample units per brand<input required type="number" name="quantity" min="1" max="999" defaultValue="1"/></label>
 </>:<>
 <div className="supportFields"><label>Topic<select name="topic">{['Order issue','Delivery','Billing','Product question','Account help','Other'].map(t=><option key={t} value={t}>{uiLabel(t)}</option>)}</select></label>
 <label>Related order (optional)<select name="order"><option value="">No Specific Order</option>{orders.map(o=><option key={o.id} value={o.id}>#{o.id.slice(0,8)} · {stamp(o.created_at)}</option>)}</select></label></div></>}
 <label>{sample?'Preferred delivery or notes (optional)':'How can we help?'}<textarea rows={4} name="details" maxLength={1500} required={!sample} placeholder={sample?'Tell us when you would like to receive samples.':'Include relevant details. Leave out payment information.'}/></label>
 {sample&&<p>Subject to availability · Not an order</p>}
 <button className="ticketAction" disabled={busy||(sample&&!brands.length)}>{busy?'Saving…':sample?'Submit Sample Request':'Submit Support Request'}</button>
 </fieldset></form>}
 {(admin||sample)&&<article className="ticketPanel">
 <div className="ticketTop"><h3>{admin?'Partner Inbox':'My Sample Requests'}</h3><button onClick={refresh}>Refresh</button></div>
 <p>Receipt is not sample approval or resolution.</p>
 {admin&&<><label>Search account name<input type="search" value={accountQuery} placeholder="Type to search" onChange={e=>searchAccount(e.target.value)} style={{fontSize:16,minHeight:44}}/></label><button onClick={()=>filter(!waiting)}>{waiting?'Show All Requests':'Awaiting confirmation ('+tickets.pending+')'}</button></>}
 {admin&&<div role="status">{message}</div>}{error&&<p role="alert">{error}</p>}
 {!error&&!visible.length&&<p>{!loaded?'Loading requests…':admin&&accountQuery.trim()?'No matching accounts.':waiting?'All requests acknowledged.':'No requests yet.'}</p>}
 {visible.map(r=><article className="ticketRow" key={r.id}>
 <div className="ticketTop"><strong>{isBrandRequest(r)?'Samples':r.kind} · #{r.id.slice(0,8)}</strong><span className="ticketBadge">{r.ack_at?<CheckCircle2 size={15}/>:<Clock3 size={15}/>}{r.ack_at?'Receipt confirmed':'Awaiting confirmation'}</span></div>
 {admin&&<p><strong>{r.account}</strong>{r.contact?' · '+r.contact:''}</p>}
 {r.item&&<p>{r.quantity?r.quantity+' × '+r.item:'Order #'+r.item}</p>}
 {r.details&&<p style={{whiteSpace:'pre-wrap'}}>{r.details}</p>}
 <small>Submitted · {stamp(r.created_at)}</small>
 {r.ack_at?<small>Admin confirmed receipt · {stamp(r.ack_at)}</small>:admin&&<button className="ticketAction" disabled={busy} onClick={()=>confirm(r.id)}>Confirm Receipt</button>}
 </article>)}
 </article>}</div></section>
}
