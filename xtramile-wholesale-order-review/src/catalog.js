export const tiers=[[1,5],[6,10],[11,15]]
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
export function priceRows(id,prices){
 if(prices.length!==3||prices.some(v=>!/^\d+(\.\d{1,2})?$/.test(String(v))||Number(v)<=0||!Number.isSafeInteger(Math.round(Number(v)*100))))throw Error('Enter three positive case prices with up to two decimal places.')
 return tiers.map(([min_cases,max_cases],i)=>({product_id:id,tier_number:i+1,min_cases,max_cases,price_per_case:Number(prices[i])}))
}
export function ready(p){
 return Boolean(p.square_variation_id&&p.square_product_id&&tiers.every(([min,max],i)=>p.pricing_tiers?.some(t=>t.tier_number===i+1&&t.min_cases===min&&t.max_cases===max&&Number(t.price_per_case)>0)))
}
