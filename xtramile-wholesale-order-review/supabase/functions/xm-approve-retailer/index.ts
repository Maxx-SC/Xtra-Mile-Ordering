import {createClient} from 'npm:@supabase/supabase-js@2'
const env=(k:string)=>Deno.env.get(k)||''
const headers={'Access-Control-Allow-Origin':'https://xtra-mile-ordering.vercel.app','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(result:string,status=200)=>Response.json({result},{headers,status})
const norm=(v:any)=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ')
const phone=(v:any)=>String(v||'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'')
const base='https://connect.squareup.com'
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply('method',405)
 try{
 const auth=req.headers.get('authorization')||''
 if(!auth.startsWith('Bearer '))return reply('login',401)
 const url=env('SUPABASE_URL'),user=createClient(url,env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:auth}},auth:{persistSession:false}})
 const {data:{user:actor}}=await user.auth.getUser(auth.slice(7))
 if(!actor||(await user.rpc('is_admin')).data!==true)return reply('forbidden',403)
 const {id,version,mode,selected,revision,inviteOnApproval}=await req.json()
 if(!['approve','check','invite','link','invoice-name'].includes(mode)||typeof id!=='string'||!id.match(/^[0-9a-f-]{36}$/i))return reply('invalid',400)
 const backend=createClient(url,env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}})
 const {data:c,error}=await backend.from('customers').select('id,user_id,updated_at,is_test,approval_status,business_name,contact_name,email,phone,delivery_address,city,state,zip_code,square_customer_id,square_customer_idempotency_key,square_sandbox_customer_id').eq('id',id).single()
 if(error||!c||c.updated_at!==version)return reply('refresh')
 if(c.is_test!==false||c.square_sandbox_customer_id)return reply('test')
 async function invite(expected:string){
  const prepared=await backend.rpc('xm_prepare_activation',{buyer_id_arg:id,actor_id:actor.id,expected})
  if(prepared.error)return 'unavailable'
  const ticket=prepared.data
  if(!ticket?.nonce||!ticket.email)return ticket?.result||'unavailable'
  if(norm(ticket.email)!==norm(c.email))return 'conflict'
  const sent=await backend.auth.admin.inviteUserByEmail(ticket.email,{data:{xm_activation_nonce:ticket.nonce,xm_setup_password:true},redirectTo:'https://xtra-mile-ordering.vercel.app/'})
  if(sent.error||!sent.data?.user?.id)return sent.error?.status===429?'limited':'unconfirmed'
  const linked=await backend.from('customers').select('user_id').eq('id',id).single()
  return linked.data?.user_id===sent.data.user.id?'invited':'unconfirmed'
 }
 if(mode==='invite'){
  if(c.user_id||c.approval_status!=='approved'||!c.square_customer_id)return reply('ineligible')
  return reply(await invite(c.updated_at))
 }
 if(c.approval_status==='rejected')return reply('rejected')
 if(c.approval_status==='approved'&&mode!=='check'&&mode!=='invoice-name')return reply('existing')
 const token=env('SQUARE_PRODUCTION_ACCESS_TOKEN')
 if(!token||token===env('SQUARE_ACCESS_TOKEN')||env('SQUARE_PRODUCTION_ENVIRONMENT')!=='production'||env('SQUARE_PRODUCTION_BASE_URL')!==base)return reply('config')
 const square=async(path:string,body?:any,method?:string)=>{
 const res=await fetch(base+'/v2/'+path,{method:method||(body?'POST':'GET'),headers:{Authorization:'Bearer '+token,'Square-Version':'2026-09-16','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(8500)})
 if(!res.ok)throw Error('square')
 const data=await res.json();if(data.errors?.length)throw Error('square');return data}
 const email=norm(c.email),tel=phone(c.phone),company=norm(c.business_name)
 if(!company||/^pending business info|^incomplete retailer profile/.test(company)||!norm(c.contact_name)||!email||![c.delivery_address,c.city,c.state,c.zip_code].every(norm))return reply('incomplete')
 if(c.phone&&!/^[2-9]\d{9}$/.test(tel))return reply('phone')
 const business=c.business_name.trim()
 if(mode==='invoice-name'){
  if(c.approval_status!=='approved'||!c.square_customer_id)return reply('ineligible')
  const access=await user.rpc('xm_manual_order_access')
  if(access.error||!access.data?.manual?.includes(id))return reply('ineligible')
  const path='customers/'+encodeURIComponent(c.square_customer_id)
  const current=(await square(path)).customer
  const matches=(r:any)=>r?.id===c.square_customer_id&&norm(r.company_name)===company&&norm(r.email_address)===email
  if(!matches(current))return reply('review')
  if(current.given_name===business&&!current.family_name)return reply('verified')
  if(!Number.isSafeInteger(current.version))return reply('review')
  const fresh=await backend.from('customers').select('updated_at,approval_status').eq('id',id).single()
  if(fresh.error||fresh.data?.updated_at!==version||fresh.data?.approval_status!=='approved')return reply('refresh')
  const updated=(await square(path,{version:current.version,given_name:business,family_name:null},'PUT')).customer
  return reply(matches(updated)&&updated.given_name===business&&!updated.family_name?'verified':'reconcile')
 }
 const managed=c.user_id===null
 if(managed){
 const allowed=await backend.rpc('xm_admin_buyer_check',{buyer:id})
 if(allowed.error||allowed.data!==true)return reply('verify')
 }else{
 const {data:owner}=await backend.auth.admin.getUserById(c.user_id)
 if(!owner?.user?.email_confirmed_at||norm(owner.user.email)!==email)return reply('verify')
 }
 let match:any,created=false
 if(c.square_customer_id){if(mode==='link')return reply('refresh');if(mode==='check')await square('customers/search',{query:{filter:{email_address:{exact:email}}},limit:2});match=(await square('customers/'+encodeURIComponent(c.square_customer_id))).customer;if(!match||match.id!==c.square_customer_id)return reply('review')}
 else{
 const filters:any[]=[{reference_id:{exact:c.id}},{email_address:{exact:email}}]
 if(tel)filters.push({phone_number:{exact:'+1'+tel}})
 const found=await Promise.all(filters.map(filter=>square('customers/search',{query:{filter},limit:100})))
 if(found.some(r=>r.cursor))return reply('too_many')
 const options=new Map<string,any>()
 for(const r of found.flatMap(r=>r.customers||[]))if(r.id)options.set(r.id,r)
 const simple=(s:any)=>norm(s).replace(/[^a-z0-9]/g,'')
 const same=(r:any)=>!!simple(company)&&[r.company_name,r.nickname,[r.given_name,r.family_name].join(' ')].some(n=>simple(n)===simple(company))
 const sameStreet=(r:any)=>!!simple(c.delivery_address)&&simple(r.address?.address_line_1)===simple(c.delivery_address)&&r.address?.postal_code===c.zip_code
 if(!options.size||mode==='link'&&!options.has(selected)){
  let cursor=''
  for(let i=0;i<30;i++){
   const page=await square('customers?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''))
   for(const r of page.customers||[])if(r.id&&(same(r)||sameStreet(r)))options.set(r.id,r)
   cursor=page.cursor||'';if(!cursor)break
  }
  if(cursor)return reply('too_many')
 }
 if(mode==='link'&&!options.has(selected))return reply('refresh')
 if(options.size){
 const refs=Array.from(options.keys())
 const taken=await backend.from('customers').select('square_customer_id').in('square_customer_id',refs).neq('id',id)
 if(taken.error)return reply('unavailable')
 const blocked=(r:any)=>taken.data.some(x=>x.square_customer_id===r.id)||!!(r.reference_id&&r.reference_id!==c.id&&/^[0-9a-f-]{36}$/i.test(r.reference_id))||!!(r.address?.country&&r.address.country!=='US')||!Number.isSafeInteger(r.version)
 const view=(r:any)=>({id:r.id,revision:r.version,blocked:blocked(r),company:r.company_name||r.nickname||'',contact:[r.given_name,r.family_name].filter(Boolean).join(' '),email:r.email_address||'',phone:r.phone_number||'',address:[r.address?.address_line_1,r.address?.address_line_2,r.address?.locality,r.address?.administrative_district_level_1,r.address?.postal_code].filter(Boolean).join(', ')})
 if(mode!=='link')return Response.json({result:'review',candidates:Array.from(options.values()).map(view)},{headers})
 if(blocked(options.get(selected)))return reply('blocked')
 const path='customers/'+encodeURIComponent(selected)
 const current=(await square(path)).customer
 if(!current||current.id!==selected||current.version!==revision||blocked(current))return reply('refresh')
 const names=c.contact_name.trim().split(/\s+/)
 const patch={version:revision,company_name:c.business_name.trim(),given_name:managed?business:names.shift(),family_name:managed?null:names.join(' ')||undefined,email_address:email,phone_number:tel?'+1'+tel:undefined,address:{address_line_1:c.delivery_address,address_line_2:current.address?.address_line_2&&sameStreet(current)?current.address.address_line_2:undefined,locality:c.city,administrative_district_level_1:c.state,postal_code:c.zip_code,country:'US'}}
 const fresh=await backend.from('customers').select('updated_at,approval_status').eq('id',id).single()
 if(fresh.error||fresh.data?.updated_at!==version||fresh.data?.approval_status!=='pending')return reply('refresh')
 match=(await square(path,patch,'PUT')).customer
 if(match?.id!==selected||norm(match.email_address)!==email||norm(match.company_name)!==company||(tel&&phone(match.phone_number)!==tel)||norm(match.address?.address_line_1)!==norm(c.delivery_address))return reply('reconcile')
 }else{
 if(mode==='check')return reply('new')
 if(!c.square_customer_idempotency_key)return reply('config')
 const names=c.contact_name.trim().split(/\s+/)
 const payload={idempotency_key:c.square_customer_idempotency_key,reference_id:c.id,company_name:c.business_name.trim(),given_name:managed?business:names.shift(),family_name:managed?undefined:names.join(' ')||undefined,email_address:email,phone_number:tel?'+1'+tel:undefined,address:{address_line_1:c.delivery_address,locality:c.city,administrative_district_level_1:c.state,postal_code:c.zip_code,country:'US'}}
 match=(await square('customers',payload)).customer
 if(!match?.id||match.reference_id!==c.id||norm(match.email_address)!==email||norm(match.company_name)!==company)return reply('review')
 created=true
 }}
 const duplicate=await backend.from('customers').select('id').eq('square_customer_id',match.id).neq('id',id).limit(1)
 if(duplicate.error||duplicate.data?.length)return reply('review')
 if(mode==='check')return reply(c.square_customer_id?'verified':'match')
 if(managed&&(match.given_name!==business||match.family_name))return reply('reconcile')
 const done=await backend.rpc(managed?'xm_admin_buyer_finish':'xm_finish_directory_approval',{buyer:id,actor:actor.id,version_at:c.updated_at,square_ref:match.id,created_new:created})
 if(done.error)return reply('reconcile')
 if(!['created','linked'].includes(done.data))return reply(done.data)
 if(managed){
  if(inviteOnApproval!==true)return reply(done.data)
  let activation='unconfirmed'
  try{
   const {data:fresh,error:readError}=await backend.from('customers').select('updated_at,email,user_id,approval_status,square_customer_id,is_test,square_sandbox_customer_id').eq('id',id).single()
   if(!readError&&fresh){
    activation='ineligible'
    if(fresh.approval_status==='approved'&&!fresh.user_id&&fresh.is_test===false&&!fresh.square_sandbox_customer_id&&fresh.square_customer_id===match.id&&norm(fresh.email)===email){
     activation=await invite(fresh.updated_at)
    }
   }
  }catch{activation='unconfirmed'}
  return Response.json({result:done.data,activation},{headers})
 }
 let welcome='held'
 try{
 const api=env('XM_WELCOME_RESEND_KEY')
 const reservation=await user.rpc('xm_welcome_queue',{operation:'claim',target:id})
 if(!reservation.error){
 welcome='reserved'
 const queue=await user.rpc('xm_welcome_queue',{operation:'read'})
 const ready=queue.data?.find((x:any)=>x.customer===id&&x.claimed&&!x.sent&&norm(x.address)===email)
 const config=await user.rpc('xm_welcome_campaign',{})
 if(api&&ready&&config.data?.enabled&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)){
 const text='Welcome to Xtra-Mile Beverage Company! Your wholesale account is approved and ready to use. No activation or additional confirmation is needed.\n\nSign in with the email and password you used to apply at https://xtra-mile-ordering.vercel.app/\n\nOpen Shop Beverages to see your pricing and add cases by flavor. Review your cart, choose a delivery date and submit your order. For multiple stops, add addresses under Account Settings and split cases in your cart.\n\nFor Charleston deliveries, order by Tuesday at 6 PM ET to request Wednesday or Thursday delivery. Check My Orders for your confirmed date, invoices and order help.\n\nYou can also reorder from Overview, review Sales & Margins and request samples.\n\nQuestions? Reply to this email or call me at (703) 731-1334.\n\nMaxx Baldino\nXtra-Mile Beverage Company\nhello@xtra-milebeverage.com'
 if(config.data.subject!=='Your Xtra-Mile wholesale account is approved'||config.data.message!==text)throw Error('Template changed')
 const sent=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+api,'Content-Type':'application/json','Idempotency-Key':'xm-approved-'+id},body:JSON.stringify({from:'Xtra-Mile Ordering <hello@xtra-milebeverage.com>',reply_to:'hello@xtra-milebeverage.com',to:[email],subject:'Your Xtra-Mile wholesale account is approved',text})})
 if(sent.ok&&(await sent.json()).id){
 welcome='accepted'
 const marked=await user.rpc('xm_welcome_queue',{operation:'sent',target:id})
 if(!marked.error)welcome='sent'
 }
 }
 }
 }catch{}
 return Response.json({result:done.data,welcome},{headers})
 }catch{return reply('unavailable')}
})
