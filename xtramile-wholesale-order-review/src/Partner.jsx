import {Destinations,Manifest} from './Locations.jsx'
import {ReorderLast,QuickStart,OrderHelp,Invoice} from './PartnerActions.jsx'
import {readOrderLink,prioritizeOrder} from './orderLinks.js'
import {deliveryLabel} from './partnerFlow.js'
import Support,{useTickets,supportStart} from './Support.jsx'
import React,{useState} from 'react'
import {ShoppingBag,Menu,ChevronDown,Settings,PackageOpen,Headphones,Truck,ArrowUpRight,ChartNoAxesCombined,Sparkles,LayoutDashboard,ShoppingCart} from 'lucide-react'
import {caseTarget,performance,monthlySales,salesTotals,groupProducts,brandKey} from './partner.js'
import {tiersFor} from './catalog.js'
import './partner.css'
const usd=n=>n==null?'—':(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
const pct=n=>n==null?'—':(n*100).toFixed(1)+'%'
const label=p=>[p.product_name,p.flavor].filter(Boolean).join(' · ')
const date=v=>v?new Date(v.length===10?v+'T12:00:00':v).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'Pending'
function OrderResults({o,rows}){
 if(o.requires_quote||!/^(completed|delivered|fulfilled)$/i.test(o.order_status))return null
 const byProduct=new Map(rows.map(p=>[p.id,p]))
 const fields={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,125px),1fr))',gap:12,marginTop:10}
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
   return <section className="order-estimates">
    <h3>Revenue &amp; Profit</h3><small>Estimated at full sell-through</small>
     <div style={fields}>{[['Wholesale cost',usd(cost)],['Est. revenue',usd(revenue)],['Est. gross profit',usd(profit)],['Gross margin',pct(revenue?profit/revenue:null)]].map(([title,v])=><div key={title}><small>{title}</small><br/><strong style={{fontSize:17}}>{v}</strong></div>)}</div>
     {revenue==null&&<span className="note">{complete?'Set missing margins to see estimates.':'Incomplete cost or pack details.'}</span>}

    {lines.map((l,i)=><div key={i} className="pr" style={{marginTop:12,overflowWrap:'anywhere'}}>
     <span>{[l.p?.brand,label(l.p||{})].filter(Boolean).join(' · ')||'Unavailable product'}{l.valid?' · '+l.units+' units':''}</span>
     <span>Revenue {usd(l.revenue)} · Profit {usd(l.revenue==null?null:l.revenue-l.cost)}</span>
    </div>)}
   </section>
}
function purchasePeriods(months,period){
 if(period===1)return months
 const index=key=>Number(key.slice(0,4))*12+Number(key.slice(5))-1
 return months.map(end=>{
  if(end.key==='0000-00')return end
  const first=index(end.key)-period+1
  const start=new Date(Date.UTC(Math.floor(first/12),first%12,1)).toLocaleDateString('en-US',{month:'short',year:'2-digit',timeZone:'UTC'})
  const included=months.filter(m=>m.key!=='0000-00'&&index(m.key)>=first&&m.key<=end.key)
  return {...end,...salesTotals(included),range:start+' – '+end.name}
 })
}
function PurchaseCharts({rows}){
 const [month,select]=useState(''),[detail,group]=useState('brand')
 const [period,setPeriod]=useState(1)
 const history=purchasePeriods(monthlySales(rows),period)
 const current=history.find(r=>r.key===month)||history.at(-1)
 const groups=groupProducts(rows,detail).map(({name,items})=>({name,...salesTotals(items)})).sort((a,b)=>b.revenue-a.revenue)
 const max=Math.max(1,...history.flatMap(r=>[r.revenue,Math.abs(r.profit)]))
 const legend=<div className="measure"><span>Sales revenue</span><span>Gross profit</span></div>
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
 </div></div>{period!==1&&<p className="note">Rolling {period}-month periods</p>}
 </article>
 <article className="pc"><div className="pr"><h3>{detail==='brand'?'Lifetime Brand Revenue/Profit':'Lifetime Category Revenue/Profit'}</h3><select aria-label="Group purchases by" value={detail} onChange={e=>group(e.target.value)}><option value="brand">Brand</option><option value="product_name">Category</option></select></div>
 <div className="mixList">{groups.map(g=><div key={g.name} className="salesMix"><div className="pr"><strong>{g.name}</strong><small>{g.units} units · {pct(g.profit/g.revenue)} margin</small></div>
 {[g.revenue,g.profit].map((v,i)=><div key={i} className="mixLine"><span><i style={{width:100*v/groups[0].revenue+'%'}}/></span><small>{usd(v)} {i?'profit':'revenue'}</small></div>)}</div>)}</div></article>
 </div><p className="note">Lifetime estimates · Historical costs · Full sell-through</p></>
}
export default function Partner({plan,reorder,loading,failed,settings,profile,products,priceFor,orders,tab,setTab,caseCount,loadOrders,cart,setQty,demo=false}){
 const tickets=useTickets(demo)
 const [now,setNow]=useState(()=>new Date())
 React.useEffect(()=>{
  const tick=()=>setNow(new Date())
  const time=setInterval(tick,15000)
  window.addEventListener('focus',tick)
  return ()=>{clearInterval(time);window.removeEventListener('focus',tick)}
 },[])
 const [openSupport]=useState(supportStart)
 const [orderLink,setOrderLink]=useState(()=>demo?null:readOrderLink(window.location.search))
 React.useLayoutEffect(()=>{if(orderLink)setTab('orders');else if(openSupport)setTab('support')},[openSupport,orderLink])

 const key='xm.partner.v1.'+profile.id
 const [prefs,set]=useState(()=>{
 try{const stored=JSON.parse(localStorage.getItem(key));if(stored?.entries)return stored}catch{}
 return {margin:demo?'40':'',entries:{}}
 })
 const [saved,notify]=useState(''),[added,mention]=useState('')
 function update(next){set(next);try{localStorage.setItem(key,JSON.stringify(next));notify('Saved on this browser')}catch{notify('Changes are temporary. Storage unavailable.')}}
 function edit(id,k,v){update({...prefs,entries:{...prefs.entries,[id]:{...prefs.entries[id],[k]:v}}})}
 const [previewCases,setPreviewCases]=useState({})
 const [filterBrand,setFilterBrand]=useState('')
 const targetGroups=groupProducts(products.filter(p=>p.active),'brand')
 const own=orders.filter(o=>o.customer_id===profile.id&&!o.is_test)
 const {rows,picks,skipped}=performance(own,products,prefs.entries,prefs.margin,profile.id,prefs.brandMargins)
 const tracked=rows.filter(p=>p.shelf!=null),units=rows.reduce((n,p)=>n+p.units,0)
 const sum=k=>tracked.length&&tracked.length===rows.length?tracked.reduce((n,r)=>n+r[k],0):null
 const rev=sum('revenue'),gp=sum('profit')
 const company=profile.unnamed?'':profile.business_name?.trim()
 const go=t=>{if(orderLink){setOrderLink(null);const url=new URL(window.location.href);['view','order','action'].forEach(key=>url.searchParams.delete(key));window.history.replaceState(window.history.state,'',url)}setTab(t);if(t==='orders')loadOrders();window.scrollTo(0,0)}
 const links=[['home','Overview',LayoutDashboard],['catalog','Shop Beverages',ShoppingBag],['orders','My Orders',Truck],['picks','For You',Sparkles],['money','Sales & Margins',ChartNoAxesCombined],['support','Customer Support',Headphones],['settings','Account Settings',Settings],['samples','Request Samples',PackageOpen],['cart','Cart ('+caseCount+')',ShoppingCart]]
 const trend=<article className="pc"><div className="pr"><h3>Purchased Units By Product</h3><button onClick={()=>go('money')}>Adjust margins ↗</button></div>
 {rows.length===0&&<p>Delivered orders with case costs will appear here.</p>}
 {[...rows].sort((a,b)=>b.units-a.units).map(p=><div className="barline" key={p.id}><div className="pr"><strong>{label(p)}</strong><b>{p.units} units</b></div><div className="track"><div style={{width:100*p.units/units+'%'}}/></div><small>{pct(p.units/units)} of purchases · {usd(p.profit)} estimated gross profit</small></div>)}</article>
 function order(o){const linked=tab==='orders'&&orderLink?.id===o.id;return <article key={o.id} className="pc"><div className="pr">{tab!=='orders'&&<strong>#{o.id.slice(0,8)}</strong>}<b className="tag">{o.order_status==='new'&&(o.accepted_at||o.confirmed_delivery_date)?'Confirmed':o.order_status}</b></div>
 <p className="order-meta">Ordered {date(o.created_at)} · {o.requires_quote?'Quote requested':o.subtotal==null?'Pending':usd(Math.round(o.subtotal*100))}</p>
 {(o.order_items||[]).map((l,i)=><div className="order-product" key={i}>{l.quantity_cases} × {label(products.find(p=>p.id===l.product_id)||l.products||{})||'Product unavailable'}</div>)}
 <p className="order-delivery"><Truck size={16}/> {deliveryLabel(o)}</p>
 <Manifest stops={o.xm_order_stops?.stops} items={o.order_items}/><Invoice o={o}/>{tab==='orders'&&<OrderResults o={o} rows={rows}/>}<OrderHelp {...{o,tickets,demo,now}} initialAction={linked?orderLink.action:null}/>{linked&&<button type="button" onClick={()=>go('support')}>Contact customer support</button>}</article>}
 return <section className="partner">
 <PartnerMenu {...{links,tab,go,demo}}/>
 {['catalog','cart'].includes(tab)&&<Destinations plan={plan} settings={()=>go('settings')}/>}
 {tab==='settings'&&settings}
 {(tab==='support'||tab==='samples')&&<Support key={tab} sample={tab==='samples'} preview={demo} tickets={tickets} profile={profile} products={products} orders={own}/>}
 {['home','money','orders','picks'].includes(tab)&&<>
 <div className="pr heading">
  <div style={{minWidth:0,overflowWrap:'anywhere'}}>
   <small>{tab!=='home'&&company&&company+' · '}Partner portal</small>
   <h1>{{home:company?company+' Business Overview':'Business Overview',money:'Sales & Margins',orders:'My Orders',picks:'Recommended For You'}[tab]}</h1>
  </div>
  {tab==='home'?<div className="shop-actions"><button className="partner-shop" type="button" onClick={()=>go('catalog')}><ShoppingBag size={20} aria-hidden="true"/>Shop Beverages <ArrowUpRight size={17} aria-hidden="true"/></button><ReorderLast {...{own,reorder,loading}}/></div>:<button className="action" onClick={()=>go('catalog')}>Shop Beverages <ArrowUpRight size={16}/></button>}</div>
 {tab==='home'&&<QuickStart {...{profile,own,go,now,tickets,demo,failed}}/>}
 {tab==='home'&&profile.missing?.some(x=>x!=='Phone (optional)')&&<article className="pc"><div className="pr"><strong>Complete your business profile</strong><button onClick={()=>go('settings')}>Update Account Settings ↗</button></div><p>Missing · {profile.missing.join(', ')}</p></article>}
 {['home','money'].includes(tab)&&<><div className="pk">{[['Est. Sales Revenue',usd(rev)],['Est. Gross Profit',usd(gp)],['Est. Gross Margin',pct(rev?gp/rev:null)],['Units Purchased',units]].map(([t,v])=><article className="pc" key={t}><small>{t}</small><strong>{v}</strong></article>)}</div>
 <p className="note">Estimated full sell-through · Delivered or completed purchases only{tracked.length<rows.length?' · Missing margins':''}{skipped?' · '+skipped+' lines missing cost or pack size':''}</p></>}
 {tab==='home'&&<><div className="pgrid"><div>{trend}</div><div className="latest-order"><div className="pr"><h3>Latest Order</h3><button onClick={()=>go('orders')}>View all ↗</button></div>{own[0]?order(own[0]):<p>No orders yet.</p>}</div></div>
 <div className="pr heading"><h3>Ideas For Your Next Order</h3><button onClick={()=>go('picks')}>See suggestions ↗</button></div></>}
 {tab==='orders'&&<><button onClick={loadOrders}>Refresh orders</button>{orderLink&&!loading&&!failed&&!own.some(o=>o.id===orderLink.id)&&<p role="status">This order is not available in your account. <button type="button" onClick={()=>go('support')}>Contact customer support</button></p>}<div className="order-folds">{prioritizeOrder(own,orderLink?.id).map(o=><details key={o.id} open={orderLink?.id===o.id?true:undefined}>
  <summary><strong>Order #{o.id.slice(0,8)}{o.created_at && ` · ${date(o.created_at)}`}</strong><ChevronDown size={18} aria-hidden="true"/></summary>
  {order(o)}
 </details>)}</div>{!own.length&&<p>No orders yet.</p>}</>}
 {tab==='money'&&<>
 <article className="pc defaults pr"><label>Default margin (%)<input aria-label="Default target margin" type="number" min="0" max="99.99" step="0.01" placeholder="e.g. 40" value={prefs.margin} onChange={e=>update({...prefs,margin:e.target.value})}/></label><small role="status">{saved||'Saved only on this browser'}</small><details><summary>How Pricing Works</summary>
 <p>Margins: 0–99.99% · Product overrides brand, then default.</p>
 <p>Compare quantity discounts by brand and case size. Tier previews leave your cart and purchase history unchanged.</p></details></article>
 {targetGroups.length>0&&<><details className="pc defaults" style={{marginTop:8}}><summary>Brand Margins · {targetGroups.length} brands</summary>
 <p className="note">Blank fields use the default.</p>
 <div className="pr">{targetGroups.map(({name,items})=>{
 const key=brandKey(items[0].brand)
 return <label key={key}>{name} (%)<input aria-label={name+' saved brand margin'} type="number" min="0" max="99.99" step="0.01" placeholder={prefs.margin||'Default'} value={prefs.brandMargins?.[key]??''} onChange={e=>update({...prefs,brandMargins:{...prefs.brandMargins,[key]:e.target.value}})}/></label>
 })}</div></details>
 </>}
 <PurchaseCharts rows={rows}/>
 <div className="pr heading"><h3>Target Margins</h3>
 <select aria-label="Filter target margins by brand" value={filterBrand} onChange={e=>setFilterBrand(e.target.value)}><option value="">All Brands</option>{targetGroups.map(({name})=><option key={name}>{name}</option>)}</select></div>
 <p className="note">Choose a case range to preview pricing per case. Estimates assume full sell-through.</p>
 <div className="pgrid">{targetGroups.filter(g=>!filterBrand||g.name===filterBrand).flatMap(g=>g.items).map(p=>{
 const ranges=tiersFor(p)
 const quantity=previewCases[p.id]||1
 const selectCases=n=>setPreviewCases(prev=>({...prev,[p.id]:n}))
 const bands=ranges.map(([low,high],i)=>{
  const prices=Array.from({length:high-low+1},(_,offset)=>{
   const value=Number(priceFor(p,i+1,low+offset))
   return Number.isFinite(value)&&value>0?Math.round(value*100):null
  })
  const valid=prices.filter(price=>price!=null)
  const min=Math.min(...valid),max=Math.max(...valid)
  return {low,high,prices,first:low+prices.findIndex(price=>price!=null),
   display:!valid.length?'Unavailable':min===max?usd(min):'From '+usd(min)}
 })
 const selected=bands.find(b=>quantity>=b.low&&quantity<=b.high)||bands[0]
 const count=selected.prices[quantity-selected.low]!=null?quantity:selected.first
 const cost=selected.prices[count-selected.low]
 const c=caseTarget(p,cost/100,prefs)
 const base=caseTarget(p,bands[0].prices[0]/100,prefs)
 return <article key={p.id} className="pc caseTarget">
 <div className="pr"><div><small>{p.brand} · {p.units_per_case||'—'} units per case</small><h3>{label(p)}</h3></div>
 <label>Target Margin (%)<input type="number" aria-label={label(p)+' target margin'} min="0" max="99.99" step="0.01" placeholder={String(c.inherited??'')||'Default'} value={prefs.entries[p.id]?.margin??''} onChange={e=>edit(p.id,'margin',e.target.value)}/></label></div>
 <div className="qdBands" role="group" aria-label={label(p)+' case pricing'}>
 {bands.map(b=><button type="button" key={b.low} aria-pressed={b===selected} disabled={b.first<b.low} onClick={()=>selectCases(b.first)}>
 <span>{b.low}–{b.high} cases</span><strong>{b.display}</strong>
 </button>)}
 </div>
 {new Set(selected.prices).size>1&&<label className="qdCount">Cases at this tier
 <select value={count} onChange={e=>selectCases(Number(e.target.value))}>
 {selected.prices.map((price,i)=><option key={i} value={selected.low+i} disabled={price==null}>{selected.low+i} · {usd(price)} / case</option>)}
 </select></label>}
 {c.shelf==null?<p>{c.available?'Enter a margin from 0% to under 100%.':'Case size or pricing unavailable.'}</p>:
 <div aria-live="polite"><div className="caseFigures">{[['Selling Price / Unit',c.shelf],['Revenue / Case',c.revenue],['Gross Profit / Case',c.profit]].map(([title,n])=><div key={title}><small>{title}</small><strong>{usd(n)}</strong></div>)}</div>
 {base.shelf!=null&&<div className="qdCompare">
 <span>Margin at {usd(base.shelf)} / unit <b>{count>1&&<>{pct(base.profit/base.revenue)} → </>}{pct((base.revenue-cost)/base.revenue)}</b></span>
 <span>Selling price change vs. 1 case <b>{c.shelf>base.shelf?'+':''}{usd(c.shelf-base.shelf)}</b></span>
 </div>}</div>}
 </article>})}</div>{!targetGroups.length&&<p>No active products available.</p>}</>}
 {['home','picks'].includes(tab)&&<><div className="pgrid">{picks.map(({a,match:p,kind})=><article key={p.id} className="pc"><small>{kind} · {p.brand}</small><h3>{label(p)}</h3>
 <p>{a.repeats} orders of {label(a)}</p>
 <button className="action" disabled={!!cart[p.id]} onClick={()=>{setQty(p.id,1);mention(label(p)+' added to cart.')}}>{cart[p.id]?'In cart':'Add one case'}</button></article>)}</div>
 <p role="status">{added}</p>{!picks.length&&<p className="note">No qualifying suggestions yet.</p>}</>}
 </>}</section>
}

function PartnerMenu({links,tab,go,demo}){
 const strip=React.useRef(null)
 function reveal(button){
  const row=strip.current
  if(!button||!row)return
  const box=button.getBoundingClientRect(), bounds=row.getBoundingClientRect()
  if(box.left<bounds.left||box.right>bounds.right)
   row.scrollLeft+=box.left-bounds.left-(bounds.width-box.width)/2
 }
 React.useLayoutEffect(()=>{
  const update=()=>reveal(strip.current?.querySelector('[aria-current]'))
  update()
  const observer=new ResizeObserver(update)
  observer.observe(strip.current)
  return ()=>observer.disconnect()
 },[tab])
 function item([id,title,Icon]){
  return <button key={id} type="button" aria-current={tab===id?'page':undefined}
   onClick={()=>go(id)} onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))reveal(e.currentTarget)}}>
   <Icon size={18} aria-hidden="true"/>{title}
  </button>
 }
 return <nav aria-label="Partner sections" className={'shop-menu'+(demo?' in-preview':'')}>
  <label className="shop-dropdown">
   <Menu size={18} aria-hidden="true"/>
   <select aria-label="Partner menu" value={tab==='cart'?'':tab} onChange={e=>go(e.target.value)}>
    <option value="" disabled>Menu</option>
    {links.filter(([id])=>id!=='cart').map(([id,title])=><option key={id} value={id}>{title}</option>)}
   </select>
   <ChevronDown size={17} aria-hidden="true"/>
  </label>
  <div className="shop-strip" ref={strip}>{links.filter(([id])=>id!=='cart').map(item)}</div>
  {links.filter(([id])=>id==='cart').map(item)}
  <style>{`
   .partner nav.shop-menu{
    position:sticky;top:0;z-index:5;display:flex;gap:0;overflow:hidden;
    background:var(--paper);border-bottom:1px solid var(--edge);
    padding:0;height:66px;
   }
   /* Let the bar stick within the entire shell, including catalog and checkout. */
   .partner:has(> nav.shop-menu:not(.in-preview)){display:contents}
   .partner nav.shop-menu:not(.in-preview){
    box-shadow:0 0 0 100vw var(--paper);clip-path:inset(0 -100vw);
   }
   @media(max-width:850px){
    .partner nav.shop-menu:not(.in-preview){margin-inline:-16px}
   }
   .partner nav.shop-menu.in-preview{position:relative;inset:auto;margin:12px 0;border-radius:10px}
   .shop-menu .shop-strip{display:flex;flex:1;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none}
   .shop-menu .shop-strip::-webkit-scrollbar{display:none}
   .partner nav.shop-menu button{
    flex:1 0 auto;flex-direction:column;align-items:center;justify-content:center;
    height:65px;padding:4px 11px 0;gap:5px;white-space:nowrap;
    font:600 13px/1.25 var(--bodyfont);color:var(--quiet);border:0;
    border-bottom:3px solid transparent;background:transparent;
   }
   .partner nav.shop-menu > button{flex:0 0 auto;min-width:78px;padding-inline:16px;border-left:1px solid var(--edge)}
   .partner nav.shop-menu button:hover{background:var(--soft);color:var(--ink2)}
   .partner nav.shop-menu button[aria-current]{background:var(--soft);color:var(--accent2);border-bottom-color:currentColor}
   .partner nav.shop-menu button:focus-visible{outline:2px solid var(--accent2);outline-offset:-3px}
   .shop-menu .shop-dropdown{display:none}
   @media(max-width:760px){
    .partner nav.shop-menu{height:56px}
    .shop-menu .shop-strip{display:none}
    .shop-menu .shop-dropdown{
     display:flex;align-items:center;position:relative;min-width:0;flex:1;
     color:var(--ink2);gap:0;
    }
    .shop-menu .shop-dropdown svg{position:absolute;left:15px;pointer-events:none}
    .shop-menu .shop-dropdown svg:last-child{left:auto;right:12px}
    .partner nav.shop-menu .shop-dropdown select{
     appearance:none;display:block;width:100%;min-width:0;height:55px;
     font:600 16px var(--bodyfont);padding:0 34px 0 44px;cursor:pointer;
     text-overflow:ellipsis;color:var(--ink2);background:var(--paper);border:0;border-radius:0;
    }
    .shop-menu .shop-dropdown select:focus-visible{outline:2px solid var(--accent2);outline-offset:-3px}
    .partner nav.shop-menu > button{height:55px;flex-direction:row;padding:3px 12px 0;gap:6px}
   }
  `}</style>
 </nav>
}
