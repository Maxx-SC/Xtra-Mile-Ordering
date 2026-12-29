import React,{useEffect,useState} from 'react'
import {supabase} from './main.jsx'
export default function MergeReview({account,busy,refresh}){
 const [available,setAvailable]=useState(false),[working,work]=useState(false),[message,say]=useState(''),[ready,setReady]=useState(false)
 const request=async(data)=>supabase.functions.invoke('xm-confirm-square-customer-merge',{body:{accountId:account.id,version:account.updated_at,...data}})
 useEffect(()=>{
  let active=true
  request({availability:true}).then(({data,error})=>{if(active)setAvailable(!error&&data?.result==='available')}).catch(()=>{})
  return()=>{active=false}
 },[account.id,account.updated_at])
 async function run(mode){
  if(working||busy)return
  work(true);say('');setReady(false)
  try{
   const {data,error}=await request({dryRun:mode!=='confirm',preflight:mode==='preflight'})
   if(error||!['ready','verified'].includes(data?.result))throw Error('The provider merge or current account details could not be verified. No mapping was changed.')
   if(mode==='preflight')say('Both Square profiles match this business and location. Preserve the current billing email in Square, then verify the completed merge here.')
   else if(mode==='verify'){setReady(true);say('Both old Square IDs resolve to the same verified new profile. Confirm below to update this portal account while retaining both historical IDs.')}
   else {say('Verified canonical Square profile saved. Historical IDs preserved.');await refresh()}
  }catch(e){say(e.message)}finally{work(false)}
 }
 if(!available||!account.square_customer_id||account.approval_status!=='approved'||account.is_test!==false||account.square_customer_aliases?.length)return null
 return <details className="card">
  <summary>Authorized Square Merge Review</summary>
  <p>Check the profiles before merging in Square. This portal tool does not merge or delete any Square customer.</p>
  <div className="xm-tools">
   <button type="button" disabled={busy||working} onClick={()=>run('preflight')}>Check Both Profiles</button>
   <button type="button" disabled={busy||working} onClick={()=>run('verify')}>Verify Completed Merge</button>
   {ready&&<button type="button" disabled={busy||working} onClick={()=>run('confirm')}>Confirm Portal Link</button>}
  </div>
  {message&&<p role="status">{message}</p>}
 </details>
}
