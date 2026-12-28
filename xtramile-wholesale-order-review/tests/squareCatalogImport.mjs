import {test} from 'node:test'
import assert from 'node:assert/strict'
import {classifyCatalog,pagedSquare,prepareImport} from '../supabase/functions/xm-square-catalog-import/model.mjs'
import {tiersFor} from '../src/catalog.js'
const variation=(id,sku,extra={})=>({type:'ITEM_VARIATION',id,version:123,item_variation_data:{item_id:'parent',sku,name:'Citrus',pricing_type:'FIXED_PRICING',price_money:{currency:'USD',amount:2800},...extra}})
const item=(variations)=>({type:'ITEM',id:'parent',version:124,item_data:{name:'Hydration',description:'Beverage',variations}})
const fixtures=[item([variation('new','NEW'),variation('existing','OLD'),variation('conflict','CLASH'),variation('no-sku',''),variation('dupe1','DUP'),variation('dupe2','dup'),variation('variable','VARIABLE',{pricing_type:'VARIABLE_PRICING'}),variation('not-sellable','SKIP',{sellable:false}),variation('override','OVERRIDE',{location_overrides:[{price_money:{amount:10}}]})]),variation('new','NEW')]
const products=[{id:'old',sku:'OLD',brand:'HY.Q',units_per_case:12,square_product_id:'parent',square_variation_id:'existing'},{id:'other',sku:' clash ',brand:'Other',units_per_case:24}]
const scan=()=>classifyCatalog(fixtures,products)
const selection=c=>({id:c.id,version:c.version,parent_version:c.parent_version,cents:c.cents,brand:'HY.Q',units:12,confirm_case_price:true,tier2:'26',tier3:'24'})
test('one missing variation, exact existing links, case-insensitive conflicts, ambiguous prices safely skipped',()=>{
 const s=scan()
 assert.deepEqual(s.missing.map(x=>x.sku),['NEW'])
 assert.equal(s.existing,1);assert.equal(s.ignored,1);assert.equal(s.review.length,6)
 assert.equal(s.missing[0].brand,'HY.Q');assert.equal(s.missing[0].units,12)
 const c=s.missing[0];const p=prepareImport(c,selection(c))
 assert.equal(p.product.active,false);assert.equal(p.product.square_variation_id,'new');assert.equal(p.product.square_product_id,'parent');assert.equal(p.product.square_product_sync_status,'linked')
 assert.deepEqual(p.tiers.map(t=>[t.min_cases,t.max_cases]),tiersFor(p.product))
 assert.deepEqual(p.tiers.map(t=>t.price_per_case),[28,26,24])
})
test('unknown tiers are omitted, never inferred; review brand, pack and case price',()=>{
 const c=scan().missing[0],input=selection(c)
 assert.equal(prepareImport(c,{...input,tier2:'',tier3:''}).tiers.length,1)
 for(const patch of [{brand:''},{units:0},{confirm_case_price:false},{cents:2900},{version:'changed'},{parent_version:'changed'},{tier2:'-2'}])assert.throws(()=>prepareImport(c,{...input,...patch}))
 assert.throws(()=>prepareImport(undefined,input))
})
test('complete pagination required, repeated cursor and partial failures reject',async()=>{
 const pages=[{objects:[{id:1}],cursor:'c'},{objects:[{id:2}]}]
 let i=0;assert.deepEqual(await pagedSquare(async cursor=>{assert.equal(cursor,i?'c':undefined);return pages[i++]}),[{id:1},{id:2}])
 await assert.rejects(pagedSquare(async()=>({objects:[],cursor:'same'})),/pagination repeated/)
 await assert.rejects(pagedSquare(async()=>({errors:[{code:'FAIL'}]})),/scan failed/)
 await assert.rejects(pagedSquare(async()=>({cursor:'next'}),1),/page limit/)
})
test('edge function enforces admin and re-scans; only reviewed missing products imported, no Square writes',async()=>{
 let handler,admin=false,requests=[],rows=structuredClone(products),failTier=false
 globalThis.Deno={env:{get:k=>({'SUPABASE_URL':'https://test.supabase.co','SUPABASE_ANON_KEY':'test','SQUARE_PRODUCTION_ACCESS_TOKEN':'fake'}[k])},serve:fn=>handler=fn}
 const originalFetch=globalThis.fetch
 globalThis.fetch=async(input,init={})=>{
  const url=new URL(String(input)),method=init.method||'GET'
  requests.push({host:url.host,path:url.pathname,method})
  if(url.pathname.endsWith('/rpc/is_admin'))return Response.json(admin)
  if(url.hostname==='connect.squareup.com'){
   assert.equal(method,'GET');assert.equal(url.searchParams.get('types'),'ITEM,ITEM_VARIATION')
   return Response.json({objects:fixtures})
  }
  if(url.pathname.endsWith('/products')){
   if(method==='GET')return Response.json(rows)
   const row={id:'inserted',...JSON.parse(init.body)};rows.push(row);return Response.json([row],{status:201})
  }
  if(url.pathname.endsWith('/pricing_tiers')){
   if(failTier)return Response.json({error:'fail'},{status:409})
   return Response.json(JSON.parse(init.body).map((t,i)=>({...t,id:'tier'+i})),{status:201})
  }
  throw Error('unexpected request')
 }
 try{
  await import('../supabase/functions/xm-square-catalog-import/index.ts')
  const execute=async body=>{const r=await handler(new Request('https://edge.example',{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,data:await r.json()}}
  const unauthorized=await execute({action:'scan'});assert.equal(unauthorized.status,403)
  assert(!requests.some(r=>r.host==='connect.squareup.com'))
  admin=true
  const preview=(await execute({action:'scan'})).data;assert.equal(preview.missing.length,1)
  assert(!requests.some(r=>r.path.endsWith('/products')&&r.method==='POST'))
  const c=preview.missing[0],input=selection(c)
  const stale=await execute({action:'import',items:[{...input,version:'stale'}]});assert.match(stale.data.error,/changed/)
  assert(!requests.some(r=>r.path.endsWith('/products')&&r.method==='POST'))
  const good=await execute({action:'import',items:[input]})
  assert.equal(good.data.results[0].status,'imported');assert.equal(rows.at(-1).active,false)
  const dup=await execute({action:'import',items:[input]});assert.match(dup.data.error,/no longer missing/)
  assert.equal(requests.filter(r=>r.path.endsWith('/products')&&r.method==='POST').length,1)
  rows=structuredClone(products);failTier=true
  const partial=await execute({action:'import',items:[input]});assert.equal(partial.data.results[0].status,'pricing_unconfirmed')
  assert.equal(rows.at(-1).active,false)
 }finally{globalThis.fetch=originalFetch;delete globalThis.Deno}
})
