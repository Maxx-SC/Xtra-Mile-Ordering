import assert from 'node:assert/strict'
import {reorderSchedule,expectedReorderDate} from '../src/routeExpected.js'
const a={is_test:false,square_customer_id:'current',square_customer_aliases:['previous','legacy'],business_name:'Market'}
const b={is_test:false,square_customer_id:'other',business_name:'Market'}
const sales=[{accountKey:'current',name:'Market',expected:'2027-01-12',late:-30},{accountKey:'previous',expected:'2026-07-01'},{accountKey:'other',name:'Market',expected:'2027-02-05'},{accountKey:'invalid',expected:'2027-02-30'}]
let schedule=reorderSchedule({sales,reorders:[{accountKey:'current',expected:'2026-01-01'}]})
assert.equal(expectedReorderDate('current',schedule,[a,b]),'2027-01-12')
assert.equal(expectedReorderDate('previous',schedule,[a,b]),'2027-01-12')
assert.equal(expectedReorderDate('legacy',schedule,[a,b]),'2027-01-12')
assert.equal(expectedReorderDate('other',schedule,[a,b]),'2027-02-05')
assert.equal(expectedReorderDate('invalid',schedule,[]),null)
assert.equal(expectedReorderDate(null,schedule,[a,b]),null)
assert.equal(expectedReorderDate('Market',schedule,[a,b]),null)
assert.equal(expectedReorderDate('current',schedule,[a,{...b,square_customer_aliases:['current']}]),null)
assert.equal(expectedReorderDate('current',reorderSchedule({sales:[{accountKey:'current',expected:''},{accountKey:'previous',expected:'2027-02-05'}]}),[a]),null)
assert.equal(expectedReorderDate('current',reorderSchedule({sales:[{accountKey:'previous',expected:'2027-02-05'}]}),[a]),'2027-02-05')
assert.equal(expectedReorderDate('current',reorderSchedule({sales:[{accountKey:'current',expected:'2027-01-12'},{accountKey:'current',expected:'2027-01-19'}]}),[a]),null)
assert.equal(expectedReorderDate('current',reorderSchedule({reorders:[{accountKey:'current',expected:'2027-01-12'}]}),[a]),'2027-01-12')
console.log('Expected reorder uses current BI account identity, canonical/unique alias matching, valid dates and no ambiguous or name-only matches.')
