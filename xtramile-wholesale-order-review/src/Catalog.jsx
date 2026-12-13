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
 const activeProducts=(list||[]).filter(p=>p.active)
 const deactivatedProducts=(list||[]).filter(p=>!p.active)
 const products=activeList?activeProducts:deactivatedProducts
 function switchList(active){
   setActiveList(active)
   select('')
   search('')
 }
 const visible=products.filter(p=>(!filter||p.brand===filter)&&[p.sku,p.brand,p.product_name,p.flavor].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 async function run(fn){
   if(busy)return
   lock(true);say('')
   try{await fn()}catch(e){say(e.message||'Request failed. Refresh before trying again.')}finally{lock(false)}
 }
 async function load(){
   const {data,error}=await supabase.from('products').select('id,sku,brand,product_name,flavor,description,units_per_case,image_url,active,square_product_id,square_variation_id,updated_at,pricing_tiers(id,tier_number,min_cases,max_cases,price_per_case)').order('brand').order('sku')
   if(error)throw error
   set(data);edit(null)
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
 async function check(p){
   const result=await square(p.id,base(p))
   say(p.sku+' · Square POS $'+(result.amount/100).toFixed(2)+(result.amount===base(p)?' · Matched':' · Differs from portal'))
 }
 const [pending,retry]=useState(null)
 async function sync(job){
   retry(job)
   try{
     await square(job.id,job.amount,'sync',job.version)
     retry(null)
     say(job.sku+' saved · Square POS verified at $'+(job.amount/100).toFixed(2))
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
   const note=before?'Square POS base price: $'+(before.amount/100).toFixed(2)+' → $'+(amount/100).toFixed(2)+' per case.':'Square prices will stay unchanged.'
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
 return <details open className="xmhistory" onToggle={e=>{if(e.currentTarget.open&&!list&&!busy)run(load)}}>
  <summary>Catalog &amp; Pricing</summary>
  <p>Linked products sync SKU changes and the 1–5 case price to Square POS on change. Volume and account pricing stay in the portal.</p>
  <fieldset disabled={busy} className="xmedit">
   <div className="xmbar"><button onClick={()=>run(load)}>Refresh catalog</button><button aria-pressed={deal===null} onClick={()=>showDeal(null)}>Products &amp; Tiers</button><button disabled={!list} aria-pressed={deal!==null} onClick={()=>showDeal('')}>Account Pricing</button>{deal===null&&<button onClick={()=>open(empty)}>Add product</button>}</div>
   {deal!==null&&list?<Deals accounts={accounts} products={list} initial={deal}/>:<>
   {form&&<div className="xmpanel">
    <h3>{form.id?'Edit Product':'New Deactivated Product'}</h3>
    <Photo key={form.id||"add"} {...{form,edit,lock}}/>
    <div className="xmfields">{Object.entries({sku:'SKU',brand:'Brand',product_name:'Product',flavor:'Flavor',units_per_case:'Units per case',description:'Description'}).map(([k,label])=><label key={k}>{label}<input readOnly={Boolean(form.id&&k==='sku')} value={form[k]??''} onChange={e=>edit({...form,[k]:e.target.value})}/></label>)}
    {tiers.map(([a,b],i)=><label key={a}>{a}–{b} cases · $ per case<input inputMode="decimal" value={prices[i]} onChange={e=>price(prices.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
    <div className="xmbar"><button onClick={()=>run(save)}>Save product &amp; prices</button><button onClick={()=>edit(null)}>Cancel</button></div>
   </div>}
   {pending&&<button onClick={()=>run(()=>sync(pending))}>Verify or retry {pending.sku} at ${(pending.amount/100).toFixed(2)}</button>}
   <p role="status">{busy?'Working…':message}</p>
   {list&&<>
    <div className="xmbar" role="group" aria-label="Product availability">
     <button aria-pressed={activeList} disabled={!!form} onClick={()=>switchList(true)}>Active ({activeProducts.length})</button>
     <button aria-pressed={!activeList} disabled={!!form} onClick={()=>switchList(false)}>Deactivated ({deactivatedProducts.length})</button>
    </div>
    <div className="xmbar">
     <input type="search" placeholder="Product, flavor or SKU" aria-label="Search catalog" value={q} onChange={e=>search(e.target.value)}/>
     <select aria-label="Catalog brand" value={filter} onChange={e=>select(e.target.value)}>
      <option value="">All brands</option>
      {[...new Set(products.map(p=>p.brand).concat(filter?[filter]:[]))].map(b=><option key={b}>{b}</option>)}
     </select>
     {filter&&!q&&visible.length>0&&<button disabled={!!form} onClick={()=>run(()=>availability(visible,!activeList))}>{activeList?'Deactivate':'Activate'} brand</button>}
     {(filter||q)&&<button onClick={()=>switchList(activeList)}>Clear filters</button>}
    </div>
    <p aria-live="polite">{visible.length?visible.length+' of '+products.length:'No'} {activeList?'active':'deactivated'} products{!visible.length&&(filter||q)?' match your filters':''}</p>
    {visible.length>0&&
    <div className="xmtable"><table><thead><tr>{['Product / SKU','Brand','Availability','Square','1–5','6–10','11–15','Actions'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
    {visible.map(p=>{return <tr key={p.id}><td>{p.image_url&&<img src={p.image_url} width="44" height="44" alt=""/>}{p.product_name} {p.flavor}<br/>{p.sku}</td><td>{p.brand}</td><td>{p.active?'Active':'Deactivated'}</td><td>{p.square_variation_id&&p.square_product_id?'Linked':'Unlinked'}</td>
    {tiers.map((_,i)=>{const t=p.pricing_tiers.find(t=>t.tier_number===i+1);return <td key={i}>{t?'$'+Number(t.price_per_case).toFixed(2):'Missing'}</td>})}
    <td><button onClick={()=>open(p)}>Edit</button> {p.square_product_id&&p.square_variation_id&&<button disabled={!!form||!!pending} onClick={()=>run(()=>changeSku(p))}>Change SKU</button>} {ready(p)&&<button onClick={()=>run(()=>check(p))}>Check POS</button>} {p.active&&<button onClick={()=>showDeal(p.id)}>Set pricing</button>} <button disabled={!!form||(!p.active&&!ready(p))} onClick={()=>run(()=>availability([p],!p.active))}>{p.active?'Deactivate':'Activate'}</button></td></tr>})}
    </tbody></table></div>}
   </>}
  </>}
  </fieldset>
 </details>
}
