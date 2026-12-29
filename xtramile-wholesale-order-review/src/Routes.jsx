import {uiLabel} from './uiLabels.js'
import MobileFold from './MobileFold.jsx'
import DraftLink from './DraftLink.jsx'
import {productDisplay} from './orderText.js'
import './deliveryCalendar.css'
import LoadList from './LoadList.jsx'
import {InvoiceWatcher,verifiedStatus,loadInvoiceStage} from './invoiceReview.jsx'
import React,{useState,useEffect} from 'react'
import {deliveryCsv,deliveryFilename,download} from './visitExport.js'
import {supabase} from './main.jsx'
import {dateBounds} from './orderDates.js'
import {day as easternDay} from './insights.js'
import {accountMatches} from './AccountPicker.jsx'

const routeRanges=['All dates','Today','Tomorrow','This week','Next week','Last week','Custom range']
const formatDay=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const dayLabel=d=>formatDay.format(new Date(d+'T12:00:00Z'))
function routeDays(orders,[from,to]){
 if(from&&to&&from>to)return []
 return [...new Set(orders.map(o=>o.day).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&(!from||d>=from)&&(!to||d<=to)))].sort()
}
function chooseRouteDay(days,preferred,today){
 return days.includes(preferred)?preferred:days.find(d=>d>=today)||days.at(-1)||''
}
const routeCss=`
 .desk .route-panel{min-width:0}
 .desk .route-panel .route-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
 .desk .route-panel .route-toolbar h3,.desk .route-stop h4{margin:0;overflow-wrap:anywhere}
 .desk .route-panel :is(button,select,input[type="date"]){min-height:44px;min-width:0;max-width:100%;box-sizing:border-box}
 .desk .route-panel input[type="checkbox"]{width:20px;height:20px;flex:none}
 .desk .route-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:16px 0}
 .desk .route-filters label{display:grid;gap:5px;min-width:0}
 .desk .route-filters :is(select,input){width:100%}
 .desk .route-buttons,.desk .route-sheet-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
 .desk .route-panel fieldset{border:0;padding:0;min-width:0;margin:0}
 .desk .route-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}
 .desk .route-metrics div{padding:10px;background:var(--soft);border:1px solid var(--edge);border-radius:8px;overflow-wrap:anywhere}
 .desk .route-metrics dd{font-size:18px;font-weight:700;margin:2px 0 0}
 .desk .route-stop-list{list-style:none;margin:12px 0;padding:0;display:grid;gap:10px}
 .desk .route-stop{border:1px solid var(--edge);border-radius:10px;padding:12px;min-width:0;overflow-wrap:anywhere}
 .desk .route-stop label{display:flex;align-items:center;gap:9px;min-height:44px}
 .desk .route-stop p{margin:5px 0}
 .desk .route-stop .route-buttons{margin-top:6px}
 .desk .route-section{margin-top:16px}
 .desk .route-section summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:700}
 .desk .route-section h4{margin:12px 0 4px}
 .desk .route-progress{margin:8px 0 14px}
 .desk .route-progress progress{display:block;width:100%;accent-color:#15956e}
 .desk .route-subtitle{color:var(--quiet);font-size:13px}
 .desk .route-stop-compact{padding:10px 12px}
 .desk .route-sheet{border-top:1px solid var(--edge);margin-top:14px;padding-top:4px}
 .desk .route-sheet summary{cursor:pointer;display:flex;align-items:center;min-height:44px;font-weight:700}
 .desk .route-sheet summary::before{content:'+';margin-right:8px}
 .desk .route-sheet[open] summary::before{content:'−'}
 @media(max-width:600px){
  .desk .route-filters{grid-template-columns:minmax(0,1fr)}
  .desk .route-filters :is(input,select){font-size:16px}
  .desk .route-export button{flex:1 1 100%}
  .desk .route-metrics div{padding:8px}
 }
`
const ready=o=>o.name&&o.address&&o.city&&o.state&&/^\d{5}(-\d{4})?$/.test(o.zip)&&o.number&&o.cases>0&&o.status==='DRAFT'&&/^inv:[A-Za-z0-9_-]+$/.test(o.invoice)
export default function Routes({userId}){
 const [items,saveItems]=useState(new Map()),[accountQuery,searchAccount]=useState('')
 const [range,setRange]=useState('All dates'),[from,start]=useState(''),[to,end]=useState('')
 const today=easternDay(Date.now())
 const [invoiceFeed,syncInvoices]=useState({byOrder:{},at:null,unverified:0})
 const [orders,set]=useState([]),[url,link]=useState(''),[preferred,date]=useState(''),[skip,omit]=useState([]),[busy,lock]=useState(true),[msg,say]=useState('')
 async function load(){
  lock(true);say('')
  try{
   const {data,error}=await supabase.rpc('xm_route_manifest',{})
   if(error)throw error
   const list=data.orders.slice().sort((a,b)=>a.day.localeCompare(b.day)||String(a.route||'').localeCompare(String(b.route||''))||a.stop-b.stop||String(a.city).localeCompare(String(b.city)))
   const details=new Map()
   for(let i=0;i<list.length;i+=50){
    const group=list.slice(i,i+50),ids=[...new Set(group.map(o=>o.id.split(':')[0]))]
    const result=await supabase.from('orders').select('id,xm_order_stops(stops),order_items(product_id,quantity_cases,products(brand,sku,product_name,flavor,units_per_case))').in('id',ids)
    if(result.error)break
    for(const stop of group){
     const [id,index]=stop.id.split(':')
     const row=result.data.find(r=>r.id===id)
     if(!row)continue
     const qty=row.xm_order_stops?.stops?.[Number(index)-1]?.qty
     details.set(stop.id,index?row.order_items.filter(l=>qty?.[l.product_id]).map(l=>({...l,quantity_cases:qty[l.product_id]})):row.order_items)
    }
   }
   saveItems(details)
   set(list);const ids=new Set(list.map(o=>o.id));omit(current=>current.filter(id=>ids.has(id)));link('https://docs.google.com/spreadsheets/d/'+data.sheet+'/edit')
  }catch{set([]);link('');say('Unable to load confirmed deliveries. Refresh to retry.')}
  finally{lock(false)}
 }
 useEffect(()=>{load()},[])
 const invalid=range==='Custom range'&&from&&to&&from>to
 const days=routeDays(orders,dateBounds(range,today,from,to))
 const day=chooseRouteDay(days,preferred,today),dayIndex=days.indexOf(day)
 const switchDay=d=>{if(days.includes(d)){date(d);say('')}}
 const reset=()=>{setRange('All dates');start('');end('');date('');say('')}
 const rows=orders.filter(o=>o.day===day)
 const invoiceKeys=[...new Set(rows.filter(o=>/^inv:[A-Za-z0-9_-]+$/.test(o.invoice||'')).map(o=>o.id.split(':')[0]))].slice(0,120).sort().join(',')
 const stage=o=>{
  if(!/^inv:[A-Za-z0-9_-]+$/.test(o.invoice||''))return 'Blocked'
  const invoice=verifiedStatus(invoiceFeed,o.id.split(':')[0],o.invoice)
  return loadInvoiceStage(invoice?.status||o.status,!!invoice)
 }
 const stages=new Map(rows.map(o=>[o.id,stage(o)]))
 const eligible=o=>stages.get(o.id)==='Load'&&ready({...o,status:'DRAFT'})
 const pending=rows.filter(eligible)
 const delivered=rows.filter(o=>stages.get(o.id)==='Delivered')
 const closed=rows.filter(o=>stages.get(o.id)==='Closed')
 const needsReview=rows.filter(o=>!eligible(o)&&!['Delivered','Closed'].includes(stages.get(o.id)))
 const unchecked=needsReview.filter(o=>stages.get(o.id)==='Check Square')
 const selected=pending.filter(o=>!skip.includes(o.id))
 const cases=selected.reduce((s,o)=>s+Number(o.cases),0)
 const filterStop=o=>accountMatches({business_name:o.name,city:o.city,delivery_address:o.address,state:o.state,zip_code:o.zip},accountQuery)
 const filtering=!!accountQuery.trim(),shownPending=pending.filter(filterStop)
 const routeTotal=rows.length-closed.length
 const countByDay=new Map();for(const o of orders)countByDay.set(o.day,(countByDay.get(o.day)||0)+1)
 function move(o,n){
  const target=pending[pending.indexOf(o)+n]
  if(!target||target.day!==o.day)return
  const list=orders.slice(),i=list.indexOf(o),j=list.indexOf(target)
  if(i<0||j<0)return
  ;[list[i],list[j]]=[list[j],list[i]];set(list);say('')
 }
 function saveDelivery(){
  if(!day||!selected.length||selected.length>999)return
  try{
   const file=deliveryCsv(day,selected)
   download(new Blob([file],{type:'text/csv;charset=utf-8'}),deliveryFilename(day))
   say('Delivery CSV prepared without invoice links. Check appointment windows in Zeo.')
  }catch(err){say(err.message)}
 }
 async function run(mode){
  if(mode==='export'&&(!day||!selected.length||selected.length>999))return
  if(mode==='export'&&!window.confirm('Replace all previous Zeo Stops with '+selected.length+' of '+rows.length+' orders for '+day+'? Only selected stops will be included.'))return
  lock(true);say('')
  try{
   const {data}=await supabase.auth.getSession()
   const response=await fetch('/api/zeo',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({mode,day,ids:selected.map(o=>o.id),version:selected})})
   const result=await response.json()
   say(response.ok?mode==='check'?'Google Sheet connected · Headers verified':result.count+' stops verified for '+day:result.error||'Check the sheet before retrying.')
  }catch{say('Unable to verify. Check the sheet before retrying.')}
  finally{lock(false)}
 }
 return <article className="card route-panel">
 <style>{routeCss}</style>
 <InvoiceWatcher keys={invoiceKeys} onUpdate={syncInvoices}/>
 <div className="route-toolbar"><h3>Confirmed Deliveries</h3><button type="button" disabled={busy} onClick={load}>Refresh Routes</button></div>

 <fieldset disabled={busy}>
 <div className="route-filters">
  <label>Date range<select value={range} onChange={e=>{setRange(e.target.value);say('')}}>{routeRanges.map(k=><option key={k} value={k}>{uiLabel(k)}</option>)}</select></label>
  <label>Delivery date<select value={day} disabled={!days.length} onChange={e=>switchDay(e.target.value)}>
   {!days.length&&<option value="">No Dates in This Range</option>}
   {days.map(d=>{const n=countByDay.get(d);return <option key={d} value={d}>{dayLabel(d)} · {n} {n===1?'Stop':'Stops'}</option>})}
  </select></label>
  {range==='Custom range'&&<>
   <label>From<input type="date" value={from} onChange={e=>{start(e.target.value);say('')}}/></label>
   <label>Through<input type="date" value={to} onChange={e=>{end(e.target.value);say('')}}/></label>
  </>}
 </div>
 <div className="route-buttons">
  {days.length>1&&<>
   <button type="button" className="outline" disabled={dayIndex<=0} onClick={()=>switchDay(days[dayIndex-1])}>Previous Date</button>
   <button type="button" className="outline" disabled={dayIndex>=days.length-1} onClick={()=>switchDay(days[dayIndex+1])}>Next Date</button>
  </>}
  {range!=='All dates'&&<button type="button" className="outline" onClick={reset}>Clear Date Filter</button>}
 </div>
 </fieldset>
 <p role="status">{busy?'Loading routes…':msg}</p>
 {invalid&&<p role="alert">Choose an end date on or after the start date.</p>}
 {!busy&&url&&!rows.length&&!invalid&&<p>{orders.length?'No confirmed deliveries in this date range.':'No confirmed customer deliveries.'}</p>}
 {!!rows.length&&<fieldset disabled={busy}>
  <h4>{dayLabel(day)}</h4>
  <div className="route-filters"><label>Search account name<input type="search" placeholder="Type to search" value={accountQuery} onChange={e=>searchAccount(e.target.value)} style={{fontSize:16,minHeight:44}}/></label></div>
  {filtering&&<p role="status">{rows.filter(filterStop).length} of {rows.length} stops match. Search changes the display only; all selected stops remain in loading and export.</p>}
  <dl className="route-metrics">
   <div><dt>Ready to deliver</dt><dd>{pending.length}</dd></div>
   <div><dt>Cases to load</dt><dd>{cases}</dd></div>
   <div><dt>Completed</dt><dd>{delivered.length}</dd></div>
  </dl>
  {routeTotal>0&&<div className="route-progress">
   <p role="status">{delivered.length} of {routeTotal} stops completed{needsReview.length?' · '+needsReview.length+' to check':''}</p>
   <progress aria-label="Completed delivery stops" value={delivered.length} max={routeTotal}/>
  </div>}
  <MobileFold className="route-section" title={'Ready to Deliver · '+pending.length} heading="h4" defaultOpen>
   {shownPending.length?<><p className="route-subtitle">{selected.length} selected for loading and export</p>
   <ol className="route-stop-list" aria-label="Ready delivery stops">{shownPending.map(o=><li className="route-stop" key={o.id}>
    <label><input type="checkbox" checked={selected.includes(o)} onChange={()=>{omit(current=>current.includes(o.id)?current.filter(x=>x!==o.id):[...current,o.id]);say('')}}/> <b>{selected.includes(o)?selected.indexOf(o)+1+'. ':''}{o.name}</b></label>
    <p>{[o.address,o.city,o.state,o.zip].filter(Boolean).join(', ')}</p>
    <p><strong>{o.cases} cases</strong> · Order #{o.id.slice(0,8)}{skip.includes(o.id)?' · Not selected':''}</p>
    {o.id.includes(':')&&items.get(o.id)?.map(l=><div key={l.product_id}>{l.quantity_cases} × {productDisplay(l.products||{},items.get(o.id)?.map(x=>x.products).filter(Boolean)||[])}</div>)}
    <DraftLink id={o.invoice} number={o.number}/>
    <div className="route-buttons"><button type="button" disabled={filtering||pending.indexOf(o)===0} onClick={()=>move(o,-1)}>Move Up</button><button type="button" disabled={filtering||pending.indexOf(o)===pending.length-1} onClick={()=>move(o,1)}>Move Down</button></div>
   </li>)}</ol></>:<p>{filtering?'No matching ready stops.':needsReview.length?'No stops ready.':'No stops left to deliver for this date.'}</p>}
  </MobileFold>
  {!busy&&<LoadList userId={userId} routeDate={day} delivered={delivered} unchecked={unchecked} orders={selected.map(o=>({...o,order_items:items.get(o.id)}))}/>}
  {selected.length>0&&<div className="route-buttons route-export">
   <button type="button" disabled={selected.length>999} onClick={saveDelivery}>Download Delivery Route CSV</button>
   <button type="button" disabled={selected.length>999} onClick={()=>run('export')}>Export to Private Zeo Sheet</button>
  </div>}
  {!!needsReview.length&&<details className="route-section"><summary>Needs Review · {needsReview.length}</summary>
   <ul className="route-stop-list" aria-label="Stops that need review">{needsReview.filter(filterStop).map(o=><li className="route-stop route-stop-compact" key={o.id}><strong>{o.name}</strong>
    <p>{[o.address,o.city,o.state,o.zip].filter(Boolean).join(', ')||'Address missing'} · #{o.id.slice(0,8)}</p>
    <p>{stages.get(o.id)==='Check Square'?(invoiceFeed.at?'Square status unverified · not included in loading':'Checking Square before loading…'):'Check address, case quantity, or Square draft status.'}</p>
   </li>)}</ul>
  </details>}
  {!!delivered.length&&<details className="route-section"><summary>Completed · {delivered.length}</summary>
   <ul className="route-stop-list" aria-label="Completed stops">{delivered.filter(filterStop).map(o=><li className="route-stop route-stop-compact" key={o.id}><strong>{o.name}</strong><p>{[o.address,o.city].filter(Boolean).join(', ')} · {o.cases} cases · {o.number?'Invoice #'+o.number:'Square draft published'}</p></li>)}</ul>
  </details>}
  {!!closed.length&&<details className="route-section"><summary>Closed or Failed · {closed.length}</summary>
   <ul className="route-stop-list" aria-label="Closed or failed stops">{closed.filter(filterStop).map(o=><li className="route-stop route-stop-compact" key={o.id}><strong>{o.name}</strong><p>{o.number?'Invoice #'+o.number:'Order #'+o.id.slice(0,8)} · Not included in loading</p></li>)}</ul>
  </details>}
 </fieldset>}
 {url&&<details className="route-sheet"><summary>Zeo Sheet Tools</summary>
  <p>Export replaces existing stops. Square access required for draft links.</p>
  <div className="route-sheet-actions"><a href={url} target="_blank" rel="noreferrer">Open Zeo Sheet ↗</a><button type="button" onClick={()=>navigator.clipboard.writeText(url).then(()=>say('Import URL copied'),()=>say('Open the sheet to copy its URL.'))}>Copy Import URL</button><button type="button" disabled={busy} onClick={()=>run('check')}>Check Sheet</button></div>
 </details>}
 </article>
}
