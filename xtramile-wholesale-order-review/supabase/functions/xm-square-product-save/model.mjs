const norm=v=>String(v??'').trim().toLowerCase()
const nameKey=v=>norm(v).replace(/[^a-z0-9]+/g,' ').trim()
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)
const ver=v=>Number.isSafeInteger(v)&&v>0
const labels=p=>[p.brand,p.product_name,p.flavor].filter(Boolean)
const names=p=>new Set([nameKey([p.brand,p.product_name].join(' ')),nameKey(labels(p).join(' '))])
function tierName(n){
 const m=String(n??'').match(/(?:^|\()\s*(?:volume\s*([12])|tier\s*([123]))(?:\s*[·•]\s*\d+\s*[-–—]\s*\d+\s*cases)?\s*\)?\s*$/i)
 return m?(m[1]?Number(m[1])+1:Number(m[2])):null
}
function readTiers(p){
 const ranges=Number(p.units_per_case)===12?(['HY.Q','Lovely Bunch'].includes(p.brand)?[[1,8],[9,16],[17,24]]:[[1,10],[11,20],[21,30]]):[[1,5],[6,10],[11,15]]
 if(p.pricing_tiers?.length!==3)throw Error('Save all three dashboard price tiers first.')
 return ranges.map(([min,max],i)=>{
  const t=p.pricing_tiers.find(t=>t.tier_number===i+1)
  const cents=Math.round(Number(t?.price_per_case)*100)
  if(!t||t.min_cases!==min||t.max_cases!==max||!Number.isSafeInteger(cents)||cents<=0)throw Error('Save all three valid dashboard price tiers first.')
  return {tier:i+1,min,max,cents}
 })
}
export function buildProductPlan(objects,products,id){
 const p=products.find(x=>x.id===id)
 if(!p||!p.sku||p.sku!==p.sku.trim()||/[\x00-\x1f\x7f]/.test(p.sku)||products.some(x=>x.id!==id&&norm(x.sku)===norm(p.sku)))throw Error('Save a unique dashboard SKU first.')
 if(!p.brand||!p.product_name||!Number.isSafeInteger(p.units_per_case)||p.units_per_case<=0)throw Error('Save product details and units per case first.')
 const title=labels(p).join(' - ');let description=String(p.description??'').trim()
 if(title.length>255||description.length>4096)throw Error('Square product name or description is too long.')
 const tiers=readTiers(p),parents=new Map(),vars=new Map()
 for(const o of objects){
  if(o?.type==='ITEM'&&idOk(o.id))parents.set(o.id,o)
  if(o?.type==='ITEM_VARIATION'&&idOk(o.id))vars.set(o.id,o)
 }
 for(const parent of parents.values())for(const v of parent.item_data?.variations||[]){
  if(v.type!=='ITEM_VARIATION'||!idOk(v.id))throw Error('Square returned an invalid variation.')
  const old=vars.get(v.id)
  if(old&&(old.version!==v.version||old.item_variation_data?.item_id!==v.item_variation_data?.item_id))throw Error('Square catalog changed during scan.')
  vars.set(v.id,old||v)
 }
 const linked=!!(p.square_product_id&&p.square_variation_id)
 if(!linked&&(p.square_product_id||p.square_variation_id))throw Error('Incomplete existing Square link. Review before changing.')
 const skuMatches=[...new Set([...vars.values()].filter(v=>!v.is_deleted&&norm(v.item_variation_data?.sku)===norm(p.sku)).map(v=>v.item_variation_data.item_id))]
 const exact=Array.from(parents.values()).filter(o=>!o.is_deleted&&names(p).has(nameKey(o.item_data?.name))).map(o=>o.id)
 const candidates=[...new Set([...skuMatches,...exact,...(linked?[p.square_product_id]:[])])]
 if(candidates.length>1)throw Error('SKU or product name matches multiple Square items. Review the conflict; no duplicate created.')
 const parent=candidates.length?parents.get(candidates[0]):null
 if(candidates.length&&(!parent||parent.is_deleted||parent.item_data?.is_archived||!ver(parent.version)))throw Error('Matching Square item unavailable or archived. Review it before creating another.')
 if(parent&&products.some(x=>x.id!==id&&(x.square_product_id===parent.id||names(x).has(nameKey(parent.item_data?.name)))))throw Error('Another dashboard product owns or matches this Square item.')
 if(!parent&&products.some(x=>x.id!==id&&[...names(p)].some(n=>names(x).has(n))))throw Error('Another dashboard product has the same name. Distinguish the flavor before creating.')
 const mode=parent?(linked?'update':'link'):'create'
 const productType=parent?.item_data?.product_type||'REGULAR'
 // Existing food/beverage and option-backed items can have their variation SKU and price updated.
 // Never change generated names, option definitions, parent metadata or product type on this path.
 if(parent&&!['REGULAR','FOOD_AND_BEV'].includes(productType))throw Error('Square '+productType+' is not a supported merchandise item.')
 const optionBacked=!!parent?.item_data?.item_options?.length
 const preserve=!!parent&&(optionBacked||productType==='FOOD_AND_BEV')
 if(preserve)description=''

 let base=null,second=null,third=null
 const siblings=parent?[...vars.values()].filter(v=>!v.is_deleted&&v.item_variation_data?.item_id===parent.id):[]
 if(parent){
  const embedded=parent.item_data?.variations||[]
  if(embedded.length!==siblings.length||siblings.some(v=>!embedded.some(e=>e.id===v.id&&e.version===v.version)))throw Error('Square returned incomplete variation details. Refresh before syncing.')
  if(preserve&&siblings.length!==3)throw Error('This Square food or option-backed item needs three existing identifiable price variations. No options changed.')
  if(!siblings.length||siblings.length>3||siblings.some(v=>!ver(v.version)||v.item_variation_data?.sellable===false||v.item_variation_data?.pricing_type!=='FIXED_PRICING'||v.item_variation_data?.price_money?.currency!=='USD'||!Number.isSafeInteger(v.item_variation_data?.price_money?.amount)||typeof v.item_variation_data?.name!=='string'||v.item_variation_data?.location_overrides?.some(o=>o.price_money||o.pricing_type)))throw Error('Review existing fixed USD prices, options and location overrides.')
  for(const v of siblings){
   if(products.some(x=>x.id!==id&&x.square_variation_id===v.id))throw Error('A different dashboard product owns a Square variation.')
   const known=tierName(v.item_variation_data.name)
   const tier=linked&&v.id===p.square_variation_id?1:known??1
   if(linked&&v.id===p.square_variation_id&&known>1)throw Error('Saved base link points to a volume tier. Review before syncing.')
   if(tier===1){if(base)throw Error('Multiple potential base variations. Review before syncing.');base=v}
   if(tier===2){if(second)throw Error('Multiple tier 2 variations.');second=v}
   if(tier===3){if(third)throw Error('Multiple tier 3 variations.');third=v}
  }
  if(preserve&&(!base||!second||!third))throw Error('Square option-backed tiers could not be uniquely identified. No options changed.')
  if(!base||(linked&&base.id!==p.square_variation_id))throw Error('Original base variation not found. No changes made.')
 }
 const old=[base,second,third]
 // Keep exact ID and all existing variation properties. New tier names show precise ranges.
 const rows=tiers.map((t,i)=>({tier:t.tier,min:t.min,max:t.max,cents:t.cents,id:old[i]?.id??null,version:old[i]?String(old[i].version):null,
  old_sku:old[i]?.item_variation_data?.sku??'',old_cents:old[i]?.item_variation_data?.price_money?.amount??null,old_name:old[i]?.item_variation_data?.name??null,
  name: preserve?old[i]?.item_variation_data?.name:i===0?(old[i]?.item_variation_data?.name||'(Tier 1 · '+t.min+'–'+t.max+' cases)'):
   old[i]?.item_variation_data?.name?.replace(/(?:^|\()\s*(volume\s*[12]|tier\s*[23])(?:\s*[·•]\s*\d+\s*[-–—]\s*\d+\s*cases)?\s*\)?\s*$/i,(_,label)=>'('+label+' · '+t.min+'–'+t.max+' cases)')||'(Tier '+t.tier+' · '+t.min+'–'+t.max+' cases)'}))
 // Maintain existing recognizable parent name when it already matches. Sync changed product names explicitly.
 const name=parent&&(preserve||names(p).has(nameKey(parent.item_data?.name)))?parent.item_data.name:title
 const plan={id:p.id,sku:p.sku,mode,active:p.active,updated_at:p.updated_at??null,parent_id:parent?.id??null,parent_version:parent?String(parent.version):null,old_name:parent?.item_data?.name??null,name,description,old_description:parent?.item_data?.description??'',variation_only:preserve,option_backed:optionBacked,rows}
 const parentId=parent?.id??'#product'
 const item=parent?structuredClone(parent):{type:'ITEM',id:parentId,present_at_all_locations:true,item_data:{product_type:'REGULAR',variations:[]}}
 item.item_data.name=name
 // Nonempty dashboard descriptions are synchronized; do not erase Square-only descriptions.
 if(description&&description!==plan.old_description){item.item_data.description=description;delete item.item_data.description_html;delete item.item_data.description_plaintext}
 const replacements=new Map()
 for(let i=0;i<3;i++){
  const row=rows[i],v=old[i]?structuredClone(old[i]):{type:'ITEM_VARIATION',id:'#tier'+(i+1),item_variation_data:{item_id:parentId,pricing_type:'FIXED_PRICING',price_money:{currency:'USD',amount:row.cents},track_inventory:false}}
  if(!old[i]){
   // Respect existing location scope for added variants; never invent inventory quantities.
   for(const key of ['present_at_all_locations','present_at_location_ids','absent_at_location_ids'])if(base&&key in base)v[key]=structuredClone(base[key])
   if(!base)v.present_at_all_locations=true
  }
  v.item_variation_data.name=row.name
  v.item_variation_data.sku=p.sku
  v.item_variation_data.price_money={currency:'USD',amount:row.cents}
  replacements.set(v.id,v)
 }
 // Preserve the existing variation order, append newly created tiers only.
 item.item_data.variations=[...(parent?.item_data?.variations||[]).map(v=>replacements.get(v.id)),...Array.from(replacements.values()).filter(v=>v.id.startsWith('#'))]
 const changed=mode==='create'||name!==plan.old_name||!!(description&&description!==plan.old_description)||rows.some(r=>r.id===null||r.old_sku!==p.sku||r.old_cents!==r.cents||r.old_name!==r.name)
 const updates=preserve?rows.filter(r=>r.old_sku!==p.sku||r.old_cents!==r.cents).map(r=>{
  const v=structuredClone(replacements.get(r.id))
  // Square generates the name from item_option_values; don't send a read-only name.
  if(optionBacked)delete v.item_variation_data.name
  return v
 }):[item]
 return {plan,item,updates,changed,product:p}
}
export function verifyProduct(plan,object,ids){
 if(object?.type!=='ITEM'||object.id!==ids.parent||object.is_deleted||object.item_data?.is_archived||object.item_data?.name!==plan.name||(plan.description&&object.item_data?.description!==plan.description&&object.item_data?.description_plaintext!==plan.description))return false
 const vs=object.item_data?.variations
 return Array.isArray(vs)&&vs.length===3&&plan.rows.every((r,i)=>{
  const v=vs.find(x=>x.id===ids.variations[i]),d=v?.item_variation_data
  return v?.type==='ITEM_VARIATION'&&!v.is_deleted&&d?.item_id===ids.parent&&d.sku===plan.sku&&d.name===r.name&&d.pricing_type==='FIXED_PRICING'&&d.price_money?.currency==='USD'&&d.price_money?.amount===r.cents
 })
}
export function mapIds(plan,result){
 const ids=new Map((result?.id_mappings||[]).map(x=>[x.client_object_id,x.object_id]))
 const parent=plan.parent_id||ids.get('#product')
 const variations=plan.rows.map((r,i)=>r.id||ids.get('#tier'+(i+1)))
 if(!idOk(parent)||variations.some(v=>!idOk(v))||new Set(variations).size!==3)throw Error('Square ID mapping unconfirmed; rescan, do not create another item.')
 return {parent,variations}
}
export async function pagedSquare(getPage,maxPages=30){
 const objects=[],seen=new Set();let cursor
 for(let i=0;i<maxPages;i++){
  const page=await getPage(cursor)
  if(!page||page.errors?.length||(!Array.isArray(page.objects)&&page.objects!==undefined))throw Error('Square catalog scan failed.')
  objects.push(...(page.objects||[]))
  cursor=page.cursor
  if(!cursor)return objects
  if(typeof cursor!=='string'||seen.has(cursor))throw Error('Square catalog pagination repeated. No import performed.')
  seen.add(cursor)
 }
 throw Error('Square catalog scan exceeded its safe page limit. No import performed.')
}
