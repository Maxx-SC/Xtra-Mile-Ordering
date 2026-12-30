import MobileFold from './MobileFold.jsx'
import QuickReview from './QuickReview.jsx'
import Notifications from './Notifications.jsx'
import {inbox} from './notifications.js'
import {Bell,Calculator,CalendarDays} from 'lucide-react'
import SalesWeek,{activeDetails,useActiveCatalog} from './SalesWeek.jsx'
import {supabase} from './main.jsx'
import {day} from './insights.js'
import {usePriorities,Filters,Action,matchesSalesStage} from './Priorities.jsx'
import Routes from './Routes.jsx'
import {Menu,Store,Truck,ChevronDown,Check} from 'lucide-react'
import Support,{useTickets,supportStart} from './Support.jsx'
import Campaigns from './Campaigns.jsx'
import React,{useState} from 'react'
import {Headphones,MessageSquare,Mail,LayoutDashboard,ChartNoAxesCombined,ShoppingBag,Users,Package,ChartColumn,ArrowUpRight,ChevronRight,Clock3,CircleAlert,Sprout,Search,ArrowRight,RotateCw} from 'lucide-react'
import {queues} from './opportunities.js'
import History,{useReport} from './History.jsx'
import Catalog,{UnitEconomics} from './Catalog.jsx'
import './workspace.css'
import SquareDirectory from './SquareDirectory.jsx'
const pages=['Overview','Sales','Orders','Accounts','Catalog','Reports','Marketing & Outreach','Support & Samples','Delivery Routes','Partner Ordering','Notifications','Account Approval','Unit Economics']
const icons=[LayoutDashboard,ChartNoAxesCombined,ShoppingBag,Users,Package,ChartColumn,Mail,Headphones,Truck,Store,Bell,null,Calculator]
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
 return <article className="card trend"><div className="row"><h3>Sales Performance</h3><select aria-label="Trend interval" value={period} onChange={e=>{set(e.target.value);focus(null)}}>{['Monthly','Weekly','Quarterly'].map(k=><option key={k}>{k}</option>)}</select></div>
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
 return <article className="card"><h3>Revenue by Brand</h3><p>Lifetime · positive sales</p>
 {sum>0&&<div className="mix"><div className="ring" style={{background:'conic-gradient('+bg+')'}}><div><strong>{brand.length}</strong>brands</div></div>
 <div>{list.map((r,i)=><div className="brandrow" key={i} title={money(r.revenue,true)}><i style={{background:palette[i]}}/>{r.name}<b>{(100*r.revenue/sum).toFixed(1)}%</b></div>)}</div></div>}</article>
}
function attentionSwipe(start,end){
 if(!start||!end)return 0
 const dx=end.clientX-start.clientX,dy=end.clientY-start.clientY
 return Math.abs(dx)>=52&&Math.abs(dx)>1.4*Math.abs(dy)?(dx<0?1:-1):0
}
const attentionMobileCss=`
 .desk .attention-mobile,.desk .attention-toggle{display:none}
 @media(min-width:801px){
  .desk .attention-queue>.detail{grid-area:1/2}
  .desk .attention-queue>.attention-list{grid-area:1/1}
 }
 .desk .attention-account-panel .attention-action-form{display:grid;gap:12px;margin-top:18px}
 @media(max-width:800px){
  .desk .attention-toggle{display:flex;width:100%;justify-content:space-between;align-items:center;text-align:left;gap:8px;min-height:44px;padding:10px 12px}
  .desk .attention-controls:not([data-expanded="true"]){display:none}
  .desk .attention-controls[data-expanded="true"]{margin-top:12px}
  .desk .attention-mobile{display:grid;gap:5px;position:sticky;top:0;z-index:3;margin:-8px 0 7px;padding:5px 0 8px;background:var(--paper);border-bottom:1px solid var(--edge)}
  body:has(.themebar) .desk .attention-mobile{top:46px}
  .desk .attention-header{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px}
  .desk .attention-mobile .attention-review-buttons{grid-template-columns:repeat(2,44px);gap:4px}
  .desk .attention-mobile .attention-review-buttons button{padding:0;display:grid;place-items:center}
  .desk .attention-mobile-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
  .desk .attention-mobile-actions button{font-size:13px;padding:7px 4px;min-height:44px;white-space:normal}
  .desk .attention-mobile-actions button[aria-expanded="true"]{box-shadow:inset 0 0 0 2px var(--accent2,#3478ef)}
  .desk[data-attention-view="true"]>.title p{display:none}
  .desk[data-attention-view="true"]>.title{margin:7px 0 9px;gap:5px}
  .desk[data-attention-view="true"]>.title h2{font-size:18px;line-height:1.15;margin:0}
  .desk[data-attention-view="true"]>.title .tools button{min-height:35px;padding:5px 7px;font-size:12px}
  .desk[data-attention-view="true"] nav.sales-source-tabs{position:static;margin-bottom:8px;gap:5px}
  .desk[data-attention-view="true"] .sales-source-tabs button{min-height:42px;font-size:12px;padding:5px}
  .desk .attention-tabs{grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:0 0 6px}
  .desk .attention-tabs .queue{min-height:44px;padding:5px;font-size:12px;gap:4px;line-height:1.2}
  .desk .attention-tabs .queue svg{display:none}
  .desk .attention-tabs .queue strong{font-size:16px}
  .desk .attention-mobile .attention-swipe{padding:2px 0}
  .desk .attention-queue{gap:8px}
  .desk .attention-queue .queueitems{max-height:165px}
  .desk .attention-account-panel .attention-action-form[data-panel]:not([data-panel="next"]),
  .desk .attention-account-options[data-panel]:not([data-panel="account"]),
  .desk .attention-account-options[data-panel] .mobile-fold-heading,
  .desk .attention-account-options[data-panel] .mobile-fold-desktop{display:none}
  .desk .attention-account-options[data-panel="account"] .mobile-fold-body{display:block;padding-top:0}
  .desk .attention-queue .attention-account-panel .attention-action-form{gap:7px;margin-top:0}
  .desk .attention-queue .attention-submit{display:flex;flex-wrap:wrap;gap:5px;margin:0}
  .desk .attention-queue .detail .attention-submit button{flex:1 1 92px;min-width:0;width:auto;min-height:44px;padding:6px 4px;font-size:13px;white-space:normal}
  .desk .attention-queue .attention-action-form>label{margin:0}
  .desk .attention-guidance{padding:0;margin:0}
  .desk .attention-action-form .attention-notes .mobile-fold{margin:3px 0}
  .desk .attention-swipe{touch-action:pan-y pinch-zoom;padding:8px 0;overflow-wrap:anywhere;user-select:none;-webkit-user-select:none}
  .desk .attention-swipe h3{margin:0;font-size:17px;line-height:1.18}
  .desk .attention-hint{color:var(--quiet);font-size:13px}
  .desk .attention-review-buttons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .desk .attention-review-buttons button{min-width:0;min-height:44px}
  .desk .attention-desk-heading{display:none}
  .desk .attention-queue .detail dl{grid-template-columns:repeat(2,minmax(0,1fr))}
 }
`
const followupDate=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const followupClock=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'})
const followupSync=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',timeZone:'America/New_York'})
const salesTabs=[[3,'Route Calendar'],[-1,'Sales Follow-Ups'],[1,'Expected Reorders'],[0,'Account Review']]
const salesSplitCss=`
 .desk .sales-source-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:16px}
 .desk .sales-source-tabs button{min-height:44px;white-space:normal;padding:9px 8px}
 .desk .sales-source-tabs button[aria-pressed="true"]{border-color:var(--accent2);color:var(--accent2);font-weight:700;background:var(--soft)}
 .desk .sales-followups{min-width:0;overflow-wrap:anywhere}
 .desk .sales-followups :is(a,button,summary){min-height:44px}
 .desk .sales-followups a,.desk .sales-followups summary{display:inline-flex;align-items:center;cursor:pointer}
 .desk .sales-followups .followup-days{margin:14px 0}
 .desk .sales-followups .followup-day{padding:12px 0;border-top:1px solid var(--edge)}
 .desk .sales-followups .followup-day h4{margin:0 0 8px}
 .desk .followup-day ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
 .desk .followup-day li{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;border:1px solid var(--edge);border-radius:8px;padding:6px 12px}
 .desk .followup-day li small{display:block;color:var(--quiet)}
 .desk .sales-mobile-nav{display:none}
 @media(max-width:800px){
  .desk nav.sales-source-tabs,.desk .sales-desktop-refresh{display:none}
  .desk .sales-mobile-nav{display:flex;align-items:center;gap:8px;margin:0 0 12px;min-width:0}
  .desk .sales-mobile-nav select{flex:1;min-width:0;width:100%;min-height:44px;font:700 16px/1.2 var(--bodyfont);padding:8px 12px;color:var(--ink2);background:var(--soft);border:1px solid var(--edge);border-radius:var(--corner,9px)}
  .desk .sales-mobile-nav button{flex:0 0 44px;width:44px;min-height:44px;padding:0;display:grid;place-items:center;border:1px solid var(--edge);border-radius:var(--corner,9px);background:var(--paper);color:var(--ink2)}
  .desk .sales-mobile-nav button:disabled{opacity:.5}
  .desk .sales-mobile-nav :is(button,select):focus-visible{outline:2px solid var(--accent2);outline-offset:2px}
 }
`
function CalendarFollowUps(){
 const [feed,setFeed]=useState(null),[busy,setBusy]=useState(true),[error,fail]=useState(''),[reload,refresh]=React.useReducer(n=>n+1,0)
 React.useEffect(()=>{
  const controller=new AbortController()
  async function read(){
   setBusy(true);fail('')
   try{
    const {data:{session}}=await supabase.auth.getSession()
    if(!session)throw Error()
    const result=await fetch('/api/calendar?view=sales-followups',{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store',redirect:'error',signal:controller.signal})
    if(!result.ok)throw Error()
    const data=await result.json()
    if(!Array.isArray(data.events)||!Number.isFinite(Date.parse(data.syncedAt)))throw Error()
    if(!controller.signal.aborted)setFeed(data)
   }catch{if(!controller.signal.aborted)fail('Google Calendar follow-ups couldn’t refresh.')}
   finally{if(!controller.signal.aborted)setBusy(false)}
  }
  read()
  return ()=>controller.abort()
 },[reload])
 const today=day(Date.now()),upcoming=[],earlier=[]
 for(const e of feed?.events||[])(e.date<today?earlier:upcoming).push(e)
 const group=events=>{
  const byDate=new Map()
  for(const e of events)byDate.set(e.date,[...(byDate.get(e.date)||[]),e])
  return <div className="followup-days">{[...byDate].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=><MobileFold className="followup-day" key={date} heading="h4" defaultOpen={date===today} title={(date===today?'Today · ':'')+followupDate.format(new Date(date+'T12:00:00Z'))} summary={items.length+(items.length===1?' follow-up':' follow-ups')}>
   <ul>{items.slice().sort((a,b)=>a.time==='All day'&&b.time!=='All day'?-1:b.time==='All day'&&a.time!=='All day'?1:a.time.localeCompare(b.time)).map(e=><li key={e.id}>
    <div><strong>{e.title}</strong><small>{e.time==='All day'?e.time:followupClock.format(new Date(e.date+'T'+e.time+':00Z'))+' ET'}</small></div>
    {e.url&&<a href={e.url} target="_blank" rel="noreferrer" aria-label={'Open '+e.title+' in Google Calendar'}>Open in Calendar ↗</a>}
   </li>)}</ul>
  </MobileFold>)}</div>
 }
 return <article className="card sales-followups">
  <div className="row" style={{flexWrap:'wrap'}}><h3>Scheduled Sales Follow-Ups</h3><button type="button" disabled={busy} onClick={refresh}>Refresh List</button></div>

  <p role="status">{busy?'Loading calendar follow-ups…':error?(feed?error+' Showing the last loaded list.':error):feed?'Synced '+followupSync.format(new Date(feed.syncedAt))+' · refreshes hourly.':''}</p>
  {feed&&<><h4>Upcoming · {upcoming.length}</h4>{upcoming.length?group(upcoming):<p>No scheduled sales follow-ups in the next 30 days.</p>}
   {!!earlier.length&&<details><summary>Earlier Calendar Entries · {earlier.length}</summary>{group(earlier)}</details>}
  </>}
 </article>
}
function SalesPlanner({model,accounts}){
 const catalog=useActiveCatalog(model.all)
 return <SalesWeek {...{model,accounts,Outreach}} keys={catalog.keys}/>
}
function Sales({model,index,setIndex,accounts}){
 const {groups,visible:all}=model
 const catalog=useActiveCatalog(all)
 const [q,search]=useState(''),[id,pick]=useState(''),[scope,limit]=useState('All Categories'),[stage,status]=useState('open')
 const rows=all[index].map(r=>{
  const details=activeDetails(r,catalog.keys)
  return index===0?{...details,caseRows:r.caseRows,brands:r.brands}:details
 }).filter(r=>matchesSalesStage(r,stage)&&(scope==='All Categories'||scope===r.category)&&[r.name,r.city,r.brands,r.offer,r.reason,r.saved?.note].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const r=rows.find(a=>a.item===id)||rows[0]
 const attention=index===0,position=r?rows.findIndex(a=>a.item===r.item):-1
 const [expanded,setExpanded]=useState(false)
 const touch=React.useRef(null),changed=React.useRef(null)
 const [panel,setPanel]=useState('next')
 const panelId=React.useId()
 const activePanel=r?.hidden&&panel==='next'?'account':panel
 const revision=r?r.item+'|'+(r.saved?.changed||''):''
 function chooseAccount(a,collapse=false){
  if(!a||a.item===r?.item){if(collapse)setExpanded(false);return}
  if(attention&&(model.busy||model.archiveControl.busy))return
  if(attention&&changed.current===revision&&!window.confirm('Leave this account without saving your changes?'))return
  changed.current=null;pick(a.item);setPanel('next')
  if(collapse)setExpanded(false)
 }
 function move(step){if(step)chooseAccount(rows[position+step])}
 function startSwipe(e){touch.current=e.touches.length===1?e.touches[0]:null}
 function endSwipe(e){const start=touch.current;touch.current=null;if(e.touches.length===0)move(attentionSwipe(start,e.changedTouches[0]))}
 if(index===1)return <ExpectedReorders {...{rows,q,search,scope,limit,stage,status,all,model,catalog,accounts}}/>
 const list=<article className={attention?"card attention-list":"card growth-list"}>
 {attention&&<button type="button" className="outline attention-toggle" aria-expanded={expanded} aria-controls="attention-account-controls" onClick={()=>setExpanded(!expanded)}><span>{expanded?'Hide account list and filters':'Find or filter accounts'}</span><span>{rows.length}</span></button>}
 <div id={attention?'attention-account-controls':undefined} className={attention?'attention-controls':undefined} data-expanded={attention?expanded:undefined}><div className="searchline"><Search size={17}/><input type="search" aria-label="Search sales accounts" placeholder="Type to search" value={q} onChange={e=>{search(e.target.value);pick(0)}}/></div>
 <Filters {...{scope,limit,stage,status,rows:all[index]}}/>
 <div className="row listhead"><b>{rows.length} matches</b><button disabled={model.busy} onClick={()=>model.sync()}>Refresh Actions</button></div><p role="status">{model.busy?'Syncing…':model.message}</p>
 {!attention?<div className="reorder-list">
  <style>{growthCss}</style>
  {rows.map(r=><GrowthAccount key={r.item} {...{r,catalog,model,accounts}}/>)}
  {!r&&<p>No matching accounts in this list.</p>}
 </div>:<div className="queueitems">{rows.map(a=>a.hidden==='inactive'?<div key={a.item} style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',padding:'8px 4px',borderBottom:'1px solid var(--line)'}}>
 <button className="accountrow" style={{flex:'1 1 170px'}} aria-pressed={a===r} onClick={()=>chooseAccount(a,attention)}><span><b>{a.name}</b><small>{a.city||'Inactive in sales'}</small></span><span/><ChevronRight size={16}/></button>
 <button type="button" disabled={model.busy||model.archiveControl.busy} style={{background:'#126344',color:'#fff',border:'1px solid #126344',borderRadius:9,padding:'12px 16px',fontWeight:700,minHeight:44,cursor:'pointer'}} onClick={()=>model.visibility(a,'inactive',true)}>Reactivate Sales</button>
 </div>:<button className="accountrow" aria-pressed={a===r} key={a.item} onClick={()=>chooseAccount(a,attention)}><span><b>{a.name}</b><small>{a.city} · {a.category} · {a.stage} {a.saved?.due} · {a.reason}</small></span><span></span><ChevronRight size={16}/></button>)}
 </div>}</div>
 {!r&&attention&&<p>{model.attentionReady?'No matching NA accounts.':'NA sales data unavailable. Refresh BI to try again.'}</p>}</article>
 return <><div className={attention?"queuegrid attention-tabs":"queuegrid"}>{[0,2].map(i=>{const title=queues[i],Icon=statusIcons[i];return <button className={'queue q'+i} key={title} aria-pressed={index===i} onClick={()=>{setIndex(i);limit('All Categories');status('open');search('');pick('');setExpanded(false)}}><Icon size={20}/>{title}<strong>{groups[i].length}</strong></button>})}</div>

 {attention&&<style>{attentionMobileCss}</style>}
 {!attention?list:<div className="salesgrid attention-queue">{r&&<article className="card detail" aria-live={attention?undefined:'polite'} onChangeCapture={attention?()=>{changed.current=revision}:undefined}>
 {attention&&<div className="attention-mobile"><div className="attention-header">
  <div className="attention-swipe" onTouchStart={startSwipe} onTouchEnd={endSwipe} onTouchCancel={()=>{touch.current=null}}>
   <div role="status" aria-live="polite"><small>Account {position+1} of {rows.length}</small><h3>{r.name}</h3></div>

  </div>
  {rows.length>1&&<div className="attention-review-buttons" role="group" aria-label="Review accounts">
   <button type="button" className="outline" aria-label="Previous account" disabled={position<=0||model.busy||model.archiveControl.busy} onClick={()=>move(-1)}><ChevronRight size={18} aria-hidden="true" style={{transform:'rotate(180deg)'}}/></button>
   <button type="button" className="outline" aria-label="Next account" disabled={position>=rows.length-1||model.busy||model.archiveControl.busy} onClick={()=>move(1)}><ChevronRight size={18} aria-hidden="true"/></button>
  </div>}
  </div>
  <div className="attention-mobile-actions" role="group" aria-label="Current account actions">
   {!r.hidden&&<button type="button" className="outline" aria-controls={panelId+'-next'} aria-expanded={activePanel==='next'} onClick={()=>setPanel(p=>p==='next'?'':'next')}>Next Step</button>}
   <button type="button" className="outline" aria-controls={panelId+'-account'} aria-expanded={activePanel==='account'} onClick={()=>setPanel(activePanel==='account'?'':'account')}>Account Actions</button>
  </div>
 </div>}
 <div className={attention?'attention-desk-heading':undefined}><small>ACCOUNT DETAILS</small><h3>{r.name}</h3></div>
 <AccountDetails {...{r,catalog,model,accounts}} attentionPanel={attention?activePanel:undefined} panelId={attention?panelId:undefined} onDateEdit={attention?()=>{changed.current=revision}:undefined}/>
 </article>}{list}</div>}</>
}
const growthCss=`
 .desk .growth-list .reorder-account{background:var(--paper);overflow-wrap:anywhere;border-color:color-mix(in srgb,var(--accent2) 36%,var(--edge))}
 .desk .growth-list .reorder-account>summary{grid-template-columns:minmax(0,1fr) 18px;background:var(--soft);color:var(--ink2);border-radius:11px;scroll-margin-top:180px}
 .desk .growth-list .reorder-account>summary small{margin-top:3px;color:var(--quiet)}
 .desk .growth-list .reorder-account[open]>summary{background:var(--accent2);color:var(--paper);border-radius:11px 11px 0 0}
 html[data-theme] .desk .growth-list .reorder-account[open]>summary small{color:inherit}
 .desk .growth-list .detail aside{background:var(--soft);color:var(--ink2)}
 .desk .growth-list .detail aside p{color:inherit}
 .desk .growth-list .detail .growth-offer{color:var(--accent2);font-weight:700}
 .desk .growth-list .listhead button{color:var(--accent2)}
 .desk .growth-list .detail :is(select,input,textarea){max-width:100%;min-width:0;font-size:16px}
`
function GrowthAccount({r,catalog,model,accounts}){
 const [visited,setVisited]=useState(false)
 return <details className="reorder-account" onToggle={e=>{if(e.currentTarget.open)setVisited(true)}}>
  <summary><span><b>{r.name}</b><small>{[r.city,r.stage==='open'?'':r.stage,r.saved?.due?'Follow-up '+r.saved.due:''].filter(Boolean).join(' · ')}</small></span><ChevronDown size={18} aria-hidden="true"/></summary>
  {visited&&<div className="reorder-account-body detail">
   {r.offer&&<div className="growth-offer">{r.offer}</div>}
   <AccountDetails {...{r,catalog,model,accounts}}/>
  </div>}
 </details>
}
function ExpectedReorders({rows,q,search,scope,limit,stage,status,all,model,catalog,accounts}){
 return <article className="card">
  <h3>Expected Reorders from BI</h3>
  <p className="muted">Forecasts · Not confirmed orders</p>
  <div className="searchline"><Search size={17}/><input type="search" aria-label="Search sales accounts" placeholder="Type to search" value={q} onChange={e=>search(e.target.value)}/></div>
  <MobileFold title="Reorder Filters" heading="h4" className="no-desktop-heading" summary={stage==='open'&&scope==='All Categories'?null:[scope,stage==='all'?'All Active Statuses':({open:'Open',planned:'Next Steps',done:'Completed',removed:'Removed',inactive:'Inactive'})[stage]].join(' · ')}>
   <Filters {...{scope,limit,stage,status,rows:all[1]}}/>
  </MobileFold>
  <div className="row listhead"><b>{rows.length} matches</b><button disabled={model.busy} onClick={()=>model.sync()}>Refresh Actions</button></div>
  <p role="status">{model.busy?'Syncing…':model.message}</p>
  <div className="reorder-list">{rows.map(r=><ReorderAccount key={r.item} {...{r,catalog,model,accounts}}/>)}</div>
  {!rows.length&&<p>No matching accounts. Try another search or filter.</p>}
 </article>
}

function ReorderAccount({r,catalog,model,accounts}){
 const [visited,setVisited]=useState(false)
 return <details className="reorder-account" onToggle={e=>{if(e.currentTarget.open)setVisited(true)}}>
  <summary><span><b>{r.name}</b><small>{[r.city,r.expected?'Expected '+r.expected:'',r.stage==='open'?'':r.stage].filter(Boolean).join(' · ')}</small></span><span>{r.estimate!=null?'Est. '+money(r.estimate):'No estimate'}</span><ChevronDown size={18} aria-hidden="true"/></summary>
  {visited&&<div className="reorder-account-body detail"><AccountDetails {...{r,catalog,model,accounts}} reorder/></div>}
 </details>
}

function AccountDetails({r,catalog,model,accounts,reorder=false,attentionPanel,panelId,onDateEdit}){
 const attention=attentionPanel!==undefined
 const detail=<><p>{[r.city,r.reason].filter(Boolean).join(' · ')}</p>
  <MobileFold title={attention?"NA Purchase Timing and Balances":"Purchase Timing and Balances"} heading="h4" className="no-desktop-heading" defaultOpen={reorder}>
   <dl>{[['Last purchase',r.last],['Typical interval',r.interval?r.interval+' days':null],['Expected reorder',r.expected],['Estimated order',money(r.estimate,true)],['Past Due',money(r.overdue,true)]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'—'}</dd></div>)}</dl>
  </MobileFold>
  <MobileFold title="Purchase History" heading="h4" className="no-desktop-heading">{catalog.status?<p role="status">{catalog.status}</p>:<PurchaseHistory r={r} attention={attention}/>}</MobileFold>
 </>
 const form=<Action key={JSON.stringify([r.item,r.saved?.changed])} {...{r,model,Outreach,accounts,reorder}} mobilePanel={attentionPanel} panelId={panelId} onDateEdit={onDateEdit}/>
 const suggestion=<aside><b>Next Step</b><p>{r.action}</p>{reorder&&r.offer&&<p>Optional sample · {r.offer}</p>}</aside>
 if(attention)return <>
  <div className="attention-account-panel">{form}</div>
  <MobileFold title="Account Details" heading="h4" className="no-desktop-heading attention-info" defaultOpen={false}>{detail}</MobileFold>
 </>
 return <>{detail}{suggestion}{form}</>
}

function BuyerContact({buyer,account,preview,saved,store}){
 const [open,toggle]=useState(false),[status,notify]=useState('')
 const phone=String(buyer?.phone||'').trim(),name=buyer?.contact_name?.trim()
 const digits=phone.replace(/[ ().-]/g,'')
 const mobile=/^(?:\+?1)?[2-9]\d{2}[2-9]\d{6}$/.test(digits)?'+1'+digits.slice(-10):''
 const message=saved??(`Hi ${name?.split(/\s+/)[0]||'there'}, it’s Maxx with Xtra-Mile. Does ${account} need a refill this week? Just text me the flavors and case counts by Tuesday at 6 PM. Thanks!`)
 return <section aria-label="Buyer Contact" style={{border:'1px solid var(--edge)',borderRadius:12,padding:16,margin:'16px 0'}}>
 <h3>Buyer Contact</h3>
 <p>Contact name<br/><strong>{name||'Not available'}</strong></p>
 <p>Phone number<br/><strong>{phone||'Not available'}</strong></p>
 {!buyer?<p>No verified buyer match.</p>:preview?<p>Sample contact · Messaging disabled.</p>:!mobile?<p>No text-capable number on file.</p>:null}
 <button className="plain" aria-expanded={open} onClick={()=>toggle(!open)}><MessageSquare size={16}/>{open?'Hide Text Reminder':'Create Text Reminder'}</button>
 {open&&<><label style={{display:'block',marginTop:12}}>Text reminder<textarea rows={6} style={{width:'100%',display:'block',margin:'8px 0',padding:10,background:'var(--paper)',border:'1px solid var(--edge)',color:'var(--ink2)',font:'inherit',lineHeight:1.5}} value={message} onChange={e=>{store(e.target.value);notify('')}}/></label>
 <div className="tools" style={{flexWrap:'wrap'}}>
 <button disabled={!message.trim()} onClick={async()=>{try{await navigator.clipboard.writeText(message);notify('Text copied.')}catch{notify('Select the text to copy it manually.')}}}>Copy Text</button>
 <button disabled={preview||!mobile||!message.trim()} onClick={()=>{if(!preview&&mobile)window.location.href='sms:'+mobile+'?body='+encodeURIComponent(message)}}>Open Messages</button></div>
 <p role="status">{status}</p></>}
 </section>
}

function Outreach({rows,accounts,compact=false}){
 const [query,search]=useState(''),[selected,pick]=useState(0),[drafts,save]=useState({}),[notice,say]=useState('')
 const norm=v=>String(v||'').trim().toLowerCase()
 const visible=rows.map((r,i)=>({r,i})).filter(({r})=>norm([r.name,r.city,r.brands].join(' ')).includes(norm(query)))
 const id=visible.find(x=>x.i===selected)?.i??visible[0]?.i
 const [texts,storeTexts]=useState({})
 const r=rows[id],draft=drafts[id]
 const contacts=accounts
 const matches=r?contacts.filter(a=>norm(r.name)&&norm(a.business_name)===norm(r.name)&&(!norm(r.city)||norm(a.city)===norm(r.city))):[]
 const a=matches.length===1&&matches[0].approval_status==='approved'?matches[0]:null
 function start(){
   const name=a?.contact_name?.trim().split(/\s+/)[0]||'there'
   save({...drafts,[id]:{to:a?.email||'',subject:'Reorder check-in for '+r.name,body:`Hi ${name},

How are the drinks selling at ${r.name}? If you’re running low, just reply with the flavors and case quantities you’d like.

For Wednesday or Thursday delivery in the Charleston area, please send your order by Tuesday at 6 PM Eastern. If you’re all set this week, no need to reply.

Thanks,
Maxx
Xtra-Mile Beverage Company`}})
 }
 function change(k,v){save({...drafts,[id]:{...draft,[k]:v}});say('')}
 const ready=draft&&/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(draft.to.trim())&&draft.subject.trim()&&!/[\r\n]/.test(draft.subject)&&draft.body.trim()
 const style={display:'block',width:'100%',margin:'6px 0 14px',padding:10,border:'1px solid var(--edge)',borderRadius:8,background:'var(--paper)',color:'var(--ink2)',font:'inherit',lineHeight:1.45}
 return <div className={compact?"":"salesgrid"}>
 <article hidden={compact} className="card"><h3>Likely Reorders · {rows.length}</h3>

 <div className="searchline"><Search size={17}/><input type="search" aria-label="Search outreach" placeholder="Type to search" value={query} onChange={e=>{search(e.target.value);say('')}}/></div>
 <div className="queueitems">{visible.map(({r:a,i})=><button key={i} className="accountrow" aria-pressed={i===id} onClick={()=>{pick(i);say('')}}><span><b>{a.name}</b><small>{a.city} · {a.reason}</small></span><span>{drafts[i]?'Draft started':a.expected||'Review'}</span><ChevronRight size={16}/></button>)}</div>
 {!visible.length&&<p>{rows.length?'No matches. Try another search.':'No likely reorders in this report.'}</p>}</article>
 {r&&<article className="card"><h3>{r.name}</h3><p>{r.city} · {r.reason}</p>
 <p>Last purchase <b>{r.last||'Unknown'}</b><br/>Expected reorder <b>{r.expected||'Unknown'}</b><br/>Estimated order <b>{money(r.estimate,true)}</b></p>
 {r.brands&&<p>{r.brands}</p>}
 <BuyerContact key={id} saved={texts[id]} store={v=>storeTexts({...texts,[id]:v})} account={r.name} buyer={a} preview={false}/>
 {!draft?<button className="plain" onClick={start}><Mail size={16}/>Create Reminder Email</button>:<>
 <p>Unsaved draft</p>
 <label>To<input type="email" placeholder="Enter buyer email" style={style} value={draft.to} onChange={e=>change('to',e.target.value)}/></label>
 <label>Subject<input style={style} value={draft.subject} onChange={e=>change('subject',e.target.value)}/></label>
 <label>Message<textarea rows={11} style={style} value={draft.body} onChange={e=>change('body',e.target.value)}/></label>
 <div className="tools" style={{flexWrap:'wrap'}}>
 <button disabled={!ready||false} onClick={()=>{if(ready)window.location.href='mailto:'+encodeURIComponent(draft.to.trim()).replace('%40','@')+'?subject='+encodeURIComponent(draft.subject)+'&body='+encodeURIComponent(draft.body)}}>Open Email App</button>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(draft.subject+'\n\n'+draft.body);say('Subject and message copied.')}catch{say('Select the text above to copy manually.')}}}>Copy Reminder</button>
 </div><p role="status">{notice}</p></>}
 </article>}</div>
}

