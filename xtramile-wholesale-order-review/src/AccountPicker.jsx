import React,{useId,useMemo,useState} from 'react'
import './accountPicker.css'

const clean=value=>String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export function accountMatches(account,query){
 const words=clean(query).split(/\s+/).filter(Boolean)
 const fields=clean([account.business_name,account.contact_name,account.email,account.contact_email,account.city,account.delivery_address,account.state,account.zip_code].filter(Boolean).join(' '))
 return words.every(word=>fields.includes(word))
}
export function accountOptions(accounts){
 const rows=[...accounts].sort((a,b)=>String(a.business_name||'').localeCompare(String(b.business_name||''),undefined,{sensitivity:'base',numeric:true})||String(a.city||'').localeCompare(String(b.city||''))||String(a.id).localeCompare(String(b.id)))
 const base=rows.map(a=>{
   const details=[a.city,a.delivery_address,a.contact_email||a.email||a.contact_name].filter(Boolean)
   return {id:a.id,account:a,label:[a.business_name||a.contact_name||'Unnamed account',...new Set(details)].join(' · ')}
 })
 const counts=new Map()
 base.forEach(r=>counts.set(r.label,(counts.get(r.label)||0)+1))
 return base.map(r=>counts.get(r.label)>1?{...r,label:r.label+' · '+String(r.id).slice(-8)}:r)
}

// Keep the native select (keyboard, mobile picker, required validation) and
// filter only the options the caller has already authorized. Search is never
// selection: it cannot switch an account or trigger a form's submit handler.
export default function AccountPicker({accounts,value,onChange,label='Retailer',placeholder='Choose an account',empty='No eligible accounts',disabled=false,required=false}){
 const id=useId(),[query,search]=useState('')
 const options=useMemo(()=>accountOptions(accounts),[accounts])
 const matches=options.filter(r=>accountMatches(r.account,query))
 const current=options.find(r=>r.id===value)
 const retained=current&&!matches.some(r=>r.id===current.id)
 const selection=current?.id||''
 const filtering=!!query.trim()
 const unavailable=disabled||!options.length
 function choose(e){
   if(unavailable)return
   const next=e.target.value
   if(next&&!options.some(r=>r.id===next))return
   search('')
   onChange(next)
 }
 const message=!options.length?empty:!filtering?options.length+' accounts available':matches.length?matches.length+' of '+options.length+' accounts match'+(retained?' · Current selection unchanged':''):'No matching accounts'+(retained?' · Current selection unchanged':'')
 return <div className="xm-account-picker">
  <label htmlFor={id+'-search'}>Search account name</label>
  <div className="xm-account-search-row">
   <input id={id+'-search'} type="search" value={query} disabled={unavailable} placeholder="Business, contact, email or city" autoComplete="off" aria-describedby={id+'-status'} onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}/>
   {query&&<button className="outline" type="button" disabled={unavailable} onClick={()=>search('')} aria-label="Clear account search">Clear</button>}
  </div>
  <label htmlFor={id+'-select'}>{label}</label>
  <select id={id+'-select'} disabled={unavailable} required={required} value={selection} onChange={choose} aria-describedby={id+'-status'}>
    <option value="">{options.length?placeholder:empty}</option>
    {retained&&<optgroup label="Current selection"><option value={current.id}>{current.label}</option></optgroup>}
    {matches.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}
  </select>
  <small id={id+'-status'} role="status" aria-live="polite">{message}</small>
 </div>
}
