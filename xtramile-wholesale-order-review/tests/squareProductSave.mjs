import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildProductPlan,mapIds,verifyProduct} from '../supabase/functions/xm-square-product-save/model.mjs'
const id='cbc33a76-d702-422d-97cd-e7db7acea959'
const peach={id,sku:'XM-SOLLO-002',brand:'Sollos',product_name:'Peach + Honey',flavor:'Yerba Mate',description:'',active:false,units_per_case:24,updated_at:'2026-12-28T04:22:32.94735+00:00',square_product_id:null,square_variation_id:null,pricing_tiers:[[1,1,5,68],[2,6,10,64],[3,11,15,54]].map(([tier_number,min_cases,max_cases,price_per_case])=>({tier_number,min_cases,max_cases,price_per_case}))}
const v=(id,name,sku='',cents=6800)=>({type:'ITEM_VARIATION',id,version:100,present_at_all_locations:false,present_at_location_ids:['location'],item_variation_data:{item_id:'peach',name,sku,pricing_type:'FIXED_PRICING',price_money:{currency:'USD',amount:cents},track_inventory:true,stockable:true}})
const item={type:'ITEM',id:'peach',version:100,present_at_all_locations:false,present_at_location_ids:['location'],item_data:{name:'Sollos- Peach + Honey',description:'POS-specific copy',variations:[v('base','Sollos - Yerba Mate'),v('t2','Sollos - Yerba Mate (Tier 2)','',6200),v('t3','Sollos - Yerba Mate (Tier 3)','',5400)],category_id:'existing-category'}}
test('Peach screenshot exact named match links original three IDs and writes shared SKU and saved prices',()=>{
 const a=buildProductPlan([item],[peach],id)
 assert.equal(a.plan.mode,'link');assert.equal(a.plan.parent_id,'peach')
 assert.deepEqual(a.plan.rows.map(r=>r.id),['base','t2','t3'])
 assert.deepEqual(a.item.item_data.variations.map(v=>v.item_variation_data.sku),Array(3).fill(peach.sku))
 assert.deepEqual(a.item.item_data.variations.map(v=>v.item_variation_data.price_money.amount),[6800,6400,5400])
 assert.equal(a.item.item_data.category_id,'existing-category');assert.equal(a.item.item_data.description,'POS-specific copy')
 assert(a.item.item_data.variations.every(v=>v.item_variation_data.track_inventory))
 assert(verifyProduct(a.plan,a.item,mapIds(a.plan,{})))
 assert.equal(item.item_data.variations[0].item_variation_data.sku,'')
})
test('new product creates one parent and three new tiers with stable temporary IDs',()=>{
 const a=buildProductPlan([],[peach],id)
 assert.equal(a.plan.mode,'create');assert.equal(a.item.id,'#product');assert.equal(a.item.item_data.variations.length,3)
 assert.deepEqual(a.item.item_data.variations.map(v=>v.id),['#tier1','#tier2','#tier3'])
 assert(a.item.item_data.variations.every(v=>v.item_variation_data.item_id==='#product'&&v.item_variation_data.sku===peach.sku&&!v.item_variation_data.track_inventory))
 assert.throws(()=>mapIds(a.plan,{}),/mapping/)
})
test('linked item with missing tiers keeps base ID/location settings and adds only missing tiers',()=>{
 const baseOnly={...item,item_data:{...item.item_data,variations:[item.item_data.variations[0]]}}
 const a=buildProductPlan([baseOnly],[{...peach,square_product_id:'peach',square_variation_id:'base'}],id)
 assert.equal(a.plan.mode,'update');assert.deepEqual(a.item.item_data.variations.map(v=>v.id),['base','#tier2','#tier3'])
 assert.deepEqual(a.item.item_data.variations[1].present_at_location_ids,['location'])
 assert(a.item.item_data.variations[0].item_variation_data.track_inventory)
})
test('multiple matches/archived products/foreign SKU and linked ownership never create duplicates',()=>{
 assert.throws(()=>buildProductPlan([item,{...item,id:'duplicate',item_data:{name:item.item_data.name,variations:[]}}],[peach],id),/multiple/)
 assert.throws(()=>buildProductPlan([{...item,item_data:{...item.item_data,is_archived:true}}],[peach],id),/archived/)
 assert.throws(()=>buildProductPlan([item],[peach,{...peach,id:'other',sku:'OTHER',square_product_id:'peach',square_variation_id:'base'}],id),/Another dashboard/)
 const conflict={...item,id:'other',item_data:{name:'other',variations:[{...v('otherbase','Other',peach.sku),item_variation_data:{...v('otherbase','Other',peach.sku).item_variation_data,item_id:'other'}}]}}
 assert.throws(()=>buildProductPlan([item,conflict],[peach],id),/multiple/)
})
test('admin-only preview, uncertain/conflicting state stops before writes; existing match is verified and linked inactive',async()=>{
 let handler,admin=false,writes=0,dbWrites=0,object=structuredClone(item),row=structuredClone(peach)
 const originalFetch=globalThis.fetch
 globalThis.Deno={env:{get:k=>({SUPABASE_URL:'https://test.supabase.co',SUPABASE_ANON_KEY:'test',SQUARE_PRODUCTION_ACCESS_TOKEN:'fake'}[k])},serve:fn=>handler=fn}
 globalThis.fetch=async(input,init={})=>{
  const u=new URL(input),method=init.method||'GET'
  if(u.pathname.endsWith('/rpc/is_admin'))return Response.json(admin)
  if(u.pathname.endsWith('/products')){
   if(method==='GET')return Response.json([row])
   dbWrites++;const patch=JSON.parse(init.body);assert(!('active' in patch));row={...row,...patch};return Response.json([row])
  }
  if(u.pathname.endsWith('/list'))return Response.json({objects:[object]})
  if(u.pathname.endsWith('/object/peach'))return Response.json({object})
  if(u.pathname.endsWith('/batch-upsert')){
   writes++;const o=JSON.parse(init.body).batches[0].objects[0]
   assert.equal(o.id,'peach');object={...o,version:101,item_data:{...o.item_data,variations:o.item_data.variations.map(v=>({...v,version:101}))}}
   return Response.json({objects:[object]})
  }
  throw Error('unexpected method')
 }
 try{
  await import('../supabase/functions/xm-square-product-save/index.ts')
  const call=async body=>{const r=await handler(new Request('https://test.example',{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,data:await r.json()}}
  assert.equal((await call({action:'preview',id})).status,403);assert.equal(writes,0)
  admin=true
  const plan=(await call({action:'preview',id})).data.plan;assert.equal(plan.mode,'link')
  assert.match((await call({action:'apply',id,preview:{...plan,sku:'bad'}})).data.error,/changed/)
  assert.equal(writes,0)
  const result=(await call({action:'apply',id,preview:plan})).data
  assert.equal(result.verified,true);assert.equal(writes,1);assert.equal(dbWrites,1);assert.equal(row.square_product_id,'peach');assert.equal(row.square_variation_id,'base');assert.equal(row.active,false)
  const next=(await call({action:'preview',id})).data.plan
  assert.equal(next.mode,'update')
  assert.equal((await call({action:'apply',id,preview:next})).data.verified,true)
  assert.equal(writes,1)
 }finally{globalThis.fetch=originalFetch;delete globalThis.Deno}
})
test('new product response maps all four IDs, verifies price tiers and links without activation',()=>{
 const a=buildProductPlan([],[peach],id)
 const result={id_mappings:['product','tier1','tier2','tier3'].map(x=>({client_object_id:'#'+x,object_id:'sq-'+x}))}
 const ids=mapIds(a.plan,result)
 const o=structuredClone(a.item);o.id=ids.parent
 o.item_data.variations.forEach((v,i)=>{v.id=ids.variations[i];v.item_variation_data.item_id=ids.parent})
 assert(verifyProduct(a.plan,o,ids))
 o.item_data.variations[2].item_variation_data.sku='WRONG'
 assert(!verifyProduct(a.plan,o,ids))
})
