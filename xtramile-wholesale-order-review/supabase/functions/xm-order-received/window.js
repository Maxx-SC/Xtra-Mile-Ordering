const et=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const add=(iso,n)=>new Date(Date.parse(iso+'T12:00:00Z')+86400000*n).toISOString().slice(0,10)
export function route(now=new Date()){
 const wall=et.format(now),today=wall.slice(0,10)
 const dow=new Date(today+'T12:00:00Z').getUTCDay()
 let cutoff=add(today,(9-dow)%7)
 if(wall>=cutoff+' 18:00')cutoff=add(cutoff,7)
 return {cutoff,wed:add(cutoff,1),thu:add(cutoff,2)}
}
export function deliveryWindow(created){
 const r=route(new Date(created))
 return [r.wed,r.thu].map(d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'})).join(' or ')
}
export function receiptMessage(order){
 return 'Order #'+order.id.slice(0,8)+' received · Awaiting confirmation. '+(order.requires_quote?'We’ll review your quote before scheduling. ':'')+'Expected Charleston delivery: '+deliveryWindow(order.created_at)+'. We’ll confirm the exact day. Other areas follow their local route schedule.'
}


const portal='https://xtra-mile-ordering.vercel.app/'
const supportEmail='hello@xtra-milebeverage.com'
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const currency=n=>n==null||!Number.isFinite(Number(n))?null:new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n))
const link=(id,action)=>portal+'?view=orders&order='+encodeURIComponent(id)+(action?'&action='+action:'')
const emailLink=(number,topic)=>'mailto:'+supportEmail+'?subject='+encodeURIComponent('Xtra-Mile '+topic+' '+number)+'&body='+encodeURIComponent('Hi Xtra-Mile,\n\nOrder '+number+'\n\n')
const button=(href,label,primary=false)=>'<a href="'+esc(href)+'" style="display:inline-block;padding:13px 19px;margin:0 8px 10px 0;border:1px solid #17354a;border-radius:6px;background:'+(primary?'#17354a':'#ffffff')+';color:'+(primary?'#ffffff':'#17354a')+';font-weight:700;font-size:14px;text-decoration:none;line-height:1.35">'+esc(label)+'</a>'
export function receiptDetails(order,{manual=false,contact='',business=''}={}){
 const number='#'+order.id.slice(0,8)
 const quote=order.requires_quote===true
 const confirmed=manual&&!quote
 const title=quote?'Quote request received':confirmed?'Your order is confirmed!':'Your order is in!'
 const status=quote?'Pricing pending':confirmed?'Confirmed':'Received · Awaiting confirmation'
 const who=String(contact||business||order.business_name||'there').trim()
 const intro=quote?'Thanks for reaching out! We’ll review your wholesale request before pricing and delivery are confirmed.':confirmed?'Thanks for choosing Xtra-Mile! Your wholesale order is confirmed, and we’re excited to get your shelves stocked.':'Thanks for choosing Xtra-Mile! We’ve received your wholesale order and will confirm your delivery date separately.'
 const date=order.confirmed_delivery_date?new Date(order.confirmed_delivery_date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}):null
 const delivery=quote?'We’ll arrange delivery after pricing is confirmed.':confirmed?(date?'Confirmed delivery: '+date:'Delivery date pending. We’ll confirm the exact day separately.'):'If you’re on our Charleston route, your expected delivery window is '+deliveryWindow(order.created_at)+'. Other areas follow their local route schedule.'
 const items=(manual?order.items||[]:order.order_items||[]).map(i=>{
  const p=i.products||{}
  const name=manual?i.name:[i.product_name_snapshot||p.product_name,i.flavor_snapshot||p.flavor].filter(Boolean).join(' · ')||'Beverage case'
  const cases=Number(manual?i.cases:i.quantity_cases)
  return {name:[manual?'':p.brand,name].filter(Boolean).join(' · '),cases,total:quote?null:currency(manual?i.total:i.line_total)}
 }).filter(i=>Number.isFinite(i.cases)&&i.cases>0)
 const subtotal=quote?null:currency(order.subtotal)
 return {number,quote,confirmed,title,status,who,intro,delivery,items,subtotal,business:String(business||order.business_name||who),created:order.created_at}
}
export function orderEmail(order,options={}){
 const {number,quote,confirmed,title,status,who,intro,delivery,items,subtotal}=receiptDetails(order,options)
 const pdfNote=quote?'Download the attached branded PDF for your records. Pricing is pending.':'Download the attached branded order confirmation PDF for your records.'
 const edit=link(order.id,'edit'), help=link(order.id,'support'), view=link(order.id,'')
 const fallback=emailLink(number,'order help'), emailEdit=emailLink(number,'edit request')
 const editNote='Need to adjust flavors, quantities or delivery details? Submit an edit request before the applicable cutoff. Your order stays unchanged until Xtra-Mile reviews and confirms the change.'
 const supportNote='Questions about your delivery, invoice or products? We’re here to help. Sign in to your partner portal, or reply directly to this email.'
 const subject=quote?'Xtra-Mile: Quote request '+number+' received':confirmed?'Xtra-Mile: Order '+number+' confirmed':'Xtra-Mile: Order '+number+' received'
 const text=['Hi '+who+',',intro,'ORDER '+number+' · '+status,items.length?'Order details:\n'+items.map(i=>i.cases+' '+(i.cases===1?'case':'cases')+' · '+i.name+(i.total?' — '+i.total:'')).join('\n'):'',quote?'Pricing pending.':subtotal?'Order subtotal: '+subtotal:'',delivery,options.pdfAttached?pdfNote:'','View order: '+view,'Request an edit for approval: '+edit,editNote,'Get order support: '+help,supportNote,'No portal access? Email us at '+supportEmail+' and include '+number+'.','Appreciate your partnership,\nMaxx Baldino\nXtra-Mile Beverage Company\nCharleston, SC'].filter(Boolean).join('\n\n')
 const lines=items.length?'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;font-size:14px;border-top:1px solid #d9e2e7">'+items.map(i=>'<tr><td style="padding:10px 0;border-bottom:1px solid #d9e2e7;color:#17354a"><b>'+esc(i.name)+'</b><br><span style="color:#525f68">'+i.cases+' '+(i.cases===1?'case':'cases')+'</span></td><td align="right" style="padding:10px 0;border-bottom:1px solid #d9e2e7;white-space:nowrap">'+esc(i.total||'')+'</td></tr>').join('')+'</table>':''
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(subject)+'</title></head><body style="margin:0;background:#eef2f3;color:#17354a;font-family:Arial,Helvetica,sans-serif;line-height:1.55"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f3"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:10px;overflow:hidden"><tr><td style="background:#17354a;color:#fff;padding:24px 26px"><div style="font-weight:800;font-size:25px;letter-spacing:1px">XTRA-MILE</div><div style="font-size:11px;letter-spacing:2px">BEVERAGE COMPANY</div><div style="font-size:13px;color:#d7e8e7;margin-top:12px">Curated beverages. Local partnership.</div></td></tr><tr><td style="padding:28px 26px"><h1 style="margin:0 0 12px;font-size:27px;line-height:1.25;color:#17354a">'+esc(title)+'</h1><p style="margin:0 0 12px">Hi '+esc(who)+',</p><p style="margin:0 0 22px">'+esc(intro)+'</p><div style="background:#f1f5f5;border:1px solid #d9e2e7;border-radius:8px;padding:18px;margin-bottom:23px"><div style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#525f68">Order '+esc(number)+'</div><div style="font-size:19px;font-weight:700">'+esc(status)+'</div>'+lines+(subtotal?'<p style="margin:12px 0 0"><b>Order subtotal: '+esc(subtotal)+'</b></p>':'')+'<p style="margin:12px 0 0;font-size:14px">'+esc(delivery)+'</p></div>'+(options.pdfAttached?'<p style="margin:0 0 18px;padding:12px 14px;background:#e5eeee;border-left:3px solid #147b79;font-size:14px"><b>Order PDF attached</b><br>'+esc(pdfNote)+'</p>':'')+button(view,'View my order',true)+button(edit,'Request an edit')+button(help,'Get support')+'<p style="font-size:14px;margin:10px 0 16px">'+esc(editNote)+'</p><p style="font-size:14px;margin:0 0 10px">'+esc(supportNote)+'</p><p style="font-size:14px;margin:0 0 24px">No portal access? <a href="'+esc(emailEdit)+'" style="color:#17354a;text-decoration:underline">Email an edit request</a> or <a href="'+esc(fallback)+'" style="color:#17354a;text-decoration:underline">email support</a>.</p><p style="margin:0">Appreciate your partnership,<br><b>Maxx Baldino</b><br>Xtra-Mile Beverage Company</p></td></tr><tr><td style="padding:18px 26px;background:#e5eeee;color:#425862;font-size:12px">Your local beverage distribution partner · Charleston, SC<br><a href="mailto:'+supportEmail+'" style="color:#17354a">'+supportEmail+'</a></td></tr></table></td></tr></table></body></html>'
 return {subject,text,html}
}
