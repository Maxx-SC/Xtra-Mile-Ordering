import {createClient} from 'npm:@supabase/supabase-js@2'
const env=(k:string)=>Deno.env.get(k)||''
const origin='https://xtra-mile-ordering.vercel.app'
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(result:string,status=200)=>Response.json({result},{headers,status})
const uuid=(s:unknown)=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply('method',405)
 try{
 const auth=req.headers.get('authorization')||''
 if(!auth.startsWith('Bearer '))return reply('login',401)
 const url=env('SUPABASE_URL'),user=createClient(url,env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:auth}},auth:{persistSession:false}})
 const {data:{user:actor},error}=await user.auth.getUser(auth.slice(7))
 if(error||!actor||(await user.rpc('is_admin')).data!==true)return reply('forbidden',403)
 const {id,version,mode,email,request,identityConfirmed}=await req.json()
 if(!uuid(id)||typeof version!=='string'||!Number.isFinite(Date.parse(version))||identityConfirmed!==true||!['invite','complete','cancel'].includes(mode))return reply('invalid',400)
 const backend=createClient(url,env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false}})
 if(mode==='complete'||mode==='cancel'){
  if(!uuid(request))return reply('invalid',400)
  const result=await backend.rpc(mode==='cancel'?'xm_cancel_login_recovery':'xm_complete_login_recovery',{buyer_arg:id,actor_arg:actor.id,expected:version,request_arg:request})
  return reply(result.error?'unconfirmed':result.data?.result||'unconfirmed')
 }
 if(typeof email!=='string'||email.length>254)return reply('invalid',400)
 const prepared=await backend.rpc('xm_prepare_login_recovery',{buyer_arg:id,actor_arg:actor.id,expected:version,next_email:email})
 if(prepared.error)return reply('unconfirmed')
 const ticket=prepared.data
 if(ticket?.result!=='prepared')return reply(ticket?.result||'unconfirmed')
 if(!ticket.nonce||ticket.email!==email.trim().toLowerCase())return reply('unconfirmed')
 // Nonce remains server-only. The auth INSERT trigger binds the new UID
 // privately and deliberately creates no retailer profile for this invite.
 const sent=await backend.auth.admin.inviteUserByEmail(ticket.email,{data:{xm_login_recovery_nonce:ticket.nonce,xm_setup_password:true},redirectTo:origin+'/'})
 if(sent.error||!sent.data?.user?.id)return reply('unconfirmed')
 return reply('invited')
 }catch{return reply('unconfirmed')}
})
