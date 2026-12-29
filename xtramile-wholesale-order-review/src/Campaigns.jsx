import {uiLabel} from './uiLabels.js'
import React,{useState,useEffect} from 'react'
import {supabase} from './main.jsx'
import {accountMatches} from './AccountPicker.jsx'
const topics=['New releases','Specials','Discounts']
const field={width:'100%',padding:11,margin:'6px 0 14px',borderRadius:9,background:'var(--paper,white)',color:'var(--ink2,#111)',border:'1px solid var(--edge,#ccc)',font:'inherit'}
const demo=false
function sample(){
 try{return JSON.parse(sessionStorage.getItem('xm-sample-opt-in')||'[]')}catch{return []}
}
export function Preferences({email}){
 const [chosen,set]=useState([]),[status,say]=useState(''),[busy,lock]=useState(true)
 useEffect(()=>{
 let active=true
 async function read(){
 const result=demo?{data:sample()}:await supabase.rpc('xm_email_preferences')
 if(!active)return
 if(result.error){say('Preferences unavailable. Please try later.');return}
 set(result.data||[]);lock(false)
 }
 read().catch(()=>say('Preferences unavailable.'))
 return ()=>{active=false}
 },[])
 async function save(selection=chosen){
 lock(true)
 try{
 if(demo)sessionStorage.setItem('xm-sample-opt-in',JSON.stringify(selection))
 else if((await supabase.rpc('xm_email_preferences',{selection})).error)throw Error()
 set(selection);say(demo?'Sample preferences saved in this tab.':selection.length?'Preferences saved.':'Unsubscribed from all marketing emails.')
 }catch{say('Unable to save. Check your verified account email.')}finally{lock(false)}
 }
 return <details style={{maxWidth:560,margin:'8px auto 0',letterSpacing:'normal',fontSize:14,lineHeight:1.55,color:'var(--quiet,#555)'}} onToggle={e=>{if(e.currentTarget.open)e.currentTarget.scrollIntoView({block:'nearest'})}}><summary style={{cursor:'pointer',display:'inline-block',fontSize:12,fontWeight:500,textDecoration:'underline',textUnderlineOffset:3,padding:'6px 10px'}}>Email Preferences</summary>
 <p>Optional marketing for {demo?'your sample inbox':email} · Uncheck all to unsubscribe. Order emails are separate.</p>
 <fieldset disabled={busy} style={{border:0,padding:0}}>{topics.map(t=><label key={t} style={{display:'inline-flex',gap:7,margin:'0 18px 14px 0',alignItems:'center'}}><input type="checkbox" style={{width:18}} checked={chosen.includes(t)} onChange={()=>{say('');set(chosen.includes(t)?chosen.filter(x=>x!==t):[...chosen,t])}}/>{t}</label>)}<button style={{background:'var(--ink2,#111)',color:'var(--paper,white)',padding:'10px 16px',borderRadius:8}} onClick={()=>save()}>Save Preferences</button><button className="plain" onClick={()=>save([])}>Unsubscribe from All</button></fieldset><p role="status">{status}</p></details>
}
const examples=[
 ['New at Xtra-Mile — [product]','Meet [product], available in [flavors]. Reply for samples or case pricing.'],
 ['This week’s special — [offer]','This week we’re featuring [offer]. Available through [date]. Reply with the cases you’d like.'],
 ['Save [amount] on [product]','Order [quantity] cases by [date] to receive [discount]. Reply to reserve your order.']
]
export default function Campaigns({accounts=[]}){
 const [topic,set]=useState(0),[subject,title]=useState(''),[body,write]=useState(''),[review,show]=useState(null),[status,say]=useState(''),[busy,lock]=useState(false)
 const [id,identify]=useState(null)
 function reset(){show(null);say('');identify(null)}
 async function run(send){
 if(busy)return
 lock(true);say('')
 try{
 const key=id||crypto.randomUUID();identify(key)
 if(demo){show({count:[3,2,1][topic]+Number(sample().includes(topics[topic])),address:'Sample mailing address'});return}
 const {data:{session}}=await supabase.auth.getSession()
 const res=await fetch('/api/campaigns',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({topic:topics[topic],subject,body,id:key,approval:send?review.token:null})})
 const result=await res.json()
 if(!res.ok){say(result.error||'Campaign unavailable.');show(null);return}
 if(send){say(result.count+' messages accepted for delivery.');show(null);title('');write('');identify(null)}
 else show(result)
 }catch{say(send?'Delivery status unknown. Check provider activity before retrying.':'Unable to load audience.')}finally{lock(false)}
 }
 const valid=subject.trim()&&body.trim()&&!/[\[\]]/.test(subject+body)
 return <>{!demo&&<Onboarding accounts={accounts}/>}<div className="salesgrid"><article className="card">
 <h3>Email Campaigns</h3><p>Audience: subscribers to the selected topic.</p>
 <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <label>Campaign type<select style={field} value={topic} onChange={e=>{set(Number(e.target.value));reset()}}>{topics.map((t,i)=><option key={t} value={i}>{uiLabel(t)}</option>)}</select></label>
 <button className="plain" disabled={!!(subject||body)} onClick={()=>{title(examples[topic][0]);write(examples[topic][1]);reset()}}>Use Starter Template</button>
 <label style={{display:'block',marginTop:14}}>Subject<input style={field} maxLength={140} value={subject} onChange={e=>{title(e.target.value);reset()}}/></label>
 <label>Message<textarea style={field} rows={8} maxLength={4000} value={body} onChange={e=>{write(e.target.value);reset()}}/></label>
 {/[\[\]]/.test(subject+body)&&<p role="status">Placeholder text remains.</p>}
 <button className="plain" disabled={!valid} onClick={()=>run(false)}>Review Audience</button>
 </fieldset><p role="status">{status}</p></article>
 <article className="card"><h3>{review?review.count+' Opted-In Recipients':'Email Preview'}</h3><p>{topics[topic]} · {demo?'Sample audience':'Individual delivery'}</p>
 <div style={{background:'var(--soft)',borderRadius:12,padding:18,overflowWrap:'anywhere'}}><strong>{subject||'Your subject line'}</strong><p style={{whiteSpace:'pre-wrap'}}>{body||'Your message will appear here.'}</p><hr/><small>Xtra-Mile Beverage Company · Promotional email<br/>{review?.address||'Business mailing address'}<br/>Unsubscribe from marketing emails</small></div>
 <p>{demo?'Preview only · Sending disabled':'Audience changes require another review.'}</p>
 <button className="plain" disabled={busy||demo||!review?.count||!review?.enabled} onClick={()=>run(true)}>Send Campaign{review?' to '+review.count:''}</button>
 {review&&!demo&&!review.enabled&&<p>Delivery is not configured.</p>}</article></div></>
}

