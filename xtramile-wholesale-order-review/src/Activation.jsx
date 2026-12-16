import React,{useRef,useState} from 'react'
import {supabase} from './main.jsx'

export const canActivate=c=>!c.archive&&!c.user_id&&c.is_test===false&&c.approval_status==='approved'&&c.square_customer_id&&c.email?.trim()

function useActivation({account,busy,setBusy,refresh,onInvited}){
 const [message,say]=useState('')
 const sending=useRef(false)
 async function send(){
  if(!account||!canActivate(account)||busy||sending.current)return
  if(!window.confirm('Send an activation invitation to '+account.email+' for '+account.business_name+'? The recipient can set a password, view this account’s orders and place wholesale orders.'))return
  sending.current=true;setBusy(true);say('Requesting invitation…')
  try{
   const {data,error}=await supabase.functions.invoke('xm-approve-retailer',{body:{id:account.id,version:account.updated_at,mode:'invite'}})
   if(error)throw error
   const responses={
    invited:'Activation invitation sent to '+account.email+'. Ask the recipient to check their inbox and spam folder.',
    conflict:'This email is already associated with another record. Review Accounts before sending.',
    ineligible:'Only approved, Square-linked customers created by an admin without a login are eligible.',
    refresh:'Account changed. Check the refreshed email before sending.',
    wait:'A recent request exists. Check the inbox and wait two minutes before trying again.',
    limited:'The email service is rate limited. Please try later.'
   }
   if(!responses[data?.result])throw Error()
   say(responses[data.result])
   if(data.result==='invited')onInvited?.()
  }catch{say('Invitation unconfirmed. Check the refreshed account and recipient inbox before retrying.')}
  finally{try{await refresh()}catch{say(text=>text+' Refresh Accounts before taking another action.')}finally{sending.current=false;setBusy(false)}}
 }
 return {message,say,send}
}

export function RowActivation({account,busy,setBusy,refresh}){
 const [sent,markSent]=useState(false)
 const {message,send}=useActivation({account,busy,setBusy,refresh,onInvited:()=>markSent(true)})
 return <>
 {!sent&&canActivate(account)&&<button type="button" className="primary" disabled={busy} onClick={send}>Send Activation Link</button>}
 {message&&<p className="xm-activation-status" role="status">{message}</p>}
 </>
}

export default function Activation({customers,busy,setBusy,refresh}){
 const [id,choose]=useState('')
 const eligible=customers.filter(canActivate)
 const account=eligible.find(c=>c.id===id)
 const {message,say,send}=useActivation({account,busy,setBusy,refresh,onInvited:()=>choose('')})
 return <section style={{paddingBottom:18,marginBottom:18,borderBottom:'1px solid var(--edge)'}}>
 <h3>Portal Activation</h3>
 <div style={{display:'flex',flexWrap:'wrap',gap:12,alignItems:'end',marginTop:12}}>
 <label style={{flex:'1 1 290px',minWidth:0}}>Customer
 <select style={{display:'block',width:'100%',maxWidth:'none',marginTop:6,minHeight:44}} disabled={busy||!eligible.length} value={account?.id||''} onChange={e=>{choose(e.target.value);say('')}}>
 <option value="">{eligible.length?'Choose a customer':'No customers awaiting activation'}</option>
 {eligible.map(c=><option key={c.id} value={c.id}>{c.business_name} · {c.email}</option>)}
 </select></label>
 <button type="button" className="primary" style={{minHeight:44}} disabled={!account||busy} onClick={send}>Send Activation Invitation</button>
 </div>
 {message&&<p role="status" style={{marginTop:12}}>{message}</p>}
 </section>
}
