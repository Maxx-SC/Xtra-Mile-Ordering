import React,{useEffect,useRef,useState} from 'react'
import {supabase} from './main.jsx'

const statusText={cancelled:'Previous recovery cancelled. The original login remains unchanged.',idle:'No recovery requested.',unconfirmed:'Invitation delivery not confirmed. Refresh before retrying.',awaiting:'Waiting for the new address to confirm the invitation and set a password.',ready:'New mailbox verified. Review and finalize the login replacement.',complete:'Login replacement completed.',conflict:'Account identity changed. Refresh and review before proceeding.'}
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
  <summary>Edit Sign-in Email / Recover Login</summary>
  <p><strong>Current sign-in:</strong> {account.email} · {state?state.verified?'Verified':'Not verified':'Verification status unavailable'}</p>
  <p>Verify the customer's identity using an established contact method. The replacement email must be unused and the customer must accept their invitation. Contact email and the existing Square customer ID stay unchanged; if no separate contact email is set, the original contact address is preserved explicitly.</p>
  {state?.next_email&&!['complete','cancelled'].includes(state.result)&&<p>Requested sign-in: {state.next_email}</p>}
  <p role="status">{state?statusText[state.result]||'Review account recovery.':'Refresh to confirm recovery status.'}</p>
  <button type="button" className="outline" disabled={busy||local} onClick={()=>read().catch(()=>setState(null))}>Refresh Recovery Status</button>
  {state&&(open||state.result==='ready')&&<>
   {open&&<label>New sign-in email<input type="email" autoComplete="off" maxLength={254} disabled={busy} value={email} onChange={e=>{enter(e.target.value);confirm(false)}}/></label>}
   <label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" style={{width:20}} disabled={busy} checked={verified} onChange={e=>confirm(e.target.checked)}/>I verified this is the authorized representative of the same business and reviewed the new email.</label>
   <button type="button" className="primary" disabled={busy||!verified||(open&&!email.trim())} onClick={()=>submit(open?'invite':'complete')}>{local?'Working…':open?'Send Verification Invitation':'Finalize Verified Login'}</button>
  </>}
  {state?.request_id&&!['complete','cancelled'].includes(state.result)&&<button type="button" className="outline" disabled={busy||local} onClick={()=>submit('cancel')}>Cancel Pending Recovery</button>}
  {msg&&<p role="status">{msg}</p>}
 </details>
}
