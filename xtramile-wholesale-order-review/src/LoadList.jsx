import MobileFold from './MobileFold.jsx'
import React from 'react'

const clean=v=>String(v??'').trim().replace(/\s+/g,' ')
const key=v=>clean(v).toLowerCase()
const count=n=>n+' '+(n===1?'case':'cases')
export function caseTotals(orders){
 const brands=new Map(),seen=new Set(),issues=[]
 let cases=0,units=0,known=true
 for(const o of orders){
  if(seen.has(o.id))continue
  seen.add(o.id)
  const lines=o.order_items||[]
  let subtotal=0,problem=!lines.length
  for(const l of lines){
   const n=Number(l.quantity_cases)
   if(!Number.isSafeInteger(n)||n<=0){problem=true;continue}
   subtotal+=n
   const p=l.products||{}
   const brand=clean(p.brand)||'Unknown brand'
   const flavor=clean(p.flavor)||clean(p.product_name)||clean(p.sku)||'Unidentified item'
   if(!clean(p.brand)||(!clean(p.flavor)&&!clean(p.product_name)))problem=true
   const pack=Number(p.units_per_case)
   const size=Number.isSafeInteger(pack)&&pack>0?pack:null
   if(!size)known=false
   if(!brands.has(key(brand)))brands.set(key(brand),{name:brand,cases:0,items:new Map()})
   const b=brands.get(key(brand))
   const id=JSON.stringify([key(flavor),size,clean(p.sku)||l.product_id])
   if(!b.items.has(id))b.items.set(id,{id,flavor,size,sku:clean(p.sku),cases:0,sources:[]})
   b.items.get(id).sources.push([o.id,n,o.day||o.confirmed_delivery_date||''])
   b.items.get(id).cases+=n
   b.cases+=n
   cases+=n
   if(size)units+=n*size
  }
  if(problem||o.cases!=null&&subtotal!==Number(o.cases))issues.push(o.id.slice(0,8))
 }
 return {cases,units:known?units:null,issues,orders:seen.size,brands:[...brands.values()].sort((a,b)=>a.name.localeCompare(b.name))}
}
const duplicateItem=(b,l)=>[...b.items.values()].filter(x=>key(x.flavor)===key(l.flavor)&&x.size===l.size).length>1
function Checklist({total,scope}){
 const storage='xm.load.v1.'+scope
 const [saved,save]=React.useState(true)
 const [marks,set]=React.useState(()=>{
  try{const data=JSON.parse(localStorage.getItem(storage)||'[]');return new Set(Array.isArray(data)?data:[])}catch{return new Set()}
 })
 const mark=(b,l)=>JSON.stringify([b.name,l.id,l.sources.slice().sort()])
 const loaded=total.brands.reduce((sum,b)=>sum+[...b.items.values()].reduce((n,l)=>n+(marks.has(mark(b,l))?l.cases:0),0),0)
 function toggle(id){
  const next=new Set(marks)
  if(next.has(id))next.delete(id);else next.add(id)
  set(next)
  try{localStorage.setItem(storage,JSON.stringify([...next].slice(-1500)));save(true)}catch{save(false)}
 }
 return <>
 <div role="status" style={{fontWeight:650,paddingBlock:8}}>{loaded} of {total.cases} cases loaded · {total.cases-loaded} remaining</div>
 <progress aria-label="Cases loaded" value={loaded} max={total.cases||1} style={{width:'100%',accentColor:'var(--accent2)'}}/>
 <small style={{display:'block',marginBottom:12}}>{saved?'Checklist saved on this device.':'Storage unavailable. Checkmarks last only until this view closes.'}</small>
   <div style={{maxHeight:'55dvh',overflowY:'auto',overscrollBehavior:'contain'}} tabIndex={0} role="region" aria-label="Cases by brand and flavor">
   {total.brands.map(b=><section key={b.name}>
    <div style={{display:'flex',justifyContent:'space-between',gap:12,padding:'10px 8px',background:'var(--paper)',position:'sticky',top:0,borderBlock:'1px solid var(--edge)'}}>
     <strong style={{overflowWrap:'anywhere'}}>{b.name}</strong><b style={{whiteSpace:'nowrap'}}>{count(b.cases)}</b>
    </div>
    {[...b.items.values()].sort((a,z)=>a.flavor.localeCompare(z.flavor)).map(l=><label key={l.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,padding:'9px 8px',minHeight:46,cursor:'pointer',background:marks.has(mark(b,l))?'rgba(21,149,110,.12)':'transparent'}}>
     <input type="checkbox" aria-label={'Loaded '+b.name+' '+l.flavor+' '+(duplicateItem(b,l)?l.sku||'':'')+' '+(l.size||'')+' '+count(l.cases)} checked={marks.has(mark(b,l))} onChange={()=>toggle(mark(b,l))} style={{width:22,height:22,flex:'0 0 22px',margin:0,accentColor:'var(--accent2)'}}/>
     <span style={{overflowWrap:'anywhere',flex:1}}>{l.flavor}<small style={{display:'block'}}>{[duplicateItem(b,l)&&l.sku,l.size&&l.size+' per case'].filter(Boolean).join(' · ')}</small></span>
     <strong style={{whiteSpace:'nowrap'}}>{count(l.cases)}</strong>
    </label>)}
   </section>)}
   </div>

 </>
}
export default function LoadList({orders,routeDate,userId,delivered=[],unchecked=[]}){
 const [date,setDate]=React.useState('')
 const dates=[...new Set([...orders,...delivered,...unchecked].map(o=>o.confirmed_delivery_date).filter(Boolean))].sort()
 const chosen=routeDate||date
 const rows=routeDate||!date?orders:orders.filter(o=>o.confirmed_delivery_date===date)
 const total=caseTotals(rows)
 const excluded=list=>new Set(list.filter(o=>routeDate||!date||o.confirmed_delivery_date===date).map(o=>o.id)).size
 const deliveredCount=excluded(delivered),uncheckedCount=excluded(unchecked)
 const title='Vehicle Loading List · '+(total.issues.length?'Check quantities':count(total.cases))
 const body=<>
  {!routeDate&&<div className="xmbar"><label>Confirmed delivery date <select value={date} onChange={e=>setDate(e.target.value)}>
    <option value="">All Dates in Current View</option>
    {date&&!dates.includes(date)&&<option value={date}>{date} (No Matches)</option>}
    {dates.map(d=><option key={d}>{d}</option>)}
  </select></label></div>}
  <p>{routeDate?'Selected stops for '+chosen:date?'Confirmed deliveries for '+date:'Confirmed deliveries in this view.'} · Verified Square drafts only</p>
  {!!deliveredCount&&<p>{deliveredCount} delivered {routeDate?(deliveredCount===1?'stop':'stops'):(deliveredCount===1?'order':'orders')} excluded · Square invoice published</p>}
  {!!uncheckedCount&&<p role="status">{uncheckedCount} {routeDate?(uncheckedCount===1?'stop needs':'stops need'):(uncheckedCount===1?'order needs':'orders need')} a Square status check before loading.</p>}
  {!!total.issues.length&&<p role="alert">Incomplete loading list. Check items or quantities on {total.issues.map(id=>'#'+id).join(', ')} before loading. Counts below are provisional.</p>}
  {!rows.length?<p>No matching orders to load.</p>:<>
   <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap',paddingBlock:10}}>
    <span>{total.orders} {total.orders===1?'order':'orders'} · {total.brands.length} {total.brands.length===1?'brand':'brands'}</span>
    <strong>{count(total.cases)}{total.units!==null&&total.cases>0?' · '+total.units.toLocaleString()+' units':''}</strong>
   </div>
   <Checklist key={chosen||'all'} total={total} scope={(userId||'admin')+'.'+(chosen||'all')}/>
  </>}
 </>
 if(routeDate)return <MobileFold title={title} heading="h4" className="loading-fold">{body}</MobileFold>
 return <details style={{margin:'16px 0',padding:'12px 14px',border:'1px solid var(--edge)',borderRadius:12}}>
  <summary style={{cursor:'pointer',padding:'5px 0',fontWeight:650}}>{title}</summary>{body}
 </details>
}
