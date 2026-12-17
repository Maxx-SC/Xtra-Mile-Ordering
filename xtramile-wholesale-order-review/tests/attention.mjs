import test from 'node:test'
import assert from 'node:assert/strict'
import {attentionSales,attentionCases} from '../src/attention.js'
import {opportunities} from '../src/opportunities.js'
const accounts=['mixed','old','new'].map(accountKey=>({accountKey,name:accountKey,city:'Charleston',orders:99,priority:'Dormant',overdue:123456}))
const products=[[],...['Kirra','Lovely Bunch','MoonWater','HY.Q','Sollos'].map(b=>[,,,b,b+' - Tea',,'Current Catalog'])]
const line=(order,account,date,brand,total,status='COMPLETED')=>[order,date,account,status,order+brand,'',brand+' - Tea','',1,,,,,total]
const header=['Order ID',,,,,,,,,,,,,'Line Total']
const links=[['Invoice ID',,,,,'Order ID'],['i1',,,,,'a'],['i2',,,,,'b'],['i3',,,,,'c']]
const aging=[['Invoice ID'],...['i1','i2','i3'].map(i=>[i,,'mixed',,'UNPAID',,,,,,20,4])]
const lines=[header,line('a','mixed','2026-12-01','Kirra',30),line('a','mixed','2026-12-01','MoonWater',70),
 line('b','mixed','2026-12-11','Lovely Bunch',50),line('b','mixed','2026-12-11','Lovely Bunch',50),
 line('c','mixed','2026-12-16','MoonWater',99),line('d','old','2026-12-01','MoonWater',200),
 line('e','old','2026-12-01','Kirra',20,'CANCELED'),line('f','new','2026-12-02T03:00:00Z','HY.Q',40)]
const run=(rows=lines)=>attentionSales(accounts,rows,products,aging,links,n=>Number(n||0)*100,'2026-12-17')
test('mixed accounts use NA lines, distinct orders and only fully NA balances',()=>{
 const [r,n]=run()
 assert.equal(run().length,2)
 assert.equal(r.orders,2);assert.equal(r.last,'2026-12-11');assert.equal(r.interval,10)
 assert.equal(r.expected,'2026-12-21');assert.equal(r.estimate,4000);assert.equal(r.overdue,2000)
 assert.equal(r.brands,'Kirra, Lovely Bunch');assert.equal(n.last,'2026-12-01')
 assert.equal(n.overdue,0);assert.equal(n.orders,1)
 assert.equal(opportunities({sales:run()})[0].find(x=>x.name==='new').reason,'First order follow-up')
 assert.deepEqual(attentionCases([{brand:'MoonWater'},{brand:'Kirra'}]),[{brand:'Kirra'}])
})
test('later NA purchases refresh account timing while legacy transactions cannot',()=>{
 const result=run([...lines,line('g','old','2026-12-17','Sollos',36)])
 const r=result.find(r=>r.name==='old')
 assert.equal(r.orders,1);assert.equal(r.estimate,3600);assert.equal(r.days,0)
 assert.equal(opportunities({sales:[r]})[0].length,0)
})
test('old reports cannot fall back to all-time totals',()=>assert.equal(run([['Order ID']]),null))
