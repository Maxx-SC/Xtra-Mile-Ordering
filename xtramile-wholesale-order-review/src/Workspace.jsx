import React,{useState} from 'react'
import {LayoutDashboard,ChartNoAxesCombined,ShoppingBag,Users,Package,ChartColumn,ArrowUpRight,ChevronRight,Clock3,CircleAlert,Sprout,Search,ArrowRight,RotateCw} from 'lucide-react'
import {opportunities,queues} from './opportunities.js'
import History,{useReport} from './History.jsx'
import Catalog from './Catalog.jsx'
import './workspace.css'
const pages=['Overview','Sales','Orders','Accounts','Catalog','Reports']
const icons=[LayoutDashboard,ChartNoAxesCombined,ShoppingBag,Users,Package,ChartColumn]
const statusIcons=[CircleAlert,Clock3,Sprout]
const money=(v,exact=false)=>v==null?'—':(v/100).toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:exact?2:0,maximumFractionDigits:exact?2:0})
const month=s=>/^\d{4}-\d\d$/.test(s)?new Date(s+'-01T12:00:00Z').toLocaleString('en-US',{month:'short'}):s
const pct=r=>r?.covered>0&&r.gp!=null?(100*r.gp/r.covered).toFixed(1)+'%':'—'
function Trends({data}){
 const [period,set]=useState('Monthly'),[hover,focus]=useState(null)
 const rows=data.Period.filter(r=>r.type===period&&r.revenue!=null).sort((a,b)=>a.name.localeCompare(b.name)).slice(-6)
 const max=Math.max(100,...rows.flatMap(r=>[r.revenue,r.gp??0])),min=Math.min(0,...rows.map(r=>r.gp??0)),y=n=>176-(n-min)/(max-min)*150
 const x=i=>78+i*510/Math.max(1,rows.length-1)
 const selected=rows[hover??rows.length-1]
 return <article className="card trend"><div className="row"><h3>Sales performance</h3><select aria-label="Trend interval" value={period} onChange={e=>{set(e.target.value);focus(null)}}>{['Monthly','Weekly','Quarterly'].map(k=><option key={k}>{k}</option>)}</select></div>
 {selected?<><div className="legend"><span>{selected.name}</span><b>Revenue {money(selected.revenue)}</b><b>Mapped profit {money(selected.gp)}</b></div>
 <svg className="plot" viewBox="0 0 640 224" role="group" aria-label="Revenue and mapped gross profit by period">
 {[0,1,2,3,4].map(i=>{const v=min+(max-min)*i/4;return <g key={i}><text x="0" y={y(v)+4}>{Math.abs(v)>=100000?'$'+(v/100000).toFixed(1)+'k':money(v)}</text><line x1="50" x2="635" y1={y(v)} y2={y(v)} stroke="var(--vizgrid)"/></g>})}
 {rows.map((r,i)=><g key={r.name} tabIndex="0" role="button" aria-label={r.name+' revenue '+money(r.revenue,true)+' mapped profit '+money(r.gp,true)} onMouseEnter={()=>focus(i)} onClick={()=>focus(i)} onFocus={()=>focus(i)} onKeyDown={e=>{if(e.key==='Enter')focus(i)}}><title>{r.name} · {money(r.revenue,true)} / {money(r.gp,true)}</title>
 <rect x={x(i)-33} y="8" width="74" height="208" fill={selected===r?'var(--vizhover)':'transparent'} rx="8"/>
 {['revenue','gp'].map((k,j)=>r[k]!=null&&<rect key={k} x={x(i)-21+j*23} width="19" y={Math.min(y(0),y(r[k]))} height={Math.abs(y(0)-y(r[k]))} rx="4" fill={j?'var(--viz2)':'var(--viz1)'}/>)}
 <text x={x(i)} y="205" textAnchor="middle">{period==='Weekly'?r.name.slice(5):month(r.name)}</text></g>)}</svg></>:<p>No periods available.</p>}</article>
}
const palette=['var(--viz1)','var(--viz2)','var(--viz3)','var(--viz4)','var(--viz5)']
function Mix({data}){
 const brand=data.Brand.filter(r=>r.revenue>0).sort((a,b)=>b.revenue-a.revenue),sum=brand.reduce((a,r)=>a+r.revenue,0)
 const list=brand.slice(0,4)
 if(brand.length>4)list.push({name:'Other',revenue:brand.slice(4).reduce((a,r)=>a+r.revenue,0)})
 let end=0
 const bg=list.map((r,i)=>{const start=end;end+=100*r.revenue/sum;return palette[i]+' '+start+'% '+end+'%'}).join(',')
 return <article className="card"><h3>Revenue by brand</h3><p>Lifetime · positive sales</p>
 {sum>0&&<div className="mix"><div className="ring" style={{background:'conic-gradient('+bg+')'}}><div><strong>{brand.length}</strong>brands</div></div>
 <div>{list.map((r,i)=><div className="brandrow" key={i} title={money(r.revenue,true)}><i style={{background:palette[i]}}/>{r.name}<b>{(100*r.revenue/sum).toFixed(1)}%</b></div>)}</div></div>}</article>
}
function Sales({groups,index,setIndex}){
 const [q,search]=useState(''),[id,pick]=useState(0),[scope,limit]=useState('Priority')
 const rows=groups[index].filter(r=>index!==0||scope==='All accounts'||(scope==='Past due'?r.overdue>0:r.na||r.overdue>0)).filter(r=>[r.name,r.city,r.brands,r.offer,r.reason].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const r=rows[id]||rows[0]
 return <><div className="queuegrid">{queues.map((title,i)=>{const Icon=statusIcons[i];return <button className={'queue q'+i} key={title} aria-pressed={index===i} onClick={()=>{setIndex(i);pick(0);search('')}}><Icon size={20}/>{title}<strong>{groups[i].length}</strong></button>})}</div>
 <p>{['Overdue balances come first, followed by first orders, inactive accounts and product fit checks.','Non-alcoholic accounts due within three days or past their expected date. Confirm shelf levels first.','Buyers from 7–90 days ago with a flavor or product absent from matched purchases. Suggestions can overlap with reorders.'][index]}</p>
 <div className="salesgrid"><article className="card"><div className="searchline"><Search size={17}/><input type="search" aria-label="Search sales accounts" placeholder="Search account, city or product" value={q} onChange={e=>{search(e.target.value);pick(0)}}/></div>
 <div className="row listhead"><b>{rows.length} of {groups[index].length} {groups[index].length===1?'account':'accounts'}</b>{index===0&&<select aria-label="Attention filter" value={scope} onChange={e=>{limit(e.target.value);pick(0)}}><option value="Priority">NA + past due</option><option>Past due</option><option>All accounts</option></select>}</div>
 <div className="queueitems">{rows.map((a,i)=><button className="accountrow" aria-pressed={a===r} key={i} onClick={()=>pick(i)}><span><b>{a.name}</b><small>{a.city||'City unavailable'} · {a.reason}</small></span><span>{index===2?a.offer:index===1?'Est. '+money(a.estimate):''}</span><ChevronRight size={16}/></button>)}
 {!r&&<p>No matching accounts in this list.</p>}</div></article>
 {r&&<article className="card detail" aria-live="polite"><small>ACCOUNT DETAILS</small><h3>{r.name}</h3><p>{r.city} · {r.reason}</p>
 <dl>{[['Last purchase',r.last],['Typical interval',r.interval?r.interval+' days':null],['Expected reorder',r.expected],['Estimated order',money(r.estimate,true)],['Past due',money(r.overdue,true)]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}</dl>
 <b>Purchase history</b><p>{r.brands||'No brand history'}{r.lastItem?' · Latest item: '+r.lastItem:''}</p><aside><b>Next step</b><p>{r.action}</p>{index===1&&r.offer&&<p>Optional sample · {r.offer}</p>}</aside></article>}</div></>
}
export default function Workspace({orders,children,refresh,accounts}){
 const [page,go]=useState(0),[index,setIndex]=useState(0)
 const report=useReport(),{data,state,load}=report
 const groups=React.useMemo(()=>opportunities(data),[data])
 const total=data?.Period.find(r=>r.type==='Lifetime')
 const overdue=data?.invoices?.filter(r=>r.days>0)
 function navigate(n){go(n);window.scrollTo({top:0,behavior:'instant'})}
 function sales(i){setIndex(i);navigate(1)}
 return <section className="xm desk">
 <nav aria-label="Admin sections">{pages.map((label,i)=>{const Icon=icons[i];return <button key={label} aria-current={i===page?'page':undefined} onClick={()=>navigate(i)}><Icon size={17}/>{label}</button>})}</nav>
 <div className="row title"><div><h2>{['Business overview','Sales priorities','Wholesale orders','Retailer accounts','Catalog & pricing','Sales reports'][page]}</h2><p>{[0,1,5].includes(page)?(data?state+' · '+data.generated:state||'Connect your BI workbook or open a snapshot.'):[null,null,orders.length+' recent orders',accounts.length+' retailer records','Product listings and case prices'][page]}</p></div>
 {[0,1,5].includes(page)&&load&&<div className="tools"><label>Open snapshot<input hidden type="file" accept=".json" onChange={e=>{if(e.target.files[0])load(e.target.files[0]);e.target.value=''}}/></label><button disabled={state==='Loading…'} onClick={()=>load()}><RotateCw size={15}/>Refresh BI</button></div>}
 {(page===2||page===3)&&<button className="plain" onClick={refresh}><RotateCw size={15}/>Refresh</button>}</div>
 {!data&&[0,1,5].includes(page)&&<article className="card"><h3>Sales data unavailable</h3><p>Refresh BI or open a private report snapshot. Orders, accounts and catalog remain available.</p></article>}
 {page===0&&total&&<>
 <div className="metrics">{[['Lifetime revenue',money(total.revenue),'Merchandise sales'],['Mapped gross profit',money(total.gp),'After known product costs'],['Gross margin',pct(total),'Cost-mapped revenue only'],['Overdue balance',money(overdue?.reduce((a,r)=>a+r.balance,0)),overdue?overdue.length+' overdue invoice'+(overdue.length===1?'':'s'):'No aging data']].map(([k,v,sub],i)=><article key={k} className="card metric"><span>{k}</span><strong title={i<2?money(i?total.gp:total.revenue,true):undefined}>{v}</strong><small>{sub}</small></article>)}</div>
 <div className="graphs"><Trends data={data}/><Mix data={data}/></div>
 <div className="row sub"><h3>Sales priorities</h3><button className="link" onClick={()=>sales(0)}>Open sales <ArrowRight size={16}/></button></div>
 <div className="queuegrid">{queues.map((label,i)=>{const Icon=statusIcons[i];return <button className={'queue q'+i} key={label} onClick={()=>sales(i)}><Icon size={19}/><span>{label}<small>{groups[i][0]?.name||'No current matches'}</small></span><strong>{groups[i].length}</strong><ArrowUpRight size={16}/></button>})}</div>
 </>}
 {page===1&&data&&<Sales groups={groups} index={index} setIndex={setIndex}/>}
 {page===2&&<div className="card">{children[0]}</div>}
 {page===3&&<div className="card">{children[1]}</div>}
 {page===4&&<Catalog accounts={accounts}/>}
 {page===5&&data&&<History data={data}/>}
 </section>
}
