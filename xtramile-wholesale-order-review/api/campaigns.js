// Audience preview only. No email delivery or address export.
export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store')
  const fail=(status,error)=>res.status(status).json({error})
  if(req.method!=='POST')return fail(405,'POST required')
  const authorization=req.headers.authorization
  if(!/^Bearer \S+$/.test(authorization||''))return fail(401,'Sign in required')
  const {topic,approval}=req.body||{}
  if(approval||!['New releases','Specials','Discounts'].includes(topic))return fail(400,'Audience preview only')
  const {VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:apikey}=process.env
  try{
    const rpc=(name,body)=>fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{authorization,apikey,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(5000)})
    const admin=await rpc('is_admin',{})
    if(!admin.ok||await admin.json()!==true)return fail(403,'Admin access required')
    const list=await rpc('xm_marketing_list',{category:topic})
    if(!list.ok)throw Error()
    const count=new Set((await list.json()).map(x=>x.trim().toLowerCase()).filter(Boolean)).size
    return res.status(200).json({count,enabled:false,address:'Email delivery off'})
  }catch{return fail(503,'Audience unavailable')}
}
