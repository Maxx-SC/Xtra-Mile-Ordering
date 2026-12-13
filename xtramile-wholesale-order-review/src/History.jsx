import FollowUps from './FollowUps.jsx'
import React,{useState} from 'react'
import {sample} from './sampleReport.js'
export function useReport(){return {data:sample,state:'Sample data'}}
const dollar=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const money=n=>n==null?'—':dollar.format(n/100)
const margin=r=>r.covered>0&&r.gp!=null?(100*r.gp/r.covered).toFixed(2)+'%':'—'
export default function History({data}){
 const [view,change]=useState('Monthly'),[query,search]=useState('')
 const total=data?.Period.find(r=>r.type==='Lifetime')
 const rows=(data?.[view]||data?.Period.filter(r=>r.type===view)||[]).filter(r=>r.name.toLowerCase().includes(query.trim().toLowerCase()))
 return <div className="xmhistory">
   {total&&<>
     <div className="stats">{[['Lifetime revenue',money(total.revenue)],['Mapped gross profit',money(total.gp)],['Mapped margin',margin(total)]].map(([k,v])=><div key={k}><strong>{v}</strong><span>{k}</span></div>)}</div>
     <p>Revenue without costs · {money(total.revenue==null||total.covered==null?null:total.revenue-total.covered)}. Margin uses only revenue with mapped costs.</p>
     <div className="xmbar"><select aria-label="Sales breakdown" value={view} onChange={e=>{change(e.target.value);search('')}}>{['Annual','Quarterly','Monthly','Weekly','Brand','Account','Product'].map(k=><option value={k} key={k}>{k}{data[k]?' · lifetime':''}</option>)}</select>
     <input aria-label="Filter history" placeholder="Filter results" type="search" value={query} onChange={e=>search(e.target.value)}/></div>
     <div className="xmtable"><table><thead><tr>{[view,'Revenue','Known costs','Mapped profit','Margin'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
       {rows.map((r,i)=><tr key={i}><td>{r.name}</td><td>{money(r.revenue)}</td><td>{money(r.cogs)}</td><td>{money(r.gp)}</td><td>{margin(r)}</td></tr>)}
     </tbody></table></div>{!rows.length&&<p>No matches.</p>}
     <FollowUps data={data} money={money}/>
   </>}
 </div>
}
