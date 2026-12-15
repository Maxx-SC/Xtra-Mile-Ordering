import React,{useEffect,useState} from 'react'
import {Bell,ArrowRight,Users,ShoppingBag,Headphones,RefreshCw} from 'lucide-react'
import {supabase} from './main.jsx'
import './notifications.css'

async function call(action,subscription){
 const {data,error}=await supabase.functions.invoke('xm-approval-push',{body:{action,subscription}})
 if(error||!data?.ok)throw Error('Push service unavailable. Check deployment and admin access.')
 return data
}
function Device(){
 const [state,set]=useState('checking'),[message,say]=useState(''),[busy,lock]=useState(false)
 useEffect(()=>{
  let live=true
  async function check(){
   if(!window.PushManager||!window.Notification||!navigator.serviceWorker)return 'unsupported'
   if(Notification.permission==='denied')return 'blocked'
   const reg=await navigator.serviceWorker.getRegistration('/')
   const sub=await reg?.pushManager.getSubscription()
   return sub&&(await call('status',sub)).active?'on':'off'
  }
  check().then(v=>live&&set(v)).catch(e=>{if(live){set('off');say(e.message)}})
  return ()=>{live=false}
 },[])
 async function toggle(){
  lock(true);say('')
  try{
   if(state!=='on'&&await Notification.requestPermission()!=='granted'){set(Notification.permission==='denied'?'blocked':'off');return}
   await navigator.serviceWorker.register('/approval-sw.js')
   const reg=await navigator.serviceWorker.ready
   let sub=await reg.pushManager.getSubscription()
   if(state==='on'){
    if(sub){await call('remove',sub);await sub.unsubscribe()}
    set('off');return
   }
   const {key}=await call('key')
   const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=')),c=>c.charCodeAt(0))
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes})
   await call('save',sub)
   if(!(await call('status',sub)).active)throw Error('Could not verify registration.')
   set('on')
  }catch(e){say(e.message||'Unable to register this device.')}finally{lock(false)}
 }
 return <article className="card xm-device"><Bell size={21}/><div><strong>Account approval alerts</strong>
 <p>{state==='blocked'?'Allow notifications for this site in your device settings.':state==='unsupported'?'Use a browser with Web Push. On iPhone, add this portal to your Home Screen and open it there.':state==='checking'?'Checking this device…':state==='on'?'Enabled on this device. Alerts hide customer details.':'Enable on each device to get an alert when a verified account needs review.'}</p>
 {message&&<small role="alert">{message}</small>}</div>
 {['on','off'].includes(state)&&<button className={state==='on'?'outline':'primary'} disabled={busy} onClick={toggle}>{busy?'Updating…':state==='on'?'Disable on this device':'Enable on this device'}</button>}</article>
}
export default function Notifications({items,open,refresh,warning}){
 const [tab,select]=useState('All'),[busy,set]=useState(false),[error,say]=useState('')
 const visible=items.filter(i=>tab==='All'||i.group===tab)
 return <div className="xm-inbox xm-retail">
 <Device/>
 <article className="card">
 <div className="row"><h3>Needs attention · {items.filter(i=>i.urgent).length}</h3>
 <button className="plain" disabled={busy} onClick={async()=>{set(true);say('');try{await refresh()}catch{say('Refresh failed. Try again.')}finally{set(false)}}}><RefreshCw size={15}/>{busy?'Refreshing…':'Refresh'}</button></div>
 <div className="xm-filter">{['All','Accounts','Orders','Support & Samples'].map(k=><button key={k} aria-pressed={tab===k} onClick={()=>select(k)}>{k} · {k==='All'?items.length:items.filter(i=>i.group===k).length}</button>)}</div>
 {(warning||error)&&<p role="status">{error||warning}</p>}
 {!visible.length&&!warning&&!error&&<p>No open items in this view.</p>}
 {visible.map(i=>{const Icon={3:Users,2:ShoppingBag,7:Headphones}[i.page]
 return <button key={i.id} className="xm-alert" onClick={()=>open(i)}>
 <Icon size={20}/><span><small>{i.group} · {new Date(i.date).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})} ET</small>
 <strong>{i.title}</strong><span style={{color:i.urgent?'var(--accent2)':'var(--muted)'}}>{i.action}</span></span><ArrowRight size={18}/></button>})}
 </article></div>
}
