// Same BI account IDs and expected dates used in Expected Reorders. Keep
// the full report, not only accounts currently eligible for the queue.
function validDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false
 const date=new Date(value+'T12:00:00Z')
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value
}
export function reorderSchedule(data){
 const schedule=new Map()
 const rows=data?.sales??data?.reorders??[]
 for(const row of rows){
  if(typeof row.accountKey!=='string'||!row.accountKey)continue
  const date=validDate(row.expected)?row.expected:null
  schedule.set(row.accountKey,schedule.has(row.accountKey)&&schedule.get(row.accountKey)!==date?null:date)
 }
 return schedule
}
export function expectedReorderDate(accountKey,schedule,accounts=[]){
 if(!accountKey||!schedule)return null
 // Portal links are primary Square IDs or verified aliases. Never match by
 // a business name or city, which may refer to multiple locations.
 const linked=accounts.filter(c=>c.is_test===false&&(c.square_customer_id===accountKey||c.square_customer_aliases?.includes(accountKey)))
 if(linked.length>1)return null
 if(!linked.length)return schedule.get(accountKey)||null
 const customer=linked[0],primary=customer.square_customer_id
 const keys=[...new Set([primary,...(customer.square_customer_aliases||[])].filter(Boolean))]
 // A shared ID is ambiguous even if it matches a separate customer directly.
 if(keys.some(key=>accounts.some(c=>c!==customer&&c.is_test===false&&(c.square_customer_id===key||c.square_customer_aliases?.includes(key)))))return null
 // Prefer the current canonical account record, even when no estimate exists.
 if(schedule.has(primary))return schedule.get(primary)||null
 if(schedule.has(accountKey))return schedule.get(accountKey)||null
 const matches=keys.filter(key=>schedule.has(key))
 return matches.length===1?(schedule.get(matches[0])||null):null
}
