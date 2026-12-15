import {pendingReview,reviewKey} from '../src/quickReview.js'
import assert from 'node:assert/strict'
const c={id:'00000000-0000-0000-0000-000000000002',updated_at:'2026-12-15T15:00:00.555123+00:00',user_id:'user',approval_status:'pending'}
const control={uid:'admin',readiness:{[c.id]:{verified:true}}}
const key=await reviewKey(c)
console.log(key)
assert.equal(await pendingReview(key,[c],control),c)
for(const patch of [{is_test:true},{archive:{}},{user_id:'admin'},{updated_at:'2026-12-15T15:01:00Z'},{approval_status:'approved'},{approval_status:'rejected'}])assert.equal(await pendingReview(key,[{...c,...patch}],control),null)
assert.equal(await pendingReview(key,[c,c],control),null)
assert.equal(await pendingReview(key,[c],{...control,readiness:{}}),null)
console.log('All quick review tests passed')
