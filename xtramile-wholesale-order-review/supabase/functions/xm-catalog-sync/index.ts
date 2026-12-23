const cors = {
  'Access-Control-Allow-Origin':'https://xtra-mile-ordering.vercel.app',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST, OPTIONS'
}
const reply=(body:unknown,status=200)=>Response.json(body,{headers:cors,status})
Deno.serve(async (req:Request)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:cors})
  const authorization=req.headers.get('authorization')||''
  if(req.method!=='POST'||!authorization.startsWith('Bearer '))return reply({error:'Admin access required'},403)
  let issue='Could not verify administrator access.'
  try{
    const db=async(path:string,method='GET',data?:unknown)=>{
      const res=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/'+path,{
        method,signal:AbortSignal.timeout(8000),headers:{authorization,apikey:Deno.env.get('SUPABASE_ANON_KEY')!,'Content-Type':'application/json',Prefer:'return=representation'},
        body:JSON.stringify(data)})
      if(!res.ok)throw Error()
      return res.json()
    }
    if(await db('rpc/is_admin','POST',{})!==true)return reply({error:issue},403)
    const {id,sku,amount,parent,variation,action,expected}=await req.json()
    if(!['check','apply'].includes(action)||!Number.isSafeInteger(amount)||amount<=0||
       typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)||
       typeof sku!=='string'||!sku.trim()||sku!==sku.trim()||/[\x00-\x1f\x7f]/.test(sku)||
       ![variation,parent].every(v=>typeof v==='string'&&/^[A-Za-z0-9_-]+$/.test(v)))return reply({error:'Invalid SKU or product link.'},400)
    const path='products?id=eq.'+id+'&square_variation_id=eq.'+variation+'&square_product_id=eq.'+parent+'&select=brand,units_per_case,id,sku,active,pricing_tiers(tier_number,min_cases,max_cases,price_per_case)'
    const read=async()=>{
      const rows=await db(path)
      const p=rows[0]
      const tiers=p?.pricing_tiers?.filter((t:any)=>t.tier_number===1)
      if(rows.length!==1||p.sku!==sku||!p.active||tiers?.length!==1||
         tiers[0].min_cases!==1||tiers[0].max_cases!==(p.units_per_case===12?(['HY.Q','Lovely Bunch'].includes(p.brand)?8:10):5)||Math.round(Number(tiers[0].price_per_case)*100)!==amount)throw Error()
    }
    issue='Refresh the catalog. Check active status, price and Square links.'
    await read()
    issue='Unable to read the linked Square variation.'
    const token=Deno.env.get('SQUARE_PRODUCTION_ACCESS_TOKEN')
    if(!token)throw Error()
    const square=async(endpoint:string,data?:unknown)=>{
      const r=await fetch('https://connect.squareup.com/v2/catalog/'+endpoint,{
        method:data?'POST':'GET',signal:AbortSignal.timeout(10000),
        headers:{Authorization:'Bearer '+token,'Square-Version':'2025-10-16','Content-Type':'application/json'},
        body:JSON.stringify(data)})
      if(!r.ok)throw Error()
      const result=await r.json()
      if(result.errors?.length)throw Error()
      return result
    }
    const get=async()=>{
      const {object:o}=await square('object/'+variation)
      if(o?.type!=='ITEM_VARIATION'||o.id!==variation||o.is_deleted||o.item_variation_data?.item_id!==parent||!Number.isSafeInteger(o.version))throw Error()
      return o
    }
    const inspect=(o:any)=>{
      const d=o.item_variation_data
      if(d.pricing_type!=='FIXED_PRICING'||d.price_money?.currency!=='USD'||
         !Number.isSafeInteger(d.price_money.amount)||d.location_overrides?.some((v:any)=>v.price_money||v.pricing_type))
        throw Error()
      return {sku:d.sku??'',amount:d.price_money.amount,version:o.version}
    }
    const item=await get()
    issue='Review fixed USD pricing and location overrides in Square.'
    const current=inspect(item)
    const same=current.amount===amount&&current.sku===sku
    if(action==='check'||same)return reply({...current,verified:same})
    if(!expected||expected.version!==current.version||expected.sku!==current.sku||expected.amount!==current.amount)
      return reply({error:'Square changed. Check POS again.'})
    issue='Could not check duplicate SKUs. No changes made.'
    const quoted=(v:string)=>encodeURIComponent('"'+v.replace(/["\\]/g,'\\$&')+'"')
    const matches=await db('products?select=id&or=(sku.eq.'+quoted(sku)+',square_variation_id.eq.'+variation+')')
    if(matches.some((row:any)=>row.id!==id))return reply({error:'Duplicate portal SKU or Square link.'})
    if(current.sku!==sku){
      let cursor
      do{
        const page=await square('search',{object_types:['ITEM_VARIATION'],query:{exact_query:{attribute_name:'sku',attribute_value:sku}},cursor})
        if(page.objects?.some((o:any)=>o.id!==variation))return reply({error:'Another Square variation already uses this SKU.'})
        cursor=page.cursor
      }while(cursor)
    }
    issue='Portal changed. Refresh and review.'
    await read()
    issue='Square write unconfirmed. Check POS before retrying.'
    item.item_variation_data.sku=sku
    item.item_variation_data.price_money.amount=amount
    await square('object',{idempotency_key:crypto.randomUUID(),object:item})
    const saved=inspect(await get())
    await read()
    if(saved.amount!==amount||saved.sku!==sku)throw Error()
    return reply({...saved,verified:true})
  }catch{return reply({error:issue})}
})
