import React,{useState,useEffect} from 'react'
import {supabase} from './main.jsx'
import Admin from './Admin.jsx'
import ThemePicker from './ThemePicker.jsx'
const money=n=>Number(n).toLocaleString('en-US',{style:'currency',currency:'USD'})
function Desk({logout}){
 const [orders,setOrders]=useState([]),[customers,setCustomers]=useState([]),[error,setError]=useState('Loading live records…')
 async function loadAdmin(){
  try{
   const base='id,created_at,order_status,subtotal,requires_quote,customer_id,confirmed_delivery_date,square_invoice_number,square_invoice_status,invoice_due_date'
   const summary=base+',invoice_sync_status,is_test,square_environment,requested_delivery_date'
   const read=fields=>supabase.from('orders').select(fields).order('created_at',{ascending:false}).limit(200)
   const [accounts,detail]=await Promise.all([
    supabase.from('customers').select('id,business_name,contact_name,email,phone,city,state,approval_status').order('business_name'),
    read(summary+',order_items(quantity_cases,line_total,product_id,products(brand,sku))')
   ])
   let result=detail
   if(result.error)result=await read(summary)
   if(result.error)result=await read(base)
   setCustomers(accounts.data||[]);setOrders(result.data||[])
   setError([accounts.error&&'Accounts unavailable.',result.error?'Orders unavailable.':detail.error?'Limited order detail.':''].filter(Boolean).join(' '))
  }catch{setError('Could not refresh. Sign in again.')}
 }
 useEffect(()=>{loadAdmin()},[])
 return <><ThemePicker preview={false}/><header><div className="header-inner"><div className="logo">XTRA<span>—</span>MILE <small>BEVERAGE COMPANY</small></div><button className="subtle" onClick={logout}>Sign out</button></div></header>
 <main className="shell"><strong>Live records · Read only</strong>{error&&<p role="status">{error}</p>}
 <Admin refresh={loadAdmin} customers={customers} orders={orders} money={money} busy={true} deliveryDates={{}} setDeliveryDates={()=>{}} confirmDelivery={()=>{}}>
 <h3>Retailer contacts</h3><div className="stack">{customers.map(c=><div className="record" key={c.id}><div><strong>{c.business_name}</strong><p>{[c.contact_name,c.email,c.phone].filter(Boolean).join(' · ')}</p><p>{[c.city,c.state,c.approval_status].filter(Boolean).join(' · ')}</p></div></div>)}</div>
 </Admin></main></>
}
export default function App(){
 const [allowed,allow]=useState(false),[busy,lock]=useState(false),[error,warn]=useState('')
 useEffect(()=>{if(!supabase)return
 const {data}=supabase.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')allow(false)})
 return ()=>data.subscription.unsubscribe()
 },[])
 async function logout(){allow(false);await supabase.auth.signOut({scope:'local'})}
 async function login(e){
 e.preventDefault();if(busy)return
 const form=new FormData(e.currentTarget);e.currentTarget.reset();lock(true);warn('')
 try{
 const result=await supabase.auth.signInWithPassword({email:String(form.get('email')).trim(),password:form.get('password')})
 if(result.error)throw Error()
 const admin=await supabase.rpc('is_admin')
 if(admin.error||admin.data!==true)throw Error()
 allow(true)
 }catch{warn('Unable to verify admin access. Check your ordering account and try again.');await logout()}finally{lock(false)}
 }
 if(allowed)return <Desk logout={logout}/>
 return <main className="shell"><section className="panel auth" style={{maxWidth:460,margin:'10vh auto'}}><div className="eyebrow">XTRA-MILE BEVERAGE COMPANY</div><h2>Admin sign in</h2><p>Read-only preview · Live ordering records</p><p className="muted">Use your Xtra-Mile ordering admin account. Refreshing this page ends the session.</p>
 {supabase?<form onSubmit={login}><label>Email<input required type="email" name="email" autoComplete="username"/></label><label>Password<input required type="password" name="password" autoComplete="current-password"/></label><button disabled={busy}>{busy?'Checking access…':'Sign in'}</button></form>:<p role="alert">Supabase settings unavailable.</p>}
 {error&&<p role="alert">{error}</p>}</section></main>
}
