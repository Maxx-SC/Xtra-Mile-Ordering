import React from 'react'
import {supabase} from './main.jsx'

export const names={Upcoming:'Needs Delivery',Pending:'New Orders',Past:'Past Orders',All:'All Orders'}
export function useCategories(orders){
 const [values,set]=React.useState(null)
 const [saving,lock]=React.useState(false)
 const [message,say]=React.useState('')
 const version=React.useRef(0)
 React.useEffect(()=>{
  const current=++version.current
  async function load(){
   const map={}
   for(let i=0;;i+=200){
    const {data,error}=await supabase.from('xm_desk_categories').select('record_key,category').order('record_key').range(i,i+199)
    if(version.current!==current)return
    if(error){set(null);say('Categories unavailable · Showing automatic groups');return}
    for(const row of data)map[row.record_key]=row.category
    if(data.length<200)break
   }
   set(map)
  }
  load()
  return ()=>{version.current++}
 },[orders])
 async function change(key,value,automatic){
  if(saving||!values)return
  lock(true);say('')
  try{
   const table=supabase.from('xm_desk_categories')
   const action=value?table.upsert({record_key:key,category:value}):table.delete().eq('record_key',key)
   const {error,data}=await action.select('record_key').single()
   if(error||data?.record_key!==key)throw Error()
   set(prev=>({...prev,[key]:value}))
   say('Saved · '+names[value||automatic])
  }catch{say('Category not verified. Refresh orders.')}
  finally{lock(false)}
 }
 return {values,saving,change,message}
}
export function Category({desk,id,automatic,label}){
 return <label className="desk-category">Category
  <select aria-label={'Category for '+label} disabled={!desk.values||desk.saving} value={desk.values?.[id]||''} onChange={e=>desk.change(id,e.target.value,automatic)}>
   <option value="">Auto · {names[automatic]}</option>
   {['Pending','Upcoming','Past'].map(k=><option value={k} key={k}>{names[k]}</option>)}
  </select>
 </label>
}
