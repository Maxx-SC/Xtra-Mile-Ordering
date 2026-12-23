import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fixedTierRules,tierConflict,affectedPrices} from '../src/deals.js'
import {priceRows} from '../src/catalog.js'
const products=[12,24].map(n=>{
 const p={id:String(n),brand:'Lovely Bunch',sku:'SKU'+n,active:true,units_per_case:n}
 return {...p,pricing_tiers:priceRows(p.id,[30,26,24],p)}
})
const input={customer:'buyer',scope:'product',product:products[0],products,values:['26','24.50','22']}
test('fixed case prices follow each pack schedule and stop before custom quotes',()=>{
 for(const [i,product] of products.entries()){
  const rules=fixedTierRules({...input,product})
  assert.deepEqual(rules.map(r=>[r.min_cases,r.max_cases]),i?[[1,5],[6,10],[11,15]]:[[1,8],[9,16],[17,24]])
  assert.deepEqual(rules.map(r=>r.price_per_case),[26,24.50,22])
  assert.ok(rules.every(r=>r.pricing_type==='fixed_price'&&r.product_id===product.id&&r.discount_percent===null))
  assert.deepEqual(rules.flatMap(r=>affectedPrices(products,r,[])[0].values.map(v=>v.value)),[2600,2450,2200])
 }
})
test('blank tiers preserve existing terms, conflicts are account and scope specific',()=>{
 const brand={...input,scope:'brand',products:products.slice(0,1)}
 const rules=fixedTierRules(brand)
 const first={...rules[0],pricing_type:'percentage_discount',discount_percent:13.33,price_per_case:null}
 const rest=fixedTierRules({...brand,values:['','24','22']})
 assert.deepEqual(rest.map(r=>r.min_cases),[9,17])
 assert.equal(tierConflict(rest,[first]),undefined)
 assert.equal(tierConflict(rules,[first]),rules[0])
 assert.equal(tierConflict(rest,[{...first,max_cases:null}]),rest[0])
 assert.equal(tierConflict(rest,[{...first,max_cases:null,customer_id:'other'}]),undefined)
 assert.equal(tierConflict(rest,fixedTierRules(input)),undefined)
})
test('invalid values or ambiguous schedules block saving',()=>{
 for(const value of ['0','-5','12.345','1e4'])assert.throws(()=>fixedTierRules({...input,values:['27',value,'22']}))
 assert.throws(()=>fixedTierRules({...input,values:['','','']}))
 assert.throws(()=>fixedTierRules({...input,scope:'brand'}))
})
