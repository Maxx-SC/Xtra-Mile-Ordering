import {test} from 'node:test'
import assert from 'node:assert/strict'
import {priceRows,savedActivationReady} from '../src/catalog.js'
const product={id:'p',brand:'HY.Q',units_per_case:12,active:false,updated_at:'v1',square_product_id:'parent',square_variation_id:'variation'}
const prices=priceRows('p',[28,26,24],product)
const saved={...product,pricing_tiers:prices}
test('activation accepts the exact saved, inactive linked product and all three current tiers',()=>{
 assert.equal(savedActivationReady(saved,'v1',prices),true)
})
test('activation rejects a stale version, active record or missing Square linkage',()=>{
 assert.equal(savedActivationReady(saved,'v2',prices),false)
 assert.equal(savedActivationReady({...saved,active:true},'v1',prices),false)
 assert.equal(savedActivationReady({...saved,square_variation_id:null},'v1',prices),false)
})
test('activation rejects missing, changed or mismatched pack tier prices',()=>{
 assert.equal(savedActivationReady({...saved,pricing_tiers:prices.slice(0,2)},'v1',prices),false)
 assert.equal(savedActivationReady({...saved,pricing_tiers:prices.map((r,i)=>i===0?{...r,price_per_case:29}:r)},'v1',prices),false)
 assert.equal(savedActivationReady({...saved,units_per_case:24},'v1',prices),false)
})
