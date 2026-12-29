import {limitFor,tiersFor} from './catalog.js'
import React,{useState,useEffect,useRef} from 'react'
import {supabase} from './main.jsx'
import {terms,affectedPrices,planTierChange,fixedTierRules,tierConflict} from './deals.js'
import {productDisplay} from './orderText.js'
import AccountPicker from './AccountPicker.jsx'
const demo=false
const dollars=n=>n==null?'No tier':'$'+(n/100).toFixed(2)
const active=r=>r.active&&(!r.expires_at||Date.parse(r.expires_at)>Date.now())
export default function Deals({accounts,products,initial}){
 const approved=accounts.filter(c=>c.approval_status==='approved')
 const available=products.filter(p=>p.active)
 const [customer,pick]=useState(''),[sku,select]=useState(initial||available[0]?.id),[scope,apply]=useState('product')
 const [type,mode]=useState('percentage_discount'),[value,enter]=useState('10'),[min,lower]=useState(1),[max,upper]=useState(15)
 const [allTiers,cover]=useState(false)
 const byTier=type==='fixed_tiers'
 const [tierValues,setTierValues]=useState(['','',''])
 const editor=useRef(null)
 const [all,set]=useState([]),[loading,lock]=useState(!demo),[msg,say]=useState(''),[failed,fail]=useState(false)
 async function read(){
   const {data,error}=await supabase.from('customer_pricing').select('id,customer_id,product_id,brand,rule_name,pricing_type,price_per_case,discount_percent,min_cases,max_cases,active,starts_at,expires_at,updated_at').eq('active',true).order('created_at',{ascending:false}).limit(1000)
   if(error||!data||data.length===1000)throw Error('Cannot verify all current rules. Refresh before making changes.')
   set(data);return data
 }
 useEffect(()=>{if(!demo)read().catch(e=>{say(e.message);fail(true)}).finally(()=>lock(false))},[])
 const account=approved.find(c=>c.id===customer)
 const product=available.find(p=>p.id===sku)
 useEffect(()=>{lower(1);upper(limitFor(product))},[sku,product?.units_per_case])
 const rules=all.filter(active).filter(r=>r.customer_id===customer)
 useEffect(()=>{setTierValues(['','',''])},[customer,sku,scope,product?.units_per_case,type])
 let proposals=[],warning=''
 try{
   const target={customer:account?.id,product,scope}
   proposals=byTier?fixedTierRules({...target,values:tierValues,products:available})
     :[terms({...target,type,value,min,max,allTiers})]
 }catch(e){warning=e.message}
 const rule=proposals[0]
 const prices=proposals.flatMap(r=>affectedPrices(available,r,rules))
 const {extend,conflict}=rule&&!byTier?planTierChange(rule,rules):{}
 const blocked=byTier&&tierConflict(proposals,rules)
 if(blocked)warning='An existing rule covers part or all of '+blocked.min_cases+'–'+blocked.max_cases+' cases. Leave this tier blank or pause the overlapping rule.'
 if(conflict)warning='This case range overlaps another rule. Pause it or choose a different range.'
 if(prices.some(z=>z.values.some(v=>!v.base||!v.value)))warning='Every case price must be at least $0.01. Check the base tiers and discount.'
 const raises=prices.some(z=>z.values.some(v=>v.value>v.base&&!v.exception))
 function previewAll(r,p){
   select(p.id);apply(r.product_id?'product':'brand');mode(r.pricing_type)
   enter(String(Number(r.discount_percent??r.price_per_case)));cover(true);say('')
   editor.current?.scrollIntoView({block:'start'})
 }
 async function commit(old){
   if(loading||failed||!account||(!old&&(!rule||warning)))return
   const text=byTier&&!old
     ?'Set fixed case prices for '+account.business_name+'?\n'+proposals.map(r=>r.rule_name).join('\n')+'\n'
     :(old?'Pause ':extend?'Extend '+extend.rule_name+' to all tiers using ':'Apply ')+(old||rule).rule_name+' for '+account.business_name+'?'
   if(!demo&&!window.confirm(text+' This affects future eligible orders.'+(raises&&!old?' Some prices will increase.':'')))return
   lock(true);say('')
   try{
     if(demo){set(old?all.filter(r=>r.id!==old.id):[{...rule,id:crypto.randomUUID()},...all]);say('Simulation only. Changes reset when you leave account pricing.');return}
     const latest=await read()
     if(!old&&byTier){
       if(tierConflict(proposals,latest.filter(active)))throw Error('A pricing rule now overlaps these tiers.')
     }else if(!old){
       const fresh=planTierChange(rule,latest.filter(active))
       if(fresh.conflict||fresh.extend?.id!==extend?.id||fresh.extend?.updated_at!==extend?.updated_at)
         throw Error('Pricing changed. Review the updated rules.')
     }
     const q=supabase.from('customer_pricing')
     // Insert every entered tier in one transaction, without replacing skipped ranges.
     const result=!old&&byTier?await q.insert(proposals).select('id')
       :!old&&extend
       ?await q.update({min_cases:1,max_cases:null,rule_name:rule.rule_name,updated_at:new Date().toISOString()})
         .eq('id',extend.id).eq('customer_id',customer).eq('active',true).eq('updated_at',extend.updated_at).select('id').single()
       :old?await q.update({active:false,updated_at:new Date().toISOString()}).eq('id',old.id).eq('customer_id',customer).eq('active',true).select('id').single():await q.insert(rule).select('id').single()
     if(result.error)throw result.error
     if(!old&&byTier){
       if(result.data?.length!==proposals.length)throw Error('Could not confirm all tier prices.')
       setTierValues(['','',''])
     }
     await read();say(old?'Pricing rule paused.':'Account Pricing saved. Existing orders are unchanged.')
   }catch(e){say(e.message+' Verify the rule list before retrying.');fail(true)}finally{lock(false)}
 }
 return <section className="deal">
 <h3>Account Pricing</h3><p>12-packs require a quote at 31+ cases. Other packs at 16+. Quantities combine by brand within each pricing schedule.</p>
 <fieldset ref={editor} disabled={loading} className="xmedit"><div className="xmfields">
 <AccountPicker accounts={approved} value={customer} placeholder="Select an account" empty="No approved accounts" disabled={loading} onChange={id=>{pick(id);cover(false);if(!failed)say('')}}/>
 <label>Apply to<select value={scope} onChange={e=>apply(e.target.value)}><option value="product">One product</option><option value="brand">Entire brand</option></select></label>
 {scope==='product'?<label>Product<select value={sku||''} onChange={e=>select(e.target.value)}>{available.map(p=><option value={p.id} key={p.id}>{productDisplay(p,available)}</option>)}</select></label>:<label>Brand<select value={product?.brand||''} onChange={e=>select(available.find(p=>p.brand===e.target.value).id)}>{[...new Set(available.map(p=>p.brand))].map(b=><option key={b}>{b}</option>)}</select></label>}
 </div><div className="xmbar">{[['percentage_discount','Percent off'],['fixed_price','Fixed case price'],['fixed_tiers','Fixed Price by Tier']].map(([k,l])=><button key={k} aria-pressed={type===k} onClick={()=>{mode(k);enter('')}}>{l}</button>)}
 {type==='percentage_discount'&&[5,10,15,20].map(n=><button key={n} aria-pressed={Number(value)===n} onClick={()=>enter(String(n))}>{n}%</button>)}</div>
 {byTier?<div className="fixed-tiers">
 <p>Enter a dollar amount per case. Leave any tier blank to keep its current pricing.</p>
 <div className="xmfields">{tiersFor(product).map(([lo,hi],i)=>{
   const targets=scope==='brand'?available.filter(p=>p.brand===product?.brand):product?[product]:[]
   const standard=[...new Set(targets.map(p=>p.pricing_tiers.find(t=>t.min_cases===lo&&t.max_cases===hi)?.price_per_case).filter(v=>v!=null).map(Number))]
   return <label key={lo}>Tier {i+1} · {lo}–{hi} cases
   <input type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="Price per case ($)" value={tierValues[i]}
    onChange={e=>{const amount=e.target.value;setTierValues(old=>old.map((v,j)=>i===j?amount:v));if(!failed)say('')}}/>
   <small>{standard.length===1?'Standard $'+standard[0].toFixed(2)+'/case':standard.length?'Standard price varies by product':'No standard price'}</small></label>
 })}</div></div>:<>
 <label className="tier-choice">
 <input type="checkbox" checked={allTiers} onChange={e=>cover(e.target.checked)}/>
 <span>Apply to All Tiers<small>{type==='percentage_discount'?'Discount each tier’s standard case price.':'Use the same fixed case price at every tier.'} Custom quote limits stay the same.</small></span>
 </label>
 <div className="xmfields">{[[type==='fixed_price'?'Price per case ($)':'Discount (%)',value,enter],['Minimum cases',min,lower],['Maximum cases',max,upper]].filter((_,i)=>!allTiers||i===0).map(([label,v,setter])=><label key={label}>{label}<input type="number" min={setter===enter?'0.01':'1'} step={setter===enter?'0.01':'1'} value={v} onChange={e=>setter(e.target.value)}/></label>)}</div>
 </>}
 {extend&&<p role="status">This will extend <strong>{extend.rule_name}</strong> to all tiers. Its start and end dates stay the same.</p>}
 {rule&&<><h4>Price Preview · {account.business_name}</h4><div className="xmtable"><table><thead><tr>{['Product','Brand cases','Standard','Custom','Savings / case'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>
 {prices.flatMap(({p,values})=>values.map(v=><tr key={p.id+':'+v.start}><td>{productDisplay(p,available)}</td><td>{v.start===v.end?v.start:v.start+'–'+v.end}</td><td>{dollars(v.base)}</td><td><b>{v.exception?'Product rule wins':dollars(v.value)}</b></td><td>{v.exception||!v.base?'—':dollars(v.base-v.value)}</td></tr>))}</tbody></table></div></>}
 {raises&&<p role="alert">This price increases at least one tier.</p>}
 {warning&&<p role="status">{warning}</p>}
 <div className="xmbar"><button className="plain" disabled={!!warning||failed||!prices.length} onClick={()=>commit()}>{demo?'Simulate pricing':extend?'Extend to All Tiers' :byTier?'Save Tier Prices':'Apply pricing'}</button><span>Product pricing takes priority over brand discounts.</span></div>
 {msg&&<p role="status">{msg}</p>}
 {account&&<><h4>Active And Scheduled Rules · {rules.length}</h4>{rules.map(r=>{
 const target=available.find(p=>r.product_id?p.id===r.product_id:p.brand===r.brand)
 return <div className="record" key={r.id}><b>{r.rule_name}</b><span>{r.expires_at?'Ends '+r.expires_at.slice(0,10):'Until paused'}</span>
 {target&&(r.min_cases!==1||r.max_cases!=null)&&<button type="button" disabled={failed} className="outline" onClick={()=>previewAll(r,target)}>Preview All Tiers</button>}
 <button disabled={failed} className="outline" onClick={()=>commit(r)}>Pause</button></div>})}</>}
 </fieldset></section>
}
