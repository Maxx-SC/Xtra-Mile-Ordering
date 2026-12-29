import {uiLabel} from './uiLabels.js'
import React,{useState,useLayoutEffect} from 'react'
import {Palette} from 'lucide-react'
import './themes.css'
const themes=[
 ['original','Original','Manrope + DM Sans','#3478ef','#087f74'],
 ['grove','Grove','Plus Jakarta Sans','#13624e','#e8aa42'],
 ['midnight','Midnight','Space Grotesk + Inter','#ae92ff','#49d6c1'],
 ['coast','Coast','Sora + Inter','#1255cd','#f26945'],
 ['paper','Paper','Inter','#111','#eee'],
 ['mist','Mist','Plus Jakarta Sans','#717171','#ddd'],
 ['graphite','Graphite','Space Grotesk + Inter','#333','#aaa'],
 ['onyx','Onyx','Sora + Inter','#000','#fff']
]
function read(storageKey,partner){
 let key=!partner&&new URLSearchParams(location.search).get('theme')
 const linked=themes.find(t=>t[0]===key)
 if(linked)return linked
 try{key=localStorage.getItem(storageKey)}catch{}
 return themes.find(t=>t[0]===key)||themes[0]
}
export default function ThemePicker({preview=true,partner=false}){
 const storageKey=partner?'xm.partner.theme.v1':'xm.admin.theme.v1'
 const [active,set]=useState(()=>read(storageKey,partner))
 const [temporary,warn]=useState(false)
 useLayoutEffect(()=>{
   const root=document.documentElement
   root.dataset.theme=active[0]
   const handle=()=>set(read(storageKey,partner))
   window.addEventListener('popstate',handle)
   return ()=>{delete root.dataset.theme;window.removeEventListener('popstate',handle)}
 },[active,storageKey,partner])
 function choose(key){
   if(!partner){
     const url=new URL(location.href)
     url.searchParams.set('theme',key)
     history.replaceState(null,'',url)
   }
   try{localStorage.setItem(storageKey,key);warn(false)}catch{warn(true)}
   set(themes.find(t=>t[0]===key))
 }
 return <div className="themebar"><div className="themeinside">
 {preview&&<strong>Sample data · Read only</strong>}
 {temporary&&<small role="status">This tab only</small>}
 <label className="themelabel"><Palette size={16} aria-hidden="true"/>Theme
 <select value={active[0]} onChange={e=>choose(e.target.value)}>
 {['Color','Light monochrome','Dark monochrome'].map((name,i)=><optgroup key={name} label={uiLabel(name)}>
 {themes.slice([0,4,6][i],[4,6,8][i]).map(([key,title])=><option key={key} value={key}>{title}</option>)}
 </optgroup>)}
 </select></label>
 </div></div>
}
