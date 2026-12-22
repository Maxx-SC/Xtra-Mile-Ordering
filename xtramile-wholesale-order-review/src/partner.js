export function suggest(cost,margin){
 const m=Number(margin)
 if(!Number.isFinite(cost)||cost<=0||String(margin).trim()===''||!Number.isFinite(m)||m<0||m>=100)return null
 return Math.ceil(cost*100/(100-m)-1e-8)
}
export const brandKey=name=>'brand:'+String(name||'').trim().toLowerCase()
export function performance(orders,products,entries,margin,account,brandsSaved={}){
 const items=new Map(),all=new Set(),brands=new Set()
 let skipped=0
 for(const o of orders){
  if(o.customer_id!==account||o.is_test||/cancel|void|reject|refund/i.test(o.order_status))continue
  for(const line of o.order_items||[]){
   const p=products.find(v=>v.id===line.product_id)||line.products
   if(p){all.add(line.product_id);brands.add(p.brand)}
   if(o.requires_quote||! /^(completed|delivered|fulfilled)$/i.test(o.order_status))continue
   const units=Number(line.quantity_cases)*Number(p?.units_per_case),cost=Math.round(Number(line.line_total)*100)
   if(!p||!Number.isSafeInteger(units)||units<=0||!Number.isSafeInteger(cost)||cost<=0){skipped++;continue}
   const row=items.get(line.product_id)||{...p,id:line.product_id,units:0,cost:0,purchases:[],orders:new Set()}
   row.purchases.push({units,cost,date:o.created_at});row.units+=units;row.cost+=cost;row.orders.add(o.id);items.set(row.id,row)
  }
 }
 const rows=[...items.values()].map(p=>{
  const e=entries[p.id]||{},brandTarget=brandsSaved[brandKey(p.brand)]
  const inherited=brandTarget==null||brandTarget===''?margin:brandTarget
  const target=e.margin==null||e.margin===''?inherited:e.margin
  const shelf=suggest(p.cost/p.units,target)
  const revenue=shelf==null?null:p.units*shelf
  return {...p,inherited,target,shelf,revenue,profit:revenue==null?null:revenue-p.cost,repeats:p.orders.size}
 })
 const anchors=rows.filter(r=>r.repeats>=2).sort((a,b)=>b.repeats-a.repeats||b.units-a.units)
 const picks=[],seen=new Set()
 for(const kind of ['New flavor','New brand']){
  for(const a of anchors){
   const candidates=products.filter(p=>p.active&&!all.has(p.id)&&!seen.has(p.id)&&p.brand&&
    (kind==='New flavor'?p.brand===a.brand&&p.flavor&&p.flavor!==a.flavor:!brands.has(p.brand)))
   const match=candidates.find(p=>p.product_name===a.product_name||p.flavor&&p.flavor===a.flavor)||candidates[0]
   if(match){seen.add(match.id);picks.push({kind,match,a});break}
  }
 }
 return {rows,picks,skipped}
}

export function groupProducts(rows,field){
 const groups=new Map()
 for(const p of rows){
  const name=String(p[field]||'').trim()||(field==='brand'?'Other brands':'Other products')
  const key=name.toLowerCase()
  if(!groups.has(key))groups.set(key,{name,items:[]})
  groups.get(key).items.push(p)
 }
 return [...groups.values()]
}
export function salesTotals(rows){
 return rows.reduce((s,r)=>({units:s.units+r.units,revenue:s.revenue+r.revenue,profit:s.profit+r.profit}),{units:0,revenue:0,profit:0})
}
const eastern=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit'})
export function monthlySales(rows){
 if(rows.some(r=>r.shelf==null))return []
 const months=new Map()
 for(const row of rows)for(const purchase of row.purchases){
  const date=new Date(purchase.date)
  const key=Number.isFinite(date.getTime())?eastern.format(date):'0000-00'
  const name=key==='0000-00'?'Undated':new Date(key+'-01T12:00:00Z').toLocaleDateString('en-US',{month:'short',year:'2-digit',timeZone:'UTC'})
  const entry=months.get(key)||{name,key,revenue:0,profit:0,units:0}
  const amount=purchase.units*row.shelf
  entry.revenue+=amount;entry.profit+=amount-purchase.cost;entry.units+=purchase.units
  months.set(key,entry)
 }
 return [...months.values()].sort((a,b)=>a.key.localeCompare(b.key))
}

export function caseTarget(p,casePrice,prefs){
 const units=Number(p.units_per_case)
 const cents=Math.round(Number(casePrice)*100)
 const brand=prefs.brandMargins?.[brandKey(p.brand)]
 const inherited=brand==null||brand===''?prefs.margin:brand
 const own=prefs.entries?.[p.id]?.margin
 const target=own==null||own===''?inherited:own
 const available=Number.isSafeInteger(units)&&units>0&&Number.isSafeInteger(cents)&&cents>0
 const shelf=available?suggest(cents/units,target):null
 const revenue=shelf==null?null:shelf*units
 return {available,inherited,shelf,revenue,profit:revenue==null?null:revenue-cents}
}

export async function lifetimeOrders(client,account){
 const columns='id,created_at,order_status,accepted_at,subtotal,requires_quote,requested_delivery_date,confirmed_delivery_date,customer_id,is_test,square_invoice_status,square_invoice_number,square_invoice_url,square_environment,invoice_due_date,xm_order_stops(stops),order_items(quantity_cases,product_id,line_total,unit_price,sku_snapshot,product_name_snapshot,units_per_case_snapshot,products(id,brand,product_name,flavor,units_per_case))'
 const rows=[],seen=new Set()
 let expected
 do{
  const {data,error,count}=await client.from('orders').select(columns,{count:'exact'}).eq('customer_id',account).order('created_at',{ascending:false}).order('id',{ascending:false}).range(rows.length,rows.length+99)
  if(error||!Array.isArray(data)||!Number.isSafeInteger(count)||count<0)throw Error('Order history unavailable. Refresh to try again.')
  expected??=count
  if(expected!==count||(!data.length&&rows.length<count))throw Error('Order history changed. Refresh to try again.')
  for(const o of data){
   if(o.customer_id!==account||!o.id||seen.has(o.id))throw Error('Could not verify complete order history. Refresh to try again.')
   seen.add(o.id);rows.push(o)
  }
 }while(rows.length<expected)
 if(rows.length!==expected)throw Error('Incomplete order history. Refresh to try again.')
 return rows
}
