import {uiLabel} from './uiLabels.js'
import RouteTiming from './RouteTiming.jsx'
import {initialTiming,validTiming,timingPayload} from './routeTiming.js'
import {readRoute} from './routePlaces.js'
import FollowUpDate,{isFollowUpDate} from './FollowUpDate.jsx'
import MobileFold from './MobileFold.jsx'
import React,{useState,useEffect} from 'react'
import {supabase} from './main.jsx'
import {day} from './insights.js'
import {opportunities} from './opportunities.js'
import {reorderSchedule} from './routeExpected.js'

const categories=['Product Fit','Nurture','First Order','Past Due','Reorder','Other']
// A next step due today is both actionable and still on today's schedule.
export const matchesSalesStage=(r,stage)=>stage==='all'?!r.hidden:stage===r.stage||(stage==='planned'&&r.scheduledToday)
export function usePriorities(data,directory,archiveControl){
 const [records,set]=useState({}),[recordsReady,setRecordsReady]=useState(false),[busy,lock]=useState(true),[message,say]=useState(''),[lastChange,report]=useState(null)
 async function sync(change){
  lock(true)
  report(change?{item:change.item,stage:change.stage,due:change.due,status:'saving'}:null)
  try{
   const {data,error}=await supabase.rpc('xm_sales_actions',change?{change}:{})
   if(error)throw error
   set(data||{});setRecordsReady(true);say(change?.stage==='open'&&change?.category!=='Sales visibility'&&change?.version&&change?.calendarRemoval?'Removed from calendar.':change?.category==='Sales visibility'?(change.stage==='done'?'Removed from active sales.':'Sales visibility restored.'):change?'Saved · '+({done:'Completed',planned:'Next step confirmed',open:'Open'})[change.stage]:'')
   if(change)report({item:change.item,stage:change.stage,due:change.due,status:'saved'})
   return true
  }catch{
   setRecordsReady(false)
   if(change)report({item:change.item,stage:change.stage,due:change.due,status:'error'})
   say('Could not sync. Refresh actions and review before retrying.')
   return false
  }
  finally{lock(false)}
 }
 useEffect(()=>{sync()},[])
 const today=day(Date.now())
 const all=React.useMemo(()=>{
  const [,reorder,growth]=opportunities(data)
  const [attention,,naGrowth]=opportunities({sales:data?.attention||[]})
  const seen=new Set()
  const excluded=new Set(directory.filter(c=>c.archive?.square).map(c=>c.archive.square))
  return [[...attention,...naGrowth],reorder,growth].map((rows,i)=>{
   const list=rows.map(r=>{
    const item=JSON.stringify([i===1?'reorder':'review',r.accountKey||r.name,r.city,r.last,r.orders,r.name])
    const saved=records[item]
    const category=saved?.category||(i===1?'Reorder':r.overdue?'Past Due':!r.na?'Product Fit':r.orders===1?'First Order':'Nurture')
    return {...r,item,saved,category,stage:saved?.stage==='planned'&&saved.due<=today?'open':saved?.stage||'open'}
   })
   for(const [item,saved] of Object.entries(records)){
    let key
    try{key=JSON.parse(item)}catch{continue}
    if(Array.isArray(key)&&saved.stage==='done'&&saved.category==='Sales visibility'&&((key[0]==='inactive'&&i===0)||(key[0]==='removed'&&key[1]===i))){
     const identity=key[key.length-1],name=saved.note,city=Array.isArray(identity)?identity[1]:'',accountKey=Array.isArray(identity)?null:identity
     if(!list.some(x=>accountKey?x.accountKey===accountKey:x.name===name&&x.city===city))list.push({item:JSON.stringify(['hidden',accountKey||name,city]),accountKey,name,city,category:'Other',archived:true,reason:'Saved sales setting',action:'Restoring allows future matching opportunities to appear.'})
     continue
    }
    if(i===2||!Array.isArray(key)||key.length!==6||key[0]!== (i?'reorder':'review')||list.some(r=>r.item===item)||saved.stage==='open')continue
    list.push({item,saved,recommendation:data?.sales?.find(a=>a.accountKey===key[1])?.recommendation,name:key[5],city:key[2],last:key[3],category:saved.category,stage:saved.stage==='planned'&&saved.due<=today?'open':saved.stage,archived:true,reason:'Earlier purchase cycle',action:'Review the current account before contacting the buyer.'})
   }
   const rank=r=>r.saved?.due&&r.saved.due<=today?0:r.category==='Past Due'?3:r.category==='First Order'?2:1
   return list.filter(r=>!excluded.has(r.accountKey||JSON.parse(r.item)[1])).map(r=>{
    const key=JSON.parse(r.item)
    const accountKey=r.accountKey||(!r.accountKey&&key[1]!==r.name?key[1]:null)
    const identity=accountKey||[r.name,r.city]
    const inactive=JSON.stringify(['inactive',identity])
    const removed=JSON.stringify(['removed',i,identity])
    const hidden=records[inactive]?.stage==='done'?'inactive':records[removed]?.stage==='done'?'removed':null
    const scheduledToday=!hidden&&r.saved?.stage==='planned'&&r.saved.due===today
    return {...r,accountKey,inactive,removed,hidden,scheduledToday,stage:hidden||r.stage}
   }).filter(r=>!i?(!seen.has(r.item)&&seen.add(r.item)):true).sort((a,b)=>rank(a)-rank(b)||(a.saved?.due||'').localeCompare(b.saved?.due||''))
  })
 },[records,data,today,directory])
 function visibility(r,mode,restore=false){
  const item=r[mode]
  const prompt=restore?'Restore '+r.name+' to sales review?':mode==='inactive'?'Deactivate '+r.name+' across sales priorities and reorder reminders until restored? Portal access stays unchanged.':'Remove '+r.name+' from this list until restored? Other lists and portal access stay unchanged.'
  if(window.confirm(prompt+' Square POS stays unchanged.'))sync({item,stage:restore?'open':'done',category:'Sales visibility',note:r.name.slice(0,200),due:null,version:records[item]?.changed||null})
 }
 const addresses=new Map((data?.visitAddresses||[]).filter(row=>Array.isArray(row)&&row[0]&&row.length<=5).map(([id,street="",city="",state="",zip=""])=>[id,[street,city,state,zip]]))
 // Calendar plans survive even when their original BI cycle is outside the NA view.
 const visible=React.useMemo(()=>{
  const eligible=new Set((data?.attention||[]).map(r=>r.accountKey))
  return [all[0].filter(r=>r.na===true||(r.hidden&&eligible.has(r.accountKey))),all[1],all[2]]
 },[all,data])
 // Standalone stops have independent IDs so they never replace a sales follow-up.
 const stops=React.useMemo(()=>Object.entries(records).flatMap(([item,saved])=>{
  const route=readRoute(item)
  return route?[{item,saved,...route,category:saved.category,stage:saved.stage}]:[]
 }),[records])
 const routeEvents=stops.filter(stop=>stop.stage==='planned')
 const customPlaces=stops.filter(stop=>!stop.accountKey&&stop.stopAddress&&stop.stage!=='open')
 const schedule=React.useMemo(()=>reorderSchedule(data),[data])
 return {records,recordsReady,addresses,all,customPlaces,routeEvents,visible,reorderSchedule:schedule,attentionReady:Array.isArray(data?.attention),busy,message,lastChange,sync,visibility,archiveControl,groups:visible.map(rows=>rows.filter(r=>r.stage==='open'))}
}
const choices={
 'Next Steps':['Call Buyer','Send Text','Send Email','Send Reorder Reminder','Visit Account','Check Shelf Stock','Drop Off Samples','Follow Up On Samples','Send Portfolio & Pricing','Review Product Fit','Suggest New Flavor Or Brand','Schedule Tasting','Follow Up On Payment'],
 'Outcomes':['Reorder Confirmed','Left Voicemail','No Response','Awaiting Buyer Decision','Samples Delivered','Interested','Stock Sufficient','Follow Up Later','Declined','No Product Fit','Payment Received']
}
// Ranked by saved Needs Attention / Account Review activity. At the cutoff,
// prefer distinct stock-check and buyer-contact steps over another product-fit step.
const standardNextSteps=['Reorder Check-In','Drop Off Samples','Follow Up On Samples','Follow Up On Payment','Review Product Fit','Check Shelf Stock','Send Email']
export function Action({r,model,Outreach,accounts,reorder,calendar=false,mobilePanel,panelId,onDateEdit}){
 const prior=r.saved?.note||'',first=prior.split('\n')[0]
 const attention=mobilePanel!==undefined
 const sharedControls=attention||calendar
 const known=Object.values(choices).flat().includes(first)||(sharedControls&&standardNextSteps.includes(first))
 const [choice,choose]=useState(known?first:prior?'Other':'')
 const [timing,setTiming]=useState(()=>initialTiming(r.saved))
 const [show,toggle]=useState(false),[category,pick]=useState(r.category),[note,write]=useState(known?prior.slice(first.length).trim():prior),[due,date]=useState(r.saved?.due||'')
 const recommendation=String(r.action||'').trim()
 function useRecommendation(){
  if(!recommendation||note.trim())return
  write(recommendation.slice(0,1200))
  choose(current=>current||'Other')
 }
 const linked=accounts.filter(c=>r.accountKey&&c.is_test===false&&(c.square_customer_id===r.accountKey||c.square_customer_aliases?.includes(r.accountKey)))
 const portal=linked.length===1&&linked[0].user_id!==model.archiveControl.uid?linked[0]:null
 const disabled=model.busy||model.archiveControl.busy
 if(r.hidden)return <div className="attention-account-options" id={panelId?panelId+'-account':undefined} data-panel={mobilePanel} style={{marginTop:20}}><p>{r.hidden==='inactive'?'Inactive across sales lists.':'Removed from this list.'}</p><button type="button" style={{background:"#126344",color:"#fff",border:"1px solid #126344",borderRadius:9,padding:"12px 16px",fontWeight:700,minHeight:44,cursor:"pointer"}} disabled={disabled} onClick={()=>model.visibility(r,r.hidden,true)}>{r.hidden==='inactive'?'Reactivate Sales':'Restore to List'}</button></div>
 const text=[choice==='Other'?'':choice,note.trim()].filter(Boolean).join('\n')
 const invalid=!choice||text.length>1200||(calendar&&!validTiming(timing))
 const save=stage=>model.sync({item:r.item,stage,category,note:stage==='open'?prior:(text||choice),due:stage==='planned'?due:null,version:r.saved?.changed||null,...(calendar&&stage==='planned'?timingPayload(timing,r.saved):{})})
 function complete(){
  let completionNote=text||prior||'Completed'
  if(completionNote.length>1200){
   if(!window.confirm('Your draft exceeds 1,200 characters. Mark complete without saving these edits?'))return
   completionNote=prior||'Completed'
  }
  model.sync({item:r.item,stage:'done',category,note:completionNote,due:null,version:r.saved?.changed||null})
 }
 const result=model.lastChange?.item===r.item&&model.lastChange.stage==='planned'?model.lastChange:null
 const scheduleHint=result?.status==='saving'?'Saving next step…':result?.status==='error'?'Next step wasn’t saved. Refresh actions before trying again.':r.scheduledToday?(result?.status==='saved'&&result.due===r.saved.due?'Saved for today in Route Calendar.':'Scheduled for today in Route Calendar.'):''
 const actions=<div className={attention?'tools attention-submit':'tools'} style={{flexWrap:'wrap'}}>
 <button type="button" disabled={disabled||invalid||!due||(sharedControls&&!isFollowUpDate(due))} onClick={()=>save('planned')}>{calendar?'Save Changes':'Confirm Next Step'}</button>
 {r.saved?.stage==='done'&&<button disabled={disabled} onClick={()=>save('open')}>Reopen</button>}
 {r.stage!=='done'&&<button type="button" disabled={disabled} onClick={complete}>Mark Complete</button>}</div>
 const categoryField=<label>Category<select style={{width:'100%'}} value={category} onChange={e=>pick(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
 const notes=<label>Notes (Optional)<textarea style={{width:'100%',display:'block',padding:10,fontFamily:'inherit',fontSize:16,lineHeight:1.4,color:'inherit',background:'transparent',border:'1px solid var(--edge)',borderRadius:8}} rows={3} maxLength={1200} value={note} onChange={e=>write(e.target.value)} placeholder={attention&&recommendation?recommendation:'Buyer feedback, sample request or follow-up plan'}/></label>
 const samples=r.recommendation&&<div style={{borderLeft:'3px solid #4285df',padding:'6px 12px',display:'grid',gap:5}}><small>Suggested Samples</small>{r.recommendation.split(' | ').map(line=><div key={line}>{line}</div>)}</div>
 return <>
 <div className="attention-action-form" id={panelId?panelId+'-next':undefined} data-panel={mobilePanel} style={attention?undefined:{display:'grid',gap:12,marginTop:18}}>
 {attention&&<>
  {actions}
  <small role={result?.status==='error'?'alert':'status'} hidden={!scheduleHint}>{scheduleHint}</small>
 </>}
 {reorder&&!r.archived&&<><button aria-expanded={show} onClick={()=>toggle(!show)}>{show?'Close':'Prepare'} Reorder Reminder</button>{show&&<Outreach rows={[r]} accounts={accounts} compact/>}</>}
 {!attention&&categoryField}
 <label>Outcome Or Next Step{sharedControls
  ?<select style={{width:'100%'}} value={standardNextSteps.includes(choice)?choice:''} onChange={e=>choose(e.target.value)}>
    <option value="" disabled>{choice&&choice!=='Other'&&!standardNextSteps.includes(choice)?'Saved: '+choice:choice==='Other'?(prior?'Saved: Custom Note':'Custom Note'):'Select a Next Step'}</option>
    {standardNextSteps.map(v=><option key={v} value={v}>{uiLabel(v)}</option>)}
   </select>
  :<select style={{width:'100%'}} value={choice} onChange={e=>choose(e.target.value)}><option value="">Select an Outcome or Next Step</option>{Object.entries(choices).map(([group,values])=><optgroup key={group} label={group}>{values.map(v=><option key={v} value={v}>{uiLabel(v)}</option>)}</optgroup>)}<option>Other</option></select>}</label>
 {sharedControls?<FollowUpDate value={due} onChange={value=>{if(value!==due){date(value);onDateEdit?.()}}}/>:<label>Follow-Up Date <input type="date" value={due} onChange={e=>date(e.target.value)}/></label>}
 {calendar&&<RouteTiming value={timing} onChange={setTiming} disabled={disabled}/>}
 {text.length>1200&&<small role="alert">Shorten your notes by {text.length-1200} characters.</small>}
 {attention?<div className="attention-notes"><MobileFold title="Notes and Category (Optional)" heading="h4" className="no-desktop-heading" summary={note.trim()?'Notes entered':null}>
  {notes}
  {recommendation&&!note.trim()&&<button type="button" className="outline" onClick={useRecommendation}>Use Recommendation</button>}
  {categoryField}
  {samples}
 </MobileFold></div>:notes}
 {!attention&&samples}
 {!attention&&actions}
 {!attention&&!calendar&&r.scheduledToday&&<small>Scheduled for today in Route Calendar.</small>}
 </div>
 {!calendar&&<section className="attention-account-options" id={panelId?panelId+'-account':undefined} data-panel={mobilePanel} style={{borderTop:'1px solid var(--edge)',marginTop:8,paddingTop:16}}>
 <MobileFold title="Account Actions">
 <div className="tools" style={{flexWrap:'wrap',gap:8}}>
 <button className="outline" disabled={disabled} onClick={()=>model.visibility(r,'removed')}>Remove from List</button>
 <button className="outline" disabled={disabled} onClick={()=>model.visibility(r,'inactive')}>Deactivate in Sales</button>
 {portal&&<button className="outline" disabled={disabled} onClick={()=>model.archiveControl.toggleArchive(portal)}>Deactivate &amp; Archive Portal Account</button>}
 </div>
 </MobileFold>
 </section>}
 </>
}
export function Filters({scope,limit,stage,status,rows}){
 return <div className="tools" style={{flexWrap:'wrap'}}>
 <select aria-label="Status" value={stage} onChange={e=>status(e.target.value)}>{Object.entries({open:'Open',planned:'Next Steps',done:'Completed',all:'All Active Statuses',removed:'Removed',inactive:'Inactive'}).map(([v,t])=><option key={v} value={v}>{t} ({rows.filter(r=>matchesSalesStage(r,v)).length})</option>)}</select>
 <select aria-label="Category" value={scope} onChange={e=>limit(e.target.value)}><option>All Categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
}
