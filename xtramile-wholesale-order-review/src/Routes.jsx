import './deliveryCalendar.css'
import LoadList from './LoadList.jsx'
import React,{useState,useEffect} from 'react'
import {deliveryCsv,deliveryFilename,download} from './visitExport.js'
import {supabase} from './main.jsx'
const ready=o=>o.name&&o.address&&o.city&&o.state&&/^\d{5}(-\d{4})?$/.test(o.zip)&&o.number&&o.cases>0&&o.status==='DRAFT'&&/^inv:[A-Za-z0-9_-]+$/.test(o.invoice)
export default function Routes({userId}){
 const [items,saveItems]=useState(new Map())
 const [orders,set]=useState([]),[url,link]=useState(''),[day,date]=useState(''),[skip,omit]=useState([]),[busy,lock]=useState(true),[msg,say]=useState('')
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
   set(list);date(list.some(o=>o.day===day)?day:list[0]?.day||'');omit([]);link('https://docs.google.com/spreadsheets/d/'+data.sheet+'/edit')
  }catch{set([]);link('');say('Unable to load confirmed deliveries. Refresh to retry.')}
  finally{lock(false)}
 }
 useEffect(()=>{load()},[])
 const days=[...new Set(orders.map(o=>o.day))]
 const switchDay=d=>{date(d);say('')}
 const rows=orders.filter(o=>o.day===day),selected=rows.filter(o=>!skip.includes(o.id)&&ready(o))
 function move(o,n){
  const list=orders.slice(),i=list.indexOf(o)
  list.splice(i,1);list.splice(i+n,0,o);set(list);say('')
 }
 function saveDelivery(){
  try{
   const file=deliveryCsv(day,selected)
   download(new Blob([file],{type:'text/csv;charset=utf-8'}),deliveryFilename(day))
   say('Delivery CSV prepared without invoice links. Check appointment windows in Zeo.')
  }catch(err){say(err.message)}
 }
 async function run(mode){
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
 return <article className="card"><div className="row"><h3>Confirmed Deliveries</h3><button disabled={busy} onClick={load}>Refresh Routes</button></div>
 <p>Choose a date and arrange stops before replacing the private Zeo Stops tab. Notes include the Square draft link. Drivers need Square access.</p>
 {url&&<div className="tools" style={{flexWrap:'wrap'}}><a href={url} target="_blank" rel="noreferrer">Open Zeo Sheet ↗</a><button onClick={()=>navigator.clipboard.writeText(url).then(()=>say('Import URL copied'),()=>say('Open the sheet to copy its URL.'))}>Copy Import URL</button><button disabled={busy} onClick={()=>run('check')}>Check Sheet</button></div>}
 <p role="status">{busy?'Checking…':msg}</p>
 {!busy&&url&&!rows.length&&<p>No confirmed customer deliveries. Internal tests and quotes are excluded.</p>}
 {!!rows.length&&<fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <label className="xm-route-select">Delivery day
 <select value={day} onChange={e=>switchDay(e.target.value)}>
 {days.map(d=>{
  const n=orders.filter(o=>o.day===d).length
  const label=new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
  return <option key={d} value={d}>{label} · {n} {n===1?'stop':'stops'}</option>
 })}
 </select></label>
 <div className="tools xm-route-buttons" style={{flexWrap:'wrap'}}>{days.map(d=><button key={d} disabled={d===day} onClick={()=>switchDay(d)}>{d} · {orders.filter(o=>o.day===d).length}</button>)}</div>
 <p>{selected.length} of {rows.length} selected · {selected.reduce((s,o)=>s+Number(o.cases),0)} cases · {rows.filter(o=>!ready(o)).length} blocked</p>
 {!busy&&<LoadList userId={userId} routeDate={day} orders={selected.map(o=>({...o,order_items:items.get(o.id)}))}/>}
 {rows.map((o,i)=><div className="row" key={o.id} style={{padding:'16px 0',borderTop:'1px solid var(--edge)',flexWrap:'wrap'}}><div><label><input style={{width:'auto'}} type="checkbox" checked={selected.includes(o)} disabled={!ready(o)} onChange={()=>{omit(skip.includes(o.id)?skip.filter(x=>x!==o.id):[...skip,o.id]);say('')}}/> <b>{selected.includes(o)?selected.indexOf(o)+1+'. ':''}{o.name}</b></label>
 <p>{[o.address,o.city,o.state,o.zip].filter(Boolean).join(', ')} · {o.cases} cases · Order #{o.id.slice(0,8)}</p>
 {o.id.includes(':')&&items.get(o.id)?.map(l=><div key={l.product_id}>{l.quantity_cases} × {l.products?.sku||l.product_id}</div>)}
 {ready(o)?<a target="_blank" rel="noreferrer" href={'https://app.squareup.com/dashboard/invoices/'+o.invoice}>Square Draft #{o.number} ↗</a>:'Blocked · Check address, quantity and Square draft'}</div>
 <div className="tools"><button disabled={!i} onClick={()=>move(o,-1)}>Move Up</button><button disabled={i===rows.length-1} onClick={()=>move(o,1)}>Move Down</button></div></div>)}
 <button disabled={!selected.length||selected.length>999} onClick={saveDelivery}>Download Delivery Route CSV</button>
 <button disabled={!selected.length||selected.length>999} onClick={()=>run('export')}>Export to Private Zeo Sheet</button></fieldset>}</article>
}
