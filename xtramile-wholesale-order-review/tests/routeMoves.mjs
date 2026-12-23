import assert from 'node:assert/strict'
import {moveSelected} from '../src/routeMoves.js'
const rows=['a','b','c'].map((item,i)=>({item,name:item,saved:{changed:i+1,category:'Other',note:'Visit Account\n'+item,stage:'planned',due:'2026-12-2'+i}}))
const group=new Map(rows.map(r=>[r.item,r.saved.changed]))
const calls=[]
const save=async change=>{calls.push(change);return true}
assert.deepEqual(await moveSelected(group,rows,'2026-12-21',save),{moved:2,unchanged:1})
assert.deepEqual(calls.map(c=>c.item),['a','c'])
assert.deepEqual(calls[1],{item:'c',stage:'planned',note:'Visit Account\nc',category:'Other',version:3,due:'2026-12-21'})
calls.length=0
for(const stale of [rows.slice(0,2),[...rows,{...rows[2],hidden:true}],[...rows,{...rows[2],saved:{...rows[2].saved,changed:99}}]]){
 assert.ok((await moveSelected(group,stale,'2027-01-03',save)).error)
 assert.equal(calls.length,0)
}
const result=await moveSelected(group,rows,'2027-01-03',async c=>{calls.push(c.item);return c.item!=='b'})
assert.match(result.error,/1 of 3 moves confirmed/)
assert.deepEqual(calls,['a','b'])
