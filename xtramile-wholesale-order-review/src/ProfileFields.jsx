import React from 'react'

const labels={
 business_name:'Business name',phone:'Phone number',first_name:'First name',last_name:'Last name',
 delivery_address:'Delivery address',city:'City',state:'State',zip_code:'ZIP code'
}
const hints={
 business_name:'organization',phone:'tel',first_name:'given-name',last_name:'family-name',
 delivery_address:'shipping address-line1',city:'shipping address-level2',state:'shipping address-level1',zip_code:'shipping postal-code'
}
export function profileValues(profile){
 const [first_name,...rest]=(profile.contact_name||'').trim().split(/\s+/)
 return Object.fromEntries(Object.keys(labels).map(key=>[key,
  key==='first_name'?first_name:key==='last_name'?rest.join(' '):
  key==='business_name'&&profile.unnamed?'':profile[key]||'']))
}
export function profilePayload(values){
 const {first_name,last_name,...data}=Object.fromEntries(Object.keys(labels).map(k=>[k,(values[k]||'').trim()]))
 if(!first_name||!last_name)throw Error('Enter your first and last name.')
 const contact_name=first_name+' '+last_name
 if(contact_name.length>140)throw Error('Use 140 characters or fewer for your full name.')
 if(!/^[2-9]\d{9}$/.test(data.phone.replace(/[ ().+-]/g,'').replace(/^1(?=\d{10}$)/,'')))throw Error('Enter a valid US phone number with area code.')
 if(Object.values(data).some(v=>!v))throw Error('Complete the business and delivery fields.')
 return {...data,state:data.state.toUpperCase(),contact_name}
}
export function addressParts(value){
 const match=value.trim().match(/^(.+),\s*([^,]+),\s*([a-z]{2})[ ,]+(\d{5}(?:-\d{4})?)(?:,\s*(?:USA|United States))?$/i)
 return match?{delivery_address:match[1].trim(),city:match[2].trim(),state:match[3].toUpperCase(),zip_code:match[4]}:{delivery_address:value}
}
export default function ProfileFields({values,set,busy,saved}){
 function change(key,value){
  const patch=key==='delivery_address'?addressParts(value):{[key]:value}
  set(prev=>({...prev,...patch}))
 }
 return ['Business & Contact Information','Delivery Address'].map((title,i)=><section key={title} style={{margin:'16px 0'}}>
  <h3>{title}</h3>
  {i===1&&<p className="muted">Choose a saved address or paste a full address with city, state and ZIP. Include any suite number.</p>}
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))',gap:14}}>
   {Object.keys(labels).slice(i*4,i*4+4).map(key=><label key={key} style={{display:'grid',gap:4,minWidth:0}}>{labels[key]}
    <input name={key} style={{width:'100%',minWidth:0,margin:0}} required disabled={busy}
     type={key==='phone'?'tel':'text'} autoComplete={hints[key]} maxLength={{phone:35,state:2,zip_code:10,delivery_address:250}[key]||140}
     list={key==='delivery_address'&&saved?.delivery_address?'saved-delivery':undefined}
     placeholder={key==='delivery_address'?'Street and suite':undefined}
     value={values[key]||''} onChange={e=>change(key,e.target.value)}/>
   </label>)}
  </div>
  {i===1&&saved?.delivery_address&&<datalist id="saved-delivery"><option value={saved.delivery_address+', '+saved.city+', '+saved.state+' '+saved.zip_code}/></datalist>}
 </section>)
}
