import React,{useEffect,useRef,useState} from 'react'
import {supabase} from './main.jsx'
import {day} from './insights.js'

const norm=s=>String(s??'').trim().toLowerCase().replace(/[^a-z0-9]/g,'')
const validId=id=>/^[0-9a-f]{12,32}$/i.test(id)
async function readInbox(){
 const {data:{session}}=await supabase.auth.getSession()
 if(!session)throw Error()
 const response=await fetch('/api/calendar?view=email-orders',{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store',redirect:'error'})
 if(!response.ok)throw Error()
 const {orders}=await response.json()
 if(!Array.isArray(orders))throw Error()
 return orders
}
async function keyFor(id){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('xm-inbound-v1:'+id))
 const hex=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
 return [hex.slice(0,8),hex.slice(8,12),'4'+hex.slice(13,16),'a'+hex.slice(17,20),hex.slice(20,32)].join('-')
}
export function matchOrder(row,rows,customers,products){
 const [id,thread,received,square,business,json,date,status,note]=row
 let lines=[]
 try{const parsed=JSON.parse(json);if(Array.isArray(parsed))lines=parsed}catch{}
 const issues=[]
 if(!validId(id)||!validId(thread)||!business||status!=='Pending')issues.push('Review the source message and customer details.')
 if(rows.filter(r=>r[0]===id||r[1]===thread&&['Pending','Review'].includes(r[7])).length!==1)issues.push('Possible duplicate or revised order.')
 const links=customers.filter(c=>square&&c.square_customer_id===square)
 const c=links.length===1?links[0]:null
 if(!c||c.archive||!c.user_id||c.approval_status!=='approved'||c.is_test!==false)issues.push('Needs an active, approved portal account linked to this Square location.')
 if(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<day(Date.now())))issues.push('Check requested date.')
 const items=[]
 for(const line of lines){
  const matches=products.filter(p=>p.active&&(line?.sku?norm(p.sku)===norm(line.sku)&&norm(p.sku):norm(line?.item)&&[p.product_name,[p.brand,p.product_name].join(' '),[p.brand,p.flavor].join(' '),[p.brand,p.product_name,p.flavor].join(' ')].some(n=>norm(n)===norm(line.item))))
  if(!line||matches.length!==1||!Number.isInteger(line.cases)||line.cases<1||line.cases>999||items.some(i=>i.product_id===matches[0].id))continue
  items.push({product_id:matches[0].id,quantity_cases:line.cases,label:[matches[0].brand,matches[0].product_name,matches[0].flavor,matches[0].sku].filter(Boolean).join(' · ')})
 }
 if(!items.length||items.length!==lines.length)issues.push('Verify active products, flavors and whole-case quantities.')
 return {id,thread,received,business,date,status,note,lines,items,c,issues}
}
async function load(){
 const rows=await readInbox()
 const pending=rows.filter(r=>!['Converted','Canceled','Cancelled','Dismissed','Rejected','Completed'].includes(r[7]))
 if(!pending.length)return []
 const catalog=await supabase.from('products').select('id,sku,brand,product_name,flavor,active').eq('active',true)
 if(catalog.error)throw Error()
 const sources=await Promise.all(pending.map(async row=>{
  const key=await keyFor(row[0])
  return {row,key,marker:'Email order '+key}
 }))
 const seen=new Set()
 for(let i=0;i<sources.length;i+=15){
  const result=await supabase.from('orders').select('customer_notes').in('customer_notes',sources.slice(i,i+15).map(s=>s.marker))
  if(result.error)throw Error()
  result.data.forEach(o=>seen.add(o.customer_notes))
 }
 return sources.filter(s=>!seen.has(s.marker)).map(s=>({...s,rows,products:catalog.data}))
}
export default function EmailOrders({phone,customers,orders,money,refresh}){
 const [queue,set]=useState([]),[error,fail]=useState(''),[busy,wait]=useState(true),[review,show]=useState(null),[notice,say]=useState('')
 const lock=useRef(false),version=useRef(0)
 async function sync(){
  const n=++version.current
  wait(true);fail('');show(null)
  try{const result=await load();if(n===version.current)set(result)}
  catch{if(n===version.current){set([]);fail('Could not verify email orders. Refresh the inbox before processing.')}}
  finally{if(n===version.current)wait(false)}
 }
 useEffect(()=>{sync();return()=>{version.current++}},[orders])
 async function act(source,order){
  if(lock.current||busy||order.issues.length)return
  const commit=review?.key===source.key
  if(commit&&!window.confirm('Create a retailer-visible order for '+order.c.business_name+'? Check for existing orders first. Delivery approval and Square invoicing remain separate.'))return
  lock.current=true;wait(true);say('')
  try{
   const fresh=(await load()).find(s=>s.key===source.key)
   if(!fresh||JSON.stringify(fresh.row)!==JSON.stringify(source.row))throw Error()
   const checked=matchOrder(fresh.row,fresh.rows,customers,fresh.products)
   if(checked.issues.length||JSON.stringify(checked.items)!==JSON.stringify(order.items))throw Error()
   const args={p_customer:order.c.id,p_items:order.items.map(({product_id,quantity_cases})=>({product_id,quantity_cases})),p_date:order.date||null,p_notes:source.marker}
   if(commit)Object.assign(args,{p_request:source.key,p_expected:review.quote})
   const {data,error}=await supabase.rpc('xm_admin_checkout',args)
   if(error||!data)throw Error()
   if(!commit){
    if(data.requires_quote||!Number.isFinite(Number(data.subtotal))||Number(data.subtotal)<=0){show(null);say('Manual pricing review required. No order placed.');return}
    show({key:source.key,quote:data});return
   }
   if(!data.order_id)throw Error()
   say('Order #'+data.order_id.slice(0,8)+' created. Approve the delivery date in Order Desk to queue an unsent Square draft.')
   show(null);set(old=>old.filter(s=>s.key!==source.key));await refresh()
  }catch{show(null);set([]);fail('Order status uncertain. Check Order Desk and refresh before retrying.')}
  finally{lock.current=false;wait(false)}
 }
 const Box=phone?'details':'section'
 return <Box className="order-inbox" style={{marginBottom:phone?12:24}}>
 {phone&&<summary>Pending Email Orders · {error?'Check inbox':busy?'…':queue.length}</summary>}
 <div className="row" style={{flexWrap:'wrap'}}>{!phone&&<h3>Pending Email Orders{!error&&!busy?' · '+queue.length:''}</h3>}
 <button className="outline" disabled={busy} onClick={sync}>Refresh inbox</button></div>
 <p role="status">{error||(busy?'Checking email orders…':notice||(!queue.length?'No pending email orders.':'Check the customer, items and existing orders before approval.'))}</p>
 {queue.map((source,i)=>{
 const o=matchOrder(source.row,source.rows,customers,source.products)
 const quote=review?.key===source.key?review.quote:null
 return <article className="order-card" key={source.key+i} style={{marginTop:10,overflowWrap:'anywhere'}}>
 <div><strong>{o.business||'Unmatched customer'}</strong><small>{o.received} · {o.issues.length?'Needs review':'Pending'}</small>
 <p>{o.c?.business_name} {o.c?.city}</p>
 {validId(o.thread)&&<a href={'https://mail.google.com/mail/u/0/#all/'+o.thread} target="_blank" rel="noreferrer">Open email ↗</a>}</div>
 <div>{o.lines.map((l,j)=><p key={j}>{String(l?.item||l?.sku||'Check product')} · {Number.isInteger(l?.cases)?l.cases:'?'} cases</p>)}
 <small>{o.date?'Requested '+o.date:'No requested date'}</small><p>{o.note}</p></div>
 <div>{o.issues.map(m=><p key={m}>{m}</p>)}
 {o.issues.length>0&&<small>Resolve the match in Accounts or correct the private intake record, then refresh. No invoice has been queued.</small>}
 {quote&&<><strong>{money(quote.subtotal)}</strong>{o.items.map(l=><p key={l.product_id}>{l.label} × {l.quantity_cases}</p>)}<small>Delivery approval is separate.</small></>}
 {!o.issues.length&&<button disabled={busy} onClick={()=>act(source,o)}>{quote?'Create pending order':'Review pricing'}</button>}
 {quote&&<button disabled={busy} onClick={()=>show(null)}>Cancel</button>}</div>
 </article>
 })}
 </Box>
}
