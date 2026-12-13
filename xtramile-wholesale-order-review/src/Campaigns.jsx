import React,{useState,useEffect} from 'react'
import {supabase} from './main.jsx'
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
 async function save(){
 lock(true)
 try{
 if(demo)sessionStorage.setItem('xm-sample-opt-in',JSON.stringify(chosen))
 else if((await supabase.rpc('xm_email_preferences',{selection:chosen})).error)throw Error()
 say(demo?'Sample preferences saved in this tab.':chosen.length?'Preferences saved.':'Unsubscribed from all marketing emails.')
 }catch{say('Unable to save. Check your verified account email.')}finally{lock(false)}
 }
 return <details style={{maxWidth:560,margin:'8px auto 0',letterSpacing:'normal',fontSize:14,lineHeight:1.55,color:'var(--quiet,#555)'}} onToggle={e=>{if(e.currentTarget.open)e.currentTarget.scrollIntoView({block:'nearest'})}}><summary style={{cursor:'pointer',display:'inline-block',fontSize:12,fontWeight:500,textDecoration:'underline',textUnderlineOffset:3,padding:'6px 10px'}}>Email preferences</summary>
 <p>Choose which marketing emails Xtra-Mile may send to {demo?'your sample inbox':email}. Optional. Uncheck all and save to unsubscribe. Order emails are separate.</p>
 <fieldset disabled={busy} style={{border:0,padding:0}}>{topics.map(t=><label key={t} style={{display:'inline-flex',gap:7,margin:'0 18px 14px 0',alignItems:'center'}}><input type="checkbox" style={{width:18}} checked={chosen.includes(t)} onChange={()=>{say('');set(chosen.includes(t)?chosen.filter(x=>x!==t):[...chosen,t])}}/>{t}</label>)}<button style={{background:'var(--ink2,#111)',color:'var(--paper,white)',padding:'10px 16px',borderRadius:8}} onClick={save}>Save preferences</button></fieldset><p role="status">{status}</p></details>
}
const examples=[
 ['New at Xtra-Mile — [product]','Meet [product], available in [flavors]. Reply for samples or case pricing.'],
 ['This week’s special — [offer]','This week we’re featuring [offer]. Available through [date]. Reply with the cases you’d like.'],
 ['Save [amount] on [product]','Order [quantity] cases by [date] to receive [discount]. Reply to reserve your order.']
]
export default function Campaigns(){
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
 return <div className="salesgrid"><article className="card">
 <h3>Email Campaigns</h3><p>Only retailers who opted into the selected topic are included. Reorder contacts are separate.</p>
 <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <label>Campaign type<select style={field} value={topic} onChange={e=>{set(Number(e.target.value));reset()}}>{topics.map((t,i)=><option key={t} value={i}>{t}</option>)}</select></label>
 <button className="plain" disabled={!!(subject||body)} onClick={()=>{title(examples[topic][0]);write(examples[topic][1]);reset()}}>Use starter template</button>
 <label style={{display:'block',marginTop:14}}>Subject<input style={field} maxLength={140} value={subject} onChange={e=>{title(e.target.value);reset()}}/></label>
 <label>Message<textarea style={field} rows={8} maxLength={4000} value={body} onChange={e=>{write(e.target.value);reset()}}/></label>
 {/[\[\]]/.test(subject+body)&&<p>Replace the bracketed details before review.</p>}
 <button className="plain" disabled={!valid} onClick={()=>run(false)}>Review audience</button>
 </fieldset><p role="status">{status}</p></article>
 <article className="card"><h3>{review?review.count+' Opted-In Recipients':'Email Preview'}</h3><p>{topics[topic]} · {demo?'Sample audience':'Individual delivery'}</p>
 <div style={{background:'var(--soft)',borderRadius:12,padding:18,overflowWrap:'anywhere'}}><strong>{subject||'Your subject line'}</strong><p style={{whiteSpace:'pre-wrap'}}>{body||'Your message will appear here.'}</p><hr/><small>Xtra-Mile Beverage Company · Promotional email<br/>{review?.address||'Business mailing address'}<br/>Unsubscribe from marketing emails</small></div>
 <p>{demo?'Preview only. Sending is disabled. Try Email updates in the retailer view to change the sample audience.':'Review the message and recipient count before sending. Audience changes require another review.'}</p>
 <button className="plain" disabled={busy||demo||!review?.count||!review?.enabled} onClick={()=>run(true)}>Send campaign{review?' to '+review.count:''}</button>
 {review&&!demo&&!review.enabled&&<p>Delivery is not configured.</p>}</article></div>
}
