import React,{useEffect,useId,useMemo,useRef,useState} from 'react'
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

// The text field is a combobox, not a second search filter. A typed query
// never commits a customer: only an explicit option, or Clear, changes value.
export default function AccountPicker({accounts,value,onChange,label='Business account',placeholder='Choose an account',empty='No eligible accounts',disabled=false,required=false}){
 const id=useId(),input=useRef(null)
 const [query,search]=useState(''),[expanded,expand]=useState(false),[active,highlight]=useState(null)
 const options=useMemo(()=>accountOptions(accounts),[accounts])
 const current=options.find(r=>r.id===value)
 const unavailable=disabled||!options.length
 const open=expanded&&!unavailable
 const matches=options.filter(r=>accountMatches(r.account,query))
 const highlighted=matches.findIndex(r=>r.id===active)
 const optionId=i=>id+'-option-'+i
 const fieldValue=open?query:current?.label||''
 const message=!options.length?empty:open?(matches.length?matches.length+' matching accounts':'No matching accounts')+(current?' · Selected: '+current.label:''):current?'Account selected':options.length+' accounts available'
 function close(){expand(false);search('');highlight(null)}
 useEffect(()=>{if(unavailable)close()},[unavailable])
 useEffect(()=>{
  // Free text does not satisfy required account selection. The actual form
  // continues to receive only an eligible account's existing ID.
  input.current?.setCustomValidity?.(required&&!unavailable&&!current?'Choose an account from the results.':'')
 },[required,unavailable,current?.id])
 useEffect(()=>{
  if(open&&highlighted>=0&&typeof document!=='undefined')document.getElementById(optionId(highlighted))?.scrollIntoView?.({block:'nearest'})
 },[open,highlighted])
 function show(){if(!unavailable){expand(true);highlight(null)}}
 function choose(next){
  if(unavailable||!options.some(r=>r.id===next))return
  close()
  if(next!==value)onChange(next)
 }
 function clear(){
  if(unavailable)return
  if(open&&query){search('');highlight(null);input.current?.focus();return}
  if(current)onChange('')
  close()
  input.current?.focus()
 }
 function key(e){
  if(unavailable||e.isComposing||e.nativeEvent?.isComposing)return
  if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close();return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault()
   if(!open)expand(true)
   if(!matches.length)return
   const next=highlighted<0?(e.key==='ArrowDown'?0:matches.length-1):Math.max(0,Math.min(matches.length-1,highlighted+(e.key==='ArrowDown'?1:-1)))
   highlight(matches[next].id);return
  }
  if(e.key==='Enter'){
   // Never submit an order while the cursor is in the account chooser.
   e.preventDefault()
   if(open&&highlighted>=0)choose(matches[highlighted].id)
  }
 }
 return <div className="xm-account-picker">
  <label htmlFor={id+'-input'}>{label}</label>
  <div className={'xm-account-combo'+(open?' is-open':'')}>
   <div className={'xm-account-combo-field'+(current||query?' has-clear':'')}>
    <input ref={input} id={id+'-input'} role="combobox" type="text" value={fieldValue} disabled={unavailable} required={required} placeholder={options.length?(open?'Search business, contact, email or city':placeholder+' · type to search'):empty} autoComplete="off" autoCapitalize="none" spellCheck={false}
     aria-autocomplete="list" aria-expanded={open} aria-controls={id+'-list'} aria-describedby={id+'-status'} aria-activedescendant={open&&highlighted>=0?optionId(highlighted):undefined}
     onFocus={()=>{if(!open)show()}} onClick={()=>{if(!open)show()}} onBlur={close} onChange={e=>{expand(true);search(e.target.value);highlight(null)}} onKeyDown={key}/>
    {(current||query)&&<button className="xm-account-clear" type="button" disabled={unavailable} onMouseDown={e=>e.preventDefault()} onClick={clear} aria-label={open&&query?'Clear account search':'Clear selected account'}>×</button>}
    <span className="xm-account-chevron" aria-hidden="true">⌄</span>
   </div>
   <div className="xm-account-results" id={id+'-list'} role="listbox" aria-label={label+' accounts'} hidden={!open}>
    {!matches.length&&<p className="xm-account-empty">No matching accounts</p>}
    {matches.map((r,i)=>{
     const title=r.account.business_name||r.account.contact_name||'Unnamed account'
     return <div key={r.id} id={optionId(i)} role="option" aria-selected={r.id===current?.id} className={'xm-account-option'+(r.id===active?' is-active':'')} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(r.id)}>
      <strong>{title}</strong>
      {r.label!==title&&<small>{r.label.slice(title.length+3)}</small>}
      {r.id===current?.id&&<span className="xm-account-selected" aria-hidden="true">✓</span>}
     </div>
    })}
   </div>
  </div>
  <small className="xm-account-status" id={id+'-status'} role="status" aria-live="polite">{message}</small>
 </div>
}
