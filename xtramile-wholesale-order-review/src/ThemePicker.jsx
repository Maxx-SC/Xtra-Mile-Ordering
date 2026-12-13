import React,{useState,useLayoutEffect} from 'react'
import {Palette,Check} from 'lucide-react'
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
function read(){
 const key=new URLSearchParams(location.search).get('theme')
 return themes.find(t=>t[0]===key)||themes[1]
}
export default function ThemePicker(){
 const [active,set]=useState(read)
 useLayoutEffect(()=>{
   document.documentElement.dataset.theme=active[0]
   const handle=()=>set(read())
   window.addEventListener('popstate',handle)
   return ()=>window.removeEventListener('popstate',handle)
 },[active])
 function choose(t){
   const url=new URL(location.href);url.searchParams.set('theme',t[0])
   if(t!==active)history.pushState(null,'',url)
   set(t)
 }
 return <div className="themebar"><div className="themeinside">
 <span className="themelabel"><Palette size={17}/>Theme preview</span>
 <div role="group" aria-label="Preview theme">{themes.map(t=><button key={t[0]} aria-pressed={t===active} onClick={()=>choose(t)} title={t[2]}><i style={{background:'linear-gradient(130deg,'+t[3]+' 50%,'+t[4]+' 50%)'}}/>{t[1]}{active===t&&<Check size={14}/>}</button>)}</div>
 <small aria-live="polite">{active[2]}</small><strong>Sample data · Read only</strong>
 </div></div>
}
