import React,{useRef,useState} from 'react'
import {supabase} from './main.jsx'

const details='Delete my portal account. Please review this request and confirm closure.'
export default function DeleteAccount({preview}){
 const [stage,set]=useState('idle')
 const submitting=useRef(false)
 async function submit(){
  if(preview){set('demo');return}
  if(submitting.current)return
  submitting.current=true
  set('busy')
  try{
   const inbox=await supabase.rpc('xm_support_inbox')
   if(inbox.error||!Array.isArray(inbox.data))throw Error()
   if(inbox.data.some(row=>row.details===details&&!row.ack_at)){set('existing');return}
   const result=await supabase.rpc('xm_support_submit',{ticket:crypto.randomUUID(),payload:{kind:'Other',item:'',quantity:null,details}})
   if(result.error)throw Error()
   set('sent')
  }catch{set('unknown')}
 }
 return <section style={{borderTop:'1px solid var(--edge,#ddd)',paddingTop:18,marginTop:22}}>
  <h3>Account deletion</h3>
  <p>Request deletion of your portal account. Xtra-Mile will review your request before removing access. Existing orders and invoices stay on file.</p>
  {stage==='idle'&&<button type="button" className="outline" onClick={()=>set('confirm')}>Delete my account</button>}
  {stage==='confirm'&&<div><p>{preview?'Preview only. No request will be sent.':'Send a deletion request for this signed-in account to Xtra-Mile support?'}</p>
   <div className="pr"><button type="button" onClick={()=>set('idle')}>Cancel</button>
   <button type="button" className="outline" onClick={submit}>Confirm deletion request</button></div></div>}
  <p role="status">{{busy:'Checking existing requests…',sent:'Deletion requested. Your account remains active pending review.',existing:'A deletion request is already pending.',unknown:'Unable to confirm the request. Contact Xtra-Mile before trying again.',demo:'Preview only. No request was sent.'}[stage]}</p>
 </section>
}
