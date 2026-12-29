import React,{useState} from 'react'
import {supabase} from './main.jsx'
import {tiersFor} from './catalog.js'
const validPrice=v=>v===''||(/^\d+(\.\d{1,2})?$/.test(String(v))&&Number(v)>0)
const valid=f=>f.brand.trim()&&Number.isSafeInteger(Number(f.units))&&Number(f.units)>0&&Number(f.units)<=10000&&f.confirm_case_price&&validPrice(f.tier2)&&validPrice(f.tier3)
const dollars=c=>'$'+(c/100).toFixed(2)
export default function SquareImport({disabled,lock,onImported,onReview}){
 const [scan,setScan]=useState(null),[draft,setDraft]=useState({}),[status,say]=useState(''),[working,setWorking]=useState(false),[reviewIds,setReviewIds]=useState([])
 const selected=(scan?.missing||[]).filter(p=>draft[p.id]?.selected)
 function change(id,patch){setDraft(old=>({...old,[id]:{...old[id],...patch}}))}
 async function call(body){
  const {data,error}=await supabase.functions.invoke('xm-square-catalog-import',{body})
  if(error||data?.error)throw Error(data?.error||'Square catalog request failed. Refresh before retrying.')
  return data
 }
 async function run(fn){
  if(working||disabled)return
  setWorking(true);lock(true);say('')
  try{await fn()}catch(e){say(e.message||'Catalog request failed. Rescan before trying again.')}finally{lock(false);setWorking(false)}
 }
 async function scanSquare(){
  setScan(null);setDraft({});setReviewIds([])
  const data=await call({action:'scan'})
  if(!Array.isArray(data?.missing)||!Array.isArray(data?.review))throw Error('Square scan was not verified.')
  setDraft(Object.fromEntries(data.missing.map(p=>[p.id,{selected:false,brand:p.brand||'',units:p.units??'',tier2:'',tier3:'',confirm_case_price:false}])))
  setScan(data)
 }
 async function importProducts(){
  if(!selected.length||selected.length>20||selected.some(p=>!valid(draft[p.id])))return
  if(!window.confirm('Import '+selected.length+' missing Square products as deactivated products? Existing products, inventory and Square will stay unchanged.'))return
  await run(async()=>{
   const items=selected.map(p=>({id:p.id,version:p.version,parent_version:p.parent_version,cents:p.cents,brand:draft[p.id].brand,units:Number(draft[p.id].units),tier2:draft[p.id].tier2,tier3:draft[p.id].tier3,confirm_case_price:true}))
   // Avoid retrying a write with an uncertain result; a fresh scan is required.
   setScan(null);setDraft({})
   const data=await call({action:'import',items})
   if(!Array.isArray(data?.results))throw Error('Import status unconfirmed. Rescan before retrying.')
   const good=data.results.filter(r=>r.status==='imported'),review=data.results.filter(r=>r.status!=='imported')
   await onImported()
   say(good.length+' imported as deactivated.'+(review.length?' Review '+review.map(r=>r.sku).join(', ')+'; import or prices unconfirmed.':'')+(data.not_attempted?' '+data.not_attempted+' not attempted. Rescan.':''))
  })
 }
 return <div className="xm-square-controls">
  <div className="xmbar"><button type="button" disabled={disabled||working} onClick={()=>run(scanSquare)}>{working?'Working…':'Sync from Square'}</button></div>
  {status&&<p role="status">{status}</p>}
  {scan&&<section className="xm-square-panel" aria-label="Missing Square products">
   <h3>Missing Square Products ({scan.missing.length})</h3>
   <small>{scan.existing} already linked · {scan.review.length} need review · {scan.ignored} skipped</small>
   {scan.missing.map(p=>{
    const f=draft[p.id]
    if(!f)return null
    const ranges=tiersFor({brand:f.brand,units_per_case:f.units})
    return <div key={p.id} className="xm-square-panel" style={{marginTop:8}}>
     <label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" checked={f.selected} onChange={e=>change(p.id,{selected:e.target.checked})}/><span><strong>{p.name}{p.flavor?' · '+p.flavor:''}</strong><br/><small>{p.sku} · Square {dollars(p.cents)}</small></span></label>
     {f.selected&&<><div className="xmfields">
      <label>Brand<input value={f.brand} onChange={e=>change(p.id,{brand:e.target.value})}/></label>
      <label>Units per case<input type="number" min="1" step="1" inputMode="numeric" value={f.units} onChange={e=>change(p.id,{units:e.target.value})}/></label>
      <label>{ranges[0].join('–')} cases · Square price<input readOnly value={dollars(p.cents)}/></label>
      <label>{ranges[1].join('–')} cases · Tier 2<input inputMode="decimal" placeholder="Optional" value={f.tier2} onChange={e=>change(p.id,{tier2:e.target.value})}/></label>
      <label>{ranges[2].join('–')} cases · Tier 3<input inputMode="decimal" placeholder="Optional" value={f.tier3} onChange={e=>change(p.id,{tier3:e.target.value})}/></label>
     </div><label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" checked={f.confirm_case_price} onChange={e=>change(p.id,{confirm_case_price:e.target.checked})}/>Confirm Square price is per case</label></>}
    </div>
   })}
   {!!scan.review.length&&<details className="xm-square-row"><summary><b>Needs review ({scan.review.length})</b><span>{reviewIds.length} selected</span></summary><div className="xm-square-body">{scan.review.map((r,i)=><div key={r.id||i} className="xm-square-tier"><div><b>{r.label}</b><small>{r.sku?r.sku+' · ':''}{r.reason}</small></div>{r.id&&<select aria-label={'Review '+r.label} value={reviewIds.includes(r.id)?'review':'skip'} onChange={e=>setReviewIds(old=>e.target.value==='review'?[...new Set([...old,r.id])]:old.filter(id=>id!==r.id))}><option value="skip">Skip</option><option value="review">Reconcile</option></select>}</div>)}</div><div className="xmbar"><button className="plain" type="button" disabled={!reviewIds.length} onClick={()=>{onReview(reviewIds);setScan(null);setReviewIds([])}}>Select for Reconciliation ({reviewIds.length})</button></div></details>}
   <div className="xmbar"><button className="plain" type="button" disabled={!selected.length||selected.length>20||selected.some(p=>!valid(draft[p.id]))} onClick={importProducts}>Import Selected ({selected.length})</button><button type="button" onClick={()=>{setScan(null);setDraft({})}}>Close</button></div>
  </section>}
 </div>
}
