import React,{useState,useSyncExternalStore} from 'react'

const key='xm.ios.invoiceLauncher'
const event='xm-invoice-launcher'
function configured(){
 try{return localStorage.getItem(key)==='yes'}catch{return false}
}
function subscribe(fn){
 window.addEventListener(event,fn)
 window.addEventListener('storage',fn)
 return ()=>{window.removeEventListener(event,fn);window.removeEventListener('storage',fn)}
}
export default function DraftLink({id,number}){
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
 const enabled=useSyncExternalStore(subscribe,configured)
 const [message,say]=useState('')
 const web=/^inv:[A-Za-z0-9_-]+$/.test(id)?'https://app.squareup.com/dashboard/invoices/'+id:null
 if(!ios||!number)return web?<a target="_blank" rel="noreferrer" href={web}>Square Draft #{number} ↗</a>:null
 function setup(e){
  try{
   localStorage.setItem(key,e.target.checked?'yes':'no')
   window.dispatchEvent(new Event(event))
   e.target.closest('details').open=false
   say('')
  }catch{say('Enable local storage to remember setup.')}
 }
 async function launch(){
  try{
   await navigator.clipboard.writeText(String(number))
   say('Copied #'+number+'. Paste it into Invoices search.')
   window.location.href='shortcuts://run-shortcut?name=Xtra-Mile%20Invoices'
  }catch{say('Copy #'+number+' manually and search in Square Invoices.')}
 }
 return <div style={{display:'grid',justifyItems:'start',gap:8,marginBlock:10,overflowWrap:'anywhere'}}>
  {enabled&&<button type="button" onClick={launch}>Copy #{number} &amp; open Square Invoices</button>}
  <details>
   <summary style={{cursor:'pointer',paddingBlock:10,fontWeight:600}}>{enabled?'iPhone setup':'Set up Square Invoices on iPhone'}</summary>
   <p>In Apple Shortcuts, tap + and add the Open App action. Choose Square Invoices. Name the shortcut <b>Xtra-Mile Invoices</b> and save it.</p>
   <label style={{display:'flex',alignItems:'center',gap:8,minHeight:44}}>
    <input type="checkbox" style={{width:20,height:20,minHeight:20}} checked={enabled} onChange={setup}/>I’ve set up this shortcut
   </label>
  </details>
  <small role="status">{message||(enabled?'Paste the copied number into Invoices search.':'Draft #'+number)}</small>
  {web&&<a target="_blank" rel="noreferrer" href={web} style={{paddingBlock:8}}>View draft #{number} on Square web ↗</a>}
 </div>
}