export default function Workspace({inboxOrders,openOrder,archiveControl,orders,children,refresh,accounts:directory}){
 const [campaign,compose]=useState(false)
 const tickets=useTickets()
 const [page,go]=useState(()=>new URLSearchParams(location.search).has('review')?11:new URLSearchParams(location.search).get('view')==='notifications'?10:supportStart()?7:0),[index,setIndex]=useState(3)
 const report=useReport(),{data,state,load}=report
 const accounts=directory.filter(c=>!c.archive)
 const alerts=inbox(accounts,archiveControl.readiness,inboxOrders||[],tickets.rows)
 const actionCount=alerts.filter(i=>i.urgent).length
 function openAlert(item){
  if(item.page===3)archiveControl.openAccount(item.record)
  if(item.page===2)openOrder(item.record)
  navigate(item.page)
 }
 const model=usePriorities(data,directory,archiveControl),{groups}=model
 const outreach=groups[1].filter(r=>!r.archived)
 const [version,bump]=useState(0)
 React.useLayoutEffect(()=>{bump(n=>n+1)},[data])
 const total=data?.Period.find(r=>r.type==='Lifetime')
 const overdue=data?.invoices?.filter(r=>r.days>0)
 function navigate(n,salesSection=3){if(n===1)setIndex(salesSection);if(n===9)archiveControl.refreshPreview();go(n);window.scrollTo({top:0,behavior:'instant'})}
 function sales(i){navigate(1,i)}
 if(page===9)return <>
 <section className="xm desk">
 <SectionMenu page={page} navigate={navigate} pending={tickets.pending} count={actionCount}/>
 <div className="card preview-tools">
 <div><strong>Partner preview</strong><p>Sample account · Checkout disabled · Changes aren’t saved</p></div>
 <button onClick={()=>navigate(4)}>Edit Live Catalog &amp; Pricing</button>
 <button className="plain" onClick={()=>navigate(0)}>Back to Admin</button>
 </div></section>
 {archiveControl.renderPartner()}
 </>
 return <section className="xm desk" data-attention-view={page===1&&index===0?true:undefined} data-overview={page===0?true:undefined}>
 <SectionMenu page={page} navigate={navigate} pending={tickets.pending} count={actionCount}/>
 <div className="row title"><div><h2>{['Business Overview','Sales Priorities','Wholesale Orders','Accounts','Catalog & Pricing','Sales Reports','Marketing & Outreach','Support & Samples','Delivery Routes','Partner Ordering','Notifications','Account Approval','Unit Economics'][page]}</h2><p>{page===1&&index===-1?'Google Calendar':([0,1,5,6].includes(page)?(data?state+' · '+data.generated:state||'Connect your BI workbook.'):[null,null,orders.length+' recent orders',accounts.length+' business accounts','Product listings and case prices'][page])}</p></div>
 {page===0?<div className="overview-actions" role="group" aria-label="Overview actions">
  <button className="overview-calendar" type="button" onClick={()=>sales(3)}><CalendarDays size={18} aria-hidden="true"/>Route Calendar<ArrowRight className="overview-route-arrow" size={16} aria-hidden="true"/></button>
  {load&&<button className="overview-refresh" type="button" disabled={state==='Loading…'} onClick={()=>load()}><RotateCw size={15} aria-hidden="true"/>Refresh BI</button>}
 </div>:[1,5,6].includes(page)&&!(page===1&&index===-1)&&load&&<div className={page===1?'tools sales-desktop-refresh':'tools'}><button disabled={state==='Loading…'} onClick={()=>load()}><RotateCw size={15}/>Refresh BI</button></div>}
 {(page===2)&&<button className="plain" onClick={refresh}><RotateCw size={15}/>Refresh</button>}</div>
 {!data&&!(page===6&&campaign)&&!(page===1&&index===-1)&&[0,1,5,6].includes(page)&&<article className="card"><h3>Sales Data Unavailable</h3></article>}
 {page===0&&total&&<div className="overview-content">
 <div className="metrics">{[['Lifetime Revenue',money(total.revenue),'Merchandise sales'],['Mapped Gross Profit',money(total.gp),'After known product costs'],['Gross Margin',pct(total),'Cost-mapped revenue only'],['Overdue Balance',money(overdue?.reduce((a,r)=>a+r.balance,0)),overdue?overdue.length+' overdue invoice'+(overdue.length===1?'':'s'):'No aging data']].map(([k,v,sub],i)=><article key={k} className="card metric"><span>{k}</span><strong title={i<2?money(i?total.gp:total.revenue,true):undefined}>{v}</strong><small>{sub}</small></article>)}</div>
 <MobileFold title="Sales Charts" className="no-desktop-heading oversight"><div className="graphs"><Trends data={data}/><Mix data={data}/></div></MobileFold>
 <section className="overview-priorities" aria-label="Sales Priorities">
 <div className="row sub"><h3>Sales Priorities</h3></div>
 <div className="queuegrid">{queues.map((label,i)=>{const Icon=statusIcons[i];return <button className={'queue q'+i} key={label} onClick={()=>sales(i)}><Icon size={19}/><span>{i===1?'Expected Reorders':label}<small>{groups[i][0]?.name||'No current matches'}</small></span><strong>{groups[i].length}</strong><ArrowUpRight size={16}/></button>})}</div>
 </section>
 </div>}
 {page===1&&<>
  <style>{salesSplitCss}</style>
  <nav className="sales-source-tabs" aria-label="Sales sections">{salesTabs.map(([value,title])=><button type="button" key={value} aria-pressed={value===index||(value===0&&index===2)} onClick={()=>setIndex(value)}>{title}</button>)}</nav>
  <div className="sales-mobile-nav">
   <select aria-label="Sales section" value={index===2?0:index} onChange={e=>setIndex(Number(e.target.value))}>{salesTabs.map(([value,title])=><option key={value} value={value}>{title}</option>)}</select>
   {index!==-1&&load&&<button type="button" disabled={state==='Loading…'} onClick={()=>load()} aria-label="Refresh BI" title="Refresh BI"><RotateCw size={18} aria-hidden="true"/></button>}
  </div>
  {index===-1?<CalendarFollowUps/>:index===3?<SalesPlanner {...{model,accounts}}/>:data&&(<Sales key={index===1?'reorders':'review'} {...{model,accounts,index,setIndex}}/>)}
 </>}
 {page===6&&<div className="tools" style={{marginBottom:18,flexWrap:'wrap'}}><button aria-pressed={!campaign} disabled={!campaign} onClick={()=>compose(false)}>Reorder Reminders</button><button aria-pressed={campaign} disabled={campaign} onClick={()=>compose(true)}>Email Campaigns</button></div>}
 <div hidden={page!==6||!campaign}><Campaigns accounts={accounts}/></div>
 {data&&<div hidden={page!==6||campaign}><Outreach key={version+JSON.stringify(outreach.map(r=>r.item))} rows={outreach} accounts={accounts}/></div>}
 {page===11&&<QuickReview accounts={directory} control={archiveControl} navigate={navigate} refresh={refresh}/>}
 {page===10&&<Notifications items={alerts} open={openAlert}
  refresh={()=>Promise.all([refresh(),tickets.refresh()])}
  warning={tickets.error||(!archiveControl.inboxOk||!inboxOrders||!tickets.loaded?'Some records are loading or unavailable. Refresh before relying on these counts.':'')}/>}
 {page===8&&<Routes userId={archiveControl?.uid}/>}
 {page===2&&<div className="card">{children[0]}</div>}
 {page===3&&<SquareDirectory accounts={directory} refresh={refresh} orders={orders} ordersReady={archiveControl.inboxOk} reportData={data} model={model} onOpenOrder={o=>{openOrder(o);navigate(2)}}>{children[1]}</SquareDirectory>}
 {page===4&&<Catalog accounts={accounts}/>}
 {page===12&&<div className="card"><UnitEconomics standalone/></div>}
 {page===7&&<Support admin tickets={tickets}/>}
 {page===5&&data&&<History data={data}/>}
 </section>
}

