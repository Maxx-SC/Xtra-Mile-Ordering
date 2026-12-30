import {day} from './insights.js'
import {readRoute} from './routePlaces.js'
const clean=v=>String(v??'').trim()
const key=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^solos/,'sollos').replace(/applefizze$/,'applefizz')
const money=v=>{if(v==null||v==='')return null;const n=Number(String(v).replace(/[$,]/g,'').replace(/^\((.*)\)$/,'-$1'));return Number.isFinite(n)?Math.round(n*100):null}
const qty=v=>v==null||v===''?null:Number.isFinite(Number(v))?Number(v):null
const date=v=>{const s=clean(v);if(!s||!Number.isFinite(Date.parse(s)))return '';return /^\d{4}-\d\d-\d\d$/.test(s)?s:day(s)}
const naBrands=new Map([['hyq','HY.Q'],['kirra','Kirra'],['lovelybunch','Lovely Bunch'],['sollos','Sollos'],['sollosyerbamate','Sollos']])
const badLine=/\b(sample[s]?|refund|credit|test|fee|shipping|delivery|gratuity|deposit)\b/i
export const reviewRanges=["Dashboard!A3:A3","Orders!A1:M","'Item Sales'!A1:N","'Sales Transactions'!A1:P","'SKU Performance'!A1:P"]
export function resolveReview(selection,accounts){
 const matches=id=>accounts.filter(c=>c.is_test===false&&(c.square_customer_id===id||c.square_customer_aliases?.includes(id)))
 const account=selection.kind==='portal'?accounts.find(c=>c.id===selection.id):matches(selection.id).length===1?matches(selection.id)[0]:null
 if(selection.kind==='portal'&&!account)return {account:null,ids:[],warning:'Account no longer available.'}
 if(account?.is_test!==false&&account)return {account,ids:[],warning:'Test accounts are excluded from production history.'}
 if(selection.kind==='square'&&matches(selection.id).length>1)return {account:null,ids:[],warning:'This Square ID is linked to multiple accounts. Review the mapping before using its history.'}
 if(account&&!['linked','created'].includes(account.square_customer_sync_status))return {account,ids:[],warning:'Square mapping is not confirmed. Portal history remains separate.'}
 const ids=account?[...new Set([account.square_customer_id,...(account.square_customer_aliases||[])].filter(Boolean))]:[selection.id]
 if(ids.some(id=>matches(id).length>1))return {account,ids:[],warning:'A Square ID or historical alias is shared by multiple accounts. Review the mapping before using its history.'}
 return {account,ids,warning:ids.length?'':'No linked Square customer yet.'}
}
// Server-side: retain only exact selected customer IDs and consistent order joins.
// Never match orders by business name, contact information, or location.
export function accountOrderReview([stamp,orders,items,payments,products],ids,today=day(Date.now())){
 const generated=clean(stamp?.[0]?.[0]).split('Generated: ')[1]
 if(!generated||orders?.[0]?.[0]!=='Order ID'||orders[0][4]!=='Customer ID'||orders[0][6]!=='Order Status'||orders[0][9]!=='Order Total'||items?.[0]?.[2]!=='Customer ID'||items[0][4]!=='Line Item ID'||items[0][13]!=='Line Total'||payments?.[0]?.[0]!=='Payment ID'||payments[0][3]!=='Order ID'||payments[0][11]!=='Refunded Amount'||products?.[0]?.[3]!=='Brand'||products[0][4]!=='Product')throw Error('Changed source columns')
 const selected=new Set(ids),byId=new Map(),ambiguous=new Set(),ambiguousSelected=new Set(),catalog=new Map()
 for(const r of products.slice(1)){if(!r[4])continue;const k=key(r[4]),brand=naBrands.get(key(r[3]))||null;catalog.set(k,catalog.has(k)&&catalog.get(k)!==brand?null:brand)}
 for(const r of orders.slice(1)){
  const id=clean(r[0]),account=clean(r[4]);if(!id)continue
  if(byId.has(id)){
   const old=byId.get(id)
   if(old.account!==account||old.date!==date(r[1])||old.status!==(clean(r[6]).toUpperCase()||'UNKNOWN')||old.total!==money(r[9])){
    ambiguous.add(id);if(selected.has(account)||selected.has(old.account))ambiguousSelected.add(id)
   }
   continue
  }
  byId.set(id,{id,account,date:date(r[1]),status:clean(r[6]).toUpperCase()||'UNKNOWN',source:clean(r[7]),total:money(r[9]),lines:[],refunded:0,refundKnown:true,hasPayment:false,lineIssues:false})
 }
 for(const [id,o] of byId)if(!selected.has(o.account)||ambiguous.has(id))byId.delete(id)
 const seen=new Map()
 for(const r of items.slice(1)){
  const o=byId.get(clean(r[0]));if(!o)continue
  if(clean(r[2])!==o.account||clean(r[3]).toUpperCase()!==o.status||!r[4]||!r[6]){o.lineIssues=true;continue}
  const token=JSON.stringify([o.id,r[4]])
  const signature=JSON.stringify(r.slice(0,14))
  if(seen.has(token)){if(seen.get(token)!==signature)o.lineIssues=true;continue}seen.set(token,signature)
  const name=clean(r[6]),variation=clean(r[7])
  const amount=money(r[13]),quantity=qty(r[8])
  const brand=catalog.get(key(name))||null
  o.lines.push({name,variation,quantity,amount,brand,eligible:!!brand&&!badLine.test(name+' '+variation)})
 }
 const paymentIds=new Set()
 for(const r of payments.slice(1)){
  const o=byId.get(clean(r[3]));if(!o||clean(r[5]).toUpperCase()!=='COMPLETED')continue
  if(!r[0]||(r[2]&&!selected.has(clean(r[2])))||clean(r[13]).toUpperCase()!=='USD'){o.refundKnown=false;continue}
  if(paymentIds.has(r[0]))continue;paymentIds.add(r[0])
  o.hasPayment=true
  const refund=money(r[11]);if(refund===null||refund<0)o.refundKnown=false;else o.refunded+=refund
 }
 const sorted=[...byId.values()].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id))
 const completed=sorted.filter(o=>o.status==='COMPLETED'&&o.date&&o.date<=today)
 const historical=completed.filter(o=>o.refunded===0&&o.refundKnown&&o.lines.some(l=>l.quantity>0))
 const na=historical.flatMap(o=>{
  const lines=o.lines.filter(l=>l.eligible&&l.quantity>0&&l.amount>0)
  if(!lines.length||o.lineIssues||o.lines.some(l=>l.eligible&&(l.quantity==null||l.amount==null||l.amount<0)))return []
  const value=lines.reduce((sum,l)=>sum+l.amount,0)
  return [{date:o.date,value}]
 })
 const dates=[...new Set(na.map(o=>o.date))].sort()
 const gaps=dates.slice(1).map((d,i)=>(Date.parse(d)-Date.parse(dates[i]))/86400000).sort((a,b)=>a-b)
 const interval=gaps.length?Math.round((gaps[Math.floor((gaps.length-1)/2)]+gaps[Math.floor(gaps.length/2)])/2):null
 const last=dates.at(-1)||null
 const expected=interval&&last?new Date(Date.parse(last)+interval*86400000).toISOString().slice(0,10):null
 const recent=na.slice(0,3)
 const forecast={last,interval,expected,orders:na.length,value:interval&&recent.length?Math.round(recent.reduce((sum,o)=>sum+o.value,0)/recent.length):null,sample:recent.length}
 const summary={completed:completed.length,open:sorted.filter(o=>o.status==='OPEN').length,last:historical[0]?.date||null,value:completed.length&&completed.every(o=>o.total!==null)?completed.reduce((sum,o)=>sum+o.total,0):completed.length?null:0,
  refunded:completed.reduce((sum,o)=>sum+o.refunded,0),refundIncomplete:completed.some(o=>!o.refundKnown||!o.hasPayment),unknownOrders:ambiguousSelected.size}
 return {generated,summary,forecast,orders:sorted.map(({account,lines,...o})=>({...o,lines:lines.map(({eligible,...l})=>l)}))}
}
// Each saved sales-action key describes the current record for a purchase
// cycle or standalone route stop. This is not an append-only audit trail.
export function accountNurture(records,ids){
 const set=new Set(ids)
 return Object.entries(records||{}).flatMap(([item,saved])=>{
  if(!saved||saved.category==='Sales visibility')return []
  let accountKey=readRoute(item)?.accountKey
  if(!accountKey){let fields;try{fields=JSON.parse(item)}catch{return []}
   if(Array.isArray(fields)&&fields.length===6&&['review','reorder'].includes(fields[0]))accountKey=fields[1]
  }
  if(!accountKey||!set.has(accountKey))return []
  return [{item,category:saved.category,stage:saved.stage,note:saved.note,due:saved.due,changed:saved.changed,start:saved.start_time,end:saved.end_time}]
 }).sort((a,b)=>(b.changed||'').localeCompare(a.changed||'')||a.item.localeCompare(b.item))
}
