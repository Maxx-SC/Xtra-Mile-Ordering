import assert from 'node:assert/strict'
import {test} from 'node:test'
import {terms,affectedPrices,planTierChange} from '../src/deals.js'
import {priceRows,caseTier} from '../src/catalog.js'
const products=[12,24].map(n=>{
 const p={id:'p'+n,active:true,sku:'test'+n,brand:'Test',units_per_case:n}
 return {...p,pricing_tiers:priceRows(p.id,[30,26,24],p)}
})
const input={customer:'retailer',product:products[0],scope:'brand',type:'percentage_discount',value:'13.33',min:1,max:10}
const first=terms(input)
const all=terms({...input,allTiers:true})
test('all tiers calculate independently across mixed pack sizes and stop at quotes',()=>{
 assert.equal(first.max_cases,10)
 assert.equal(all.min_cases,1)
 assert.equal(all.max_cases,null)
 const rows=affectedPrices(products,all,[])
 assert.equal(rows.length,2)
 for(const {p,values} of rows){
  const width=p.units_per_case===12?10:5
  assert.deepEqual(values.map(v=>v.value),[2600,2253,2080])
  assert.deepEqual(values.map(v=>v.end),[width,width*2,width*3])
  assert.equal(caseTier(p,width*3+1),null)
 }
 assert.throws(()=>terms({...input,allTiers:true,value:100}))
})
test('only matching scoped rules can extend and conflicting ranges block changes',()=>{
 assert.equal(planTierChange(all,[first]).extend,first)
 assert.ok(planTierChange(all,[all]).conflict)
 assert.ok(planTierChange(all,[first,{...first,min_cases:11,max_cases:20}]).conflict)
 assert.ok(planTierChange(all,[{...first,discount_percent:10}]).conflict)
 assert.deepEqual(planTierChange(all,[{...first,customer_id:'other'}]),{})
 assert.ok(planTierChange(first,[all]).conflict)
})
test('fixed prices respect product scope and take priority over the brand',()=>{
 const sku=terms({...input,scope:'product',type:'fixed_price',value:21,allTiers:true})
 const rows=affectedPrices(products,sku,[])
 assert.equal(rows.length,1)
 assert.deepEqual(rows[0].values.map(v=>v.value),[2100,2100,2100])
 const preview=affectedPrices(products,all,[sku])
 assert.ok(preview[0].values.every(v=>v.exception))
 assert.ok(preview[1].values.every(v=>!v.exception))
})
