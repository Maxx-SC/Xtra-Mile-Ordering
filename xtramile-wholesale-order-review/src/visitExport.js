const header=['Customer Name','Address','City','State','ZIP Code','Country','Order Number','Notes']
const clean=v=>String(v??'').replace(/[\r\n\t]+/g,' ').trim()
export function visits(days,items,addresses,accounts,fixes={}){
 return days.map(date=>{
  const stops=new Map()
  for(const r of items){
   if(r.hidden||r.saved?.stage!=='planned'||r.saved.due!==date)continue
   const id=r.accountKey||r.item
   if(!stops.has(id)){
    const links=accounts.filter(c=>r.accountKey&&c.square_customer_id===r.accountKey&&c.is_test===false)
    const c=links.length===1?links[0]:null
    const portal=c&&[c.delivery_address,c.city,c.state,c.zip_code]
    const source=portal&&portal.every(Boolean)?portal:addresses.get(r.accountKey)||portal||['',r.city,'','']
    const address=(fixes[id]||source).map(clean)
    const ready=address.length===4&&address.every(Boolean)&&/^\d{5}(-\d{4})?$/.test(address[3])
    stops.set(id,{id,name:r.name,address,ready,notes:new Set()})
   }
   stops.get(id).notes.add(clean(r.saved.note))
   if(r.recommendation)stops.get(id).notes.add(clean(r.recommendation))
  }
  return {date,stops:[...stops.values()]}
 })
}
export function csv(route){
 const rows=route.stops.filter(x=>x.ready).map((x,i)=>[x.name,...x.address,'USA',i+1,[route.date,...x.notes].join(' · ')])
 if(!rows.length)throw Error('No stops')
 const quote=v=>'"'+clean(v).replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"'
 return [header,...rows].map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n'
}
export const filename=d=>'Xtra-Mile-Zeo-'+d+'.csv'
// Uncompressed ZIP entries use ASCII filenames and UTF-8 spreadsheet contents.
export function bundle(routes){
 const enc=new TextEncoder(),local=[],directory=[]
 const u16=n=>[n&255,n>>>8&255],u32=n=>[...u16(n),...u16(n>>>16)]
 let offset=0,size=0,count=0
 for(const route of routes){
  if(!route.stops.some(s=>s.ready))continue
  const name=enc.encode(filename(route.date)),data=enc.encode(csv(route))
  let crc=-1
  for(const b of data){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  const common=[20,0,0,0,0,0,0,0,33,0,...u32(~crc),...u32(data.length),...u32(data.length),...u16(name.length),0,0]
  const start=Uint8Array.from([80,75,3,4,...common,...name])
  const record=Uint8Array.from([80,75,1,2,20,0,...common,...u32(0),...u16(0),...u32(0),...u32(offset),...name])
  local.push(start,data);directory.push(record);offset+=start.length+data.length;size+=record.length;count++
 }
 return new Blob([...local,...directory,Uint8Array.from([80,75,5,6,...u32(0),...u16(count),...u16(count),...u32(size),...u32(offset),0,0])],{type:'application/zip'})
}
export function download(file,name){
 const url=URL.createObjectURL(file),a=document.createElement('a')
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
