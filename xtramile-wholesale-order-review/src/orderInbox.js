export function sectionOf(o){
 if(o.is_test||o.internal||o.square_environment==='sandbox'||/cancel|void|reject|refund/i.test(o.order_status))return 'Other'
 if(o.accepted_at||o.confirmed_delivery_date||/^(confirmed|scheduled|delivered|completed|fulfilled)$/i.test(o.order_status))return 'Confirmed'
 return /^(new|pending|submitted|requested)$/i.test(o.order_status)?'New':'Other'
}
export function emailDay(value){
 const s=String(value||'').trim()
 const iso=s.match(/^([0-9]{4}-[0-9]{2}-[0-9]{2})/)
 if(iso)return iso[1]
 const us=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
 return us?[us[3],us[1].padStart(2,'0'),us[2].padStart(2,'0')].join('-'):''
}

export function fulfillment(o,published){
 if(o.internal||o.is_test||o.square_environment==='sandbox')return 'Other'
 if(/cancel|void|reject|refund|delivered|completed|fulfilled/i.test(o.order_status)||published)return 'Past'
 return sectionOf(o)==='Confirmed'?'Upcoming':'Pending'
}
export function byDelivery(a,b){
 return (a.confirmed_delivery_date||'9999').localeCompare(b.confirmed_delivery_date||'9999')||Date.parse(a.created_at)-Date.parse(b.created_at)
}
