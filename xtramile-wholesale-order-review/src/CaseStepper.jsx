import React from 'react'
import './caseStepper.css'

export function caseQuantity(value,min=0,max=999){
 const n=Number(value)
 if(!Number.isFinite(n))return min
 return Math.min(max,Math.max(min,Math.trunc(n)))
}
export default function CaseStepper({label,value,onChange,min=0,max=999,disabled=false}){
 const n=caseQuantity(value,min,max)
 return <div className="case-stepper" role="group" aria-label={'Case quantity for '+label}>
  <button type="button" className="case-step-minus" aria-label={'Remove case of '+label} disabled={disabled||n<=min} onClick={()=>onChange(caseQuantity(n-1,min,max))}>−</button>
  <input type="number" aria-label={'Cases of '+label} min={min} max={max} step="1" inputMode="numeric" value={n} disabled={disabled} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}} onChange={e=>onChange(caseQuantity(e.target.value,min,max))}/>
  <button type="button" className="case-step-plus" aria-label={'Add case of '+label} disabled={disabled||n>=max} onClick={()=>onChange(caseQuantity(n+1,min,max))}>+</button>
 </div>
}
