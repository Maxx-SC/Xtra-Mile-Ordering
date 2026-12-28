import {reconcileCatalog,preparePlans,pagedSquare} from './model.mjs'
const cors={'Access-Control-Allow-Origin':'https://xtra-mile-ordering.vercel.app','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'}
const reply=(data:unknown,status=200)=>Response.json(data,{headers:cors,status})
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors})
 const authorization=req.headers.get('authorization')||''
 if(req.method!=='POST'||!authorization.startsWith('Bearer '))return reply({error:'Admin access required.'},403)
 let issue='Could not verify administrator access.'
 try{
  const db=async(path:string,method='GET',body?:unknown)=>{
   const r=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/'+path,{method,signal:AbortSignal.timeout(12000),headers:{authorization,apikey:Deno.env.get('SUPABASE_ANON_KEY')!,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body)})
   if(!r.ok)throw Error('Dashboard catalog request failed.')
   return r.json()
  }
  if(await db('rpc/is_admin','POST',{})!==true)return reply({error:'Admin access required.'},403)
  const body=await req.json()
  if(!['scan','apply'].includes(body?.action))return reply({error:'Invalid catalog action.'},400)
  if(body.action==='apply'&&(!Array.isArray(body.items)||!body.items.length||body.items.length>20||new Set(body.items.map((x:any)=>x?.id)).size!==body.items.length))return reply({error:'Choose 1–20 distinct products.'},400)
  issue='Square catalog access failed. Rescan before applying.'
  const token=Deno.env.get('SQUARE_PRODUCTION_ACCESS_TOKEN')
  if(!token)throw Error()
  const square=async(path:string,data?:unknown)=>{
   const r=await fetch('https://connect.squareup.com/v2/catalog/'+path,{method:data===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Square-Version':'2025-10-16','Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(20000)})
   if(!r.ok)throw Error('Square request not verified.')
   const value=await r.json()
   if(value.errors?.length)throw Error('Square rejected the catalog request.')
   return value
  }
  const read=async()=>{
   const objects=await pagedSquare((cursor?:string)=>square('list?types=ITEM,ITEM_VARIATION'+(cursor?'&cursor='+encodeURIComponent(cursor):'')))
   const products=[]
   for(let i=0;i<20;i++){
    const rows=await db('products?select=id,sku,brand,product_name,flavor,active,units_per_case,square_product_id,square_variation_id,updated_at,pricing_tiers(tier_number,min_cases,max_cases,price_per_case)&order=id.asc&limit=500&offset='+i*500)
    if(!Array.isArray(rows))throw Error()
    products.push(...rows)
    if(rows.length<500)return {objects,products}
   }
   throw Error('Dashboard catalog scan exceeded limit.')
  }
  const {objects,products}=await read(),scan=reconcileCatalog(objects,products)
  if(body.action==='scan')return reply(scan)
  issue='The catalog changed or the selection is incomplete. Rescan and review.'
  const plans=preparePlans(scan,body.items,objects,products)
  // Apply selected full, versioned variation objects as one atomic batch. No parent upsert or deletion.
  const updates=plans.flatMap((p:any)=>p.updates)
  issue='Square write unconfirmed. Rescan; do not blindly retry.'
  if(updates.length)await square('batch-upsert',{idempotency_key:crypto.randomUUID(),batches:[{objects:updates}]})
  const results=[]
  for(const job of plans){
   const p=job.plan
   try{
    for(const r of job.selected){
     const {object:v}=await square('object/'+r.id)
     const d=v?.item_variation_data
     if(v?.type!=='ITEM_VARIATION'||v.id!==r.id||v.is_deleted||d?.item_id!==p.parent_id||d.sku!==p.sku||d.name!==r.name||d.price_money?.amount!==r.cents||d.price_money?.currency!=='USD')throw Error()
    }
    if(p.link){
     // Link only an exact reviewed existing item and its base variation; never activate it.
     const product=job.product
     const path='products?id=eq.'+p.id+'&square_product_id=is.null&square_variation_id=is.null&active=eq.'+product.active+'&sku=eq.'+encodeURIComponent(p.sku)+'&updated_at='+(p.updated_at?'eq.'+encodeURIComponent(p.updated_at):'is.null')+'&select=id,square_product_id,square_variation_id,active'
     const rows=await db(path,'PATCH',{square_product_id:p.parent_id,square_variation_id:p.rows[0].id,square_product_sync_status:'linked',square_last_synced_at:new Date().toISOString()})
     if(rows.length!==1||rows[0].id!==p.id||rows[0].square_product_id!==p.parent_id||rows[0].square_variation_id!==p.rows[0].id||rows[0].active!==product.active)throw Error()
    }
    results.push({id:p.id,sku:p.sku,status:'verified',count:job.selected.length,linked:p.link})
   }catch{results.push({id:p.id,sku:p.sku,status:'unconfirmed',count:job.selected.length})}
  }
  return reply({results})
 }catch{return reply({error:issue})}
})
