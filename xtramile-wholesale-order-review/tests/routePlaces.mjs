import test from 'node:test'
import assert from 'node:assert/strict'
import {routePlaces,findPlaces,readRoute,splitAddress,validAddress} from '../src/routePlaces.js'
import {visits,csv} from '../src/visitExport.js'

const address=['12 Main St, Suite 3','Boston','MA','02110']
const model={all:[],addresses:new Map([['store',address]])}
const accounts=[{square_customer_id:'store',business_name:'Corner Market',is_test:false,
 delivery_address:'24 Main St',city:'Boston',state:'MA',zip_code:'02111'}]
const date='2026-12-24'
function event(id,key,fields){
 const item=JSON.stringify(['route',id,key,'Corner Market',fields[1],fields])
 return {item,...readRoute(item),saved:{stage:'planned',due:date,note:'Visit Account'}}
}

test('search matches names and address fragments and retains separate stops at different locations',()=>{
 const places=routePlaces(model,accounts)
 assert.equal(findPlaces(places,'corner main').length,2)
 assert.deepEqual(findPlaces(places,'02110 market')[0].address,address)
 const stops=places.map((p,i)=>event(i,p.key,p.address))
 const [route]=visits([date],stops,model.addresses,accounts)
 assert.equal(route.stops.length,2)
 assert.ok(csv(route).includes('"Corner Market","12 Main St, Suite 3","Boston","MA","02110","USA"'))
})

test('custom stops survive reload and reuse, preserving suites and ZIP+4',()=>{
 const fields=splitAddress('12 Main St, Suite 3, Boston, ma 02110-0123, USA')
 assert.deepEqual(fields,[...address.slice(0,3),'02110-0123'])
 const stop=event('one','',fields)
 const places=routePlaces({...model,customPlaces:[stop,stop]},[])
 assert.equal(places.length,1)
 assert.deepEqual(findPlaces(places,'suite 3')[0].address,fields)
 assert.ok(visits([date],[stop],model.addresses,[])[0].stops[0].ready)
 assert.equal(validAddress([...fields.slice(0,3),'2110']),false)
 assert.equal(readRoute('["route","old","","Stop",""]')?.name,'Stop')
})
