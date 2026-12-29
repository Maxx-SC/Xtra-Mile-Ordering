import React,{useEffect,useRef,useState} from 'react'
import {supabase} from './main.jsx'
import './accountTools.css'
import AccountPicker from './AccountPicker.jsx'
import {manualPriceOverrides} from './manualOrderPrices.js'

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
 const [custom,setCustom]=useState(false),[prices,setPrices]=useState({}),[dirty,setDirty]=useState(false)
 const resetPrices=()=>{setCustom(false);setPrices({});setDirty(false)}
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
 const eligible=customers.filter(c=>c.approval_status==='approved'&&c.is_test!==true&&access?.ids.includes(c.id))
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
   if(review&&dirty){
    const overrides=custom?manualPriceOverrides(review.quote.items,prices):[]
    const {data,error}=await supabase.rpc(overrides.length?'xm_preview_manual_order_prices':'xm_admin_checkout',overrides.length?{...args,p_overrides:overrides}:args)
    if(error)throw error
    if(!Array.isArray(data?.items))throw Error('Pricing unavailable. Please try again.')
    show({key:crypto.randomUUID(),quote:data,overrides});setDirty(false);return
   }
   if(review&&manual){
    const result=await supabase.functions.invoke('xm-approve-retailer',{body:{mode:'invoice-name',id,version:customer.updated_at}})
    if(result.error||result.data?.result!=='verified')throw Error('Check the linked Square customer and refresh accounts before placing this order.')
   }
   const overridden=!!review?.overrides?.length
   const {data,error}=await supabase.rpc(review?(overridden?'xm_create_manual_order_prices':'xm_create_manual_order'):'xm_admin_checkout',review?{...args,p_request:review.key,p_expected:review.quote,...(overridden?{p_overrides:review.overrides}:{})}:args)
   if(error)throw error
   if(!review){
    if(!Array.isArray(data?.items))throw Error('Pricing unavailable. Please try again.')
    show({key:crypto.randomUUID(),quote:data});return
   }
   if(!data?.order_id)throw Error('Check Orders before trying again.')
   const number='#'+data.order_id.slice(0,8)
   const status=data.draft_state==='queued'?'Square draft queued (not sent).':data.draft_state==='quote'?'Quote required before invoicing.':'Order confirmed. Select a delivery date in Orders to queue the draft.'
   const message='Order '+number+' created for '+customer.business_name+'. '+status
   say(message+' Sending confirmation email…')
   show(null);resetPrices();change({});schedule('');write('');find('');pick('')
   try{
    const result=await supabase.functions.invoke('xm-manual-order-received',{body:{id:data.order_id}})
    say(message+(result.error||result.data?.result!=='accepted'?' Confirmation email not verified. Check the customer’s contact email; do not create another order.':' Confirmation email sent.'))
   }catch{say(message+' Confirmation email not verified. Do not create another order.')}
   try{await refresh()}catch{ /* The order is already saved; do not encourage resubmission. */ }
  }catch(err){
   if(err.message==='Prices changed. Review again.'){show(null);resetPrices()}
   say((err.message||'Check Orders before retrying.')+(review&&date?' If the draft could not be queued, verify Square setup or edit the order to leave delivery unscheduled.':''))
  }finally{running.current=false;lock(false)}
 }
 return <form className="xmassist" onSubmit={submit}>
 {compact?<small>{access?.enabled?'Square-linked manual customers can order before password setup.':'Portal activation required when manual access is off.'}</small>:<> <h3>Create Manual Order</h3><p>Confirm an order for the customer and send an email receipt. A confirmed delivery date queues an unsent Square draft.</p>
 <label style={{display:'flex',alignItems:'center'}}><input style={{width:'auto'}} type="checkbox" checked={!!access?.enabled} disabled={!access||saving||busy||!!review} onChange={toggleAccess}/>Allow manual orders before portal activation</label>
 <p>Applies to all Square-linked manual customers.</p>
 </>}
 {manual&&<p>Placing this order will use the business name as the Square first name and clear the Square last name. The contact stays in the portal.</p>}
 <fieldset disabled={busy||!!review||saving||!access}>
 <AccountPicker accounts={eligible} required value={id} placeholder="Choose an approved retailer" empty="No eligible approved retailers" disabled={busy||!!review||saving||!access} onChange={id=>{pick(id);change({});schedule('');write('');find('');say('')}}/>
 {customer&&<>{!review&&<label>Find products<input type="search" value={search} onChange={e=>find(e.target.value)} placeholder="Brand, flavor or SKU"/></label>}
 <div className="xmitems">{products.filter(p=>review?qty[p.id]>0:label(p).toLowerCase().includes(search.trim().toLowerCase())).map(p=><label key={p.id}>{label(p)}<input type="number" inputMode="numeric" aria-label={'Cases of '+label(p)} placeholder="Cases" min="0" max="999" step="1" value={qty[p.id]||''} onChange={e=>change({...qty,[p.id]:Number(e.target.value)})}/></label>)}{!products.length&&<p>No active products available.</p>}</div>
 <label>Confirmed delivery date (optional)<input type="date" value={date} onChange={e=>schedule(e.target.value)}/><small>{date?'A Square draft will be queued when you confirm.':'Leave blank to confirm the order before scheduling delivery.'}</small></label>
 <label>Order notes<input maxLength={500} value={note} onChange={e=>write(e.target.value)}/></label></>}
 </fieldset>
 {review&&<section className="xm-order-review" aria-label="Review customer order">
  <h3>Review Order</h3>
  <strong>{customer?.business_name}</strong>
  <small>Confirmation email: {customer?.contact_email||customer?.email||'No email on file'}</small>
  {!review.quote.requires_quote&&<div className="xm-manual-prices"><label><input type="checkbox" checked={custom} disabled={busy} onChange={e=>{setCustom(e.target.checked);setPrices({});setDirty(true)}}/> Custom case prices (this order only)</label>
  {custom&&<><small>Leave a field blank to keep the regular account price. Review the updated subtotal before confirming.</small>{(review.quote.base_quote||review.quote).items.map(item=><label className="xm-manual-price-field" key={item.product_id}><span>{item.product_name}<small>Regular account price: {money(item.effective_price)} / case{item.standard_price!==item.effective_price?' · Catalog tier: '+money(item.standard_price):''}</small></span><input type="text" inputMode="decimal" autoComplete="off" aria-label={'Custom case price for '+item.product_name} placeholder={String(item.effective_price)} value={prices[item.product_id]||''} disabled={busy} onChange={e=>{setPrices({...prices,[item.product_id]:e.target.value});setDirty(true)}}/></label>)}</>}
  {dirty&&<small role="status">Prices have changed. Review before confirming.</small>}</div>}
  <div className="xm-review-lines">{review.quote.items.map(item=><div key={item.product_id}><span>{label(products.find(p=>p.id===item.product_id)||{brand:item.brand,product_name:item.product_name,sku:item.sku})}<small>{item.quantity_cases} cases{item.effective_price==null?'': ' × '+money(item.effective_price)}{item.custom_unit_price_cents!=null?' · Custom (was '+money(item.base_effective_price)+')':''}</small></span><strong>{item.line_total==null?'Quote':money(item.line_total)}</strong></div>)}</div>
  <div className="xm-review-total"><strong>{review.quote.requires_quote?'Quote required':'Order subtotal'}</strong><strong>{review.quote.requires_quote?'Pending':money(review.quote.subtotal)}</strong></div>
  <small>{review.quote.requires_quote?'A quote request will be emailed; no invoice will be created yet.':date?'Confirming schedules delivery and queues an unsent Square draft invoice.':'Confirming saves the order and emails the customer. The draft invoice will be queued once a delivery date is set.'}</small>
 </section>}
 {customer&&<div className="xmbar"><button type="submit" className="primary" disabled={busy||saving||!selected.length}>{busy?'Please wait…':review?(dirty?'Review Updated Prices':review.quote.requires_quote?'Create Quote Request':'Confirm & Create Order'):'Review Pricing'} · {selected.reduce((n,p)=>n+qty[p.id],0)} cases</button>{review&&<button type="button" className="outline" disabled={busy} onClick={()=>{show(null);resetPrices();say('')}}>Edit Order</button>}</div>}
 {msg&&<p role="status">{msg}</p>}</form>
}
