const shortDate=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
export const displayDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')?shortDate.format(new Date(d+'T12:00:00Z')):d||''
export const casesFor=o=>{
 const lines=o.order_items||[]
 return lines.length&&lines.every(l=>Number(l.quantity_cases)>0)?lines.reduce((n,l)=>n+Number(l.quantity_cases),0):null
}
export const caseText=n=>n+' '+(n===1?'case':'cases')
export const orderValue=(o,money)=>o.requires_quote?'Quote needed':o.subtotal==null?'Unpriced':money(o.subtotal)
export const environmentLabel=o=>o.internal?'Internal validation':o.is_test||o.square_environment==='sandbox'?'Test':o.live||o.is_test===false&&!o.square_environment?'':'Unverified'
export const deliveryAddress=s=>[s.address,s.city,s.state,s.zip].filter(Boolean).join(', ')
export function locationLabel(s,account){
 const name=(s.name||'').trim(),base=(account||'').trim()
 if(!name||name.toLowerCase()===base.toLowerCase())return ''
 if(base&&name.toLowerCase().startsWith(base.toLowerCase())){
  const rest=name.slice(base.length)
  if(/^\s*[-–—:]\s*/.test(rest))return rest.replace(/^\s*[-–—:]\s*/,'')
 }
 return name
}
export const syncAttention=o=>o.review||!['created','pending'].includes(o.invoice_sync_status)
export const invoiceLabel=(o,labels)=>o.square_invoice_status?labels[o.square_invoice_status]||o.square_invoice_status:'No invoice yet'
export function itemName(l){
 const p=l.products||{}
 return [p.brand,p.flavor||p.product_name||l.product_name_snapshot].filter(Boolean).join(' ')||l.sku_snapshot||p.sku||l.product_id||'Unknown product'
}
