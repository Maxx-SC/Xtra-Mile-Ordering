import {limitFor} from './catalog.js'
import React,{useState,useEffect} from 'react'
import {supabase} from './main.jsx'
import {terms,priceInCents,affectedPrices,sameScope} from './deals.js'
import {orderLabel} from './orderText.js'
const demo=false
const dollars=n=>n==null?'No tier':'$'+(n/100).toFixed(2)
const active=r=>r.active&&(!r.expires_at||Date.parse(r.expires_at)>Date.now())
export default function Deals({accounts,products,initial}){
 const approved=accounts.filter(c=>c.approval_status==='approved')
 const available=products.filter(p=>p.active)
 const [customer,pick]=useState(''),[sku,select]=useState(initial||available[0]?.id),[scope,apply]=useState('product')
 const [type,mode]=useState('percentage_discount'),[value,enter]=useState('10'),[min,lower]=useState(1),[max,upper]=useState(15)
 const [all,set]=useState([]),[loading,lock]=useState(!demo),[msg,say]=useState(''),[failed,fail]=useState(false)
 async function read(){
   const {data,error}=await supabase.from('customer_pricing').select('id,customer_id,product_id,brand,rule_name,pricing_type,price_per_case,discount_percent,min_cases,max_cases,active,starts_at,expires_at').eq('active',true).order('created_at',{ascending:false}).limit(1000)
   if(error||!data||data.length===1000)throw Error('Cannot verify all current rules. Refresh before making changes.')
   set(data);return data
 }
 useEffect(()=>{if(!demo)read().catch(e=>{say(e.message);fail(true)}).finally(()=>lock(false))},[])
 const account=approved.find(c=>c.id===customer)
 const product=available.find(p=>p.id===sku)
 useEffect(()=>{lower(1);upper(limitFor(product))},[sku,product?.units_per_case])
 const rules=all.filter(active).filter(r=>r.customer_id===customer)
 let rule,warning=''
 try{rule=terms({customer:account?.id,product,scope,type,value,min,max})}catch(e){warning=e.message}
 const prices=rule?affectedPrices(available,rule,rules):[]
 if(rule&&rules.some(r=>sameScope(rule,r)))warning='This case range overlaps another rule. Pause it or choose a different range.'
 if(prices.some(z=>z.values.some(v=>!v.base||!v.value)))warning='Every case price must be at least $0.01. Check the base tiers and discount.'
 const raises=prices.some(z=>z.values.some(v=>v.value>v.base&&!v.exception))
 async function commit(old){
   if(loading||failed||!account||(!old&&(!rule||warning)))return
   const text=(old?'Pause ':'Apply ')+(old||rule).rule_name+' for '+account.business_name+'?'
   if(!demo&&!window.confirm(text+' This affects future eligible orders.'+(raises&&!old?' Some prices will increase.':'')))return
   lock(true);say('')
   try{
     if(demo){set(old?all.filter(r=>r.id!==old.id):[{...rule,id:crypto.randomUUID()},...all]);say('Simulation only. Changes reset when you leave account pricing.');return}
     const latest=await read()
     if(!old&&latest.some(r=>active(r)&&sameScope(rule,r)))throw Error('A matching rule already exists. Review the updated list.')
     const q=supabase.from('customer_pricing')
     const result=old?await q.update({active:false,updated_at:new Date().toISOString()}).eq('id',old.id).eq('customer_id',customer).eq('active',true).select('id').single():await q.insert(rule).select('id').single()
     if(result.error)throw result.error
     await read();say(old?'Pricing rule paused.':'Account Pricing saved. Existing orders are unchanged.')
   }catch(e){say(e.message+' Verify the rule list before retrying.');fail(true)}finally{lock(false)}
 }
 return <section className="deal">
 <h3>Account Pricing</h3><p>12-packs require a quote at 31+ cases. Other packs at 16+. Quantities combine by brand within each pricing schedule.</p>
 <fieldset disabled={loading} className="xmedit"><div className="xmfields">
 <label>Retailer<select value={customer} onChange={e=>{pick(e.target.value);if(!failed)say('')}}><option value="">Select an account</option>{approved.map(c=><option key={c.id} value={c.id}>{c.business_name}</option>)}</select></label>
 <label>Apply to<select value={scope} onChange={e=>apply(e.target.value)}><option value="product">One product</option><option value="brand">Entire brand</option></select></label>
 {scope==='product'?<label>Product<select value={sku||''} onChange={e=>select(e.target.value)}>{available.map(p=><option value={p.id} key={p.id}>{orderLabel(p)} · {p.sku}</option>)}</select></label>:<label>Brand<select value={product?.brand||''} onChange={e=>select(available.find(p=>p.brand===e.target.value).id)}>{[...new Set(available.map(p=>p.brand))].map(b=><option key={b}>{b}</option>)}</select></label>}
 </div><div className="xmbar">{[['percentage_discount','Percent off'],['fixed_price','Fixed case price']].map(([k,l])=><button key={k} aria-pressed={type===k} onClick={()=>{mode(k);enter('')}}>{l}</button>)}
 {type==='percentage_discount'&&[5,10,15,20].map(n=><button key={n} aria-pressed={Number(value)===n} onClick={()=>enter(String(n))}>{n}%</button>)}</div>
 <div className="xmfields">{[[type==='fixed_price'?'Price per case ($)':'Discount (%)',value,enter],['Minimum cases',min,lower],['Maximum cases',max,upper]].map(([label,v,setter])=><label key={label}>{label}<input type="number" min={setter===enter?'0.01':'1'} step={setter===enter?'0.01':'1'} value={v} onChange={e=>setter(e.target.value)}/></label>)}</div>
 {rule&&<><h4>Price Preview · {account.business_name}</h4><div className="xmtable"><table><thead><tr>{['Product','Brand cases','Standard','Custom','Savings / case'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>
 {prices.flatMap(({p,values})=>values.map(v=><tr key={p.id+':'+v.start}><td>{orderLabel(p)} · {p.sku}</td><td>{v.start===v.end?v.start:v.start+'–'+v.end}</td><td>{dollars(v.base)}</td><td><b>{v.exception?'SKU rule wins':dollars(v.value)}</b></td><td>{v.exception||!v.base?'—':dollars(v.base-v.value)}</td></tr>))}</tbody></table></div></>}
 {raises&&<p role="alert">This price increases at least one tier.</p>}
 {warning&&<p role="status">{warning}</p>}
 <div className="xmbar"><button className="plain" disabled={!!warning||failed||!prices.length} onClick={()=>commit()}>{demo?'Simulate pricing':'Apply pricing'}</button><span>SKU rules take priority over brand discounts.</span></div>
 {msg&&<p role="status">{msg}</p>}
 {account&&<><h4>Active And Scheduled Rules · {rules.length}</h4>{rules.map(r=><div className="record" key={r.id}><b>{r.rule_name}</b><span>{r.expires_at?'Ends '+r.expires_at.slice(0,10):'Until paused'}</span><button disabled={failed} className="outline" onClick={()=>commit(r)}>Pause</button></div>)}</>}
 </fieldset></section>
}
