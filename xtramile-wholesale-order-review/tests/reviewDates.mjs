import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewDays,reviewWeek} from '../src/reviewDates.js'
test('review weeks start today and cross the year boundary',()=>{
 const today='2026-12-27'
 assert.equal(reviewWeek(today,''),0)
 assert.equal(reviewWeek(today,'2027-01-02'),0)
 assert.equal(reviewWeek(today,'2027-01-03'),1)
 assert.equal(reviewDays(today,1)[0],'2027-01-03')
 assert.equal(reviewDays(today,0).length,7)
})
test('calendar picks remain visible across DST and leap days',()=>{
 for(const [today,pick] of [['2026-03-07','2026-03-14'],['2026-10-28','2026-11-06'],['2028-02-23','2028-02-29'],['2026-12-17','2026-12-10']]){
  assert.ok(reviewDays(today,reviewWeek(today,pick)).includes(pick))
 }
})
