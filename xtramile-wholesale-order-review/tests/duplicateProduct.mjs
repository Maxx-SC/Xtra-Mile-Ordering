import {test} from 'node:test'
import assert from 'node:assert/strict'
import {duplicateDraft,duplicateSku,productFields,priceRows,ready} from '../src/catalog.js'

const source={
 id:'source-id',sku:'HYQ-CITRUS',brand:'HY.Q',product_name:'Sports Hydration',
 flavor:'Cool Citrus',description:'12 cans',units_per_case:12,image_url:'data:image/webp;base64,test',
 active:true,square_product_id:'square-parent',square_variation_id:'square-variation',
 updated_at:'2026-12-27',inventory:42,xm_unit_econ:{cost:16.8},
 pricing_tiers:[
  {id:'t3',product_id:'source-id',tier_number:3,price_per_case:24},
  {id:'t1',product_id:'source-id',tier_number:1,price_per_case:28},
  {id:'t2',product_id:'source-id',tier_number:2,price_per_case:26}
 ]
}
test('duplicate copies editable values but not identities, inventory or links',()=>{
 const {form,prices}=duplicateDraft(source)
 assert.deepEqual(form,{
  sku:'',brand:'HY.Q',product_name:'Sports Hydration',flavor:'Cool Citrus',
  description:'12 cans',units_per_case:12,image_url:source.image_url,active:false
 })
 assert.deepEqual(prices,[28,26,24])
 assert.equal(ready(form),false)
 assert.throws(()=>productFields(form),/SKU/)
 form.flavor='Berry Blend'; prices[0]=29
 assert.equal(source.flavor,'Cool Citrus')
 assert.equal(source.pricing_tiers[1].price_per_case,28)
})
test('new SKU is required; new tiers have new product identity and correct pack schedule',()=>{
 const {form,prices}=duplicateDraft(source)
 assert.equal(duplicateSku([source],' hyq-citrus '),true)
 assert.equal(duplicateSku([source],'HYQ-CITRUS','source-id'),false)
 assert.equal(duplicateSku([source],'HYQ-BERRY'),false)
 const fields=productFields({...form,sku:'HYQ-BERRY'})
 assert.deepEqual(priceRows('new-id',prices,fields),[
  {product_id:'new-id',tier_number:1,min_cases:1,max_cases:8,price_per_case:28},
  {product_id:'new-id',tier_number:2,min_cases:9,max_cases:16,price_per_case:26},
  {product_id:'new-id',tier_number:3,min_cases:17,max_cases:24,price_per_case:24}
 ])
})
test('inactive products and incomplete price tiers can be copied without silently inventing prices',()=>{
 const {form,prices}=duplicateDraft({...source,active:false,pricing_tiers:[source.pricing_tiers[0]]})
 assert.equal(form.active,false)
 assert.deepEqual(prices,['','',24])
 assert.throws(()=>priceRows('new-id',prices,form),/three positive/)
})
