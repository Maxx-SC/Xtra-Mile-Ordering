export const tiers=[[1,5],[6,10],[11,15]]
const naTwelve=[[1,8],[9,16],[17,24]]
const twelve=[[1,10],[11,20],[21,30]]
export function tiersFor(p){
 if(Number(p?.units_per_case)!==12)return tiers
 return ['HY.Q','Lovely Bunch'].includes(p.brand)?naTwelve:twelve
}
export const limitFor=p=>tiersFor(p)[2][1]
export const groupFor=p=>JSON.stringify([p.brand,limitFor(p)])
export const caseTier=(p,n)=>tiersFor(p).findIndex(([lo,hi])=>n>=lo&&n<=hi)+1||null
export function productFields(form){
 const result={}
 for(const key of ['sku','brand','product_name','flavor','description']){
   result[key]=String(form[key]??'').trim()
   if(!result[key]&&['sku','brand','product_name'].includes(key))throw Error('Enter a SKU, brand and product name.')
 }
 result.units_per_case=Number(form.units_per_case)
 if(!Number.isSafeInteger(result.units_per_case)||result.units_per_case<1)throw Error('Enter a positive whole number of units.')
 return result
}
export function priceRows(id,prices,p){
 if(prices.length!==3||prices.some(v=>!/^\d+(\.\d{1,2})?$/.test(String(v))||Number(v)<=0||!Number.isSafeInteger(Math.round(Number(v)*100))))throw Error('Enter three positive case prices with up to two decimal places.')
 return tiersFor(p).map(([min_cases,max_cases],i)=>({product_id:id,tier_number:i+1,min_cases,max_cases,price_per_case:Number(prices[i])}))
}
export function ready(p){
 return Boolean(p.square_variation_id&&p.square_product_id&&tiersFor(p).every(([min,max],i)=>p.pricing_tiers?.some(t=>t.tier_number===i+1&&t.min_cases===min&&t.max_cases===max&&Number(t.price_per_case)>0)))
}

// A duplicate is a new, inactive product, not another reference to the source.
export function duplicateDraft(source){
 return {
  form:{
   sku:'',brand:source.brand??'',product_name:source.product_name??'',
   flavor:source.flavor??'',description:source.description??'',
   units_per_case:source.units_per_case??24,image_url:source.image_url??null,
   active:false
  },
  prices:tiers.map((_,i)=>source.pricing_tiers?.find(t=>t.tier_number===i+1)?.price_per_case??'')
 }
}
export function duplicateSku(products,sku,id){
 const normalized=sku.trim().toLowerCase()
 return products.some(p=>p.id!==id&&String(p.sku??'').trim().toLowerCase()===normalized)
}

// Activation is based on the saved, unchanged product and its verified price tiers.
export function savedActivationReady(product,version,expectedRows){
 return Boolean(product?.active===false&&product.updated_at===version&&ready(product)&&
  expectedRows.length===3&&expectedRows.every(expected=>
   product.pricing_tiers?.some(t=>t.tier_number===expected.tier_number&&
    t.min_cases===expected.min_cases&&t.max_cases===expected.max_cases&&
    Number(t.price_per_case)===Number(expected.price_per_case))))
}
