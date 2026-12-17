import {attentionSales} from './attention.js'
import {buildSales} from './opportunities.js'
export const ranges=["Dashboard!A3:A3","'Period Performance'!A1:K","'Brand Performance'!A1:J","'Account Performance'!A1:AG","'SKU Performance'!A1:P"]
function cents(value){
  if(value==null||value==='')return null
  const n=Number(String(value).replace(/[$,]/g,'').replace(/^\((.*)\)$/,'-$1'))
  if(!Number.isFinite(n))throw Error('Invalid currency')
  return Math.round(n*100)
}
export function historyReport([stamp,...tables]){
  const generated=stamp[0][0].split('Generated: ')[1]
  if(!generated)throw Error('Missing source timestamp')
  const report={generated}
  const layout=[
    ['Period',1,2,5,6,3],['Brand',2,3,6,7,4],
    ['Account',2,7,8,9,null],['Product',4,9,12,13,10]
  ]
  layout.forEach(([key,label,sales,cost,profit,mapped],i)=>{
    const [header,...rows]=tables[i]
    if(!/Revenue$/.test(header[sales])||header[profit]!=='Mapped Gross Profit'||header[cost]!=='Known COGS')throw Error('Changed columns in '+key)
    report[key]=rows.filter(r=>i===0?['Lifetime','Annual','Quarterly','Monthly','Weekly'].includes(r[0]):(r[0]!=null&&r[0]!=='')||Math.abs(cents(r[sales])||0)>0).map(r=>{
      const revenue=cents(r[sales]),cogs=cents(r[cost]),gp=cents(r[profit])
      const covered=mapped===null?(gp==null||cogs==null?null:gp+cogs):cents(r[mapped])
      if(covered!=null&&gp!=null&&cogs!=null&&Math.abs(covered-gp-cogs)>2)throw Error('Cost mismatch in '+key)
      const title=String(r[label]||'Unassigned').trim()
      const name=key==='Account'&&title==='Unknown Customer'?title+' · '+(r[0]?'Rank '+r[0]:'Unranked'):title
      return {name,type:i===0?r[0]:'Lifetime',revenue,cogs,gp,covered}
    })
  })
  if(report.Period.filter(r=>r.type==='Lifetime').length!==1)throw Error('Missing lifetime totals')
  const sales=buildSales(tables[2],tables[6],tables[3],tables[4],tables[5],cents)
  if(tables[8]?.[0]?.[0]==='Customer ID'&&tables[9]?.[0]?.[0]==='Street Address'&&tables[9][0][3]==='ZIP Code'){
    const ids=new Set((sales||[]).map(r=>r.accountKey))
    report.visitAddresses=tables[8].map(([id],i)=>[id,...(tables[9][i]||[])]).filter(([id])=>id&&ids.has(id))
  }
  const attention=attentionSales(sales,tables[6],tables[3],tables[5],tables[10],cents)
  return {...report,attention,...(tables[7]?{caseRows:caseHistory(tables[6],tables[3],tables[7])}:{}),...(sales?{sales}:{}),...followUps(tables[4],tables[5])}
}

export const followUpRanges=["'Reorder Opportunities'!A1:Z","'Invoice Aging'!A1:M","'Item Sales'!A1:N","'SKU Costs'!A1:F","Customers!A1:A","Customers!G1:J","Invoices!A1:F"]
export function followUps(reorder,aging){
 if(!reorder||!aging)return {}
 if(reorder[0][3]!=='Company'||reorder[0][21]!=='Top Historical Brands'||reorder[0][18]!=='Estimated Next Order Value'||aging[0][10]!=='Outstanding Balance'||aging[0][11]!=='Days Past Due')throw Error('Check workbook columns')
 const reorders=reorder.slice(1).filter(r=>r[3]&&r[1]&&!/internal validation/i.test(r[3])).map(r=>{
   const brands=String(r[21]||'')
   return {name:String(r[3]),priority:String(r[1]),city:String(r[5]||''),last:String(r[13]||''),expected:String(r[16]||''),brands,
     na:/(?:^|,\s*)(HY\.Q|Kirra|Lovely Bunch|Sollos|Solos)(?:,|$)/i.test(brands),
     estimate:cents(r[18]),gp:cents(r[19]),overdue:cents(r[24])}
 })
 const invoices=aging.slice(1).filter(r=>['UNPAID','PARTIALLY_PAID','PAYMENT_FAILED'].includes(String(r[4]).toUpperCase())&&cents(r[10])>0&&!/internal validation/i.test(r[3])&&String(r[1]).replace(/^0+/,'')!=='706').map(r=>({
   name:String(r[3]||'Unknown'),number:String(r[1]||''),due:String(r[7]||''),balance:cents(r[10]),days:r[11]==null||r[11]===''?null:Number(r[11]),bucket:String(r[12]||'Unclassified')
 })).sort((a,b)=>(b.days??-1)-(a.days??-1))
 return {reorders,invoices}
}

export function caseHistory(items,products,units){
 if(items?.[0]?.[8]!=='Quantity'||units?.[0]?.[5]!=='Units Per Selling Variation')return []
 const norm=x=>String(x||'').replace(/\s*[-–—]\s*/g,' ').replace(/\s+/g,' ').trim().toLowerCase()
 const brands=new Map(products.slice(1).filter(r=>r[3]&&r[4]).map(r=>[norm(r[4]),r[3].trim()]))
 const byId=new Map(),byName=new Map()
 for(const [id,n,,,,size] of units.slice(1)){
  if(!id||!n||![12,24].includes(Number(size)))continue
  const pack={name:n.trim(),size:Number(size)}
  byId.set(id,pack)
  const k=norm(n)
  byName.set(k,byName.has(k)&&byName.get(k)?.size!==pack.size?null:pack)
 }
 const seen=new Set(),groups=new Map()
 for(const [order,date,account,status,line,id,n,v,q] of items.slice(1)){
  const qty=Number(q)
  if(!account||!n||!Number.isFinite(qty)||qty<=0||!['COMPLETED','OPEN'].includes(status))continue
  const key=JSON.stringify([account,order,line])
  if(line&&order&&seen.has(key))continue
  if(line&&order)seen.add(key)
  const description=n+' '+(v||'')
  if(/\b(credit|fee|refund|sample|samples|single|shipping|delivery|deposit|gratuity)\b|\b4[ -]?pack/i.test(description))continue
  const pack=byId.get(id)||byName.get(norm(n))
  const name=pack?.name||n.trim(),brand=brands.get(norm(name))||brands.get(norm(n))||''
  const flavor=brand&&name.toLowerCase().startsWith(brand.toLowerCase())?name.slice(brand.length).replace(/^[\s–—-]+/,'')||name:name
  const half=/\b1\/2\b|half case/i.test(description)
  const size=pack?.size||0
  const known=!!size||half||/\bcase\b/i.test(description)
  const k=JSON.stringify([account,brand,norm(flavor),size,known])
  if(!groups.has(k))groups.set(k,{account,brand,flavor,size,cases:0,open:0,unknown:0,last:''})
  const row=groups.get(k)
  if(!known){row.unknown+=qty;continue}
  if(status==='OPEN'){row.open+=qty*(half?0.5:1);continue}
  row.cases+=qty*(half?0.5:1)
  if(date>row.last)row.last=date
 }
 return [...groups.values()].sort((a,b)=>b.cases-a.cases||b.open-a.open||a.flavor.localeCompare(b.flavor))
}
