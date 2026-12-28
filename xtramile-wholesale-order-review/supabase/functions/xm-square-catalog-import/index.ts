import {classifyCatalog,pagedSquare,prepareImport} from './model.mjs'
const cors={
 'Access-Control-Allow-Origin':'https://xtra-mile-ordering.vercel.app',
 'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
 'Access-Control-Allow-Methods':'POST, OPTIONS'
}
const reply=(value:unknown,status=200)=>Response.json(value,{headers:cors,status})
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors})
 const authorization=req.headers.get('authorization')||''
 if(req.method!=='POST'||!authorization.startsWith('Bearer '))return reply({error:'Admin access required.'},403)
 try{
  const db=async(path:string,body?:unknown)=>{
   const response=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/'+path,{
    method:body===undefined?'GET':'POST',signal:AbortSignal.timeout(12000),
    headers:{authorization,apikey:Deno.env.get('SUPABASE_ANON_KEY')!,'Content-Type':'application/json',Prefer:'return=representation'},
    body:body===undefined?undefined:JSON.stringify(body)
   })
   if(!response.ok)throw Error('Portal request failed. Refresh and review before retrying.')
   return response.json()
  }
  if(await db('rpc/is_admin',{})!==true)return reply({error:'Admin access required.'},403)
  const body=await req.json()
  if(!['scan','import'].includes(body?.action))return reply({error:'Invalid catalog action.'},400)
  if(body.action==='import'&&(!Array.isArray(body.items)||!body.items.length||body.items.length>20||new Set(body.items.map((x:any)=>x?.id)).size!==body.items.length))
   return reply({error:'Select 1–20 distinct products.'},400)
  const token=Deno.env.get('SQUARE_PRODUCTION_ACCESS_TOKEN')
  if(!token)throw Error('Square catalog access unavailable.')
  const objects=await pagedSquare(async(cursor?:string)=>{
   const url=new URL('https://connect.squareup.com/v2/catalog/list')
   url.searchParams.set('types','ITEM,ITEM_VARIATION')
   if(cursor)url.searchParams.set('cursor',cursor)
   const r=await fetch(url,{headers:{Authorization:'Bearer '+token,'Square-Version':'2025-10-16'},signal:AbortSignal.timeout(12000)})
   if(!r.ok)throw Error('Square catalog access failed. Verify permissions and try again.')
   return r.json()
  })
  const products=[]
  for(let count=0;count<20;count++){
   const page=await db('products?select=id,sku,brand,units_per_case,square_product_id,square_variation_id&order=id.asc&limit=500&offset='+count*500)
   if(!Array.isArray(page))throw Error('Portal catalog scan failed.')
   products.push(...page)
   if(page.length<500)break
   if(count===19)throw Error('Portal catalog scan exceeded its safe page limit.')
  }
  const scan=classifyCatalog(objects,products)
  if(body.action==='scan')return reply(scan)
  const byId=new Map(scan.missing.map((x:any)=>[x.id,x]))
  // Validate the entire reviewed batch before inserting anything.
  const plans=body.items.map((input:any)=>prepareImport(byId.get(input?.id),input))
  const results=[]
  for(const plan of plans){
   let id:string|undefined
   try{
    const inserted=await db('products?select=id,sku,active,square_variation_id',{...plan.product,square_last_synced_at:new Date().toISOString()})
    const row=Array.isArray(inserted)&&inserted.length===1?inserted[0]:null
    if(!row||row.active!==false||row.sku!==plan.product.sku||row.square_variation_id!==plan.product.square_variation_id||!row.id)
     throw Error('Product creation unconfirmed.')
    id=row.id
    const tiers=await db('pricing_tiers?select=id,product_id,tier_number',plan.tiers.map((t:any)=>({...t,product_id:id})))
    if(!Array.isArray(tiers)||tiers.length!==plan.tiers.length||tiers.some(t=>t.product_id!==id))throw Error('Price creation unconfirmed.')
    results.push({sku:plan.product.sku,status:'imported',id,tier_count:tiers.length})
   }catch{
    // Do not delete/overwrite or retry an uncertain insert. It stays inactive.
    results.push({sku:plan.product.sku,status:id?'pricing_unconfirmed':'unconfirmed',id})
    break
   }
  }
  return reply({results,not_attempted:plans.length-results.length})
 }catch(e){
  return reply({error:e instanceof Error?e.message:'Catalog request failed.'})
 }
})
