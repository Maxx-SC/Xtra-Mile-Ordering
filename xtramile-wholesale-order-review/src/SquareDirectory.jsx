import React,{useState,useEffect,useLayoutEffect,useRef} from 'react'
import AccountReview,{AccountReviewContext} from './AccountReview.jsx'
import {supabase} from './main.jsx'
import './squareDirectory.css'

const fields=[
 ['company_name','Business name'],['nickname','Nickname'],
 ['given_name','First name'],['family_name','Last name'],
 ['email_address','Email','email'],['phone_number','Phone','tel'],
 ['address_line_1','Street address'],['address_line_2','Suite or unit'],
 ['locality','City'],['administrative_district_level_1','State or province'],
 ['postal_code','Postal code'],['country','Country code']
]
const contact=r=>[r.given_name,r.family_name].filter(Boolean).join(' ')
const name=r=>r.company_name||contact(r)||r.nickname||r.email_address||r.phone_number||'Customer '+r.id
const location=r=>[r.address_line_1,r.address_line_2,r.locality,r.administrative_district_level_1,r.postal_code,r.country].filter(Boolean).join(', ')
async function call(body){
 const {data,error}=await supabase.functions.invoke('xm-square-directory',{body})
 if(error){
  const result=await error.context?.json?.().catch(()=>null)
  throw Error(result?.error|| (body.action==='save'?'Save unconfirmed. Refresh before retrying.':'Cannot load Square. Check your admin session and refresh.'))
 }
 if(data?.error)throw Error(data.error)
 return data
}
function Editor({row,linked,close,saved}){
 const [draft,set]=useState(row),[error,fail]=useState(''),[busy,wait]=useState(false)
 const dialog=useRef(null),lock=useRef(false)
 useEffect(()=>{const el=dialog.current;el.showModal();return ()=>el.close()},[])
 const changes=Object.fromEntries(fields.filter(([k])=>draft[k]!==row[k]&&draft[k].trim()!==row[k]).map(([k])=>[k,draft[k].trim()]))
 const count=Object.keys(changes).length
 function cancel(){if(!lock.current&&(!count||window.confirm('Discard unsaved changes?')))close()}
 async function submit(e){
  e.preventDefault()
  if(lock.current||!count)return
  const summary=fields.filter(([k])=>k in changes).map(([k,label])=>label+': '+(changes[k]||'Clear field')).join('\n')
  if(!window.confirm('Update '+name(row)+' in live Square?\n\n'+summary))return
  lock.current=true;wait(true);fail('')
  try{
   const {customer}=await call({action:'save',id:row.id,version:row.version,changes})
   if(customer?.id!==row.id)throw Error('Save unconfirmed. Refresh before retrying.')
   saved(customer)
  }catch(err){fail(err.message)}finally{lock.current=false;wait(false)}
 }
 return <dialog className="sq-editor" ref={dialog} aria-labelledby="sq-title" onCancel={e=>{e.preventDefault();cancel()}}>
  <form onSubmit={submit}>
   <div className="sq-head"><div><small>Square customer</small><h3 id="sq-title">{name(row)}</h3></div><button className="outline" type="button" disabled={busy} onClick={cancel}>Close</button></div>
   <div className="sq-body">
    <p>{linked?'Linked to '+linked.business_name+'. ':''}Edits apply to Square only.</p>
    <small>Square ID · {row.id}</small>
    <fieldset disabled={busy}>{fields.map(([k,label,type])=><label key={k}>{label}
     <input value={draft[k]} type={type||'text'} autoComplete="off" maxLength={k==='country'?2:500}
      onChange={e=>set({...draft,[k]:k==='country'?e.target.value.toUpperCase():e.target.value})}/>
    </label>)}</fieldset>
   </div>
   <div className="sq-foot">{error&&<p role="alert">{error}</p>}
    <button className="plain" disabled={busy||!count||!Number.isSafeInteger(row.version)}>{busy?'Saving…':'Save to Square'}</button></div>
  </form>
 </dialog>
}
export default function SquareDirectory({accounts,children,refresh,orders=[],ordersReady,reportData,model,onOpenOrder}){
 const [square,show]=useState(false),[rows,store]=useState([]),[query,search]=useState('')
 const [review,openReview]=useState(null),reviewScroll=useRef(null)
 function showReview(selection){reviewScroll.current=window.scrollY;openReview(selection)}
 useLayoutEffect(()=>{
  if(review)window.scrollTo({top:0,behavior:'instant'})
  else if(reviewScroll.current!==null){window.scrollTo({top:reviewScroll.current,behavior:'instant'});reviewScroll.current=null}
 },[review])
 const [busy,wait]=useState(false),[message,say]=useState(''),[active,edit]=useState(null)
 const sequence=useRef(0)
 useEffect(()=>()=>{sequence.current++},[])
 async function load(){
  const run=++sequence.current
  wait(true);say('');store([])
  try{
   const byId=new Map(),seen=new Set()
   let cursor=null
   do{
    const page=await call({action:'list',cursor})
    if(sequence.current!==run)return
    for(const r of page.customers)byId.set(r.id,r)
    cursor=page.cursor
    if(cursor&&seen.has(cursor))throw Error('Incomplete directory. Refresh Square.')
    seen.add(cursor)
   }while(cursor)
   store([...byId.values()].sort((a,b)=>name(a).localeCompare(name(b))))
  }catch(e){if(sequence.current===run)say(e.message)}
  finally{if(sequence.current===run)wait(false)}
 }
 const linked=new Map(accounts.filter(a=>a.square_customer_id).map(a=>[a.square_customer_id,a]))
 const q=query.trim().toLowerCase()
 const matches=rows.filter(r=>!q||[name(r),contact(r),r.nickname,r.email_address,r.phone_number,location(r),r.id].join(' ').toLowerCase().includes(q)||(/^[+() 0-9.-]+$/.test(q)&&q.match(/\d/)&&r.phone_number.replace(/\D/g,'').includes(q.replace(/\D/g,''))))
 return <AccountReviewContext.Provider value={showReview}>
  <div hidden={!!review}>
  <div className="xmbar">
   <button aria-pressed={!square} onClick={()=>show(false)}>Portal Accounts</button>
   <button aria-pressed={square} onClick={()=>{if(!square){show(true);load()}}}>Square Directory</button>
   {!square&&<button onClick={refresh}>Refresh</button>}
  </div>
  <div hidden={square}><div className="account-page">{children}</div></div>
  {square&&<article className="card sq-directory">
   <div className="row"><h3>Square Customer Directory</h3><button className="plain" disabled={busy} onClick={load}>Refresh Square</button></div>
   <input type="search" aria-label="Search Square customers" placeholder="Type to search" value={query} onChange={e=>search(e.target.value)}/>
   <p role="status">{busy?'Loading Square customers…':message||matches.length+' of '+rows.length+' customers'}</p>
   <div className="queueitems" key={query} aria-label="Square customers" role="region" tabIndex={0}>
    {matches.map(r=><div key={r.id} className="sq-customer-row"><button className="accountrow" onClick={()=>showReview({kind:'square',id:r.id,name:name(r)})}>
     <span><b>{name(r)}</b>{r.company_name&&contact(r)&&<small>{contact(r)}</small>}
     <small>{[r.phone_number,r.email_address].filter(Boolean).join(' · ')}</small><small>{location(r)}</small>
     {linked.has(r.id)&&<small>Linked portal account</small>}</span><span>Review</span>
    </button><button className="outline" type="button" onClick={()=>edit(r)}>Edit</button></div>)}
   </div>
  </article>}
  </div>
  {review&&<AccountReview key={review.kind+':'+review.id} selection={review} {...{accounts,orders,ordersReady,reportData,model,onOpenOrder}} onClose={()=>openReview(null)} onEditSquare={review.kind==='square'&&rows.some(r=>r.id===review.id)?()=>edit(rows.find(r=>r.id===review.id)):undefined}/>}
   {active&&<Editor row={active} linked={linked.get(active.id)} close={()=>edit(null)} saved={r=>{
    store(list=>list.map(a=>a.id===r.id?r:a).sort((a,b)=>name(a).localeCompare(name(b))))
    edit(null);say('Saved to Square · '+name(r));search('')
   }}/>}
 </AccountReviewContext.Provider>
}
