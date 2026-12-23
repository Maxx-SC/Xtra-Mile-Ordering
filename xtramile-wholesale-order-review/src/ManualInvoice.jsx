import {ReceiptText} from 'lucide-react'
import React from 'react'
import {supabase} from './main.jsx'
import {canRecord} from './manualInvoice.js'

export default function ManualInvoice({o,disabled,refresh,lock,say,fail}){
 const [number,set]=React.useState('')
 const [open,toggle]=React.useState(false)
 const trigger=React.useRef(null)
 const guard=React.useRef(false)
 if(!o.manual&&!canRecord(o))return null
 async function save(){
  if(disabled||guard.current)return
  const ref=o.manual?.reference||number.trim().replace(/^#/,'')
  if(!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$/.test(ref)){fail('Enter a valid Square invoice number.');return}
  const action=o.manual?'Remove the manual record for #'+ref+' and restore the original order status?':
   'Record separate Square invoice #'+ref+' for '+o.account+' (order #'+o.id.slice(0,8)+') and move it to Past Orders? Confirm the customer and amount match in Square.'
  if(!window.confirm(action+' This will not send, cancel or mark any invoice paid.'))return
  guard.current=true;lock(true);fail('');say('')
  try{
   const {data,error}=await supabase.rpc('xm_record_invoice',{p_order:o.id,p_reference:ref,p_undo:o.manual?.id||null})
   if(error?.code==='23505'){fail('Order or invoice number already recorded. Refresh and check both records.');return}
   if(error||!data)throw Error()
   const check=await supabase.from('xm_invoice_records').select('id,reference').eq('order_id',o.id).is('undone_at',null)
   if(check.error||(o.manual?check.data.length:check.data.length!==1||check.data[0].id!==data||check.data[0].reference!==ref))throw Error()
   await refresh()
   say(o.manual?'Manual record removed. Square is unchanged.':'Recorded #'+ref+' · See Past Orders.'+(o.square_invoice_id?' Check the original draft in Square. Leave it unsent.':''))
  }catch{fail('Could not verify the override. Refresh Orders and check for an active sync or existing invoice before retrying.')}
  finally{guard.current=false;lock(false)}
 }
 if(o.manual)return <div><strong>Invoiced separately · #{o.manual.reference}</strong>
  <p>Manual record · Payment unverified</p>
  {o.conflict?<p role="alert">Original invoice status changed. Check both invoices in Square.</p>:o.square_invoice_id&&<p>Original draft #{o.square_invoice_number} remains in Square. Do not send it.</p>}
  <button type="button" className="outline" disabled={disabled} onClick={save}>Undo override</button></div>
 function cancel(){
  set('');toggle(false);trigger.current?.focus()
 }
 return <div className="manual-invoice">
  <button type="button" className="order-primary" ref={trigger} aria-expanded={open} disabled={disabled} onClick={()=>open?cancel():toggle(true)}>
   <ReceiptText size={18} aria-hidden="true"/>Mark invoiced
  </button>
  {open&&<form onSubmit={e=>{e.preventDefault();if(number.trim())save()}} onKeyDown={e=>{if(e.key==='Escape'&&!disabled)cancel()}}>
  <p>Use the separate invoice number. This only updates the order desk.</p>
  {o.square_invoice_id&&<p>Check the original draft in Square first. It will remain untouched.</p>}
  <label>Square invoice number<input autoFocus required disabled={disabled} value={number} maxLength={65} onChange={e=>set(e.target.value)} placeholder="Invoice #"/></label>
  <button type="submit" className="order-primary" disabled={disabled||!number.trim()}>Save invoice number</button>
  <button className="outline" type="button" disabled={disabled} onClick={cancel}>Cancel</button>
  </form>}
 </div>
}
