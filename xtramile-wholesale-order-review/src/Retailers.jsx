import React,{useState} from 'react'
import {RequestReset} from './AccountTools.jsx'
import './retailers.css'
const address=c=>[c.delivery_address,c.city,c.state,c.zip_code].filter(Boolean).join(', ')
const clean=v=>String(v||'').toLowerCase().trim()
function Compare({c,rows,busy,updateCustomer}){
 return <section className="xm-compare">
 <h4>Review existing Square customers</h4>
 <p>Choose the same business and location. Approval updates the selected Square profile with the application and keeps its customer ID and sales history. Other matches stay separate.</p>
 {rows.map(r=><article key={r.id}>
 <strong>Square · {r.company||r.contact||r.email} · {r.id.slice(-6)}</strong>
 <div className="xm-diff"><b>Application</b><b>Square now</b>
 {[[c.business_name,r.company],[c.contact_name,r.contact],[c.email,r.email],[c.phone,r.phone],[address(c),r.address]].map(([a,b],i)=><React.Fragment key={i}><span className={a&&clean(a)!==clean(b)?'changed':''}>{a||'Keep existing'}</span><span>{b||'—'}</span></React.Fragment>)}</div>
 {r.blocked?<p>Unavailable for linking. Check the existing account and Square reference.</p>:<button disabled={busy} className="primary" onClick={()=>updateCustomer(c,'approved',r)}>Approve &amp; update Square</button>}
 </article>)}</section>
}
export default function Retailers({active,inactive,archived,showArchive,query,filterAccounts,readiness,directory,busy,updateCustomer,toggleArchive,uid,ProfileRequest}){
 const [filter,set]=useState('All'),[expanded,open]=useState('')
 const groups={All:active,Pending:active.filter(c=>c.approval_status==='pending'),Approved:active.filter(c=>c.approval_status==='approved'),Rejected:active.filter(c=>c.approval_status==='rejected'),Archived:inactive}
 const tab=archived?'Archived':filter
 const rows=groups[tab].filter(c=>clean([c.business_name,c.contact_name,c.email,c.city,c.phone,c.delivery_address].join(' ')).includes(clean(query))).sort((a,b)=>Number(b.approval_status==='pending')-Number(a.approval_status==='pending')||a.business_name.localeCompare(b.business_name))
 return <section className="card xm-retail">
 <div className="account-top"><h3>Retailer Accounts</h3></div>
 <div className="xm-filter">{Object.entries(groups).map(([k,v])=><button key={k} aria-pressed={tab===k} onClick={()=>{set(k==='Archived'?'All':k);showArchive(k==='Archived');open('')}}>{k} · {v.length}</button>)}</div>
 <input type="search" aria-label="Search retailer accounts" placeholder="Search accounts or contacts" value={query} onChange={e=>filterAccounts(e.target.value)}/>
 {!rows.length&&<p>No matching accounts.</p>}
 {rows.map(c=>{
 const pending=c.approval_status==='pending'&&!archived
 const info=readiness?.[c.id],status=directory[c.id],choices=status?.version===c.updated_at&&pending?status.candidates:null
 const wait=c.user_id&&!c.is_test&&pending&&!info?.verified
 const expandedRow=expanded===c.id
 return <article key={c.id} className="xm-retailer">
 <div className="xm-acctrow">
 <div><strong>{c.business_name}</strong><small>{[c.contact_name,c.city].filter(Boolean).join(' · ')||c.email}</small></div>
 <div><b className={'xm-state '+c.approval_status}>{archived?'Archived':c.approval_status}</b>
 <small>{c.is_test?'Test account':wait?info?'Awaiting email verification':'Refresh to verify email':!c.user_id?'No portal login':c.square_customer_id?'Square linked':pending?'Email verified':'Square unlinked'}</small></div>
 <div className="xm-tools">
 {archived?<button className="outline" disabled={busy} onClick={()=>toggleArchive(c)}>Restore</button>:pending&&!wait&&!choices?.length&&<button className="primary" disabled={busy} onClick={()=>updateCustomer(c,'approved')}>Approve</button>}
 <button className="outline" aria-expanded={expandedRow} onClick={()=>open(expandedRow?'':c.id)}>{expandedRow?'Close':'Details'}</button></div>
 </div>
 {typeof status==='string'&&status&&<p role="status">{status}</p>}
 {choices?.length>0&&!wait&&<Compare {...{c,busy,updateCustomer}} rows={choices}/>}
 {expandedRow&&<div className="xm-more">
 <div>{c.email} · {c.phone||'No phone on file'}</div><p>{address(c)}</p>
 {archived?<p>Previously {c.archive.previous} · Archived {new Date(c.archive.at).toLocaleDateString()}</p>:<>
 {info?.welcome&&<p>Welcome email · {info.welcome}</p>}
 <ProfileRequest account={c}/>
 <div className="xm-tools">
 {!c.is_test&&c.approval_status!=='rejected'&&!wait&&<button className="outline" disabled={busy} onClick={()=>updateCustomer(c,'check')}>Check Square</button>}
 {c.user_id&&<RequestReset account={c}/>}
 {!pending&&<button className="outline" disabled={busy} onClick={()=>updateCustomer(c,'pending')}>Move to pending</button>}
 {pending&&<button className="outline" disabled={busy} onClick={()=>updateCustomer(c,'rejected')}>Reject</button>}
 {c.user_id!==uid&&<button className="outline" disabled={busy} onClick={()=>toggleArchive(c)}>Archive</button>}
 </div></>}
 </div>}</article>
 })}
 </section>
}
