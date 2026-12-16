import assert from 'node:assert/strict'
import {day} from '../src/insights.js'
import {dateBounds,matchesDate} from '../src/orderDates.js'
const today=day('2026-12-16T03:00:00Z')
assert.equal(today,'2026-12-15')
assert.deepEqual(dateBounds('Today',today),[today,today])
assert.deepEqual(dateBounds('Tomorrow',today),['2026-12-16','2026-12-16'])
assert.deepEqual(dateBounds('Yesterday',today),['2026-12-14','2026-12-14'])
assert.deepEqual(dateBounds('This week','2027-01-03'),['2026-12-28','2027-01-03'])
assert.deepEqual(dateBounds('Next week',today),['2026-12-21','2026-12-27'])
assert.deepEqual(dateBounds('Last week',today),['2026-12-07','2026-12-13'])
assert.deepEqual(dateBounds('Last 30 days',today),['2026-11-16',today])
const range=dateBounds('Custom range',today,'2026-12-14',today)
const o={date:today,requested_delivery_date:'2026-12-14'}
assert(matchesDate(o,'order',range))
assert(matchesDate(o,'delivery',range))
assert(!matchesDate({...o,confirmed_delivery_date:'2026-12-16'},'delivery',range))
assert(!matchesDate({},'delivery',['',today]))
assert(matchesDate({},'delivery',dateBounds('All dates',today)))
assert(matchesDate(o,'order',[today,'']))
