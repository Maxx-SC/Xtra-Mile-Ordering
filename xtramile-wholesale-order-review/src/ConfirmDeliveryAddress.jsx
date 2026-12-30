import React,{useEffect,useRef} from 'react'
import {Manifest} from './Locations.jsx'

// Wait until the account's address book has loaded: defaulting to the primary
// location during an unresolved load would otherwise bypass the confirmation.
export const requiresAddressConfirmation=plan=>plan.loaded&&plan.all.length>1
export function addressReviewKey(user,account,stops,quote){
 return JSON.stringify([user,account,quote,stops.map(s=>[s.id,s.name,s.address,s.city,s.state,s.zip,Object.entries(s.qty).sort(([a],[b])=>a.localeCompare(b))])])
}
export default function ConfirmDeliveryAddress({stops,items,quote,onCancel,onEdit=onCancel,onConfirm}){
 const ref=useRef(null)
 useEffect(()=>{
  const dialog=ref.current
  dialog.showModal()
  return ()=>{if(dialog.open)dialog.close()}
 },[])
 const multiple=stops.length>1
 return <dialog ref={ref} className="xm-address-confirm" aria-labelledby="xm-address-confirm-title" aria-describedby="xm-address-confirm-message" onCancel={e=>{e.preventDefault();onCancel()}}>
  <h2 id="xm-address-confirm-title">Confirm Delivery {multiple?'Addresses':'Address'}</h2>
  <p id="xm-address-confirm-message">Please confirm {multiple?'these delivery addresses are':'the delivery address is'} correct before submitting your {quote?'quote request':'order'}.</p>
  <Manifest stops={stops} items={items}/>
  <div className="xm-address-confirm-actions">
   <button type="button" autoFocus onClick={onEdit}>{multiple?'Edit Addresses':'Edit Address'}</button>
   <button type="button" className="primary" onClick={onConfirm}>{quote?'Confirm & Request Quote':'Confirm & Submit Order'}</button>
  </div>
 </dialog>
}
