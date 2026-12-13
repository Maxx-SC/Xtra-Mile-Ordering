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
export default function CanLabel({product,alt}){
 const candidate=labels[product.sku]
 const label=candidate&&product.brand===(candidate.brand||'Lovely Bunch')?candidate:null
 const dialog=useRef(null)
 const [zoom,setZoom]=useState(1)
 const [index,setIndex]=useState(0)
 const {image,box,sideways}=label||{}
 const name=alt||product.product_name
 const id='mask-'+product.id
 const views=[]
 if(product.image_url)views.push({title:label?.single?'Photo':'Front',src:product.image_url})
 const front=views[0]
 if(label?.back)views.push({title:'Back',src:label.back})
 else if(label&&!label.single&&label!==hyq)views.push({title:'Back',masked:true})
 if(label)views.push({title:'Nutrition',facts:true})
 if(!views.length)return product.brand.toUpperCase()
 const current=views[index]||views[0]
 const move=i=>{setIndex(i);setZoom(1)}
 function thumbnail(view){
  const isFront=view===front
  const fit=label===hyq&&isFront?({'XM-HYQ-001':'1.035,1.02','XM-HYQ-002':'1.16,1.14','XM-HYQ-003':'1.11,1.11'}[product.sku]):1
  return <button key={view.title} type="button" className="can-back" style={{background:'transparent',border:0,width:views.length===1||label?.single?'100%':'40%',maxWidth:'100%',display:'grid',placeItems:'center',gridTemplateRows:'100%'}} aria-label={'Magnify '+view.title.toLowerCase()+' of '+name} onClick={()=>{move(views.indexOf(view));dialog.current.showModal()}}>
   {view.masked?masked(false):<img src={view.src||image} alt={isFront?name:''} loading="lazy" style={{width:'100%',height:'100%',maxWidth:'100%',objectFit:'contain',transform:(label===hyq&&isFront&&product.sku==='XM-HYQ-003'?'translateY(1px) ':'')+'scale('+fit+')'}}/>}
   <span aria-hidden="true" style={{right:0}}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M6 10h8M10 6v8"/></svg></span>
  </button>
 }
 function masked(big){
  const key=id+(big?'-large':'-small')
  return <svg viewBox={sideways?'209 123 182 362':'149 139 182 377'} style={big?{width:zoom*100+'%',height:zoom*55+'dvh'}:{height:'100%',width:'100%'}} aria-label={name+' back'}>
   <defs><clipPath id={key}><path d={sideways?flower:regular}/></clipPath></defs>
   <image href={image} width={sideways?600:480} height="600" clipPath={'url(#'+key+')'}/>
  </svg>
 }
 return <>
  {front&&thumbnail(front)}
  {label&&(!label.single||!front)&&thumbnail(views[front?1:0])}
  <dialog ref={dialog} className="can-reader" aria-label={name+' product viewer'}>
   <header><strong>{name} · {current.facts?'Nutrition facts':current.title}</strong><button type="button" onClick={()=>dialog.current.close()}>Close</button></header>
   {views.length>1&&<div style={{display:'flex',gap:5,padding:'0 10px 10px',flexShrink:0}}>
    {views.map((v,i)=><button type="button" key={v.title} aria-pressed={index===i} onClick={()=>move(i)} style={{flex:1,padding:'0 4px',background:index===i?'#17344a':'#edf2f5',color:index===i?'white':'#17344a',fontSize:14,fontWeight:700}}>{v.title}</button>)}
   </div>}
   <div key={index} className="can-scroll" tabIndex={0} role="region" aria-label="Enlarged label">
    {current.masked?masked(true):!current.facts?<img src={current.src} alt={name+' '+current.title} style={{display:'block',objectFit:'contain',width:zoom*100+'%',maxWidth:'none',height:zoom*55+'dvh'}}/>:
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
