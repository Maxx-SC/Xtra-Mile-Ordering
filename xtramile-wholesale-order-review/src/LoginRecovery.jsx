import React,{useEffect,useRef,useState} from 'react'
import {supabase} from './main.jsx'
import {RefreshCw,ChevronDown} from 'lucide-react'

const statusText={cancelled:'Cancelled · Original login unchanged',idle:'No recovery requested',unconfirmed:'Invitation not confirmed · Refresh before retrying',awaiting:'Waiting for email verification and password setup',ready:'Email verified · Ready to finalize',complete:'Login updated',conflict:'Account identity changed · Refresh and review'}
const resultText={cancelled:'Recovery cancelled. The old login is unchanged; the cancelled invitation cannot grant account access.',invited:'Invitation requested. Check the new inbox for the password setup link.',complete:'Verified login updated. The original customer and order history are unchanged.',waiting:'A recovery already exists. Refresh its status instead of sending another invitation.',conflict:'Email or account already in use. No change made.',auth_mismatch:'Portal and Auth login do not match. Review the existing identity first.',refresh:'Account changed. Refresh before retrying.',awaiting:'The new email has not been verified and signed in yet.',ineligible:'This account is not eligible for login replacement.',invalid:'Check the new email address.',unconfirmed:'The action could not be verified. Check the current recovery status before retrying.'}
export default function LoginRecovery({account,busy,setBusy,refresh}){
 const [state,setState]=useState(null),[email,enter]=useState(''),[verified,confirm]=useState(false),[msg,say]=useState(''),[local,working]=useState(false)
 const lock=useRef(false)
 async function read(){
  const result=await supabase.rpc('xm_login_recovery_status',{buyer_arg:account.id})
  if(result.error||!result.data?.result){setState(null);return false}
  setState(result.data);return true
 }
 useEffect(()=>{read().catch(()=>setState(null))},[account.id,account.updated_at])
 async function submit(mode){
  if(busy||lock.current||(!verified&&mode!=='cancel')||!state)return
  const next=mode==='invite'?email.trim().toLowerCase():state.next_email
  if(mode==='invite'&&(!/^\S+@[^@\s]+\.\S+$/.test(next)||next===account.email?.toLowerCase()))return say('Enter a different valid sign-in email.')
  const warning=mode==='cancel'?'Cancel this pending login recovery? The old login will remain unchanged. A later recovery must use an unused email address.':mode==='invite'?'Send a verification invitation to '+next+' for '+account.business_name+'? The existing login remains unchanged until you finalize the verified replacement.':'Replace the existing '+account.email+' sign-in for '+account.business_name+' with verified '+next+'? This grants the new login access to this same account and orders and removes access from the old login. Confirm the same business identity.'
  if(!window.confirm(warning))return
  lock.current=true;working(true);setBusy(true);say('')
  try{
   const response=await supabase.functions.invoke('xm-account-recovery',{body:{id:account.id,version:account.updated_at,mode,email:next,request:state.request_id,identityConfirmed:true}})
   const result=response.error?'unconfirmed':response.data?.result
   say(resultText[result]||resultText.unconfirmed)
   confirm(false)
   if(result==='complete'){enter('');await refresh()}
   await read()
  }catch{say(resultText.unconfirmed)}
  finally{lock.current=false;working(false);setBusy(false)}
 }
 const open=!state||state.result==='idle'||state.result==='complete'||state.result==='cancelled'||state.result==='unconfirmed'
 return <details className="xm-login-recovery">
  <summary><ChevronDown size={17} aria-hidden="true"/> Recover Sign-In Email</summary>
  <div className="xm-recovery-content">
   <div className="xm-recovery-current"><span><small>Current sign-in</small><strong>{account.email}</strong></span><span className="xm-recovery-badge" data-verified={!!state?.verified}>{state?state.verified?'Verified':'Unverified':'Unknown'}</span></div>
   {state?.next_email&&!['complete','cancelled'].includes(state.result)&&<div className="xm-recovery-current"><span><small>Requested sign-in</small><strong>{state.next_email}</strong></span></div>}
   <div className="xm-recovery-status">
    <span role="status">{state?statusText[state.result]||'Review recovery':'Status unavailable'}</span>
    <button type="button" className="outline" aria-label="Refresh recovery status" disabled={busy||local} onClick={()=>read().catch(()=>setState(null))}><RefreshCw size={15} aria-hidden="true"/> Refresh</button>
   </div>
   {state&&(open||state.result==='ready')&&<>
    {open&&<label className="xm-recovery-email">New sign-in email<input type="email" autoComplete="off" maxLength={254} disabled={busy} value={email} onChange={e=>{enter(e.target.value);confirm(false)}} placeholder="Email address"/></label>}
    <small className="xm-recovery-note">{open?'Use an unused email. Verify identity using an established contact method.':'Finalizing grants the new login access and removes the old login.'}</small>
    <label className="xm-recovery-identity"><input type="checkbox" disabled={busy} checked={verified} onChange={e=>confirm(e.target.checked)}/><span>I verified the authorized representative of this business and the new email.</span></label>
    <button type="button" className="primary xm-recovery-submit" disabled={busy||!verified||(open&&!email.trim())} onClick={()=>submit(open?'invite':'complete')}>{local?'Working…':open?'Send Verification Invite':'Finalize Verified Login'}</button>
   </>}
   {state?.request_id&&!['complete','cancelled'].includes(state.result)&&<button type="button" className="outline xm-recovery-cancel" disabled={busy||local} onClick={()=>submit('cancel')}>Cancel Recovery</button>}
   <details className="xm-recovery-help"><summary>Recovery Details</summary><p>Verify identity using an established contact method. The new email must be unused and verified by the customer before you finalize. The current login stays active until then. Contact email and Square customer ID stay unchanged; if no separate contact email exists, the original contact address is preserved.</p></details>
   {msg&&<p className="xm-recovery-message" role="status">{msg}</p>}
  </div>
 </details>
}
