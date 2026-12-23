const cors = {
  'Access-Control-Allow-Origin':'https://xtra-mile-ordering.vercel.app',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST, OPTIONS'
}
const reply = (body:unknown,status=200)=>Response.json(body,{headers:cors,status})
const cents = (value:unknown)=>Math.round(Number(value)*100)
Deno.serve(async (req:Request)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:cors})
  const authorization=req.headers.get('authorization')||''
  if(req.method!=='POST'||!authorization.startsWith('Bearer ')) return reply({error:'Admin access required'},403)
  let issue='Could not verify administrator access.'
  try {
    const db=async(path:string,body?:unknown)=>{
      const res=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/'+path,{
        method:body?'POST':'GET',signal:AbortSignal.timeout(8000),
        headers:{authorization,apikey:Deno.env.get('SUPABASE_ANON_KEY')!,'Content-Type':'application/json'},
        body:body?JSON.stringify(body):undefined
      })
      if(!res.ok) throw Error()
      return res.json()
    }
    if(await db('rpc/is_admin',{})!==true) return reply({error:issue},403)
    const {id,amount,action,version}=await req.json()
    if(!/^[0-9a-f-]{36}$/i.test(id)||!['check','sync'].includes(action)||!Number.isSafeInteger(amount)||amount<=0)
      return reply({error:'Invalid price check.'},400)
    const product=async()=>{
      issue='Refresh the catalog and check the saved base price and Square links.'
      const rows=await db('products?id=eq.'+id+'&select=brand,units_per_case,sku,square_product_id,square_variation_id,pricing_tiers(tier_number,min_cases,max_cases,price_per_case)')
      const p=rows[0]
      const tiers=p.pricing_tiers.filter((t:any)=>t.tier_number===1)
      if(rows.length!==1||!p.sku||!p.square_product_id||!(/^[A-Za-z0-9_-]+$/).test(p.square_variation_id||'')||
        tiers.length!==1||tiers[0].min_cases!==1||tiers[0].max_cases!==(p.units_per_case===12?(['HY.Q','Lovely Bunch'].includes(p.brand)?8:10):5)||cents(tiers[0].price_per_case)!==amount) throw Error()
      return p
    }
    const p=await product()
    const vid=p.square_variation_id
    const square=async(object?:any)=>{
      issue='Square catalog access failed. Check the link and catalog permissions.'
      const token=Deno.env.get('SQUARE_PRODUCTION_ACCESS_TOKEN')
      if(!token) throw Error()
      const res=await fetch('https://connect.squareup.com/v2/catalog/object'+(object?'':'/'+vid),{
        method:object?'POST':'GET',signal:AbortSignal.timeout(10000),
        headers:{Authorization:'Bearer '+token,'Square-Version':'2025-10-16','Content-Type':'application/json'},
        body:object?JSON.stringify({idempotency_key:crypto.randomUUID(),object}):undefined
      })
      if(!res.ok) throw Error()
      const result=await res.json()
      const obj=object?result.catalog_object:result.object
      issue='Check the Square item, SKU, fixed USD price and location overrides.'
      const d=obj?.item_variation_data
      if(obj?.type!=='ITEM_VARIATION'||obj.id!==vid||obj.is_deleted||!Number.isSafeInteger(obj.version)||
         d?.item_id!==p.square_product_id||(d.sku&&d.sku!==p.sku)||d.pricing_type!=='FIXED_PRICING'||
         d.price_money?.currency!=='USD'||d.location_overrides?.some((x:any)=>x.price_money||x.pricing_type)) throw Error()
      return obj
    }
    const item=await square()
    if(action==='check') return reply({version:item.version,amount:item.item_variation_data.price_money.amount})
    if(item.item_variation_data.price_money.amount!==amount){
      if(item.version!==version) return reply({error:'Square changed during editing. Review before retrying.'})
      const current=await product()
      if(current.square_variation_id!==vid||current.square_product_id!==p.square_product_id||current.sku!==p.sku) throw Error()
      item.item_variation_data.price_money.amount=amount
      await square(item)
      const saved=await square()
      if(saved.item_variation_data.price_money.amount!==amount) throw Error()
    }
    const final=await product()
    if(final.square_variation_id!==vid||final.square_product_id!==p.square_product_id) throw Error()
    return reply({verified:true,amount})
  } catch {return reply({error:issue})}
})
