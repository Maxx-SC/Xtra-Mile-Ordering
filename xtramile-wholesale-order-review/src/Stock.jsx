import React,{useEffect,useState} from 'react'
import {supabase} from './main.jsx'
import './stock.css'

export function useStock(list){
 const [stock,setStock]=useState(null)
 useEffect(()=>{
   if(!list)return
   let live=true,loading=false
   async function refresh(){
     if(loading||document.hidden)return
     loading=true
     try{
       const {data,error}=await supabase.rpc('xm_catalog_stock').abortSignal(AbortSignal.timeout(12000))
       if(error||!data?.length||data.some(r=>!Number.isSafeInteger(r.available_cases)))throw Error()
       if(live)setStock(new Map(data.map(r=>[r.product_id,r.available_cases])))
     }catch{
       if(live)setStock(false)
     }finally{loading=false}
   }
   refresh()
   const timer=setInterval(refresh,15000)
   window.addEventListener('focus',refresh)
   document.addEventListener('visibilitychange',refresh)
   return ()=>{
     live=false
     clearInterval(timer)
     window.removeEventListener('focus',refresh)
     document.removeEventListener('visibilitychange',refresh)
   }
 },[list])
 return stock
}

export function Stock({stock,id}){
 const count=stock&&stock.get(id)
 if(count==null||stock===false)return <small>{stock===false?'Unavailable':stock===null?'Loadingâ€¦':'Untracked'}</small>
 return <div className="xm-count" data-empty={count<=0}>
   <strong>{count<0?Math.abs(count)+' short':count===0?'Out of stock':count+' '+(count===1?'case':'cases')}</strong>
   <small>{count<=0?'0 available':'Available'}</small>
 </div>
}
