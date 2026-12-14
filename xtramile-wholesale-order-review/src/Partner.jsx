import Support,{useTickets,supportStart} from './Support.jsx'
import React,{useState} from 'react'
import {Menu,ChevronDown,Check,Settings,PackageOpen,Headphones,Truck,ArrowUpRight,ChartNoAxesCombined,Sparkles,ShoppingBag,LayoutDashboard,ShoppingCart} from 'lucide-react'
import {caseTarget,performance,monthlySales,salesTotals,groupProducts,brandKey} from './partner.js'
import './partner.css'
const usd=n=>n==null?'â€”':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
const pct=n=>n==null?'â€”':(n*100).toFixed(1)+'%'
const label=p=>[p.product_name,p.flavor].filter(Boolean).join(' Â· ')
const date=v=>v?new Date(v.length===10?v+'T12:00:00':v).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'Pending'
function OrderResults({orders,rows}){
 const [all,showAll]=useState(false)
 const byProduct=new Map(rows.map(p=>[p.id,p]))
 const eligible=orders.filter(o=>!o.requires_quote&&/^(completed|delivered|fulfilled)$/i.test(o.order_status))
 const fields={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,125px),1fr))',gap:12,marginTop:10}
 return <article className="pc" style={{margin:'18px 0'}}>
  <div className="pr"><h3>Revenue &amp; Profit by Order</h3><span className="tag">{eligible.length} orders</span></div>
  <p className="note">Estimated retail sales if every unit sells at todayâ€™s suggested shelf price. Gross profit subtracts the orderâ€™s wholesale product cost. Expand an order to see each product.</p>
  {!eligible.length&&<p>Completed purchases will appear here.</p>}
  {(all?eligible:eligible.slice(0,5)).map(o=>{
   const lines=(o.order_items||[]).map(l=>{
    const p=byProduct.get(l.product_id)||l.products
    const units=Number(l.quantity_cases)*Number(p?.units_per_case)
    const cost=Math.round(Number(l.line_total)*100)
    const shelf=byProduct.get(l.product_id)?.shelf
    const valid=Number.isSafeInteger(units)&&units>0&&Number.isSafeInteger(cost)&&cost>0
    return {p,units,cost,valid,revenue:valid&&shelf!=null?units*shelf:null}
   })
   const complete=lines.length>0&&lines.every(l=>l.valid)
   const cost=complete?lines.reduce((s,l)=>s+l.cost,0):null
   const revenue=complete&&lines.every(l=>l.revenue!=null)?lines.reduce((s,l)=>s+l.revenue,0):null
   const profit=revenue==null?null:revenue-cost
   return <details key={o.id} style={{borderTop:'1px solid var(--edge)',padding:'14px 0'}}>
    <summary style={{cursor:'pointer'}}><strong>#{o.id.slice(0,8)}</strong> Â· {date(o.created_at)}
     <div style={fields}>{[['Wholesale cost',usd(cost)],['Est. revenue',usd(revenue)],['Est. gross profit',usd(profit)],['Gross margin',pct(revenue?profit/revenue:null)]].map(([title,v])=><div key={title}><small>{title}</small><br/><strong style={{fontSize:17}}>{v}</strong></div>)}</div>
     {revenue==null&&<span className="note">{complete?'Set missing margins to see estimates.':'Incomplete cost or pack details.'}</span>}
    </summary>
    {lines.map((l,i)=><div key={i} className="pr" style={{marginTop:12,overflowWrap:'anywhere'}}>
     <span>{[l.p?.brand,label(l.p||{})].filter(Boolean).join(' Â· ')||'Unavailable product'}{l.valid?' Â· '+l.units+' units':''}</span>
     <span>Revenue {usd(l.revenue)} Â· Profit {usd(l.revenue==null?null:l.revenue-l.cost)}</span>
    </div>)}
   </details>
  })}
  {eligible.length>5&&<button aria-expanded={all} onClick={()=>showAll(!all)}>{all?'Show latest five':'Show all '+eligible.length+' orders'}</button>}
 </article>
}
function purchasePeriods(months,period){
 if(period===1)return months
 const index=key=>Number(key.slice(0,4))*12+Number(key.slice(5))-1
 return months.map(end=>{
  if(end.key==='0000-00')return end
  const first=index(end.key)-period+1
  const start=new Date(Date.UTC(Math.floor(first/12),first%12,1)).toLocaleDateString('en-US',{month:'short',year:'2-digit',timeZone:'UTC'})
  const included=months.filter(m=>m.key!=='0000-00'&&index(m.key)>=first&&m.key<=end.key)
  return {...end,...salesTotals(included),range:start+' â€“ '+end.name}
 })
}
function PurchaseCharts({rows}){
 const [month,select]=useState(''),[detail,group]=useState('brand')
 const [period,setPeriod]=useState(1)
 const history=purchasePeriods(monthlySales(rows),period)
 const current=history.find(r=>r.key===month)||history.at(-1)
 const groups=groupProducts(rows,detail).map(({name,items})=>({name,...salesTotals(items)})).sort((a,b)=>b.revenue-a.revenue)
 const max=Math.max(1,...history.flatMap(r=>[r.revenue,Math.abs(r.profit)]))
 const legend=<div className="measure"><span>Retail revenue</span><span>Gross profit</span></div>
 if(!rows.length)return <p>Charts appear after your first completed purchase.</p>
 if(rows.some(r=>r.shelf==null))return <p role="status">Set a default margin or complete the missing product margins to see your charts.</p>
 return <><div className="pr heading"><h3>Estimated Revenue &amp; Gross Profit</h3>{legend}</div>
 <div className="pgrid">
 <article className="pc"><div className="pr"><h3>Full Sell Through By Purchase</h3>
 <select aria-label="Purchase period" value={period} onChange={e=>setPeriod(Number(e.target.value))}>
 <option value="1">Monthly</option><option value="6">6 months</option><option value="12">Annual (12 months)</option>
 </select></div>
 <div className="monthValue" aria-live="polite"><b>{current.range||current.name}</b><span>{usd(current.revenue)} revenue</span><span>{usd(current.profit)} profit</span></div>
 <div className="monthScroll"><div className="monthly" style={{minWidth:history.length*66}}>
 {history.map(r=><button key={r.key} aria-pressed={current.key===r.key} aria-label={(r.range||r.name)+' revenue '+usd(r.revenue)+' gross profit '+usd(r.profit)} onClick={()=>select(r.key)}>
 <span className="pair">{[r.revenue,r.profit].map((v,i)=><i key={i} style={{height:Math.abs(v)*100/max+'%',background:v<0?'var(--bad,#bd4438)':undefined}}/>)}</span><small>{r.name}</small></button>)}
 </div></div><p className="note">{period===1?'Select a month for exact values.':'Each bar shows the '+period+' months ending in the selected barâ€™s month. Periods overlap.'} Only purchase months are shown. Losses appear in red.</p>
 </article>
 <article className="pc"><div className="pr"><h3>{detail==='brand'?'Lifetime Brand Revenue/Profit':'Lifetime Category Revenue/Profit'}</h3><select aria-label="Group purchases by" value={detail} onChange={e=>group(e.target.value)}><option value="brand">Brand</option><option value="product_name">Category</option></select></div>
 <div className="mixList">{groups.map(g=><div key={g.name} className="salesMix"><div className="pr"><strong>{g.name}</strong><small>{g.units} units Â· {pct(g.profit/g.revenue)} margin</small></div>
 {[g.revenue,g.profit].map((v,i)=><div key={i} className="mixLine"><span><i style={{width:100*v/groups[0].revenue+'%'}}/></span><small>{usd(v)} {i?'profit':'revenue'}</small></div>)}</div>)}</div></article>
 </div><p className="note">Lifetime estimates use each productâ€™s average purchase cost and your current margin to calculate a shelf price, rounded up to the cent. Gross profit subtracts wholesale costs. Estimates assume every unit sells.</p></>
}
export default function Partner({settings,profile,products,priceFor,orders,tab,setTab,caseCount,loadOrders,cart,setQty,demo=false}){
 const tickets=useTickets(demo)
 const [openSupport]=useState(supportStart)
 React.useLayoutEffect(()=>{if(openSupport)setTab('support')},[openSupport])
 const key='xm.partner.v1.'+profile.id
 const [prefs,set]=useState(()=>{
 try{const stored=JSON.parse(localStorage.getItem(key));if(stored?.entries)return stored}catch{}
 return {margin:demo?'40':'',entries:{}}
 })
 const [saved,notify]=useState(''),[added,mention]=useState('')
 function update(next){set(next);try{localStorage.setItem(key,JSON.stringify(next));notify('Saved on this browser')}catch{notify('Changes are temporary. Storage unavailable.')}}
 function edit(id,k,v){update({...prefs,entries:{...prefs.entries,[id]:{...prefs.entries[id],[k]:v}}})}
 const [filterBrand,setFilterBrand]=useState('')
 const targetGroups=groupProducts(products.filter(p=>p.active),'brand')
 const own=orders.filter(o=>o.customer_id===profile.id&&!o.is_test)
 const {rows,picks,skipped}=performance(own,products,prefs.entries,prefs.margin,profile.id,prefs.brandMargins)
 const tracked=rows.filter(p=>p.shelf!=null),units=rows.reduce((n,p)=>n+p.units,0)
 const sum=k=>tracked.length&&tracked.length===rows.length?tracked.reduce((n,r)=>n+r[k],0):null
 const rev=sum('revenue'),gp=sum('profit')
 const go=t=>{setTab(t);if(t==='orders')loadOrders();window.scrollTo(0,0)}
 const links=[['home','Overview',LayoutDashboard],['catalog','Shop Beverages',ShoppingBag],['orders','My Orders',Truck],['picks','For You',Sparkles],['money','Sales & Margins',ChartNoAxesCombined],['support','Customer Support',Headphones],['settings','Account Settings',Settings],['samples','Request Samples',PackageOpen],['cart','Cart ('+caseCount+')',ShoppingCart]]
 const trend=<article className="pc"><div className="pr"><h3>Purchased Units By Product</h3><button onClick={()=>go('money')}>Adjust margins â†—</button></div>
 {rows.length===0&&<p>Delivered orders with case costs will appear here.</p>}
 {[...rows].sort((a,b)=>b.units-a.units).map(p=><div className="barline" key={p.id}><div className="pr"><strong>{label(p)}</strong><b>{p.units} units</b></div><div className="track"><div style={{width:100*p.units/units+'%'}}/></div><small>{pct(p.units/units)} of purchases Â· {usd(p.profit)} estimated gross profit</small></div>)}</article>
 function order(o){return <article key={o.id} className="pc"><div className="pr"><strong>#{o.id.slice(0,8)}</strong><b className="tag">{o.order_status}</b></div>
 <p>Ordered {date(o.created_at)} Â· {o.requires_quote?'Quote requested':o.subtotal==null?'Pending':usd(Math.round(o.subtotal*100))}</p>
 {(o.order_items||[]).map((l,i)=><div key={i}>{l.quantity_cases} Ã— {label(products.find(p=>p.id===l.product_id)||l.products||{})||'Product unavailable'}</div>)}
 <p><Truck size={16}/> {o.confirmed_delivery_date?'Confirmed delivery '+date(o.confirmed_delivery_date):o.requested_delivery_date?'Requested '+date(o.requested_delivery_date):'Delivery date pending'}</p></article>}
 return <section className="partner">
 <PartnerMenu {...{links,tab,go,demo,caseCount}}/>
 {tab==='settings'&&settings}
 {(tab==='support'||tab==='samples')&&<Support key={tab} sample={tab==='samples'} preview={demo} tickets={tickets} profile={profile} products={products} orders={own}/>}
 {['home','money','orders','picks'].includes(tab)&&<>
 <div className="pr heading"><div><small>{profile.business_name} Â· Partner portal</small><h1>{{home:'Business Overview',money:'Sales & Margins',orders:'My Orders',picks:'Recommended For You'}[tab]}</h1></div><button className={tab==='home'?'action partner-shop':'action'} onClick={()=>go('catalog')}>{tab==='home'&&<ShoppingBag size={22} aria-hidden="true"/>}Shop Beverages <ArrowUpRight size={tab==='home'?21:16} aria-hidden="true"/></button></div>
 {tab==='home'&&profile.missing?.some(x=>x!=='Phone (optional)')&&<article className="pc"><div className="pr"><strong>Complete your retailer profile</strong><button onClick={()=>go('settings')}>Update Account Settings â†—</button></div><p>Missing Â· {profile.missing.join(', ')}</p></article>}
 {['home','money'].includes(tab)&&<><div className="pk">{[['Est. Retail Revenue',usd(rev)],['Est. Gross Profit',usd(gp)],['Est. Gross Margin',pct(rev?gp/rev:null)],['Units Purchased',units]].map(([t,v])=><article className="pc" key={t}><small>{t}</small><strong>{v}</strong></article>)}</div>
 <p className="note">Assumes all purchased units sell at suggested prices. {tracked.length<rows.length?'Set missing margins to see totals.':''} Â· All portal orders Â· Delivered or completed purchases only{skipped?' Â· '+skipped+' lines missing cost or pack size':''}</p></>}
 {tab==='home'&&<><div className="pgrid"><div>{trend}</div><div><div className="pr"><h3>Latest Order</h3><button onClick={()=>go('orders')}>View all â†—</button></div>{own[0]?order(own[0]):<p>No orders yet.</p>}</div></div>
 <div className="pr heading"><h3>Ideas For Your Next Order</h3><button onClick={()=>go('picks')}>See suggestions â†—</button></div></>}
 {tab==='orders'&&<><button onClick={loadOrders}>Refresh orders</button><OrderResults orders={own} rows={rows}/><div className="pgrid">{own.map(order)}</div>{!own.length&&<p>No orders yet.</p>}</>}
 {tab==='money'&&<>
 <article className="pc defaults pr"><label>Default margin (%)<input aria-label="Default target margin" type="number" min="0" max="99.99" step="0.01" placeholder="e.g. 40" value={prefs.margin} onChange={e=>update({...prefs,margin:e.target.value})}/></label><small role="status">{saved||'Saved only on this browser'}</small><details><summary>How Pricing Works</summary>
 <p>Set a margin from 0% to under 100%. Shelf prices round up to the nearest cent. The charts use historical purchases. Target Margins uses current catalog pricing. A product target overrides its brand, and a brand target overrides the default. Clear a field to inherit its parent setting.</p>
 <p>Margin changes do not affect wholesale prices.</p></details></article>
 {targetGroups.length>0&&<><details className="pc defaults" style={{marginTop:8}}><summary>Brand Margins Â· {targetGroups.length} brands</summary>
 <p className="note">Leave blank to use the default. Product targets take priority. Changes are saved on this browser.</p>
 <div className="pr">{targetGroups.map(({name,items})=>{
 const key=brandKey(items[0].brand)
 return <label key={key}>{name} (%)<input aria-label={name+' saved brand margin'} type="number" min="0" max="99.99" step="0.01" placeholder={prefs.margin||'Default'} value={prefs.brandMargins?.[key]??''} onChange={e=>update({...prefs,brandMargins:{...prefs.brandMargins,[key]:e.target.value}})}/></label>
 })}</div></details>
 </>}
 <PurchaseCharts rows={rows}/>
 <div className="pr heading"><h3>Target Margins</h3>
 <select aria-label="Filter target margins by brand" value={filterBrand} onChange={e=>setFilterBrand(e.target.value)}><option value="">All Brands</option>{targetGroups.map(({name})=><option key={name}>{name}</option>)}</select></div>
 <p className="note">One case at the current standard single-case price, assuming all units sell. Volume and account discounts are excluded.</p>
 <div className="pgrid">{targetGroups.filter(g=>!filterBrand||g.name===filterBrand).flatMap(g=>g.items).map(p=>{
 const c=caseTarget(p,priceFor(p,1),prefs)
 return <article key={p.id} className="pc caseTarget">
 <div className="pr"><div><small>{p.brand} Â· {p.units_per_case||'â€”'} units per case</small><h3>{label(p)}</h3></div>
 <label>Target Margin (%)<input type="number" aria-label={label(p)+' target margin'} min="0" max="99.99" step="0.01" placeholder={String(c.inherited??'')||'Default'} value={prefs.entries[p.id]?.margin??''} onChange={e=>edit(p.id,'margin',e.target.value)}/></label></div>
 {c.shelf==null?<p>{c.available?'Enter a margin from 0% to under 100%.':'Case size or standard pricing unavailable.'}</p>:
 <div className="caseFigures" aria-live="polite">{[['Shelf Price / Unit',c.shelf],['Revenue / Case',c.revenue],['Gross Profit / Case',c.profit]].map(([title,n])=><div key={title}><small>{title}</small><strong>{usd(n)}</strong></div>)}</div>}
 </article>})}</div>{!targetGroups.length&&<p>No active products available.</p>}</>}
 {['home','picks'].includes(tab)&&<><div className="pgrid">{picks.map(({a,match:p,kind})=><article key={p.id} className="pc"><small>{kind} Â· {p.brand}</small><h3>{label(p)}</h3>
 <p>{a.repeats} orders of {label(a)}. {kind==='New flavor'?'Try another flavor from the same brand.':'Test a different brand with one case.'}</p>
 <button className="action" disabled={!!cart[p.id]} onClick={()=>{setQty(p.id,1);mention(label(p)+' added to cart.')}}>{cart[p.id]?'In cart':'Add one case'}</button></article>)}</div>
 <p role="status">{added}</p><p className="note">Based on repeat purchases. Suggestions exclude products already ordered in this history. {picks.length?'':'No qualifying suggestions yet.'}</p></>}
 </>}</section>
}

