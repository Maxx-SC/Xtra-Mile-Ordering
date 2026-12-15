import {createClient} from 'npm:@supabase/supabase-js@2.49.1'
import push from 'npm:web-push@3.6.7'
const url=Deno.env.get('SUPABASE_URL')!
const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}})
const headers={'Access-Control-Allow-Origin':'https://xtra-mile-ordering.vercel.app','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(status:number,data={})=>Response.json({ok:status===200,...data},{status,headers})
function valid(sub:any){
 try{
  const u=new URL(sub.endpoint)
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname.length>1&&
   ['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com'].includes(u.hostname)&&
   /^[A-Za-z0-9_-]{87}$/.test(sub.keys.p256dh)&&/^[A-Za-z0-9_-]{22}$/.test(sub.keys.auth)
 }catch{return false}
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply(405)
 try{
  const {action,nonce,subscription}=await req.json()
  if(action==='deliver'){
   if(!/^[a-f0-9-]{36}$/.test(nonce))return reply(403)
   const {data:job,error}=await admin.rpc('xm_alert_take',{ticket:nonce})
   if(error||!job||!valid(job.subscription))return reply(403)
   let code=503
   try{
    const result=await push.sendNotification(job.subscription,job.id,{
     TTL:900,timeout:10000,topic:job.id.replaceAll('-',''),
     vapidDetails:{subject:'mailto:hello@xtra-milebeverage.com',...job.keys}
    })
    code=result.statusCode
   }catch(e){code=Number((e as any).statusCode)||503}
   const result=await admin.rpc('xm_alert_result',{job_id:job.id,code})
   return reply(result.error||code>=300?502:200)
  }
  const auth=req.headers.get('Authorization')
  if(!auth?.startsWith('Bearer '))return reply(401)
  const client=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}},auth:{persistSession:false}})
  const {data:{user}}=await client.auth.getUser(auth.slice(7))
  if(user?.email?.toLowerCase()!=='maxx@xtra-milebeverage.com'||(await client.rpc('is_admin')).data!==true)return reply(403)
  if(!['key','save','status','remove'].includes(action)||(action!=='key'&&!valid(subscription)))return reply(400)
  const {data,error}=await admin.rpc('xm_alert_device',{op:action,actor:user.id,sub:subscription??null,pair:action==='key'?push.generateVAPIDKeys():null,worker_url:url+'/functions/v1/xm-approval-push'})
  return error?reply(503):reply(200,data)
 }catch{return reply(400)}
})
