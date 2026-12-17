import React,{useEffect,useRef,useState} from 'react'
import {isFollowUpDate} from './FollowUpDate.jsx'

export function DateButton({add,open,disabled,children,...props}){
 const timer=useRef(),start=useRef(),ignore=useRef(false)
 function cancel(){clearTimeout(timer.current);start.current=null}
 useEffect(()=>{if(disabled)cancel();return cancel},[disabled])
 function down(e){
  if(!e.isPrimary||e.button!==0){cancel();return}
  cancel()
  ignore.current=false
  start.current=[e.clientX,e.clientY]
  timer.current=setTimeout(()=>{
   ignore.current=true
   cancel()
   add()
  },500)
 }
 function move(e){
  const point=start.current
  if(point&&Math.hypot(e.clientX-point[0],e.clientY-point[1])>10){
   ignore.current=true
   cancel()
  }
 }
 return <button type="button" {...props} disabled={disabled}
  onPointerDown={down} onPointerMove={move} onPointerLeave={cancel}
  onPointerCancel={cancel} onPointerUp={cancel} onContextMenu={e=>e.preventDefault()}
  aria-keyshortcuts="Shift+Enter" onKeyDown={e=>{
   if(e.shiftKey&&e.key==='Enter'){e.preventDefault();add()}
  }}
  onClick={e=>{if(!ignore.current||!e.detail)(open||add)()}}>{children}</button>
}

export default function RouteEvent({date,model,accounts,close,saved}){
 const dialog=useRef(null),pending=useRef(false)
 const [id]=useState(()=>crypto.randomUUID())
 const [due,setDue]=useState(date),[name,setName]=useState(''),[key,link]=useState('')
 const [step,choose]=useState('Visit Account'),[notes,write]=useState(''),[error,fail]=useState('')
 useEffect(()=>{
  const el=dialog.current
  el.showModal()
  return ()=>el.close()
 },[])
 const options=new Map()
 for(const r of model.all.flat())if(r.accountKey&&!r.hidden&&r.name)options.set(r.accountKey,r)
 for(const c of accounts)if(c.square_customer_id&&c.business_name&&c.is_test===false)
  options.set(c.square_customer_id,{name:c.business_name,city:c.city})
 const linked=options.get(key)
 const title=linked?.name||name.trim()
 const note=[step==='Other'?'':step,notes.trim()].filter(Boolean).join('\n')
 const valid=title&&note&&note.length<=1200&&isFollowUpDate(due)&&(!key||linked)
 async function save(e){
  e.preventDefault()
  if(!valid||pending.current||model.busy)return
  pending.current=true
  fail('')
  try{
   const item=JSON.stringify(['route',id,key,title,linked?.city||''])
   if(await model.sync({item,category:'Other',stage:'planned',note,due,version:null}))saved(due)
   else fail('Could not save the event. Check your connection and try again.')
  }finally{pending.current=false}
 }
 return <dialog ref={dialog} className="route-event" aria-labelledby="route-add-title"
  onCancel={e=>{e.preventDefault();if(!pending.current)close()}}>
  <form onSubmit={save}>
   <h3 id="route-add-title">Add Event</h3>
   <label>Date<input type="date" required value={due} onChange={e=>setDue(e.target.value)}/></label>
   <label>Account<select value={key} onChange={e=>link(e.target.value)}>
    <option value="">Enter a name</option>
    {[...options].sort((a,b)=>a[1].name.localeCompare(b[1].name)).map(([k,r])=>
     <option key={k} value={k}>{r.name}{r.city?' · '+r.city:''}</option>)}
   </select></label>
   {!key&&<label>Event or business name<input required maxLength={120} placeholder="Name of your stop" value={name} onChange={e=>setName(e.target.value)}/></label>}
   <label>Next step<select value={step} onChange={e=>choose(e.target.value)}>
    {['Visit Account','Drop Off Samples','Follow Up On Samples','Schedule Tasting','Check Shelf Stock','Reorder Check-In','Follow Up On Payment','Send Email','Call Buyer','Other'].map(s=><option key={s}>{s}</option>)}
   </select></label>
   <label>{step==='Other'?'Event details':'Notes (optional)'}<textarea rows={2} maxLength={1200} value={notes} onChange={e=>write(e.target.value)}/></label>
   {note.length>1200&&<small>Shorten notes by {note.length-1200} characters.</small>}
   {error&&<span role="alert">{error}</span>}
   <div className="tools"><button type="button" disabled={model.busy} onClick={close}>Cancel</button>
    <button type="submit" disabled={!valid||model.busy}>{model.busy?'Saving…':'Add Event'}</button></div>
  </form>
 </dialog>
}