const invite=[`Hi there,

I’m excited to introduce Xtra-Mile’s new wholesale ordering portal. Please create an account and use it for all future Xtra-Mile orders. You’ll have everything in one dashboard, from your next restock to a question about a delivery.

1. Visit `, <a key="portal" href="https://xtra-mile-ordering.vercel.app/" target="_blank" rel="noopener noreferrer" style={{color:'inherit',fontWeight:600,textDecoration:'underline'}}>Xtra-Mile's Partner Ordering Portal</a>, ` and choose “New to Xtra-Mile? Apply for access”.
2. Enter your business email, choose a password and complete your contact and delivery details. Please use the address for the location that receives your orders.
3. Check your inbox to verify your email. Once approved, sign in and choose Shop Beverages. Add cases by flavor, review your order, request a delivery date and submit.

Ready for a refill? Use My Orders to check past purchases and track orders. Sales & Margins helps you review the numbers behind your product mix. In Support & Samples, you can ask a question or request a new flavor to try without leaving the dashboard.

Need help getting started? Call (703) 731-1334 or email hello@xtra-milebeverage.com and I’ll walk you through it.

Thanks for supporting our local business!

Maxx Baldino
Xtra-Mile Beverage Company`]
const footer='Xtra-Mile portal announcement · Reply UNSUBSCRIBE to stop marketing emails. Order updates are separate.'
function Onboarding({accounts}){
 const [accountQuery,searchAccount]=useState('')
 const [cfg,config]=useState(null),[queue,rows]=useState([]),[status,say]=useState(''),[busy,lock]=useState(false),[people,list]=useState(null),[dirty,edit]=useState(false)
 async function load(operation='read',target=null){
  lock(true);say('')
  try{
   const save=operation==='save'
   const result=await supabase.rpc('xm_welcome_campaign',save?{draft:cfg}:{})
   if(result.error||!result.data)throw Error()
   config(result.data);edit(false)
   const q=await supabase.rpc('xm_welcome_queue',{operation:save?'read':operation,target})
   if(q.error)throw Error()
   rows(q.data)
   if(save)say('Welcome settings saved.')
   if(operation==='claim')say(q.data.some(r=>r.customer===target&&r.claimed)?'Reserved for one email.':'Recipient unavailable. Do not send.')
  }catch{rows([]);say('Unable to confirm. Refresh before continuing.')}finally{lock(false)}
 }
 useEffect(()=>{load()},[])
 async function merge(){
  lock(true);list(null);say('')
  try{
   let cursor=null
   const seen=new Set(),emails=new Set()
   do{
    if(seen.has(cursor))throw Error()
    seen.add(cursor)
    const {data,error}=await supabase.functions.invoke('xm-square-directory',{body:{action:'list',cursor}})
    if(error||!Array.isArray(data?.customers))throw Error()
    for(const r of data.customers){
     const addr=r.email_address?.trim().toLowerCase()
     if(/^[^@\s,;<>]+@[^@\s,;<>]+\.[a-z]{2,}$/.test(addr)&&!/@(example\.(com|net|org)|xtra-milebeverage\.com)$/.test(addr)&&!/\b(test|validation|demo|sandbox)\b/i.test([addr,r.company_name,r.nickname,r.given_name,r.family_name].join(' ')))emails.add(addr)
    }
    cursor=data.cursor
   }while(cursor)
   const {data,error}=await supabase.rpc('xm_welcome_queue',{operation:'directory',directory:[...emails]})
   if(error)throw Error()
   list(data.sort())
  }catch{say('Directory review incomplete. Try again.')}finally{lock(false)}
 }
 function change(p){config({...cfg,...p});edit(true);say('')}
 const accountById=new Map(accounts.map(a=>[a.id,a]))
 const matchingQueue=queue.filter(r=>accountMatches({...accountById.get(r.customer),email:r.address},accountQuery))
 return <article className="card" style={{marginBottom:18,overflowWrap:'anywhere'}}>
 <h3>New Customer Welcome</h3>
 <fieldset disabled={busy} style={{padding:0,border:0,minWidth:0}}>
 {cfg&&<>
 <label style={{display:'flex',alignItems:'center',gap:10}}><input style={{width:18}} type="checkbox" checked={cfg.enabled} onChange={e=>change({enabled:e.target.checked})}/>Automatically enroll new customers</label>
 <p>Welcome emails: approved, verified accounts only. Off pauses the queue. New accounts receive marketing unless opted out.</p>
 <details><summary>Welcome Letter &amp; Ordering Tutorial</summary>
 <label>Welcome subject<input style={field} maxLength={140} value={cfg.subject} onChange={e=>change({subject:e.target.value})}/></label>
 <label>Welcome message<textarea style={field} rows={16} maxLength={4000} value={cfg.message} onChange={e=>change({message:e.target.value})}/></label>
 <small>Account instructions only. Promotional edits require separate review.</small></details>
 <button className="plain" disabled={!dirty||!cfg.subject.trim()||!cfg.message.trim()} onClick={()=>load('save')}>Save Welcome Settings</button>
 </>}
 <button className="plain" disabled={dirty} onClick={()=>load()}>Refresh Welcome Queue</button>
 <p role="status">{status}</p>
 {cfg&&<details><summary>Welcome Queue ({queue.length})</summary>
 <p>Reserve once before sending through Gmail. Mark sent only after confirming delivery to Gmail. Reserved addresses are held for review.</p>
 <label>Search account name<input type="search" style={field} value={accountQuery} placeholder="Type to search" onChange={e=>searchAccount(e.target.value)}/></label>
 {accountQuery.trim()&&!matchingQueue.length&&<p>No matching accounts.</p>}
 {matchingQueue.map(r=><div key={r.customer}>{accountById.get(r.customer)?.business_name&&<strong>{accountById.get(r.customer).business_name} · </strong>}{r.address} · {r.claimed?'Reserved':'Ready'} <button className="plain" disabled={dirty||!cfg.enabled} onClick={()=>load(r.claimed?'sent':'claim',r.customer)}>{(r.claimed?'Mark sent ':'Reserve ')+r.address}</button></div>)}</details>}
 <hr/>
 <details><summary>Portal Announcement · Review Only</summary>
 <h3>Meet Your New Xtra-Mile Ordering Dashboard</h3>
 <p style={{whiteSpace:'pre-wrap'}}>{invite}</p><small>{footer}</small>
 <p>Add a postal address before promotional delivery. Review Square unsubscribes, previous requests and business contacts before sending. Excludes portal records and saved preferences. No signups or emails are created.</p>
 <button className="plain" onClick={merge}>Merge Square Emails for Review</button>
 {people&&<details><summary>{people.length} Unique Candidates</summary>{people.map(p=><div key={p}>{p}</div>)}</details>}
 </details></fieldset></article>
}
