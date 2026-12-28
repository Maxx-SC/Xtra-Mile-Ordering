import {createClient} from 'npm:@supabase/supabase-js@2.49.1'
const env=(k:string)=>Deno.env.get(k)||''
const headers={'Access-Control-Allow-Origin':'https://xtra-mile-ordering.vercel.app','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(result:string,status=200)=>Response.json({result},{headers,status})
const currency=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n)
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply('method',405)
 try{
  const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if(!token)return reply('login',401)
  const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}})
  const {data:{user},error:authError}=await db.auth.getUser(token)
  if(authError||!user?.email_confirmed_at)return reply('login',401)
  const caller=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}})
  const {id}=await req.json()
  if(typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))return reply('invalid',400)
  const {data:order,error:lookup}=await caller.rpc('xm_manual_order_receipt',{p_order:id})
  if(lookup||!order||order.id!==id)return reply('held',403)
  const email=String(order.email||'').trim().toLowerCase()
  if(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)||email.length>254)return reply('missing_contact_email',422)
  const api=env('XM_WELCOME_RESEND_KEY')
  if(!api)return reply('unavailable',503)
  const receipts=()=>db.from('xm_order_receipts')
  const {error}=await receipts().insert({order_id:id})
  if(error){
   if(error.code!=='23505')return reply('unavailable',503)
   const {data}=await receipts().select('state').eq('order_id',id).single()
   return data?.state==='accepted'?reply('accepted'):reply('reserved',409)
  }
  const number='#'+id.slice(0,8)
  const date=order.confirmed_delivery_date?new Date(order.confirmed_delivery_date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}):null
  const quote=order.requires_quote===true
  const lines=(order.items||[]).map((i:any)=>String(i.cases)+' case'+(i.cases===1?'':'s')+' · '+i.name+(i.total==null?'':' — '+currency(Number(i.total))))
  const subject='Xtra-Mile Ordering | '+(quote?'Quote request received ':'Order confirmed ')+number
  const text=['Hi '+order.business_name+',',quote?'We received your wholesale quote request '+number+'. We will contact you to confirm pricing and delivery.':'Your Xtra-Mile Beverage order '+number+' is confirmed.','Order details:',lines.join('\n'),quote?'Pricing pending.':'Order subtotal: '+currency(Number(order.subtotal)),date?'Confirmed delivery: '+date:quote?'Delivery will be arranged after pricing is confirmed.':'We will confirm your delivery date separately.', 'Need to make a change? Reply to this email with your order number.','Thanks,\nMaxx Baldino\nXtra-Mile Beverage Company'].join('\n\n')
  const sent=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),headers:{Authorization:'Bearer '+api,'Content-Type':'application/json','Idempotency-Key':'xm-order-'+id},body:JSON.stringify({from:'Xtra-Mile Ordering <hello@xtra-milebeverage.com>',reply_to:'hello@xtra-milebeverage.com',to:[email],subject,text})}).catch(()=>null)
  await receipts().update({state:sent?.ok?'accepted':'failed'}).eq('order_id',id)
  return sent?.ok?reply('accepted'):reply('failed',502)
 }catch{return reply('unavailable',503)}
})
