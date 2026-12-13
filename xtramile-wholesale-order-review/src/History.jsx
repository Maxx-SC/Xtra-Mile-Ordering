import FollowUps from './FollowUps.jsx'
import React,{useState} from 'react'
const totalRow={revenue:51600,covered:51600,gp:18400,cogs:33200}
const sample={generated:'Sample only',Period:[{...totalRow,name:'Lifetime',type:'Lifetime'},...['Annual','Quarterly','Monthly','Weekly'].map(type=>({...totalRow,type,name:'Example '+type}))],Brand:[{...totalRow,name:'Sample Sparkling',revenue:25200,covered:25200,gp:9200,cogs:16000},{...totalRow,name:'Sample Tea',revenue:26400,covered:26400,gp:9200,cogs:17200}],Account:[{name:'Sample Market',revenue:35400,covered:35400,gp:12400,cogs:23000},{name:'Demo Cafe',revenue:16200,covered:16200,gp:6000,cogs:10200}],Product:['Citrus','Pear','Hibiscus'].map((name,i)=>({name,revenue:[9000,16200,26400][i],covered:[9000,16200,26400][i],gp:[3200,6000,9200][i],cogs:[5800,10200,17200][i]})),reorders:[{name:'Sample Market',na:true,priority:'Due now',last:'Oct 1',expected:'Oct 15',brands:'Sample Tea',estimate:9000,gp:3200,overdue:26400}],invoices:[{name:'Sample Market',number:'DEMO-2',due:'Oct 10',balance:26400,days:12,bucket:'1–30 days'}]}
const dollar=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const money=n=>n==null?'—':dollar.format(n/100)
const margin=r=>r.covered>0&&r.gp!=null?(100*r.gp/r.covered).toFixed(2)+'%':'—'
export default function History(){
 const [data,set]=useState(sample),[state,status]=useState('Demo'),[view,change]=useState('Monthly'),[query,search]=useState('')
 const total=data?.Period.find(r=>r.type==='Lifetime')
 const rows=(data?.[view]||data?.Period.filter(r=>r.type===view)||[]).filter(r=>r.name.toLowerCase().includes(query.trim().toLowerCase()))
 return <details className="xmhistory">
   <summary>Square sales &amp; profitability</summary>
   <p role="status">{state} {data&&' · Generated '+data.generated}</p>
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
 </details>
}