function PurchaseHistory({r,attention}){
 const rows=r.caseRows
 if(!rows?.length)return <><h3>Purchase History</h3><p>{rows?(attention?'No NA purchases.':'No purchases of active products.'):'No itemized case data available.'}</p></>
 const sum=k=>rows.reduce((total,x)=>total+x[k],0)
 const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:2})
 const count=sum('cases'),pending=sum('open'),unclear=rows.filter(x=>x.unknown)
 return <section style={{margin:'18px 0'}}>
 <h3>Purchase History</h3>
 <div className="row" style={{margin:'14px 0'}}><b>{attention?'Lifetime Cases · NA Products':'Lifetime Cases · Active Products'}</b><strong style={{fontSize:24}}>{count||!unclear.length?fmt(count):'—'}</strong></div>
 <small>Completed orders · {unclear.length?'Partial count · ':''}By flavor</small>
 <div className="flavor-list" style={{maxHeight:310,overflowY:'auto',marginTop:8}}>
 <table aria-label="Cases by brand and flavor" style={{width:'100%',borderCollapse:'collapse',fontSize:13,textAlign:'right'}}>
 <thead><tr><th style={{textAlign:'left'}}>Brand / Flavor</th><th>Units/Case</th><th>Cases</th>{pending>0&&<th>Open</th>}</tr></thead>
 <tbody>{rows.filter(x=>x.cases||x.open).map((x,i)=><tr key={i} style={{borderTop:'1px solid var(--edge)'}}><td style={{textAlign:'left',padding:'10px 6px 10px 0'}}><small>{x.brand}</small><div>{x.flavor}</div></td><td>{x.size||'—'}</td><td><b>{fmt(x.cases)}</b></td>{pending>0&&<td>{fmt(x.open)}</td>}</tr>)}</tbody></table></div>
 {pending>0&&<p>Open cases excluded from total · {fmt(pending)}</p>}
 {!!unclear.length&&<details style={{marginTop:12}}><summary>Unverified Pack Sizes · {unclear.length} Excluded</summary>{unclear.map((x,i)=><p key={i}>{x.brand} {x.flavor} · Qty {fmt(x.unknown)}</p>)}</details>}
 </section>
}


