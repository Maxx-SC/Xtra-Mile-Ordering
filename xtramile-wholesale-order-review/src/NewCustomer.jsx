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
 const [review,setReview]=useState([]),[separate,setSeparate]=useState(false)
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
  if(review.length){if(!separate)return say('Confirm this is a genuinely separate buyer with a new login, or restore the archived account.');details.archived_review=review;details.confirmed_separate_buyer=true}
  saving.current=true;setBusy(true);say('Checking for duplicate accounts…')
  let created=false
  try{
   const {data,error}=await supabase.rpc('xm_admin_create_buyer',{details})
   if(error)throw error
   if(data?.duplicate){setReview(data.archived_matches||[]);setSeparate(false);say(data.reason==='archived'?'Archived match: review the prior account before creating a separate buyer.':data.reason==='email'?'This login email is already reserved. Restore or recover the existing account, or use a new unique email.':'An active account matches this phone or business location. No new customer was created.');return}
   if(!data?.id||!data.updated_at)throw Error()
   created=true;current(false);set(empty);setReview([]);setSeparate(false);say('Customer saved. Checking Square…')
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
 <p style={{margin:'12px 0'}}>Square uses the business name. Approved customers receive a password setup email.</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(235px,100%),1fr))',gap:14}}>
 {fields.map(([key,label,max])=><label key={key}>{label}<input style={{width:'100%',marginTop:5}} disabled={busy} autoComplete="off" type={key==='email'?'email':key==='phone'?'tel':'text'} value={values[key]||''} maxLength={max} required={key!=='phone'} onChange={e=>{set({...values,[key]:e.target.value});setReview([]);setSeparate(false)}}/></label>)}
 </div>{review.length>0&&<section className="xm-compare"><h4>Archived Accounts Found</h4>{review.map(r=><p key={r.id}><strong>{r.business_name}</strong> · {r.delivery_address}, {r.city} · {r.square_linked?'Square linked':'Not linked'}</p>)}<p>Restore the old account for the same ownership. Create a separate buyer only for genuinely distinct ownership; archived sales and Square links stay with their original record.</p><label><input type="checkbox" checked={separate} onChange={e=>setSeparate(e.target.checked)}/>I verified this is separate ownership with an unused login email.</label></section>}<button style={{marginTop:16}} type="submit" disabled={busy||(review.length>0&&!separate)} className="primary">{saving.current?'Saving…':'Create & Sync to Square'}</button>
 </form>}
 {message&&<p role="status" style={{marginTop:12}}>{message}</p>}
 </section>
}
