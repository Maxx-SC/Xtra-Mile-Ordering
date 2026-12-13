import FollowUps from './FollowUps.jsx'
import React,{useState} from 'react'

const dollar=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const money=n=>n==null?'—':dollar.format(n/100)
const margin=r=>r.covered>0&&r.gp!=null?(100*r.gp/r.covered).toFixed(2)+'%':'—'
export function useReport(){
 const [data,set]=useState(null),[state,status]=useState('')
 async function load(file){
   status('Loading…')
   try{
     const result=JSON.parse(await file.text())
     if(typeof result.generated!=='string'||!['Period','Brand','Product','Account'].every(k=>Array.isArray(result[k])&&result[k].every(r=>typeof r.name==='string'&&['gp','covered','revenue','cogs'].every(f=>r[f]===null||Number.isSafeInteger(r[f]))))||!result.Period.some(r=>r.type==='Lifetime'))throw Error()
     for(const key of ['invoices','reorders','sales']){
       if(result[key]!==undefined&&(!Array.isArray(result[key])||!result[key].every(r=>r&&typeof r.name==='string'&&Object.values(r).every(x=>x===null||['boolean','string','number'].includes(typeof x)))))throw Error()
     }
     set(result);status(file?'Local snapshot':'Google Sheets')
   }catch{set(null);status(file?'Invalid snapshot':'Could not refresh. Check admin access and the server connection.')}
 }

 return {data,state,load}
}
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
