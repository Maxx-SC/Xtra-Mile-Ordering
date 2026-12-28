const text=(v)=>typeof v==='string'?v.trim():''
const normalized=v=>text(v).toLowerCase()
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)
const consistent=(items,key)=>{const values=[...new Set(items.map(x=>x[key]).filter(v=>v!==null&&v!==undefined&&v!==''))];return values.length===1&&items.every(x=>x[key]===values[0])?values[0]:null}
export function classifyCatalog(objects,products){
 const parents=new Map(),variations=new Map()
 for(const obj of objects){
  if(obj?.type==='ITEM'&&validId(obj.id)){parents.set(obj.id,obj);for(const v of obj.item_data?.variations||[])if(v?.type==='ITEM_VARIATION'&&validId(v.id))variations.set(v.id,v)}
  if(obj?.type==='ITEM_VARIATION'&&validId(obj.id))variations.set(obj.id,obj)
 }
 const byVariation=new Map(),bySku=new Map(),byParent=new Map(),squareSkus=new Map()
 for(const p of products){
  if(p.square_variation_id)byVariation.set(p.square_variation_id,p)
  const key=normalized(p.sku);if(key)bySku.set(key,p)
  if(p.square_product_id){const siblings=byParent.get(p.square_product_id)||[];siblings.push(p);byParent.set(p.square_product_id,siblings)}
 }
 for(const v of variations.values()){
  const k=normalized(v.item_variation_data?.sku);if(k)squareSkus.set(k,(squareSkus.get(k)||0)+1)
 }
 const missing=[],review=[];let existing=0,ignored=0
 for(const [id,v] of variations){
  const d=v.item_variation_data||{},parent=parents.get(d.item_id),item=parent?.item_data||{}
  if(v.is_deleted||parent?.is_deleted||item.is_archived||d.sellable===false){ignored++;continue}
  const sku=text(d.sku),name=text(item.name),flavor=text(d.name),label=[name,flavor].filter(Boolean).join(' · ')||sku||id
  if(byVariation.has(id)){existing++;continue}
  const reject=reason=>review.push({id,parent_id:d.item_id,sku,label,reason})
  if(!name||!parent||!validId(parent.id)||!Number.isSafeInteger(parent.version)||!Number.isSafeInteger(v.version)){reject('Item identity or version unavailable');continue}
  if(byParent.has(parent.id)&&/\(\s*(?:volume\s*[12]|tier\s*[23])(?:\s*[·•]\s*\d+\s*[-–—]\s*\d+\s*cases)?\s*\)\s*$/i.test(flavor)){reject('Existing product tier · use Reconcile with Square');continue}
  if(!sku){reject('SKU missing in Square');continue}
  if(bySku.has(normalized(sku))){reject('SKU already exists in portal; link needs review');continue}
  if(squareSkus.get(normalized(sku))!==1){reject('Duplicate SKU in Square');continue}
  const cents=d.price_money?.amount
  if(d.pricing_type!=='FIXED_PRICING'||d.price_money?.currency!=='USD'||!Number.isSafeInteger(cents)||cents<=0||d.location_overrides?.some(x=>x.price_money||x.pricing_type)){
   reject('No single fixed USD price');continue
  }
  const siblings=byParent.get(parent.id)||[]
  missing.push({id,parent_id:parent.id,version:String(v.version),parent_version:String(parent.version),sku,name,flavor:/^(regular|default)$/i.test(flavor)?'':flavor,
   description:text(item.description).slice(0,2000),cents,brand:consistent(siblings,'brand')||'',units:consistent(siblings,'units_per_case')||null})
 }
 missing.sort((a,b)=>a.name.localeCompare(b.name)||a.sku.localeCompare(b.sku))
 return {missing,review,existing,ignored}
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
const optionalPrice=v=>v===''||v===null||v===undefined?null:/^\d+(\.\d{1,2})?$/.test(String(v))&&Number(v)>0&&Number.isSafeInteger(Math.round(Number(v)*100))?Number(v):NaN
export function prepareImport(candidate,input){
 if(!candidate||candidate.id!==input.id||candidate.version!==input.version||candidate.parent_version!==input.parent_version||candidate.cents!==input.cents)throw Error('Square item changed or is no longer missing. Rescan first.')
 const brand=text(input.brand),units=Number(input.units)
 if(!brand||brand.length>120||!Number.isSafeInteger(units)||units<1||units>10000)throw Error('Review brand and units per case.')
 if(input.confirm_case_price!==true)throw Error('Confirm the Square price is per case.')
 const prices=[candidate.cents/100,optionalPrice(input.tier2),optionalPrice(input.tier3)]
 if(prices.some(Number.isNaN))throw Error('Enter positive prices with up to two decimal places.')
 const ranges=units===12?(['HY.Q','Lovely Bunch'].includes(brand)?[[1,8],[9,16],[17,24]]:[[1,10],[11,20],[21,30]]):[[1,5],[6,10],[11,15]]
 const product={sku:candidate.sku,brand,product_name:candidate.name,flavor:candidate.flavor,description:candidate.description,units_per_case:units,
  active:false,square_product_id:candidate.parent_id,square_variation_id:candidate.id,square_product_sync_status:'linked'}
 const tiers=prices.flatMap((price,i)=>price===null?[]:[{tier_number:i+1,min_cases:ranges[i][0],max_cases:ranges[i][1],price_per_case:price}])
 return {product,tiers}
}
