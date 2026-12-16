import React,{useState,useRef} from 'react'
import {supabase} from './main.jsx'

const fields=[['business_name','Business Name',100],['contact_name','Contact Name',100],['email','Email',254],['phone','Phone (Optional)',24],['delivery_address','Delivery Address',150],['city','City',80],['state','State',2],['zip_code','ZIP Code',10]]
export function activationNotice(data){
 if(!['created','linked'].includes(data?.result))return ''
 if(data.activation==='invited')return ' Password setup invitation sent. Ask the customer to check their inbox and spam folder.'
 if(data.activation==='conflict')return ' Invitation blocked. Check for an existing login or duplicate email.'
 if(data.activation==='limited')return ' Invitation rate limited. Check the account before sending a manual invitation.'
 return ' Password invitation unconfirmed. Check the login and recipient inbox before retrying.'
}
const empty={state:'SC'}
export default function NewCustomer({refresh,current,busy,setBusy}){
 const [open,toggle]=useState(false),[values,set]=useState(empty),[message,say]=useState('')
 const saving=useRef(false)
 async function submit(e){
  e.preventDefault()
  if(saving.current||busy)return
  const details=Object.fromEntries(fields.map(([key])=>[key,(values[key]||'').trim()]))
  details.email=details.email.toLowerCase()
  details.state=details.state.toUpperCase()
  const number=details.phone.replace(/[ ().+-]/g,'').replace(/^1(?=\d{10}$)/,'')
  if(fields.some(([key])=>key!=='phone'&&!details[key])||!/^\S+@[^@\s]+\.\S+$/.test(details.email)||!/^[A-Z]{2}$/.test(details.state)||!/^\d{5}(-\d{4})?$/.test(details.zip_code))return say('Check the required fields, email, two-letter state and ZIP code.')
  if(details.phone&&!/^[2-9]\d{9}$/.test(number))return say('Enter a valid US phone number or leave it blank.')
  if(!window.confirm('Create '+details.business_name+' using '+details.email+' and sync to the live Square Customer Directory? A matching customer may be linked. After approval, this address will receive a password setup link with access to this account and its orders.'))return
  saving.current=true;setBusy(true);say('Checking for duplicate accounts…')
  let created=false
  try{
   const {data,error}=await supabase.rpc('xm_admin_create_buyer',{details})
   if(error)throw error
   if(data?.duplicate){say('Possible duplicate. Check current and archived accounts for the same email, phone or location. No new customer was created.');return}
   if(!data?.id||!data.updated_at)throw Error()
   created=true;current(false);set(empty);say('Customer saved. Checking Square…')
   const response=await supabase.functions.invoke('xm-approve-retailer',{body:{id:data.id,version:data.updated_at,mode:'approve',inviteOnApproval:true}})
   if(response.error)throw response.error
   const result=response.data?.result
   const status={created:'Created in Square and approved.',linked:'Linked to an existing Square customer and approved.',existing:'Already approved and linked.',review:'Possible Square match. Find the pending account and select Check Square in Details to compare.',reconcile:'Check Square before retrying. A record may already exist.',incomplete:'Customer details need review.'}
   say(details.business_name+' · '+(status[result]||'Saved locally. Square sync unconfirmed. Check Square on the account before retrying.')+activationNotice(response.data))
   toggle(false)
  }catch{
   say(created?'Customer saved. Check Square and invitation status before retrying.':'Creation could not be verified. Check the refreshed accounts before retrying.')
  }finally{
   try{await refresh()}finally{saving.current=false;setBusy(false)}
  }
 }
 return <section style={{paddingBottom:18,borderBottom:'1px solid var(--edge)',marginBottom:18}}>
 <div className="row" style={{flexWrap:'wrap'}}><h3>New Customer</h3><button type="button" className="primary" aria-expanded={open} disabled={busy} onClick={()=>{toggle(!open);say('')}}>{open?'Close':'Create Customer'}</button></div>
 {open&&<form onSubmit={submit}>
 <p style={{margin:'12px 0'}}>Square will use the business name as the first name, with no last name. The contact stays in the portal. To order before password setup, enable manual orders under Create Customer Order. After approval, the customer automatically receives an email link to create a password. Verify the email before saving.</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(235px,100%),1fr))',gap:14}}>
 {fields.map(([key,label,max])=><label key={key}>{label}<input style={{width:'100%',marginTop:5}} disabled={busy} autoComplete="off" type={key==='email'?'email':key==='phone'?'tel':'text'} value={values[key]||''} maxLength={max} required={key!=='phone'} onChange={e=>set({...values,[key]:e.target.value})}/></label>)}
 </div><button style={{marginTop:16}} type="submit" disabled={busy} className="primary">{saving.current?'Saving…':'Create & Sync To Square'}</button>
 </form>}
 {message&&<p role="status" style={{marginTop:12}}>{message}</p>}
 </section>
}
