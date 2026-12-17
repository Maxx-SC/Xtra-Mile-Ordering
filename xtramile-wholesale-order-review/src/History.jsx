import {attentionCases} from './attention.js'
import MobileFold from './MobileFold.jsx'
import FollowUps,{ReportTable} from './FollowUps.jsx'
import React,{useState} from 'react'
import {supabase} from './main.jsx'
const dollar=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const money=n=>n==null?'—':dollar.format(n/100)
const margin=r=>r.covered>0&&r.gp!=null?(100*r.gp/r.covered).toFixed(2)+'%':'—'
export function useReport(){
 const [data,set]=useState(null),[state,status]=useState('')
 async function load(file){
   status('Loading…')
   try{
     let result
     if(file){
       result=JSON.parse(await file.text())
     }else{
       const {data:{session}}=await supabase.auth.getSession()
       const response=await fetch('/api/history',{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store',redirect:'error'})
       if(!response.ok)throw Error()
       result=await response.json()
     }
     if(typeof result.generated!=='string'||!['Period','Brand','Product','Account'].every(k=>Array.isArray(result[k])&&result[k].every(r=>typeof r.name==='string'&&['gp','covered','revenue','cogs'].every(f=>r[f]===null||Number.isSafeInteger(r[f]))))||!result.Period.some(r=>r.type==='Lifetime'))throw Error()
     for(const key of ['invoices','reorders','sales']){
       if(result[key]!==undefined&&(!Array.isArray(result[key])||!result[key].every(r=>r&&typeof r.name==='string'&&Object.values(r).every(x=>x===null||['boolean','string','number'].includes(typeof x)))))throw Error()
     }
     if(result.caseRows&&result.sales){
       const indexed=new Map()
       for(const row of result.caseRows){
         if(typeof row.flavor!=='string'||typeof row.brand!=='string'||![row.size,row.cases,row.unknown,row.open].every(Number.isFinite))throw Error()
         if(!indexed.has(row.account))indexed.set(row.account,[])
         indexed.get(row.account).push(row)
       }
       for(const r of result.sales)r.caseRows=indexed.get(r.accountKey)||[]
       for(const r of result.attention||[])r.caseRows=attentionCases(indexed.get(r.accountKey))
     }
     set(result);status(file?'Local snapshot':'Google Sheets')
   }catch{set(null);status(file?'Invalid snapshot':'Could not refresh. Check admin access and the server connection.')}
 }
 React.useEffect(()=>{load()},[])
 return {data,state,load}
}
export default function History({data}){
 const [view,change]=useState('Monthly'),[query,search]=useState('')
 const total=data?.Period.find(r=>r.type==='Lifetime')
 const rows=(data?.[view]||data?.Period.filter(r=>r.type===view)||[]).filter(r=>r.name.toLowerCase().includes(query.trim().toLowerCase()))
 return <div className="xmhistory">
   {total&&<>
     <MobileFold title="Lifetime totals" className="no-desktop-heading"><div className="stats">{[['Lifetime Revenue',money(total.revenue)],['Mapped Gross Profit',money(total.gp)],['Mapped Margin',margin(total)]].map(([k,v])=><div key={k}><strong>{v}</strong><span>{k}</span></div>)}</div>
     <p>Revenue without costs · {money(total.revenue==null||total.covered==null?null:total.revenue-total.covered)}. Margin uses only revenue with mapped costs.</p></MobileFold>
     <div className="xmbar"><select aria-label="Sales breakdown" value={view} onChange={e=>{change(e.target.value);search('')}}>{['Annual','Quarterly','Monthly','Weekly','Brand','Account','Product'].map(k=><option value={k} key={k}>{k}{data[k]?' · lifetime':''}</option>)}</select>
     <input aria-label="Filter history" placeholder="Filter results" type="search" value={query} onChange={e=>search(e.target.value)}/></div>
     <ReportTable columns={[view,'Revenue','Known costs','Mapped profit','Margin']} rows={rows}
       values={r=>[r.name,money(r.revenue),money(r.cogs),money(r.gp),margin(r)]}/>{!rows.length&&<p>No matches.</p>}
     <FollowUps data={data} money={money}/>
   </>}
 </div>
}
