import Photo from './Photo.jsx'
import Deals from './Deals.jsx'
import React,{useState} from 'react'
import {supabase} from './main.jsx'
import {tiers,productFields,priceRows,ready} from './catalog.js'
const empty={sku:'',brand:'',product_name:'',flavor:'',description:'',units_per_case:24,active:false}
export default function Catalog({accounts}){
 const [deal,showDeal]=useState(null)
 const [list,set]=useState(null),[filter,select]=useState(''),[q,search]=useState(''),[form,edit]=useState(null),[prices,price]=useState([]),[message,say]=useState(''),[busy,lock]=useState(false)
 const visible=(list||[]).filter(p=>(!filter||p.brand===filter)&&[p.sku,p.brand,p.product_name,p.flavor].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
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
 async function save(){
   const fields={...productFields(form),image_url:form.image_url||null}
   const rows=priceRows(form.id,prices)
   if(!window.confirm('Save '+fields.sku+' in wholesale? '+(form.id?'Prices apply to future orders.':'New products start archived.')))return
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
   await load()
   if(result.error||result.data?.length!==3)throw Error('Product details saved, but prices were not verified. Reopen the SKU and check all tiers.')
   say(fields.sku+' saved. Square catalog unchanged.')
 }
 async function availability(items,active){
   const changed=items.filter(p=>p.active!==active)
   if(!changed.length)return
   if(active&&changed.some(p=>!ready(p)))throw Error('Activation requires Square product and variation links plus all three price tiers.')
   if(!window.confirm((active?'Activate ':'Archive ')+changed.length+' wholesale products?\n'+changed.map(p=>p.sku).join(', ')))return
   const r=await supabase.from('products').update({active,updated_at:new Date().toISOString()}).in('id',changed.map(p=>p.id)).eq('active',!active).select('id')
   if(r.error)throw r.error
   await load();say(r.data.length+' of '+changed.length+' products updated. Square catalog unchanged.')
 }
 return <details open className="xmhistory" onToggle={e=>{if(e.currentTarget.open&&!list&&!busy)run(load)}}>
  <summary>Catalog &amp; pricing</summary>
  <p>Preview only. Photos stay in this tab. Pricing simulations do not affect orders.</p>
  <fieldset disabled={busy} className="xmedit">
   <div className="xmbar"><button onClick={()=>run(load)}>Refresh catalog</button><button aria-pressed={deal===null} onClick={()=>showDeal(null)}>Products &amp; tiers</button><button disabled={!list} aria-pressed={deal!==null} onClick={()=>showDeal('')}>Account pricing</button>{deal===null&&<button onClick={()=>open(empty)}>Add product</button>}</div>
   {deal!==null&&list?<Deals accounts={accounts} products={list} initial={deal}/>:<>
   {form&&<div className="xmpanel">
    <h3>{form.id?'Edit product':'New archived product'}</h3>
    <Photo key={form.id||"add"} {...{form,edit,lock}}/>
    <div className="xmfields">{Object.entries({sku:'SKU',brand:'Brand',product_name:'Product',flavor:'Flavor',units_per_case:'Units per case',description:'Description'}).map(([k,label])=><label key={k}>{label}<input readOnly={Boolean(form.id&&k==='sku')} value={form[k]??''} onChange={e=>edit({...form,[k]:e.target.value})}/></label>)}
    {tiers.map(([a,b],i)=><label key={a}>{a}–{b} cases · $ per case<input inputMode="decimal" value={prices[i]} onChange={e=>price(prices.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
    <div className="xmbar"><button disabled>Save product &amp; prices</button><button onClick={()=>edit(null)}>Cancel</button></div>
   </div>}
   <p role="status">{busy?'Working…':message}</p>
   {list&&<>
    <div className="xmbar"><input type="search" placeholder="Product, flavor or SKU" aria-label="Search catalog" value={q} onChange={e=>search(e.target.value)}/><select aria-label="Catalog brand" value={filter} onChange={e=>select(e.target.value)}><option value="">All brands</option>{[...new Set(list.map(p=>p.brand))].map(b=><option key={b}>{b}</option>)}</select>
    {filter&&!q&&[false,true].map(a=><button key={String(a)} disabled={true||!!form} onClick={()=>run(()=>availability(visible,a))}>{a?'Activate':'Archive'} brand</button>)}</div>
    <p>{visible.length} products · {visible.filter(p=>p.active).length} active</p>
    <div className="xmtable"><table><thead><tr>{['Product / SKU','Brand','Availability','Square','1–5','6–10','11–15','Actions'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
    {visible.map(p=>{return <tr key={p.id}><td>{p.image_url&&<img src={p.image_url} width="44" height="44" alt=""/>}{p.product_name} {p.flavor}<br/>{p.sku}</td><td>{p.brand}</td><td>{p.active?'Active':'Archived'}</td><td>{p.square_variation_id&&p.square_product_id?'Linked':'Unlinked'}</td>
    {tiers.map((_,i)=>{const t=p.pricing_tiers.find(t=>t.tier_number===i+1);return <td key={i}>{t?'$'+Number(t.price_per_case).toFixed(2):'Missing'}</td>})}
    <td><button onClick={()=>open(p)}>Edit</button> {p.active&&<button onClick={()=>showDeal(p.id)}>Set pricing</button>} <button disabled={true||!!form||(!p.active&&!ready(p))} onClick={()=>run(()=>availability([p],!p.active))}>{p.active?'Archive':'Activate'}</button></td></tr>})}
    </tbody></table></div>
   </>}
  </>}
  </fieldset>
 </details>
}
