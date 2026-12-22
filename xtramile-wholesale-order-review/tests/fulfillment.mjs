import assert from 'node:assert/strict'
import {fulfillment,byDelivery} from '../src/orderInbox.js'
import {deliveryLabel} from '../src/partnerFlow.js'
const pending={order_status:'new',is_test:false}
const accepted={...pending,accepted_at:'2026-12-22T16:00:00Z'}
const scheduled={...accepted,confirmed_delivery_date:'2026-12-23'}
assert.equal(fulfillment(pending),'Pending')
assert.equal(fulfillment(accepted),'Upcoming')
assert.equal(deliveryLabel(accepted),'Confirmed · Delivery date pending')
assert.equal(fulfillment(scheduled),'Upcoming')
assert.match(deliveryLabel(scheduled),/Confirmed · Wed, Dec 23/)
assert.equal(fulfillment(scheduled,true),'Past')
assert.equal(fulfillment({...accepted,order_status:'cancelled'}),'Past')
assert.equal(fulfillment({...scheduled,order_status:'delivered'}),'Past')
assert.equal(fulfillment({...scheduled,is_test:true}),'Other')
assert.deepEqual([accepted,scheduled].sort(byDelivery),[scheduled,accepted])
