const norm=v=>String(v??'').trim().toLowerCase()
const nameKey=v=>norm(v).replace(/[^a-z0-9]+/g,' ').trim()
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)
const versionOk=v=>Number.isSafeInteger(v)&&v>0
export function tierForName(name){
 const s=String(name??'')
 const m=s.match(/\(\s*(?:volume\s*([12])|tier\s*([123]))(?:\s*[·•]\s*\d+\s*[-–—]\s*\d+\s*cases)?\s*\)\s*$/i)
 return m?(m[1]?Number(m[1])+1:Number(m[2])):null
}
export function catalogMaps(objects){
 const parents=new Map(),variations=new Map()
 for(const o of objects){
  if(o?.type==='ITEM'&&idOk(o.id))parents.set(o.id,o)
  if(o?.type==='ITEM_VARIATION'&&idOk(o.id))variations.set(o.id,o)
 }
 for(const p of parents.values())for(const v of p.item_data?.variations||[]){
  if(v?.type==='ITEM_VARIATION'&&idOk(v.id)){
   const existing=variations.get(v.id)
   if(existing&&(existing.version!==v.version||existing.item_variation_data?.item_id!==v.item_variation_data?.item_id))throw Error('Square catalog changed during scan; rescan.')
   variations.set(v.id,existing||v)
  }
 }
 return {parents,variations}
}
function savedTiers(p){
 const ranges=Number(p.units_per_case)===12?(['HY.Q','Lovely Bunch'].includes(p.brand)?[[1,8],[9,16],[17,24]]:[[1,10],[11,20],[21,30]]):[[1,5],[6,10],[11,15]]
 if(p.pricing_tiers?.length!==3)return null
 const tiers=ranges.map(([min,max],i)=>{
  const t=p.pricing_tiers.find(t=>t.tier_number===i+1)
  const cents=Math.round(Number(t?.price_per_case)*100)
  return t&&t.min_cases===min&&t.max_cases===max&&Number.isSafeInteger(cents)&&cents>0?{tier:i+1,min,max,cents}:null
 })
 return tiers.every(Boolean)?tiers:null
}
function safeVariation(v,parent){
 const d=v?.item_variation_data
 return v?.type==='ITEM_VARIATION'&&!v.is_deleted&&versionOk(v.version)&&d?.item_id===parent.id&&
 typeof d.name==='string'&&d.name.trim()&&d.sellable!==false&&d.pricing_type==='FIXED_PRICING'&&d.price_money?.currency==='USD'&&Number.isSafeInteger(d.price_money.amount)&&
 !d.location_overrides?.some(x=>x.price_money||x.pricing_type)
}
function adjustedName(name,tier){
 // Preserve existing distinct tier labels; correct stale displayed quantity ranges.
 if(tier.tier===1)return name
 const suffix=/\(\s*(volume\s*[12]|tier\s*[23])(?:\s*[·•]\s*\d+\s*[-–—]\s*\d+\s*cases)?\s*\)\s*$/i
 return name.replace(suffix,(_,label)=>'('+label+' · '+tier.min+'–'+tier.max+' cases)')
}
export function reconcileCatalog(objects,products){
 const {parents,variations}=catalogMaps(objects)
 const plans=[],review=[];let matched=0,ignored=0
 const parentOwners=new Map()
 for(const p of products)if(p.square_product_id){const a=parentOwners.get(p.square_product_id)||[];a.push(p);parentOwners.set(p.square_product_id,a)}
 for(const p of products){
  const display=[p.brand,p.product_name,p.flavor].filter(Boolean).join(' ')
  const reject=reason=>review.push({id:p.id,sku:p.sku,label:display,active:p.active,reason})
  const sku=String(p.sku??'').trim(),tiers=savedTiers(p),linked=!!(p.square_product_id&&p.square_variation_id)
  // Unlinked inactive historical products should not be published. Only exact named existing Square matches are eligible.
  const expectedNames=new Set([nameKey(p.brand+' '+p.product_name),nameKey(display)])
  const exact=[...parents.values()].filter(o=>!o.is_deleted&&!o.item_data?.is_archived&&expectedNames.has(nameKey(o.item_data?.name)))
  if(!linked&&!p.active&&!exact.length){ignored++;continue}
  if(!sku||p.sku!==sku||!tiers||products.some(x=>x.id!==p.id&&norm(x.sku)===norm(sku))){reject('Check unique SKU and all three saved dashboard tiers.');continue}
  if((p.square_product_id||p.square_variation_id)&&!linked){reject('Incomplete Square link.');continue}
  const parent=linked?parents.get(p.square_product_id):exact.length===1?exact[0]:null
  if(!parent||parent.is_deleted||parent.item_data?.is_archived||!versionOk(parent.version)){reject('No unique existing Square item.');continue}
  if((parentOwners.get(parent.id)||[]).some(x=>x.id!==p.id)){reject('Square parent is shared by other dashboard products.');continue}
  if(!linked&&products.some(x=>x.id!==p.id&&[nameKey(x.brand+' '+x.product_name),nameKey([x.brand,x.product_name,x.flavor].filter(Boolean).join(' '))].includes(nameKey(parent.item_data?.name)))){reject('Multiple dashboard products match this Square item.');continue}
  const siblings=[...variations.values()].filter(v=>!v.is_deleted&&v.item_variation_data?.item_id===parent.id)
  if([...variations.values()].some(v=>!v.is_deleted&&v.item_variation_data?.item_id!==parent.id&&norm(v.item_variation_data?.sku)===norm(sku))){reject('SKU belongs to another Square item.');continue}
  const base=linked?siblings.find(v=>v.id===p.square_variation_id):siblings.filter(v=>!tierForName(v.item_variation_data?.name)||tierForName(v.item_variation_data?.name)===1).length===1?siblings.find(v=>!tierForName(v.item_variation_data?.name)||tierForName(v.item_variation_data?.name)===1):null
  const seconds=siblings.filter(v=>tierForName(v.item_variation_data?.name)===2)
  const thirds=siblings.filter(v=>tierForName(v.item_variation_data?.name)===3)
  const vs=[base,seconds.length===1?seconds[0]:null,thirds.length===1?thirds[0]:null]
  if(tierForName(base?.item_variation_data?.name)>1||vs.some(v=>!v)||new Set(vs.map(v=>v.id)).size!==3||siblings.length!==3){reject('Needs manual review: cannot uniquely identify exactly three existing case tiers.');continue}
  if(vs.some(v=>!safeVariation(v,parent))||products.some(x=>x.id!==p.id&&vs.some(v=>v.id===x.square_variation_id))){reject('Review fixed USD pricing, location overrides or conflicting variation links.');continue}
  const optionBacked=!!parent.item_data?.item_options?.length
  const preserve=optionBacked||parent.item_data?.product_type==='FOOD_AND_BEV'
  if(parent.item_data?.product_type&&!['REGULAR','FOOD_AND_BEV'].includes(parent.item_data.product_type)){reject('Unsupported Square product type.');continue}
  const rows=vs.map((v,i)=>{
   const d=v.item_variation_data,t=tiers[i],name=preserve?d.name:adjustedName(d.name,t)
   return {id:v.id,version:String(v.version),tier:t.tier,range:t.min+'–'+t.max,old_sku:d.sku||'',old_cents:d.price_money.amount,old_name:d.name,name,cents:t.cents,changed:d.sku!==sku||d.price_money.amount!==t.cents||name!==d.name}
  })

  if(!linked||rows.some(r=>r.changed))plans.push({id:p.id,sku,label:display,active:p.active,parent_id:parent.id,parent_name:parent.item_data?.name,parent_version:String(parent.version),link:!linked,option_backed:optionBacked,updated_at:p.updated_at??null,rows})
  else matched++
 }
 plans.sort((a,b)=>Number(b.active)-Number(a.active)||a.label.localeCompare(b.label))
 return {plans,review,matched,ignored}
}
export function preparePlans(scan,inputs,objects,products){
 const {variations}=catalogMaps(objects)
 const plans=new Map(scan.plans.map(p=>[p.id,p]))
 const used=new Set()
 return inputs.map(input=>{
  const p=plans.get(input?.id)
  // The whole exact preview is compared, including all versions, prices, names, status and links.
  if(!p||JSON.stringify(p)!==JSON.stringify(input.preview)||!Array.isArray(input.selected)||!input.selected.length||
   new Set(input.selected).size!==input.selected.length||input.selected.some(id=>!p.rows.some(r=>r.id===id&& (r.changed||p.link)))||
   (p.link&&input.selected.length!==3))throw Error('Catalog changed or selection is incomplete. Rescan and review.')
  const selected=p.rows.filter(r=>input.selected.includes(r.id))
  if(selected.some(r=>used.has(r.id)))throw Error('Duplicate variation selection.')
  selected.forEach(r=>used.add(r.id))
  const updates=selected.filter(r=>r.changed).map(r=>{
   const original=variations.get(r.id),o=structuredClone(original)
   o.item_variation_data.sku=p.sku
   o.item_variation_data.price_money.amount=r.cents
   if(r.name!==r.old_name)o.item_variation_data.name=r.name
   if(p.option_backed)delete o.item_variation_data.name
   return o
  })
  return {plan:p,selected,updates,product:products.find(x=>x.id===p.id)}
 })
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
