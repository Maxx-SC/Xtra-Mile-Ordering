import {createClient} from 'npm:@supabase/supabase-js@2.49.1'
import {receiptMessage} from './window.js'
const env=(k:string)=>Deno.env.get(k)||''
const headers={'Access-Control-Allow-Origin':'https://xtra-mile-ordering.vercel.app','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(result:string,status=200)=>Response.json({result},{headers,status})
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply('method',405)
 try{
  const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if(!token)return reply('login',401)
  const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}})
  const {data:{user}}=await db.auth.getUser(token)
  if(!user?.email_confirmed_at||!user.email)return reply('login',401)
  const {id}=await req.json()
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id))return reply('invalid',400)
  const {data:account}=await db.from('customers').select('id,email').eq('user_id',user.id).eq('approval_status','approved').eq('is_test',false).single()
  if(!account||account.email?.trim().toLowerCase()!==user.email.toLowerCase())return reply('held',403)
  const {data:checkout}=await db.from('checkout_requests').select('order_id').eq('customer_id',account.id).eq('order_id',id).single()
  if(!checkout)return reply('held',403)
  const {data:order}=await db.from('orders').select('id,created_at,requires_quote').eq('id',id).eq('customer_id',account.id).eq('is_test',false).or('square_environment.is.null,square_environment.eq.production').eq('order_status','new').is('confirmed_delivery_date',null).gte('created_at',new Date(Date.now()-3600000).toISOString()).single()
  if(!order)return reply('held',409)
  const api=env('XM_WELCOME_RESEND_KEY')
  if(!api)return reply('unavailable',503)
  const receipts=()=>db.from('xm_order_receipts')
  const {error}=await receipts().insert({order_id:id})
  if(error){
   if(error.code!=='23505')return reply('unavailable',503)
   const {data}=await receipts().select('state').eq('order_id',id).single()
   return data?.state==='accepted'?reply('accepted'):reply('reserved',409)
  }
  const text=receiptMessage(order)+'\n\nCheck My Orders for updates at https://xtra-mile-ordering.vercel.app/\n\nQuestions or changes? Reply to this email with your order number.\n\nXtra-Mile Beverage Company'
  const sent=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),headers:{Authorization:'Bearer '+api,'Content-Type':'application/json','Idempotency-Key':'xm-order-'+id},body:JSON.stringify({from:'Xtra-Mile Ordering <hello@xtra-milebeverage.com>',reply_to:'hello@xtra-milebeverage.com',to:[user.email],subject:'Xtra-Mile Ordering · Order #'+id.slice(0,8)+' received — awaiting confirmation',text})}).catch(()=>null)
  await receipts().update({state:sent?.ok?'accepted':'failed'}).eq('order_id',id)
  return sent?.ok?reply('accepted'):reply('failed',502)
 }catch{return reply('unavailable',503)}
})
