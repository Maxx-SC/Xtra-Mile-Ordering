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

export function orderEmail(order){
 const number='#'+order.id.slice(0,8)
 const quote=order.requires_quote===true
 return {
  subject:quote?'Xtra-Mile: Quote request '+number+' received':'Xtra-Mile: Order '+number+' received',
  text:[
   'Hi there,',
   quote?'Thanks for sending quote request '+number+' through Xtra-Mile Partner Ordering. We’ll review your request before pricing and delivery are confirmed.':'Thanks for placing order '+number+' with Xtra-Mile Beverage Company. We received it and will confirm your delivery date separately.',
   quote?'You can check your request in My Orders: https://xtra-mile-ordering.vercel.app/':'If you’re on our Charleston route, the expected delivery window is '+deliveryWindow(order.created_at)+'. Check My Orders for updates: https://xtra-mile-ordering.vercel.app/',
   'Need to make a change? Reply with '+number+' and we’ll help.',
   'Thanks,\nXtra-Mile Beverage Company'
  ].join('\n\n')
 }
}
