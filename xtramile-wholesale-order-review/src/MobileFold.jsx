import React,{useId,useState} from 'react'
import {ChevronDown} from 'lucide-react'

// Keep children mounted so collapsing a panel doesn't discard filters or draft forms.
// CSS shows the same content without a disclosure on desktop.
export default function MobileFold({title,summary,children,defaultOpen=false,heading:Heading='h3',className='',onOpen}) {
 const [open,setOpen]=useState(defaultOpen)
 const id=useId()
 return <section className={'mobile-fold '+className}>
  <Heading className="mobile-fold-heading"><span className="mobile-fold-desktop">{title}</span>
   <button type="button" className="mobile-fold-toggle" aria-controls={id} aria-expanded={open} onClick={()=>{setOpen(!open);if(!open)onOpen?.()}}>
    <span>{title}{summary!=null&&<small>{summary}</small>}</span><ChevronDown size={18} aria-hidden="true"/>
   </button>
  </Heading>
  <div id={id} className="mobile-fold-body" data-collapsed={!open}>{children}</div>
 </section>
}
