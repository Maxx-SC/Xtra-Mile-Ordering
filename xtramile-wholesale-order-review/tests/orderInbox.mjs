import assert from 'node:assert/strict'
import {sectionOf,emailDay} from '../src/orderInbox.js'
import {deliveryWindow,receiptMessage,deliveryLabel} from '../src/partnerFlow.js'
for(const channel of ['Email','Portal','Manual']){
 const o={channel,order_status:'new',id:'12345678-',created_at:'2026-12-15T22:59:00Z'}
 assert.equal(sectionOf(o),'New')
 assert.equal(sectionOf({...o,order_status:'confirmed'}),'Confirmed')
 assert.equal(sectionOf({...o,order_status:'cancelled'}),'Other')
 assert.equal(sectionOf({...o,is_test:true}),'Other')
 assert.match(receiptMessage(o),/Wednesday, Dec 16 or Thursday, Dec 17/)
 assert.match(deliveryLabel(o),/Awaiting confirmation/)
 assert.match(deliveryLabel({...o,confirmed_delivery_date:'2026-12-17'}),/^Confirmed/)
}
assert.equal(deliveryWindow('2026-12-15T23:00:00Z'),'Wednesday, Dec 23 or Thursday, Dec 24')
assert.equal(deliveryWindow('2026-07-14T21:59:00Z'),'Wednesday, Jul 15 or Thursday, Jul 16')
assert.equal(emailDay('12/15/2026 9:00 AM'),'2026-12-15')
assert.equal(emailDay('2026-12-15 09:00'),'2026-12-15')
