import assert from 'node:assert/strict'
import {caseTier,groupFor,priceRows,ready} from '../src/catalog.js'
import {terms,affectedPrices} from '../src/deals.js'
for(const [size,width] of [[12,8],[24,5]]){
 const product={units_per_case:size,active:true,id:'1',brand:'HY.Q',square_product_id:'item',square_variation_id:'base'}
 product.pricing_tiers=priceRows(product.id,[28,26,24],product)
 assert(ready(product))
 for(let n=1;n<=width*3+1;n++){
  const tier=n>width*3?null:Math.ceil(n/width)
  assert.equal(caseTier(product,n),tier)
  assert.equal(product.pricing_tiers.find(t=>n>=t.min_cases&&n<=t.max_cases)?.tier_number??null,tier)
 }
 const input={customer:'buyer',product,scope:'brand',type:'fixed_price',value:23,min:width+1,max:width*3}
 assert.deepEqual(affectedPrices([product],terms(input),[])[0].values.map(r=>r.base),[2600,2400])
 assert.throws(()=>terms({...input,max:width*3+1}))
 assert.equal(groupFor(product),groupFor({...product,id:'2'}))
 assert.notEqual(groupFor(product),groupFor({...product,units_per_case:36-size}))
}

const legacy={brand:'Loyal Oils',units_per_case:12}
assert.deepEqual(priceRows('legacy',[28,26,24],legacy).map(t=>[t.min_cases,t.max_cases]),[[1,10],[11,20],[21,30]])
assert.equal(caseTier(legacy,25),3)
assert.equal(caseTier(legacy,31),null)
