import {blankAddress,findPlaces,routePlaces,splitAddress,validAddress} from './routePlaces.js'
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

const steps=['Visit Account','Drop Off Samples','Follow Up On Samples','Schedule Tasting','Check Shelf Stock','Reorder Check-In','Follow Up On Payment','Review Product Fit','Send Email','Call Buyer','Other']

export default function RouteEvent({date,model,accounts,close,saved,event,preview}){
 const prior=event?.saved.note||''
 const first=prior.split('\n')[0]
 const known=steps.includes(first)&&first!=='Other'
 const dialog=useRef(null),pending=useRef(false)
 const [id]=useState(()=>event?null:crypto.randomUUID())
 const [due,setDue]=useState(date),[name,setName]=useState(''),[key,link]=useState('')
 const [step,choose]=useState(event?(known?first:'Other'):'Visit Account'),[notes,write]=useState(known?prior.slice(first.length+1):prior),[error,fail]=useState('')
 useEffect(()=>{
  const el=dialog.current
  el.showModal()
  return ()=>el.close()
 },[])
 const [query,search]=useState(''),[showPlaces,setShowPlaces]=useState(false)
 const [address,setAddress]=useState(blankAddress)
 const places=React.useMemo(()=>event?[]:routePlaces(model,accounts),[event,model,accounts])
 const matches=showPlaces?findPlaces(places,query):[]
 function selectPlace(place){
  link(place.key)
  setName(place.name)
  setAddress(place.address)
  search('')
  setShowPlaces(false)
 }
 function changeField(index,value){
  const pasted=index===0&&splitAddress(value)
  setAddress(pasted||address.map((field,i)=>i===index?value:field))
 }
 const title=event?.name||name.trim()
 const fields=address.map(value=>value.trim())
 const ready=validAddress(fields)
 const hasAddress=fields.some(Boolean)
 const item=event?.item||JSON.stringify(['route',id,key,title,fields[1],...(ready?[fields]:[])])
 const tooLong=!event&&item.length>512
 const untouched=event&&step===(known?first:'Other')&&notes===(known?prior.slice(first.length+1):prior)
 const note=untouched?prior:[step==='Other'?'':step,notes.trim()].filter(Boolean).join('\n')
 const valid=(!event||due!==date||note!==prior)&&!query.trim()&&title&&note&&note.length<=1200&&isFollowUpDate(due)&&!tooLong&&(!hasAddress||ready)
 async function save(e){
  e.preventDefault()
  if(!valid||pending.current||model.busy)return
  pending.current=true
  fail('')
  try{
   if(await model.sync({item,category:event?.saved.category??'Other',stage:'planned',note,due,version:event?.saved.changed??null}))saved(due)
   else fail('Save unconfirmed. Refresh the calendar and check this event before retrying.')
  }finally{pending.current=false}
 }
 return <dialog ref={dialog} className="route-event" aria-labelledby="route-add-title"
  onCancel={e=>{e.preventDefault();if(!pending.current)close()}}>
  <form onSubmit={save}>
   <h3 id="route-add-title">{event?'Quick Edit':'Add Event'}</h3>
   {event&&<strong>{event.name}</strong>}
   <label>Date<input type="date" required value={due} onChange={e=>setDue(e.target.value)}/></label>
   {!event&&<>
    <div className="place-search" onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setShowPlaces(false)}}
     onKeyDown={e=>{
      if(e.key==='Escape'&&showPlaces){e.preventDefault();setShowPlaces(false)}
      if(e.key==='Enter'&&e.target.type==='search'){e.preventDefault();e.currentTarget.querySelector('button')?.focus()}
     }}>
     <label>Find a saved stop<input type="search" autoComplete="off" placeholder="Business name or address"
      value={query} onClick={()=>setShowPlaces(true)} onFocus={()=>setShowPlaces(true)} onChange={e=>{search(e.target.value);setShowPlaces(true)}}/></label>
     {showPlaces&&<div className="place-options">
      {matches.slice(0,40).map(place=><button key={place.id} type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>selectPlace(place)}>
       <strong>{place.name}</strong><small>{place.address.filter(Boolean).join(', ')||'Address needed'}</small>
      </button>)}
      {matches.length>40&&<small>Type more to narrow the list.</small>}
      {query.trim()&&<button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{
       const pasted=splitAddress(query)
       selectPlace({key:'',name:pasted?'':query.trim().slice(0,120),address:pasted||blankAddress})
      }}>{splitAddress(query)?'Use this address':'Use as a new business name'}</button>}
     </div>}
     {!showPlaces&&query.trim()&&<small>Select a stop or clear your search to continue.</small>}
    </div>
    <label>Event or business name<input required maxLength={120} placeholder="Name of your stop" value={name}
     readOnly={!!key} onChange={e=>setName(e.target.value)}/></label>
    {key&&<button type="button" className="outline" onClick={()=>selectPlace({key:'',name:'',address:blankAddress})}>Clear linked account</button>}
    <div className="stop-fields">
     {['Street and suite','City','State','ZIP Code'].map((field,i)=><label key={field}>{field}
      <input autoComplete="off" value={address[i]} maxLength={[240,80,40,10][i]}
       placeholder={['Street or paste full address','City','SC','29401'][i]}
       onChange={e=>changeField(i,e.target.value)}/></label>)}
    </div>
    <small role="status">{tooLong?'Shorten the name or address.':ready?'Ready for Zeo · '+fields.join(', '):
     hasAddress?'Complete the address with a 5-digit ZIP or ZIP+4, or clear it for a calendar-only event.':'Add an address to include this stop in Zeo.'}</small>
    {hasAddress&&!ready&&<button type="button" className="outline" onClick={()=>setAddress(blankAddress)}>Clear address</button>}
   </>}
   <label>Next step<select value={step} onChange={e=>choose(e.target.value)}>
    {steps.map(s=><option key={s}>{s}</option>)}
   </select></label>
   <label>{step==='Other'?'Event details':'Notes (optional)'}<textarea rows={2} maxLength={1200} value={notes} onChange={e=>write(e.target.value)}/></label>
   {note.length>1200&&<small>Shorten notes by {note.length-1200} characters.</small>}
   {error&&<span role="alert">{error}</span>}
   {event&&<button type="button" className="plain" disabled={model.busy||!untouched||date!==due} onClick={preview}>View details &amp; completion</button>}
   <div className="tools"><button type="button" disabled={model.busy} onClick={close}>Cancel</button>
    <button type="submit" disabled={!valid||model.busy}>{model.busy?'Saving…':event?'Save changes':'Add Event'}</button></div>
  </form>
 </dialog>
}
