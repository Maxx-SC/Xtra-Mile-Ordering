import {productDisplay} from './orderText.js'
const dateFormat = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'})
export const day = value => dateFormat.format(new Date(value))
export function classify(o,today){
  const invoice = String(o.square_invoice_status||'').toUpperCase()
  const live = o.is_test===false && o.square_environment==='production'
  const canceled = /^(cancelled|canceled|void|voided|rejected)$/i.test(o.order_status)
  const internal = o.internal===true
  const priced = !internal && live && !canceled && !o.requires_quote && o.subtotal!=null && Number.isFinite(Number(o.subtotal))
  const late = !internal && live && ['UNPAID','PARTIALLY_PAID','PAYMENT_FAILED'].includes(invoice) && !!o.invoice_due_date && o.invoice_due_date<today
  const review = ['failed','manual_review','processing','retry'].includes(o.invoice_sync_status) || invoice==='PAYMENT_FAILED'
  return {internal,live,priced,late,review,delivery: o.order_status==='new'&&!o.requires_quote&&!o.confirmed_delivery_date}
}
export function summarize(rows,group){
  const groups=new Map()
  const products=[...new Map(rows.flatMap(o=>(o.order_items||[]).filter(l=>l.products).map(l=>[l.products.sku||l.product_id,l.products]))).values()]
  let cents=0,cases=0,count=0,missing=0
  for(const o of rows){
    if(!o.priced)continue
    count++
    const amount=Math.round(Number(o.subtotal)*100)
    cents+=amount
    const lines=o.order_items||[]
    const total=lines.reduce((n,l)=>n+Math.round(Number(l.line_total)*100),0)
    const valid=lines.length && total===amount && lines.every(l=>l.line_total!=null && Number(l.quantity_cases)>0)
    if(!valid)missing++
    if(group==='Account')groups.set(o.customer_id,{name:o.account,value:(groups.get(o.customer_id)?.value||0)+amount})
    if(!valid)continue
    for(const l of lines){
      cases+=Number(l.quantity_cases)
      if(group==='Account')continue
      const key=(group==='Brand'?l.products?.brand:l.products?.sku)||'Unmapped'
      const name=group==='Brand'?key:l.products?productDisplay(l.products,products):'Unmapped'
      groups.set(key,{name,value:(groups.get(key)?.value||0)+Math.round(Number(l.line_total)*100)})
    }
  }
  return {cents,cases,count,missing,ranking:[...groups.values()].sort((a,b)=>b.value-a.value)}
}
