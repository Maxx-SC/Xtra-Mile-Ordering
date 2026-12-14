const et=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const add=(iso,n)=>new Date(Date.parse(iso+'T12:00:00Z')+86400000*n).toISOString().slice(0,10)
export function route(now=new Date()){
 const wall=et.format(now),today=wall.slice(0,10)
 const dow=new Date(today+'T12:00:00Z').getUTCDay()
 let cutoff=add(today,(9-dow)%7)
 if(wall>=cutoff+' 18:00')cutoff=add(cutoff,7)
 return {cutoff,wed:add(cutoff,1),thu:add(cutoff,2)}
}
export const displayDate=iso=>new Date(iso+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
export const isLocal=p=>/^sc$/i.test(p.state?.trim())&&/^(charleston|north charleston|mount pleasant|mt\.? pleasant|west ashley|summerville|goose creek|folly beach|james island|johns island|isle of palms|sullivan.?s island|hanahan)$/i.test(p.city?.trim())
export function canEdit(o,now=new Date()){
 if(!['new','pending','confirmed','scheduled'].includes(o.order_status))return false
 const d=o.confirmed_delivery_date||o.requested_delivery_date
 const cutoff=route(now).cutoff
 return d?d>cutoff:!!o.created_at&&route(new Date(o.created_at)).cutoff===cutoff
}
export function deliveryLabel(o){
 if(o.order_status==='cancelled')return 'Cancelled'
 if(['delivered','completed','fulfilled'].includes(o.order_status))return 'Delivered'+(o.confirmed_delivery_date?' · '+displayDate(o.confirmed_delivery_date):'')
 if(o.confirmed_delivery_date)return 'Confirmed · '+displayDate(o.confirmed_delivery_date)
 return 'Requested · '+(o.requested_delivery_date?displayDate(o.requested_delivery_date):'Awaiting date')
}
export function lastOrder(orders){
 return orders.find(o=>!o.is_test&&!['cancelled','canceled','rejected','voided'].includes(o.order_status)&&o.order_items?.length)
}
export function rebuild(order,products){
 const cart={},flags=[]
 for(const l of order.order_items){
  const p=products.find(p=>p.id===l.product_id&&p.active)
  const name=l.product_name_snapshot||l.products?.product_name||l.sku_snapshot||'Previous item'
  if(!p){flags.push(name+' × '+l.quantity_cases+' unavailable. Left out of cart.');continue}
  if(l.sku_snapshot&&l.sku_snapshot!==p.sku){flags.push(name+' has a different SKU. Select it again in Shop Beverages.');continue}
  if(l.units_per_case_snapshot&&+l.units_per_case_snapshot!==+p.units_per_case)flags.push(name+' pack changed from '+l.units_per_case_snapshot+' to '+p.units_per_case+' units.')
  if(l.product_name_snapshot&&l.product_name_snapshot!==p.product_name)flags.push(name+' is now listed as '+p.product_name+'.')
  const n=(cart[p.id]||0)+Number(l.quantity_cases)
  if(!Number.isSafeInteger(n)||n<1||n>999){flags.push(name+' needs a new quantity.');continue}
  cart[p.id]=n
 }
 return {cart,flags}
}
export function squareLink(o){
 if(!o.square_invoice_url||o.square_environment==='sandbox'||/^(DRAFT|CANCELED|CANCELLED|FAILED)$/i.test(o.square_invoice_status))return null
 try{
  const u=new URL(o.square_invoice_url)
  if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(^|\.)(squareup\.com|square\.link|square\.com|squareinvoices\.com)$/.test(u.hostname))return u.href
 }catch{}
 return null
}
