import React,{useState,useEffect,useRef} from 'react'
import {supabase} from './main.jsx'
const money=c=>'$'+(c/100).toFixed(2)
export default function SquareReconcile({disabled,lock,onReconciled,focusIds}){
 const [scan,setScan]=useState(null),[chosen,choose]=useState({}),[status,say]=useState(''),[working,setWorking]=useState(false),[filter,setFilter]=useState('all')
 const lastFocus=useRef(null)
 useEffect(()=>{if(focusIds?.length&&focusIds!==lastFocus.current&&!disabled&&!working){lastFocus.current=focusIds;run(()=>refresh(focusIds))}},[focusIds,disabled,working])
 const visible=(scan?.plans||[]).filter(p=>filter==='all'||(filter==='active'?p.active:!p.active))
 const eligible=p=>p.rows.filter(r=>r.changed||p.link).map(r=>r.id)
 const selected=(scan?.plans||[]).filter(p=>(chosen[p.id]||[]).length)
 const count=selected.reduce((n,p)=>n+chosen[p.id].length,0)
 function setProduct(p,v){choose(old=>({...old,[p.id]:v==='all'?eligible(p):[]}))}
 function setRow(p,r,v){choose(old=>({...old,[p.id]:v==='apply'?[...new Set([...(old[p.id]||[]),r.id])]:(old[p.id]||[]).filter(x=>x!==r.id)}))}
 async function call(body){
  const {data,error}=await supabase.functions.invoke('xm-square-catalog-reconcile',{body})
  if(error||data?.error)throw Error(data?.error||'Square reconciliation request failed. Rescan before retrying.')
  return data
 }
 async function run(fn){
  if(disabled||working)return
  setWorking(true);lock(true);say('')
  try{await fn()}catch(e){say(e.message||'Reconciliation failed. Rescan.')}finally{lock(false);setWorking(false)}
 }
 async function refresh(ids=[]){
  setScan(null);choose({})
  const data=await call({action:'scan'})
  if(!Array.isArray(data?.plans)||!Array.isArray(data?.review))throw Error('Square scan not verified.')
  setScan(data);setFilter('all')
  if(ids.length){
   const relevant=data.plans.filter(p=>p.rows.some(r=>ids.includes(r.id)))
   choose(Object.fromEntries(relevant.map(p=>[p.id,p.link?eligible(p):eligible(p).filter(id=>ids.includes(id))])))
  }
 }
 async function apply(){
  if(!count||selected.length>20||selected.some(p=>p.link&&chosen[p.id].length!==3))return
  if(!window.confirm('Update '+count+' selected Square variations from the dashboard catalog? Existing variation IDs, inventory settings and activation status will stay unchanged. This writes to the live Square catalog.'))return
  await run(async()=>{
   const items=selected.map(p=>({id:p.id,preview:p,selected:chosen[p.id]}))
   setScan(null);choose({})
   const data=await call({action:'apply',items})
   if(!Array.isArray(data?.results))throw Error('Square write unconfirmed. Rescan before retrying.')
   await onReconciled()
   const good=data.results.filter(r=>r.status==='verified'),bad=data.results.filter(r=>r.status!=='verified')
   say(good.reduce((n,r)=>n+r.count,0)+' variations verified'+(good.some(r=>r.linked)?' · '+good.filter(r=>r.linked).length+' existing item links saved':'')+'.'+(bad.length?' Review unconfirmed: '+bad.map(r=>r.sku).join(', ')+'. Rescan.':''))
  })
 }
 return <div className="xm-square-controls">
  <div className="xmbar"><button type="button" disabled={disabled||working} onClick={()=>run(()=>refresh())}>{working?'Working…':'Reconcile with Square'}</button></div>
  {status&&<p role="status">{status}</p>}
  {scan&&<section className="xm-square-panel" aria-label="Reconcile with Square">
   <h3>Reconcile with Square ({scan.plans.length})</h3>
   <small>{scan.matched} matched · {scan.review.length} need review · {scan.ignored} skipped</small>
   <div className="xmbar">
    <select aria-label="Reconciliation product status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All Products</option><option value="active">Active</option><option value="inactive">Deactivated</option></select>
    <button type="button" disabled={!visible.length||visible.length>20} onClick={()=>choose(old=>({...old,...Object.fromEntries(visible.map(p=>[p.id,eligible(p)]))}))}>Select Visible</button>
    <button type="button" onClick={()=>choose({})}>Clear Selection</button>
   </div>
   {visible.map(p=><details key={p.id} className="xm-square-row" open={p.rows.some(r=>focusIds?.includes(r.id))||undefined}>
    <summary><span><b>{p.label}</b><small>{p.sku} · {p.active?'Active':'Deactivated'}{p.link?' · Link existing item':''}</small></span><span>{(chosen[p.id]||[]).length}/{eligible(p).length} selected</span></summary>
    <div className="xm-square-body">
     <label>Product action<select aria-label={'Reconcile '+p.sku} value={(chosen[p.id]||[]).length===eligible(p).length?'all':(chosen[p.id]||[]).length?'partial':'skip'} onChange={e=>setProduct(p,e.target.value)}>
      <option value="skip">Skip Product</option><option value="all">{p.link?'Reconcile All Tiers and Link':'Reconcile All Changed Tiers'}</option><option value="partial" disabled>Selected Tiers</option>
     </select></label>
     {p.rows.map(r=><div key={r.id} className="xm-square-tier"><div><b>Tier {r.tier} · {r.range} cases</b><small>{r.old_name}</small><small>{r.old_sku||'No SKU'} · {money(r.old_cents)} → {p.sku} · {money(r.cents)}</small>{r.name!==r.old_name&&<small>{r.name}</small>}</div>
      {p.link?<b>{(chosen[p.id]||[]).length?'Selected':'Not selected'}</b>:r.changed?<select aria-label={p.sku+' tier '+r.tier} value={(chosen[p.id]||[]).includes(r.id)?'apply':'skip'} onChange={e=>setRow(p,r,e.target.value)}><option value="skip">Skip</option><option value="apply">Reconcile</option></select>:<b>Matched</b>}
     </div>)}
    </div>
   </details>)}
   {!!scan.review.length&&<details className="xm-square-row"><summary><b>Needs review ({scan.review.length})</b></summary><div className="xm-square-body">{scan.review.map(r=><div className="xm-square-tier" key={r.id}><div><b>{r.label}</b><small>{r.sku} · {r.reason}</small></div></div>)}</div></details>}
   <div className="xmbar"><button className="plain" type="button" disabled={!count||selected.length>20} onClick={apply}>Apply Selected ({count})</button><button type="button" onClick={()=>{setScan(null);choose({})}}>Close</button></div>
  </section>}
 </div>
}
