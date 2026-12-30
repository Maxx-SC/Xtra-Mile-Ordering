import {uiLabel} from './uiLabels.js'
import {archiveAccount,squareAction,runQueue} from './accountBatch.js'
import {tiersFor,groupFor,caseTier,limitFor} from './catalog.js'
import Retailers from './Retailers.jsx'
import {AddressBook,Split,Manifest,useLocations} from './Locations.jsx'
import {ReviewDelivery} from './PartnerActions.jsx'
import ConfirmDeliveryAddress,{addressReviewKey,requiresAddressConfirmation} from './ConfirmDeliveryAddress.jsx'
import {rebuild,receiptMessage} from './partnerFlow.js'
import PortalEntry from './PortalEntry.jsx'
import {rememberLogin} from './loginStorage.js'
import CanLabel from './CanLabel.jsx'
import Activation from './Activation.jsx'
import NewCustomer,{activationNotice} from './NewCustomer.jsx'
import {AssistedOrder,RequestReset,ChangePassword} from './AccountTools.jsx'
import {lifetimeOrders} from './partner.js'
import Partner from './Partner.jsx'
import {Preferences} from './Campaigns.jsx'
import ThemePicker from './ThemePicker.jsx'
import {orderLabel,countLabel} from './orderText.js'
import Admin from './Admin.jsx';
import React,{useEffect,useMemo,useState,useRef} from 'react';
import {supabase} from './main.jsx';
const money=n=>Number(n).toLocaleString('en-US',{style:'currency',currency:'USD'});
const fields=[['business_name','Business name'],['contact_name','Contact name'],['phone','Phone'],['delivery_address','Delivery address'],['city','City'],['state','State'],['zip_code','ZIP code']];
function retailerProfile(row){
 if(!row)return row
 const unnamed=!row.business_name?.trim()||/^pending business info(?:rmation)?$/i.test(row.business_name.trim())
 const missing=fields.filter(([key])=>key==='business_name'?unnamed:!row[key]?.trim()).map(([key,label])=>key==='phone'?'Phone (optional)':label)
 return {...row,unnamed,business_name:unnamed?'Incomplete Business Profile':row.business_name,missing}
}
function ProfileRequest({account}){
 const [open,toggle]=useState(false)
 if(!account.missing.length)return null
 const to=(account.contact_email||account.email)?.trim()||''
 const valid=/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(to)
 const subject='Your Xtra-Mile wholesale profile'
 const body=['Hi'+(account.contact_name?.trim()?' '+account.contact_name.trim():'')+',','','Could you reply with the following details so I can complete your wholesale profile?','',...account.missing.map(field=>'• '+field),'','Thank you,','Maxx Baldino','Xtra-Mile Beverage Company'].join('\n')
 return <div style={{maxWidth:440,marginTop:10}}>
 <p>Missing · {account.missing.join(', ')}</p>
 <button type="button" className="outline" aria-expanded={open} onClick={()=>toggle(!open)}>{open?'Close Request':'Request Missing Information'}</button>
 {open&&<div><p><strong>Email draft</strong> · {valid?to:'No valid email on file'}</p>
 <p style={{whiteSpace:'pre-wrap'}}>{body}</p>
 {valid&&<a className="text-link" href={'mailto:'+encodeURIComponent(to).replace('%40','@')+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)}>Open In Email App</a>}
 </div>}
 </div>
}
function SettingsForm({profile,email,onSaved,preview=false}){
 const original=()=>Object.fromEntries(fields.map(([key])=>[key,key==='business_name'&&profile.unnamed?'':profile[key]||'']))
 const [values,set]=useState(original),[busy,lock]=useState(false),[message,say]=useState('')
 const dirty=JSON.stringify(values)!==JSON.stringify(original())
 async function save(e){
  e.preventDefault()
  if(!dirty||busy)return
  if(preview){onSaved(retailerProfile({...profile,...values}));say('Preview updated for this session.');return}
  lock(true);say('')
  try{
   const {data,error}=await supabase.rpc('xm_save_retailer_profile',{details:values,expected_update:profile.updated_at})
   if(error)throw error
   if(!data?.updated_at)throw Error('Refresh to verify your changes.')
   onSaved(retailerProfile({...profile,...data}))
   set(Object.fromEntries(fields.map(([k])=>[k,data[k]||''])))
   say('Account information saved.')
  }catch(err){say(err.message||'Unable to save. Please try again.')}finally{lock(false)}
 }
 return <article className="pc" style={{maxWidth:820,margin:'24px auto'}}>
 <h2>Account Settings</h2><p>Sign-in email · {email}</p><p>Approval status · {profile.approval_status}</p>
 <p>For changes to scheduled deliveries, contact Xtra-Mile directly.</p>
 <form onSubmit={save}>
 {['Business & Contact Information','Delivery Address'].map((title,i)=><section key={title} style={{margin:'20px 0'}}>
 <h3>{title}</h3><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,240px),1fr))',gap:14}}>
 {fields.slice(i?3:0,i?7:3).map(([key,label])=><label style={{display:'grid',gap:5}} key={key}>{label}{key==='phone'?' (optional)':''}
 <input style={{width:'100%',minWidth:0}} disabled={busy} required={key!=='phone'} type={key==='phone'?'tel':'text'} maxLength={{phone:35,state:2,zip_code:10,delivery_address:250}[key]||140} autoComplete={{business_name:'organization',contact_name:'name',phone:'tel',delivery_address:'street-address',city:'address-level2',state:'address-level1',zip_code:'postal-code'}[key]} value={values[key]} onChange={e=>{set({...values,[key]:e.target.value});say('')}}/></label>)}
 </div></section>)}
 <div className="pr"><button type="submit" className="action" disabled={busy||!dirty}>{busy?'Saving…':'Save Changes'}</button>
 {dirty&&<button type="button" disabled={busy} onClick={()=>{set(original());say('')}}>Discard Changes</button>}</div>
 <p role="status">{message}</p></form></article>
}
export default function App(){
 const [sample,setSample]=useState(()=>retailerProfile({id:'admin-preview',business_name:'Harbor Market',contact_name:'Sample Buyer',email:'buyer@example.invalid',delivery_address:'123 Sample Street',city:'Charleston',state:'SC',zip_code:'29403',approval_status:'approved'}))
 const [query,filterAccounts]=useState('')
 const [inboxOk,inboxLoaded]=useState(false)
 const [readiness,readyStatus]=useState({})

 const [recover,recovering]=useState(false)
 const checkoutLock=useRef(false), requestRef=useRef(null);
 const [session,setSession]=useState(null),[profile,setProfile]=useState(null),[admin,setAdmin]=useState(false),[products,setProducts]=useState([]),[prices,setPrices]=useState([]),[orders,setOrders]=useState([]),[customers,setCustomers]=useState([]);
 const [matrix,setMatrix]=useState(null),[source,setSource]=useState(null),[accepted,accept]=useState(null)
 const [preparing,prepare]=useState(false),[historyState,historyStatus]=useState('loading')
 const activeUser=useRef(null)
 activeUser.current=session?.user?.id
 const accountRates=matrix?.account===profile?.id?matrix?.prices:null
 async function rates(account){
  const {data,error}=await supabase.rpc('xm_partner_case_prices')
  if(error||!data?.prices||data.account!==account)throw Error('Could not verify account pricing. Please refresh before submitting.')
  setMatrix(data)
  return data.prices
 }
 useEffect(()=>{
  if(admin||profile?.approval_status!=='approved')return
  rates(profile.id).catch(e=>setError(e.message))
 },[profile?.id,profile?.approval_status,admin])
 const [authMode,setAuthMode]=useState('login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[details,setDetails]=useState({state:'SC'}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[search,setSearch]=useState(''),[brand,setBrand]=useState('All brands'),[cart,setCart]=useState({}),[tab,setTab]=useState('home'),[notes,setNotes]=useState('');
 useEffect(()=>{if(!supabase)return;supabase.auth.getSession().then(({data})=>setSession(data.session));const {data:{subscription}}=supabase.auth.onAuthStateChange((event,s)=>{if(event==='PASSWORD_RECOVERY')recovering(true);if(s)setPassword('');if(event==='SIGNED_IN'||event==='TOKEN_REFRESHED'){setTimeout(()=>supabase.auth.getSession().then(({data})=>setSession(data.session)),0)}else setSession(s)});return()=>subscription.unsubscribe()},[]);
 useEffect(()=>{inboxLoaded(false);reportDirectory({});readyStatus({});setMatrix(null);setSource(null);accept(null);historyStatus("loading");setProfile(null);setAdmin(false);setProducts([]);setPrices([]);setOrders([]);setCustomers([]);setCart({});setNotes('');setTab('home');requestRef.current=null;if(session?.user)loadIdentity(session.user.id)},[session?.user?.id]);
 useEffect(()=>{
  if(!profile?.id||admin||profile.approval_status!=='approved')return
  const sync=()=>{if(!document.hidden)loadOrders(profile.id)}
  const timer=window.setInterval(sync,60000)
  window.addEventListener('focus',sync)
  return ()=>{window.clearInterval(timer);window.removeEventListener('focus',sync)}
 },[profile?.id,admin,profile?.approval_status])
 useEffect(()=>{
  if(admin||profile?.approval_status!=='pending'||!session?.user?.id)return
  let live=true,running=false
  const uid=session.user.id
  async function watch(){
   if(!live||running||document.hidden)return
   running=true
   try{
    const {data,error}=await supabase.from('customers').select('approval_status').eq('user_id',uid).maybeSingle()
    if(live&&activeUser.current===uid&&!error&&data&&data.approval_status!=='pending'){
     await loadIdentity(uid)
     if(live&&activeUser.current===uid)setNotice('')
    }
   }finally{running=false}
  }
  const timer=setInterval(watch,10000)
  window.addEventListener('focus',watch)
  document.addEventListener('visibilitychange',watch)
  return ()=>{live=false;clearInterval(timer);window.removeEventListener('focus',watch);document.removeEventListener('visibilitychange',watch)}
 },[admin,profile?.approval_status,session?.user?.id])
 async function loadIdentity(uid){const [{data:p,error:e},{data:a}]=await Promise.all([supabase.from('customers').select('id,user_id,business_name,contact_name,email,phone,delivery_address,city,state,zip_code,approval_status,payment_terms,created_at,updated_at').eq('user_id',uid).maybeSingle(),supabase.rpc('is_admin')]);if(e)setError(e.message);setProfile(retailerProfile(p));setAdmin(a===true);if(a===true)await Promise.all([loadAdmin(),loadCatalog()]);else if(p?.approval_status==='approved')await Promise.all([loadCatalog(),loadOrders(p.id)])}
 async function loadCatalog(){const [{data:p,error:e},{data:t,error:te}]=await Promise.all([supabase.from('products').select('id,sku,brand,product_name,flavor,strength_mg,units_per_case,active,image_url,description,created_at,updated_at').eq('active',true).order('brand').order('product_name'),supabase.from('pricing_tiers').select('product_id,tier_number,min_cases,max_cases,price_per_case')]);if(e||te)setError(e?.message||te?.message);setProducts(p||[]);setPrices(t||[]);return e||te?null:p}
 async function loadOrders(account=profile?.id){
  if(!account)return
  const uid=activeUser.current
  try{const rows=await lifetimeOrders(supabase,account);if(uid===activeUser.current){setOrders(rows);historyStatus('ready')}}
  catch(e){if(uid===activeUser.current){setOrders([]);historyStatus('failed');setError(e.message)}}
 }
 async function loadAdmin(){
   setError('')
   const base='id,created_at,order_status,accepted_at,subtotal,requires_quote,customer_id,confirmed_delivery_date,square_invoice_number,square_invoice_status,invoice_due_date'
   const summary=base+',invoice_sync_status,is_test,square_environment,requested_delivery_date'
   async function read(fields){
     const rows=[]
     const seen=new Set()
     for(let start=0;;start+=200){
       const page=await supabase.from('orders').select(fields)
         .order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,start+199)
       if(page.error)return page
       for(const row of page.data){
         if(!seen.has(row.id)){seen.add(row.id);rows.push(row)}
       }
       if(page.data.length<200)return {data:rows,error:null}
     }
   }
   const orderDetails=summary+',xm_order_stops(stops),order_items(quantity_cases,line_total,product_id,products(brand,sku,product_name,flavor,units_per_case))'
   const [accounts,detail,archive,verification,aliases]=await Promise.all([
     supabase.from('customers').select('id,user_id,business_name,contact_name,email,contact_email,phone,delivery_address,city,state,zip_code,approval_status,payment_terms,created_at,updated_at,is_test,square_customer_sync_status,square_customer_id').order('created_at',{ascending:false}),
     read(orderDetails+',square_invoice_id,xm_invoice_records(id,reference,recorded_at,undone_at)').then(result=>result.error?read(orderDetails+',square_invoice_id').then(r=>r.error?read(orderDetails):r):result),supabase.rpc('xm_portal_archive',{}),supabase.rpc('xm_retailer_readiness'),supabase.from('xm_square_customer_merge_aliases').select('alias_id,canonical_id,customer_id')
   ])
   readyStatus(verification?.data||{})
   if(verification?.error)setError('Unable to verify account emails. Refresh Accounts.')
   let result=detail
   if(result.error)result=await read(summary)
   if(result.error)result=await read(base)
   if(accounts.error||result.error)setError(accounts.error?.message||result.error.message)
   else if(detail.error)setError('Limited reporting. Some order details are unavailable. '+detail.error.message)
   if(archive.error){setError('Account archive unavailable. Refresh Accounts before making changes.');setCustomers([])}
   else setCustomers((accounts.data||[]).map(c=>({...retailerProfile(c),archive:archive.data?.[c.id],square_aliases_available:!aliases.error,square_customer_aliases:aliases.error?[]:(aliases.data||[]).filter(a=>a.customer_id===c.id&&a.canonical_id===c.square_customer_id).map(a=>a.alias_id)})))
   if(aliases.error)setError('Historical Square customer aliases unavailable. Review linked accounts before reconciling histories.')
   inboxLoaded(!accounts.error&&!archive.error&&!verification.error&&!result.error&&!detail.error&&accounts.data.length<1000)
   const channels=await supabase.rpc('xm_order_channels')
   setOrders((result.data||[]).map(o=>({...o,channel:channels.error?'Order':channels.data?.[o.id]||'Portal'})))
 }
 async function submitAuth(e){
  e.preventDefault()
  const form=new FormData(e.currentTarget)
  const email=form.get('email').trim(), password=form.get('password')
  rememberLogin(authMode==='login' && form.has('remember'))
  setBusy(true);setError('');setNotice('');try{if(authMode==='register'){if(!details.business_name?.trim())throw Error('Business name is required');
   const first_name=details.first_name?.trim(), last_name=details.last_name?.trim()
   if(!first_name||!last_name)throw Error('First and last name are required.')
   const registration={...details,first_name,last_name,contact_name:first_name+' '+last_name}
   const {data,error:e}=await supabase.auth.signUp({email,password,options:{data:registration}});
   if(e)throw e;setNotice(data.session?'Account created. Your business account approval is pending.':'Account created. Confirm your email so Xtra-Mile can review your application. Once approved, sign in with your existing password.')}else{const {error:e}=await supabase.auth.signInWithPassword({email,password});if(e)throw e}}catch(e){setError(e.message)}finally{rememberLogin(false);setBusy(false)}}
 const [directory,reportDirectory]=useState({})
 const [archived,showArchive]=useState(false)
 const active=customers.filter(c=>!c.archive),inactive=customers.filter(c=>c.archive)
 async function toggleArchive(c){
   const restore=!!c.archive
   const action=restore?'Restore '+c.business_name+' to '+c.archive.previous+' status?':'Deactivate '+c.business_name+' and archive in the portal? This blocks new wholesale orders and removes the account from active lists.'
   if(busy||!window.confirm(action+' Existing orders, invoices and Square POS history stay unchanged.'))return
   setBusy(true);setError('');setNotice('')
   try{
     await archiveAccount(supabase,c)
     await loadAdmin()
     setNotice(c.business_name+(restore?' restored.':' archived.'))
   }catch{setError('Could not confirm this change. Refresh Accounts and check the current status before retrying.')}
   finally{setBusy(false)}
 }
 async function saveCustomerProfile(account,changes){
   if(!admin||!activeUser.current||account.archive||busy)throw Error('Editing is unavailable. Check the account and try again.')
   const user=activeUser.current
   setBusy(true)
   try{
     const emailKey=account.user_id?'contact_email':'email'
     const editable=[...fields.map(([key])=>key),emailKey]
     const allowed=Object.fromEntries(editable.filter(key=>Object.hasOwn(changes,key)).map(key=>[key,changes[key]]))
     if(!Object.keys(allowed).length)throw Error('No profile changes to save.')
     let request=supabase.from('customers').update(allowed).eq('id',account.id).eq('updated_at',account.updated_at)
     if(Object.hasOwn(allowed,'email'))request=request.is('user_id',null)
     const {data,error}=await request.select('id,updated_at,email,contact_email,'+fields.map(([key])=>key).join(','))
     if(error)throw Error('Could not verify the save. Refresh Accounts before retrying.')
     if(data?.length!==1||!data[0]?.updated_at)throw Error('This account changed or is no longer editable. Refresh Accounts before retrying.')
     if(user!==activeUser.current)throw Error('Your session changed. Refresh Accounts to check the result.')
     const row=data[0]
     setCustomers(old=>old.map(c=>c.id===row.id&&c.updated_at===account.updated_at?retailerProfile({...c,...row}):c))
     reportDirectory(old=>{const next={...old};delete next[account.id];return next})
     return retailerProfile({...account,...row})
   }finally{setBusy(false)}
 }
 function describeApproval(data,inviteOnApproval){
     const messages={
       unavailable:'Unable to confirm the Square change. Refresh and check the directory before retrying.',
       new:'No matching email, phone or portal reference found. Approval will create a Square customer.',
       match:'Matching Square customer found. Approval will link the existing profile.',
       verified:'Square customer link verified.',
       created:'Approved. New Square customer created.',
       linked:'Approved and linked to Square.',
       existing:'Already approved and linked.',
       rejected:'Change this account to Pending before approval.',
       review:'Possible duplicate or conflicting customer information. Review the Square directory before approving.',
       incomplete:'Complete the business, contact and delivery details before approval.',
       verify:'Verify the account email before approval.',
       linked_conflict:'The saved Square ID does not match the business and delivery address. Review the mapping before invoicing.',
       linked_duplicate:'The saved Square ID matches, but another Square record has the same business and address. Review both profiles and their sales history; no mapping was changed.',
       linked_contact_review:'Square business and location match, but the billing/contact email differs. Review the Square billing contact separately; nothing was changed.',
       blocked:'Square creation or linking blocked. Review archived ownership and existing customer references.',
       too_many:'Square directory search incomplete. No change made.',
       phone:'Check the US phone number before approval.',
       refresh:'Account changed. Review the latest details before trying again.',
       config:'Square production settings need review.',
       reconcile:'Square may already have this customer. Refresh and check the directory before retrying.',
       test:'Test accounts are excluded from the live directory.'
     }
     if(!messages[data.result])throw Error()
     const mail={sent:' Welcome email accepted by Resend.',accepted:' Email accepted. Verify the queue before any follow-up.',reserved:' Email reserved but sending could not be verified. Check Resend before retrying.',held:' Welcome email not sent directly. Check welcome eligibility and queue.'}
     return messages[data.result]+(mail[data.welcome]||'')+(inviteOnApproval?activationNotice(data):'')
 }
 const bulkLock=useRef(false)
 async function runBatch(action,rows,keepGoing,progress){
   const actor=activeUser.current
   if(!admin||!actor||busy||bulkLock.current)throw Error()
   bulkLock.current=true
   setBusy(true);setError('');setNotice('')
   try{
     await runQueue(rows,async c=>{
       if(action==='Archive'||action==='Restore'){
         await archiveAccount(supabase,c)
         return {ok:true,text:action==='Restore'?'Restored':'Archived'}
       }
       if(action!=='Approve')throw Error()
       const invite=c.user_id===null
       const data=await squareAction(supabase,c,false,null,invite)
       const text=describeApproval(data,invite)
       const report=data.result==='review'&&data.candidates?.length?{version:c.updated_at,candidates:data.candidates,allowSeparate:data.allowSeparate===true}:text
       if(actor===activeUser.current)reportDirectory(old=>({...old,[c.id]:report}))
       return {text,ok:['created','linked','existing'].includes(data.result),
         stop:['config','reconcile','unavailable'].includes(data.result)||data.activation==='limited'}
     },()=>actor===activeUser.current&&keepGoing(),progress)
     if(actor===activeUser.current)await loadAdmin()
   }finally{bulkLock.current=false;setBusy(false)}
 }
 async function updateCustomer(c,status,choice){
   if(busy)return
   const check=status==='check'
   const sync=check||(status==='approved'&&c.is_test!==true)
   const inviteOnApproval=status==='approved'&&c.user_id===null&&c.is_test===false&&c.approval_status==='pending'
   const warning=inviteOnApproval?' Approval will email a password setup link to '+c.email+' with access to this account and its orders.':''
   if(inviteOnApproval&&!choice&&!window.confirm('Approve '+c.business_name+' after Square verification?'+warning))return
   if(choice?.separate&&!window.confirm('Create a DISTINCT Square customer for '+c.business_name+' only if you verified a separate business ownership? Archived accounts and their sales history remain unchanged.'+warning))return
   if(choice&&!choice.separate&&!window.confirm('Approve '+c.business_name+' and update Square customer '+choice.id+(c.user_id?' with the submitted business name and contact,':' with the business as first name, no last name,')+' email, phone and delivery address? Verify this is the same business and location.'+warning))return
   if(!sync&&status!=='approved'&&!window.confirm('Change '+c.business_name+' to '+status+'? This prevents ordering.'))return
   setBusy(true);setError('');setNotice('')
   const report=text=>reportDirectory(old=>({...old,[c.id]:text}))
   try{
     if(!sync){
       const {data,error}=await supabase.from('customers').update({approval_status:status}).eq('id',c.id).eq('updated_at',c.updated_at).select('id')
       if(error||data?.length!==1)throw Error()
       report('');await loadAdmin();return
     }
     report(check?'Checking Square…':'Connecting to Square…')
     const data=await squareAction(supabase,c,check,choice,inviteOnApproval)
     if(data.result==='review'&&data.candidates?.length){
      report({version:c.updated_at,candidates:data.candidates,allowSeparate:data.allowSeparate===true})
      return
     }
     const result=describeApproval(data,inviteOnApproval)
     if(!check||data.result==='refresh')await loadAdmin()
     report(result)
     if(!check&&['created','linked','existing'].includes(data.result))setNotice(c.business_name+' · '+result)
   }catch{
     if(!check)await loadAdmin()
     report(check?'Could not verify Square. Check your admin session and retry.':'Approval was not verified. Check the refreshed status and Square directory before retrying.')
   }finally{setBusy(false)}
 }
 async function confirmDelivery(id,deliveryDate){
   if(busy||deliveryDate===undefined)return
   const order=orders.find(x=>x.id===id)
   if(!order||!window.confirm(deliveryDate===null?'Confirm order #'+id.slice(0,8)+' for the customer? Delivery will remain unscheduled and no invoice will be created.':'Approve '+deliveryDate+' for order #'+id.slice(0,8)+'? Eligible live orders will queue an unsent Square draft.'))return
   setBusy(true);setError('');setNotice('')
   try{
     const {error}=await (deliveryDate===null?supabase.rpc('xm_accept_wholesale_order',{p_order_id:id}):supabase.rpc('confirm_wholesale_delivery',{p_order_id:id,p_delivery_date:deliveryDate}))
     if(error)throw error
     setNotice(deliveryDate===null?'Order confirmed. Set its date later under Upcoming.':'Delivery scheduled. Check Orders shortly for the Square draft. Publish manually after delivery and customer acceptance.')
     await loadAdmin()
   }catch(e){await loadAdmin();setError(e.message+' Verify order status before retrying.')}finally{setBusy(false)}
 }
 const [deliveryDates,setDeliveryDates]=useState({});
 const brands=useMemo(()=>['All brands',...new Set(products.map(p=>p.brand))], [products]);
 const shown=products.filter(p=>(brand==='All brands'||p.brand===brand)&&`${p.brand} ${p.product_name} ${p.flavor||''} ${p.sku}`.toLowerCase().includes(search.toLowerCase()));
 const selected=products.filter(p=>cart[p.id]>0).map(p=>({...p,quantity:cart[p.id]}));
 const plan=useLocations(admin?sample:profile,admin,selected)
 const brandTotals=Object.fromEntries([...new Set(selected.map(groupFor))].map(b=>[b,selected.filter(p=>groupFor(p)===b).reduce((s,p)=>s+p.quantity,0)]));
 const quote=selected.some(p=>brandTotals[groupFor(p)]>limitFor(p));
 const [addressReview,setAddressReview]=useState(null)
 const reviewKey=addressReviewKey(session?.user?.id,profile?.id,plan.stops,quote)
 useEffect(()=>{setAddressReview(null)},[reviewKey,tab,plan.loaded,admin])
 const tierFor=p=>caseTier(p,brandTotals[groupFor(p)]);
 const standard=(p,tier)=>prices.find(t=>t.product_id===p.id&&t.tier_number===tier)?.price_per_case;
 const priceFor=(p,tier,n=tiersFor(p)[tier-1]?.[0])=>admin?standard(p,tier):accountRates?.[p.id]?.[n-1]
 const currentPrice=p=>priceFor(p,tierFor(p),brandTotals[groupFor(p)])
 const priceBand=(p,t)=>{
  if(admin)return standard(p,t)==null?'—':money(standard(p,t))
  const [loCase,hiCase]=tiersFor(p)[t-1]
  const a=accountRates?.[p.id]?.slice(loCase-1,hiCase)
  if(!a||a.length!==hiCase-loCase+1||a.some(v=>v==null))return '—'
  const lo=Math.min(...a),hi=Math.max(...a)
  return money(lo)+(lo===hi?'':'–'+money(hi))
 }
 async function reorder(o){
  const buyer=admin?sample:profile
  if(preparing||busy||o.customer_id!==buyer.id)return
  if((caseCount||notes)&&!window.confirm('Replace the current cart and notes with a fresh cart from this order?'))return
  const uid=activeUser.current
  prepare(true);setError('');setNotice('')
  try{
   const latest=admin?products:await loadCatalog()
   if(!latest)throw Error('Unable to refresh the catalog. Your cart was not replaced.')
   if(!admin)await rates(buyer.id)
   if(uid!==activeUser.current)return
   const {cart:next,flags}=rebuild(o,latest)
   plan.restore(o.xm_order_stops?.stops,flags);setSource({order:o,flags});accept(null);setCart(next);setNotes('');setTab('cart');window.scrollTo(0,0)
  }catch(e){setError(e.message);window.scrollTo(0,0)}finally{prepare(false)}
 }
 const total=selected.reduce((s,p)=>s+p.quantity*Number(currentPrice(p)||0),0);
 const complete=selected.every(p=>currentPrice(p)!=null);
 const caseCount=selected.reduce((s,p)=>s+p.quantity,0);
 const estimate=quote?'Custom quote':complete?money(total):'Pricing unavailable';
 const linePrice=p=>quote?'Pending quote':currentPrice(p)!=null?money(currentPrice(p)):'Unavailable';
 const lineTotal=p=>quote?'Pending quote':currentPrice(p)!=null?money(p.quantity*Number(currentPrice(p))):'Unavailable';
 const changes=source?[...source.flags]:[]
 if(source){
  if(quote)changes.push('Your order requires a custom quote at 31+ cases of 12-packs or 16+ other cases per brand.')
  if(['new','pending','scheduled','confirmed'].includes(source.order.order_status))changes.push('The original order is still open. Submitting creates another order. To change the first one, use My Orders.')
  for(const p of selected){
   const old=source.order.order_items.find(l=>l.product_id===p.id)
   if(!old||quote)continue
   const was=old.unit_price??(old.line_total==null?null:Number(old.line_total)/old.quantity_cases)
   if(was==null)changes.push(orderLabel(p)+': no prior price to compare.')
   else if(Number(was)!==Number(currentPrice(p)))changes.push(orderLabel(p)+': '+money(was)+' → '+linePrice(p)+' per case.')
  }
 }
 const changeKey=JSON.stringify(changes)
 const reviewNeeded=changes.length>0&&accepted!==changeKey
 async function checkout(confirmedKey=null){if(admin||checkoutLock.current||busy||!selected.length)return;setError('');setNotice('');if(reviewNeeded||!plan.loaded||plan.invalid||plan.busy)return;if(!quote&&!complete){setError('One or more products are missing pricing.');return}
 if(requiresAddressConfirmation(plan)&&confirmedKey!==reviewKey){setAddressReview(reviewKey);return}
 setAddressReview(null);checkoutLock.current=true;setBusy(true);try{
 const fresh=await rates(profile.id)
 if(selected.some(p=>!fresh[p.id]))throw Error('An item is no longer available. Remove it or refresh the catalog.')
 if(!quote&&selected.some(p=>fresh[p.id][brandTotals[groupFor(p)]-1]!==currentPrice(p))){
  accept(null);throw Error('Pricing has changed. Review the updated cart before submitting again.')
 }
 const payload={p_items:selected.map(p=>({product_id:p.id,quantity_cases:p.quantity})).sort((a,b)=>a.product_id.localeCompare(b.product_id)),p_requested_delivery_date:null,p_customer_notes:notes||null,...(plan.active?{p_stops:plan.stops}:{})};const fingerprint=JSON.stringify([session.user.id,payload]);const storageKey='xm-checkout:'+session.user.id;let previous=requestRef.current;try{previous=previous||JSON.parse(sessionStorage.getItem(storageKey)||'null')}catch{}if(previous&&previous.fingerprint!==fingerprint)throw Error('An earlier submission has an uncertain outcome. Check My orders and restore the original cart and notes before retrying.');if(!previous){previous={fingerprint,id:crypto.randomUUID()};requestRef.current=previous;try{sessionStorage.setItem(storageKey,JSON.stringify(previous))}catch{}}const {data,error:e}=await supabase.rpc(plan.active?'xm_checkout_stops':'place_wholesale_order',{...payload,p_checkout_request_id:previous.id});if(e)throw e;if(!data?.order_id)throw Error('Order response missing ID. Retry the same order.');requestRef.current=null;try{sessionStorage.removeItem(storageKey)}catch{}plan.reset();setSource(null);accept(null);setCart({});setNotes('');const receipt=receiptMessage({id:data.order_id,created_at:new Date(),requires_quote:data.requires_quote})
 setNotice(receipt);setTab('orders');window.scrollTo(0,0)
 const buyer=session.user.id
 void supabase.functions.invoke('xm-order-received',{body:{id:data.order_id}}).then(({data:sent,error})=>{
  if(activeUser.current===buyer&&(error||sent?.result!=='accepted'))setNotice(old=>old===receipt?old+' Email receipt unverified. Your order is saved.':old)
 }).catch(()=>{})
 await loadOrders()}catch(e){setError(e.message);window.scrollTo(0,0)}finally{checkoutLock.current=false;setBusy(false)}}
 const setQty=(id,n)=>setCart(old=>({...old,[id]:Math.max(0,Math.min(999,Number(n)||0))}));
 function quantityBreaks(){
  return <div aria-live="polite">{Object.entries(brandTotals).map(([b,n])=>{
   const items=selected.filter(p=>groupFor(p)===b)
   const tier=tierFor(items[0])
   function rates(t){
    const amounts=items.map(p=>t===tier?currentPrice(p):priceFor(p,t))
    if(amounts.some(a=>a==null))return null
    return [...new Set(amounts.map(Number))].sort((a,b)=>a-b)
   }
   const current=rates(tier),base=rates(1),next=tier<3&&tier?rates(tier+1):null
   const range=a=>money(a[0])+(a.length>1?'–'+money(a[a.length-1]):'')
   return <div key={b} style={{background:'var(--soft)',color:'var(--ink2)',borderRadius:10,padding:'9px 12px',marginBottom:8,fontSize:13,lineHeight:1.55}}>
    <strong>{items[0].brand} · {countLabel(n,'case')}</strong>
    <div>{quote?'Pending quote':!current?'Price unavailable':<>
     {tier>1&&base&&range(base)!==range(current)&&<><s>{range(base)}</s> → </>}
     <b>{range(current)}/case</b>
     {next&&range(next)!==range(current)&&<div>At {tiersFor(items[0])[tier][0]} cases · {range(next)}/case</div>}
     {tier===3&&<div>{limitFor(items[0])+1}+ cases · Custom quote</div>}
    </>}</div>
   </div>
  })}</div>
 }
 const renderPartner=()=>{
  const viewer=admin?sample:profile
  const history=admin?products.filter(p=>p.active&&Number(priceFor(p,1))>0).slice(0,3).map((p,i)=>{
   const created_at=new Date(Date.now()-(7+i*14)*86400000).toISOString()
   const subtotal=Number(priceFor(p,1))*(i+1)
   return {id:'sample-'+(i+1),customer_id:sample.id,order_status:'delivered',created_at,confirmed_delivery_date:created_at.slice(0,10),subtotal,
    order_items:[{product_id:p.id,quantity_cases:i+1,line_total:subtotal}]}
  }):orders
  return <><Partner plan={plan} reorder={reorder} loading={preparing||(!admin&&historyState==='loading')} failed={!admin&&historyState==='failed'} key={viewer.id} profile={viewer} orders={history} demo={admin}
    settings={<><AddressBook plan={plan}/><SettingsForm preview={admin} profile={viewer} email={admin?viewer.email:session.user.email} onSaved={admin?setSample:setProfile}/></>}
    {...{products,priceFor,tab,setTab,caseCount,cart,setQty}} loadOrders={()=>{if(!admin)loadOrders()}}/>
  {tab==='catalog'?<><div className="section-head"><h2>Our Portfolio</h2><span className="muted">{countLabel(shown.length,'product')}</span></div><div className="filters"><input aria-label="Search beverages" placeholder="Type to search" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter by brand" value={brand} onChange={e=>setBrand(e.target.value)}>{brands.map(b=><option key={b} value={b}>{uiLabel(b)}</option>)}</select></div><div className="catalog-layout"><div style={{minWidth:0}}>
  {[...new Set(shown.map(p=>p.brand))].map(b=>{
   const group=shown.filter(p=>p.brand===b)
   return <section key={b} style={{marginBottom:30}}>
   {brand==='All brands'&&<h3 style={{display:'flex',alignItems:'center',gap:14,margin:'0 0 14px',fontSize:19}}>{b}<span style={{flex:1,borderTop:'1px solid var(--edge)'}}/><small className="muted" style={{fontSize:12}}>{countLabel(group.length,'product')}</small></h3>}
   <div className="product-grid" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,250px),1fr))'}}>{group.map(p=><article className="product" key={p.id}><div className="product-image"><CanLabel product={p} alt={orderLabel(p)}/></div><div className="product-info"><div className="eyebrow">{p.brand}</div><h3>{p.product_name}</h3><p className="muted">{p.flavor||' '} {p.strength_mg!=null?`· ${p.strength_mg} mg`:''}</p><p className="muted small">{p.units_per_case} units/case</p>{p.description?.trim() && <details open className="tasting-note"><summary>Description</summary><p>{p.description}</p></details>}<div className="price-row">{[1,2,3].map(t=><div key={t}><small>{tiersFor(p)[t-1].join('–')+' cases'}</small><strong>{priceBand(p,t)}</strong></div>)}</div><div className="quantity"><span>Cases</span><button aria-label="Remove case" onClick={()=>setQty(p.id,(cart[p.id]||0)-1)}>−</button><strong>{cart[p.id]||0}</strong><button aria-label="Add case" onClick={()=>setQty(p.id,(cart[p.id]||0)+1)}>+</button></div></div></article>)}</div></section>
  })}
  {!shown.length&&<p>No beverages match this search.</p>}
  </div><aside className="panel live-summary" style={{maxHeight:'calc(100dvh - 90px)',overflowY:'auto'}}><h3>Your Order</h3><p className="muted">{countLabel(caseCount,'case')} · {countLabel(selected.length,'product')}</p>{quantityBreaks()}{selected.length===0?<p className="muted">Add beverages to start your order.</p>:<div className="mini-lines">{selected.map(p=><div className="mini-line" key={p.id}><div><strong>{orderLabel(p)}</strong><small>{p.brand} · {countLabel(p.quantity,'case')} × {linePrice(p)}</small></div><strong>{lineTotal(p)}</strong></div>)}</div>}<div className="summary-total" aria-live="polite"><span>Estimated subtotal</span><strong>{estimate}</strong></div><button className="primary" disabled={!caseCount} onClick={()=>{setTab('cart');window.scrollTo(0,0)}}>Review Order →</button></aside></div>{caseCount>0&&<div className="sticky-cart"><div><small>{countLabel(caseCount,'case')} selected</small><strong aria-live="polite">{estimate}</strong></div><button className="primary" onClick={()=>{setTab('cart');window.scrollTo(0,0)}}>Review Order →</button></div>}</>:tab==='cart'?<><div className="section-head"><h2>Review Your Order</h2></div>
 {source&&<div className="xm-review" role="status"><strong>Reordering #{source.order.id.slice(0,8)}</strong>
 <p>Delivery dates and notes are not copied.</p>
 {changes.length>0&&<><ul>{changes.map((text,i)=><li key={i}>{text}</li>)}</ul>
 {caseCount>0&&<label><input type="checkbox" checked={!reviewNeeded} onChange={e=>accept(e.target.checked?changeKey:null)}/>I reviewed these changes</label>}</>}
 <button onClick={()=>{setTab('orders');window.scrollTo(0,0)}}>My Orders →</button></div>}
 {selected.length===0?<div className="panel"><p>Your cart is empty.</p><button onClick={()=>setTab('catalog')}>Browse Beverages</button></div>:<div className="checkout-layout"><div className="panel"><h3 className="review-heading">Itemized Order</h3><div className="itemized-wrap"><table className="itemized"><thead><tr><th>Product</th><th>Cases</th><th>Price / Case</th><th>Line Total</th></tr></thead><tbody>{selected.map(p=><tr key={p.id}><td><strong>{orderLabel(p)}</strong><small>{p.brand} · {p.units_per_case} units/case</small><small>{quote?'Custom quote':`Tier ${tierFor(p)}`}</small></td><td><div className="cart-actions"><button aria-label={`Remove case of ${orderLabel(p)}`} onClick={()=>setQty(p.id,p.quantity-1)}>−</button><strong>{p.quantity}</strong><button aria-label={`Add case of ${orderLabel(p)}`} onClick={()=>setQty(p.id,p.quantity+1)}>+</button></div></td><td>{linePrice(p)}</td><td><strong>{lineTotal(p)}</strong></td></tr>)}</tbody><tfoot><tr><th colSpan="2">{countLabel(caseCount,'case')} · {countLabel(selected.length,'product')}</th><th>Subtotal</th><th>{estimate}</th></tr></tfoot></table></div><button className="text-link continue-shopping" onClick={()=>setTab('catalog')}>← Continue Shopping</button><Split plan={plan} items={selected} busy={busy}/><ReviewDelivery local={plan.local}/><label>Order notes<textarea rows="3" maxLength="2000" value={notes} onChange={e=>setNotes(e.target.value)}/></label></div><div className="panel summary"><h3>Order Summary</h3>{plan.active&&<Manifest stops={plan.stops} items={selected}/>}{quantityBreaks()}<div className="summary-total"><span>{quote?'Custom quote required':'Estimated account subtotal'}</span><strong>{quote?'Pending quote':complete?money(total):'Pricing unavailable'}</strong></div><p className="muted small">Charleston cutoff: Tuesday, 6 PM ET.</p><button className="primary" disabled={admin||busy||!plan.loaded||!!plan.invalid||plan.busy||reviewNeeded||(!quote&&!complete)} onClick={()=>checkout()}>{admin?'Preview Only · Checkout Disabled':busy?'Submitting…':quote?'Request Custom Quote':'Submit Wholesale Order'}</button></div></div>}
 {addressReview!==null&&addressReview===reviewKey&&requiresAddressConfirmation(plan)&&!plan.invalid&&!busy&&<ConfirmDeliveryAddress stops={plan.stops} items={selected} quote={quote} onCancel={()=>setAddressReview(null)} onEdit={()=>{setAddressReview(null);requestAnimationFrame(()=>{const destinations=document.getElementById('partner-delivery-addresses');destinations?.scrollIntoView({block:'start'});destinations?.querySelector('input:checked,input')?.focus({preventScroll:true})})}} onConfirm={()=>checkout(addressReview)}/>}</>:null}</>
 }
 if(!supabase)return <main className="shell"><h1>XTRA-MILE</h1><div className="panel"><h2>Configuration Required</h2><p>Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your Vercel project environment variables, then redeploy.</p></div></main>;
 if(session&&(recover||session.user.user_metadata?.xm_setup_password===true))return <ChangePassword activation={session.user.user_metadata?.xm_setup_password===true} close={async message=>{await supabase.auth.signOut();recovering(false);setPassword('');setAuthMode('login');setNotice(message)}}/>
 if(!session)return <PortalEntry {...{authMode,email,setEmail,password,setPassword,fields,details,setDetails,submitAuth,busy,error,notice}}
   switchMode={mode=>{setAuthMode(mode);setPassword('');setError('');setNotice('')}}
   reset={<RequestReset email={email} back={()=>setAuthMode('login')}/>}/>
 return <>{(admin||profile?.approval_status==='approved')&&<ThemePicker key={admin?'admin':'partner'} preview={false} partner={!admin}/>}<header><div className="header-inner"><div className="logo">XTRA<span>—</span>MILE <small>BEVERAGE COMPANY</small></div><div className="header-right">{session?.user&&<><span className="muted desktop">{session.user.email}</span><button className="subtle" onClick={()=>supabase.auth.signOut()}>Sign Out</button></>}</div></div></header><main className="shell">{error&&<div className="alert error" role="alert">{error}<button className="dismiss" onClick={()=>setError('')}>×</button></div>}{notice&&<div className="alert success" role="status">{notice}<button className="dismiss" onClick={()=>setNotice('')}>×</button></div>}
 { admin?<><Admin products={products} archiveControl={{updateCustomer,directory,readiness,inboxOk,openAccount:c=>{showArchive(false);filterAccounts(c.business_name||c.email||"")},toggleArchive,busy,uid:session.user.id,renderPartner,refreshPreview:()=>{setBrand('All brands');setSearch('');plan.reset();setSource(null);setTab('home');setCart({});setNotes('');loadCatalog()}}} refresh={loadAdmin} {...{customers,orders,money,confirmDelivery,busy,deliveryDates,setDeliveryDates}}>
 <Retailers key={session.user.id} {...{runBatch,active,inactive,archived,showArchive,query,filterAccounts,readiness,directory,busy,updateCustomer,toggleArchive,ProfileRequest,fields,saveCustomerProfile,setBusy}} refresh={loadAdmin} uid={session.user.id}/>
 <details className="card"><summary className="xm-account-heading">Add Customer Manually</summary><NewCustomer refresh={loadAdmin} current={showArchive} busy={busy} setBusy={setBusy}/></details>
 <details className="card"><summary className="xm-account-heading">Invite a Customer without a Login</summary><Activation customers={active} refresh={loadAdmin} busy={busy} setBusy={setBusy}/></details>
 <details className="card"><summary className="xm-account-heading">Create Customer Order</summary><AssistedOrder key={active.map(c=>c.id).join()} customers={active} products={products} refresh={loadAdmin} money={money}/></details></Admin></>:
 !profile?<section className="panel"><h2>Account Setup in Progress</h2><p>We couldn't find your business profile. Contact Xtra-Mile support to finish setup.</p><button onClick={()=>loadIdentity(session.user.id)}>Check Again</button></section>:
 profile.approval_status!=='approved'?<section className="panel"><div className="eyebrow">ACCOUNT STATUS</div><h2>{profile.approval_status==='pending'?'Pending Approval':'Account Not Approved'}</h2><p>{profile.approval_status==='pending'?'Wholesale access opens after approval.':'Please contact Xtra-Mile for more information.'}</p>{profile.approval_status==='pending'&&<SettingsForm key={profile.id} profile={profile} email={session.user.email} onSaved={setProfile}/>}</section>:
 renderPartner()}
 </main><footer>© {new Date().getFullYear()} XTRA-MILE BEVERAGE COMPANY · WHOLESALE PARTNER PORTAL{session?.user&&!admin&&profile?.approval_status==='approved'&&<Preferences key={session.user.id} email={session.user.email}/>}</footer></>;
}
