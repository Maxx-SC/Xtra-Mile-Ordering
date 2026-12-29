import {createClient} from 'npm:@supabase/supabase-js@2'
const env=(k:string)=>Deno.env.get(k)||''
const headers={'Access-Control-Allow-Origin':'https://xtra-mile-ordering.vercel.app','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(result:string,status=200)=>Response.json({result},{headers,status})
const norm=(v:any)=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ')
const businessKey=(v:any)=>norm(v).replace(/\s+[-–—]\s+[a-z]{1,3}$/i,'').replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim()
const addressKey=(line:any,unit:any='')=>{
 const expand:Record<string,string>={north:'n',south:'s',east:'e',west:'w',northeast:'ne',northwest:'nw',southeast:'se',southwest:'sw',street:'st',avenue:'ave',road:'rd',drive:'dr',boulevard:'blvd',lane:'ln',court:'ct',place:'pl',highway:'hwy',parkway:'pkwy',suite:'unit',ste:'unit',apt:'unit',apartment:'unit'}
 return norm([line,unit].filter(Boolean).join(' ')).replace(/#/g,' unit ').replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).map(t=>expand[t]||t).join(' ')
}
const zipKey=(v:any)=>norm(v).match(/^\d{5}/)?.[0]||''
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
 const {id,version,mode,selected,revision,inviteOnApproval,confirmSeparate}=await req.json()
 if(!['approve','check','invite','link','invoice-name','create-separate'].includes(mode)||typeof id!=='string'||!id.match(/^[0-9a-f-]{36}$/i))return reply('invalid',400)
 const backend=createClient(url,env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}})
 const {data:c,error}=await backend.from('customers').select('id,user_id,updated_at,is_test,approval_status,business_name,contact_name,email,contact_email,phone,delivery_address,city,state,zip_code,square_customer_id,square_customer_idempotency_key,square_sandbox_customer_id').eq('id',id).single()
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
 const loginEmail=norm(c.email),email=norm(c.contact_email||c.email),tel=phone(c.phone),company=norm(c.business_name)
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
 // A live mapping check is read-only and must work for unverified logins.
 // Check the saved identity as well as similarly named/street-matched profiles.
 if(mode==='check'&&c.square_customer_id){
  const current=(await square('customers/'+encodeURIComponent(c.square_customer_id))).customer
  const sameName=(r:any)=>[r.company_name,r.nickname,[r.given_name,r.family_name].join(' ')].some(n=>businessKey(n)===businessKey(company))
  const sameAddress=(r:any)=>addressKey(r.address?.address_line_1,r.address?.address_line_2)===addressKey(c.delivery_address)&&zipKey(r.address?.postal_code)===zipKey(c.zip_code)
  if(!current||current.id!==c.square_customer_id||!sameName(current)||!sameAddress(current))return reply('linked_conflict')
  let cursor='';const seen=new Set<string>()
  for(let i=0;i<30;i++){
   const page=await square('customers?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''))
   if((page.customers||[]).some((r:any)=>r.id!==current.id&&sameName(r)&&sameAddress(r)))return reply('linked_duplicate')
   cursor=page.cursor||'';if(!cursor)break;if(seen.has(cursor))return reply('too_many');seen.add(cursor)
  }
  return reply(cursor?'too_many':norm(current.email_address)!==email?'linked_contact_review':'verified')
 }
 const managed=c.user_id===null
 if(managed){
 const allowed=await backend.rpc('xm_admin_buyer_check',{buyer:id})
 if(allowed.error||allowed.data!==true)return reply('verify')
 }else{
 const {data:owner}=await backend.auth.admin.getUserById(c.user_id)
 if(!owner?.user?.email_confirmed_at||norm(owner.user.email)!==loginEmail)return reply('verify')
 }
 let match:any,created=false,separate=false
 if(c.square_customer_id){if(mode==='link'||mode==='create-separate')return reply('refresh');if(mode==='check')await square('customers/search',{query:{filter:{email_address:{exact:email}}},limit:2});match=(await square('customers/'+encodeURIComponent(c.square_customer_id))).customer;if(!match||match.id!==c.square_customer_id)return reply('review')}
 else{
 const filters:any[]=[{reference_id:{exact:c.id}},{email_address:{exact:email}}]
 if(tel)filters.push({phone_number:{exact:'+1'+tel}})
 const found=await Promise.all(filters.map(filter=>square('customers/search',{query:{filter},limit:100})))
 if(found.some(r=>r.cursor))return reply('too_many')
 const options=new Map<string,any>()
 for(const r of found.flatMap(r=>r.customers||[]))if(r.id)options.set(r.id,r)
 const same=(r:any)=>!!businessKey(company)&&[r.company_name,r.nickname,[r.given_name,r.family_name].join(' ')].some(n=>businessKey(n)===businessKey(company))
 const sameStreet=(r:any)=>!!addressKey(c.delivery_address)&&addressKey(r.address?.address_line_1,r.address?.address_line_2)===addressKey(c.delivery_address)&&zipKey(r.address?.postal_code)===zipKey(c.zip_code)
 {
  let cursor='';const seen=new Set<string>()
  for(let i=0;i<30;i++){
   const page=await square('customers?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''))
   for(const r of page.customers||[])if(r.id&&(same(r)||sameStreet(r)))options.set(r.id,r)
   cursor=page.cursor||'';if(!cursor)break;if(seen.has(cursor))return reply('too_many');seen.add(cursor)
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
 const archived=await backend.rpc('xm_archived_replacement_refs',{buyer_arg:id,actor_arg:actor.id,expected:version})
 const allowSeparate=managed&&!archived.error&&Array.isArray(archived.data)&&refs.every(ref=>archived.data.includes(ref))
 if(mode==='create-separate'){
 if(!allowSeparate||confirmSeparate!==true)return reply('blocked')
 separate=true
 }else if(mode!=='link')return Response.json({result:'review',candidates:Array.from(options.values()).map(view),allowSeparate},{headers})
 if(!separate){
 if(blocked(options.get(selected)))return reply('blocked')
 const path='customers/'+encodeURIComponent(selected)
 const current=(await square(path)).customer
 if(!current||current.id!==selected||current.version!==revision||blocked(current))return reply('refresh')
 const names=c.contact_name.trim().split(/\s+/)
 // Preserve equivalent structured addresses so a suite stored separately in
 // Square is not duplicated into both address lines. If a non-equivalent
 // address has a separate unit, require explicit directory review first.
 if(current.address?.address_line_2&&!sameStreet(current))return reply('review')
 const address=sameStreet(current)?{address_line_1:current.address.address_line_1,address_line_2:current.address.address_line_2,locality:c.city,administrative_district_level_1:c.state,postal_code:c.zip_code,country:'US'}:{address_line_1:c.delivery_address,locality:c.city,administrative_district_level_1:c.state,postal_code:c.zip_code,country:'US'}
 const patch={version:revision,company_name:c.business_name.trim(),given_name:managed?business:names.shift(),family_name:managed?null:names.join(' ')||undefined,email_address:email,phone_number:tel?'+1'+tel:undefined,address}
 const fresh=await backend.from('customers').select('updated_at,approval_status').eq('id',id).single()
 if(fresh.error||fresh.data?.updated_at!==version||fresh.data?.approval_status!=='pending')return reply('refresh')
 match=(await square(path,patch,'PUT')).customer
 if(match?.id!==selected||norm(match.email_address)!==email||norm(match.company_name)!==company||(tel&&phone(match.phone_number)!==tel)||!sameStreet(match)||norm(match.address?.locality)!==norm(c.city)||norm(match.address?.administrative_district_level_1)!==norm(c.state))return reply('reconcile')
 }}
 if(!options.size||separate){
 if(mode==='create-separate'&&!separate)return reply('refresh')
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
    if(fresh.approval_status==='approved'&&!fresh.user_id&&fresh.is_test===false&&!fresh.square_sandbox_customer_id&&fresh.square_customer_id===match.id&&norm(fresh.email)===loginEmail){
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
 const ready=queue.data?.find((x:any)=>x.customer===id&&x.claimed&&!x.sent&&norm(x.address)===loginEmail)
 const config=await user.rpc('xm_welcome_campaign',{})
 if(api&&ready&&config.data?.enabled&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(loginEmail)){
 const previousText='Welcome to Xtra-Mile Beverage Company! Your wholesale account is approved and ready to use. No activation or additional confirmation is needed.\n\nSign in with the email and password you used to apply at https://xtra-mile-ordering.vercel.app/\n\nOpen Shop Beverages to see your pricing and add cases by flavor. Review your cart, choose a delivery date and submit your order. For multiple stops, add addresses under Account Settings and split cases in your cart.\n\nFor Charleston deliveries, order by Tuesday at 6 PM ET to request Wednesday or Thursday delivery. Check My Orders for your confirmed date, invoices and order help.\n\nYou can also reorder from Overview, review Sales & Margins and request samples.\n\nQuestions? Reply to this email or call me at (703) 731-1334.\n\nMaxx Baldino\nXtra-Mile Beverage Company\nhello@xtra-milebeverage.com'
 const updatedText="Hi there,\n\nMaxx here from Xtra-Mile Beverage Company. Your Partner Ordering Account is approved and ready to use. There’s nothing else to activate.\n\nSign in with the email and password you used to apply: https://xtra-mile-ordering.vercel.app/\n\nOpen Shop Beverages to see your account pricing and add cases. Review your cart, choose a requested delivery date, and submit your order. If you order for more than one location, add addresses under Account Settings and split cases in your cart.\n\nFor Charleston deliveries, order by Tuesday at 6 PM ET to request Wednesday or Thursday delivery. Check My Orders for your confirmed delivery date and invoices. To request samples, open Support & Samples.\n\nQuestions? Reply to this email or call me at (703) 731-1334.\n\nThanks,\nMaxx Baldino\nXtra-Mile Beverage Company\nhello@xtra-milebeverage.com"
 const subject="Your Xtra-Mile wholesale account is approved"
 if(config.data.subject!==subject||![previousText,updatedText].includes(config.data.message))throw Error('Template changed')
 const text=config.data.message
 const sent=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+api,'Content-Type':'application/json','Idempotency-Key':'xm-approved-'+id},body:JSON.stringify({from:'Xtra-Mile Ordering <hello@xtra-milebeverage.com>',reply_to:'hello@xtra-milebeverage.com',to:[loginEmail],subject:'Your Xtra-Mile wholesale account is approved',text})})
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
