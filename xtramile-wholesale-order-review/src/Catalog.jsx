import {Stock,useStock} from './Stock.jsx'
import Photo from './Photo.jsx'
import Deals from './Deals.jsx'
import React,{useState} from 'react'
import {supabase} from './main.jsx'
import {tiers,productFields,priceRows,ready} from './catalog.js'
const empty={sku:'',brand:'',product_name:'',flavor:'',description:'',units_per_case:24,active:false}
export default function Catalog({accounts}){
 const [deal,showDeal]=useState(null)
 const [list,set]=useState(null),[filter,select]=useState(''),[q,search]=useState(''),[form,edit]=useState(null),[prices,price]=useState([]),[message,say]=useState(''),[busy,lock]=useState(false)
 const [activeList,setActiveList]=useState(true)
 const stock=useStock(list)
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
   const {data,error}=await supabase.from('products').select('id,sku,brand,product_name,flavor,description,units_per_case,image_url,active,square_product_id,square_variation_id,updated_at,pricing_tiers(id,tier_number,min_cases,max_cases,price_per_case)').order('brand').order('sku')
   if(error)throw error
   set(data);edit(null);report({});preview([])
 }
 function open(p){
   edit({...p});price(tiers.map((_,i)=>p.pricing_tiers?.find(t=>t.tier_number===i+1)?.price_per_case??''));say('')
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
     result={state:match?'Synced':'Mismatch',detail:(data.sku||'No SKU')+' Â· '+money(data.amount),data}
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
       step((mode==='apply'?'Syncing ':'Checking ')+(i+1)+' of '+items.length+' Â· '+p.sku)
       const r=await compare(p,mode==='apply'?entry.data:undefined)
       if(r.state==='Synced'){
         matched++
         if(pending?.id===p.id)retry(null)
       }
       else if(r.state==='Mismatch')changes.push({product:p,data:r.data})
       else issues++
     }
     if(mode==='preview')preview(changes)
     say(matched+' verified Â· '+changes.length+' mismatched Â· '+issues+' need review.'+(mode==='apply'?'':' No changes made.'))
   }finally{step('')}
 }
 function choose(p,action){
   if(action==='edit')open(p)
   if(action==='sku')run(()=>changeSku(p))
   if(action==='check')run(()=>reconcile([p],'check'))
   if(action==='sync')run(()=>reconcile([p],'preview'))
   if(action==='deal')showDeal(p.id)
   if(action==='toggle')run(()=>availability([p],!p.active))
 }
 const [pending,retry]=useState(null)
 async function sync(job){
   retry(job)
   try{
     await square(job.id,job.amount,'sync',job.version)
     retry(null)
     say(job.sku+' saved Â· Square POS verified at $'+(job.amount/100).toFixed(2))
   }catch(e){say(job.sku+' saved in portal. Square sync unconfirmed. '+e.message)}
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
 async function save(){
   const fields={...productFields(form),image_url:form.image_url||null}
   const rows=priceRows(form.id,prices)
   const amount=Math.round(rows[0].price_per_case*100)
   const linked=form.square_product_id&&form.square_variation_id
   const changed=form.id&&base(form)!==amount
   if(changed&&form.active&&!linked)throw Error('Link this active item to Square first.')
   if(changed&&linked&&(fields.sku!==form.sku||fields.units_per_case!==Number(form.units_per_case)))throw Error('Review SKU and pack changes separately before editing price.')
   const before=changed&&linked?await square(form.id,base(form)):null
   const note=before?'Square POS base price: $'+(before.amount/100).toFixed(2)+' â†’ $'+(amount/100).toFixed(2)+' per case.':'Square prices will stay unchanged.'
   if(!window.confirm('Save '+fields.sku+' in wholesale? '+note))return
   let id=form.id
   if(!id){
     const r=await supabase.from('products').insert({...fields,active:false}).select('id').single()
     if(r.error)throw r.error
     id=r.data.id
     edit(null)
   }else{
     let update=supabase.from('products').update({...fields,updated_at:new Date().toISOString()}).eq('id',id)
     update=form.updated_at?update.eq('updated_at',form.updated_at):update.is('updated_at',null)
     const r=await update.select('id').single()
     if(r.error)throw Error('Product update rejected or changed elsewhere. Refresh and review.')
   }
   const existing=form.pricing_tiers||[]
   const payload=rows.map(row=>{
     const match=existing.find(t=>t.tier_number===row.tier_number)
     return {...row,product_id:id,...(match?{id:match.id}:{id:crypto.randomUUID()})}
   })
   const result=await supabase.from('pricing_tiers').upsert(payload,{onConflict:'id'}).select('id')
   if(result.error||result.data?.length!==3)throw Error('Product details saved, but prices were not verified. Reopen the SKU and check all tiers.')
   if(before)await sync({id,amount,version:before.version,sku:fields.sku})
   else say(fields.sku+' saved. Square catalog unchanged.')
   if(!form.id)switchList(false)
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
  <p>Linked products sync SKU changes and the 1â€“5 case price to Square POS on change. Volume and account pricing stay in the portal.</p>
  <fieldset disabled={busy} className="xmedit">
   <div className="xmbar"><button onClick={()=>run(load)}>Refresh catalog</button><button aria-pressed={deal===null} onClick={()=>showDeal(null)}>Products &amp; Tiers</button><button disabled={!list} aria-pressed={deal!==null} onClick={()=>{preview([]);showDeal('')}}>Account Pricing</button>{deal===null&&<button onClick={()=>{preview([]);open(empty)}}>Add product</button>}</div>
   {deal!==null&&list?<Deals accounts={accounts} products={list} initial={deal}/>:<>
   {form&&<div className="xmpanel">
    <h3>{form.id?'Edit Product':'New Deactivated Product'}</h3>
    <Photo key={form.id||"add"} {...{form,edit,lock}}/>
    <div className="xmfields">{Object.entries({sku:'SKU',brand:'Brand',product_name:'Product',flavor:'Flavor',units_per_case:'Units per case',description:'Description'}).map(([k,label])=><label key={k}>{label}<input readOnly={Boolean(form.id&&k==='sku')} value={form[k]??''} onChange={e=>edit({...form,[k]:e.target.value})}/></label>)}
    {tiers.map(([a,b],i)=><label key={a}>{a}â€“{b} cases Â· $ per case<input inputMode="decimal" value={prices[i]} onChange={e=>price(prices.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
    <div className="xmbar"><button onClick={()=>run(save)}>Save product &amp; prices</button><button onClick={()=>edit(null)}>Cancel</button></div>
   </div>}
   {pending&&<button onClick={()=>run(()=>sync(pending))}>Verify or retry {pending.sku} at ${(pending.amount/100).toFixed(2)}</button>}
   <p role="status">{busy?(progress||'Workingâ€¦'):message}</p>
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
      <p>Only the listed Square variations will change. Check each SKU and 1â€“5 case price before applying.</p>
      <ul style={{maxHeight:260,overflow:'auto',paddingLeft:20,overflowWrap:'anywhere'}}>{review.map(({product:p,data:d})=>
       <li key={p.id}><strong>{labelFor(p)}</strong> Â· {d.sku||'No SKU'} Â· {money(d.amount)} â†’ <b>{p.sku} Â· {money(base(p))}</b></li>)}</ul>
      <div className="xmbar"><button className="plain" onClick={()=>run(()=>reconcile(review,'apply'))}>Apply {review.length} to Square</button>
      <button onClick={()=>{preview([]);say('Canceled. Square unchanged.')}}>Cancel sync</button></div>
    </section>}
    <div className="xm-stock-summary" aria-live="polite"><span>{visible.length} of {products.length} {activeList?'active':'deactivated'} products</span>
     {stock===false?<strong>Inventory unavailable Â· Retrying</strong>:counts.length>0&&<span><strong>{counts.reduce((n,p)=>n+Math.max(0,stock.get(p.id)),0)} cases available</strong> Â· {counts.length} tracked SKUs</span>}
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
       <div><strong>{p.product_name} {p.flavor}</strong><small>{p.brand} Â· {p.sku}</small></div>
      </div>
      <div><b className="xm-sku-state" data-state={r?.state}>{r?.state||(linked(p)?'Linked':'Unlinked')}</b>{r&&<small>{r.state==='Review'?'':'POS Â· '}{r.detail}</small>}</div>
      <Stock stock={stock} id={p.id}/>
      <div className="xm-sku-cost">{tiers.map(([lo,hi],i)=>{
        const t=p.pricing_tiers.find(t=>t.tier_number===i+1)
        return <div key={lo}><small>{lo}â€“{hi}</small>{t?money(Math.round(t.price_per_case*100)):'â€”'}</div>
      })}</div>
      <select aria-label={'Actions for '+labelFor(p)+' '+p.sku} value="" disabled={!!form||review.length>0} onChange={e=>choose(p,e.target.value)}>
       <option value="" disabled>Actions</option>
       <option value="edit">Edit</option>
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
