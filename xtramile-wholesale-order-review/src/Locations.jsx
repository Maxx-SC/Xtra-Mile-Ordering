import React,{useState,useEffect,useRef} from 'react'
import {supabase} from './main.jsx'
import {orderLabel,countLabel} from './orderText.js'
import {isLocal} from './partnerFlow.js'
import './locations.css'

const line=s=>[s.address,s.city,s.state,s.zip].filter(Boolean).join(', ')
const key=s=>[s.address,s.city,s.state].map(x=>x?.trim().toLowerCase()).join('|')
const labels={name:'Location name',address:'Street address',city:'City',state:'State',zip:'ZIP code'}
const total=s=>Object.values(s.qty).reduce((a,b)=>a+b,0)
export function useLocations(profile,demo,items){
 const [list,set]=useState([]),[ids,pick]=useState(['primary']),[qty,assign]=useState({}),[error,say]=useState(''),[busy,lock]=useState(false)
 const account=profile?.id
 const [owner,ready]=useState(null)
 const current=useRef(account);current.current=account
 function reset(){pick(['primary']);assign({})}
 useEffect(()=>{
  let live=true
  set([]);reset();say('');ready(null);lock(false)
  if(!account||demo||profile.approval_status!=='approved')return
  supabase.from('xm_ship_locations').select('id,name,address,city,state,zip').eq('customer_id',account).order('name').then(({data,error})=>{
   if(!live)return
   if(error)say('Could not load delivery locations. Refresh to retry.')
   else {set(data);ready(account)}
  })
  return ()=>{live=false}
 },[account,demo,profile?.approval_status])
 const primary={id:'primary',name:profile?.business_name,address:profile?.delivery_address,city:profile?.city,state:profile?.state,zip:profile?.zip_code}
 const all=[primary,...list],chosen=all.filter(s=>ids.includes(s.id))
 const stops=chosen.map(s=>({...s,qty:Object.fromEntries(items.map(p=>[p.id,chosen.length===1?p.quantity:Number(qty[s.id]?.[p.id]||0)]).filter(([,n])=>n!==0))}))
 const left=p=>p.quantity-stops.reduce((a,s)=>a+(s.qty[p.id]||0),0)
 const active=ids.length!==1||ids[0]!=='primary'
 const invalid=!chosen.length?'Select a delivery location.':chosen.length!==ids.length?'Select your locations again.':(active||all.length>1)&&chosen.some(s=>!s.address?.trim()||!s.city?.trim()||!s.state?.trim()||!s.zip?.trim())?'Complete each selected address in Account Settings.':new Set(chosen.map(key)).size!==chosen.length?'Choose different addresses.':items.some(p=>left(p)!==0)?'Match the case counts for each product.':stops.some(s=>!total(s))?'Assign at least one case to each stop or deselect it.':''
 function toggle(id){
  pick(ids.includes(id)?ids.filter(i=>i!==id):[...ids,id])
  assign({...qty,[id]:{}})
 }
 function divide(){
  const split=Object.fromEntries(chosen.map(s=>[s.id,{}]))
  let i=0
  for(const p of items)for(let n=0;n<p.quantity;n++){
   const row=split[chosen[i++%chosen.length].id];row[p.id]=(row[p.id]||0)+1
  }
  assign(split)
 }
 async function save(id,values){
  if(busy)return false
  if(values&&all.some(s=>s.id!==id&&key(values)===key(s))){say('This address is already saved.');return false}
  lock(true);say('')
  try{
   let row={...values,id:id||crypto.randomUUID()}
   if(!demo){
    const table=supabase.from('xm_ship_locations')
    const query=!values?table.delete().eq('id',id):id?table.update(values).eq('id',id):table.insert({...row,customer_id:account})
    const {error,data}=await query.select('id,name,address,city,state,zip').single()
    if(error||!data)throw Error()
    row=data
   }
   if(current.current!==account)return false
   set(values?id?list.map(s=>s.id===id?row:s):[...list,row]:list.filter(s=>s.id!==id))
   if(!values&&ids.includes(id))toggle(id)
   return true
  }catch{say('Unable to save. Check the address and try again.');return false}
  finally{lock(false)}
 }
 function restore(saved,flags){
  if(!saved?.length){reset();return}
  if(saved.some(s=>!all.some(a=>a.id===s.id&&line(a)===line(s)&&a.name===s.name))){
   flags.push('A previous delivery location changed. Choose your destinations again.');pick([]);assign({});return
  }
  pick(saved.map(s=>s.id));assign(Object.fromEntries(saved.map(s=>[s.id,s.qty])))
 }
 return {restore,all,stops,ids,toggle,assign,qty,divide,left,invalid,save,error,busy,reset,active,loaded:demo||owner===account,local:chosen.some(isLocal),demo}
}
export function AddressBook({plan}){
 const [edit,open]=useState(null),[msg,say]=useState('')
 async function submit(e){
  e.preventDefault()
  const values=Object.fromEntries([...new FormData(e.currentTarget)].map(([k,v])=>[k,v.trim()]))
  values.state=values.state.toUpperCase()
  if(Object.values(values).some(v=>!v))return say('Fill out all address fields.')
  if(await plan.save(edit.id,values)){open(null);say(plan.demo?'Saved in this preview.':'Delivery location saved.')}
 }
 return <article className="pc xm-book"><div className="pr"><h2>Delivery Locations</h2>
 {!edit&&<button className="action" disabled={!plan.loaded} onClick={()=>{open({});say('')}}>+ Add Location</button>}</div>
 <p>Location changes apply to future orders.</p>
 {plan.all.map(s=><div key={s.id} className="xm-address"><div><b>{s.name}</b><br/>{line(s)}</div>
 {s.id==='primary'?<small>Primary</small>:<div><button disabled={plan.busy} onClick={()=>{open(s);say('')}}>Edit</button>
 <button disabled={plan.busy} onClick={async()=>{if(window.confirm('Remove '+s.name+' from saved locations?')&&await plan.save(s.id,null)){open(null);say('Location removed.')}}}>Remove</button></div>}</div>)}
 {edit&&<form key={edit.id||'new'} onSubmit={submit}><h3>{edit.id?'Edit Location':'Add Location'}</h3>
 <div className="xm-fields">{Object.entries(labels).map(([k,title])=><label key={k}>{title}<input name={k} required defaultValue={edit[k]|| (k==='state'?'SC':'')} pattern={k==='state'?'[A-Za-z]{2}':k==='zip'?'[0-9]{5}(-[0-9]{4})?':undefined} maxLength={{name:100,address:250,city:120,state:2,zip:10}[k]}/></label>)}</div>
 <div className="pr"><button disabled={plan.busy} type="submit" className="action">Save Location</button><button type="button" disabled={plan.busy} onClick={()=>open(null)}>Cancel</button></div></form>}
 <p role="status">{plan.error||msg}</p></article>
}
export function Destinations({plan,settings}){
 return <section className="xm-dest" id="partner-delivery-addresses"><div className="xm-address"><b>Ship to</b><button onClick={settings}>{plan.all.length>1?'Manage Locations':'+ Add Location'}</button></div>
 {plan.all.map(s=><label key={s.id}><input type="checkbox" checked={plan.ids.includes(s.id)} onChange={()=>plan.toggle(s.id)}/><span><strong>{s.name}</strong> · {line(s)}</span></label>)}
 {plan.error||(!plan.ids.length?'Select a location.':plan.ids.length>1?'Split cases by product in the cart.':'')}</section>
}
export function Split({plan,items,busy}){
 const {stops,left,assign,qty}=plan
 return <section className="xm-split">
 {stops.length>1&&<><div className="xm-address"><h3>Split Your Order</h3><button disabled={busy} onClick={plan.divide}>Split Evenly</button></div>
 <p>One invoice · One delivery date · Whole cases</p>
 {items.map(p=><div key={p.id} className="xm-product"><strong>{orderLabel(p)} · {countLabel(p.quantity,'case')}</strong>
 {stops.map(s=><label key={s.id}><span>{s.name}<small>{s.address}</small></span><input aria-label={orderLabel(p)+' cases for '+s.name} disabled={busy} type="number" inputMode="numeric" min="0" max={p.quantity} step="1" placeholder="0" value={qty[s.id]?.[p.id]??''} onChange={e=>{
 const v=e.target.value
 if(/^[0-9]{0,3}$/.test(v))assign({...qty,[s.id]:{...qty[s.id],[p.id]:v}})
 }}/></label>)}
 <b>{left(p)>0?left(p)+' left to assign':left(p)<0?-left(p)+' over the limit':'✓ All assigned'}</b></div>)}</>}
 {plan.invalid&&<p role="alert">{plan.invalid}</p>}</section>
}
export function Manifest({stops,items}){
 if(!stops?.length)return null
 return <div className="xm-manifest">{stops.map(s=><div key={s.id}><strong>{s.name} · {countLabel(total(s),'case')}</strong><br/>{line(s)}
 {Object.entries(s.qty).map(([id,n])=>{
 const l=items?.find(p=>(p.product_id||p.id)===id),p=l?.products||l
 return <div key={id}>{n} × {p?.product_name?orderLabel(p):l?.product_name_snapshot||l?.sku_snapshot||id}</div>
 })}</div>)}</div>
}
