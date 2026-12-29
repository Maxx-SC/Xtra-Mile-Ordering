import React from 'react'
import {supabase} from './main.jsx'

export const publishedInvoice=new Set(['UNPAID','PAID','PARTIALLY_PAID','PAYMENT_PENDING','PARTIALLY_REFUNDED'])
export const invoiceLabels={DRAFT:'Invoice draft · not sent',SCHEDULED:'Invoice scheduled',UNPAID:'Invoice published · unpaid',PAID:'Invoice paid',PARTIALLY_PAID:'Invoice partially paid',PAYMENT_PENDING:'Invoice payment pending',PARTIALLY_REFUNDED:'Invoice partially refunded',REFUNDED:'Invoice refunded',CANCELED:'Invoice canceled',FAILED:'Invoice failed',PAYMENT_FAILED:'Invoice payment failed'}
const statusesAllowed=new Set(Object.keys(invoiceLabels))
export const realInvoice=o=>o.square_environment==='production'&&o.is_test===false&&/^inv:[A-Za-z0-9_-]+$/.test(o.square_invoice_id||'')
export function InvoiceWatcher({keys,onUpdate}){
 React.useEffect(()=>{
  if(!keys)return
  const ids=keys.split(',')
  let active=true,running=false,last=0
  async function check(){
   if(!active||running||document.hidden||Date.now()-last<15000)return
   running=true;last=Date.now()
   const entries={},mappingIssues={},unverified=new Set(ids)
   try{
    for(let start=0;start<ids.length;start+=24){
     const {data,error}=await supabase.functions.invoke('xm-order-invoice-status',{body:{ids:ids.slice(start,start+24)}})
     if(!active)return
     if(error||!data?.byOrder)continue
     for(const id of ids.slice(start,start+24)){
      const x=data.byOrder[id]
      if(['missing-link','recipient-mismatch'].includes(data.mappingIssues?.[id]))mappingIssues[id]=data.mappingIssues[id]
      if(x&&statusesAllowed.has(x.status)&&typeof x.invoiceId==='string'){entries[id]=x;unverified.delete(id)}
     }
    }
   }finally{
    if(active)onUpdate(prev=>{
     const byOrder={...prev.byOrder},issues={...prev.mappingIssues}
     for(const id of ids){delete byOrder[id];delete issues[id]}
     return {byOrder:{...byOrder,...entries},mappingIssues:{...issues,...mappingIssues},at:Date.now(),unverified:unverified.size}
    })
    running=false
   }
  }
  const run=()=>{check().catch(()=>{})}
  run()
  const timer=setInterval(run,60000)
  window.addEventListener('focus',run);document.addEventListener('visibilitychange',run)
  return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',run);document.removeEventListener('visibilitychange',run)}
 },[keys,onUpdate])
 return null
}

export function verifiedStatus(feed,id,invoiceId){
 const invoice=feed.byOrder[id]
 return invoice?.invoiceId===invoiceId?invoice:null
}
export function loadInvoiceStage(status,verified){
 const s=String(status||'').toUpperCase()
 if(publishedInvoice.has(s))return 'Delivered'
 if(/^(CANCEL(?:L)?ED|REFUNDED|VOIDED?|FAILED|PAYMENT_FAILED)$/.test(s))return 'Closed'
 if(s==='DRAFT'&&verified)return 'Load'
 return verified?'Blocked':'Check Square'
}
