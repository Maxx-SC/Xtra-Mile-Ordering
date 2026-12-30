import {uiLabel} from './uiLabels.js'
import RouteTiming from './RouteTiming.jsx'
import {initialTiming,validTiming,timingPayload,timingChanged} from './routeTiming.js'
import {blankAddress,findPlaces,routePlaces,splitAddress,validAddress} from './routePlaces.js'
import React,{useEffect,useId,useRef,useState} from 'react'
import {mapQuery} from './mapPlaces.js'
import {supabase} from './main.jsx'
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

export default function RouteEvent({date,initialTime='',model,accounts,close,saved,event,details,complete,remove}){
 const prior=event?.saved.note||''
 const first=prior.split('\n')[0]
 const known=steps.includes(first)&&first!=='Other'
 const dialog=useRef(null),pending=useRef(false)
 const [action,setAction]=useState('')
 const completing=action==='complete',removing=action==='remove',working=!!action
 const [id]=useState(()=>event?null:crypto.randomUUID())
 const [timing,setTiming]=useState(()=>initialTiming(event?.saved,initialTime))
 const changedTime=timingChanged(timing,event?.saved)
 const [due,setDue]=useState(date),[name,setName]=useState(''),[key,link]=useState('')
 const [step,choose]=useState(event?(known?first:'Other'):'Visit Account'),[notes,write]=useState(known?prior.slice(first.length+1):prior),[error,fail]=useState('')
 useEffect(()=>{
  const el=dialog.current
  el.showModal()
  return ()=>el.close()
 },[])
 const [query,search]=useState(''),[showPlaces,setShowPlaces]=useState(false)
 const [mapMatches,setMapMatches]=useState([]),[mapStatus,setMapStatus]=useState(''),[retryMap,retrySearch]=React.useReducer(n=>n+1,0)
 const [highlight,setHighlight]=useState(-1)
 const chosen=useRef(false),suggestionsId=useId(),lookupCache=useRef(new Map()),lookupSequence=useRef(0)
 const [address,setAddress]=useState(blankAddress)
 const places=React.useMemo(()=>event?[]:routePlaces(model,accounts),[event,model,accounts])
 const matches=showPlaces&&query.trim().length>=2?findPlaces(places,query).slice(0,6):[]
 const mapTerm=mapQuery(query)
 const pasted=splitAddress(query)
 const options=[...mapMatches,...matches.map(p=>({...p,source:'saved'})),...(query.trim()?[{id:'manual',key:'',name:pasted?pasted[0]:query.trim().slice(0,120),address:pasted||address,source:'manual'}]:[])]
 useEffect(()=>{
  const run=++lookupSequence.current
  setMapMatches([]);setHighlight(-1);setMapStatus('')
  if(event||!showPlaces||!mapTerm)return
  const saved=lookupCache.current.get(mapTerm.toLowerCase())
  if(saved){setMapMatches(saved);setMapStatus(saved.length?'':'No map matches. Try adding a city or ZIP.');return}
  setMapStatus('Searching the map…')
  const ctl=new AbortController()
  const timer=setTimeout(async()=>{
   try{
    const {data:{session}}=await supabase.auth.getSession()
    if(!session)throw Error('Sign in to search maps.')
    if(ctl.signal.aborted)return
    const response=await fetch('/api/places',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({query:mapTerm}),cache:'no-store',redirect:'error',signal:ctl.signal})
    const result=await response.json()
    if(!response.ok||!Array.isArray(result.places))throw Error(response.status===429?'Map search is busy. Try again.':'Map search unavailable. Enter the address manually.')
    if(run!==lookupSequence.current||ctl.signal.aborted)return
    const rows=result.places.filter(p=>p&&typeof p.name==='string'&&Array.isArray(p.address)&&p.address.length===4&&p.address.every(v=>typeof v==='string'))
    lookupCache.current.set(mapTerm.toLowerCase(),rows)
    if(lookupCache.current.size>20)lookupCache.current.delete(lookupCache.current.keys().next().value)
    setMapMatches(rows);setMapStatus(rows.length?'':'No map matches. Try adding a city or ZIP.')
   }catch(e){if(run===lookupSequence.current&&!ctl.signal.aborted){setMapMatches([]);setMapStatus(e.message||'Map search unavailable.')}}
  },950)
  return ()=>{clearTimeout(timer);ctl.abort()}
 },[mapTerm,showPlaces,retryMap,event])
 useEffect(()=>{if(showPlaces&&highlight>=0)document.getElementById(suggestionsId+'-'+highlight)?.scrollIntoView({block:'nearest'})},[highlight,showPlaces,suggestionsId])
 function changeName(value){
  if(chosen.current){chosen.current=false;link('');setAddress(blankAddress)}
  setName(value);search(value);setShowPlaces(true);setMapMatches([]);setHighlight(-1)
 }
 function useTyped(){selectPlace({key:'',name:pasted?pasted[0]:query.trim().slice(0,120),address:pasted||address,source:'manual'})}

 function selectPlace(place){
  link(place.key)
  setName(place.name)
  setAddress([...place.address])
  chosen.current=place.source!=='manual'
  setMapMatches([]);setHighlight(-1)
  search('')
  setShowPlaces(false)
 }
 function changeField(index,value){
  const parsed=index===0&&splitAddress(value)
  if(query.trim()){setName(name.trim().slice(0,120));search('');setShowPlaces(false)}
  setAddress(parsed||address.map((field,i)=>i===index?value:field))
 }
 const title=event?.name||name.trim()
 const fields=address.map(value=>value.trim())
 const ready=validAddress(fields)
 const hasAddress=fields.some(Boolean)
 const item=event?.item||JSON.stringify(['route',id,key,title,fields[1],...(ready?[fields]:[])])
 const tooLong=!event&&item.length>512
 const untouched=event&&step===(known?first:'Other')&&notes===(known?prior.slice(first.length+1):prior)
 const note=untouched?prior:[step==='Other'?'':step,notes.trim()].filter(Boolean).join('\n')
 const valid=(!event||due!==date||note!==prior||changedTime)&&validTiming(timing)&&!query.trim()&&title&&title.length<=120&&note&&note.length<=1200&&isFollowUpDate(due)&&!tooLong&&(!hasAddress||ready)
 const completeReady=!!event&&!!complete&&untouched&&date===due&&!changedTime
 async function finish(kind='complete'){
  const operation=kind==='remove'?remove:complete
  if(!completeReady||!operation||pending.current||model.busy)return
  if(kind==='remove'&&!window.confirm('Remove '+event.name+' from the calendar? The account and saved notes will be kept.'))return
  pending.current=true
  setAction(kind);fail('')
  const message=kind==='remove'?'Could not remove this event. Refresh the calendar before retrying.':'Could not mark this task complete. Refresh the calendar before retrying.'
  try{
   if(await operation(event)){close();return}
   fail(message)
  }catch{fail(message)}
  finally{pending.current=false;setAction('')}
 }
 async function save(e){
  e.preventDefault()
  if(!valid||pending.current||model.busy)return
  pending.current=true
  fail('')
  try{
   if(await model.sync({item,category:event?.saved.category??'Other',stage:'planned',note,due,version:event?.saved.changed??null,...timingPayload(timing,event?.saved)}))saved(due)
   else fail('Save unconfirmed. Refresh the calendar and check this event before retrying.')
  }finally{pending.current=false}
 }
 return <dialog ref={dialog} className="route-event" aria-labelledby="route-add-title"
  onCancel={e=>{e.preventDefault();if(!pending.current)close()}}>
  <form onSubmit={save}>
   <h3 id="route-add-title">{event?'Quick Edit':'Add Event'}</h3>
   {event&&<strong className="route-edit-business-name">{event.name}</strong>}
   {event&&complete&&<>
    <div className="tools"><button type="button" className="route-calendar-action" data-route-action="complete" style={{width:'100%',minHeight:44,justifyContent:'center'}} disabled={model.busy||working||!completeReady} onClick={()=>finish()}>{completing?'Completing…':'Task Complete'}</button></div>
    {!completeReady&&<small>Save or revert changes before completing this task.</small>}
   </>}
   <label>Date<input type="date" required disabled={working} value={due} onChange={e=>setDue(e.target.value)}/></label>
   <RouteTiming value={timing} onChange={setTiming} disabled={working||model.busy}/>
   {!event&&<>
    <div className="place-search" onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setShowPlaces(false)}}>
     <label>Event or business name or address<input role="combobox" type="text" autoComplete="off" required maxLength={240} placeholder="Type to search"
      aria-autocomplete="list" aria-expanded={showPlaces&&!!query.trim()} aria-controls={showPlaces&&query.trim()?suggestionsId:undefined}
      aria-activedescendant={showPlaces&&highlight>=0&&options[highlight]?suggestionsId+'-'+highlight:undefined}
      value={name} onFocus={()=>{if(query.trim())setShowPlaces(true)}} onChange={e=>changeName(e.target.value)}
      onKeyDown={e=>{
       if(e.key==='Escape'&&showPlaces){e.preventDefault();e.stopPropagation();setShowPlaces(false);setHighlight(-1)}
       if(e.key==='ArrowDown'&&options.length){e.preventDefault();setShowPlaces(true);setHighlight(n=>(n+1)%options.length)}
       if(e.key==='ArrowUp'&&options.length){e.preventDefault();setHighlight(n=>(n<=0?options.length-1:n-1))}
       if(e.key==='Enter'){
        // Accept the typed value without submitting the event. A deliberate
        // keyboard-highlighted suggestion still takes priority.
        if(e.nativeEvent?.isComposing||e.isComposing||e.keyCode===229)return
        e.preventDefault()
        if(!query.trim())return
        if(showPlaces&&highlight>=0&&options[highlight])selectPlace(options[highlight]);else useTyped()
       }
      }}/></label>
     {showPlaces&&query.trim()&&<div className="place-options map-place-options" id={suggestionsId} role="listbox" aria-label="Business and address matches">
      {mapStatus&&<small role="status">{mapStatus}</small>}
      {mapStatus.startsWith('Map search')&&<button type="button" className="outline" onClick={retrySearch}>Retry Map Search</button>}
      {options.map((place,i)=><React.Fragment key={place.id}>
       {(i===0||place.source!==options[i-1]?.source)&&place.source!=='manual'&&<small className="map-source-label">{place.source==='map'?'Map Results':'Saved Stops'}</small>}
       <button id={suggestionsId+'-'+i} type="button" role="option" aria-selected={highlight===i} onMouseDown={e=>e.preventDefault()} onClick={()=>selectPlace(place)}>
        <strong>{place.source==='manual'?(pasted?'Use this pasted address':'Use entered name / enter address manually'):place.name}</strong>
        {place.source!=='manual'&&<small>{place.displayAddress||place.address.filter(Boolean).join(', ')||'Address needed'}{!validAddress(place.address)?' · Address needs review':''}</small>}
       </button></React.Fragment>)}
     </div>}
     {!showPlaces&&query.trim()&&<button type="button" className="outline" onClick={useTyped}>Use Entered Name/Address</button>}
     <small className="map-attribution">Map search: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> · <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon</a>. Verify the selected address.</small>
    </div>
    {key&&<button type="button" className="outline" onClick={()=>{link('');chosen.current=false}}>Unlink Saved Account (Keep Address)</button>}
    <div className="stop-fields">
     {['Street and suite','City','State','ZIP Code'].map((field,i)=><label key={field}>{field}
      <input autoComplete="off" value={address[i]} maxLength={[240,80,40,10][i]}
       placeholder={['Street or paste full address','City','SC','29401'][i]}
       onChange={e=>changeField(i,e.target.value)}/></label>)}
    </div>
    <small role="status">{tooLong?'Shorten the name or address.':ready?'Ready for Zeo · '+fields.join(', '):
     hasAddress?'Complete the address with a 5-digit ZIP or ZIP+4, or clear it for a calendar-only event.':'Add an address to include this stop in Zeo.'}</small>
    {hasAddress&&!ready&&<button type="button" className="outline" onClick={()=>setAddress(blankAddress)}>Clear Address</button>}
   </>}
   <label>Next step<select disabled={working} value={step} onChange={e=>choose(e.target.value)}>
    {steps.map(s=><option key={s} value={s}>{uiLabel(s)}</option>)}
   </select></label>
   <label>{step==='Other'?'Event details':'Notes (optional)'}<textarea disabled={working} rows={2} maxLength={1200} value={notes} onChange={e=>write(e.target.value)}/></label>
   {note.length>1200&&<small>Shorten notes by {note.length-1200} characters.</small>}
   {error&&<span role="alert">{error}</span>}
   {event&&details&&<details className="route-quick-details"><summary>Details</summary>{details}</details>}
   {event&&remove&&<button type="button" className="outline route-remove-event" disabled={model.busy||working||!completeReady} onClick={()=>finish('remove')}>{removing?'Removing…':'Remove Event'}</button>}
   <div className="tools"><button type="button" disabled={model.busy||working} onClick={close}>Cancel</button>
    <button type="submit" disabled={!valid||model.busy||working}>{model.busy?'Saving…':event?'Save Changes':'Add Event'}</button></div>
  </form>
 </dialog>
}
