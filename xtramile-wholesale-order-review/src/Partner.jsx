import React,{useState} from 'react'
import {Truck,ArrowUpRight,ChartNoAxesCombined,Sparkles,ShoppingBag,LayoutDashboard,ShoppingCart} from 'lucide-react'
import {performance,projection} from './partner.js'
import './partner.css'
const usd=n=>n==null?'—':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
const pct=n=>n==null?'—':(n*100).toFixed(1)+'%'
const label=p=>[p.product_name,p.flavor].filter(Boolean).join(' · ')
const date=v=>v?new Date(v.length===10?v+'T12:00:00':v).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'Pending'
function Planner({rows}){
 const [changes,set]=useState({})
 function adjust(id,key,value){set(old=>({...old,[id]:{...old[id],[key]:Number(value)}}))}
 const plans=rows.map(p=>projection(p,changes[p.id]))
 const ready=plans.every(Boolean)
 const total=k=>ready?plans.reduce((sum,r)=>sum+r[k],0):null
 return <article className="pc planner">
 <div className="pr"><h3>Sales projections</h3><button onClick={()=>set({})}>Reset to my settings</button></div>
 <p className="note">Start with your units sold and target margins. Move the sliders to try a different total for this order history. Recorded sales stay unchanged.</p>
 <div className="forecast" aria-live="polite">{[['Units',total('units')??'—'],['Revenue',usd(total('revenue'))],['Gross profit',usd(total('profit'))],['Margin',pct(total('revenue')?total('profit')/total('revenue'):null)]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
 {rows.map((p,i)=>{
 const plan=plans[i],draft=changes[p.id]||{},units=draft.units??p.sold??0
 const margin=draft.margin??p.target
 const name=label(p)
 return <div className="scenario" key={p.id}>
 <div><strong>{name}</strong><small>{p.brand} · {usd(Math.round(p.cost/p.units))} cost</small></div>
 <label>Units sold <b>{units} / {p.units}</b><input aria-label={name+' projected units sold'} type="range" min="0" max={p.units} step="1" value={units} onChange={e=>adjust(p.id,'units',e.target.value)}/></label>
 <label>Gross margin <b>{plan?plan.margin+'%':'Set target'}</b><input aria-label={name+' projected margin'} type="range" min="0" max="100" step="0.5" value={plan?margin:0} onChange={e=>adjust(p.id,'margin',Math.min(99.99,Math.round(Number(e.target.value)*2)/2))}/></label>
 <div><strong>{usd(plan?.profit)} profit</strong><small>{usd(plan?.shelf)} shelf · {usd(plan?.revenue)} sales</small></div>
 </div>})}
 {!ready&&<p role="status">Set a target between 0% and 99.99% for each product to see totals.</p>}
 </article>
}

export default function Partner({profile,products,orders,tab,setTab,caseCount,loadOrders,cart,setQty,demo=false}){
 const key='xm.partner.v1.'+profile.id
 const [prefs,set]=useState(()=>{
 try{const stored=JSON.parse(localStorage.getItem(key));if(stored?.entries)return stored}catch{}
 return {margin:demo?'40':'',entries:demo?{item0:{sold:'54',price:'4.50'},item2:{sold:'16',price:'4.25'}}:{}}
 })
 const [saved,notify]=useState(''),[added,mention]=useState('')
 function update(next){set(next);try{localStorage.setItem(key,JSON.stringify(next));notify('Saved on this browser')}catch{notify('Changes are temporary. Storage unavailable.')}}
 function edit(id,k,v){update({...prefs,entries:{...prefs.entries,[id]:{...prefs.entries[id],[k]:v}}})}
 const own=orders.filter(o=>o.customer_id===profile.id&&!o.is_test)
 const {rows,picks,skipped}=performance(own,products,prefs.entries,prefs.margin,profile.id)
 const tracked=rows.filter(p=>p.sold!==null)
 const sum=k=>tracked.length?tracked.reduce((n,r)=>n+r[k],0):null
 const rev=sum('revenue'),gp=sum('profit')
 const go=t=>{setTab(t);if(t==='orders')loadOrders();window.scrollTo(0,0)}
 const links=[['home','Overview',LayoutDashboard],['orders','My orders',Truck],['money','Sales & margins',ChartNoAxesCombined],['picks','For you',Sparkles],['catalog','Shop beverages',ShoppingBag],['cart','Cart ('+caseCount+')',ShoppingCart]]
 const trend=<article className="pc"><div className="pr"><h3>Sell-through by product</h3><button onClick={()=>go('money')}>Edit sales ↗</button></div>
 {rows.length===0&&<p>Delivered orders with case costs will appear here.</p>}
 {[...rows].sort((a,b)=>(b.rate??-1)-(a.rate??-1)).map(p=><div className="barline" key={p.id}><div className="pr"><strong>{label(p)}</strong><b>{pct(p.rate)}</b></div><div className="track"><div style={{width:(p.rate||0)*100+'%'}}/></div><small>{p.sold??'—'} of {p.units} units sold · {usd(p.profit)} gross profit</small></div>)}</article>
 function order(o){return <article key={o.id} className="pc"><div className="pr"><strong>#{o.id.slice(0,8)}</strong><b className="tag">{o.order_status}</b></div>
 <p>Ordered {date(o.created_at)} · {o.requires_quote?'Quote requested':o.subtotal==null?'Pending':usd(Math.round(o.subtotal*100))}</p>
 {(o.order_items||[]).map((l,i)=><div key={i}>{l.quantity_cases} × {label(products.find(p=>p.id===l.product_id)||l.products||{})||'Product unavailable'}</div>)}
 <p><Truck size={16}/> {o.confirmed_delivery_date?'Confirmed delivery '+date(o.confirmed_delivery_date):o.requested_delivery_date?'Requested '+date(o.requested_delivery_date):'Delivery date pending'}</p></article>}
 return <section className="partner">
 <nav aria-label="Partner sections">{links.map(([id,title,Icon])=><button key={id} aria-current={tab===id?'page':undefined} onClick={()=>go(id)}><Icon size={16}/>{title}</button>)}</nav>
 {['home','money','orders','picks'].includes(tab)&&<>
 <div className="pr heading"><div><small>{profile.business_name} · Partner portal</small><h1>{{home:'Business overview',money:'Sales & margins',orders:'My orders',picks:'Recommended for you'}[tab]}</h1></div><button className="action" onClick={()=>go('catalog')}>Shop beverages <ArrowUpRight size={16}/></button></div>
 {['home','money'].includes(tab)&&<><div className="pk">{[['Retail revenue',usd(rev)],['Gross profit',usd(gp)],['Gross margin',pct(rev?gp/rev:null)],['Units sold',sum('sold')??'—']].map(([t,v])=><article className="pc" key={t}><small>{t}</small><strong>{v}</strong></article>)}</div>
 <p className="note">Estimates from your sales entries for {tracked.length} of {rows.length} products · Latest 100 orders · Delivered or completed purchases only{skipped?' · '+skipped+' lines missing cost or pack size':''}</p></>}
 {tab==='home'&&<><div className="pgrid"><div>{trend}</div><div><div className="pr"><h3>Latest order</h3><button onClick={()=>go('orders')}>View all ↗</button></div>{own[0]?order(own[0]):<p>No orders yet.</p>}</div></div>
 <div className="pr heading"><h3>Ideas for your next order</h3><button onClick={()=>go('picks')}>See suggestions ↗</button></div></>}
 {tab==='orders'&&<><button onClick={loadOrders}>Refresh orders</button><div className="pgrid">{own.map(order)}</div>{!own.length&&<p>No orders yet.</p>}</>}
 {tab==='money'&&<>
 <article className="pc defaults pr"><label>Default margin (%)<input aria-label="Default target margin" type="number" min="0" max="99.99" step="0.01" placeholder="e.g. 40" value={prefs.margin} onChange={e=>update({...prefs,margin:e.target.value})}/></label><small role="status">{saved||'Saved only on this browser'}</small><details><summary>How pricing works</summary>
 <p>Set a margin from 0% to under 100%. Suggested shelf price = average unit cost ÷ (1 − target margin), rounded up to the cent. Leave a product target blank to use the default.</p>
 <p>Enter total units sold and average selling price after discounts, excluding tax. Gross profit deducts the weighted purchase cost of units sold, before overhead. Changing a target never changes recorded sales or wholesale prices.</p></details></article>
 {rows.length>0&&<Planner rows={rows}/>}
 <h3>Recorded sales &amp; product targets</h3>
 <div className="pgrid">{rows.map(p=><article key={p.id} className="pc"><small>{p.brand}</small><h3>{label(p)}</h3><p>{p.units} purchased · {usd(Math.round(p.cost/p.units))} per unit</p>
 <div className="pinputs">{[['margin','Target (%)'],['sold','Units sold'],['price','Avg. sale price ($)']].map(([k,t])=><label key={k}>{t}<input aria-label={p.flavor+' '+t} type="number" min="0" max={k==='sold'?p.units:k==='margin'?99.99:undefined} step={k==='sold'?1:0.01} placeholder={k==='margin'?prefs.margin||'Default':'—'} value={prefs.entries[p.id]?.[k]??''} onChange={e=>edit(p.id,k,e.target.value)}/></label>)}</div>
 <div className="pr price"><span>Suggested shelf price</span><strong>{usd(p.shelf)}</strong></div>
 {p.shelf==null&&<p>Enter a valid target below 100%.</p>}
 {p.sold==null?<p>Enter 0–{p.units} whole units and a valid sale price to include this product.</p>:<p>{usd(p.revenue)} revenue · {usd(p.profit)} profit · {pct(p.revenue?p.profit/p.revenue:null)} margin</p>}
 </article>)}</div>{!rows.length&&trend}</>}
 {['home','picks'].includes(tab)&&<><div className="pgrid">{picks.map(({a,match:p,kind})=><article key={p.id} className="pc"><small>{kind} · {p.brand}</small><h3>{label(p)}</h3>
 <p>{a.sold===null?a.repeats+' orders of '+label(a):pct(a.rate)+' sold through on '+label(a)+' with '+usd(a.profit)+' gross profit'}. {kind==='New flavor'?'Try another flavor from the same brand.':'Test a different brand with one case.'}</p>
 <button className="action" disabled={!!cart[p.id]} onClick={()=>{setQty(p.id,1);mention(label(p)+' added to cart.')}}>{cart[p.id]?'In cart':'Add one case'}</button></article>)}</div>
 <p role="status">{added}</p><p className="note">Based on profitable products with at least 60% sell-through, or repeat purchases when sales are missing. Suggestions exclude products already ordered in this history. {picks.length?'':'No qualifying suggestions yet.'}</p></>}
 </>}</section>
}
