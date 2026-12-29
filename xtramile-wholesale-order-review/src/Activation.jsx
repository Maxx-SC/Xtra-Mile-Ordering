import React,{useRef,useState} from 'react'
import {supabase} from './main.jsx'
import AccountPicker from './AccountPicker.jsx'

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
 <div style={{flex:'1 1 290px',minWidth:0}}><AccountPicker accounts={eligible} label="Customer" value={account?.id||''} placeholder="Choose a customer" empty="No customers awaiting activation" disabled={busy} onChange={id=>{choose(id);say('')}}/></div>
 <button type="button" className="primary" style={{minHeight:44}} disabled={!account||busy} onClick={send}>Send Activation Invitation</button>
 </div>
 {message&&<p role="status" style={{marginTop:12}}>{message}</p>}
 </section>
}