function PartnerMenu({links,tab,go,demo,caseCount}){
 const [open,setOpen]=useState(false)
 const root=React.useRef(null),toggle=React.useRef(null)
 function close(){setOpen(false);toggle.current.focus({preventScroll:true})}
 React.useEffect(()=>{
  if(!open)return
  const outside=e=>{if(!root.current?.contains(e.target))setOpen(false)}
  document.addEventListener('pointerdown',outside)
  return ()=>document.removeEventListener('pointerdown',outside)
 },[open])
 return <nav className={'shop-menu'+(demo?' in-preview':'')} aria-label="Partner sections" ref={root}
  onKeyDown={e=>{if(open&&e.key==='Escape')close()}}
  onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
  <style>{`
   .partner nav.shop-menu{position:fixed;top:4px;left:max(10px,calc(50% - 576px));display:block;overflow:visible;border:0;z-index:7}
   .partner nav.shop-menu.in-preview{position:relative;top:auto;left:auto;width:fit-content;margin:12px 0;z-index:5}
   body:has(.shop-menu:not(.in-preview))> #root>header{margin-top:46px}
   .partner nav.shop-menu .shop-toggle{background:var(--ink2);color:var(--paper);font:700 14px var(--bodyfont);border:0;border-radius:10px;padding:0 13px;height:38px;gap:8px}
   .shop-toggle[aria-expanded=true] svg:last-child{transform:rotate(180deg)}
   .shop-toggle b{background:var(--paper);color:var(--ink2);border-radius:12px;padding:2px 6px;font-size:11px}
   #partner-links{position:absolute;top:calc(100% + 9px);left:0;display:grid;gap:2px;padding:8px;width:min(300px,calc(100vw - 38px));max-height:calc(100dvh - 65px);overflow:auto;overscroll-behavior:contain;background:var(--paper);border:1px solid var(--edge);border-radius:16px;box-shadow:0 14px 40px #09162929,0 2px 6px #0916290d}
   #partner-links button{display:flex;align-items:center;justify-content:flex-start;gap:12px;min-height:44px;padding:10px 12px;border:0;border-radius:9px;font:600 14px/1.35 var(--bodyfont);color:var(--ink2);text-align:left;background:transparent}
   #partner-links button:is(:hover,[aria-current]){background:var(--soft);color:var(--accent2)}
   .partner nav.shop-menu button:focus-visible{outline:2px solid var(--accent2);outline-offset:-2px}
  `}</style>
  <button type="button" className="shop-toggle" ref={toggle} aria-expanded={open} aria-controls={open?'partner-links':undefined} onClick={()=>setOpen(!open)}>
   <Menu size={18}/>{demo?'Partner Menu':'Menu'}{caseCount>0&&<b aria-label={caseCount+' cases in cart'}>{caseCount}</b>}<ChevronDown size={15}/>
  </button>
  {open&&<div id="partner-links">{links.map(([id,title,Icon])=><button key={id} type="button" aria-current={tab===id?'page':undefined} onClick={()=>{close();go(id)}}>
   <Icon size={17}/>{title}{tab===id&&<Check size={17} style={{marginLeft:'auto'}}/>}
  </button>)}</div>}
 </nav>
}
