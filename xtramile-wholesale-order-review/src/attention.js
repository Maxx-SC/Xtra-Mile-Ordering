import {day} from './insights.js'

const key=s=>String(s||'').toLowerCase().replace(/\s*\((volume|tier)\s*\d+\)\s*$/,'').replace(/[^a-z0-9]/g,'').replace(/^solos/,'sollos').replace(/applefizze$/,'applefizz')
const brands=new Map([['hyq','HY.Q'],['kirra','Kirra'],['lovelybunch','Lovely Bunch'],['sollos','Sollos Yerba Mate'],['sollosyerbamate','Sollos Yerba Mate']])
const days=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000
function cadence(dates){
 const gaps=dates.slice(1).map((d,i)=>days(d,dates[i])).sort((a,b)=>a-b)
 if(!gaps.length)return null
 const mid=Math.floor(gaps.length/2)
 return Math.round((gaps[mid]+gaps[gaps.length-1-mid])/2)
}

// Only itemized NA lines can supply timing, value or product evidence.
// A mixed order has no reliable allocation of the unpaid invoice balance.
export function attentionSales(sales,items,products,aging,links,cents,today=day(Date.now())){
 if(!sales||items?.[0]?.[13]!=='Line Total'||items[0][0]!=='Order ID'||links?.[0]?.[0]!=='Invoice ID'||links[0][5]!=='Order ID'||aging?.[0]?.[0]!=='Invoice ID')return null
 const catalog=new Map(),offers=[]
 for(const row of products.slice(1)){
  const brand=brands.get(key(row[3])),name=String(row[4]||'').trim()
  if(!name)continue
  const id=key(name)
  if(catalog.has(id)&&catalog.get(id)!==brand)catalog.set(id,null)
  else catalog.set(id,brand)
  if(brand&&row[6]==='Current Catalog')offers.push({brand,name,id,value:cents(row[9])||0})
 }
 offers.sort((a,b)=>b.value-a.value)
 const orders=new Map(),accounts=new Map(),seen=new Set()
 for(const [order,date,account,status,line,,name,variation,qty,,,,,total] of items.slice(1)){
  if(!order||!['COMPLETED','OPEN'].includes(status))continue
  if(!orders.has(order))orders.set(order,{account,pure:true})
  const o=orders.get(order),id=key(name),brand=catalog.get(id)
  if(!account||account!==o.account||!brand||!(Number(qty)>0)||!date||!Number.isFinite(Date.parse(date))||/\b(sample[s]?|refund|credit|test)\b/i.test(name+' '+(variation||''))){o.pure=false;continue}
  const token=JSON.stringify([order,line])
  if(line&&seen.has(token))continue
  if(line)seen.add(token)
  const local=/^\d{4}-\d{2}-\d{2}$/.test(date)?date:day(date)
  if(local>today){o.pure=false;continue}
  if(!accounts.has(account))accounts.set(account,{dates:new Set(),orders:new Set(),held:new Set(),brands:new Set(),total:0,complete:true,overdue:0,last:''})
  const a=accounts.get(account),amount=cents(total)
  a.dates.add(local);a.orders.add(order);a.held.add(id);a.brands.add(brand)
  if(amount==null)a.complete=false
  else a.total+=amount
  if(local>a.last){a.last=local;a.lastItem=name}
 }
 const invoices=new Map(links.slice(1).filter(r=>r[0]&&r[5]).map(r=>[r[0],orders.get(r[5])]))
 const counted=new Set()
 for(const row of aging.slice(1)){
  const o=invoices.get(row[0]),a=accounts.get(row[2])
  if(!a||!o?.pure||o.account!==row[2]||counted.has(row[0])||!(Number(row[11])>0)||!['UNPAID','PARTIALLY_PAID','PAYMENT_FAILED'].includes(row[4]))continue
  counted.add(row[0]);a.overdue+=Math.max(0,cents(row[10])||0)
 }
 return sales.filter(r=>accounts.has(r.accountKey)).map(({accountKey,name,city})=>{
  const a=accounts.get(accountKey),interval=cadence([...a.dates].sort())
  const expected=interval?new Date(Date.parse(a.last)+interval*86400000).toISOString().slice(0,10):''
  const missing=offers.filter(p=>catalog.get(p.id)&&!a.held.has(p.id))
  const flavor=missing.find(p=>a.brands.has(p.brand)),other=missing.find(p=>!a.brands.has(p.brand))
  const offer=(flavor||other)?.name||''
  return {accountKey,name,city,na:true,last:a.last,lastItem:a.lastItem,orders:a.orders.size,days:days(today,a.last),interval,expected,late:expected?days(today,expected):null,
   estimate:a.complete?Math.round(a.total/a.orders.size):null,overdue:a.overdue,brands:[...a.brands].join(', '),offer,kind:flavor?'Flavor extension':'New product',
   recommendation:[flavor&&'New flavor: '+flavor.name,other&&'New brand: '+other.name].filter(Boolean).join(' | ')}
 })
}

export function attentionCases(rows){
 return (rows||[]).filter(r=>brands.has(key(r.brand)))
}
