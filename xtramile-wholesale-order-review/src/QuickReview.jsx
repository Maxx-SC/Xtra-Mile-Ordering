import React,{useState,useEffect} from 'react'
import {pendingReview} from './quickReview.js'
export default function QuickReview({accounts,control,navigate,refresh}){
 const [match,set]=useState(null)
 const key=new URLSearchParams(location.search).get('review')
 const {busy,readiness,uid,updateCustomer,directory}=control
 useEffect(()=>{
  let live=true
  pendingReview(key,accounts,{readiness,uid}).then(c=>{if(live)set({c,accounts,readiness})}).catch(()=>{if(live)set({c:null,accounts,readiness})})
  return ()=>{live=false}
 },[key,accounts,readiness,uid])
 const current=match?.accounts===accounts&&match?.readiness===readiness
 const c=current&&match.c
 const status=c&&directory[c.id]
 function leave(n){
  const url=new URL(location.href)
  url.searchParams.delete('review')
  history.replaceState(history.state,'',url)
  navigate(n)
 }
 return <article className="card" style={{maxWidth:620,margin:'20px auto',overflowWrap:'anywhere'}}>
 {!current?<p>Checking application…</p>:!c?<><h3>Application unavailable</h3>
 <p>This version is no longer awaiting review or could not be verified.</p>
 <button className="plain" onClick={refresh}>Refresh</button>
 <button className="outline" onClick={()=>leave(10)}>Open notifications</button></>:<>
 <small>Email verified · Pending approval</small>
 <h3>{c.business_name}</h3>
 <p>{c.contact_name} · {c.email}</p>
 <p>{[c.delivery_address,c.city,c.state,c.zip_code].filter(Boolean).join(', ')}</p>
 <p>Approval opens wholesale ordering and can create or link a Square customer and send a welcome email.</p>
 {typeof status==='string'&&<p role="status">{status}</p>}
 <div className="tools" style={{flexWrap:'wrap'}}>
 {status?.candidates?.length?<button disabled={busy} onClick={()=>{control.openAccount(c);leave(3)}}>Review Square matches</button>:<>
 <button className="primary" disabled={busy} onClick={()=>updateCustomer(c,'approved')}>Yes, approve</button>
 <button className="outline" disabled={busy} onClick={()=>updateCustomer(c,'check')}>Check Square</button></>}
 <button className="plain" disabled={busy} onClick={()=>leave(10)}>No, keep pending</button>
 </div></>}
 </article>
}
