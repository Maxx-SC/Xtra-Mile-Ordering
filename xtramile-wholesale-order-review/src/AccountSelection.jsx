import React,{useEffect,useRef,useState} from 'react'
import {eligibility} from './accountBatch.js'

export function useSelection(rows,scope){
 const [selection,set]=useState(new Map())
 const clear=()=>set(new Map())
 useEffect(()=>{clear()},[scope])
 const has=c=>selection.has(c.id)&&selection.get(c.id)===c.updated_at
 const selected=rows.filter(has)
 function toggle(c){
   const next=new Map(selection)
   if(has(c))next.delete(c.id)
   else next.set(c.id,c.updated_at)
   set(next)
 }
 const all=rows.length>0&&selected.length===rows.length
 const toggleAll=()=>set(all?new Map():new Map(rows.map(c=>[c.id,c.updated_at])))
 return {selected,has,toggle,all,toggleAll,clear}
}

export default function AccountSelection({selection,count,archived,uid,readiness,directory,busy,runBatch}){
 const {selected,all,toggleAll,clear}=selection
 const [plan,review]=useState(null)
 const [stage,setStage]=useState('review')
 const [results,report]=useState([])
 const [error,warn]=useState('')
 const dialog=useRef(null),stop=useRef(false),lock=useRef(false)
 useEffect(()=>()=>{stop.current=true},[])
 const eligible=(c,action)=>eligibility(c,action,uid,readiness,directory)
 function start(action){
   const items=selected.map(c=>({c,reason:eligible(c,action)}))
   review({action,items,ready:items.filter(x=>!x.reason).map(x=>x.c)})
   setStage('review');report([]);warn('')
   dialog.current.showModal()
 }
 const stale=plan?.ready.some(c=>!selected.some(x=>x.id===c.id&&x.updated_at===c.updated_at&&!eligible(x,plan.action)))
 async function confirm(){
   if(stale||busy||lock.current||!plan.ready.length)return
   lock.current=true;stop.current=false;setStage('running')
   try{await runBatch(plan.action,plan.ready,()=>!stop.current,report)}
   catch{warn('Could not verify the batch. Refresh Accounts before taking further action.')}
   finally{lock.current=false;setStage('done');clear()}
 }
 const running=stage==='running'
 const success=results.filter(r=>r.ok).length
 const invitations=plan?.ready.filter(c=>c.user_id===null).length
 return <>
 {count>0&&<div className="xm-bulk xm-tools">
 <label><input type="checkbox" checked={all} ref={el=>{if(el)el.indeterminate=!all&&selected.length>0}} disabled={busy} onChange={toggleAll}/>Select all ({count})</label>
 <strong aria-live="polite">{selected.length} selected</strong>
 {selected.length>0&&<>
 {(archived?['Restore']:['Approve','Archive']).map(action=>{
   const n=selected.filter(c=>!eligible(c,action)).length
   return <button type="button" key={action} className={action==='Archive'?'outline':'primary'} disabled={busy||!n} onClick={()=>start(action)}>{action} ({n})</button>
 })}
 <button type="button" className="outline" disabled={busy} onClick={clear}>Clear</button>
 </>}
 </div>}
 <dialog ref={dialog} className="xm-batch-dialog" aria-labelledby="batch-heading" onCancel={e=>{if(lock.current)e.preventDefault()}} onClose={()=>review(null)}>
 {plan&&<>
 <h3 id="batch-heading">{stage==='review'?plan.action+' '+plan.ready.length+' account'+(plan.ready.length===1?'':'s')+'?':plan.action+' · '+(running?'In progress':'Results')}</h3>
 {stage==='review'?<>
 {plan.action==='Approve'?<p>Approval can create or link Square customers and send welcome emails. {invitations} password setup invitation{invitations===1?'':'s'} may grant access to accounts and orders. Verify each email and location. Conflicting Square matches require individual review.</p>:
 <p>{plan.action==='Restore'?'Return accounts to their previous status. Previously approved accounts can order again.':'Block new orders and hide these accounts from active lists.'} Existing orders, invoices and Square history stay unchanged.</p>}
 {stale&&<p role="alert">Selection changed. Cancel and review again.</p>}
 </>:<div role="status">{success} completed · {results.length-success} to review · {plan.ready.length-results.length} {running?'remaining':'not processed'}{error&&<p>{error}</p>}</div>}
 <ul>{plan.items.map(({c,reason})=>{
   const result=results.find(x=>x.account.id===c.id)
   return <li key={c.id}><strong>{c.business_name}</strong>
   <div>{c.email} · {[c.delivery_address,c.city].filter(Boolean).join(', ')}</div>
   <small>{reason?'Skipped · '+reason:result?.text||(stage==='done'?'Not processed':plan.action==='Approve'?c.user_id?'Verified login · Welcome email eligible':'Password setup invitation':plan.action==='Restore'?'Restore to '+c.archive.previous:'Archive · '+c.approval_status)}</small></li>
 })}</ul>
 <div className="xm-tools">
 {running?<button type="button" className="outline" disabled={!!error} onClick={()=>{stop.current=true;warn('Stopping after the current account.')}}>Stop after current account</button>:<>
 <button type="button" className="outline" onClick={()=>dialog.current.close()}>{stage==='done'?'Done':'Cancel'}</button>
 {stage==='review'&&<button type="button" className="primary" disabled={busy||stale||!plan.ready.length} onClick={confirm}>Confirm {plan.action.toLowerCase()} ({plan.ready.length})</button>}
 </>}
 </div></>}
 </dialog>
 </>
}
