export function canRecord(o){
 return Array.isArray(o.xm_invoice_records)&&!o.manual&&!o.internal&&o.is_test===false&&
  (!o.square_environment||o.live)&&o.requires_quote===false&&Number(o.subtotal)>0&&
  !/cancel|void|reject|refund/i.test(o.order_status)&&
  ((!o.square_invoice_id&&!o.square_invoice_number&&!o.square_invoice_status&&['pending','failed','manual_review'].includes(o.invoice_sync_status))||
   (o.invoice_sync_status==='created'&&o.square_invoice_status==='DRAFT'&&!!o.square_invoice_id))
}
export function reconcile(o){
 const manual=o.xm_invoice_records?.find(r=>!r.undone_at)
 if(!manual)return o
 const conflict=!!o.square_invoice_status&&!['DRAFT','CANCELED'].includes(o.square_invoice_status)
 return {...o,manual,conflict,delivery:false,review:conflict}
}
