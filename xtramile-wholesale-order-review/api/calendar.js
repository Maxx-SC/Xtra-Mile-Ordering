import {createSign} from 'node:crypto'
const encode=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
async function googleToken(env,request){
  const now=Math.floor(Date.now()/1000)
  const url='https://oauth2.googleapis.com/token'
  const payload={iss:env.BI_SERVICE_EMAIL,scope:'https://www.googleapis.com/auth/spreadsheets.readonly',aud:url,iat:now,exp:now+600}
  const input=encode({alg:'RS256',typ:'JWT'})+'.'+encode(payload)
  const sig=createSign('RSA-SHA256').update(input).sign(env.BI_PRIVATE_KEY.replace(/\\n/g,'\n'),'base64url')
  const response=await request(url,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:input+'.'+sig})})
  if(!response.ok)throw Error()
  const {access_token}=await response.json()
  if(!access_token)throw Error()
  return access_token
}
export async function serve(req,res,env,request){
  res.setHeader('Cache-Control','private, no-store')
  const fail=status=>res.status(status).json({error:'Calendar unavailable'})
  if(req.method!=='GET')return fail(405)
  const authorization=req.headers.authorization
  if(!/^Bearer [^\s]+$/.test(authorization||''))return fail(401)
  try{
    const apikey=env.VITE_SUPABASE_PUBLISHABLE_KEY||env.VITE_SUPABASE_ANON_KEY
    const auth=await request(env.VITE_SUPABASE_URL+'/rest/v1/rpc/is_admin',{method:'POST',headers:{authorization,apikey,'Content-Type':'application/json'},body:'{}'})
    if(!auth.ok||await auth.json()!==true)return fail(403)
    if(!env.BI_SERVICE_EMAIL||!env.BI_PRIVATE_KEY||!env.BI_SHEET_ID)return fail(503)
    const token=await googleToken(env,request)
    const inbox=req.query?.view==='email-orders'
    const sales=req.query?.view==='sales-followups'
    const range=encodeURIComponent(inbox?"'Pending Email Orders'!A1:I":sales?"'Sales Follow-Ups'!A1:F402":"'Calendar Events'!A1:H")
    const data=await request('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(env.BI_SHEET_ID)+'/values/'+range,{headers:{Authorization:'Bearer '+token}})
    if(!data.ok)return fail(502)
    const [headers,...rows]=(await data.json()).values
    if(inbox){
      if(headers.join('|')!=='Gmail Message ID|Thread ID|Received ET|Square Customer ID|Business|Items JSON|Requested Date|Status|Review Note')return fail(502)
      return res.status(200).json({orders:rows.filter(r=>r[0]).map(r=>r.slice(0,9))})
    }
    if(sales){
      if(headers.join('|')!=='Event ID|Date ET|Time ET|Follow-up|Calendar URL|Synced UTC'||rows[0]?.[0]!=='__sync'||!Number.isFinite(Date.parse(rows[0]?.[5])))return fail(502)
      const events=new Map()
      for(const row of rows.slice(1)){
        const [id,date,time,title,link]=row.map(x=>String(x).trim())
        if(!id||!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!Number.isFinite(Date.parse(date+'T12:00:00Z'))||!(time==='All day'||/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time||''))||!title)continue
        const url=/^https:\/\/(?:www\.)?google\.com\/calendar\/event\?eid=[A-Za-z0-9_-]+(?:&[A-Za-z0-9_=%+&.-]+)?$/.test(link||'')?link:''
        events.set(id,{id,date,time,title:title.slice(0,240),url})
      }
      return res.status(200).json({events:[...events.values()],syncedAt:rows[0][5]})
    }
    if(headers.join('|')!=='Event ID|Date ET|Time ET|Event / Venue|Street|City|State|ZIP')return fail(502)
    const events=new Map()
    for(const row of rows){
      const [id,date,time,name,...address]=row.map(x=>String(x).trim())
      if(!id||!/^\d{4}-\d{2}-\d{2}$/.test(date)||address.length!==4||!address.every(Boolean)||!/^\d{5}(-\d{4})?$/.test(address[3]))continue
      // Outbound route events already have a native stop and Zeo entry.
      if(/^XM Route\s*·/i.test(name))continue
      events.set(id,{id,date,time,name:name||'Calendar Event',address})
    }
    return res.status(200).json({events:[...events.values()]})
  }catch{return fail(502)}
}
export default function handler(req,res){return serve(req,res,process.env,(url,opts)=>fetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(8000)}))}
