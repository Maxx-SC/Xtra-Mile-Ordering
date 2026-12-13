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
   const row=items.get(line.product_id)||{...p,id:line.product_id,units:0,cost:0,orders:new Set()}
   row.units+=units;row.cost+=cost;row.orders.add(o.id);items.set(row.id,row)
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

export function projection(row,scenario={}){
 const units=scenario.units??row.units
 const margin=scenario.margin??row.target
 const shelf=suggest(row.cost/row.units,margin)
 if(shelf==null||!Number.isSafeInteger(units)||units<0||units>row.units)return null
 const revenue=units*shelf
 return {units,margin:Number(margin),shelf,revenue,profit:revenue-Math.round(row.cost*units/row.units)}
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
export function forecast(rows,changes={}){
 let units=0,capacity=0,revenue=0,profit=0,ready=true
 for(const p of rows){
  const plan=projection(p,changes[p.id])
  capacity+=p.units
  units+=changes[p.id]?.units??p.units
  if(!plan){ready=false;continue}
  revenue+=plan.revenue;profit+=plan.profit
 }
 return {capacity,units,revenue:ready?revenue:null,profit:ready?profit:null,margin:ready&&revenue?profit/revenue:null}
}
export function splitUnits(items,count){
 const total=items.reduce((sum,p)=>sum+p.units,0)
 if(!Number.isInteger(count)||count<0||count>total)throw Error('Invalid projected quantity')
 const parts=items.map(p=>({id:p.id,n:Math.floor(count*p.units/total),rest:count*p.units%total}))
 let left=count-parts.reduce((s,p)=>s+p.n,0)
 return Object.fromEntries(parts.sort((a,b)=>b.rest-a.rest).map(p=>[p.id,p.n+(left-->0?1:0)]))
}
