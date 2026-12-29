export function inbox(accounts,ready,orders,tickets) {
 const entries=[]
 for(const c of accounts){
  if(c.archive||c.is_test||!c.user_id||c.approval_status!=='pending')continue
  const verified=ready[c.id]?.verified===true
  entries.push({id:'a'+c.id,group:'Accounts',action:verified?'Review application':ready[c.id]?'Awaiting email verification':'Verification unknown',urgent:verified,title:c.business_name||'New partner',date:c.created_at,page:3,record:c})
 }
 for(const o of orders){
  if(!o.live||o.internal||/cancel|void|reject|refund|completed/i.test(o.order_status))continue
  const action=o.review?'Check invoice sync':o.late?'Review overdue invoice':o.requires_quote&&o.order_status==='new'?'Review quote request':o.delivery?'Set delivery date':null
  if(action)entries.push({id:'o'+o.id,group:'Orders',action,urgent:true,title:o.account,date:o.created_at,page:2,record:o})
 }
 for(const t of tickets)if(!t.ack_at)entries.push({id:'t'+t.id,group:'Support & Samples',action:t.kind||'Support request',urgent:true,title:t.account||'Business account',date:t.created_at,page:7,record:t})
 return entries.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||Date.parse(b.date)-Date.parse(a.date))
}
