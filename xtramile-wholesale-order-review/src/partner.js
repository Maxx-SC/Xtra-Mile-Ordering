export function suggest(cost,margin){
 const m=Number(margin)
 if(!Number.isFinite(cost)||cost<=0||String(margin).trim()===''||!Number.isFinite(m)||m<0||m>=100)return null
 return Math.ceil(cost*100/(100-m)-1e-8)
}
export function performance(orders,products,entries,margin,account){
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
  const e=entries[p.id]||{},target=e.margin==null||e.margin===''?margin:e.margin
  const shelf=suggest(p.cost/p.units,target)
  const sold=Number(e.sold),price=Math.round(Number(e.price)*100)
  const ok=e.sold!=null&&e.sold!==''&&Number.isSafeInteger(sold)&&sold>=0&&sold<=p.units&&(sold===0||(Number.isSafeInteger(price)&&price>0&&/^\d+(\.\d{1,2})?$/.test(e.price)))
  const revenue=ok?sold*price||0:null,profit=ok?revenue-Math.round(p.cost*sold/p.units):null
  return {...p,target,shelf,sold:ok?sold:null,revenue,profit,rate:ok?sold/p.units:null,repeats:p.orders.size}
 })
 const winners=rows.filter(r=>r.profit>0&&r.rate>=0.6).sort((a,b)=>b.profit-a.profit)
 const anchors=winners.length?winners:rows.filter(r=>r.repeats>=2&&r.sold===null).sort((a,b)=>b.repeats-a.repeats)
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
 const units=scenario.units??row.sold??0
 const margin=scenario.margin??row.target
 const shelf=suggest(row.cost/row.units,margin)
 if(shelf==null||!Number.isSafeInteger(units)||units<0||units>row.units)return null
 const revenue=units*shelf
 return {units,margin:Number(margin),shelf,revenue,profit:revenue-Math.round(row.cost*units/row.units)}
}
