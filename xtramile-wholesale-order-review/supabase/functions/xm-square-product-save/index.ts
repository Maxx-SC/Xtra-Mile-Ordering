import {buildProductPlan,verifyProduct,mapIds,pagedSquare} from './model.mjs'
const cors={'Access-Control-Allow-Origin':'https://xtra-mile-ordering.vercel.app','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'}
const reply=(body:unknown,status=200)=>Response.json(body,{headers:cors,status})
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors})
 const authorization=req.headers.get('authorization')||''
 if(req.method!=='POST'||!authorization.startsWith('Bearer '))return reply({error:'Admin access required.'},403)
 let issue='Could not verify administrator access.',squareProblem=''
 try{
  const db=async(path:string,method='GET',body?:unknown)=>{
   const r=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/'+path,{method,signal:AbortSignal.timeout(12000),headers:{authorization,apikey:Deno.env.get('SUPABASE_ANON_KEY')!,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body)})
   if(!r.ok)throw Error('Dashboard catalog request failed.')
   return r.json()
  }
  if(await db('rpc/is_admin','POST',{})!==true)return reply({error:'Admin access required.'},403)
  const body=await req.json()
  if(!['preview','apply'].includes(body?.action)||typeof body.id!=='string'||!/^[0-9a-f-]{36}$/i.test(body.id))return reply({error:'Invalid product sync action.'},400)
  issue='Square catalog access failed. Review permissions and retry from the saved product.'
  const token=Deno.env.get('SQUARE_PRODUCTION_ACCESS_TOKEN')
  if(!token)throw Error()
  const square=async(path:string,data?:unknown)=>{
   const r=await fetch('https://connect.squareup.com/v2/catalog/'+path,{method:data===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Square-Version':'2025-10-16','Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(20000)})
   const result=await r.json().catch(()=>null)
   if(!r.ok||!result||result.errors?.length){
    const error=result?.errors?.[0]
    const code=typeof error?.code==='string'?error.code.slice(0,80):'HTTP '+r.status
    const detail=typeof error?.detail==='string'?error.detail.slice(0,300):''
    squareProblem=' Square: '+code+(detail?' — '+detail:'')+'.'
    throw Error('Square request not verified.')
   }
   return result
  }
  const objects=await pagedSquare((cursor?:string)=>square('list?types=ITEM,ITEM_VARIATION'+(cursor?'&cursor='+encodeURIComponent(cursor):'')))
  const products=[]
  for(let i=0;i<20;i++){
   const rows=await db('products?select=id,sku,brand,product_name,flavor,description,active,units_per_case,square_product_id,square_variation_id,updated_at,pricing_tiers(tier_number,min_cases,max_cases,price_per_case)&order=id.asc&limit=500&offset='+i*500)
   if(!Array.isArray(rows))throw Error()
   products.push(...rows)
   if(rows.length<500)break
   if(i===19)throw Error('Dashboard scan exceeded limit.')
  }
  let built
  try{built=buildProductPlan(objects,products,body.id)}catch(e){return reply({error:e instanceof Error?e.message:'Product needs review.'})}
  const {plan,item,changed,product}=built
  let updates=built.updates
  if(body.action==='preview')return reply({plan})
  if(JSON.stringify(plan)!==JSON.stringify(body.preview))return reply({error:'Dashboard or Square changed. Preview the saved product again.'})
  // Re-read the full parent before any upsert and reject a changed version or incomplete response.
  if(plan.parent_id){
   issue='Square item changed. Preview again.'
   const {object:current}=await square('object/'+plan.parent_id)
   if(current?.type!=='ITEM'||String(current.version)!==plan.parent_version||current.is_deleted||current.item_data?.is_archived||
    current.item_data?.variations?.length!==plan.rows.filter((r:any)=>r.id).length||
    plan.rows.filter((r:any)=>r.id).some((r:any)=>!current.item_data.variations.some((v:any)=>v.id===r.id&&String(v.version)===r.version)))throw Error()
   // Use the retrieved object as the full parent, preserving all metadata not intentionally changed.
   const rebuilt=buildProductPlan([...objects.filter((o:any)=>o.id!==current.id&&!current.item_data.variations.some((v:any)=>v.id===o.id)),current],products,body.id)
   if(JSON.stringify(rebuilt.plan)!==JSON.stringify(plan))throw Error()
   Object.assign(item,rebuilt.item)
   updates=rebuilt.updates
  }
  issue='Square write not verified. Reopen the saved product and preview again; do not create a duplicate.'
  let result={}
  if(changed){
   // Stable key for creation; retrying an uncertain create cannot create a second product.
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(plan)))
   const key=plan.mode==='create'?body.id:Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,40)
   result=await square('batch-upsert',{idempotency_key:key,batches:[{objects:updates}]})
  }
  const ids=mapIds(plan,result)
  const {object}=await square('object/'+ids.parent)
  if(!verifyProduct(plan,object,ids))throw Error()
  issue='Square verified, but dashboard link was not confirmed. Reopen and sync the saved product again.'
  const fresh=await db('products?id=eq.'+body.id+'&select=id,sku,active,brand,product_name,flavor,description,units_per_case,updated_at,square_product_id,square_variation_id,pricing_tiers(tier_number,min_cases,max_cases,price_per_case)')
  const latest=fresh?.[0]
  if(fresh?.length!==1||!latest||latest.sku!==product.sku||latest.brand!==product.brand||latest.product_name!==product.product_name||latest.flavor!==product.flavor||latest.description!==product.description||latest.units_per_case!==product.units_per_case||latest.updated_at!==product.updated_at||latest.active!==product.active||latest.square_product_id!==product.square_product_id||latest.square_variation_id!==product.square_variation_id||latest.pricing_tiers?.length!==3||
   plan.rows.some((r:any)=>!latest.pricing_tiers.some((t:any)=>t.tier_number===r.tier&&t.min_cases===r.min&&t.max_cases===r.max&&Math.round(Number(t.price_per_case)*100)===r.cents)))throw Error()
  // No activation, stock count, economics, or historical identity change.
  const where='products?id=eq.'+body.id+'&sku=eq.'+encodeURIComponent(plan.sku)+'&active=eq.'+product.active+'&updated_at='+(plan.updated_at?'eq.'+encodeURIComponent(plan.updated_at):'is.null')+
   '&square_product_id='+(product.square_product_id?'eq.'+product.square_product_id:'is.null')+'&square_variation_id='+(product.square_variation_id?'eq.'+product.square_variation_id:'is.null')+'&select=id,sku,active,square_product_id,square_variation_id,updated_at'
  const saved=await db(where,'PATCH',{square_product_id:ids.parent,square_variation_id:ids.variations[0],square_product_sync_status:'linked',square_last_synced_at:new Date().toISOString()})
  if(saved.length!==1||saved[0].id!==body.id||saved[0].square_product_id!==ids.parent||saved[0].square_variation_id!==ids.variations[0]||saved[0].active!==product.active)throw Error()
  return reply({verified:true,sku:plan.sku,mode:plan.mode,id:body.id,active:saved[0].active,parent:ids.parent,base:ids.variations[0],updated_at:saved[0].updated_at})
 }catch{return reply({error:issue+squareProblem})}
})
