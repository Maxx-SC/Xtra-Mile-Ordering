import React,{useRef,useState} from 'react'
import facts from './sollos-facts.png'
import back from './kirra-back.png'
import mango from './kirra-mango.png'
import lychee from './kirra-lychee.png'
import guava from './kirra-guava.png'
import hyqFacts from './hyq-facts.svg'
import still from './lb26-original-2.jpg'
import sparkling from './lb26-sparkling-2.jpg'
import hibiscus from './lb26-hibiscus-2.jpg'

// The masks and zoom windows use each original photo's coordinates at 600px high.
const regular='M157 154 Q157 140 238 140 Q323 140 323 154 L322 162 Q329 177 329 185 L328 477 Q328 487 317 492 Q312 513 239 514 Q167 512 161 493 Q150 486 150 477 L150 185 Q150 176 158 162 Z'
const hyq={image:hyqFacts,box:'0 0 400 600',brand:'HY.Q'}
const kirra=(image,w,h)=>({brand:'Kirra',image,back,box:'0 0 '+w+' '+h,w,h})
const labels={
 'XM-SOLLO-001':{brand:'Sollos Yerba Mate',image:facts,box:'0 0 1020 1580',w:1020,h:1580,single:true},
 'XM-KIRRA-001':kirra(mango,766,1018),
 'XM-KIRRA-002':kirra(lychee,770,1022),
 'XM-KIRRA-003':kirra(guava,766,1020),
 'XM-HYQ-001':hyq,
 'XM-HYQ-002':hyq,
 'XM-HYQ-003':hyq,
 'XM-LOVEL-001':{image:still,box:'180 222 118 171'},
 'XM-LOVEL-002':{image:sparkling,box:'180 215 118 175'},
 'XM-LOVEL-003':{image:hibiscus,box:'154 228 157 133',sideways:true}
}
const flower='M216 134 Q216 124 298 124 Q382 124 383 134 L380 141 Q389 158 389 166 L388 448 Q387 457 375 463 Q369 482 299 483 Q228 481 222 463 Q210 456 210 448 L210 166 Q210 157 218 141 Z'
export default function CanLabel({product}){
 const label=labels[product.sku]
 const dialog=useRef(null)
 const [zoom,setZoom]=useState(1)
 const [index,setIndex]=useState(0)
 if(!label||product.brand!==(label.brand||'Lovely Bunch'))return null
 const {image,box,sideways}=label
 const name=product.product_name
 const id='mask-'+product.sku
 const views=[{title:'Nutrition',src:image}]
 if(label.back||label.single){
  if(label.back)views.push({title:'Back',src:back})
  if(product.image_url)views.push({title:label.single?'Photo':'Front',src:product.image_url})
 }
 const current=views[index]||views[0]
 const move=i=>{setIndex(i);setZoom(1)}
 return <>
  <button type="button" className={label.single?'can-back single-photo':'can-back'} aria-label={'Magnify nutrition facts for '+name} onClick={()=>{move(label.single&&views.length>1?1:0);dialog.current.showModal()}}>
   {label.single?null:label.back?<svg viewBox="0 0 338 640" aria-hidden="true"><image href={label.back} width="338" height="640"/></svg>:label===hyq?<svg viewBox={box} aria-hidden="true"><image href={image} width="400" height="600"/></svg>:<svg viewBox={sideways?'209 123 182 362':'149 139 182 377'} aria-hidden="true">
    <defs><clipPath id={id}><path d={sideways?flower:regular}/></clipPath></defs>
    <image href={image} width={sideways?600:480} height="600" clipPath={'url(#'+id+')'}/>
   </svg>}
   <span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M6 10h8M10 6v8"/></svg></span>
  </button>
  <dialog ref={dialog} className="can-reader" aria-label={name+' product viewer'}>
   <header><strong>{name} · {index?current.title:'Nutrition facts'}</strong><button type="button" onClick={()=>dialog.current.close()}>Close</button></header>
   {views.length===2&&<button type="button" style={{background:"#17344a",color:"white",fontWeight:700,flexShrink:0}} onClick={()=>move(1-index)}>{index?"Nutrition →":"← Photo"}</button>}
   {views.length>2&&<div style={{display:'flex',gap:8,padding:'0 12px 10px',flexShrink:0}}>
    {[-1,1].map(step=>{
     const to=(index+step+views.length)%views.length
     return <button type="button" key={step} onClick={()=>move(to)} style={{flex:1,background:'#17344a',color:'white',fontSize:15,fontWeight:700}}>
      {step<0?'← ':''}{views[to].title}{step>0?' →':''}
     </button>
    })}
   </div>}
   <div key={index} className="can-scroll" tabIndex={0} role="region" aria-label="Enlarged label">
    {index?<img src={current.src} alt={name+' '+current.title} style={{display:'block',objectFit:'contain',width:zoom*100+'%',maxWidth:'none',height:zoom*55+'dvh'}}/>:
    <svg role="img" aria-label={'Nutrition facts for '+name+' can'} viewBox={box} style={{width:zoom*100+'%'}}>
     <image href={image} width={label.w||(label===hyq?400:sideways?600:480)} height={label.h||600} transform={sideways?'rotate(90 300 300)':undefined}/>
    </svg>}
   </div>
   <footer><button type="button" disabled={zoom<=1} onClick={()=>setZoom(zoom-.5)} aria-label="Zoom out">−</button>
    <output>{zoom*100}%</output>
    <button type="button" disabled={zoom>=3} onClick={()=>setZoom(zoom+.5)} aria-label="Zoom in">+</button></footer>
  </dialog>
 </>
}
