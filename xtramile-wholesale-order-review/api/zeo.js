import {createSign} from 'node:crypto'
const encode=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
async function googleToken(env,request){
  const now=Math.floor(Date.now()/1000)
  const url='https://oauth2.googleapis.com/token'
  const payload={iss:env.BI_SERVICE_EMAIL,scope:'https://www.googleapis.com/auth/spreadsheets',aud:url,iat:now,exp:now+600}
  const input=encode({alg:'RS256',typ:'JWT'})+'.'+encode(payload)
  const sig=createSign('RSA-SHA256').update(input).sign(env.BI_PRIVATE_KEY.replace(/\\n/g,'\n'),'base64url')
  const response=await request(url,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:input+'.'+sig})})
  if(!response.ok)throw Error()
  const {access_token}=await response.json()
  if(!access_token)throw Error()
  return access_token
}
const columns=['Customer Name','Address','City','State','ZIP Code','Country','Order Number','Notes']
const clean=x=>String(x??'').trim().replace(/[\r\n]+/g,' ')
export function routeRows(stops){
 return stops.map((o,i)=>{
  const address=[o.name,o.address,o.city,o.state,o.zip].map(clean)
  if(address.some(x=>!x)||!/^\d{5}(-\d{4})?$/.test(address[4])||!/^inv:[A-Za-z0-9_-]+$/.test(o.invoice)||o.status!=='DRAFT')throw Error('incomplete')
  const url='https://app.squareup.com/dashboard/invoices/'+o.invoice
  const note=[o.day,'Order #'+o.id.slice(0,8),o.cases+' cases','Square draft #'+o.number].join(' · ')+' '
  const values=[...address,'USA',String(i+1),note+url].map(stringValue=>({userEnteredValue:{stringValue}}))
  values[7].textFormatRuns=[{startIndex:note.length,format:{link:{uri:url}}}]
  return {values}
 })
}
export async function serve(req,res,env,request){
 res.setHeader('Cache-Control','private, no-store')
 const fail=(code,error)=>res.status(code).json({error})
 if(req.method!=='POST')return fail(405,'POST required')
 const authorization=req.headers.authorization
 if(!/^Bearer \S+$/.test(authorization||''))return fail(401,'Sign in required')
 const {mode,day,ids,version}=req.body||{}
 if(!['check','export'].includes(mode))return fail(400,'Choose a route')
 try{
  const response=await request(env.VITE_SUPABASE_URL+'/rest/v1/rpc/xm_route_manifest',{method:'POST',headers:{authorization,apikey:env.VITE_SUPABASE_PUBLISHABLE_KEY||env.VITE_SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:'{}'})
  if(!response.ok)return fail(403,'Admin access required')
  const {sheet,orders}=await response.json()
  if(!/^[\w-]{25,}$/.test(sheet)||sheet===env.BI_SHEET_ID||!Array.isArray(orders))throw Error()
  let rows
  if(mode==='export'){
   if(!Array.isArray(ids)||!ids.length||ids.length>999||new Set(ids).size!==ids.length||!/^\d{4}-\d{2}-\d{2}$/.test(day))return fail(400,'Select confirmed stops for one day')
   const stops=ids.map(id=>orders.find(o=>o.id===id&&o.day===day))
   if(stops.some((o,i)=>!o||!o.number||o.cases<1||Object.keys(o).some(k=>o[k]!==version?.[i]?.[k])))return fail(409,'Deliveries changed. Refresh the route before exporting.')
   try{rows=routeRows(stops)}catch{return fail(409,'Check the delivery address and Square draft for each stop.')}
  }
  const token=await googleToken(env,request)
  const base='https://sheets.googleapis.com/v4/spreadsheets/'+sheet
  const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'}
  const check=await request(base+'/values/Zeo%20Stops!A1:H1',{headers})
  if(!check.ok||JSON.stringify((await check.json()).values?.[0])!==JSON.stringify(columns))return fail(409,'Check Zeo sheet permissions and column headers.')
  if(rows){
   const result=await request(base+':batchUpdate',{method:'POST',headers,body:JSON.stringify({requests:[{updateCells:{range:{sheetId:0,startRowIndex:1,endRowIndex:1000,startColumnIndex:0,endColumnIndex:8},rows,fields:'userEnteredValue,textFormatRuns'}}]})})
   if(!result.ok)throw Error()
   const readback=await request(base+'/values/Zeo%20Stops!A2:H1000',{headers})
   if(!readback.ok||JSON.stringify((await readback.json()).values)!==JSON.stringify(rows.map(r=>r.values.map(v=>v.userEnteredValue.stringValue))))throw Error()
  }
  return res.status(200).json({count:rows?.length||0})
 }catch{return fail(502,'Could not verify the sheet. Open it and check the contents before retrying.')}
}
export default function handler(req,res){return serve(req,res,process.env,(url,opts)=>fetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(8500)}))}
