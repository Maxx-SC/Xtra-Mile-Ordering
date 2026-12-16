import React,{useEffect,useRef,useState} from 'react'
import {supabase} from './main.jsx'
import './accountTools.css'

export function RequestReset({account,email='',back}){
 const [address,set]=useState(account?.email||email),[msg,say]=useState(''),[busy,lock]=useState(false)
 async function send(e){
  e.preventDefault()
  if(busy||!address.trim()||(account&&!window.confirm('Send a password reset link to '+address+' for '+account.business_name+'?')))return
  lock(true)
  try{
   const {error}=await supabase.auth.resetPasswordForEmail(address.trim(),{redirectTo:window.location.origin+'/'})
   if(error)throw error
   say(account?'Reset requested. Ask the retailer to check their inbox.':'If the address is registered, check your inbox and spam folder for a reset link.')
  }catch{say('Could not request a link. Please wait a minute and try again.')}finally{lock(false)}
 }
 return <form className="xmreset" onSubmit={send}>
 {!account&&<><h2>Reset Your Password</h2><label>Account email<input type="email" autoComplete="email" required value={address} onChange={e=>set(e.target.value)}/></label></>}
 <button className={account?'outline':'primary'} disabled={busy||!!account&&!address}>{busy?'Requesting…':account?'Send Password Reset':'Email Me A Reset Link'}</button>
 {msg&&<p role="status">{msg}</p>}{back&&<button type="button" className="text-link" onClick={back}>Back to sign in</button>}
 </form>
}
export function ChangePassword({close,activation=false}){
 const [one,a]=useState(''),[two,b]=useState(''),[msg,say]=useState(''),[busy,lock]=useState(false)
 useEffect(()=>{
  if(!activation)return
  const previous=document.title
  document.title='Xtra-Mile | Partner Ordering Account'
  return ()=>{document.title=previous}
 },[activation])
 async function save(e){
  e.preventDefault()
  if(one!==two)return say('Passwords must match.')
  lock(true)
  try{
   const {error}=await supabase.auth.updateUser({password:one,...(activation?{data:{xm_setup_password:false,xm_activation_nonce:null}}:{})})
   if(error)throw error
   a('');b('');close(activation?'Your Partner Ordering Account is ready. Sign in with your email and new password.':'Password updated. Sign in with your new password.')
  }catch(err){say(err.message||'Request a fresh link and try again.')}finally{lock(false)}
 }
 return <main className={activation?'shell xm-partner-setup':'shell'}><form className="panel auth" onSubmit={save}>
 {activation?<header className="xm-setup-heading">
 <div className="logo">XTRA<span>—</span>MILE <small>BEVERAGE COMPANY</small></div>
 <h1>Set Up Your Partner Ordering Account</h1>
 <p>Welcome to Xtra-Mile! Set a password, then sign in with the email that received your invitation to view pricing and place orders.</p>
 </header>:<h2>Choose A New Password</h2>}
 <label>New password · 10 characters minimum<input type="password" autoComplete="new-password" required minLength={10} value={one} onChange={e=>a(e.target.value)}/></label>
 <label>Confirm new password<input type="password" autoComplete="new-password" required minLength={10} value={two} onChange={e=>b(e.target.value)}/></label>
 {msg&&<p role="alert">{msg}</p>}<button className="primary" disabled={busy}>{activation?'Set Password & Activate':'Save Password'}</button>
 <button className="text-link" type="button" disabled={busy} onClick={()=>close('')}>Cancel and sign out</button></form></main>
}
export function AssistedOrder({compact,customers,products,refresh,money}){
 const [id,pick]=useState(''),[qty,change]=useState({}),[search,find]=useState(''),[date,schedule]=useState(''),[note,write]=useState(''),[review,show]=useState(null),[msg,say]=useState(''),[busy,lock]=useState(false)
 const running=useRef(false)
 const [access,setAccess]=useState(null),[saving,save]=useState(false)
 const version=customers.map(c=>c.id+c.updated_at).join()
 useEffect(()=>{
  let stale=false
  setAccess(null)
  supabase.rpc('xm_manual_order_access').then(({data,error})=>{
   if(!stale){setAccess(data);if(error)say('Could not load ordering access. Refresh accounts.')}
  })
  return ()=>{stale=true}
 },[version])
 async function toggleAccess(){
  save(true)
  try{
   const {data,error}=await supabase.rpc('xm_manual_order_access',{enabled_arg:!access.enabled})
   if(error||!data)throw Error()
   setAccess(data);say('Setting saved.')
   if(!data.ids.includes(id)){pick('');change({});write('');schedule('');find('')}
  }catch{setAccess(null);say('Setting unconfirmed. Refresh accounts before continuing.')}
  finally{save(false)}
 }
 const eligible=customers.filter(c=>c.approval_status==='approved'&&access?.ids.includes(c.id))
 const customer=eligible.find(c=>c.id===id)
 const manual=access?.manual.includes(id)
 const selected=products.filter(p=>qty[p.id]>0)
 const label=p=>[p.brand,p.product_name,p.flavor,p.sku].filter(Boolean).join(' · ')
 async function submit(e){
  e.preventDefault()
  if(saving||!customer||!selected.length||running.current)return
  running.current=true;lock(true);say('')
  try{
   const args={p_customer:id,p_items:selected.map(p=>({product_id:p.id,quantity_cases:qty[p.id]})),p_date:date||null,p_notes:note.trim()||null}
   if(review&&manual){
    const result=await supabase.functions.invoke('xm-approve-retailer',{body:{mode:'invoice-name',id,version:customer.updated_at}})
    if(result.error||result.data?.result!=='verified')throw Error('Check the linked Square customer and refresh accounts before placing this order.')
   }
   const {data,error}=await supabase.rpc('xm_admin_checkout',review?{...args,p_request:review.key,p_expected:review.quote}:args)
   if(error)throw error
   if(!review){show({key:crypto.randomUUID(),quote:data});return}
   if(!data?.order_id)throw Error('Check Orders before trying again.')
   say('Order #'+data.order_id.slice(0,8)+' created for '+customer.business_name+'. '+(data.requires_quote?'Quote required.':'Approve the delivery date in Orders to queue a Square draft.'))
   show(null);change({});schedule('');write('');find('');pick('');await refresh()
  }catch(err){say(err.message||'Check Orders before retrying.')}finally{running.current=false;lock(false)}
 }
 return <form className="xmassist" onSubmit={submit}>
 {compact?<small>{access?.enabled?'Square-linked manual customers can order before password setup.':'Portal activation required when manual access is off.'}</small>:<> <h3>Create Customer Order</h3><p>Customer can see this order. Delivery approval is separate.</p>
 <label style={{display:'flex',alignItems:'center'}}><input style={{width:'auto'}} type="checkbox" checked={!!access?.enabled} disabled={!access||saving||busy||!!review} onChange={toggleAccess}/>Allow manual orders before portal activation</label>
 <p>Applies to all Square-linked manual customers.</p>
 </>}
 {manual&&<p>Placing this order will use the business name as the Square first name and clear the Square last name. The contact stays in the portal.</p>}
 <fieldset disabled={busy||!!review||saving||!access}>
 <label>Retailer<select required value={id} onChange={e=>{pick(e.target.value);change({});schedule('');write('');find('');say('')}}><option value="">Choose an approved retailer</option>{[...eligible].sort((a,b)=>String(a.business_name).localeCompare(String(b.business_name))).map(c=><option key={c.id} value={c.id}>{c.business_name} · {c.email}</option>)}</select></label>
 {customer&&<>{!review&&<label>Find products<input type="search" value={search} onChange={e=>find(e.target.value)} placeholder="Brand, flavor or SKU"/></label>}
 <div className="xmitems">{products.filter(p=>review?qty[p.id]>0:label(p).toLowerCase().includes(search.trim().toLowerCase())).map(p=><label key={p.id}>{label(p)}<input type="number" inputMode="numeric" aria-label={'Cases of '+label(p)} placeholder="Cases" min="0" max="999" step="1" value={qty[p.id]||''} onChange={e=>change({...qty,[p.id]:Number(e.target.value)})}/></label>)}{!products.length&&<p>No active products available.</p>}</div>
 <label>Requested delivery date (optional)<input type="date" value={date} onChange={e=>schedule(e.target.value)}/></label>
 <label>Order notes<input maxLength={500} value={note} onChange={e=>write(e.target.value)}/></label></>}
 </fieldset>
 {review&&<p><strong>{customer?.business_name} · {review.quote.requires_quote?'Manual quote required':money(review.quote.subtotal)}</strong></p>}
 {customer&&<div className="xmbar"><button className="primary" disabled={busy||!selected.length}>{busy?'Please wait…':review?'Place Customer Order':'Review Pricing'} · {selected.reduce((n,p)=>n+qty[p.id],0)} cases</button>{review&&<button type="button" className="outline" disabled={busy} onClick={()=>{show(null);say('')}}>Edit Order</button>}</div>}
 {msg&&<p role="status">{msg}</p>}</form>
}
