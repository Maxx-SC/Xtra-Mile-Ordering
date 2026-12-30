import {AccountReviewLink} from './AccountReview.jsx'
import MergeReview from './MergeReview.jsx'
import AccountSelection,{useSelection} from './AccountSelection.jsx'
import React,{useEffect,useRef,useState} from 'react'
import {RowActivation} from './Activation.jsx'
import {RequestReset} from './AccountTools.jsx'
import LoginRecovery from './LoginRecovery.jsx'
import './retailers.css'
const address=c=>[c.delivery_address,c.city,c.state,c.zip_code].filter(Boolean).join(', ')
const clean=v=>String(v||'').toLowerCase().trim()
function Compare({c,rows,busy,updateCustomer,allowSeparate}){
 return <section className="xm-compare">
 <h4>Review Existing Square Customers</h4>
 <p>Approval updates the selected Square profile. Its customer ID and sales history stay intact.</p>
 {rows.map(r=><article key={r.id}>
 <strong>Square · {r.company||r.contact||r.email} · {r.id.slice(-6)}</strong>
 <div className="xm-diff"><b>Application</b><b>Square now</b>
 {[[c.business_name,r.company],[c.contact_name,r.contact],[c.contact_email||c.email,r.email],[c.phone,r.phone],[address(c),r.address]].map(([a,b],i)=><React.Fragment key={i}><span className={a&&clean(a)!==clean(b)?'changed':''}>{a||'Keep existing'}</span><span>{b||'—'}</span></React.Fragment>)}</div>
 {r.blocked?<p>Unavailable for linking. Check the existing account and Square reference.</p>:<button disabled={busy} className="primary" onClick={()=>updateCustomer(c,'approved',r)}>Approve &amp; Update Square</button>}
 </article>)}{allowSeparate&&<button className="outline" disabled={busy} onClick={()=>updateCustomer(c,'approved',{separate:true})}>Create Separate Square Customer</button>}</section>
}
const limits={email:254,contact_email:254,phone:35,delivery_address:250,state:2,zip_code:10}
const autocomplete={email:'email',contact_email:'email',business_name:'organization',contact_name:'name',phone:'tel',delivery_address:'street-address',city:'address-level2',state:'address-level1',zip_code:'postal-code'}
const profileValues=(account,fields)=>Object.fromEntries(fields.map(([key])=>[key,key==='business_name'&&account.unnamed?'':account[key]||'']))
function EditAccount({account,fields:profileFields,busy,save,onClose}){
 const [original,setOriginal]=useState(account)
 const emailKey=original.user_id?'contact_email':'email'
 const fields=[...profileFields.slice(0,2),[emailKey,original.user_id?'Contact Email':'Activation Email'],...profileFields.slice(2)]
 const [values,setValues]=useState(()=>profileValues(account,fields))
 const [message,say]=useState(null)
 const saving=useRef(false)
 const baseline=profileValues(original,fields)
 const changed=fields.filter(([key])=>values[key].trim()!==baseline[key].trim())
 const stale=account.updated_at!==original.updated_at
 async function submit(event){
  event.preventDefault()
  if(busy||saving.current||stale||!changed.length)return
  if(!values.business_name.trim()){say({error:true,text:'Enter a business name.'});return}
  const email=values[emailKey].trim().toLowerCase()
  if(changed.some(([key])=>key===emailKey)&&((emailKey==='email'||email)&&!/^\S+@[^@\s]+\.[^@\s]+$/.test(email))){
   say({error:true,text:'Enter a valid email address.'});return
  }
  const changes=Object.fromEntries(changed.map(([key])=>{
   const value=values[key].trim()
   return [key,(key===emailKey?email:key==='state'?value.toUpperCase():value)||null]
  }))
  saving.current=true;say({text:'Saving…'})
  try{
   const saved=await save(original,changes)
   setOriginal(saved);setValues(profileValues(saved,fields));say({text:'Account saved.'})
  }catch(error){say({error:true,text:error.message||'Could not save. Refresh Accounts before retrying.'})}
  finally{saving.current=false}
 }
 return <form className="xm-edit-form" onSubmit={submit}>
 <div className="xm-edit-fields">{fields.map(([key,label])=><label key={key}>{label}
 <input required={key==='business_name'} type={key===emailKey?'email':key==='phone'?'tel':'text'} placeholder={key==='contact_email'?original.email||'':undefined} autoComplete={autocomplete[key]} maxLength={limits[key]||140}
 value={values[key]} disabled={busy} onChange={e=>{setValues({...values,[key]:e.target.value});say(null)}}/>
 </label>)}</div>
 <p>{original.user_id?'Contact email is separate from sign-in and password resets. Leave it blank to use the sign-in email.':'Future activation links use this email. Saving does not send a link.'} Square stays unchanged.</p>
 <div className="xm-tools">
 <button type="submit" className="primary" disabled={busy||!changed.length||stale}>Save Changes</button>
 <button type="button" className="outline" disabled={busy} onClick={onClose}>{changed.length?'Cancel':'Close Editor'}</button>
 </div>
 {stale?<p role="alert">This account changed. Close and reopen the editor to see the latest details.</p>:message&&<p role={message.error?'alert':'status'}>{message.text}</p>}
 </form>
}
export default function Retailers({runBatch,active,inactive,archived,showArchive,query,filterAccounts,readiness,directory,busy,updateCustomer,toggleArchive,uid,ProfileRequest,fields,saveCustomerProfile,setBusy,refresh}){
 const [filter,set]=useState('All'),[expanded,open]=useState(''),[editing,edit]=useState('')
 const section=useRef(null)
 useEffect(()=>{if(query&&section.current)section.current.open=true},[query])
 const expand=id=>{open(id);edit('')}
 const groups={All:active,Pending:active.filter(c=>c.approval_status==='pending'),Approved:active.filter(c=>c.approval_status==='approved'),Rejected:active.filter(c=>c.approval_status==='rejected'),Archived:inactive}
 const tab=archived?'Archived':filter
 const rows=groups[tab].filter(c=>clean([c.business_name,c.contact_name,c.email,c.contact_email,c.city,c.phone,c.delivery_address].join(' ')).includes(clean(query))).sort((a,b)=>Number(b.approval_status==='pending')-Number(a.approval_status==='pending')||a.business_name.localeCompare(b.business_name))
 const selection=useSelection(rows,JSON.stringify([tab,query,uid]))
 return <details className="card xm-retail" ref={section}>
 <summary className="xm-account-heading">Partner Accounts<span className="xm-retail-count">{active.length} Active</span></summary>
 <div className="xm-filter">{Object.entries(groups).map(([k,v])=><button key={k} aria-pressed={tab===k} onClick={()=>{set(k==='Archived'?'All':k);showArchive(k==='Archived');expand('')}}>{k} · {v.length}</button>)}</div>
 <input type="search" aria-label="Search partner accounts" placeholder="Type to search" value={query} onChange={e=>filterAccounts(e.target.value)}/>
 <AccountSelection {...{selection,archived,uid,readiness,directory,busy,runBatch}} count={rows.length}/>
 {!rows.length&&<p>No matching accounts.</p>}
 {rows.map(c=>{
 const pending=c.approval_status==='pending'&&!archived
 const info=readiness?.[c.id],status=directory[c.id],choices=status?.version===c.updated_at&&pending?status.candidates:null
 const wait=c.user_id&&!c.is_test&&pending&&!info?.verified
 const expandedRow=expanded===c.id
 return <article key={c.id} className="xm-retailer" data-selected={selection.has(c)}>
 <label className="xm-pick"><input type="checkbox" aria-label={'Select '+c.business_name+' '+c.email} checked={selection.has(c)} disabled={busy} onChange={()=>selection.toggle(c)}/></label>
 <div className="xm-acctrow">
 <button type="button" className="xm-account-toggle" aria-expanded={expandedRow} aria-controls={'xm-account-'+c.id} disabled={busy} onClick={()=>expand(expandedRow?'':c.id)}>
 <span className="xm-disclosure-chevron" aria-hidden="true">⌄</span>
 <span><strong>{c.business_name}</strong><small>{[c.contact_name,c.city].filter(Boolean).join(' · ')||c.contact_email||c.email}</small></span></button>
 <div><b className={'xm-state '+c.approval_status}>{archived?'Archived':c.approval_status}</b>
 <small>{c.is_test?'Test account':wait?info?'Awaiting email verification':'Refresh to verify email':!c.user_id?'No portal login':c.square_customer_id?'Square linked':pending?'Email verified':'Square unlinked'}</small></div>
 <div className="xm-tools">
 {archived?<button className="outline" disabled={busy} onClick={()=>toggleArchive(c)}>Restore</button>:pending&&!wait&&!choices?.length&&<button className="primary" disabled={busy} onClick={()=>updateCustomer(c,'approved')}>Approve</button>}
 </div>
 </div>
 {typeof status==='string'&&status&&<p role="status">{status}</p>}
 {choices?.length>0&&!wait&&<Compare {...{c,busy,updateCustomer}} rows={choices} allowSeparate={status?.allowSeparate===true}/>}
 <div id={'xm-account-'+c.id} hidden={!expandedRow}>{expandedRow&&<div className="xm-more">
 <div>{c.contact_email||c.email||'No email on file'} · {c.phone||'No phone on file'}</div>
 {c.user_id&&c.contact_email&&c.contact_email!==c.email&&<small className="xm-account-signin">Sign-in: {c.email}</small>}<p>{address(c)}</p>
 <AccountReviewLink account={c}/>
 {archived?<p>Previously {c.archive.previous} · Archived {new Date(c.archive.at).toLocaleDateString()}</p>:<>
 {info?.welcome&&<p>Welcome email · {info.welcome}</p>}
 <button type="button" className="xm-edit-toggle" id={'xm-edit-toggle-'+c.id} aria-expanded={editing===c.id} aria-controls={'xm-edit-'+c.id} disabled={busy} onClick={()=>edit(editing===c.id?'':c.id)}>
 <span className="xm-disclosure-chevron" aria-hidden="true">⌄</span> Edit Account</button>
 <div id={'xm-edit-'+c.id} hidden={editing!==c.id}>{editing===c.id&&<EditAccount account={c} {...{fields,busy}} save={saveCustomerProfile} onClose={()=>{edit('');document.getElementById('xm-edit-toggle-'+c.id)?.focus()}}/>}</div>
 <ProfileRequest account={c}/>
 <MergeReview account={c} {...{busy,refresh}}/>
 <p className="xm-square-status"><strong>Square:</strong> {c.square_customer_id?['linked','created'].includes(c.square_customer_sync_status)?'Linked':'Mapping needs review · '+(c.square_customer_sync_status||'unknown'):'Not linked · '+(c.square_customer_sync_status||'pending')}{c.square_customer_id&&<small> · Saved ID {c.square_customer_id.slice(-6)}</small>}</p>
 {c.user_id&&c.user_id!==uid&&!c.is_test&&c.approval_status!=='rejected'&&<LoginRecovery key={c.id} account={c} {...{busy,setBusy,refresh}}/>}
 <div className="xm-tools xm-account-actions">
 <RowActivation account={c} {...{busy,setBusy,refresh}}/>
 {!c.is_test&&c.approval_status!=='rejected'&&(!wait||c.square_customer_id)&&<button className="outline" disabled={busy} onClick={()=>updateCustomer(c,'check')}>Check Square</button>}
 {c.user_id&&<RequestReset account={c}/>}
 {!pending&&<button className="outline" disabled={busy} onClick={()=>updateCustomer(c,'pending')}>Move to Pending</button>}
 {pending&&<button className="outline" disabled={busy} onClick={()=>updateCustomer(c,'rejected')}>Reject</button>}
 {c.user_id!==uid&&<button className="outline" disabled={busy} onClick={()=>toggleArchive(c)}>Archive</button>}
 </div></>}
 </div>}</div></article>
 })}
 </details>
}
