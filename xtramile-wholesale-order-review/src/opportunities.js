const clean=s=>String(s??'').trim().toLowerCase()
const productKey=s=>clean(s).replace(/\s*\((?:volume|tier)\s*\d+\)\s*$/,'').replace(/[^a-z0-9]/g,'').replace(/^solosyerba/,'sollosyerba')
const brandKey=s=>productKey(s)==='solos'?'sollos':productKey(s)
const display=p=>clean(p.name).startsWith(clean(p.brand))?p.name.replace(/\s*[-–—]\s*/,' · '):p.brand+' · '+p.name
const num=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v)
const usd=v=>v==null?'—':(v/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
export const queues=['Needs Attention','Reorder Priorities','Grow Accounts']
export function buildSales(accounts,items,products,reorders,invoices,cents){
 if(!accounts?.[0]?.includes('Brand Portfolio')||!items)return null
 if(accounts[0][27]!=='Brand Portfolio'||items[0][6]!=='Product Name'||items[0][2]!=='Customer ID'||products[0][6]!=='Catalog Status')throw Error('Sales columns changed')
 const purchases=new Map(), latest=new Map(), notes=new Map((reorders||[]).slice(1).filter(r=>r[2]).map(r=>[r[2],r]))
 const eligible=/^(hy\.q|kirra|lovely bunch|sollos|solos)$/i
 const choices=products.slice(1).filter(r=>eligible.test(r[3])&&r[6]==='Current Catalog'&&r[4]).map(r=>({brand:r[3],name:r[4].trim(),sales:cents(r[9])||0})).sort((a,b)=>b.sales-a.sales)
 for(const [,date,id,status,,,name,,qty] of items.slice(1)){
   if(!id||!name||!(Number(qty)>0)||!['COMPLETED','OPEN'].includes(status))continue
   if(!purchases.has(id))purchases.set(id,new Set())
   purchases.get(id).add(productKey(name))
   if(!latest.has(id)||date>latest.get(id).date)latest.set(id,{date,name})
 }
 const overdue=new Map()
 for(const r of (invoices||[]).slice(1)){
   if(!r[2]||!['UNPAID','PARTIALLY_PAID','PAYMENT_FAILED'].includes(r[4])||!(Number(r[11])>0))continue
   overdue.set(r[2],(overdue.get(r[2])||0)+(cents(r[10])||0))
 }
 return accounts.slice(1).filter(r=>r[1]&&r[2]&&!/internal validation|unknown customer/i.test(r[2])&&(Number(r[12])>0||overdue.has(r[1])||cents(r[31])>0)).map(r=>{
   const id=r[1],note=notes.get(id),held=purchases.get(id),brands=String(r[27]||'').split(',').map(clean)
   const carried=new Set(brands.map(brandKey))
   for(const p of choices)if(held?.has(productKey(p.name)))carried.add(brandKey(p.brand))
   const missing=choices.filter(p=>held&&!held.has(productKey(p.name)))
   const flavor=missing.find(p=>carried.has(brandKey(p.brand)))
   const other=missing.find(p=>!carried.has(brandKey(p.brand)))
   const recommendation=[flavor&&'New flavor: '+display(flavor),other&&'New brand: '+display(other)].filter(Boolean).join(' | ')
   const offer=flavor||other
   return {accountKey:id,recommendation,name:r[2].trim(),city:r[4]||'',last:r[21],days:num(r[22]),interval:num(r[23]),expected:r[24],late:num(r[25]),orders:Number(r[12]),estimate:cents(note?.[18]||r[13]),overdue:Math.max(0,cents(r[31])||0,overdue.get(id)||0),brands:r[27]||'',lastItem:latest.get(id)?.name||'',na:brands.some(b=>eligible.test(b))||choices.some(p=>carried.has(brandKey(p.brand))),offer:offer?.name||'',kind:flavor?'Flavor extension':'New product',priority:note?.[1]||r[29]||''}
 })
}
export function opportunities(data){
 const groups=[[],[],[]]
 if(!data)return groups
 const accounts=data.sales??(data.reorders||[]).map(r=>({...r,late:/P1|P2/.test(r.priority)?0:null}))
 for(const r of accounts){
   const overdue=r.overdue>0
   const dormant=/reactivation|dormant|lapsed/i.test(r.priority)||r.late>Math.max(30,Number(r.interval)||0)
   const first=/first reorder/i.test(r.priority)||(r.orders===1&&r.days>=14)
   const due=r.late!=null?r.late>=-5:/^P[123]/.test(r.priority)
   const na=r.na===true
   if(overdue||dormant||first||(!na&&due)){
     const reason=overdue?usd(r.overdue)+' past due':dormant?'Past the usual order cycle':first?'First order follow-up':'Review product fit'
     const action=overdue?'Verify the unpaid balance and ask for a payment update before discussing another order.':first?'Ask how the first delivery sold and which flavors customers requested.':!na?'Ask whether the buyer is interested in non-alcoholic samples before proposing a new order.':'Ask what changed since the last order and check current shelf space.'
     groups[0].push({...r,reason,action,rank:overdue?3:na?2:1})
     continue
   }
   if(due&&na)groups[1].push({...r,reason:r.late>0?r.late+' days past expected':r.late<0?'Expected in '+(-r.late)+' days':'Reorder window',action:'Ask what is left on the shelf and confirm quantities before the Tuesday 6 PM cutoff.'})
   if(na&&r.offer&&r.days!=null&&r.days>=7&&r.days<=90)groups[2].push({...r,reason:r.kind,action:'Offer a sample of '+r.offer+'. Confirm current placement and availability before quoting.'})
 }
 groups[0].sort((a,b)=>b.rank-a.rank||b.overdue-a.overdue||(b.late||0)-(a.late||0))
 groups[1].sort((a,b)=>(b.late||0)-(a.late||0)||b.estimate-a.estimate)
 groups[2].sort((a,b)=>Number(b.kind==='Flavor extension')-Number(a.kind==='Flavor extension')||b.orders-a.orders)
 return groups
}
