import test from 'node:test'
import assert from 'node:assert/strict'
import {shiftMonth,monthWeeks,monthSchedule,toggleDaySelection} from '../src/routeMonth.js'
import {moveSelected} from '../src/routeMoves.js'
const item=(id,due,changed=1)=>({item:id,name:id,saved:{due,changed,stage:'planned',category:'Other',note:'Visit'}})
test('month uses real Monday-first dates, including leap days and year boundaries',()=>{
 assert.deepEqual(monthWeeks('2026-12-01')[0],[null,'2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06'])
 assert.equal(monthWeeks('2028-02-01').flat().filter(Boolean).length,29)
 assert.equal(monthWeeks('2027-02-01').length,4)
 assert.equal(shiftMonth('2026-12-31',1),'2027-01-01')
 assert.equal(shiftMonth('2027-01-01',-1),'2026-12-01')
})
test('expanded date contains every event, including read-only Google events, but no other dates',()=>{
 const due='2026-12-31',rows=Array.from({length:12},(_,i)=>item('route'+i,due))
 const google={id:'g1',date:due,name:'Meeting'}
 const calendar=monthSchedule('2026-12-01',[...rows,item('january','2027-01-01')],[google,{id:'g2',date:'2027-01-01'}])
 assert.equal(calendar.size,31);assert.deepEqual(calendar.get(due),{items:rows,events:[google]})
 assert.deepEqual(calendar.get('2026-12-01'),{items:[],events:[]})
})
test('select all a day preserves earlier captured versions and selections from other dates',()=>{
 const earlier=item('elsewhere','2026-12-01'),a=item('a','2026-12-30',2),b=item('b','2026-12-30',3)
 const initial=new Map([[earlier.item,1],[a.item,1]])
 const added=toggleDaySelection(initial,[a,b]);assert.deepEqual([...added],[['elsewhere',1],['a',1],['b',3]])
 assert.deepEqual([...toggleDaySelection(added,[a,b])],[['elsewhere',1]])
 assert.deepEqual([...initial],[['elsewhere',1],['a',1]])
})
test('bulk moves across months preserve versions and names; stale member prevents every write',async()=>{
 const rows=[item('a','2026-12-31',1),item('b','2027-01-02',2)]
 const selection=toggleDaySelection(new Map(),rows),changes=[]
 assert.deepEqual(await moveSelected(selection,rows,'2027-02-02',async c=>(changes.push(c),true)),{moved:2,unchanged:0})
 assert.deepEqual(changes.map(c=>[c.item,c.version,c.due]),[['a',1,'2027-02-02'],['b',2,'2027-02-02']])
 assert.ok((await moveSelected(selection,[rows[0],item('b','2027-01-02',3)],'2027-02-03',()=>{throw Error('must not write')})).error)
})
