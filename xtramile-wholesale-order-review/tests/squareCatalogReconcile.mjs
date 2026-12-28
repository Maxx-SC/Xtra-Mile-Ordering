import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reconcileCatalog,preparePlans,tierForName} from '../supabase/functions/xm-square-catalog-reconcile/model.mjs'
const v=(id,name,sku='',amount=3000,extra={})=>({type:'ITEM_VARIATION',id,version:100,item_variation_data:{item_id:'parent',name,sku,pricing_type:'FIXED_PRICING',price_money:{currency:'USD',amount},track_inventory:true,stockable:true,...extra}})
const products=[{id:'product',sku:'XM-LOVEL-001',brand:'Lovely Bunch',product_name:'Still Apple Juice',flavor:'',active:true,units_per_case:12,square_product_id:'parent',square_variation_id:'base',updated_at:'2026-12-28T00:00:00Z',pricing_tiers:[[1,1,8,30],[2,9,16,26],[3,17,24,24]].map(([tier_number,min_cases,max_cases,price_per_case])=>({tier_number,min_cases,max_cases,price_per_case}))}]
const fixtures=[{type:'ITEM',id:'parent',version:100,item_data:{name:'Lovely Bunch- Still Apple Juice',variations:[v('base','Lovely Bunch- Still','XM-LOVEL-001'),v('volume1','Lovely Bunch- Still (Volume 1 · 11–20 cases)','',2700),v('volume2','Lovely Bunch- Still (Volume 2)','',2400)]}}]
const scan=(o=fixtures,p=products)=>reconcileCatalog(o,p)
const input=(preview,selected=preview.rows.filter(r=>r.changed).map(r=>r.id))=>({id:preview.id,preview,selected})
test('recognizes screenshot tiers, sets same SKU and dashboard prices, preserves IDs and inventory',()=>{
 const s=scan();assert.equal(s.plans.length,1)
 assert.equal(tierForName('Sollos (Tier 3)'),3)
 assert.equal(tierForName('HY.Q (Volume 1 · 11–20 cases)'),2)
 const p=s.plans[0];assert.deepEqual(p.rows.map(r=>r.cents),[3000,2600,2400]);assert.equal(p.rows[1].name,'Lovely Bunch- Still (Volume 1 · 9–16 cases)')
 const [job]=preparePlans(s,[input(p,['volume1'])],fixtures,products)
 assert.equal(job.updates.length,1);const o=job.updates[0]
 assert.equal(o.id,'volume1');assert.equal(o.version,100);assert.equal(o.item_variation_data.sku,products[0].sku);assert.equal(o.item_variation_data.price_money.amount,2600);assert.equal(o.item_variation_data.track_inventory,true)
 assert.equal(fixtures[0].item_data.variations[1].item_variation_data.sku,'')
})
test('linked inactive may be reviewed; exact unlinked match must select all three to link without activating',()=>{
 const unlinked=structuredClone(products);Object.assign(unlinked[0],{active:false,square_product_id:null,square_variation_id:null})
 const s=scan(fixtures,unlinked),p=s.plans[0]
 assert.equal(p.link,true);assert.equal(p.active,false)
 assert.throws(()=>preparePlans(s,[input(p,['volume1'])],fixtures,unlinked),/incomplete/)
 assert.equal(preparePlans(s,[input(p,p.rows.map(r=>r.id))],fixtures,unlinked)[0].selected.length,3)
})
test('stale selections, ambiguity, duplicate cross-parent SKU, variable price and shared links block writes',()=>{
 const s=scan(),p=s.plans[0]
 assert.throws(()=>preparePlans(s,[input({...p,parent_version:'stale'})],fixtures,products))
 assert.throws(()=>preparePlans(s,[input(p,['volume1','volume1'])],fixtures,products))
 const extra=structuredClone(fixtures);extra[0].item_data.variations.push(v('extra','Extra'))
 assert.equal(scan(extra).plans.length,0)
 const cross=structuredClone(fixtures);cross.push({type:'ITEM',id:'other',version:100,item_data:{name:'Other',variations:[v('cross','Other',products[0].sku,2000,{item_id:'other'})]}})
 assert.equal(scan(cross).plans.length,0)
 const override=structuredClone(fixtures);override[0].item_data.variations[1].item_variation_data.location_overrides=[{price_money:{amount:100}}]
 assert.equal(scan(override).plans.length,0)
 assert.equal(scan(fixtures,[...products,{...products[0],id:'other',sku:'OTHER'}]).plans.length,0)
})
test('authorized edge preview is read-only; apply writes only selected existing variations and verifies result',async()=>{
 let handler,admin=false,writes=0,items=structuredClone(fixtures),requestLog=[]
 globalThis.Deno={env:{get:k=>({SUPABASE_URL:'https://test.supabase.co',SUPABASE_ANON_KEY:'test',SQUARE_PRODUCTION_ACCESS_TOKEN:'fake'}[k])},serve:fn=>handler=fn}
 const original=globalThis.fetch
 globalThis.fetch=async(input,init={})=>{
  const u=new URL(input),method=init.method||'GET';requestLog.push([u.pathname,method])
  if(u.pathname.endsWith('/rpc/is_admin'))return Response.json(admin)
  if(u.pathname.endsWith('/products')){assert.equal(method,'GET');return Response.json(products)}
  if(u.pathname.endsWith('/list'))return Response.json({objects:items})
  if(u.pathname.endsWith('/batch-upsert')){
   writes++;const objects=JSON.parse(init.body).batches[0].objects
   assert.deepEqual(objects.map(o=>o.id),['volume1'])
   const vs=items[0].item_data.variations;vs[1]={...objects[0],version:101};items[0].version=101
   return Response.json({objects})
  }
  if(u.pathname.endsWith('/object/volume1'))return Response.json({object:items[0].item_data.variations[1]})
  throw Error('unexpected')
 }
 try{
  await import('../supabase/functions/xm-square-catalog-reconcile/index.ts')
  const call=async body=>{const r=await handler(new Request('https://test.example',{method:'POST',headers:{authorization:'Bearer test','content-type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,data:await r.json()}}
  assert.equal((await call({action:'scan'})).status,403);assert.equal(requestLog.length,1)
  admin=true;const preview=(await call({action:'scan'})).data.plans[0];assert.equal(writes,0)
  assert.match((await call({action:'apply',items:[input({...preview,sku:'fake'})]})).data.error,/changed/);assert.equal(writes,0)
  const result=await call({action:'apply',items:[input(preview,['volume1'])]})
  assert.equal(result.data.results[0].status,'verified');assert.equal(writes,1)
  assert.match((await call({action:'apply',items:[input(preview,['volume1'])]})).data.error,/changed/);assert.equal(writes,1)
 }finally{globalThis.fetch=original;delete globalThis.Deno}
})
test('options-backed Square tiers reconcile SKU and price without changing generated names',()=>{
 const food=structuredClone(fixtures);food[0].item_data.product_type='FOOD_AND_BEV';food[0].item_data.item_options=[{item_option_id:'pack'}]
 food[0].item_data.variations.forEach((v,i)=>v.item_variation_data.item_option_values=[{item_option_id:'pack',item_option_value_id:'v'+i}])
 const s=scan(food),p=s.plans[0]
 assert.equal(p.option_backed,true);assert.equal(p.rows[1].old_name,p.rows[1].name)
 const [job]=preparePlans(s,[input(p,['volume1'])],food,products)
 assert.equal(job.updates[0].item_variation_data.sku,products[0].sku)
 assert(!('name' in job.updates[0].item_variation_data))
 assert.deepEqual(job.updates[0].item_variation_data.item_option_values,[{item_option_id:'pack',item_option_value_id:'v1'}])
})
