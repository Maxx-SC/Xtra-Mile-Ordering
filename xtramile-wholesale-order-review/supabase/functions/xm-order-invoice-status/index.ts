import {createClient} from 'npm:@supabase/supabase-js@2.49.1'

const origin='https://xtra-mile-ordering.vercel.app'
const base='https://connect.squareup.com'
const maxOrders=24
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const invoiceId=/^inv:[A-Za-z0-9_-]+$/
const liveStatuses=new Set(['DRAFT','UNPAID','SCHEDULED','PARTIALLY_PAID','PAID','PARTIALLY_REFUNDED','REFUNDED','CANCELED','FAILED','PAYMENT_PENDING'])
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'private, no-store','Content-Type':'application/json','Vary':'Origin'}
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers})

export async function serve(req:Request,env:(k:string)=>string,client=createClient,request=fetch){
 if(req.headers.get('Origin')&&req.headers.get('Origin')!==origin)return reply({error:'Forbidden'},403)
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST')return reply({error:'Method not allowed'},405)
 const auth=req.headers.get('Authorization')
 if(!auth||!/^Bearer [\w.-]+$/.test(auth))return reply({error:'Sign-in required'},401)
 try{
  const user=client(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{
   global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}
  })
  const identity=await user.auth.getUser()
  if(identity.error||!identity.data.user)return reply({error:'Sign-in required'},401)
  const access=await user.rpc('is_admin')
  if(access.error||access.data!==true)return reply({error:'Admin access required'},403)
  if(Number(req.headers.get('content-length')||0)>4096)return reply({error:'Invalid order selection'},400)
  let ids:unknown
  try{const raw=await req.text();if(raw.length>4096)return reply({error:'Invalid order selection'},400);ids=JSON.parse(raw)?.ids}catch{return reply({error:'Invalid order selection'},400)}
  if(!Array.isArray(ids)||ids.length===0||ids.length>maxOrders||!ids.every(id=>typeof id==='string'&&uuid.test(id)))return reply({error:'Invalid order selection'},400)
  const token=env('SQUARE_PRODUCTION_ACCESS_TOKEN'),location=env('SQUARE_PRODUCTION_LOCATION_ID')
  if(!token||!location||token===env('SQUARE_ACCESS_TOKEN')||env('SQUARE_PRODUCTION_ENVIRONMENT')!=='production'||env('SQUARE_PRODUCTION_BASE_URL')!==base)return reply({error:'Square status unavailable'},503)
  const orders=await user.from('orders').select('id,customer_id,square_order_id,square_invoice_id')
   .in('id',[...new Set(ids)]).eq('square_environment','production').eq('is_test',false)
  if(orders.error)return reply({error:'Order status unavailable'},503)
  const rows=orders.data.filter(o=>invoiceId.test(o.square_invoice_id||'')&&o.square_order_id)
  const customers=rows.length?await user.from('customers').select('id,square_customer_id,business_name').in('id',[...new Set(rows.map(o=>o.customer_id))]).eq('is_test',false):{data:[],error:null}
  if(customers.error)return reply({error:'Customer mapping unavailable'},503)
  const customerById=new Map<string,{square_customer_id:string|null,business_name:string|null}>(customers.data.map(c=>[c.id,c]))
  const aliases=rows.length?await user.from('xm_square_customer_merge_aliases').select('alias_id,canonical_id,customer_id').in('customer_id',[...new Set(rows.map(o=>o.customer_id))]):{data:[],error:null}
  if(aliases.error)return reply({error:'Customer alias verification unavailable'},503)
  const byOrder:Record<string,{invoiceId:string,status:string,method:string,mapping:string}>=Object.create(null)
  const mappingIssues:Record<string,string>=Object.create(null)
  let unavailable=0
  for(let i=0;i<rows.length;i+=4){
   await Promise.all(rows.slice(i,i+4).map(async o=>{
    try{
     const customer=customerById.get(o.customer_id)
     if(!customer?.square_customer_id){mappingIssues[o.id]='missing-link';return}
     const response=await request(base+'/v2/invoices/'+encodeURIComponent(o.square_invoice_id),{
      method:'GET',headers:{Authorization:'Bearer '+token,'Square-Version':'2026-11-18',Accept:'application/json'},
      signal:AbortSignal.timeout(3500),redirect:'error'
     })
     if(!response.ok)throw Error()
     const {invoice}=await response.json()
     if(!invoice||invoice.id!==o.square_invoice_id||invoice.order_id!==o.square_order_id||invoice.location_id!==location||!liveStatuses.has(invoice.status))throw Error()
     const recipient=invoice.primary_recipient?.customer_id
     const verifiedAlias=aliases.data.some(a=>a.customer_id===o.customer_id&&a.canonical_id===customer.square_customer_id&&a.alias_id===recipient)
     if(recipient!==customer.square_customer_id&&!verifiedAlias){mappingIssues[o.id]='recipient-mismatch';return}
     const name=(s:unknown)=>String(s||'').trim().toLowerCase().replace(/[‘’]/g,"'").replace(/\s+/g,' ')
     const mapping=name(invoice.primary_recipient.company_name)&&name(invoice.primary_recipient.company_name)===name(customer.business_name)?'verified':'business-name-review'
     const method=['EMAIL','SMS','SHARE_MANUALLY'].includes(invoice.delivery_method)?invoice.delivery_method:''
     byOrder[o.id]={invoiceId:invoice.id,status:invoice.status,method,mapping}
    }catch{unavailable++}
   }))
  }
  return reply({byOrder,mappingIssues,unavailable:unavailable+Object.keys(mappingIssues).length})
 }catch{return reply({error:'Invoice status unavailable'},503)}
}
Deno.serve(req=>serve(req,k=>Deno.env.get(k)||''))