function SectionMenu({page,navigate,pending,count}){
 const [open,setOpen]=useState(false)
 const nav=React.useRef(null), trigger=React.useRef(null)

 React.useEffect(()=>{
  if(!open)return
  const closeOutside=e=>{if(!nav.current?.contains(e.target))setOpen(false)}
  document.addEventListener('pointerdown',closeOutside)
  return ()=>document.removeEventListener('pointerdown',closeOutside)
 },[open])
 function close(){
  setOpen(false)
  trigger.current.focus({preventScroll:true})
 }
 return <nav ref={nav} aria-label="Admin sections" className="sections"
  onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}
  onKeyDown={e=>{if(open&&e.key==='Escape')close()}}>
  <style>{`
  html .desk nav.sections[aria-label="Admin sections"]{
   display:block;position:fixed;top:4px;left:max(10px,calc(50% - 576px));z-index:8;
   padding:0;margin:0;border:0;background:transparent;box-shadow:none;overflow:visible
  }
  body:has(.desk nav.sections) .themeinside{padding-left:150px}
  .desk nav.sections button.section-toggle{
   display:flex;align-items:center;justify-content:center;gap:8px;width:auto;
   font:700 14px var(--bodyfont);padding:0 13px;height:38px;min-height:38px;
   border:0;border-radius:10px;background:var(--ink2)!important;color:var(--paper)!important
  }
  .desk nav.sections button.section-toggle:hover{opacity:.9}
  .desk nav.sections button.section-toggle svg{color:inherit;transition:transform .16s}
  .desk .section-toggle[aria-expanded=true] svg:last-child{transform:rotate(180deg)}
  .desk .section-toggle b{font-size:11px;background:var(--paper);color:var(--ink2);border-radius:12px;padding:2px 6px}
  .desk nav.sections #section-options{display:none}
  .desk nav.sections #section-options.expanded{
   display:grid;gap:2px;position:absolute;inset:calc(100% + 9px) auto auto 0;
   width:min(300px,calc(100vw - 20px));box-sizing:border-box;max-height:calc(100dvh - 65px);
   overflow:auto;overscroll-behavior:contain;padding:8px;background:var(--paper);
   border:1px solid var(--edge);border-radius:16px;box-shadow:0 14px 40px #09162929,0 2px 6px #0916290d
  }
  .desk nav.sections #section-options button{
   display:flex;gap:12px;align-items:center;justify-content:flex-start;white-space:normal;
   border:0;border-radius:9px;min-height:44px;padding:10px 12px;text-align:left;
   font:600 14px/1.35 var(--bodyfont);color:var(--ink2)
  }
  .desk nav.sections #section-options button:is(:hover,[aria-current]){background:var(--soft);color:var(--accent2)}
  .desk nav.sections #section-options svg{flex:none;color:inherit}
  .desk nav.sections .section-check{display:block;margin-left:auto}
  .desk nav.sections button:focus-visible{outline:2px solid var(--accent2);outline-offset:-2px}
  @media(max-width:370px){.desk nav.sections button.section-toggle{padding:0 9px;gap:5px}.desk nav.sections .section-toggle svg:last-child{display:none}}
  `}</style>
  <button type="button" className="section-toggle" ref={trigger} aria-controls="section-options"
   aria-expanded={open} onClick={()=>{

    setOpen(!open)
   }}>
   <Menu size={18} aria-hidden="true"/>Menu
   {count>0&&<b aria-label={count+' actions need attention'}>{count}</b>}
   <ChevronDown size={15} aria-hidden="true"/>
  </button>
  <div id="section-options" className={open?'expanded':''}>
   {[0,10,1,2,8,6,4,12,9,7,3,5].map(i=>{
    const Icon=icons[i]
    return <button type="button" key={i} aria-current={i===page?'page':undefined}
     onClick={()=>{if(open)close();navigate(i)}}>
     <Icon size={17} aria-hidden="true"/>{pages[i]}{i===10&&count>0&&<b className="xm-count">{count}</b>}{i===7&&pending>0?' ('+pending+')':''}
     {i===page&&<Check className="section-check" size={17} aria-hidden="true"/>}
    </button>
   })}
  </div>
 </nav>
}
