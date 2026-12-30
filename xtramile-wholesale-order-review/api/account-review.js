import {googleToken} from './history.js'
import {reviewRanges,accountOrderReview} from '../src/accountReview.js'
export async function serve(req,res,env,request){
 res.setHeader('Cache-Control','private, no-store')
 const fail=status=>res.status(status).json({error:'Account history unavailable'})
 if(req.method!=='GET')return fail(405)
 const authorization=req.headers.authorization
 if(!/^Bearer [^\s]+$/.test(authorization||''))return fail(401)
 const raw=req.query?.ids??new URL(req.url||'/', 'https://xtra-mile-ordering.vercel.app').searchParams.get('ids')
 if(typeof raw!=='string'||!raw||raw.length>1500)return fail(400)
 const ids=[...new Set(raw.split(','))]
 if(ids.length>16||ids.some(id=>!/^[A-Za-z0-9_-]{1,80}$/.test(id)))return fail(400)
 try{
  const auth=await request(env.VITE_SUPABASE_URL+'/rest/v1/rpc/is_admin',{method:'POST',headers:{authorization,apikey:env.VITE_SUPABASE_PUBLISHABLE_KEY||env.VITE_SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:'{}'})
  if(!auth.ok||await auth.json()!==true)return fail(403)
  if(!env.BI_SERVICE_EMAIL||!env.BI_PRIVATE_KEY||!env.BI_SHEET_ID)return fail(503)
  const token=await googleToken(env,request),params=new URLSearchParams()
  for(const range of reviewRanges)params.append('ranges',range)
  const response=await request('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(env.BI_SHEET_ID)+'/values:batchGet?'+params,{headers:{Authorization:'Bearer '+token}})
  if(!response.ok)throw Error()
  const tables=(await response.json()).valueRanges
  if(!Array.isArray(tables)||tables.length!==reviewRanges.length)throw Error()
  return res.status(200).json(accountOrderReview(tables.map(x=>x.values),ids))
 }catch{return fail(502)}
}
export default function handler(req,res){return serve(req,res,process.env,(url,opts)=>fetch(url,{...opts,signal:AbortSignal.timeout(8000)}))}
