import assert from 'node:assert/strict'
import {generateKeyPairSync} from 'node:crypto'
import {resolveReview,accountOrderReview,accountNurture,reviewRanges} from '../src/accountReview.js'
import {serve} from '../api/account-review.js'
const portal={id:'portal1',business_name:'Same Market',city:'Charleston',is_test:false,square_customer_id:'SQ1',square_customer_aliases:['SQold'],square_customer_sync_status:'linked'}
const other={...portal,id:'portal2',city:'Mount Pleasant',square_customer_id:'SQ2',square_customer_aliases:[]}
assert.deepEqual(resolveReview({kind:'portal',id:'portal1'},[portal,other]).ids,['SQ1','SQold'])
assert.deepEqual(resolveReview({kind:'square',id:'SQold'},[portal,other]).ids,['SQ1','SQold'])
assert.deepEqual(resolveReview({kind:'square',id:'SQ3'},[portal,other]).ids,['SQ3'])
assert.deepEqual(resolveReview({kind:'portal',id:'portal1'},[portal,{...other,square_customer_aliases:['SQold']}]).ids,[])
assert.deepEqual(resolveReview({kind:'portal',id:'portal1'},[{...portal,square_customer_sync_status:'pending'},other]).ids,[])
assert.deepEqual(resolveReview({kind:'portal',id:'missing'},[portal,other]).ids,[])
const order=(id,date,account,status,amount)=>[id,date,'','',account,'LOC',status,'Square',1,amount,'','','']
const item=(id,date,account,status,line,name,amount)=>[id,date,account,status,line,'variation',name,'Case',1,amount,amount,'$0','$0',amount]
const payment=(id,order,account,refund)=>[id,'2026-12-01',account,order,'LOC','COMPLETED','CARD',100,0,100,0,refund,100,'USD','','']
const tables=[
 [['Generated: Dec 29, 2026']],
 [['Order ID','Created Date','Updated Date','Closed Date','Customer ID','Location ID','Order Status','Source','Line Item Count','Order Total','Discounts','Tax','Tips'],
  order('A','2026-12-01','SQold','COMPLETED','$40.00'),order('B','2026-12-08','SQ1','COMPLETED','$60.00'),order('C','2026-12-15','SQ1','COMPLETED','$80.00'),
  order('R','2026-12-20','SQ1','COMPLETED','$100.00'),order('O','2026-12-27','SQ1','OPEN','$150.00'),order('Other','2026-12-28','SQ2','COMPLETED','$900.00'),
  order('Ambiguous','2026-12-28','SQ1','COMPLETED','$500.00'),order('Ambiguous','2026-12-28','SQ2','COMPLETED','$500.00')],
 [['Order ID','Order Date','Customer ID','Order Status','Line Item ID','Catalog Variation ID','Product Name','Variation','Quantity','Unit Price','Gross Sales','Discounts','Tax','Line Total'],
  item('A','2026-12-01','SQold','COMPLETED','l1','HY.Q - Lemon Lime','$40.00'),item('B','2026-12-08','SQ1','COMPLETED','l2','Kirra - Mango','$60.00'),
  item('C','2026-12-15','SQ1','COMPLETED','l3','HY.Q - Lemon Lime','$80.00'),item('C','2026-12-15','SQ1','COMPLETED','l3','HY.Q - Lemon Lime','$80.00'),
  item('R','2026-12-20','SQ1','COMPLETED','l4','HY.Q - Lemon Lime','$100.00'),item('O','2026-12-27','SQ1','OPEN','l5','HY.Q - Lemon Lime','$150.00'),item('Other','2026-12-28','SQ2','COMPLETED','l6','Kirra - Mango','$900.00'),
  item('A','2026-12-01','SQ2','COMPLETED','wrong','Secret other branch','$900.00')],
 [['Payment ID','Transaction Date','Customer ID','Order ID','Location ID','Status','Payment Method','Sale Amount','Tip Amount','Total Collected','Processing Fees','Refunded Amount','Net Proceeds','Currency','Receipt Number','Receipt URL'],
 payment('p1','B','SQ1','$0'),payment('p2','C','SQ1','$0'),payment('p3','R','SQ1','$100')],
 [['Revenue Rank','Gross Profit Rank','30-Day Velocity Rank','Brand','Product'],[1,1,1,'HY.Q','HY.Q - Lemon Lime'],[2,1,1,'Kirra','Kirra - Mango']]
]
const report=accountOrderReview(tables,['SQ1','SQold'],'2026-12-29')
assert.equal(report.summary.completed,4)
assert.equal(report.summary.open,1)
assert.equal(report.summary.refunded,10000)
assert.equal(report.summary.unknownOrders,1)
assert.equal(report.summary.value,28000)
assert.equal(report.orders.length,5)
assert.equal(report.orders.find(o=>o.id==='C').lines.length,1)
assert.ok(!JSON.stringify(report).includes('Secret other branch'))
assert.ok(!JSON.stringify(report).includes('Other'))
assert.deepEqual(report.forecast,{last:'2026-12-15',interval:7,expected:'2026-12-22',orders:2,value:7000,sample:2})
const single=accountOrderReview(tables,['SQ2'],'2026-12-29');assert.equal(single.forecast.interval,null);assert.equal(single.forecast.expected,null);assert.equal(single.forecast.value,null)
const records={
 [JSON.stringify(['route','uuid','SQ1','Same Market','Charleston'])]:{stage:'done',note:'Samples delivered',category:'Nurture',changed:'2026-12-01T00:00:00Z'},
 [JSON.stringify(['reorder','SQold','Charleston','2026-12-01',1,'Same Market'])]:{stage:'planned',due:'2026-12-28',note:'Check shelf stock',category:'Reorder',changed:'2026-12-20T00:00:00Z'},
 [JSON.stringify(['route','uuid2','SQ2','Same Market','Mount Pleasant'])]:{stage:'done',note:'Wrong branch',category:'Nurture'},
 [JSON.stringify(['route','uuid3','','Same Market','Charleston'])]:{stage:'done',note:'Unlinked note',category:'Nurture'}
}
assert.deepEqual(accountNurture(records,['SQ1','SQold']).map(r=>r.note),['Check shelf stock','Samples delivered'])
let calls=[],statusCode,body,headers={}
const res={setHeader:(k,v)=>headers[k]=v,status:n=>{statusCode=n;return res},json:v=>{body=v;return res}}
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
const env={VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_ANON_KEY:'mock',BI_SERVICE_EMAIL:'test@example.net',BI_PRIVATE_KEY:privateKey.export({type:'pkcs8',format:'pem'}),BI_SHEET_ID:'workbook'}
const request=admin=>async(url,opts)=>{
 calls.push(url)
 if(url.endsWith('/rpc/is_admin'))return {ok:true,json:async()=>admin}
 if(url==='https://oauth2.googleapis.com/token')return {ok:true,json:async()=>({access_token:'mock'})}
 return {ok:true,json:async()=>({valueRanges:tables.map(values=>({values}))})}
}
await serve({method:'GET',headers:{},query:{ids:'SQ1'}},res,env,request(true));assert.equal(statusCode,401);assert.equal(calls.length,0)
await serve({method:'GET',headers:{authorization:'Bearer mock'},query:{ids:'SQ1'}},res,env,request(false));assert.equal(statusCode,403);assert.equal(calls.length,1)
calls=[]
await serve({method:'GET',headers:{authorization:'Bearer mock'},query:{ids:'SQ1,../SQ2'}},res,env,request(true));assert.equal(statusCode,400);assert.equal(calls.length,0)
await serve({method:'GET',headers:{authorization:'Bearer mock'},query:{ids:'SQ1,SQold'}},res,env,request(true));assert.equal(statusCode,200);assert.equal(calls.length,3);assert.equal(headers['Cache-Control'],'private, no-store')
assert.deepEqual(new URL(calls[2]).searchParams.getAll('ranges'),reviewRanges)
assert.equal(body.orders.length,5);assert.ok(!JSON.stringify(body).includes('Secret other branch'))
console.log('Account review identity, order deduplication, refunds, NA cadence, exact linked nurture and admin-only API passed.')
