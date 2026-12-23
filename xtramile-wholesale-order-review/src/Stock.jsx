import React,{useEffect,useRef,useState} from 'react'
import {supabase} from './main.jsx'
import './stock.css'

export function useStock(list){
 const [revision,reload]=useState(0)
 const [stock,setStock]=useState(null)
 useEffect(()=>{
   if(!list)return
   let live=true,loading=false
   async function refresh(){
     if(loading||document.hidden)return
     loading=true
     try{
       const {data,error}=await supabase.rpc('xm_catalog_stock').abortSignal(AbortSignal.timeout(12000))
       if(error||!data?.length||data.some(r=>!Number.isSafeInteger(r.available_cases)))throw Error()
       if(live)setStock(new Map(data.map(r=>[r.product_id,r.available_cases])))
     }catch{
       if(live)setStock(false)
     }finally{loading=false}
   }
   refresh()
   const timer=setInterval(refresh,15000)
   window.addEventListener('focus',refresh)
   document.addEventListener('visibilitychange',refresh)
   return ()=>{
     live=false
     clearInterval(timer)
     window.removeEventListener('focus',refresh)
     document.removeEventListener('visibilitychange',refresh)
   }
 },[list,revision])
 return [stock,()=>reload(n=>n+1)]
}

export function Stock({stock,id}){
 const count=stock&&stock.get(id)
 if(count==null||stock===false)return <small>{stock===false?'Unavailable':stock===null?'Loading…':'Untracked'}</small>
 return <div className="xm-count" data-empty={count<=0}>
   <strong>{count<0?Math.abs(count)+' short':count===0?'Out of stock':count+' '+(count===1?'case':'cases')}</strong>
   <small>{count<=0?'0 available':'Available'}</small>
 </div>
}

const reasons={sample:'Sample cases',pilot:'Pilot cases',received:'Cases received',count:'Set available count'}

export function StockEditor({product,before,close,refresh}){
 const dialog=useRef(null)
 const [reason,choose]=useState(before===null?'count':'sample')
 const [amount,enter]=useState('')
 const [request]=useState(()=>crypto.randomUUID())
 const [status,setStatus]=useState('editing')
 const [history,showHistory]=useState([])
 const quantity=Number(amount)
 const after=reason==='count'?quantity:before+(reason==='received'?quantity:-quantity)
 const valid=/^\d+$/.test(amount)&&quantity<=2147483647&&after>=0&&after<=2147483647&&after!==before
 const saving=status==='saving'
 useEffect(()=>{
   const el=dialog.current
   el.showModal()
   let live=true
   supabase.from('xm_stock_adjustments').select('request_id,reason,adjusted_at,before_cases,after_cases')
     .eq('product_id',product.id).order('adjusted_at',{ascending:false}).limit(5)
     .then(({data})=>{if(live)showHistory(data)})
   return ()=>{live=false;el.close()}
 },[product.id])

 async function save(event){
   event.preventDefault()
   if(!valid||saving)return
   setStatus('saving')
   try{
     const {data,error}=await supabase.rpc('xm_adjust_stock',{
       p_request:request,p_product:product.id,p_expected:before,p_reason:reason,p_quantity:quantity
     }).abortSignal(AbortSignal.timeout(15000))
     if(error?.code==='P0002')setStatus('changed')
     else setStatus(!error&&Number(data)===after&&data!=null?'saved':'uncertain')
   }catch{setStatus('uncertain')}
   finally{refresh()}
 }

 return <dialog className="xm-stock-editor" ref={dialog} aria-labelledby="stock-title"
   onCancel={e=>{e.preventDefault();if(!saving)close()}}>
   <h3 id="stock-title">Adjust inventory</h3>
   <strong>{product.brand} · {product.product_name} {product.flavor}</strong>
   <small>{product.sku} · {product.units_per_case} units per case</small>
   <form onSubmit={save}>
     <fieldset disabled={status!=='editing'}>
       <label>Adjustment
         <select value={reason} onChange={e=>{choose(e.target.value);enter('')}}>
           {Object.entries(reasons).map(([key,label])=>
             <option key={key} disabled={before===null&&key!=='count'} value={key}>{label}</option>)}
         </select>
       </label>
       <label>{reason==='count'?'New available cases':reason==='received'?'Cases to add':'Cases distributed'}
         <input inputMode="numeric" pattern="[0-9]+" required value={amount} placeholder="Whole cases"
           onChange={e=>enter(e.target.value)}/>
       </label>
     </fieldset>
     <div className="xm-stock-preview" aria-live="polite">
       <span>Available cases</span><strong>{before??'Untracked'}{valid?' → '+after:''}</strong>
     </div>
     {amount&&!valid&&<small>{after<0?'This would leave a shortage.':after===before?'Enter a different count.':'Enter a valid whole case quantity.'}</small>}
     {status==='changed'&&<p role="alert">Stock changed. Close and reopen to review the latest count.</p>}
     {status==='uncertain'&&<p role="alert">Save unconfirmed. Check the latest count and history before making another adjustment.</p>}
     {status==='saved'&&<p role="status">Saved · {after} cases available</p>}
     <div className="xm-stock-buttons">
       <button type="button" className="plain" disabled={saving} onClick={close}>{status==='editing'?'Cancel':'Close'}</button>
       {['editing','saving','uncertain'].includes(status)&&<button className="primary" type="submit" disabled={!valid||saving}>
         {saving?'Saving…':status==='uncertain'?'Retry same save':reason==='count'?'Set count':reason==='received'?'Add cases':'Deduct cases'}
       </button>}
     </div>
   </form>
   {status!=='saved'&&<details>
     <summary>Recent adjustments</summary>
     {!history?<small>History unavailable</small>:history.length===0?<small>No adjustments yet</small>:history.map(row=>
       <small key={row.request_id}>{new Date(row.adjusted_at).toLocaleDateString()} · {reasons[row.reason]} · {row.before_cases??'Untracked'} → {row.after_cases}</small>)}
   </details>}
 </dialog>
}
