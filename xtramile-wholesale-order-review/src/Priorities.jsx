import React,{useState,useEffect} from 'react'
import {supabase} from './main.jsx'
import {day} from './insights.js'
import {opportunities} from './opportunities.js'

const categories=['Product Fit','Nurture','First Order','Past Due','Reorder','Other']
export function usePriorities(data,directory){
 const [records,set]=useState({}),[busy,lock]=useState(true),[message,say]=useState('')
 async function sync(change){
  lock(true)
  try{
   const {data,error}=await supabase.rpc('xm_sales_actions',change?{change}:{})
   if(error)throw error
   set(data||{});say(change?'Saved · '+({done:'Completed',planned:'Next step confirmed',open:'Open'})[change.stage]:'')
  }catch{say('Could not sync. Refresh actions and review before retrying.')}
  finally{lock(false)}
 }
 useEffect(()=>{sync()},[])
 const today=day(Date.now())
 const all=React.useMemo(()=>{
  const [attention,reorder,growth]=opportunities(data)
  const seen=new Set()
  const excluded=new Set(directory.filter(c=>c.archive?.square).map(c=>c.archive.square))
  return [[...attention,...growth],reorder,growth].map((rows,i)=>{
   const list=rows.map(r=>{
    const item=JSON.stringify([i===1?'reorder':'review',r.accountKey||r.name,r.city,r.last,r.orders,r.name])
    const saved=records[item]
    const category=saved?.category||(i===1?'Reorder':r.overdue?'Past Due':!r.na?'Product Fit':r.orders===1?'First Order':'Nurture')
    return {...r,item,saved,category,stage:saved?.stage==='planned'&&saved.due<=today?'open':saved?.stage||'open'}
   })
   if(i!==2)for(const [item,saved] of Object.entries(records)){
    let key
    try{key=JSON.parse(item)}catch{continue}
    if(!Array.isArray(key)||key.length!==6||key[0]!== (i?'reorder':'review')||list.some(r=>r.item===item)||saved.stage==='open')continue
    list.push({item,saved,name:key[5],city:key[2],last:key[3],category:saved.category,stage:saved.stage==='planned'&&saved.due<=today?'open':saved.stage,archived:true,reason:'Earlier purchase cycle',action:'Review the current account before contacting the buyer.'})
   }
   const rank=r=>r.saved?.due&&r.saved.due<=today?0:r.category==='Past Due'?3:r.category==='First Order'?2:1
   return list.filter(r=>!excluded.has(r.accountKey||JSON.parse(r.item)[1])).filter(r=>!i?(!seen.has(r.item)&&seen.add(r.item)):true).sort((a,b)=>rank(a)-rank(b)||(a.saved?.due||'').localeCompare(b.saved?.due||''))
  })
 },[records,data,today,directory])
 return {all,busy,message,sync,groups:all.map(rows=>rows.filter(r=>r.stage==='open'))}
}
export function Action({r,model,Outreach,accounts,reorder}){
 const [show,toggle]=useState(false),[category,pick]=useState(r.category),[note,write]=useState(r.saved?.note||''),[due,date]=useState(r.saved?.due||'')
 const save=stage=>model.sync({item:r.item,stage,category,note:note.trim(),due:stage==='planned'?due:null,version:r.saved?.changed||null})
 return <div style={{display:'grid',gap:12,marginTop:18}}>
 {reorder&&!r.archived&&<><button aria-expanded={show} onClick={()=>toggle(!show)}>{show?'Close':'Prepare'} Reorder Reminder</button>{show&&<Outreach rows={[r]} accounts={accounts} compact/>}</>}
 <label>Category<select style={{width:'100%'}} value={category} onChange={e=>pick(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>Outcome Or Next Step<textarea style={{width:'100%',display:'block',padding:10,font:'inherit',color:'inherit',background:'transparent',border:'1px solid var(--edge)',borderRadius:8}} rows={3} maxLength={1200} value={note} onChange={e=>write(e.target.value)} placeholder="Buyer feedback, sample request or follow-up plan"/></label>
 <label>Follow-Up Date <input type="date" value={due} onChange={e=>date(e.target.value)}/></label>
 <div className="tools" style={{flexWrap:'wrap'}}>
 <button disabled={model.busy||!note.trim()||!due} onClick={()=>save('planned')}>Confirm Next Step</button>
 <button disabled={model.busy} onClick={()=>save('open')}>{r.saved?.stage&&r.saved.stage!=='open'?'Reopen':'Save As Open'}</button>
 {r.stage!=='done'&&<button disabled={model.busy} onClick={()=>save('done')}>Mark Complete</button>}</div>
 <small>Confirmed steps return to Open on the follow-up date. Completion applies to this purchase cycle.</small>
 </div>
}
export function Filters({scope,limit,stage,status,rows}){
 return <div className="tools" style={{flexWrap:'wrap'}}>
 <select aria-label="Status" value={stage} onChange={e=>status(e.target.value)}>{Object.entries({open:'Open',planned:'Next Steps',done:'Completed',all:'All Statuses'}).map(([v,t])=><option key={v} value={v}>{t} ({rows.filter(r=>v==='all'||r.stage===v).length})</option>)}</select>
 <select aria-label="Category" value={scope} onChange={e=>limit(e.target.value)}><option>All Categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
}
