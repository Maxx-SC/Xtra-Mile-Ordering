import React,{useState,useEffect} from 'react'
import {supabase} from './main.jsx'
const topics=['New releases','Specials','Discounts']
const field={width:'100%',padding:11,margin:'6px 0 14px',borderRadius:9,background:'var(--paper,white)',color:'var(--ink2,#111)',border:'1px solid var(--edge,#ccc)',font:'inherit'}
const demo=true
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
 const {data,error}=await supabase.rpc('xm_marketing_list',{category:topics[topic]})
 if(error||!Array.isArray(data))throw Error()
 show({count:new Set(data).size})
 }catch{say(send?'Delivery status unknown. Check provider activity before retrying.':'Unable to load audience.')}finally{lock(false)}
 }
 const valid=subject.trim()&&body.trim()&&!/[\[\]]/.test(subject+body)
 return <div className="salesgrid"><article className="card">
 <h3>Email campaigns</h3><p>Only retailers who opted into the selected topic are included. Reorder contacts are separate.</p>
 <fieldset disabled={busy} style={{border:0,padding:0,minWidth:0}}>
 <label>Campaign type<select style={field} value={topic} onChange={e=>{set(Number(e.target.value));reset()}}>{topics.map((t,i)=><option key={t} value={i}>{t}</option>)}</select></label>
 <button className="plain" disabled={!!(subject||body)} onClick={()=>{title(examples[topic][0]);write(examples[topic][1]);reset()}}>Use starter template</button>
 <label style={{display:'block',marginTop:14}}>Subject<input style={field} maxLength={140} value={subject} onChange={e=>{title(e.target.value);reset()}}/></label>
 <label>Message<textarea style={field} rows={8} maxLength={4000} value={body} onChange={e=>{write(e.target.value);reset()}}/></label>
 {/[\[\]]/.test(subject+body)&&<p>Replace the bracketed details before review.</p>}
 <button className="plain" disabled={!valid} onClick={()=>run(false)}>Review audience</button>
 </fieldset><p role="status">{status}</p></article>
 <article className="card"><h3>{review?review.count+' opted-in recipients':'Email preview'}</h3><p>{topics[topic]} · {demo?'Live consent count':'Individual delivery'}</p>
 <div style={{background:'var(--soft)',borderRadius:12,padding:18,overflowWrap:'anywhere'}}><strong>{subject||'Your subject line'}</strong><p style={{whiteSpace:'pre-wrap'}}>{body||'Your message will appear here.'}</p><hr/><small>Xtra-Mile Beverage Company · Promotional email<br/>{review?.address||'Business mailing address'}<br/>Unsubscribe from marketing emails</small></div>
 <p>{demo?'Preview only. Sending is disabled. Only verified opt-ins are counted.':'Review the message and recipient count before sending. Audience changes require another review.'}</p>
 <button className="plain" disabled={busy||demo||!review?.count||!review?.enabled} onClick={()=>run(true)}>Send campaign{review?' to '+review.count:''}</button>
 {review&&!demo&&!review.enabled&&<p>Delivery is not configured.</p>}</article></div>
}
