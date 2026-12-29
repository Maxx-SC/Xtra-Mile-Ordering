import React,{useEffect,useRef,useState} from 'react'
import {supabase} from './main.jsx'
import CaseStepper from './CaseStepper.jsx'
import {productDisplay} from './orderText.js'

export async function desk(operation,target,expected,changes){
 const {data,error}=await supabase.rpc('xm_order_desk',{operation,target,expected,changes})
 if(error)throw Error(error.code==='P0001'?error.message:'Order controls unavailable. Refresh and check the order before retrying.')
 if(operation==='list'?!Array.isArray(data):data?.id!==target)throw Error('Refresh to check the order.')
 return data
}
export default function OrderEditor({order,money,onClose,onSaved}){
 const ref=useRef(null),lock=useRef(false)
 const [row,set]=useState(null),[error,say]=useState(''),[saving,wait]=useState(false)
 const [date,schedule]=useState(''),[notes,write]=useState(''),[qty,change]=useState({})
 useEffect(()=>{
  let live=true
  const dialog=ref.current
  dialog.showModal()
  desk('read',order.id).then(data=>{
   if(!live)return
   if(data.customer!==order.customer_id)throw Error('Refresh and check the business account.')
   set(data);schedule(data.date||'');write(data.notes||'')
  }).catch(e=>{if(live)say(e.message)})
  return ()=>{live=false;dialog.close()}
 },[order.id])
 const changed=Object.keys(qty).length>0
 const dirty=row&&(changed||date!==(row.date||'')||notes!==(row.notes||''))
 function close(){if(!lock.current&&(!dirty||window.confirm('Discard unsaved edits?')))onClose()}
 const amount=changed?row.lines.reduce((s,l)=>s+Math.round(Number(l.price)*100)*Number(qty[l.id]??l.qty),0)/100:row?.subtotal
 async function save(e){
  e.preventDefault()
  if(!dirty||lock.current)return
  lock.current=true;wait(true);say('')
  try{
   await desk('save',order.id,row,{date,notes,qty})
   onSaved()
  }catch(e){say(e.message)}finally{lock.current=false;wait(false)}
 }
 return <dialog ref={ref} className="order-modal" aria-labelledby="edit-title" onCancel={e=>{e.preventDefault();close()}}>
  <form onSubmit={save}>
   <h3 id="edit-title">Edit #{order.id.slice(0,8)} · {order.account}</h3>
   {row?<fieldset disabled={saving}>
    <label>Requested delivery<input type="date" value={date} onChange={e=>schedule(e.target.value)}/></label>
    <label>Order notes<textarea maxLength={500} rows={3} value={notes} onChange={e=>write(e.target.value)}/></label>
    {row.lines.map(l=>{
     const products=(order.order_items||[]).map(x=>x.products).filter(Boolean)
     const product=order.order_items?.find(x=>x.product_id===l.id)?.products||products.find(p=>p.sku&&p.sku===l.sku)
     const label=product?productDisplay(product,products):l.sku||'Unidentified product '+String(l.id).slice(0,8)
     return <div className="edit-line" key={l.id}><span>{label}<small>{l.price==null?'Quote':money(l.price)+' per case'}</small></span>
      <CaseStepper label={label} min={1} disabled={saving||row.quote||l.price==null} value={qty[l.id]??l.qty} onChange={n=>change(old=>{
       const next={...old,[l.id]:String(n)}
       if(n===l.qty)delete next[l.id]
       return next
      })}/></div>
    })}
    <strong>{amount==null?'Quote required':'Subtotal · '+money(amount)}</strong>
    <small>Saving does not approve delivery or issue an invoice. Changes requiring new pricing are blocked.</small>
   </fieldset>:!error&&<p>Loading order…</p>}
   {error&&<p role="alert">{error}</p>}
   <div className="order-actions"><button className="outline" type="button" disabled={saving} onClick={close}>Cancel</button>
    <button className="plain" disabled={saving||!dirty}>{saving?'Saving…':'Save Changes'}</button></div>
  </form>
 </dialog>
}
