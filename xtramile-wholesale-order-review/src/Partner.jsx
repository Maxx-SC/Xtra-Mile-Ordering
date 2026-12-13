import React,{useState} from 'react'
import {Truck,ArrowUpRight,ChartNoAxesCombined,Sparkles,ShoppingBag,LayoutDashboard,ShoppingCart} from 'lucide-react'
import {performance,projection,forecast,groupProducts,splitUnits,brandKey} from './partner.js'
import './partner.css'
const usd=n=>n==null?'—':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
const pct=n=>n==null?'—':(n*100).toFixed(1)+'%'
const label=p=>[p.product_name,p.flavor].filter(Boolean).join(' · ')
const date=v=>v?new Date(v.length===10?v+'T12:00:00':v).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'Pending'
function Planner({rows}){
 const [changes,set]=useState({})
 const brands=groupProducts(rows,'brand'),overall=forecast(rows,changes)
 function adjust(items,key,value){
  const amounts=key==='units'?splitUnits(items,Number(value)):null
  set(old=>{
   const next={...old}
   for(const p of items)next[p.id]={...old[p.id],[key]:amounts?amounts[p.id]:Math.min(99.99,Number(value))}
   return next
  })
 }
 function summary(s){
  return <div className="forecast">{[['Units',s.units+' / '+s.capacity],['Revenue',usd(s.revenue)],['Gross profit',usd(s.profit)],['Gross margin',pct(s.margin)]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
 }
 function controls(items,title,scope){
  const s=forecast(items,changes)
  const targets=items.map(p=>changes[p.id]?.margin??p.target)
  const mixed=targets.some(t=>Number(t)!==Number(targets[0]))
  const target=s.revenue==null?null:mixed?null:Number(targets[0])
  const single=items.length===1
  const tag=scope+' '+title
  return <div className="scenario">
   <div><strong>{title}</strong><small>{single?usd(Math.round(items[0].cost/items[0].units))+' unit cost':items.length+' products'}</small></div>
   <label>Scenario units <b>{s.units} / {s.capacity}</b><input aria-label={tag+' projected units sold'} type="range" min="0" max={s.capacity} step="1" value={s.units} onChange={e=>adjust(items,'units',e.target.value)}/></label>
   <label>Target margin <b>{target!=null?target+'%':mixed?'Mixed':'Set target'}</b><input aria-label={tag+' projected margin'} aria-valuetext={target==null?'Set a shared target':target+'%'} type="range" min="0" max="100" step="0.5" value={target??Math.max(0,Math.round((s.margin||0)*100))} onChange={e=>adjust(items,'margin',e.target.value)}/></label>
   <div><strong>{usd(s.profit)} profit</strong><small>{single?usd(projection(items[0],changes[items[0].id])?.shelf)+' shelf':pct(s.margin)+' margin'} · {usd(s.revenue)} sales</small></div>
  </div>
 }
 return <article className="pc planner">
 <div className="pr"><h3>Sales projections by brand</h3><button onClick={()=>set({})}>Reset to my settings</button></div>
 <p className="note">Brand units split in proportion to purchases. A brand margin applies to every product in that scenario. Expand a brand to adjust categories or flavors. Saved targets and purchased quantities stay fixed.</p>
 <div aria-live="polite">{summary(overall)}</div>
 {brands.map(({name,items})=>{
  const families=groupProducts(items,'product_name')
  return <section key={name} className="brandplan">
   {controls(items,name,'Brand')}
   {items.length===1?<small>{label(items[0])}</small>:<details><summary>{families.length>1?families.length+' categories · ':families[0].name+' · '}{items.length} products</summary>
   {families.map(({name:family,items:lines})=><section className="family" key={family}>
    {families.length>1&&<><h4>{family}</h4>{summary(forecast(lines,changes))}</>}
    {families.length>1&&lines.length>1&&controls(lines,'All '+family,'Category '+name)}
    {lines.map(p=><div key={p.id}>{controls([p],p.flavor||p.sku||p.product_name,name+' '+family)}</div>)}
   </section>)}
   </details>}
  </section>
 })}
 {overall.revenue==null&&<p role="status">Set missing margins to see portfolio totals.</p>}
 </article>
}
export default function Partner({profile,products,orders,tab,setTab,caseCount,loadOrders,cart,setQty,demo=false}){
 const key='xm.partner.v1.'+profile.id
 const [prefs,set]=useState(()=>{
 try{const stored=JSON.parse(localStorage.getItem(key));if(stored?.entries)return stored}catch{}
 return {margin:demo?'40':'',entries:{}}
 })
 const [saved,notify]=useState(''),[added,mention]=useState('')
 function update(next){set(next);try{localStorage.setItem(key,JSON.stringify(next));notify('Saved on this browser')}catch{notify('Changes are temporary. Storage unavailable.')}}
 function edit(id,k,v){update({...prefs,entries:{...prefs.entries,[id]:{...prefs.entries[id],[k]:v}}})}
 const own=orders.filter(o=>o.customer_id===profile.id&&!o.is_test)
 const {rows,picks,skipped}=performance(own,products,prefs.entries,prefs.margin,profile.id,prefs.brandMargins)
 const tracked=rows.filter(p=>p.shelf!=null),units=rows.reduce((n,p)=>n+p.units,0)
 const sum=k=>tracked.length&&tracked.length===rows.length?tracked.reduce((n,r)=>n+r[k],0):null
 const rev=sum('revenue'),gp=sum('profit')
 const go=t=>{setTab(t);if(t==='orders')loadOrders();window.scrollTo(0,0)}
 const links=[['home','Overview',LayoutDashboard],['orders','My orders',Truck],['money','Sales & margins',ChartNoAxesCombined],['picks','For you',Sparkles],['catalog','Shop beverages',ShoppingBag],['cart','Cart ('+caseCount+')',ShoppingCart]]
 const trend=<article className="pc"><div className="pr"><h3>Purchased units by product</h3><button onClick={()=>go('money')}>Adjust margins ↗</button></div>
 {rows.length===0&&<p>Delivered orders with case costs will appear here.</p>}
 {[...rows].sort((a,b)=>b.units-a.units).map(p=><div className="barline" key={p.id}><div className="pr"><strong>{label(p)}</strong><b>{p.units} units</b></div><div className="track"><div style={{width:100*p.units/units+'%'}}/></div><small>{pct(p.units/units)} of purchases · {usd(p.profit)} estimated gross profit</small></div>)}</article>
 function order(o){return <article key={o.id} className="pc"><div className="pr"><strong>#{o.id.slice(0,8)}</strong><b className="tag">{o.order_status}</b></div>
 <p>Ordered {date(o.created_at)} · {o.requires_quote?'Quote requested':o.subtotal==null?'Pending':usd(Math.round(o.subtotal*100))}</p>
 {(o.order_items||[]).map((l,i)=><div key={i}>{l.quantity_cases} × {label(products.find(p=>p.id===l.product_id)||l.products||{})||'Product unavailable'}</div>)}
 <p><Truck size={16}/> {o.confirmed_delivery_date?'Confirmed delivery '+date(o.confirmed_delivery_date):o.requested_delivery_date?'Requested '+date(o.requested_delivery_date):'Delivery date pending'}</p></article>}
 return <section className="partner">
 <nav aria-label="Partner sections">{links.map(([id,title,Icon])=><button key={id} aria-current={tab===id?'page':undefined} onClick={()=>go(id)}><Icon size={16}/>{title}</button>)}</nav>
 {['home','money','orders','picks'].includes(tab)&&<>
 <div className="pr heading"><div><small>{profile.business_name} · Partner portal</small><h1>{{home:'Business overview',money:'Sales & margins',orders:'My orders',picks:'Recommended for you'}[tab]}</h1></div><button className="action" onClick={()=>go('catalog')}>Shop beverages <ArrowUpRight size={16}/></button></div>
 {['home','money'].includes(tab)&&<><div className="pk">{[['Est. retail revenue',usd(rev)],['Est. gross profit',usd(gp)],['Est. gross margin',pct(rev?gp/rev:null)],['Units purchased',units]].map(([t,v])=><article className="pc" key={t}><small>{t}</small><strong>{v}</strong></article>)}</div>
 <p className="note">Assumes all purchased units sell at suggested prices. {tracked.length<rows.length?'Set missing margins to see totals.':''} · Latest 100 orders · Delivered or completed purchases only{skipped?' · '+skipped+' lines missing cost or pack size':''}</p></>}
 {tab==='home'&&<><div className="pgrid"><div>{trend}</div><div><div className="pr"><h3>Latest order</h3><button onClick={()=>go('orders')}>View all ↗</button></div>{own[0]?order(own[0]):<p>No orders yet.</p>}</div></div>
 <div className="pr heading"><h3>Ideas for your next order</h3><button onClick={()=>go('picks')}>See suggestions ↗</button></div></>}
 {tab==='orders'&&<><button onClick={loadOrders}>Refresh orders</button><div className="pgrid">{own.map(order)}</div>{!own.length&&<p>No orders yet.</p>}</>}
 {tab==='money'&&<>
 <article className="pc defaults pr"><label>Default margin (%)<input aria-label="Default target margin" type="number" min="0" max="99.99" step="0.01" placeholder="e.g. 40" value={prefs.margin} onChange={e=>update({...prefs,margin:e.target.value})}/></label><small role="status">{saved||'Saved only on this browser'}</small><details><summary>How pricing works</summary>
 <p>Set a margin from 0% to under 100%. Suggested shelf price = average unit cost ÷ (1 − target margin), rounded up to the cent. A product target overrides its brand, and a brand target overrides the default. Clear a field to inherit its parent setting.</p>
 <p>Units are fixed at purchased cases × units per case. Estimated gross profit equals suggested retail revenue less the full purchase cost, before overhead. Margin changes do not affect wholesale prices.</p></details></article>
 {rows.length>0&&<><details className="pc defaults" style={{marginTop:8}}><summary>Brand margins · {groupProducts(rows,'brand').length} brands</summary>
 <p className="note">Leave blank to use the default. Product targets take priority. Changes are saved on this browser.</p>
 <div className="pr">{groupProducts(rows,'brand').map(({name,items})=>{
 const key=brandKey(items[0].brand)
 return <label key={key}>{name} (%)<input aria-label={name+' saved brand margin'} type="number" min="0" max="99.99" step="0.01" placeholder={prefs.margin||'Default'} value={prefs.brandMargins?.[key]??''} onChange={e=>update({...prefs,brandMargins:{...prefs.brandMargins,[key]:e.target.value}})}/></label>
 })}</div></details>
 <Planner rows={rows}/></>}
 <h3>Purchased quantities &amp; target margins</h3>
 <div className="pgrid">{rows.map(p=><article key={p.id} className="pc"><small>{p.brand}</small><h3>{label(p)}</h3><p>{p.units/p.units_per_case} cases × {p.units_per_case} units · {usd(Math.round(p.cost/p.units))} per unit</p>
 <div className="pr"><label>Target margin (%)<input type="number" aria-label={label(p)+' target margin'} min="0" max="99.99" step="0.01" placeholder={p.inherited??'Default'} value={prefs.entries[p.id]?.margin??''} onChange={e=>edit(p.id,'margin',e.target.value)}/></label><strong>{p.units} units · Fixed</strong></div>
 <div className="pr price"><span>Suggested shelf price</span><strong>{usd(p.shelf)}</strong></div>
 {p.shelf==null&&<p>Enter a valid target below 100%.</p>}
 {p.shelf!=null&&<p>{usd(p.revenue)} estimated revenue · {usd(p.profit)} gross profit · {pct(p.revenue?p.profit/p.revenue:null)} margin</p>}
 </article>)}</div>{!rows.length&&trend}</>}
 {['home','picks'].includes(tab)&&<><div className="pgrid">{picks.map(({a,match:p,kind})=><article key={p.id} className="pc"><small>{kind} · {p.brand}</small><h3>{label(p)}</h3>
 <p>{a.repeats} orders of {label(a)}. {kind==='New flavor'?'Try another flavor from the same brand.':'Test a different brand with one case.'}</p>
 <button className="action" disabled={!!cart[p.id]} onClick={()=>{setQty(p.id,1);mention(label(p)+' added to cart.')}}>{cart[p.id]?'In cart':'Add one case'}</button></article>)}</div>
 <p role="status">{added}</p><p className="note">Based on repeat purchases. Suggestions exclude products already ordered in this history. {picks.length?'':'No qualifying suggestions yet.'}</p></>}
 </>}</section>
}
