import {mapQuery,photonPlaces} from '../src/mapPlaces.js'
// Admin-only, same-origin lookup. No account lists, route notes, or auth tokens are sent to the map provider.
export async function serve(req,res,env,request,allowLookup=()=>true){
 res.setHeader('Cache-Control','private, no-store')
 const fail=(status,error)=>res.status(status).json({error})
 if(req.method!=='POST')return fail(405,'Use POST')
 const authorization=req.headers.authorization
 if(!/^Bearer [^\s]+$/.test(authorization||''))return fail(401,'Sign in to search maps')
 const query=mapQuery(req.body?.query)
 if(!query)return fail(400,'Enter a business or address (3–160 characters).')
 try{
  const apiKey=env.VITE_SUPABASE_PUBLISHABLE_KEY||env.VITE_SUPABASE_ANON_KEY
  if(!env.VITE_SUPABASE_URL||!apiKey)return fail(503,'Map search unavailable')
  const auth=await request(env.VITE_SUPABASE_URL+'/rest/v1/rpc/is_admin',{method:'POST',headers:{authorization,apikey:apiKey,'Content-Type':'application/json'},body:'{}'})
  if(!auth.ok||await auth.json()!==true)return fail(403,'Admin access required')
  if(!allowLookup())return fail(429,'Map search is busy. Try again in a moment.')
  // US-wide (Zeo routes use USA), Charleston is a ranking bias, not a geographic restriction.
  const url=new URL('https://photon.komoot.io/api')
  for(const [key,value] of Object.entries({q:query,limit:'8',countrycode:'US',lat:'32.78',lon:'-79.93',zoom:'10'}))url.searchParams.set(key,value)
  const reply=await request(url.toString(),{headers:{Accept:'application/json','User-Agent':'Xtra-Mile-Ordering (admin route address search)'}})
  if(reply.status===429)return fail(429,'Map search is busy. Try again in a moment.')
  if(!reply.ok)return fail(502,'Map search unavailable. Enter the address manually.')
  return res.status(200).json({places:photonPlaces(await reply.json())})
 }catch{return fail(502,'Map search unavailable. Enter the address manually.')}
}
// Only occasional interactive queries; no bulk geocoding or background requests.
let lastLookup=0
function allowLookup(){const now=Date.now();if(now-lastLookup<850)return false;lastLookup=now;return true}
export default function handler(req,res){return serve(req,res,process.env,(url,options)=>fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(7000)}),allowLookup)}
