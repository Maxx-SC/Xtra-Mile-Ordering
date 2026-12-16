import MobileFold from './MobileFold.jsx'
import React,{useState} from 'react'
export default function FollowUps({data,money}){
 const [tab,set]=useState('NA History'),[q,search]=useState('')
 if(!data.reorders||!data.invoices)return <p>This snapshot has sales only. Refresh or open an updated snapshot to view account follow-ups.</p>
 const aging=tab==='Invoice Aging'
 const rows=(aging?data.invoices:data.reorders).filter(r=>(tab!=='NA History'||r.na)&&[r.name,r.brands,r.city,r.number,r.priority].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const columns=aging?['Account','Invoice','Due','Days late','Balance','Aging']:['Account','Priority','Last order','Expected','Top brands','Est. order','Est. profit','Overdue']
 return <MobileFold title="Account Follow-Ups">
  <div className="xmbar">{['NA History','All Accounts','Invoice Aging'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{set(t);search('')}}>{t}</button>)}<input aria-label="Find follow-ups" type="search" placeholder="Account, city, brand or invoice" value={q} onChange={e=>search(e.target.value)}/></div>
  <p>{rows.length} matches · {aging?money(rows.reduce((n,r)=>n+r.balance,0))+' outstanding · '+money(rows.reduce((n,r)=>n+(r.days>0?r.balance:0),0))+' overdue':'Forecasts use historical orders. NA history includes accounts with a non-alcoholic brand among their top brands. Estimates may include other purchases.'}</p>
  <ReportTable columns={columns} rows={rows} values={r=>aging?[r.name,r.number,r.due,r.days==null?'—':Math.max(0,r.days),money(r.balance),r.bucket]:[r.name,r.priority,r.last,r.expected,r.brands,money(r.estimate),money(r.gp),money(r.overdue)]}/>
 </MobileFold>
}

export function ReportTable({columns,rows,values}){
 return <div className="xmtable report-list" key={columns[0]+columns[1]} tabIndex={0} aria-label={columns[0]+' results'} role="region">
  <table role="table">
   <thead role="rowgroup"><tr role="row">{columns.map(c=><th scope="col" role="columnheader" key={c}>{c}</th>)}</tr></thead>
   <tbody role="rowgroup">{rows.map((row,i)=><tr role="row" key={i}>
    {values(row).map((v,j)=><td role="cell" key={columns[j]}>
     <span className="report-label" aria-hidden="true">{columns[j]}</span>
     <span>{v||v===0?v:'—'}</span>
    </td>)}
   </tr>)}</tbody>
  </table>
 </div>
}
