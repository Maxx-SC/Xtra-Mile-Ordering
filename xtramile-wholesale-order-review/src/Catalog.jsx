import './economics.css'
import {Stock,useStock,StockEditor} from './Stock.jsx'
import Photo from './Photo.jsx'
import Deals from './Deals.jsx'
import SquareImport from './SquareImport.jsx'
import SquareReconcile from './SquareReconcile.jsx'
import './squareCatalog.css'
import React,{useState} from 'react'
import {supabase} from './main.jsx'
import {tiers,tiersFor,productFields,priceRows,ready,duplicateDraft,duplicateSku,savedActivationReady} from './catalog.js'
const empty={sku:'',brand:'',product_name:'',flavor:'',description:'',units_per_case:24,active:false}
export default function Catalog({accounts}){
 const [econ,setEcon]=useState(false)
 const [focusIds,setFocusIds]=useState([])
 const [deal,showDeal]=useState(null)
 const [list,set]=useState(null),[filter,select]=useState(''),[q,search]=useState(''),[form,edit]=useState(null),[prices,price]=useState([]),[message,say]=useState(''),[busy,lock]=useState(false)
 const [activeList,setActiveList]=useState(true)
 const [adjustment,adjust]=useState(null)
 const [stock,refreshStock]=useStock(list)
 const activeProducts=(list||[]).filter(p=>p.active)
 const deactivatedProducts=(list||[]).filter(p=>!p.active)
 const products=activeList?activeProducts:deactivatedProducts
 function switchList(active){
   preview([]);setActiveList(active)
   select('')
   search('')
 }
 const visible=products.filter(p=>(!filter||p.brand===filter)&&[p.sku,p.brand,p.product_name,p.flavor].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const counts=stock?visible.filter(p=>stock.has(p.id)):[]
 async function run(fn){
   if(busy)return
   preview([])
   lock(true);say('')
   try{await fn()}catch(e){say(e.message||'Request failed. Refresh before trying again.')}finally{lock(false)}
 }
 async function load(){
   const {data,error}=await supabase.from('products').select('id,sku,brand,product_name,flavor,description,units_per_case,image_url,active,square_product_id,square_variation_id,square_product_sync_status,updated_at,pricing_tiers(id,tier_number,min_cases,max_cases,price_per_case)').order('brand').order('sku')
   if(error)throw error
   set(data);edit(null);report({});preview([])
 }
 function open(p){
   edit({...p});price(tiers.map((_,i)=>p.pricing_tiers?.find(t=>t.tier_number===i+1)?.price_per_case??''));say('')
 }
 function duplicate(p){
   const draft=duplicateDraft(p)
   preview([]);edit({...draft.form,duplicateFrom:p.sku});price(draft.prices);say('')
 }
 const base=p=>Math.round(100*Number(p.pricing_tiers?.find(t=>t.tier_number===1)?.price_per_case))
 async function square(id,amount,action='check',version){
   const {data,error}=await supabase.functions.invoke('xm-square-price',{body:{id,amount,action,version}})
   if(error||!Number.isSafeInteger(data?.amount)||(action==='sync'&&(!data.verified||data.amount!==amount)))
     throw Error(data?.error||'Could not verify Square. Refresh and check the POS price.')
   return data
 }
 const [results,report]=useState({})
 const [review,preview]=useState([])
 const [progress,step]=useState('')
 const money=c=>'$'+(c/100).toFixed(2)
 const labelFor=p=>[p.brand,p.product_name,p.flavor].filter(Boolean).join(' ')
 const linked=p=>!!(p.square_product_id&&p.square_variation_id)
 async function compare(p,expected){
   let result
   try{
     if(!linked(p)||!p.sku||!Number.isSafeInteger(base(p))||base(p)<=0)throw Error('Missing SKU, price or link.')
     if(list.some(x=>x.id!==p.id&&(x.square_variation_id===p.square_variation_id||x.sku?.trim().toLowerCase()===p.sku.trim().toLowerCase())))throw Error('Duplicate SKU or link.')
     const {data,error}=await supabase.functions.invoke('xm-catalog-sync',{body:{
       id:p.id,sku:p.sku,amount:base(p),variation:p.square_variation_id,parent:p.square_product_id,
       action:expected?'apply':'check',expected
     }})
     if(error||data?.error||typeof data?.sku!=='string'||!Number.isSafeInteger(data.amount)||!Number.isSafeInteger(data.version))
       throw Error(data?.error||'Check POS again. Could not verify Square.')
     const match=data.verified===true&&data.sku===p.sku&&data.amount===base(p)
     if(expected&&!match)throw Error('Update unconfirmed. Check POS again.')
     result={state:match?'Synced':'Mismatch',detail:(data.sku||'No SKU')+' · '+money(data.amount),data}
   }catch(e){result={state:'Review',detail:e.message}}
   report(old=>({...old,[p.id]:result}))
   return result
 }
 async function reconcile(items,mode){
   preview([])
   const changes=[]
   let issues=0,matched=0
   try{
     for(const [i,entry] of items.entries()){
       const p=mode==='apply'?entry.product:entry
       step((mode==='apply'?'Syncing ':'Checking ')+(i+1)+' of '+items.length+' · '+p.sku)
       const r=await compare(p,mode==='apply'?entry.data:undefined)
       if(r.state==='Synced'){
         matched++
         if(pending?.id===p.id)retry(null)
       }
       else if(r.state==='Mismatch')changes.push({product:p,data:r.data})
       else issues++
     }
     if(mode==='preview')preview(changes)
     say(matched+' verified · '+changes.length+' mismatched · '+issues+' need review.'+(mode==='apply'?'':' No changes made.'))
   }finally{step('')}
 }
 function choose(p,action){
   if(action==='stock')adjust({product:p,before:stock.get(p.id)??null})
   if(action==='edit')open(p)
   if(action==='duplicate')duplicate(p)
   if(action==='sku')run(()=>changeSku(p))
   if(action==='check')run(()=>reconcile([p],'check'))
   if(action==='sync')run(()=>reconcile([p],'preview'))
   if(action==='syncAll')run(async()=>{const result=await syncSavedProduct(p.id,false);await load();say(result?result.sku+' · Both catalogs verified.':'Canceled. Square unchanged.')})
   if(action==='deal')showDeal(p.id)
   if(action==='toggle')run(()=>availability([p],!p.active))
 }
 const [pending,retry]=useState(null)
 async function sync(job){
   retry(job)
   try{
     await square(job.id,job.amount,'sync',job.version)
     retry(null)
     say(job.sku+' saved · Square POS verified at $'+(job.amount/100).toFixed(2))
     return true
   }catch(e){say(job.sku+' saved in portal. Square sync unconfirmed. '+e.message);return false}
 }
 async function changeSku(p){
   const sku=window.prompt('Enter the SKU for '+p.brand+' '+p.product_name+' '+(p.flavor||'')+'. This updates the portal and linked Square variation.',p.sku)?.trim()
   if(!sku)return
   if(list.some(x=>x.id!==p.id&&x.sku.trim().toLowerCase()===sku.toLowerCase()))throw Error('That SKU is already in the catalog.')
   if(!window.confirm('Save SKU '+sku+' in the portal and Square POS? Current portal SKU: '+p.sku))return
   const {data,error}=await supabase.functions.invoke('xm-square-sku',{body:{id:p.id,previous:p.sku,sku,variation:p.square_variation_id,parent:p.square_product_id}})
   await load()
   if(error||!data?.verified||data.sku!==sku)throw Error(data?.error||'SKU sync unconfirmed. Check both catalogs before continuing.')
   search('');say(sku+' saved and verified in Square POS.')
 }
 async function syncSavedProduct(id,activate=false){
   const call=async body=>{
     const {data,error}=await supabase.functions.invoke('xm-square-product-save',{body})
     if(error||data?.error)throw Error(data?.error||'Square sync not verified. Reopen the saved product and choose Sync product & tiers.')
     return data
   }
   step('Checking Square catalog…')
   try{
     const {plan}=await call({action:'preview',id})
     if(!plan||plan.id!==id||!Array.isArray(plan.rows)||plan.rows.length!==3)throw Error('Square preview not verified.')
     const action=plan.mode==='create'?'Create new Square item (all locations)':plan.mode==='link'?'Link and update existing Square item':'Update existing Square item'
     const lines=plan.rows.map(r=>'  '+r.min+'–'+r.max+' cases: '+money(r.cents)+(r.id?'':' (new variation)')).join('\n')
     if(!window.confirm(action+'?\n'+(plan.old_name&&plan.old_name!==plan.name?plan.old_name+' → ':'')+plan.name+'\nSKU: '+plan.sku+' (all three tiers)\n'+lines+'\n'+(activate?'Activate dashboard product after verification.':'Dashboard activation status stays unchanged.')))return null
     step('Syncing product and all three tiers…')
     const result=await call({action:'apply',id,preview:plan})
     if(!result?.verified||result.id!==id||result.sku!==plan.sku||!result.parent||!result.base)throw Error('Square or dashboard link not verified. Reopen the saved product and retry.')
     if(pending?.id===id)retry(null)
     return result
   }finally{step('')}
 }
 async function save(activate=false,syncBoth=false){
   const fields={...productFields(form),image_url:form.image_url||null}
   if(!form.id&&duplicateSku(list||[],fields.sku))throw Error('That SKU is already in the catalog. Enter a unique SKU.')
   const rows=priceRows(form.id,prices,fields)
   if(activate&&!syncBoth&&(!form.id||form.active!==false||!ready({...form,...fields,pricing_tiers:rows})))
     throw Error('Activation requires Square product and variation links plus all three price tiers.')
   if(activate&&!syncBoth&&pending?.id===form.id)throw Error('Verify the pending Square price update before activating.')
   const amount=Math.round(rows[0].price_per_case*100)
   const linked=form.square_product_id&&form.square_variation_id
   const changed=form.id&&base(form)!==amount
   if(!syncBoth&&changed&&form.active&&!linked)throw Error('Link this active item to Square first.')
   if(changed&&linked&&(fields.sku!==form.sku||fields.units_per_case!==Number(form.units_per_case)))throw Error('Review SKU and pack changes separately before editing price.')
   const before=!syncBoth&&changed&&linked?await square(form.id,base(form)):null
   const note=before?'Square POS base price: $'+(before.amount/100).toFixed(2)+' → $'+(amount/100).toFixed(2)+' per case.':'Square prices will stay unchanged.'
   if(!syncBoth&&!window.confirm((activate?'Save changes and activate ':'Save ')+fields.sku+' in wholesale? '+note))return
   let id=form.id,savedVersion
   if(!id){
     const r=await supabase.from('products').insert({...fields,active:false}).select('id,updated_at').single()
     if(r.error)throw r.error
     id=r.data.id
     savedVersion=r.data.updated_at
     edit(null)
   }else{
     let update=supabase.from('products').update({...fields,updated_at:new Date().toISOString()}).eq('id',id)
     update=form.updated_at?update.eq('updated_at',form.updated_at):update.is('updated_at',null)
     const r=await update.select('id,updated_at').single()
     if(r.error)throw Error('Product update rejected or changed elsewhere. Refresh and review.')
     savedVersion=r.data?.updated_at
   }
   const existing=form.pricing_tiers||[]
   const payload=rows.map(row=>{
     const match=existing.find(t=>t.tier_number===row.tier_number)
     return {...row,product_id:id,...(match?{id:match.id}:{id:crypto.randomUUID()})}
   })
   const result=await supabase.from('pricing_tiers').upsert(payload,{onConflict:'id'}).select('id')
   if(result.error||result.data?.length!==3)throw Error('Product details saved, but prices were not verified. Reopen the SKU and check all tiers.')
   let synced=before?await sync({id,amount,version:before.version,sku:fields.sku}):true
   let verifiedProduct=null
   if(syncBoth){
     try{
       verifiedProduct=await syncSavedProduct(id,activate)
       synced=!!verifiedProduct
       if(!synced)say(fields.sku+' saved in dashboard. Square sync canceled.')
       else {savedVersion=verifiedProduct.updated_at||savedVersion;say(fields.sku+' · Both catalogs verified.')}
     }catch(e){
       if(!form.id)switchList(false)
       await load()
       throw Error(fields.sku+' saved in dashboard; Square sync not verified. '+e.message)
     }
   }
   if(activate&&synced){
     try{
       const current=await supabase.from('products').select('id,sku,active,brand,units_per_case,square_product_id,square_variation_id,updated_at,pricing_tiers(tier_number,min_cases,max_cases,price_per_case)').eq('id',id).single()
       if(current.error||!savedVersion||!savedActivationReady(current.data,savedVersion,rows)||(verifiedProduct&&(current.data.sku!==verifiedProduct.sku||current.data.square_product_id!==verifiedProduct.parent||current.data.square_variation_id!==verifiedProduct.base)))throw Error('Saved product or prices changed. Refresh and review before activating.')
       const activated=await supabase.from('products').update({active:true,updated_at:new Date().toISOString()}).eq('id',id).eq('active',false).eq('updated_at',savedVersion).select('id,active').single()
       if(activated.error||activated.data?.id!==id||activated.data?.active!==true)throw Error('Activation unconfirmed. Refresh and check product status.')
       switchList(true);say(fields.sku+' saved and activated.')
     }catch(e){
       await load()
       throw Error('Product details saved. '+e.message)
     }
   }else if(activate) say(fields.sku+' saved but not activated. Verify Square sync before activating.')
   else if(!before&&!syncBoth) say(fields.sku+' saved. Square catalog unchanged.')
   if(!form.id&&!(activate&&synced))switchList(false)
   await load()
 }
 async function availability(items,active){
   const changed=items.filter(p=>p.active!==active)
   if(!changed.length)return
   if(active&&changed.some(p=>!ready(p)))throw Error('Activation requires Square product and variation links plus all three price tiers.')
   if(!window.confirm((active?'Activate ':'Deactivate ')+changed.length+' wholesale products?\n'+changed.map(p=>p.sku).join(', ')))return
   const r=await supabase.from('products').update({active,updated_at:new Date().toISOString()}).in('id',changed.map(p=>p.id)).eq('active',!active).select('id')
   if(r.error)throw r.error
   await load();say(r.data.length+' of '+changed.length+' products updated. Square catalog unchanged.')
 }
 return <details open className="xmhistory xm-catalog" onToggle={e=>{if(e.currentTarget.open&&!list&&!busy)run(load)}}>
  <summary>Catalog &amp; Pricing</summary>

  {adjustment&&<StockEditor {...adjustment} close={()=>adjust(null)} refresh={refreshStock}/>}
  <fieldset disabled={busy} className="xmedit">
   <div className="xmbar"><button onClick={()=>run(load)}>Refresh catalog</button><button aria-pressed={!econ&&deal===null} onClick={()=>{setEcon(false);showDeal(null)}}>Products &amp; Tiers</button><button disabled={!list} aria-pressed={!econ&&deal!==null} onClick={()=>{setEcon(false);preview([]);showDeal('')}}>Account Pricing</button><button type="button" aria-pressed={econ} onClick={()=>setEcon(true)}>Unit Economics</button>{!econ&&deal===null&&<button onClick={()=>{preview([]);open(empty)}}>Add product</button>}</div>
   {econ?<UnitEconomics refresh={list}/>:deal!==null&&list?<Deals accounts={accounts} products={list} initial={deal}/>:<>
   {!form&&<><SquareImport disabled={busy} lock={lock} onImported={async()=>{switchList(false);await load()}} onReview={setFocusIds}/><SquareReconcile disabled={busy} lock={lock} focusIds={focusIds} onReconciled={load}/></>}
   {form&&<div className="xmpanel">
    <h3>{form.id?'Edit Product':form.duplicateFrom?'Duplicate Product':'New Deactivated Product'}</h3>
    <Photo key={form.id||form.duplicateFrom||"add"} {...{form,edit,lock}}/>
    <div className="xmfields">{Object.entries({sku:'SKU',brand:'Brand',product_name:'Product',flavor:'Flavor',units_per_case:'Units per case',description:'Description'}).map(([k,label])=><label key={k}>{label}<input readOnly={Boolean(form.id&&k==='sku')} value={form[k]??''} onChange={e=>edit({...form,[k]:e.target.value})}/></label>)}
    {tiersFor(form).map(([a,b],i)=><label key={a}>{a}–{b} cases · $ per case<input inputMode="decimal" value={prices[i]} onChange={e=>price(prices.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
    <div className="xmbar"><button className="plain" type="button" onClick={()=>run(()=>save(false,true))}>Save &amp; Sync to Square</button>{form.active===false&&<button type="button" onClick={()=>run(()=>save(true,true))}>Save, Sync &amp; Activate</button>}<button type="button" onClick={()=>run(()=>save(false))}>Save product &amp; prices</button><button onClick={()=>edit(null)}>Cancel</button></div>
   </div>}
   {pending&&<button onClick={()=>run(()=>sync(pending))}>Verify or retry {pending.sku} at ${(pending.amount/100).toFixed(2)}</button>}
   <p role="status">{busy?(progress||'Working…'):message}</p>
   {list&&<>
    <div className="xmbar xm-filters">
     <select aria-label="Product status" disabled={!!form} value={activeList?'active':'inactive'} onChange={e=>switchList(e.target.value==='active')}>
      <option value="active">Active ({activeProducts.length})</option>
      <option value="inactive">Deactivated ({deactivatedProducts.length})</option>
     </select>
     <input type="search" placeholder="Product, flavor or SKU" aria-label="Search catalog" value={q} onChange={e=>{preview([]);search(e.target.value)}}/>
     <select aria-label="Catalog brand" value={filter} onChange={e=>{preview([]);select(e.target.value)}}>
      <option value="">All brands</option>
      {[...new Set(products.map(p=>p.brand).concat(filter?[filter]:[]))].map(b=><option key={b}>{b}</option>)}
     </select>
     {filter&&!q&&visible.length>0&&<button disabled={!!form} onClick={()=>run(()=>availability(visible,!activeList))}>{activeList?'Deactivate':'Activate'} brand</button>}
     {(filter||q)&&<button onClick={()=>switchList(activeList)}>Clear filters</button>}
    </div>
    {activeList&&!form&&<div className="xmbar">
     <button disabled={!visible.length} onClick={()=>run(()=>reconcile(visible,'check'))}>Check {filter||q?'visible':'all'} POS ({visible.length})</button>
     <button className="plain" disabled={!visible.length} onClick={()=>run(()=>reconcile(visible,'preview'))}>{filter||q?'Sync visible to Square':'Sync All to Square'} ({visible.length})</button>
    </div>}
    {review.length>0&&!busy&&<section className="xmpanel" aria-label="Review Square changes">
      <strong>Review Square changes ({review.length})</strong>

      <ul style={{maxHeight:260,overflow:'auto',paddingLeft:20,overflowWrap:'anywhere'}}>{review.map(({product:p,data:d})=>
       <li key={p.id}><strong>{labelFor(p)}</strong> · {d.sku||'No SKU'} · {money(d.amount)} → <b>{p.sku} · {money(base(p))}</b></li>)}</ul>
      <div className="xmbar"><button className="plain" onClick={()=>run(()=>reconcile(review,'apply'))}>Apply {review.length} to Square</button>
      <button onClick={()=>{preview([]);say('Canceled. Square unchanged.')}}>Cancel sync</button></div>
    </section>}
    <div className="xm-stock-summary" aria-live="polite"><span>{visible.length} of {products.length} {activeList?'active':'deactivated'} products</span>
     {stock===false?<strong>Inventory unavailable · Retrying</strong>:counts.length>0&&<span><strong>{counts.reduce((n,p)=>n+Math.max(0,stock.get(p.id)),0)} cases available</strong> · {counts.length} tracked SKUs</span>}
    </div>
    <style>{`
      .xm-sku-list{container-type:inline-size;max-height:540px;overflow-y:auto;overflow-x:hidden}
      .xm-sku-line{display:grid;grid-template-columns:minmax(0,1fr) minmax(100px,.55fr) 108px 180px 112px;align-items:center;gap:12px;padding:12px 4px;border-bottom:1px solid #8899aa44;font-size:14px;overflow-wrap:anywhere}
      .xm-sku-line small{display:block;font-size:12px;margin-top:3px;line-height:1.35}
      .xm-sku-name{display:flex;align-items:center;gap:8px;min-width:0}
      .xm-sku-name img{object-fit:contain;flex:none}
      .xm-sku-cost{display:flex;justify-content:space-between;font-variant-numeric:tabular-nums;gap:5px}
      .xm-sku-line select{width:100%;min-width:0;padding:9px 6px;font-size:14px;border-radius:9px}
      .xm-sku-state{border-radius:6px;background:#e8edf2;color:#344156;padding:3px 7px;font-size:12px;display:inline-block}
      .xm-sku-state[data-state=Synced]{background:#dcfce7;color:#116237}
      .xm-sku-state[data-state=Mismatch]{background:#fee2e2;color:#991b1b}
      .xm-sku-state[data-state=Review]{background:#fff0cb;color:#774509}
      @container(max-width:850px){
        .xm-sku-line{grid-template-columns:minmax(0,1fr) 112px;gap:10px}
        .xm-sku-name{grid-column:1/-1}
        .xm-sku-cost{max-width:220px;flex-wrap:wrap}
        .xm-sku-line select{min-height:44px;font-size:16px}
      }
      @container(max-width:360px){
        .xm-sku-line{grid-template-columns:minmax(0,1fr)}
      }
    `}</style>
    <div className="xm-sku-list">{visible.map(p=>{
     const r=results[p.id]
     return <div className="xm-sku-line" key={p.id}>
      <div className="xm-sku-name">{p.image_url&&<img src={p.image_url} width="36" height="52" alt=""/>}
       <div><strong>{p.product_name} {p.flavor}</strong><small>{p.brand} · {p.sku}</small></div>
      </div>
      <div><b className="xm-sku-state" data-state={r?.state}>{r?.state||(linked(p)?'Linked':'Unlinked')}</b>{r&&<small>{r.state==='Review'?'':'POS · '}{r.detail}</small>}</div>
      <Stock stock={stock} id={p.id}/>
      <div className="xm-sku-cost">{tiersFor(p).map(([lo,hi],i)=>{
        const t=p.pricing_tiers.find(t=>t.tier_number===i+1)
        return <div key={lo}><small>{lo}–{hi}</small>{t?money(Math.round(t.price_per_case*100)):'—'}</div>
      })}</div>
      <select aria-label={'Actions for '+labelFor(p)+' '+p.sku} value="" disabled={!!form||review.length>0} onChange={e=>choose(p,e.target.value)}>
       <option value="" disabled>Actions</option>
       <option value="edit">Edit</option>
       <option value="duplicate">Duplicate Product</option>
       <option value="syncAll">Sync product &amp; tiers</option>
       {p.active&&<option value="stock" disabled={!stock}>Adjust inventory</option>}
       {linked(p)&&<option value="sku" disabled={!!pending}>Change SKU</option>}
       {p.active&&linked(p)&&<option value="check">Check POS</option>}
       {p.active&&linked(p)&&<option value="sync">Sync to Square</option>}
       {p.active&&<option value="deal">Set pricing</option>}
       <option value="toggle" disabled={!p.active&&!ready(p)}>{p.active?'Deactivate':'Activate'}</option>
      </select>
     </div>
    })}</div>
   </>}
  </>}
  </fieldset>
 </details>
}

const dollars=n=>n==null||!Number.isFinite(n)?'—':'$'+n.toFixed(2)
const margin=(revenue,cost)=>revenue>0&&cost!=null?((revenue-cost)*100/revenue).toFixed(1)+'%':'—'
const amount=v=>v==null||String(v).trim()===''?null:Number(v)
export function UnitEconomics({refresh,standalone=false}){
 const [revision,reload]=React.useReducer(n=>n+1,0)
 const [rows,setRows]=useState(null),[error,warn]=useState(''),[query,search]=useState(''),[active,status]=useState(true)
 React.useEffect(()=>{
  let stopped=false,running=false
  async function read(){
   if(running)return
   running=true
   try{
    const result=await supabase.from('products').select('id,sku,brand,product_name,flavor,active,units_per_case,pricing_tiers(tier_number,price_per_case),xm_unit_econ(*)').order('brand').order('sku')
    if(result.error)throw result.error
    if(!stopped){setRows(result.data);warn('')}
   }catch{if(!stopped)warn('Unable to refresh economics. Check your connection and refresh the data.')}
   finally{running=false}
  }
  read()
  const timer=setInterval(()=>{if(!document.hidden)read()},60000)
  window.addEventListener('focus',read)
  return ()=>{stopped=true;clearInterval(timer);window.removeEventListener('focus',read)}
 },[refresh,revision])
 const brands=new Map()
 for(const p of rows||[]){
  if(p.active!==active||![p.brand,p.product_name,p.flavor,p.sku].join(' ').toLowerCase().includes(query.trim().toLowerCase()))continue
  if(!brands.has(p.brand))brands.set(p.brand,[])
  brands.get(p.brand).push(p)
 }
 return <section className="ue">
  <style>{`
  .desk .ue{min-width:0;color:var(--ink2);line-height:1.45}
  .desk .ue .ue-toolbar{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap}
  .desk .ue .ue-help{flex:1 1 240px;border-radius:10px;background:var(--soft);margin:0;padding:0}
  .desk .ue .ue-help summary{cursor:pointer;font-weight:650;padding:12px 16px;color:var(--ink2)}
  .desk .ue .ue-help ol{max-width:76ch;margin:0;padding:0 22px 16px 38px;font-size:15px}
  .desk .ue .ue-help li+li{margin-top:7px}
  .desk .ue .ue-toolbar button.plain{padding:12px;min-height:44px}
  .desk .ue .ue-grid{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(155px,100%),1fr));margin:12px 0}
  .desk .ue :is(input,select){font-size:16px;width:100%;min-width:0;padding:10px;border:1px solid var(--edge);border-radius:8px;background:var(--paper);color:var(--ink2)}
  .desk .ue details.ue-brand{padding:0;margin:12px 0;border:1px solid var(--edge);border-radius:12px;min-width:0;background:var(--paper)}
  .desk .ue .ue-brand>summary{padding:14px;cursor:pointer;background:var(--soft);color:var(--ink2);border-radius:11px;font-weight:750}
  .desk .ue .ue-brand[open]>summary{background:var(--accent2);color:var(--paper);border-radius:11px 11px 0 0}
  .desk .ue .ue-item{padding:16px;overflow-wrap:anywhere;border-bottom:1px solid var(--edge)}
  .desk .ue .ue-item h4{font-size:17px;margin:0}
  .desk .ue .ue-save{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px}
  .desk .ue .ue-save button{background:var(--accent2);color:var(--paper);border-radius:9px;padding:10px 16px;font-weight:bold;min-height:44px}
  @media(max-width:700px){
   .desk .ue .ue-item{padding:10px}
   .desk .ue .ue-grid{grid-template-columns:1fr}
  }
  `}</style>
  {!standalone&&<h3>Unit Economics</h3>}
  <div className="ue-toolbar">
   <details className="ue-help">
    <summary>How to use Unit Econ</summary>
    <ol>
     <li>Open a product’s brand. Select a case range to see Xtra-Mile’s wholesale price and profit per case.</li>
     <li>Gross margin subtracts acquisition cost from sales. Contribution margin also subtracts variable costs such as delivery or processing fees. Both percentages use the selling price.</li>
     <li>Enter extra costs per case only once. They start at $0. Use a selling price override to model a different price for each volume.</li>
     <li>Save inputs keeps your planning figures separate from the live catalog, partner pricing and Square. Clear a price override to follow the catalog again.</li>
    </ol>
   </details>
   {standalone&&<button type="button" className="plain" onClick={reload}>Refresh data</button>}
  </div>
  <div className="ue-grid"><input type="search" aria-label="Search economics" placeholder="Search brand, flavor or SKU" value={query} onChange={e=>search(e.target.value)}/>
  <select aria-label="Product status" value={active?'active':'inactive'} onChange={e=>status(e.target.value==='active')}><option value="active">Active catalog</option><option value="inactive">Deactivated products</option></select></div>
  {error&&<p role="alert">{error}</p>}
  {!rows&&!error&&<p>Loading economics…</p>}
  {rows&&!brands.size&&<p>No matching products.</p>}
  {[...brands].map(([brand,items])=><details key={brand} className="ue-brand"><summary>{brand} · {items.length} {items.length===1?'product':'products'}</summary>
   {items.map(p=><EconomicsItem key={p.id+'-'+p.units_per_case} p={p}/>)}
  </details>)}
 </section>
}
function EconomicsItem({p}){
 const pack=Number(p.units_per_case)
 const remote=Array.isArray(p.xm_unit_econ)?p.xm_unit_econ[0]:p.xm_unit_econ
 const [draft,setDraft]=useState(null),[busy,lock]=useState(false),[msg,say]=useState('')
 const base=remote?.pack===pack?remote:{}
 const data=draft||base
 const [tier,selectTier]=useState(0)
 const ranges=tiersFor(p)
 const cost=amount(data.cost)
 const variable=amount(data.variable_cost??0)
 const preferred=amount(data.preferred)
 const catalog=ranges.map((_,i)=>amount(p.pricing_tiers?.find(t=>t.tier_number===i+1)?.price_per_case))
 const overrides=ranges.map((_,i)=>amount(data['volume_'+(i+1)]))
 const prices=catalog.map((price,i)=>overrides[i]??price)
 const price=prices[tier]
 const volume='Vol. '+(tier+1)
 const gross=price>0&&cost!=null&&cost>=0?price-cost:null
 const contribution=gross!=null&&variable!=null&&variable>=0?gross-variable:null
 const validMoney=n=>Number.isFinite(n)&&n>=0&&n<10000000&&Math.abs(n*100-Math.round(n*100))<1e-6
 const valid=pack>0&&validMoney(cost)&&validMoney(variable)&&
   [preferred,amount(data.shelf),...overrides].every(n=>n===null||(n>0&&validMoney(n)))
 async function save(){
  if(!valid||busy)return
  lock(true)
  try{
   const result=await supabase.from('xm_unit_econ').upsert({
    product_id:p.id,pack,cost,preferred,shelf:amount(data.shelf),normalized:!!data.normalized,
    variable_cost:variable,volume_1:overrides[0],volume_2:overrides[1],volume_3:overrides[2]
   }).select().single()
   if(result.error||!result.data)throw Error()
   setDraft(result.data);say('Saved')
  }catch{say('Save failed. Please retry.')}finally{lock(false)}
 }
 function input(key,label,placeholder='Optional'){
  const isCost=key==='cost'||key==='variable_cost'
  return <label key={key}>{label}<input type="number" inputMode="decimal" min={isCost?0:0.01} step="0.01" disabled={busy}
    placeholder={placeholder} value={data[key]??(key==='variable_cost'?0:'')}
    onChange={e=>{setDraft({...data,[key]:e.target.value,normalized:key==='preferred'?false:data.normalized});say('Unsaved changes')}}/></label>
 }
 const figures=[
  ['Selling Price ('+volume+')',dollars(price),overrides[tier]!=null?'Override / case':'Catalog / case'],
  ['Selling Price/Can',dollars(price>0&&pack>0?price/pack:null),pack+' per case'],
  ['Acquisition Costs',dollars(cost),cost!=null&&pack>0?dollars(cost/pack)+' / can':'Per case'],
  ['Gross Margin ('+volume+')',gross==null?'—':margin(price,cost),dollars(gross)+' / case',gross],
  ['Contribution Margin ('+volume+')',contribution==null?'—':margin(price,cost+variable),dollars(contribution)+' / case',contribution]
 ]
 const shelf=amount(data.shelf)
 return <article className="ue-item">
  <h4>{[p.product_name,p.flavor].filter(Boolean).join(' · ')}</h4>
  <small>{p.sku} · {pack} units per case</small>
  {remote&&remote.pack!==pack&&<p>Pack size changed. Review cost and pricing before saving.</p>}
  <div className="ue-tiers" role="group" aria-label={p.sku+' volume pricing'}>
   {ranges.map(([lo,hi],i)=><button type="button" key={lo} aria-pressed={tier===i} onClick={()=>selectTier(i)}>
    <span>{lo}–{hi} cases</span><strong>{dollars(prices[i])}</strong>
    {overrides[i]!=null&&<small>Override</small>}
   </button>)}
  </div>
  <dl className="ue-figures" aria-live="polite">
   {figures.map(([title,value,detail,profit])=><div key={title} data-loss={profit<0}>
    <dt>{title}</dt><dd>{value}<small>{detail}</small></dd>
   </div>)}
  </dl>
  <details className="ue-plan" open={base.cost==null}>
   <summary>Adjust inputs · {dollars(variable)} extra cost per case</summary>
   <div className="ue-grid">
    {input('cost','Acquisition / case ($)','Enter cost')}
    {input('variable_cost','Variable costs / case ($)')}
    {input('volume_'+(tier+1),volume+' price override ($)',dollars(catalog[tier]))}
   </div>
   <details>
    <summary>Preferred pricing &amp; retail comparison</summary>
    <div className="ue-grid">{input('preferred','Preferred / case ($)')}{input('shelf','Shelf price / can ($)')}</div>
    {data.normalized&&<small>Preferred estimate scaled from 12 to 24 units. Verify before quoting.</small>}
    {preferred>0&&cost!=null&&<p>Preferred gross margin {margin(preferred,cost)} · Contribution {variable!=null?margin(preferred,cost+variable):'—'}</p>}
    {shelf>0&&price>0&&<p>Retail margin {margin(shelf*pack,price)} · {dollars(shelf*pack-price)} profit per case</p>}
   </details>
  </details>
  {(draft||cost==null)&&<div className="ue-save">
   <button type="button" disabled={!valid||busy||!draft||msg==='Saved'} onClick={save}>{busy?'Saving…':'Save inputs'}</button>
   <span role="status">{cost==null?'Enter acquisition cost for Xtra-Mile margins.':!valid?'Check prices and use up to two decimal places.':msg}</span>
  </div>}
 </article>
}
